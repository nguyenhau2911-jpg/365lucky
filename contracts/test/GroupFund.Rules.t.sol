// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Vm} from "forge-std/Vm.sol";
import {GroupFund} from "../GroupFund.sol";
import {GroupFundRulesBase} from "./GroupFund.RulesBase.t.sol";

/// @dev Rule proposals and votes: propose, apply, reject.
contract GroupFundRulesTest is GroupFundRulesBase {
    // ------------------------------------------------------------------ propose
    function test_Propose_StoresBallotSnapshotAndEmits() public {
        uint256 id = trio();
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.RuleProposed(id, 1, bob, ADD, 0, quiet());
        uint256 pid = propose(id, bob, ADD, 0, quiet());
        assertEq(pid, 1);
        GroupFund.RuleProposalView memory p = gf.getRuleProposal(id, pid);
        assertEq(p.proposer, bob);
        assertEq(uint8(p.kind), uint8(ADD));
        assertEq(p.rule.minFine, 2 * U);
        assertEq(p.rule.maxFine, 4 * U);
        assertEq(p.rule.textHash, th("Quiet", "No phones at dinner"));
        assertEq(p.ballot.eligible, 3);
        assertEq(p.ballot.needed, 2);
        assertEq(p.ballot.yes, 0, "proposer does not auto-vote");
        assertEq(p.ballot.deadline, block.timestamp + 7 days);
        assertEq(uint8(p.status), uint8(GroupFund.ProposalStatus.Pending));
        assertEq(fv(id).ruleProposalCount, 1);
    }

    function testFuzz_Propose_NeededIsHalfPlusOne(uint8 n) public {
        n = uint8(bound(n, 2, 5));
        uint256 id = newFund();
        joinAll(id, n - 1);
        uint256 pid = propose(id, alice, ADD, 0, quiet());
        GroupFund.BallotView memory b = gf.getRuleProposal(id, pid).ballot;
        assertEq(b.eligible, n);
        assertEq(b.needed, n / 2 + 1);
    }

    function test_Propose_OnlyMembersAndOpenFund() public {
        uint256 id = trio();
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.proposeRule(id, ADD, 0, quiet());
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, 99));
        gf.proposeRule(99, ADD, 0, quiet());
        closeAs(id, alice);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.proposeRule(id, ADD, 0, quiet());
    }

    function test_Propose_EditAndRemoveNeedActiveRule() public {
        uint256 id = trio();
        vm.startPrank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RuleNotActive.selector, id, 7));
        gf.proposeRule(id, EDIT, 7, quiet());
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RuleNotActive.selector, id, 7));
        gf.proposeRule(id, REMOVE, 7, blank());
        vm.stopPrank();
        applyRule(id, REMOVE, 1, blank());
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RuleNotActive.selector, id, 1));
        gf.proposeRule(id, EDIT, 1, quiet());
    }

    function test_Propose_FineRangeEnforcedForAddAndEdit() public {
        uint256 id = trio(); // fineCap = 10 USDC
        vm.startPrank(bob);
        vm.expectRevert(GroupFund.InvalidFineRange.selector);
        gf.proposeRule(id, ADD, 0, ri("Big", "d", 1 * U, 11 * U)); // above fineCap
        vm.expectRevert(GroupFund.InvalidFineRange.selector);
        gf.proposeRule(id, ADD, 0, ri("Inv", "d", 5 * U, 4 * U)); // min > max
        vm.expectRevert(GroupFund.InvalidFineRange.selector);
        gf.proposeRule(id, EDIT, 0, ri("Big", "d", 1 * U, 11 * U));
        gf.proposeRule(id, ADD, 0, ri("Cap", "d", 10 * U, 10 * U)); // exactly the cap is fine
        vm.stopPrank();
    }

    function test_Propose_FineRangeNeverExceedsMaxFineCap() public {
        GroupFund.CreateParams memory p = defaultParams();
        p.fineCap = uint128(100 * U);
        uint256 id = createFund(alice, p, makeRules(), noInvitees(), 10 * U);
        vm.startPrank(alice);
        gf.proposeRule(id, ADD, 0, ri("Max", "d", 0, 100 * U));
        vm.expectRevert(GroupFund.InvalidFineRange.selector);
        gf.proposeRule(id, ADD, 0, ri("Over", "d", 0, 100 * U + 1));
        vm.stopPrank();
    }

    function test_Propose_TextLimits() public {
        uint256 id = trio();
        string memory long41 = "12345678901234567890123456789012345678901";
        vm.startPrank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidName.selector, 0));
        gf.proposeRule(id, ADD, 0, ri("", "d", 1, 2));
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidName.selector, 41));
        gf.proposeRule(id, ADD, 0, ri(long41, "d", 1, 2));
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TextTooLong.selector, 141));
        gf.proposeRule(id, ADD, 0, ri("ok", string(new bytes(141)), 1, 2));
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidName.selector, 41));
        gf.proposeRule(id, REMOVE, 0, ri(long41, "", 0, 0));
        vm.stopPrank();
    }

    // ------------------------------------------------------------------ apply
    function test_Add_AppliesAtMajorityAndEmitsEvents() public {
        uint256 id = trio();
        uint256 pid = propose(id, bob, ADD, 0, quiet());
        voteAs(id, alice, pid, true, quiet());
        assertEq(uint8(status(id, pid)), uint8(GroupFund.ProposalStatus.Pending));
        assertEq(fv(id).rulesVersion, 1);
        bytes32 oldHash = rulesHash(id);

        GroupFund.RuleTerms[] memory t = new GroupFund.RuleTerms[](3);
        t[0] = terms(makeRules()[0]);
        t[1] = terms(makeRules()[1]);
        t[2] = terms(quiet());
        uint256[] memory ids = new uint256[](3);
        ids[1] = 1;
        ids[2] = 2;
        bytes32 expected = keccak256(abi.encode(uint256(2), t, ids));

        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.RuleVoted(id, pid, carol, true);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.RuleApplied(id, pid, expected, 2);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.RuleDefined(id, 2, "Quiet", "No phones at dinner");
        voteAs(id, carol, pid, true, quiet());

        assertEq(uint8(status(id, pid)), uint8(GroupFund.ProposalStatus.Applied));
        assertEq(rulesHash(id), expected);
        assertTrue(expected != oldHash);
        assertEq(fv(id).rulesVersion, 2);
        assertEq(fv(id).activeRules, 3);
        assertEq(fv(id).ruleCount, 3);
        GroupFund.Rule memory r = gf.getRule(id, 2);
        assertTrue(r.active);
        assertEq(r.minFine, 2 * U);
        assertEq(r.maxFine, 4 * U);
        assertEq(gf.getRuleProposal(id, pid).ruleId, 2);
    }

    function test_Edit_ReplacesTermsKeepsId() public {
        uint256 id = trio();
        bytes32 oldHash = rulesHash(id);
        uint256 pid = propose(id, bob, EDIT, 0, quiet());
        voteAs(id, alice, pid, true, quiet());
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.RuleDefined(id, 0, "Quiet", "No phones at dinner");
        voteAs(id, carol, pid, true, quiet());
        GroupFund.Rule memory r = gf.getRule(id, 0);
        assertEq(r.minFine, 2 * U);
        assertEq(r.maxFine, 4 * U);
        assertEq(r.textHash, th("Quiet", "No phones at dinner"));
        assertTrue(r.active);
        assertEq(fv(id).activeRules, 2);
        assertEq(fv(id).ruleCount, 2);
        assertEq(fv(id).rulesVersion, 2);
        assertTrue(rulesHash(id) != oldHash);
    }

    function test_Remove_DeactivatesRuleWithoutRuleDefined() public {
        uint256 id = trio();
        uint256 pid = propose(id, bob, REMOVE, 1, blank());
        voteAs(id, alice, pid, true, blank());
        vm.recordLogs();
        voteAs(id, carol, pid, true, blank());
        Vm.Log[] memory logs = vm.getRecordedLogs();
        bool applied;
        for (uint256 i; i < logs.length; ++i) {
            assertTrue(logs[i].topics[0] != GroupFund.RuleDefined.selector, "no RuleDefined on Remove");
            if (logs[i].topics[0] == GroupFund.RuleApplied.selector) applied = true;
        }
        assertTrue(applied);
        assertFalse(gf.getRule(id, 1).active);
        assertEq(fv(id).activeRules, 1);
        assertEq(fv(id).ruleCount, 2, "history slot is kept");
        assertEq(fv(id).rulesVersion, 2);
        // a removed rule cannot be reported any more
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RuleNotActive.selector, id, 1));
        gf.reportViolation(id, bob, 1, "x");
    }

    function test_Vote_SuppliedTextMustMatchProposedHash() public {
        uint256 id = trio();
        uint256 pid = propose(id, bob, ADD, 0, quiet());
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RulesChanged.selector, id));
        gf.voteRule(id, pid, true, "Loud", "No phones at dinner");
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RulesChanged.selector, id));
        gf.voteRule(id, pid, true, "Quiet", "Phones are fine");
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RulesChanged.selector, id));
        gf.voteRule(id, pid, false, "Quiet", ""); // even a no-vote must carry the exact text
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidName.selector, 0));
        gf.voteRule(id, pid, false, "", ""); // Add/Edit votes need a valid name
        vm.stopPrank();
        assertEq(gf.getRuleProposal(id, pid).ballot.yes, 0);
        voteAs(id, alice, pid, true, quiet());
        assertEq(gf.getRuleProposal(id, pid).ballot.yes, 1);
    }

    function test_Vote_EditTextMustMatchToo() public {
        uint256 id = trio();
        uint256 pid = propose(id, bob, EDIT, 0, quiet());
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RulesChanged.selector, id));
        gf.voteRule(id, pid, true, "Late", "Arrived late to the meetup");
    }

    function test_Vote_EarlyRejectWhenMajorityUnreachable() public {
        uint256 id = trio(); // eligible 3, needed 2 => two no votes reject
        uint256 pid = propose(id, bob, ADD, 0, quiet());
        voteAs(id, alice, pid, false, quiet());
        assertEq(uint8(status(id, pid)), uint8(GroupFund.ProposalStatus.Pending));
        bytes32 h = rulesHash(id);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.Rejected(id, GroupFund.VoteKind.Rule, pid);
        voteAs(id, carol, pid, false, quiet());
        assertEq(uint8(status(id, pid)), uint8(GroupFund.ProposalStatus.Rejected));
        assertEq(rulesHash(id), h, "rules untouched");
        assertEq(fv(id).rulesVersion, 1);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 2));
        gf.voteRule(id, pid, true, "Quiet", "No phones at dinner");
    }

    function test_Vote_FourMembersNeedThree() public {
        uint256 id = newFund();
        joinAll(id, 3);
        uint256 pid = propose(id, alice, ADD, 0, quiet());
        voteAs(id, alice, pid, true, quiet());
        voteAs(id, bob, pid, true, quiet());
        assertEq(uint8(status(id, pid)), uint8(GroupFund.ProposalStatus.Pending), "2 of 4 is not a majority");
        voteAs(id, carol, pid, true, quiet());
        assertEq(uint8(status(id, pid)), uint8(GroupFund.ProposalStatus.Applied));
    }

    function test_Vote_AfterAppliedReverts() public {
        uint256 id = trio();
        uint256 pid = applyRule(id, ADD, 0, quiet());
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.voteRule(id, pid, true, "Quiet", "No phones at dinner");
    }

    function test_Vote_OnceAndOnlyMembers() public {
        uint256 id = trio();
        uint256 pid = propose(id, bob, ADD, 0, quiet());
        voteAs(id, bob, pid, true, quiet()); // proposer may vote like anyone else
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.AlreadyVoted.selector, id, pid));
        gf.voteRule(id, pid, false, "Quiet", "No phones at dinner");
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.voteRule(id, pid, true, "Quiet", "No phones at dinner");
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, id));
        gf.voteRule(id, 9, true, "Quiet", "No phones at dinner");
    }

    function test_Vote_FormerMemberCannotVote() public {
        uint256 id = trio();
        warpDays(1);
        leaveAs(id, carol);
        uint256 pid = propose(id, bob, ADD, 0, quiet());
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, carol));
        gf.voteRule(id, pid, true, "Quiet", "No phones at dinner");
        assertEq(gf.getRuleProposal(id, pid).ballot.eligible, 2);
    }

    function test_Vote_ClosedFundReverts() public {
        uint256 id = trio();
        uint256 pid = propose(id, bob, ADD, 0, quiet());
        closeAs(id, alice);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.voteRule(id, pid, true, "Quiet", "No phones at dinner");
    }

    function test_Apply_EditOfRuleRemovedMeanwhileIsRejectedNotReverted() public {
        uint256 id = trio();
        uint256 edit = propose(id, bob, EDIT, 0, quiet());
        applyRule(id, REMOVE, 0, blank());
        voteAs(id, alice, edit, true, quiet());
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.Rejected(id, GroupFund.VoteKind.Rule, edit);
        voteAs(id, carol, edit, true, quiet());
        assertEq(uint8(status(id, edit)), uint8(GroupFund.ProposalStatus.Rejected));
        assertFalse(gf.getRule(id, 0).active);
        assertEq(fv(id).rulesVersion, 2, "only the removal bumped the version");
    }
}
