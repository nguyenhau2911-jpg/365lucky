// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {GroupFund} from "../GroupFund.sol";
import {GroupFundTestBase} from "./GroupFund.Base.t.sol";
import {GroupFundHandler} from "./GroupFund.Handler.t.sol";

contract GroupFundInvariantTest is GroupFundTestBase {
    GroupFundHandler internal h;

    function setUp() public override {
        super.setUp();
        address[] memory a = new address[](10);
        for (uint256 i; i < 10; ++i) {
            a[i] = address(uint160(0xB000 + i));
            usdc.mint(a[i], 1_000_000 * U);
            vm.prank(a[i]);
            usdc.approve(address(gf), type(uint256).max);
        }
        h = new GroupFundHandler(gf, usdc, a);
        bytes4[] memory sel = new bytes4[](20);
        sel[0] = h.createFund.selector;
        sel[1] = h.join.selector;
        sel[2] = h.deposit.selector;
        sel[3] = h.report.selector;
        sel[4] = h.voteCase.selector;
        sel[5] = h.confess.selector;
        sel[6] = h.commitSpin.selector;
        sel[7] = h.finalizeSpin.selector;
        sel[8] = h.proposeSpend.selector;
        sel[9] = h.voteSpend.selector;
        sel[10] = h.executeSpend.selector;
        sel[11] = h.leave.selector;
        sel[12] = h.kick.selector;
        sel[13] = h.closeFund.selector;
        sel[14] = h.transferAdmin.selector;
        sel[15] = h.warp.selector;
        sel[16] = h.proposeRule.selector;
        sel[17] = h.voteRule.selector;
        sel[18] = h.report.selector; // report twice: cases are the gateway to confirm/spin/fine
        sel[19] = h.closeExpired.selector;
        targetSelector(FuzzSelector({addr: address(h), selectors: sel}));
        targetContract(address(h));
    }

    // ---------------------------------------------------------------- reachability
    /// @dev One pseudo-random handler step; selector weights mirror the invariant target list.
    function _step(uint256 s) internal {
        uint256 a = uint256(keccak256(abi.encode(s, 1)));
        uint256 b = uint256(keccak256(abi.encode(s, 2)));
        uint256 c = uint256(keccak256(abi.encode(s, 3)));
        uint256 d = uint256(keccak256(abi.encode(s, 4)));
        uint256 k = s % 20;
        if (k == 0) h.createFund(a, b, c, d);
        else if (k == 1) h.join(a, b, c);
        else if (k == 2) h.deposit(a, b, c);
        else if (k == 3 || k == 18) h.report(a, b, c, d);
        else if (k == 4) h.voteCase(a, b, c, d % 2 == 0);
        else if (k == 5) h.confess(a, b);
        else if (k == 6) h.commitSpin(a, b, c);
        else if (k == 7) h.finalizeSpin(a, b, bytes32(c));
        else if (k == 8) h.proposeSpend(a, b, c, d);
        else if (k == 9) h.voteSpend(a, b, c, d % 2 == 0);
        else if (k == 10) h.executeSpend(a, b, c);
        else if (k == 11) h.leave(a, b);
        else if (k == 12) h.kick(a, b);
        else if (k == 13) h.closeFund(a, b);
        else if (k == 14) h.transferAdmin(a, b);
        else if (k == 15) h.warp(a);
        else if (k == 16) h.proposeRule(a, b);
        else if (k == 19) h.closeExpired(a, b, c);
        else h.voteRule(a, b, c, d % 2 == 0);
    }

    /// @notice Non-failing reachability check: the handler really drives cases -> confirm -> spin -> fine and spends.
    function test_HandlerReachesFinesAndSpends() public {
        for (uint256 i; i < 800; ++i) _step(uint256(keccak256(abi.encode("walk", i))));
        assertGt(h.fundsCreated(), 0, "no fund created");
        assertGt(h.casesReported(), 0, "no case reported");
        assertGt(h.casesConfirmed(), 0, "no case confirmed");
        assertGt(h.spinsFinalized(), 0, "no spin finalized");
        assertGt(h.finesApplied(), 0, "no fine applied");
        assertGt(h.spendsExecuted(), 0, "no spend executed");
    }

    // (a) the proxy always holds at least what every fund thinks it holds
    function invariant_ProxyBalanceCoversAllFunds() public view {
        uint256 owed;
        uint256 n = gf.fundCount();
        for (uint256 id = 1; id <= n; ++id) owed += uint256(fv(id).pool) + fv(id).totalDeposits;
        assertGe(bal(address(gf)), owed, "proxy underfunded");
    }

    // (b) per-fund deposit bookkeeping
    function invariant_DepositsSumToTotal() public view {
        uint256 n = gf.fundCount();
        for (uint256 id = 1; id <= n; ++id) {
            address[] memory ms = fv(id).members;
            uint256 s;
            for (uint256 i; i < ms.length; ++i) s += mem(id, ms[i]).deposit;
            assertEq(s, fv(id).totalDeposits, "sum(deposits) != totalDeposits");
        }
    }

    // (c) fines are capped
    function invariant_FinesNeverExceedCap() public view {
        uint256 n = gf.fundCount();
        for (uint256 id = 1; id <= n; ++id) {
            GroupFund.FundView memory v = fv(id);
            assertLe(v.fineCap, 100 * U, "fineCap above 100 USDC");
            for (uint256 c = 1; c <= v.caseCount; ++c) {
                GroupFund.CaseView memory cv = gf.getCase(id, c);
                assertLe(cv.fine, v.fineCap, "fine above fineCap");
                assertLe(cv.maxFine, v.fineCap, "case maxFine above fineCap");
            }
        }
    }

    // (d) nobody (admin included) ends up richer than: spends paid to them + all pool inflows ever
    function invariant_NoActorProfitsBeyondSpendsAndPoolShare() public view {
        for (uint256 i; i < h.actorCount(); ++i) {
            address a = h.actors(i);
            uint256 b = bal(a);
            uint256 init = h.initialBal(a);
            if (b > init) assertLe(b - init, h.ghostSpentTo(a) + h.ghostPoolIn(), "actor profit exceeds allowance");
        }
    }

    function invariant_TokenSupplyConserved() public view {
        uint256 held = bal(address(gf)) + bal(h.sink());
        for (uint256 i; i < h.actorCount(); ++i) held += bal(h.actors(i));
        held += bal(alice) + bal(bob) + bal(carol) + bal(dave) + bal(erin) + bal(stranger);
        assertEq(held, usdc.totalSupply());
    }

    // (e) member and rule limits
    function invariant_MemberAndRuleLimits() public view {
        uint256 n = gf.fundCount();
        for (uint256 id = 1; id <= n; ++id) {
            GroupFund.FundView memory v = fv(id);
            assertLe(v.memberCount, 10, "more than 10 members");
            assertLe(v.memberCount, v.maxMembers, "above maxMembers");
            assertLe(v.activeRules, 20, "more than 20 active rules");
            assertLe(v.ruleCount, 40, "more than 40 rule slots");
            uint256 active;
            for (uint256 r; r < v.ruleCount; ++r) if (gf.getRule(id, r).active) ++active;
            assertEq(active, v.activeRules, "activeRules counter drifted");
        }
    }
}
