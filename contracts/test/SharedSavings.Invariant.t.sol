// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {SharedSavingsBase} from "./SharedSavings.Base.t.sol";
import {SharedSavings} from "../SharedSavings.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

/// @dev Honest-member handler: deposits, full withdraw flows, cancelled/expired proposals and (optionally) donations.
contract SavingsHandler is Test {
    SharedSavings public ss;
    MockERC20 public usdc;
    address[] public members;
    address[] public sinks;
    bool public donationsOn;

    uint256 public ghostDeposited;
    uint256 public ghostWithdrawn;
    uint256 public ghostDonated;
    bool public violation; // set if a cancelled/expired proposal ever executed

    constructor(SharedSavings ss_, MockERC20 usdc_, address[] memory members_, bool donationsOn_) {
        ss = ss_;
        usdc = usdc_;
        members = members_;
        donationsOn = donationsOn_;
        for (uint256 i; i < 3; ++i) {
            sinks.push(makeAddr(string.concat("sink", vm.toString(i))));
        }
    }

    function deposit(uint256 vSeed, uint256 mSeed, uint256 amt) external {
        uint256 vid = bound(vSeed, 1, 3);
        address who = members[bound(mSeed, 0, members.length - 1)];
        amt = bound(amt, 1, 1e12);
        usdc.mint(who, amt);
        vm.startPrank(who);
        usdc.approve(address(ss), amt);
        ss.deposit(vid, amt);
        vm.stopPrank();
        ghostDeposited += amt;
    }

    function withdraw(uint256 vSeed, uint256 pSeed, uint256 rSeed, uint256 amt) external {
        uint256 vid = bound(vSeed, 1, 3);
        SharedSavings.VaultView memory v = ss.getVault(vid);
        if (v.balance == 0) return;
        amt = bound(amt, 1, v.balance);
        uint256 idx = bound(pSeed, 0, members.length - 1);
        address to = sinks[bound(rSeed, 0, sinks.length - 1)];

        vm.prank(members[idx]);
        uint256 pid = ss.propose(vid, SharedSavings.Kind.Withdraw, to, uint128(amt), "w");
        for (uint256 i = 1; i < v.threshold; ++i) {
            vm.prank(members[(idx + i) % members.length]);
            ss.approve(vid, pid);
        }
        vm.prank(members[idx]);
        ss.execute(vid, pid);
        ghostWithdrawn += amt;
    }

    /// proposals that never execute: cancelled, or left to expire. Must not move funds.
    function abandon(uint256 vSeed, uint256 pSeed, uint256 amt, bool expire) external {
        uint256 vid = bound(vSeed, 1, 3);
        SharedSavings.VaultView memory v = ss.getVault(vid);
        if (v.balance == 0) return;
        amt = bound(amt, 1, v.balance);
        uint256 idx = bound(pSeed, 0, members.length - 1);
        vm.prank(members[idx]);
        uint256 pid = ss.propose(vid, SharedSavings.Kind.Withdraw, sinks[0], uint128(amt), "a");
        for (uint256 i = 1; i < v.threshold; ++i) {
            vm.prank(members[(idx + i) % members.length]);
            ss.approve(vid, pid);
        }
        if (expire) {
            skip(7 days + 1);
            vm.prank(members[idx]);
            try ss.execute(vid, pid) {
                violation = true;
            } catch {}
        } else {
            vm.prank(members[idx]);
            ss.cancel(vid, pid);
            vm.prank(members[idx]);
            try ss.execute(vid, pid) {
                violation = true;
            } catch {}
        }
    }

    function donate(uint256 amt) external {
        if (!donationsOn) return;
        amt = bound(amt, 1, 1e12);
        usdc.mint(address(ss), amt);
        ghostDonated += amt;
    }
}

abstract contract SharedSavingsInvariantBase is SharedSavingsBase {
    SavingsHandler internal handler;

    function _setUpHandler(bool donations) internal {
        _create(5, 2);
        _create(5, 3);
        _create(5, 5);
        handler = new SavingsHandler(ss, usdc, _members(5), donations);
        targetContract(address(handler));
    }
}

contract SharedSavingsInvariantNoDonationTest is SharedSavingsInvariantBase {
    function setUp() public override {
        super.setUp();
        _setUpHandler(false);
    }

    function invariant_SumOfVaultBalancesEqualsProxyBalance() public view {
        assertEq(_sumVaultBalances(), usdc.balanceOf(address(ss)));
    }

    function invariant_DeadProposalsNeverExecute() public view {
        assertFalse(handler.violation());
    }

    function invariant_GhostAccountingMatches() public view {
        assertEq(handler.ghostDeposited() - handler.ghostWithdrawn(), _sumVaultBalances());
    }

    function invariant_WithdrawnFundsReachedSinks() public view {
        uint256 got;
        for (uint256 i; i < 3; ++i) {
            got += usdc.balanceOf(handler.sinks(i));
        }
        assertEq(got, handler.ghostWithdrawn());
    }
}

contract SharedSavingsInvariantWithDonationTest is SharedSavingsInvariantBase {
    function setUp() public override {
        super.setUp();
        _setUpHandler(true);
    }

    function invariant_ProxyBalanceCoversVaultBalances() public view {
        assertGe(usdc.balanceOf(address(ss)), _sumVaultBalances());
    }

    function invariant_ProxyBalanceIsVaultsPlusDonations() public view {
        assertEq(usdc.balanceOf(address(ss)), _sumVaultBalances() + handler.ghostDonated());
    }
}

/// @dev Colluding sub-threshold set (alice, bob in a 3-of-4 vault) plus an outsider hammer every entry point.
contract CollusionHandler is Test {
    SharedSavings public ss;
    address[] public attackers;
    address[] public targets;
    uint256 public maxPid;

    constructor(SharedSavings ss_, address[] memory attackers_, address[] memory targets_) {
        ss = ss_;
        attackers = attackers_;
        targets = targets_;
    }

    function _who(uint256 s) internal view returns (address) {
        return attackers[bound(s, 0, attackers.length - 1)];
    }

    function propose(uint256 wSeed, uint256 kindSeed, uint256 tSeed, uint256 amt) external {
        SharedSavings.Kind kind = SharedSavings.Kind(bound(kindSeed, 0, 3));
        address target = targets[bound(tSeed, 0, targets.length - 1)];
        amt = kind == SharedSavings.Kind.SetThreshold ? bound(amt, 0, 6) : bound(amt, 0, 2_000e6);
        vm.prank(_who(wSeed));
        try ss.propose(1, kind, target, uint128(amt), "c") returns (uint256 pid) {
            if (pid > maxPid) maxPid = pid;
        } catch {}
    }

    function approve(uint256 wSeed, uint256 pSeed) external {
        vm.prank(_who(wSeed));
        try ss.approve(1, bound(pSeed, 0, maxPid + 1)) {} catch {}
    }

    function execute(uint256 wSeed, uint256 pSeed) external {
        vm.prank(_who(wSeed));
        try ss.execute(1, bound(pSeed, 0, maxPid + 1)) {} catch {}
    }

    function cancel(uint256 wSeed, uint256 pSeed) external {
        vm.prank(_who(wSeed));
        try ss.cancel(1, bound(pSeed, 0, maxPid + 1)) {} catch {}
    }

    function passTime(uint256 dt) external {
        skip(bound(dt, 0, 3 days));
    }
}

contract SharedSavingsInvariantCollusionTest is SharedSavingsBase {
    CollusionHandler internal h;
    address[] internal sinksList;
    uint256 internal constant FUNDS = 1_000e6;

    function setUp() public override {
        super.setUp();
        _create(4, 3); // alice bob carol dave, threshold 3
        _deposit(1, carol, FUNDS);
        // colluders: alice + bob (2 < 3) and the outsider; carol/dave never act.
        address[] memory attackers = new address[](3);
        attackers[0] = alice;
        attackers[1] = bob;
        attackers[2] = stranger;
        address[] memory targets = new address[](5);
        targets[0] = alice;
        targets[1] = bob;
        targets[2] = stranger;
        targets[3] = erin;
        targets[4] = frank;
        sinksList = targets;
        h = new CollusionHandler(ss, attackers, targets);
        targetContract(address(h));
    }

    function invariant_NoFundsMoveWithoutThreshold() public view {
        assertEq(usdc.balanceOf(address(ss)), FUNDS);
        assertEq(_vaultBalance(1), FUNDS);
        for (uint256 i; i < sinksList.length; ++i) {
            assertEq(usdc.balanceOf(sinksList[i]), 0);
        }
    }

    function invariant_MembershipAndThresholdFrozen() public view {
        SharedSavings.VaultView memory v = ss.getVault(1);
        assertEq(v.threshold, 3);
        assertEq(v.members.length, 4);
        assertTrue(ss.isMember(1, alice));
        assertTrue(ss.isMember(1, bob));
        assertTrue(ss.isMember(1, carol));
        assertTrue(ss.isMember(1, dave));
        assertFalse(ss.isMember(1, erin));
        assertFalse(ss.isMember(1, stranger));
    }
}
