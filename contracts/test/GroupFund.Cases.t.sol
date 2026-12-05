// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundCasesBase} from "./GroupFund.CasesBase.t.sol";

/// @dev reportViolation and voteCase.
contract GroupFundCasesTest is GroupFundCasesBase {
    // ------------------------------------------------------------------ reportViolation
    function test_Report_StoresSnapshotAutoVotesAndEmits() public {
        uint256 id = trio();
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.CaseReported(id, 1, bob, alice, 0, "note");
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.CaseVoted(id, 1, alice, true);
        uint256 cid = report(id, alice, bob, 0);
        assertEq(cid, 1);
        GroupFund.CaseView memory c = cv(id, cid);
        assertEq(c.accused, bob);
        assertEq(c.reporter, alice);
        assertEq(c.ruleId, 0);
        assertEq(c.minFine, 1 * U);
        assertEq(c.maxFine, 5 * U);
        assertFalse(c.allowWaive);
        assertEq(c.ballot.eligible, 2, "accused is not a voter");
        assertEq(c.ballot.needed, 2);
        assertEq(c.ballot.yes, 1, "reporter auto-yes");
        assertEq(c.ballot.no, 0);
        assertEq(c.ballot.deadline, block.timestamp + 48 hours);
        assertEq(uint8(c.status), uint8(GroupFund.CaseStatus.Voting));
        assertEq(fv(id).caseCount, 1);
        assertEq(mem(id, bob).openCases, 1);
        assertEq(mem(id, bob).confirmedCases, 0);
    }

    function test_Report_AccusedIsNotAVoter() public {
        uint256 id = trio();
        uint256 cid = report(id, alice, bob, 0);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotEligible.selector, id, cid));
        gf.voteCase(id, cid, false);
    }

    function test_Report_SelfReportReverts() public {
        uint256 id = trio();
        vm.prank(bob);
        vm.expectRevert(GroupFund.SelfReport.selector);
        gf.reportViolation(id, bob, 0, "me");
    }

    function test_Report_MembershipRequirements() public {
        uint256 id = trio();
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.reportViolation(id, bob, 0, "x");
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.reportViolation(id, stranger, 0, "x");
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, 77));
        gf.reportViolation(77, bob, 0, "x");
    }

    function test_Report_NeedsAtLeastTwoMembers() public {
        uint256 id = newFund(); // alice alone
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidMemberCount.selector, 1));
        gf.reportViolation(id, bob, 0, "x");
    }

    function test_Report_RuleMustBeActive() public {
        uint256 id = trio();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RuleNotActive.selector, id, 9));
        gf.reportViolation(id, bob, 9, "x");
        applyRule(id, REMOVE, 0, blank());
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RuleNotActive.selector, id, 0));
        gf.reportViolation(id, bob, 0, "x");
    }

    function test_Report_NoteByteLimit() public {
        uint256 id = trio();
        vm.prank(alice);
        gf.reportViolation(id, bob, 0, string(new bytes(140)));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TextTooLong.selector, 141));
        gf.reportViolation(id, carol, 0, string(new bytes(141)));
    }

    function test_Report_ClosedFundReverts() public {
        uint256 id = trio();
        closeAs(id, alice);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.reportViolation(id, bob, 0, "x");
    }

    function test_Report_SnapshotSurvivesRuleEdit() public {
        uint256 id = trio();
        uint256 cid = report(id, alice, bob, 0);
        applyRule(id, EDIT, 0, ri("Quiet", "d", 2 * U, 4 * U));
        GroupFund.CaseView memory c = cv(id, cid);
        assertEq(c.minFine, 1 * U);
        assertEq(c.maxFine, 5 * U);
        assertEq(gf.getRule(id, 0).minFine, 2 * U);
        // a new case sees the edited terms
        uint256 c2 = report(id, carol, bob, 0);
        assertEq(cv(id, c2).minFine, 2 * U);
        assertEq(cv(id, c2).maxFine, 4 * U);
    }

    function test_Report_SnapshotsAllowWaive() public {
        uint256 id = waiveFund(10 * U);
        joinAll(id, 1);
        uint256 cid = report(id, alice, bob, 0);
        assertTrue(cv(id, cid).allowWaive);
        assertEq(cv(id, cid).maxFine, 100 * U);
    }

    function test_Report_CooldownSevenDaysPerReporterAccusedPair() public {
        uint256 id = trio();
        uint64 first = uint64(block.timestamp);
        report(id, alice, bob, 0);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.ReportCooldown.selector, id, first + 7 days));
        gf.reportViolation(id, bob, 0, "again");
        // other pairs are unaffected
        report(id, alice, carol, 0);
        report(id, bob, alice, 0);
        report(id, carol, bob, 0);
        vm.warp(first + 7 days - 1);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.ReportCooldown.selector, id, first + 7 days));
        gf.reportViolation(id, bob, 0, "again");
        vm.warp(first + 7 days);
        uint256 cid = report(id, alice, bob, 0);
        assertEq(cid, 5);
    }

    function test_Report_TwoMemberFundConfirmsImmediately() public {
        uint256 id = newFund();
        joinAll(id, 1);
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.CaseConfirmed(id, 1, alice);
        uint256 cid = report(id, alice, bob, 1);
        GroupFund.CaseView memory c = cv(id, cid);
        assertEq(c.ballot.eligible, 1);
        assertEq(c.ballot.needed, 1);
        assertEq(uint8(c.status), uint8(GroupFund.CaseStatus.Confirmed));
        assertEq(c.confirmedAt, block.timestamp);
        assertEq(mem(id, bob).confirmedCases, 1);
        assertEq(mem(id, bob).openCases, 1);
    }

    // ------------------------------------------------------------------ voteCase
    function test_Vote_EarlyConfirmWhenYesReachesNeeded() public {
        uint256 id = quad(); // bob accused: eligible 3, needed 2
        uint256 cid = report(id, alice, bob, 0);
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.CaseVoted(id, cid, carol, true);
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.CaseConfirmed(id, cid, carol);
        castCase(id, carol, cid, true);
        GroupFund.CaseView memory c = cv(id, cid);
        assertEq(uint8(c.status), uint8(GroupFund.CaseStatus.Confirmed));
        assertEq(c.ballot.yes, 2);
        assertEq(c.confirmedAt, block.timestamp);
        assertEq(mem(id, bob).confirmedCases, 1);
        assertEq(mem(id, bob).openCases, 1);
        vm.prank(dave);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.voteCase(id, cid, true);
    }

    function test_Vote_EarlyRejectWhenMajorityUnreachable() public {
        uint256 id = quad(); // eligible 3, needed 2, reject at 2 no
        uint256 cid = report(id, alice, bob, 0);
        castCase(id, carol, cid, false);
        assertEq(uint8(cstatus(id, cid)), uint8(GroupFund.CaseStatus.Voting), "1 yes 1 no still open");
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.Rejected(id, CASE, cid);
        castCase(id, dave, cid, false);
        assertEq(uint8(cstatus(id, cid)), uint8(GroupFund.CaseStatus.Rejected));
        assertEq(mem(id, bob).openCases, 0);
        assertEq(mem(id, bob).confirmedCases, 0);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 2));
        gf.voteCase(id, cid, true);
    }

    function test_Vote_OnceOnly() public {
        uint256 id = quad();
        uint256 cid = report(id, alice, bob, 0);
        vm.prank(alice); // the reporter already voted yes
        vm.expectRevert(abi.encodeWithSelector(GroupFund.AlreadyVoted.selector, id, cid));
        gf.voteCase(id, cid, true);
        castCase(id, carol, cid, false);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.AlreadyVoted.selector, id, cid));
        gf.voteCase(id, cid, true);
        assertEq(cv(id, cid).ballot.no, 1);
    }

    function test_Vote_OnlyOriginalVotersWhoAreStillMembers() public {
        uint256 id = trio();
        uint256 cid = report(id, alice, bob, 0);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.voteCase(id, cid, true);
        joinCode(id, dave, 10 * U); // joined after the report: not in the snapshot
        vm.prank(dave);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotEligible.selector, id, cid));
        gf.voteCase(id, cid, true);
        warpDays(1);
        leaveAs(id, carol);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, carol));
        gf.voteCase(id, cid, true);
    }

    function test_Vote_CaseSurvivesMembershipChanges() public {
        uint256 id = quad();
        uint256 cid = report(id, alice, bob, 0);
        joinCode(id, erin, 10 * U); // epoch change does not stale a case
        castCase(id, carol, cid, true);
        assertEq(uint8(cstatus(id, cid)), uint8(GroupFund.CaseStatus.Confirmed));
    }

    function test_Vote_ExpiresAtFortyEightHours() public {
        uint256 id = quad();
        uint256 cid = report(id, alice, bob, 0);
        uint64 deadline = cv(id, cid).ballot.deadline;
        vm.warp(deadline - 1);
        castCase(id, carol, cid, false); // last second still counts
        vm.warp(deadline);
        vm.prank(dave);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.VoteExpired.selector, id, deadline));
        gf.voteCase(id, cid, true);
    }

    function test_Vote_UnknownCaseAndClosedFund() public {
        uint256 id = trio();
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, id));
        gf.voteCase(id, 0, true);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, id));
        gf.voteCase(id, 1, true);
        uint256 cid = report(id, alice, bob, 0);
        closeAs(id, alice);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.voteCase(id, cid, true);
    }

    function testFuzz_Vote_NeededIsHalfPlusOneOfNonAccused(uint8 members) public {
        members = uint8(bound(members, 3, 5));
        uint256 id = newFund();
        joinAll(id, members - 1);
        uint256 cid = report(id, alice, bob, 0);
        GroupFund.BallotView memory b = cv(id, cid).ballot;
        assertEq(b.eligible, members - 1);
        assertEq(b.needed, (members - 1) / 2 + 1);
        assertEq(b.yes, 1);
    }
}
