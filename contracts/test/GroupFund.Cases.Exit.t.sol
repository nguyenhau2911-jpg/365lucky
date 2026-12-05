// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundCasesBase} from "./GroupFund.CasesBase.t.sol";

/// @dev confess, closeExpired for cases, case bookkeeping and the exit-block logic.
contract GroupFundCasesExitTest is GroupFundCasesBase {
    uint256 internal t; // timestamp of the first report

    /// @dev quad fund a day after creation (minimum stay satisfied); t is set by the caller's first report.
    function aged() internal returns (uint256 id) {
        id = quad();
        warpDays(1);
        t = block.timestamp;
    }

    function expectOpenCases(uint256 id, uint256 n) internal {
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.OpenCases.selector, id, n));
        gf.leave(id);
    }

    // ------------------------------------------------------------------ confess
    function test_Confess_AccusedConfirmsImmediately() public {
        uint256 id = quad();
        uint256 cid = report(id, alice, bob, 0);
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.CaseConfirmed(id, cid, bob);
        vm.prank(bob);
        gf.confess(id, cid);
        GroupFund.CaseView memory c = cv(id, cid);
        assertEq(uint8(c.status), uint8(GroupFund.CaseStatus.Confirmed));
        assertEq(c.confirmedAt, block.timestamp);
        assertEq(mem(id, bob).confirmedCases, 1);
        assertEq(mem(id, bob).openCases, 1);
    }

    function test_Confess_OnlyAccused() public {
        uint256 id = quad();
        uint256 cid = report(id, alice, bob, 0);
        vm.prank(alice);
        vm.expectRevert(GroupFund.NotAccused.selector);
        gf.confess(id, cid);
        vm.prank(carol);
        vm.expectRevert(GroupFund.NotAccused.selector);
        gf.confess(id, cid);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.confess(id, cid);
    }

    function test_Confess_OnlyWhileVoting() public {
        uint256 id = quad();
        uint256 cid = report(id, alice, bob, 0);
        vm.prank(bob);
        gf.confess(id, cid);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.confess(id, cid);
        uint256 c2 = report(id, carol, bob, 0);
        castCase(id, alice, c2, false);
        castCase(id, dave, c2, false); // 1 yes (carol) 2 no, needed 2 of 3 => rejected
        assertEq(uint8(cstatus(id, c2)), uint8(GroupFund.CaseStatus.Rejected));
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 2));
        gf.confess(id, c2);
    }

    function test_Confess_NotAfterDeadlineOrOnClosedFund() public {
        uint256 id = quad();
        uint256 cid = report(id, alice, bob, 0);
        uint64 deadline = cv(id, cid).ballot.deadline;
        vm.warp(deadline - 1);
        uint256 c2 = report(id, carol, bob, 1);
        vm.warp(deadline);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.VoteExpired.selector, id, deadline));
        gf.confess(id, cid);
        vm.prank(bob);
        gf.confess(id, c2); // carol's later report is still within its own window
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, id));
        gf.confess(id, 9);
        closeAs(id, alice);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.confess(id, c2);
    }

    // ------------------------------------------------------------------ closeExpired (cases)
    function test_CloseExpired_CaseNeedsDeadlineEvenAfterMembershipChange() public {
        uint256 id = trio();
        uint256 cid = report(id, alice, bob, 0);
        uint64 deadline = cv(id, cid).ballot.deadline;
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TooEarly.selector, deadline));
        gf.closeExpired(id, CASE, cid);
        joinCode(id, dave, 10 * U); // staleness shortcut applies to rules/spends only
        vm.warp(deadline - 1);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TooEarly.selector, deadline));
        gf.closeExpired(id, CASE, cid);
    }

    function test_CloseExpired_AfterDeadlineRejectsForAnyone() public {
        uint256 id = trio();
        uint256 cid = report(id, alice, bob, 0);
        vm.warp(cv(id, cid).ballot.deadline);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.Rejected(id, CASE, cid);
        vm.prank(stranger);
        gf.closeExpired(id, CASE, cid);
        assertEq(uint8(cstatus(id, cid)), uint8(GroupFund.CaseStatus.Rejected));
        assertEq(mem(id, bob).openCases, 0);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 2));
        gf.closeExpired(id, CASE, cid);
    }

    function test_CloseExpired_ConfirmedCaseAndClosedFundAndUnknown() public {
        uint256 id = trio();
        uint256 cid = report(id, alice, bob, 0);
        vm.prank(bob);
        gf.confess(id, cid);
        warpDays(3);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.closeExpired(id, CASE, cid);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, id));
        gf.closeExpired(id, CASE, 5);
        closeAs(id, alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.closeExpired(id, CASE, cid);
    }

    // ------------------------------------------------------------------ bookkeeping
    function test_Bookkeeping_OpenAndConfirmedCounters() public {
        uint256 id = quad();
        uint256 c1 = report(id, alice, bob, 0);
        uint256 c2 = report(id, carol, bob, 1);
        assertEq(mem(id, bob).openCases, 2);
        assertEq(mem(id, bob).confirmedCases, 0);
        vm.prank(bob);
        gf.confess(id, c1);
        assertEq(mem(id, bob).openCases, 2);
        assertEq(mem(id, bob).confirmedCases, 1);
        vm.warp(cv(id, c2).ballot.deadline);
        gf.closeExpired(id, CASE, c2);
        assertEq(mem(id, bob).openCases, 1);
        assertEq(mem(id, bob).confirmedCases, 1);
        assertEq(mem(id, alice).openCases, 0, "reporter is not charged");
    }

    function test_Bookkeeping_OldMembershipCaseDoesNotTouchNewCounters() public {
        uint256 id = aged();
        uint256 cid = report(id, alice, bob, 0);
        vm.warp(t + 48 hours);
        leaveAs(id, bob); // Voting case no longer blocks after openUntil
        assertFalse(mem(id, bob).joined);
        assertEq(mem(id, bob).openCases, 0);
        warpDays(7);
        joinCode(id, bob, 10 * U);
        gf.closeExpired(id, CASE, cid);
        assertEq(uint8(cstatus(id, cid)), uint8(GroupFund.CaseStatus.Rejected));
        assertEq(mem(id, bob).openCases, 0, "no underflow or carry-over");
        assertEq(mem(id, bob).confirmedCases, 0);
    }

    // ------------------------------------------------------------------ exit blocks
    function test_ExitBlock_VotingBlocksLeaveOnlyUntilOpenUntil() public {
        uint256 id = aged();
        report(id, alice, bob, 0);
        GroupFund.Member memory m = mem(id, bob);
        assertEq(m.openUntil, t + 48 hours);
        assertEq(m.exitFreeFrom, t + 48 hours + 3 days);
        expectOpenCases(id, 1);
        vm.warp(t + 48 hours - 1);
        expectOpenCases(id, 1);
        vm.warp(t + 48 hours);
        uint256 before = bal(bob);
        leaveAs(id, bob);
        assertEq(bal(bob) - before, 10 * U);
        assertFalse(mem(id, bob).joined);
    }

    function test_ExitBlock_ReportsInsideFreeWindowDoNotExtend() public {
        uint256 id = aged();
        report(id, alice, bob, 0);
        GroupFund.Member memory m0 = mem(id, bob);
        vm.warp(t + 60 hours);
        report(id, carol, bob, 0);
        vm.warp(t + 120 hours - 1);
        report(id, dave, bob, 0);
        GroupFund.Member memory m = mem(id, bob);
        assertEq(m.openCases, 3);
        assertEq(m.openUntil, m0.openUntil, "openUntil not extended");
        assertEq(m.exitFreeFrom, m0.exitFreeFrom, "free window not moved");
        leaveAs(id, bob); // accused always gets the exit window despite fresh Voting cases
        assertFalse(mem(id, bob).joined);
    }

    function test_ExitBlock_ReportAtExitFreeFromOpensNewWindow() public {
        uint256 id = aged();
        report(id, alice, bob, 0);
        vm.warp(t + 120 hours);
        report(id, carol, bob, 0);
        GroupFund.Member memory m = mem(id, bob);
        assertEq(m.openUntil, t + 120 hours + 48 hours);
        assertEq(m.exitFreeFrom, t + 120 hours + 48 hours + 3 days);
        expectOpenCases(id, 2);
        vm.warp(t + 168 hours);
        leaveAs(id, bob);
        assertFalse(mem(id, bob).joined);
    }

    function test_ExitBlock_RejectedAndExpiredCasesStopBlocking() public {
        uint256 id = aged();
        uint256 c1 = report(id, alice, bob, 0);
        castCase(id, carol, c1, false);
        castCase(id, dave, c1, false); // early reject
        assertEq(mem(id, bob).openCases, 0);
        leaveAs(id, bob); // immediately, well inside the old openUntil
        assertFalse(mem(id, bob).joined);
    }

    function test_ExitBlock_ConfirmedAlwaysBlocksLeaveAndKick() public {
        uint256 id = aged();
        uint256 cid = report(id, alice, bob, 0);
        vm.prank(bob);
        gf.confess(id, cid);
        warpDays(30);
        expectOpenCases(id, 1);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.OpenCases.selector, id, 1));
        gf.kick(id, bob);
        closeAs(id, alice); // a closed fund does not lift the block either
        expectOpenCases(id, 1);
        assertTrue(mem(id, bob).joined);
    }

    function test_ExitBlock_SpinningBlocksUntilFinalized() public {
        uint256 id = aged();
        uint256 cid = report(id, alice, bob, 1);
        vm.prank(bob);
        gf.confess(id, cid);
        vm.prank(bob);
        gf.commitSpin(id, cid);
        warpDays(10);
        expectOpenCases(id, 1);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.OpenCases.selector, id, 1));
        gf.kick(id, bob);
        vm.roll(block.number + 2);
        gf.finalizeSpin(id, cid);
        assertEq(mem(id, bob).openCases, 0);
        assertEq(mem(id, bob).confirmedCases, 0);
        leaveAs(id, bob);
        assertFalse(mem(id, bob).joined);
    }

    function test_ExitBlock_VotingCaseDoesNotBlockKick() public {
        uint256 id = aged();
        uint256 cid = report(id, alice, bob, 0);
        vm.prank(alice);
        gf.kick(id, bob);
        assertFalse(mem(id, bob).joined);
        assertEq(mem(id, bob).openCases, 0);
        warpDays(3);
        gf.closeExpired(id, CASE, cid);
        assertEq(mem(id, bob).openCases, 0);
        assertEq(uint8(cstatus(id, cid)), uint8(GroupFund.CaseStatus.Rejected));
    }

    function test_ExitBlock_ClosedFundIgnoresVotingCases() public {
        uint256 id = aged();
        report(id, alice, bob, 0);
        closeAs(id, alice);
        leaveAs(id, bob);
        assertFalse(mem(id, bob).joined);
    }
}
