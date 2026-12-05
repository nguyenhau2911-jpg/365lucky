// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {GroupFund} from "../GroupFund.sol";
import {GroupFundProxy} from "../GroupFundProxy.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

/// @dev Shared fixture. No test functions here: every category file inherits it.
abstract contract GroupFundTestBase is Test {
    uint256 internal constant U = 1e6;
    uint256 internal constant DAY = 1 days;
    uint256 internal constant T0 = 1_700_000_000;
    bytes internal constant CODE = "open-sesame";
    bytes32 internal constant CODE_HASH = keccak256("open-sesame");

    GroupFund internal impl;
    GroupFund internal gf; // the proxy, typed as GroupFund
    MockERC20 internal usdc;

    address internal owner = makeAddr("owner");
    address internal alice = makeAddr("alice"); // fund creator / admin
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");
    address internal dave = makeAddr("dave");
    address internal erin = makeAddr("erin");
    address internal stranger = makeAddr("stranger"); // funded, never a member unless a test says so

    function setUp() public virtual {
        vm.warp(T0);
        _deploy(new MockERC20());
    }

    // ---------------------------------------------------------------- deployment
    function _deploy(MockERC20 token) internal {
        usdc = token;
        impl = new GroupFund();
        gf = GroupFund(address(new GroupFundProxy(address(impl), abi.encodeCall(GroupFund.initialize, (address(token), owner)))));
        address[6] memory all = [alice, bob, carol, dave, erin, stranger];
        for (uint256 i; i < all.length; ++i) {
            token.mint(all[i], 1_000_000 * U);
            vm.prank(all[i]);
            token.approve(address(gf), type(uint256).max);
        }
    }

    /// @dev Swap in a different token (fee / re-entering): fresh proxy, funded + approved actors.
    function _redeploy(MockERC20 token) internal {
        _deploy(token);
    }

    // ---------------------------------------------------------------- builders
    function makeRules() internal pure returns (GroupFund.RuleInput[] memory r) {
        r = new GroupFund.RuleInput[](2);
        r[0] = GroupFund.RuleInput("Late", "Arrived late to the meetup", uint128(1 * U), uint128(5 * U));
        r[1] = GroupFund.RuleInput("Flat", "Fixed five dollar fine", uint128(5 * U), uint128(5 * U));
    }

    function defaultParams() internal pure returns (GroupFund.CreateParams memory p) {
        p = GroupFund.CreateParams({
            name: "Friends",
            goalName: "Trip",
            goalAmount: uint128(1000 * U),
            maxMembers: 5,
            allowWaive: false,
            minDeposit: uint128(10 * U),
            fineCap: uint128(10 * U),
            inviteHash: CODE_HASH
        });
    }

    function noInvitees() internal pure returns (address[] memory a) {
        a = new address[](0);
    }

    function addrs1(address a) internal pure returns (address[] memory r) {
        r = new address[](1);
        r[0] = a;
    }

    function createFund(
        address creator,
        GroupFund.CreateParams memory p,
        GroupFund.RuleInput[] memory rules,
        address[] memory invitees,
        uint256 amount
    ) internal returns (uint256 id) {
        vm.prank(creator);
        id = gf.createFund(p, rules, invitees, amount);
    }

    /// @dev Default fund created by alice with a 10 USDC deposit and invite code CODE.
    function newFund() internal returns (uint256 id) {
        id = createFund(alice, defaultParams(), makeRules(), noInvitees(), 10 * U);
    }

    /// @dev Fund with minDeposit 1 USDC so a 5 USDC fine can exceed a member's deposit (creates debt).
    function newDebtFund() internal returns (uint256 id) {
        GroupFund.CreateParams memory p = defaultParams();
        p.minDeposit = uint128(1 * U);
        id = createFund(alice, p, makeRules(), noInvitees(), 1 * U);
    }

    function joinCode(uint256 id, address who, uint256 amount) internal {
        bytes32 h = rulesHash(id);
        vm.prank(who);
        gf.joinWithCode(id, CODE, h, amount);
    }

    /// @dev Joins bob, carol, dave, erin (first `count` of them) with 10 USDC each.
    function joinAll(uint256 id, uint256 count) internal {
        address[4] memory others = [bob, carol, dave, erin];
        for (uint256 i; i < count; ++i) joinCode(id, others[i], 10 * U);
    }

    function depositAs(uint256 id, address who, uint256 amount) internal {
        vm.prank(who);
        gf.deposit(id, amount);
    }

    function leaveAs(uint256 id, address who) internal {
        vm.prank(who);
        gf.leave(id);
    }

    function closeAs(uint256 id, address who) internal {
        vm.prank(who);
        gf.closeFund(id);
    }

    // ---------------------------------------------------------------- reads
    function rulesHash(uint256 id) internal view returns (bytes32) {
        return gf.getFund(id).rulesHash;
    }

    function fv(uint256 id) internal view returns (GroupFund.FundView memory) {
        return gf.getFund(id);
    }

    function mem(uint256 id, address who) internal view returns (GroupFund.Member memory) {
        return gf.getMember(id, who);
    }

    function bal(address who) internal view returns (uint256) {
        return usdc.balanceOf(who);
    }

    // ---------------------------------------------------------------- time
    function warpDays(uint256 n) internal {
        skip(n * DAY);
    }

    // ---------------------------------------------------------------- case helpers (used to create debt / confirmed cases)
    /// @dev Reports `accused` for rule 1 (flat 5 USDC) and has the other members vote yes until Confirmed.
    function confirmedCase(uint256 id, address accused, address reporter) internal returns (uint256 cid) {
        vm.prank(reporter);
        cid = gf.reportViolation(id, accused, 1, "late again");
        address[] memory ms = gf.getFund(id).members;
        for (uint256 i; i < ms.length; ++i) {
            if (gf.getCase(id, cid).status != GroupFund.CaseStatus.Voting) break;
            if (ms[i] == accused || ms[i] == reporter) continue;
            vm.prank(ms[i]);
            gf.voteCase(id, cid, true);
        }
        assertEq(uint8(gf.getCase(id, cid).status), uint8(GroupFund.CaseStatus.Confirmed), "case not confirmed");
    }

    /// @dev Accused commits and the case is finalized two blocks later (flat rule => deterministic 5 USDC fine).
    function fineCase(uint256 id, uint256 cid) internal {
        address accused = gf.getCase(id, cid).accused;
        vm.prank(accused);
        gf.commitSpin(id, cid);
        vm.roll(block.number + 2);
        gf.finalizeSpin(id, cid);
    }

    /// @dev alice (admin), bob, carol with 10 USDC each; bob fined 5 USDC => pool 5, bob deposit 5, alice/carol 10.
    function poolFund() internal returns (uint256 id) {
        id = newFund();
        joinAll(id, 2);
        fined(id, bob, alice);
    }

    /// @dev confirmed + fined in one go.
    function fined(uint256 id, address accused, address reporter) internal returns (uint256 cid) {
        cid = confirmedCase(id, accused, reporter);
        fineCase(id, cid);
    }
}
