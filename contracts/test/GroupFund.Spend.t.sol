// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundSpendBase} from "./GroupFund.SpendBase.t.sol";

/// @dev proposeSpend and voteSpend.
contract GroupFundSpendTest is GroupFundSpendBase {
    // ------------------------------------------------------------------ proposeSpend
    function test_Propose_SnapshotsBallotAndEmits() public {
        uint256 id = poolFund();
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.SpendProposed(id, 1, carol, sink, uint128(3 * U), "reason");
        uint256 sid = propose(id, carol, 3 * U);
        assertEq(sid, 1);
        GroupFund.SpendView memory s = sv(id, sid);
        assertEq(s.proposer, carol);
        assertEq(s.recipient, sink);
        assertEq(s.amount, 3 * U);
        assertEq(uint8(s.status), uint8(GroupFund.SpendStatus.Pending));
        assertEq(s.ballot.deadline, block.timestamp + 7 days);
        assertEq(s.ballot.eligible, 3);
        assertEq(s.ballot.needed, 2);
        assertEq(s.ballot.yes, 0, "proposer does not auto-vote");
        assertEq(fv(id).spendCount, 1);
    }

    function test_Propose_NeededIsHalfPlusOneOfDebtFreeMembers() public {
        for (uint256 k; k <= 4; ++k) {
            uint256 id = newFund();
            joinAll(id, k);
            uint256 sid = propose(id, alice, 1 * U);
            assertEq(sv(id, sid).ballot.eligible, k + 1);
            assertEq(sv(id, sid).ballot.needed, (k + 1) / 2 + 1);
        }
    }

    function test_Propose_BallotExcludesIndebtedMembers() public {
        uint256 id = debtTrio();
        uint256 sid = propose(id, alice, 1 * U);
        assertEq(sv(id, sid).ballot.eligible, 2);
        assertEq(sv(id, sid).ballot.needed, 2);
    }

    function test_Propose_RevertsForNonMemberMissingFundAndClosedFund() public {
        uint256 id = poolFund();
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.proposeSpend(id, 1, sink, "x");
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, 99));
        gf.proposeSpend(99, 1, sink, "x");
        closeAs(id, alice);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.proposeSpend(id, 1, sink, "x");
    }

    function test_Propose_RevertsWhenProposerHasDebt() public {
        uint256 id = debtTrio();
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.DebtOutstanding.selector, id, uint128(4 * U)));
        gf.proposeSpend(id, 1, sink, "x");
    }

    function test_Propose_RevertsOnZeroAmount() public {
        uint256 id = poolFund();
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidAmount.selector, 0));
        gf.proposeSpend(id, 0, sink, "x");
    }

    function test_Propose_RevertsOnBadRecipient() public {
        uint256 id = poolFund();
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidRecipient.selector, address(gf)));
        gf.proposeSpend(id, 1, address(gf), "x");
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidRecipient.selector, address(0)));
        gf.proposeSpend(id, 1, address(0), "x");
    }

    function test_Propose_AmountLimitIsPoolPlusDeposits() public {
        uint256 id = poolFund(); // pool 5 + deposits 25
        assertEq(fv(id).pool + fv(id).totalDeposits, 30 * U);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InsufficientBalance.selector, id, 30 * U));
        gf.proposeSpend(id, uint128(30 * U + 1), sink, "x");
        assertEq(propose(id, carol, 30 * U), 1);
    }

    function test_Propose_ReasonByteLimit() public {
        uint256 id = poolFund();
        vm.prank(carol);
        gf.proposeSpend(id, 1, sink, string(new bytes(140)));
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TextTooLong.selector, 141));
        gf.proposeSpend(id, 1, sink, string(new bytes(141)));
    }

    // ------------------------------------------------------------------ voteSpend
    function test_Vote_CountsYesAndNoAndEmits() public {
        uint256 id = poolFund();
        uint256 sid = propose(id, carol, 3 * U);
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.SpendVoted(id, sid, alice, true);
        vote(id, alice, sid, true);
        vote(id, bob, sid, false);
        assertEq(sv(id, sid).ballot.yes, 1);
        assertEq(sv(id, sid).ballot.no, 1);
        assertEq(uint8(sv(id, sid).status), uint8(GroupFund.SpendStatus.Pending));
    }

    function test_Vote_ProposerMayVoteOnOwnSpend() public {
        uint256 id = poolFund();
        uint256 sid = propose(id, carol, 3 * U);
        vote(id, carol, sid, true);
        assertEq(sv(id, sid).ballot.yes, 1);
    }

    function test_Vote_OnlyOncePerVoter() public {
        uint256 id = poolFund();
        uint256 sid = propose(id, carol, 3 * U);
        vote(id, alice, sid, true);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.AlreadyVoted.selector, id, sid));
        gf.voteSpend(id, sid, false);
    }

    function test_Vote_NonMemberOrMissingSpendReverts() public {
        uint256 id = poolFund();
        uint256 sid = propose(id, carol, 3 * U);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.voteSpend(id, sid, true);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, id));
        gf.voteSpend(id, 7, true);
    }

    function test_Vote_IndebtedMemberCannotVote() public {
        uint256 id = debtTrio();
        uint256 sid = propose(id, alice, 1 * U);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.DebtOutstanding.selector, id, uint128(4 * U)));
        gf.voteSpend(id, sid, true);
    }

    function test_Vote_MemberWhoRepaidAfterSnapshotIsNotEligible() public {
        uint256 id = debtTrio();
        uint256 sid = propose(id, alice, 1 * U);
        depositAs(id, bob, 4 * U); // debt cleared, but bob was not in the snapshot
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotEligible.selector, id, sid));
        gf.voteSpend(id, sid, true);
    }

    function test_Vote_ExpiresAfterSevenDays() public {
        uint256 id = poolFund();
        uint256 sid = propose(id, carol, 3 * U);
        uint64 deadline = sv(id, sid).ballot.deadline;
        vm.warp(deadline - 1);
        vote(id, alice, sid, true);
        vm.warp(deadline);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.VoteExpired.selector, id, deadline));
        gf.voteSpend(id, sid, true);
    }

    function test_Vote_EarlyRejectWhenMajorityImpossible() public {
        uint256 id = poolFund(); // eligible 3, needed 2: two noes end it
        uint256 sid = propose(id, carol, 3 * U);
        vote(id, alice, sid, false);
        assertEq(uint8(sv(id, sid).status), uint8(GroupFund.SpendStatus.Pending));
        vm.expectEmit(true, false, true, true, address(gf));
        emit GroupFund.Rejected(id, SPEND, sid);
        vote(id, bob, sid, false);
        assertEq(uint8(sv(id, sid).status), uint8(GroupFund.SpendStatus.Rejected));
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 2));
        gf.voteSpend(id, sid, true);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 2));
        gf.executeSpend(id, sid);
    }

    function test_Vote_ReachingMajorityLeavesPendingButExecutable() public {
        (uint256 id, uint256 sid) = approved(3 * U);
        assertEq(uint8(sv(id, sid).status), uint8(GroupFund.SpendStatus.Pending));
        assertEq(sv(id, sid).ballot.yes, sv(id, sid).ballot.needed);
        vote(id, carol, sid, false); // late dissent is still recorded but harmless
        exec(id, alice, sid);
        assertEq(uint8(sv(id, sid).status), uint8(GroupFund.SpendStatus.Executed));
    }

}
