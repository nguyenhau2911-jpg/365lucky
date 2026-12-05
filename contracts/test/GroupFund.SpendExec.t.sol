// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundSpendBase} from "./GroupFund.SpendBase.t.sol";

/// @dev executeSpend, cancelSpend and closeExpired(Spend).
contract GroupFundSpendExecTest is GroupFundSpendBase {
    // ------------------------------------------------------------------ executeSpend
    function test_Execute_NeedsEnoughYesVotes() public {
        uint256 id = poolFund();
        uint256 sid = propose(id, carol, 3 * U);
        vote(id, alice, sid, true);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InsufficientVotes.selector, id, sid));
        gf.executeSpend(id, sid);
    }

    function test_Execute_MembersOnly() public {
        (uint256 id, uint256 sid) = approved(3 * U);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.executeSpend(id, sid);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, id));
        gf.executeSpend(id, 9);
    }

    function test_Execute_SmallSpendComesOnlyFromPool() public {
        (uint256 id, uint256 sid) = approved(3 * U);
        uint256 gfBefore = bal(address(gf));
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.SpendExecuted(id, sid, alice);
        exec(id, alice, sid);
        assertEq(fv(id).pool, 2 * U);
        assertEq(fv(id).totalDeposits, 25 * U);
        assertEq(mem(id, alice).deposit, 10 * U);
        assertEq(mem(id, bob).deposit, 5 * U);
        assertEq(mem(id, carol).deposit, 10 * U);
        assertEq(bal(sink), 3 * U);
        assertEq(bal(address(gf)), gfBefore - 3 * U);
    }

    function test_Execute_ExactPoolEmptiesPoolOnly() public {
        (uint256 id, uint256 sid) = approved(5 * U);
        exec(id, bob, sid);
        assertEq(fv(id).pool, 0);
        assertEq(fv(id).totalDeposits, 25 * U);
    }

    function test_Execute_LargeSpendTakesPoolThenProRataDeposits() public {
        (uint256 id, uint256 sid) = approved(15 * U); // pool 5, rest 10 over deposits 10/5/10
        exec(id, alice, sid);
        assertEq(fv(id).pool, 0);
        assertEq(fv(id).totalDeposits, 15 * U);
        assertEq(mem(id, alice).deposit, 6 * U);
        assertEq(mem(id, bob).deposit, 3 * U);
        assertEq(mem(id, carol).deposit, 6 * U);
        assertEq(sumDeposits(id), fv(id).totalDeposits);
        assertEq(bal(sink), 15 * U);
        assertEq(bal(address(gf)), 15 * U, "USDC leaves the proxy exactly once");
    }

    function test_Execute_DustGoesToFirstMembersWithFunds() public {
        (uint256 id, uint256 sid) = approved(5 * U + 3); // rest 3: cuts 1/0/1, dust 1 -> alice
        exec(id, alice, sid);
        assertEq(mem(id, alice).deposit, 10 * U - 2);
        assertEq(mem(id, bob).deposit, 5 * U);
        assertEq(mem(id, carol).deposit, 10 * U - 1);
        assertEq(fv(id).totalDeposits, 25 * U - 3);
        assertEq(sumDeposits(id), fv(id).totalDeposits);
        assertEq(bal(sink), 5 * U + 3);
        assertEq(bal(address(gf)), 30 * U - (5 * U + 3));
    }

    function test_Execute_SingleWeiRestIsAssignedToFirstMember() public {
        (uint256 id, uint256 sid) = approved(5 * U + 1);
        exec(id, alice, sid);
        assertEq(mem(id, alice).deposit, 10 * U - 1);
        assertEq(mem(id, bob).deposit, 5 * U);
        assertEq(mem(id, carol).deposit, 10 * U);
        assertEq(sumDeposits(id), fv(id).totalDeposits);
    }

    function test_Execute_WholeFundLeavesProxyEmpty() public {
        (uint256 id, uint256 sid) = approved(30 * U);
        exec(id, carol, sid);
        assertEq(fv(id).pool, 0);
        assertEq(fv(id).totalDeposits, 0);
        assertEq(sumDeposits(id), 0);
        assertEq(bal(address(gf)), 0);
        assertEq(bal(sink), 30 * U);
    }

    function test_Execute_CannotRunTwice() public {
        (uint256 id, uint256 sid) = approved(3 * U);
        exec(id, alice, sid);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.executeSpend(id, sid);
        assertEq(bal(sink), 3 * U);
    }

    function test_Execute_RevertsAfterVotingWindow() public {
        (uint256 id, uint256 sid) = approved(3 * U);
        uint64 deadline = sv(id, sid).ballot.deadline;
        vm.warp(deadline);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.VoteExpired.selector, id, deadline));
        gf.executeSpend(id, sid);
    }

    function test_Execute_InsufficientBalanceWhenFundDroppedMeanwhile() public {
        (uint256 id, uint256 big) = approved(30 * U);
        uint256 small = propose(id, carol, 10 * U);
        vote(id, alice, small, true);
        vote(id, bob, small, true);
        exec(id, alice, small);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InsufficientBalance.selector, id, 20 * U));
        gf.executeSpend(id, big);
        assertEq(uint8(sv(id, big).status), uint8(GroupFund.SpendStatus.Pending));
    }

    // ------------------------------------------------------------------ cancelSpend
    function test_Cancel_ProposerOnlyWhilePending() public {
        uint256 id = poolFund();
        uint256 sid = propose(id, carol, 3 * U);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotProposer.selector, id, sid));
        gf.cancelSpend(id, sid);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.cancelSpend(id, sid);
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.SpendCancelled(id, sid, carol);
        vm.prank(carol);
        gf.cancelSpend(id, sid);
        assertEq(uint8(sv(id, sid).status), uint8(GroupFund.SpendStatus.Cancelled));
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 3));
        gf.cancelSpend(id, sid);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 3));
        gf.voteSpend(id, sid, true);
    }

    function test_Cancel_NotAfterExecutionButAllowedAfterExpiry() public {
        (uint256 id, uint256 sid) = approved(3 * U);
        exec(id, alice, sid);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.cancelSpend(id, sid);
        uint256 s2 = propose(id, carol, 1 * U);
        warpDays(8);
        vm.prank(carol);
        gf.cancelSpend(id, s2);
        assertEq(uint8(sv(id, s2).status), uint8(GroupFund.SpendStatus.Cancelled));
    }

    // ------------------------------------------------------------------ closeExpired(Spend)
    function test_CloseExpired_OnlyAfterDeadlineAndByAnyone() public {
        uint256 id = poolFund();
        uint256 sid = propose(id, carol, 3 * U);
        uint64 deadline = sv(id, sid).ballot.deadline;
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.TooEarly.selector, deadline));
        gf.closeExpired(id, SPEND, sid);
        vm.warp(deadline);
        vm.expectEmit(true, false, true, true, address(gf));
        emit GroupFund.Rejected(id, SPEND, sid);
        vm.prank(stranger);
        gf.closeExpired(id, SPEND, sid);
        assertEq(uint8(sv(id, sid).status), uint8(GroupFund.SpendStatus.Rejected));
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 2));
        gf.closeExpired(id, SPEND, sid);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, id));
        gf.closeExpired(id, SPEND, 5);
    }
}
