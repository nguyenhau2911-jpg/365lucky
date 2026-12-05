// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundRulesBase} from "./GroupFund.RulesBase.t.sol";

/// @dev Rule limits, staleness, expiry and joining after a rule change.
contract GroupFundRulesLifecycleTest is GroupFundRulesBase {
    // ------------------------------------------------------------------ rule count limits
    function test_Limits_ActiveRulesCappedAtTwenty() public {
        uint256 id = limitFund(20);
        assertEq(fv(id).activeRules, 20);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidRuleCount.selector, 21));
        gf.proposeRule(id, ADD, 0, quiet());
        // Edit and Remove stay possible at the cap
        applyRule(id, EDIT, 0, quiet());
        applyRule(id, REMOVE, 1, blank());
        assertEq(fv(id).activeRules, 19);
    }

    function test_Limits_ProposalAddedWhenFullFailsAtApply() public {
        uint256 id = limitFund(19);
        uint256 p1 = propose(id, bob, ADD, 0, quiet());
        uint256 p2 = propose(id, bob, ADD, 0, ri("Other", "d", 1 * U, 2 * U));
        voteAs(id, alice, p1, true, quiet());
        voteAs(id, carol, p1, true, quiet());
        assertEq(fv(id).activeRules, 20);
        voteAs(id, alice, p2, true, ri("Other", "d", 1 * U, 2 * U));
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidRuleCount.selector, 21));
        gf.voteRule(id, p2, true, "Other", "d");
        assertEq(uint8(status(id, p2)), uint8(GroupFund.ProposalStatus.Pending));
    }

    function test_Limits_LifetimeSlotsCappedAtForty() public {
        uint256 id = limitFund(20);
        for (uint256 i; i < 20; ++i) applyRule(id, REMOVE, i, blank());
        assertEq(fv(id).activeRules, 0);
        assertEq(fv(id).ruleCount, 20);
        for (uint256 i; i < 20; ++i) applyRule(id, ADD, 0, ri(string.concat("New", vm.toString(i)), "d", 1 * U, 2 * U));
        assertEq(fv(id).activeRules, 20);
        assertEq(fv(id).ruleCount, 40);
        applyRule(id, REMOVE, 20, blank()); // active 19, but all 40 slots used
        assertEq(fv(id).activeRules, 19);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidRuleCount.selector, 41));
        gf.proposeRule(id, ADD, 0, quiet());
    }

    // ------------------------------------------------------------------ staleness and expiry
    function test_Stale_AfterJoinVoteRevertsAndCloseExpiredWorksImmediately() public {
        uint256 id = newFund();
        joinAll(id, 1);
        uint256 pid = propose(id, bob, ADD, 0, quiet());
        joinCode(id, carol, 10 * U); // membership change
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.StaleProposal.selector, id, pid));
        gf.voteRule(id, pid, true, "Quiet", "No phones at dinner");
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.Rejected(id, GroupFund.VoteKind.Rule, pid);
        vm.prank(stranger);
        gf.closeExpired(id, GroupFund.VoteKind.Rule, pid);
        assertEq(uint8(status(id, pid)), uint8(GroupFund.ProposalStatus.Rejected));
    }

    function test_Stale_AfterKickAndAfterLeave() public {
        uint256 id = trio();
        uint256 p1 = propose(id, bob, ADD, 0, quiet());
        vm.prank(alice);
        gf.kick(id, carol);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.StaleProposal.selector, id, p1));
        gf.voteRule(id, p1, true, "Quiet", "No phones at dinner");
        uint256 p2 = propose(id, bob, ADD, 0, quiet()); // fresh again
        voteAs(id, alice, p2, true, quiet());
        warpDays(1);
        leaveAs(id, bob);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.StaleProposal.selector, id, p2));
        gf.voteRule(id, p2, true, "Quiet", "No phones at dinner");
        gf.closeExpired(id, GroupFund.VoteKind.Rule, p2);
        assertEq(uint8(status(id, p2)), uint8(GroupFund.ProposalStatus.Rejected));
    }

    function test_CloseExpired_FreshProposalNeedsExpiry() public {
        uint256 id = trio();
        uint256 pid = propose(id, bob, ADD, 0, quiet());
        uint64 deadline = gf.getRuleProposal(id, pid).ballot.deadline;
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TooEarly.selector, deadline));
        gf.closeExpired(id, GroupFund.VoteKind.Rule, pid);
        vm.warp(deadline - 1);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TooEarly.selector, deadline));
        gf.closeExpired(id, GroupFund.VoteKind.Rule, pid);
        vm.warp(deadline);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.Rejected(id, GroupFund.VoteKind.Rule, pid);
        gf.closeExpired(id, GroupFund.VoteKind.Rule, pid);
        assertEq(uint8(status(id, pid)), uint8(GroupFund.ProposalStatus.Rejected));
    }

    function test_Vote_RevertsAfterSevenDaysButWorksJustBefore() public {
        uint256 id = trio();
        uint256 pid = propose(id, bob, ADD, 0, quiet());
        uint64 deadline = gf.getRuleProposal(id, pid).ballot.deadline;
        vm.warp(deadline - 1);
        voteAs(id, alice, pid, true, quiet());
        vm.warp(deadline);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.VoteExpired.selector, id, deadline));
        gf.voteRule(id, pid, true, "Quiet", "No phones at dinner");
    }

    function test_CloseExpired_RuleGuards() public {
        uint256 id = trio();
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, id));
        gf.closeExpired(id, GroupFund.VoteKind.Rule, 1);
        uint256 pid = applyRule(id, ADD, 0, quiet());
        warpDays(8);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.closeExpired(id, GroupFund.VoteKind.Rule, pid); // already applied
        uint256 p2 = propose(id, bob, ADD, 0, ri("Two", "d", 1 * U, 2 * U));
        warpDays(8);
        closeAs(id, alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.closeExpired(id, GroupFund.VoteKind.Rule, p2); // fund closed
    }

    // ------------------------------------------------------------------ joining after a rule change
    function test_Join_AfterRuleChangeMustPassNewHash() public {
        uint256 id = trio();
        bytes32 oldHash = rulesHash(id);
        applyRule(id, ADD, 0, quiet());
        bytes32 newHash = rulesHash(id);
        vm.prank(dave);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RulesChanged.selector, id));
        gf.joinWithCode(id, CODE, oldHash, 10 * U);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.MemberJoined(id, dave, newHash, uint128(10 * U));
        vm.prank(dave);
        gf.joinWithCode(id, CODE, newHash, 10 * U);
        assertTrue(mem(id, dave).joined);
    }
}
