// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundCasesBase} from "./GroupFund.CasesBase.t.sol";

/// @dev Slot table, randomness sanity, conservation fuzz and debt interaction of finalizeSpin.
contract GroupFundSpinFuzzTest is GroupFundCasesBase {
    /// @dev New fund with rule 0 = [lo, hi]; bob's case is confessed and committed; returns (fundId, caseId).
    function committed(bool waive, uint256 lo, uint256 hi) internal returns (uint256 id, uint256 cid) {
        id = spinFund(waive, lo, hi);
        cid = confessedCase(id);
        commitAs(id, bob, cid);
    }

    // ------------------------------------------------------------------ slot table
    function test_Slots_EachOutcomeMapsToDocumentedAmount() public {
        uint256[9] memory table = [uint256(1000000), 15142857, 29285714, 43428571, 57571428, 71714285, 85857142, 100000000, 0];
        for (uint256 i; i < 9; ++i) {
            (uint256 id, uint256 cid) = committed(true, 1 * U, 100 * U);
            finalizeWith(id, cid, seedFor(id, cid, bob, 9, i));
            GroupFund.CaseView memory c = cv(id, cid);
            assertEq(c.outcome, i, "outcome");
            assertEq(c.fine, table[i], "hard-coded table");
            assertEq(c.fine, slotAmount(1 * U, 100 * U, i), "formula");
        }
    }

    function test_Slots_FlatRuleAlwaysChargesTheSameAmountExceptWaive() public {
        for (uint256 i; i < 9; ++i) {
            uint256 id = spinFund(true, 1 * U, 100 * U);
            vm.roll(1000);
            uint256 cid = report(id, alice, bob, 1); // flat 5 USDC
            vm.prank(bob);
            gf.confess(id, cid);
            commitAs(id, bob, cid);
            finalizeWith(id, cid, seedFor(id, cid, bob, 9, i));
            assertEq(cv(id, cid).fine, i == 8 ? 0 : 5 * U);
        }
    }

    function test_Slots_WaiveOnlyExistsWhenFundAllowsIt() public {
        (uint256 id, uint256 cid) = committed(false, 1 * U, 100 * U);
        // choose a hash that would be slot 8 modulo 9 but is slot (h % 8) here
        bytes32 h = seedFor(id, cid, bob, 9, 8);
        finalizeWith(id, cid, h);
        assertEq(cv(id, cid).outcome, expectedOutcome(h, id, cid, bob, 8));
        assertLt(cv(id, cid).outcome, 8);
        assertGt(cv(id, cid).fine, 0);
    }

    // ------------------------------------------------------------------ statistical sanity
    function test_Stats_EveryOutcomeReachableWithWaive() public {
        (uint256 id, uint256 cid) = committed(true, 1 * U, 100 * U);
        uint256 seen;
        uint256 snap = vm.snapshotState();
        for (uint256 k; k < 150; ++k) {
            finalizeWith(id, cid, keccak256(abi.encode("draw", k)));
            seen |= uint256(1) << cv(id, cid).outcome;
            vm.revertToState(snap);
            snap = vm.snapshotState();
        }
        assertEq(seen, 0x1FF, "all nine slots reached");
    }

    function test_Stats_EveryOutcomeReachableWithoutWaiveAndNeverEight() public {
        (uint256 id, uint256 cid) = committed(false, 1 * U, 100 * U);
        uint256 seen;
        uint256 snap = vm.snapshotState();
        for (uint256 k; k < 120; ++k) {
            finalizeWith(id, cid, keccak256(abi.encode("draw", k)));
            seen |= uint256(1) << cv(id, cid).outcome;
            vm.revertToState(snap);
            snap = vm.snapshotState();
        }
        assertEq(seen, 0xFF, "slots 0..7 reached, never 8");
    }

    // ------------------------------------------------------------------ fuzz
    function testFuzz_Finalize_OutcomeBoundedFineCappedAndFundsConserved(bytes32 h, bool waive, uint256 lo, uint256 hi) public {
        hi = bound(hi, 0, 100 * U);
        lo = bound(lo, 0, hi);
        (uint256 id, uint256 cid) = committed(waive, lo, hi);
        uint256 slots = waive ? 9 : 8;
        GroupFund.FundView memory a = fv(id);
        uint256 dep0 = mem(id, bob).deposit;
        uint256 token0 = bal(address(gf));

        finalizeWith(id, cid, h);

        GroupFund.CaseView memory c = cv(id, cid);
        GroupFund.FundView memory b = fv(id);
        assertEq(c.outcome, expectedOutcome(h, id, cid, bob, slots));
        assertLt(c.outcome, slots);
        assertEq(c.fine, slotAmount(lo, hi, c.outcome));
        assertLe(c.fine, b.fineCap);
        assertLe(b.fineCap, gf.MAX_FINE_CAP());
        assertTrue(c.fine == 0 || (c.fine >= lo && c.fine <= hi));
        uint256 paid = c.fine < dep0 ? c.fine : dep0;
        assertEq(b.pool, a.pool + paid, "paid goes to the pool");
        assertEq(b.totalDeposits, a.totalDeposits - paid, "paid leaves the deposits");
        assertEq(uint256(b.pool) + b.totalDeposits, uint256(a.pool) + a.totalDeposits, "pool + deposits conserved");
        assertEq(bal(address(gf)), token0, "no tokens moved");
        assertEq(bal(address(gf)), uint256(b.pool) + b.totalDeposits);
        assertEq(mem(id, bob).debt, c.fine - paid, "shortfall becomes debt");
        assertEq(mem(id, bob).deposit, dep0 - paid);
        assertEq(uint8(c.status), uint8(GroupFund.CaseStatus.Fined));
    }

    function testFuzz_Finalize_FallbackFlagMatchesDistance(uint16 extra) public {
        (uint256 id, uint256 cid) = committed(true, 1 * U, 100 * U);
        uint256 target = cv(id, cid).commitBlock + 1;
        uint256 dist = bound(extra, 2, 600); // dist 1 would make both pinned blocks the same
        vm.roll(target + dist);
        vm.setBlockhash(target, bytes32(uint256(0xAA)));
        vm.setBlockhash(block.number - 1, bytes32(uint256(0xBB)));
        bool fallbackUsed = dist > 256;
        bytes32 used = fallbackUsed ? bytes32(uint256(0xBB)) : bytes32(uint256(0xAA));
        uint8 outcome = expectedOutcome(used, id, cid, bob, 9);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.SpinFinalized(id, cid, outcome, uint128(slotAmount(1 * U, 100 * U, outcome)), fallbackUsed);
        gf.finalizeSpin(id, cid);
        assertEq(cv(id, cid).outcome, outcome);
    }

    // ------------------------------------------------------------------ debt interaction
    function test_Debt_ShortfallBlocksLeaveAndSpendVotingUntilRepaid() public {
        uint256 id = spinFund(true, 1 * U, 100 * U);
        vm.prank(alice);
        uint256 sid = gf.proposeSpend(id, uint128(5 * U), carol, "snacks"); // bob is debt-free: in the snapshot
        uint256 cid = confessedCase(id);
        commitAs(id, bob, cid);
        vm.roll(1002);
        vm.setBlockhash(1001, seedFor(id, cid, bob, 9, 7)); // max slot: 100 USDC
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.FineApplied(id, cid, bob, uint128(10 * U), uint128(90 * U));
        gf.finalizeSpin(id, cid);
        GroupFund.Member memory m = mem(id, bob);
        assertEq(m.deposit, 0);
        assertEq(m.debt, 90 * U);
        assertEq(m.finesPaid, 10 * U);
        assertEq(fv(id).pool, 10 * U);
        assertEq(bal(address(gf)), 30 * U, "debt is a claim, not tokens");

        warpDays(1);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.DebtOutstanding.selector, id, 90 * U));
        gf.leave(id);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.DebtOutstanding.selector, id, 90 * U));
        gf.voteSpend(id, sid, true);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.DebtOutstanding.selector, id, 90 * U));
        gf.proposeSpend(id, uint128(1 * U), bob, "me");

        // partial repayment is not enough
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.DebtRepaid(id, bob, uint128(50 * U), uint128(40 * U));
        depositAs(id, bob, 50 * U);
        assertEq(mem(id, bob).deposit, 0);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.DebtOutstanding.selector, id, 40 * U));
        gf.leave(id);

        // full repayment frees him; the rest becomes deposit
        depositAs(id, bob, 45 * U);
        m = mem(id, bob);
        assertEq(m.debt, 0);
        assertEq(m.deposit, 5 * U);
        assertEq(m.finesPaid, 100 * U);
        assertEq(fv(id).pool, 100 * U);
        vm.prank(bob);
        gf.voteSpend(id, sid, true);
        assertEq(gf.getSpend(id, sid).ballot.yes, 1);
        uint256 before = bal(bob);
        leaveAs(id, bob);
        assertEq(bal(bob) - before, 5 * U, "unvested deposit refunded, no pool share");
        assertFalse(mem(id, bob).joined);
    }

    function testFuzz_Debt_RepaymentOrderPaysDebtBeforeDeposit(uint256 amount) public {
        amount = bound(amount, 1, 200 * U);
        uint256 id = spinFund(true, 1 * U, 100 * U);
        uint256 cid = confessedCase(id);
        commitAs(id, bob, cid);
        finalizeWith(id, cid, seedFor(id, cid, bob, 9, 7)); // debt 90 USDC
        uint256 poolBefore = fv(id).pool;
        depositAs(id, bob, amount);
        uint256 repaid = amount < 90 * U ? amount : 90 * U;
        assertEq(mem(id, bob).debt, 90 * U - repaid);
        assertEq(mem(id, bob).deposit, amount - repaid);
        assertEq(fv(id).pool, poolBefore + repaid);
        assertEq(bal(address(gf)), uint256(fv(id).pool) + fv(id).totalDeposits);
    }
}
