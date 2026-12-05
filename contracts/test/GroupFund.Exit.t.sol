// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundTestBase} from "./GroupFund.Base.t.sol";

/// @dev deposit, leave and kick on open funds.
contract GroupFundExitTest is GroupFundTestBase {
    // ------------------------------------------------------------------ deposit
    function test_Deposit_IncreasesDepositAndEmits() public {
        uint256 id = newFund();
        joinAll(id, 1);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.Deposited(id, bob, uint128(5 * U), uint128(15 * U));
        depositAs(id, bob, 5 * U);
        GroupFund.Member memory m = mem(id, bob);
        assertEq(m.deposit, 15 * U);
        assertEq(m.contributed, 15 * U);
        assertEq(fv(id).totalDeposits, 25 * U);
        assertEq(bal(address(gf)), 25 * U);
    }

    function test_Deposit_RevertsForNonMemberZeroAmountMissingAndClosed() public {
        uint256 id = newFund();
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.deposit(id, 1 * U);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidAmount.selector, 0));
        gf.deposit(id, 0);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, 42));
        gf.deposit(42, 1 * U);
        closeAs(id, alice);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.deposit(id, 1 * U);
    }

    function test_Deposit_ResetsVestingClock() public {
        uint256 id = newFund();
        warpDays(8);
        uint64 firstVest = mem(id, alice).vestFrom;
        depositAs(id, alice, 1 * U);
        assertEq(mem(id, alice).vestFrom, block.timestamp);
        assertGt(mem(id, alice).vestFrom, firstVest);
    }

    function test_Deposit_RepaysDebtBeforeDepositGrows() public {
        uint256 id = newDebtFund();
        joinCode(id, bob, 1 * U);
        fined(id, bob, alice); // 5 USDC fine, 1 USDC deposit => 4 USDC debt
        GroupFund.Member memory m = mem(id, bob);
        assertEq(m.deposit, 0);
        assertEq(m.debt, 4 * U);
        assertEq(fv(id).pool, 1 * U);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.DebtRepaid(id, bob, uint128(4 * U), 0);
        depositAs(id, bob, 6 * U);
        m = mem(id, bob);
        assertEq(m.debt, 0);
        assertEq(m.deposit, 2 * U);
        assertEq(m.finesPaid, 5 * U);
        assertEq(m.contributed, 7 * U);
        assertEq(fv(id).pool, 5 * U);
        assertEq(fv(id).totalDeposits, 1 * U + 2 * U); // alice 1 + bob 2
        assertEq(bal(address(gf)), fv(id).pool + fv(id).totalDeposits);
    }

    function test_Deposit_PartialRepaymentLeavesRemainingDebt() public {
        uint256 id = newDebtFund();
        joinCode(id, bob, 1 * U);
        fined(id, bob, alice);
        depositAs(id, bob, 3 * U);
        assertEq(mem(id, bob).debt, 1 * U);
        assertEq(mem(id, bob).deposit, 0);
        assertEq(fv(id).pool, 4 * U);
    }

    // ------------------------------------------------------------------ leave: gates
    function test_Leave_AdminCannotLeaveOpenFund() public {
        uint256 id = newFund();
        warpDays(30);
        vm.prank(alice);
        vm.expectRevert(GroupFund.AdminCannotExit.selector);
        gf.leave(id);
    }

    function test_Leave_NonMemberReverts() public {
        uint256 id = newFund();
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.leave(id);
    }

    function test_Leave_RequiresOneDayMinimumStay() public {
        uint256 id = newFund();
        joinAll(id, 1);
        uint256 joined = block.timestamp;
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TooEarly.selector, joined + 1 days));
        gf.leave(id);
        vm.warp(joined + 1 days - 1);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TooEarly.selector, joined + 1 days));
        gf.leave(id);
        vm.warp(joined + 1 days);
        leaveAs(id, bob);
        assertFalse(mem(id, bob).joined);
    }

    function test_Leave_BlockedByConfirmedCaseUntilFined() public {
        uint256 id = newFund();
        joinAll(id, 2);
        warpDays(2);
        uint256 cid = confirmedCase(id, bob, alice);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.OpenCases.selector, id, 1));
        gf.leave(id);
        vm.prank(bob);
        gf.commitSpin(id, cid); // Spinning also blocks
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.OpenCases.selector, id, 1));
        gf.leave(id);
        vm.roll(block.number + 2);
        gf.finalizeSpin(id, cid);
        leaveAs(id, bob);
        assertFalse(mem(id, bob).joined);
    }

    // ------------------------------------------------------------------ leave: money
    function test_Leave_RefundsDepositAndEmits() public {
        uint256 id = newFund();
        joinAll(id, 1);
        warpDays(1);
        uint256 before = bal(bob);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.MemberLeft(id, bob, uint128(10 * U));
        leaveAs(id, bob);
        assertEq(bal(bob) - before, 10 * U);
        assertEq(fv(id).totalDeposits, 10 * U);
        assertEq(fv(id).memberCount, 1);
        assertEq(mem(id, bob).deposit, 0);
        assertEq(bal(address(gf)), 10 * U);
    }

    function test_Leave_VestedMemberTakesProRataPoolShare() public {
        uint256 id = poolFund(); // pool 5, deposits: alice 10, bob 5, carol 10
        warpDays(8);
        uint256 before = bal(carol);
        leaveAs(id, carol); // share = 5 * 10 / 25 = 2
        assertEq(bal(carol) - before, 12 * U);
        assertEq(fv(id).pool, 3 * U);
        assertEq(fv(id).totalDeposits, 15 * U);
        assertEq(bal(address(gf)), fv(id).pool + fv(id).totalDeposits);
    }

    function test_Leave_UnvestedMemberGetsNoPoolShareAndPoolStays() public {
        uint256 id = poolFund();
        warpDays(8);
        joinCode(id, dave, 10 * U); // fresh join: unvested
        warpDays(1);
        uint256 before = bal(dave);
        leaveAs(id, dave);
        assertEq(bal(dave) - before, 10 * U);
        assertEq(fv(id).pool, 5 * U);
    }

    function test_Leave_UnvestedDepositersDoNotDiluteVestedShare() public {
        uint256 id = poolFund();
        warpDays(8);
        joinCode(id, dave, 10 * U); // unvested deposit must not count in the divisor
        uint256 before = bal(carol);
        leaveAs(id, carol);
        assertEq(bal(carol) - before, 12 * U); // still 5 * 10 / 25
    }

    function test_Leave_FreshDepositMakesVestedMemberUnvestedAgain() public {
        uint256 id = poolFund();
        warpDays(8);
        depositAs(id, carol, 1 * U); // resets carol's vest clock
        warpDays(1);
        uint256 before = bal(carol);
        leaveAs(id, carol);
        assertEq(bal(carol) - before, 11 * U); // no pool share
        assertEq(fv(id).pool, 5 * U);
    }

    // ------------------------------------------------------------------ leave: debt
    function test_Leave_WithOutstandingDebtRevertsUntilRepaid() public {
        uint256 id = newDebtFund();
        joinCode(id, bob, 1 * U);
        fined(id, bob, alice);
        warpDays(8);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.DebtOutstanding.selector, id, uint128(4 * U)));
        gf.leave(id);
        depositAs(id, bob, 4 * U); // exactly clears the debt, leaves deposit 0
        warpDays(8);
        uint256 before = bal(bob);
        leaveAs(id, bob);
        assertEq(bal(bob), before); // nothing left to refund, pool share is 0 for a zero deposit
        assertFalse(mem(id, bob).joined);
    }

    // ------------------------------------------------------------------ kick
    function test_Kick_OnlyAdminAndNeverAdminOrNonMember() public {
        uint256 id = newFund();
        joinAll(id, 2);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotAdmin.selector, id));
        gf.kick(id, carol);
        vm.prank(alice);
        vm.expectRevert(GroupFund.AdminCannotExit.selector);
        gf.kick(id, alice);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.kick(id, stranger);
    }

    function test_Kick_RefundsImmediatelyAndAppliesCooldown() public {
        uint256 id = newFund();
        joinAll(id, 2);
        uint256 before = bal(bob);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.MemberKicked(id, bob, uint128(10 * U));
        vm.prank(alice);
        gf.kick(id, bob); // no minimum stay for kicks
        assertEq(bal(bob) - before, 10 * U);
        assertFalse(mem(id, bob).joined);
        assertEq(fv(id).memberCount, 2);
        bytes32 h = rulesHash(id);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RejoinCooldown.selector, id, uint64(block.timestamp + 7 days)));
        gf.joinWithCode(id, CODE, h, 10 * U);
    }

    function test_Kick_VestedMemberGetsPoolShare() public {
        uint256 id = poolFund();
        warpDays(8);
        uint256 before = bal(carol);
        vm.prank(alice);
        gf.kick(id, carol);
        assertEq(bal(carol) - before, 12 * U);
        assertEq(fv(id).pool, 3 * U);
    }

    function test_Kick_BlockedWhileCaseConfirmedOrSpinning() public {
        uint256 id = newFund();
        joinAll(id, 2);
        uint256 cid = confirmedCase(id, bob, alice);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.OpenCases.selector, id, 1));
        gf.kick(id, bob);
        vm.prank(bob);
        gf.commitSpin(id, cid);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.OpenCases.selector, id, 1));
        gf.kick(id, bob);
        vm.roll(block.number + 2);
        gf.finalizeSpin(id, cid);
        vm.prank(alice);
        gf.kick(id, bob);
        assertFalse(mem(id, bob).joined);
    }

    function test_Kick_AllowedWhileCaseStillVotingAndCaseDoesNotFine() public {
        uint256 id = newFund();
        joinAll(id, 2);
        vm.prank(alice);
        uint256 cid = gf.reportViolation(id, bob, 1, "note"); // 2 voters needed, only 1 yes => Voting
        assertEq(uint8(gf.getCase(id, cid).status), uint8(GroupFund.CaseStatus.Voting));
        vm.prank(alice);
        gf.kick(id, bob);
        assertEq(mem(id, bob).openCases, 0);
        assertFalse(mem(id, bob).joined);
    }

    function test_Kick_LeavesDebtRecordedAndZeroRefund() public {
        uint256 id = newDebtFund();
        joinCode(id, bob, 1 * U);
        fined(id, bob, alice);
        uint256 before = bal(bob);
        vm.prank(alice);
        gf.kick(id, bob);
        assertEq(bal(bob), before);
        assertEq(mem(id, bob).debt, 4 * U); // history kept after exit
        assertFalse(mem(id, bob).joined);
    }

    function test_Kick_RevertsOnClosedFund() public {
        uint256 id = newFund();
        joinAll(id, 1);
        closeAs(id, alice);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.kick(id, bob);
    }
}
