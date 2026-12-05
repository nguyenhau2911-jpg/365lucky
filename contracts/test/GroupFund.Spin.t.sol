// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundCasesBase} from "./GroupFund.CasesBase.t.sol";

/// @dev commitSpin, finalizeSpin outcome derivation, blockhash fallback and skipped accused.
contract GroupFundSpinTest is GroupFundCasesBase {
    uint256 internal id;
    uint256 internal cid;

    function setUp() public override {
        super.setUp();
        id = spinFund(true, 1 * U, 100 * U);
        cid = confessedCase(id); // Confirmed, block 1000
    }

    // ------------------------------------------------------------------ commitSpin
    function test_Commit_AccusedCommitsImmediatelyAndStoresBlock() public {
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.SpinCommitted(id, cid, bob, 1000);
        commitAs(id, bob, cid);
        GroupFund.CaseView memory c = cv(id, cid);
        assertEq(uint8(c.status), uint8(GroupFund.CaseStatus.Spinning));
        assertEq(c.commitBlock, 1000);
        assertEq(mem(id, bob).confirmedCases, 1, "still blocks exit while spinning");
    }

    function test_Commit_OthersOnlyAfterSeventyTwoHours() public {
        uint64 ready = cv(id, cid).confirmedAt + 72 hours;
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TooEarly.selector, ready));
        commitAs(id, alice, cid);
        vm.warp(ready - 1);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TooEarly.selector, ready));
        commitAs(id, carol, cid);
        vm.warp(ready);
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.SpinCommitted(id, cid, carol, 1000);
        commitAs(id, carol, cid);
        assertEq(uint8(cstatus(id, cid)), uint8(GroupFund.CaseStatus.Spinning));
    }

    function test_Commit_NonMemberReverts() public {
        warpDays(5);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        commitAs(id, stranger, cid);
    }

    function test_Commit_OnlyConfirmedCases() public {
        uint256 voting = report(id, carol, bob, 1);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 0));
        commitAs(id, bob, voting);
        commitAs(id, bob, cid);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 3));
        commitAs(id, bob, cid); // only once
        warpDays(5);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 3));
        commitAs(id, alice, cid);
        finalizeWith(id, cid, bytes32(uint256(1)));
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 4));
        commitAs(id, bob, cid);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, id));
        commitAs(id, bob, 99);
    }

    function test_Commit_RejectedCaseCannotSpin() public {
        uint256 c2 = report(id, carol, bob, 1);
        castCase(id, alice, c2, false); // eligible 2 (alice, carol), needed 2 => one no rejects
        assertEq(uint8(cstatus(id, c2)), uint8(GroupFund.CaseStatus.Rejected));
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 2));
        commitAs(id, bob, c2);
    }

    function test_CommitAndFinalize_WorkOnClosedFund() public {
        closeAs(id, alice);
        commitAs(id, bob, cid);
        uint256 poolBefore = fv(id).pool;
        bytes32 h = seedFor(id, cid, bob, 9, 3);
        finalizeWith(id, cid, h);
        assertEq(uint8(cstatus(id, cid)), uint8(GroupFund.CaseStatus.Fined));
        assertEq(cv(id, cid).outcome, 3);
        uint256 fine = slotAmount(1 * U, 100 * U, 3);
        assertEq(fv(id).pool, poolBefore + 10 * U, "deposit taken into pool");
        assertEq(mem(id, bob).debt, fine - 10 * U);
    }

    // ------------------------------------------------------------------ finalizeSpin
    function test_Finalize_NeedsTwoBlocksAfterCommit() public {
        commitAs(id, bob, cid);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TooEarly.selector, 1002));
        gf.finalizeSpin(id, cid);
        vm.roll(1001);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TooEarly.selector, 1002));
        gf.finalizeSpin(id, cid);
        vm.roll(1002);
        gf.finalizeSpin(id, cid);
        assertEq(uint8(cstatus(id, cid)), uint8(GroupFund.CaseStatus.Fined));
    }

    function test_Finalize_RequiresSpinningStatusAndKnownCase() public {
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.finalizeSpin(id, cid);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, id));
        gf.finalizeSpin(id, 42);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, 42));
        gf.finalizeSpin(42, cid);
    }

    function test_Finalize_CannotRunTwice() public {
        commitAs(id, bob, cid);
        finalizeWith(id, cid, bytes32(uint256(7)));
        uint128 pool = fv(id).pool;
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 4));
        gf.finalizeSpin(id, cid);
        assertEq(fv(id).pool, pool);
    }

    function test_Finalize_ExactOutcomeFineAndEvents() public {
        commitAs(id, bob, cid);
        bytes32 h = seedFor(id, cid, bob, 9, 4);
        assertEq(expectedOutcome(h, id, cid, bob, 9), 4);
        uint256 fine = 1 * U + (99 * U * 4) / 7; // 57.571428 USDC
        vm.roll(1002);
        vm.setBlockhash(1001, h);
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.FineApplied(id, cid, bob, uint128(10 * U), uint128(fine - 10 * U));
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.SpinFinalized(id, cid, 4, uint128(fine), false);
        gf.finalizeSpin(id, cid);
        GroupFund.CaseView memory c = cv(id, cid);
        assertEq(c.outcome, 4);
        assertEq(c.fine, fine);
        assertEq(uint8(c.status), uint8(GroupFund.CaseStatus.Fined));
        assertEq(mem(id, bob).openCases, 0);
        assertEq(mem(id, bob).confirmedCases, 0);
        assertEq(mem(id, bob).fineCount, 1);
        assertEq(gf.getRule(id, 0).totalFined, fine);
        assertEq(gf.getRule(id, 0).timesFined, 1);
    }

    function test_Finalize_WaiveSlotChargesNothing() public {
        commitAs(id, bob, cid);
        bytes32 h = seedFor(id, cid, bob, 9, 8);
        uint128 pool = fv(id).pool;
        vm.roll(1002);
        vm.setBlockhash(1001, h);
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.FineApplied(id, cid, bob, 0, 0);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.SpinFinalized(id, cid, 8, 0, false);
        gf.finalizeSpin(id, cid);
        assertEq(cv(id, cid).fine, 0);
        assertEq(fv(id).pool, pool);
        assertEq(mem(id, bob).deposit, 10 * U);
        assertEq(mem(id, bob).debt, 0);
    }

    function test_Finalize_NoWaiveFundNeverReachesSlotEight() public {
        uint256 id2 = spinFund(false, 1 * U, 100 * U); // fund 2: allowWaive off
        uint256 c2 = confessedCase(id2);
        commitAs(id2, bob, c2);
        for (uint256 k; k < 8; ++k) {
            uint256 snap = vm.snapshotState();
            bytes32 h = keccak256(abi.encode("w", k));
            finalizeWith(id2, c2, h);
            assertEq(cv(id2, c2).outcome, expectedOutcome(h, id2, c2, bob, 8));
            assertLt(cv(id2, c2).outcome, 8);
            assertGt(cv(id2, c2).fine, 0);
            vm.revertToState(snap);
        }
    }

    // ------------------------------------------------------------------ blockhash fallback
    function test_Finalize_StaleBlockUsesPreviousBlockhashAndFlagsFallback() public {
        commitAs(id, bob, cid);
        bytes32 direct = seedFor(id, cid, bob, 9, 7);
        bytes32 fallbackHash = seedFor(id, cid, bob, 9, 0);
        uint256 target = 1001;
        vm.roll(target + 257); // block.number - target = 257 > 256
        vm.setBlockhash(target, direct);
        vm.setBlockhash(block.number - 1, fallbackHash);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.SpinFinalized(id, cid, 0, uint128(1 * U), true);
        gf.finalizeSpin(id, cid);
        assertEq(cv(id, cid).outcome, 0);
        assertEq(cv(id, cid).fine, 1 * U);
    }

    function test_Finalize_ExactlyTwoHundredFiftySixBlocksIsNotFallback() public {
        commitAs(id, bob, cid);
        bytes32 direct = seedFor(id, cid, bob, 9, 7);
        bytes32 other = seedFor(id, cid, bob, 9, 0);
        vm.roll(1001 + 256);
        vm.setBlockhash(1001, direct);
        vm.setBlockhash(block.number - 1, other);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.SpinFinalized(id, cid, 7, uint128(100 * U), false);
        gf.finalizeSpin(id, cid);
        assertEq(cv(id, cid).outcome, 7);
    }

    // ------------------------------------------------------------------ accused no longer a member of that membership
    function test_Finalize_KickedAccusedIsSkippedWithoutCharge() public {
        uint256 c2 = report(id, carol, bob, 1);
        // (case `cid` is already Confirmed and would block the kick; settle it first)
        commitAs(id, bob, cid);
        finalizeWith(id, cid, bytes32(uint256(5)));
        vm.prank(alice);
        gf.kick(id, bob);
        castCase(id, alice, c2, true); // eligible alice+carol, needed 2 => confirmed against a removed member
        assertEq(uint8(cstatus(id, c2)), uint8(GroupFund.CaseStatus.Confirmed));
        skip(72 hours);
        commitAs(id, alice, c2);
        uint128 pool = fv(id).pool;
        uint128 total = fv(id).totalDeposits;
        uint128 debt0 = mem(id, bob).debt; // left over from the first, settled case
        bytes32 h = seedFor(id, c2, bob, 9, 7);
        vm.roll(block.number + 2);
        vm.setBlockhash(block.number - 1, h);
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.FineApplied(id, c2, bob, 0, 0);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.SpinFinalized(id, c2, 7, 0, false);
        gf.finalizeSpin(id, c2);
        assertEq(uint8(cstatus(id, c2)), uint8(GroupFund.CaseStatus.Fined));
        assertEq(cv(id, c2).fine, 0);
        assertEq(fv(id).pool, pool);
        assertEq(fv(id).totalDeposits, total);
        assertEq(mem(id, bob).debt, debt0, "no new debt");
        assertEq(gf.getRule(id, 1).timesFined, 0);
    }

    function test_Finalize_RejoinedAccusedIsNotChargedForOldMembership() public {
        uint256 c2 = report(id, carol, bob, 1);
        commitAs(id, bob, cid);
        finalizeWith(id, cid, bytes32(uint256(5)));
        vm.prank(alice);
        gf.kick(id, bob);
        castCase(id, alice, c2, true);
        warpDays(7);
        joinCode(id, bob, 10 * U); // new membership generation
        commitAs(id, bob, c2); // 72h passed, so allowed even for a "new" bob
        uint128 dep = mem(id, bob).deposit;
        uint128 debt0 = mem(id, bob).debt;
        bytes32 h = seedFor(id, c2, bob, 9, 7);
        vm.roll(block.number + 2);
        vm.setBlockhash(block.number - 1, h);
        gf.finalizeSpin(id, c2);
        assertEq(cv(id, c2).fine, 0);
        assertEq(mem(id, bob).deposit, dep);
        assertEq(mem(id, bob).debt, debt0, "no new debt");
        assertEq(mem(id, bob).confirmedCases, 0);
    }

    function test_Finalize_AccusedWhoLeftInExitWindowIsSkipped() public {
        // fresh fund so the clock is clean: bob leaves between his first case's openUntil and a later case's deadline
        uint256 id2 = spinFund(true, 1 * U, 100 * U);
        warpDays(1);
        uint256 t = block.timestamp;
        report(id2, alice, bob, 0);
        vm.warp(t + 60 hours);
        uint256 c2 = report(id2, carol, bob, 0);
        leaveAs(id2, bob); // first case's openUntil (t+48h) has passed
        castCase(id2, alice, c2, true);
        assertEq(uint8(cstatus(id2, c2)), uint8(GroupFund.CaseStatus.Confirmed));
        skip(72 hours);
        commitAs(id2, carol, c2);
        uint128 pool = fv(id2).pool;
        finalizeWith(id2, c2, seedFor(id2, c2, bob, 9, 7));
        assertEq(cv(id2, c2).fine, 0);
        assertEq(fv(id2).pool, pool);
        assertEq(mem(id2, bob).debt, 0);
        assertFalse(mem(id2, bob).joined);
    }
}
