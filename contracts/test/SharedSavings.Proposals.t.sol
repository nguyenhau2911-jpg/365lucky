// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {SharedSavingsBase} from "./SharedSavings.Base.t.sol";
import {SharedSavings} from "../SharedSavings.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract SharedSavingsProposalsTest is SharedSavingsBase {
    uint256 internal id;
    address internal recipient = makeAddr("recipient");

    function setUp() public override {
        super.setUp();
        id = _create(3, 2); // alice, bob, carol, threshold 2
        _deposit(id, alice, 600e6);
        _deposit(id, bob, 400e6);
    }

    // ---------------------------------------------------------------- Withdraw happy
    function test_Withdraw_FullFlowExactPayout() public {
        uint256 t0 = block.timestamp;
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 300e6);
        assertEq(pid, 1);
        assertEq(ss.proposalCount(id), 1);

        SharedSavings.ProposalView memory pv = ss.getProposal(id, pid);
        assertEq(uint8(pv.state), uint8(SharedSavings.ProposalState.Waiting));
        assertEq(pv.currentApprovals, 1); // proposer auto-approval

        _approve(id, pid, bob);
        pv = ss.getProposal(id, pid);
        assertEq(uint8(pv.state), uint8(SharedSavings.ProposalState.Ready));
        assertEq(pv.currentApprovals, 2);
        // nothing moved yet
        assertEq(usdc.balanceOf(recipient), 0);

        _execute(id, pid, carol); // any member may execute
        assertEq(usdc.balanceOf(recipient), 300e6);
        assertEq(usdc.balanceOf(address(ss)), 700e6);
        assertEq(_vaultBalance(id), 700e6);
        // contributions are lifetime and untouched by withdrawals
        assertEq(ss.contributionOf(id, alice), 600e6);
        assertEq(ss.contributionOf(id, bob), 400e6);
        pv = ss.getProposal(id, pid);
        assertEq(uint8(pv.state), uint8(SharedSavings.ProposalState.Executed));
        assertEq(uint8(pv.status), uint8(SharedSavings.Status.Executed));
        assertEq(pv.expiresAt, t0 + 7 days);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.ProposalNotPending.selector, id, pid));
        ss.execute(id, pid);
    }

    function test_Withdraw_Events() public {
        vm.warp(5_000);
        vm.expectEmit(true, true, true, true, address(ss));
        emit SharedSavings.ProposalCreated(id, 1, alice, WITHDRAW, recipient, 10e6, "why", uint64(5_000 + 7 days));
        vm.expectEmit(true, true, true, true, address(ss));
        emit SharedSavings.ProposalApproved(id, 1, alice, 1);
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 10e6);

        vm.expectEmit(true, true, true, true, address(ss));
        emit SharedSavings.ProposalApproved(id, pid, bob, 2);
        _approve(id, pid, bob);

        vm.expectEmit(true, true, true, true, address(ss));
        emit SharedSavings.ProposalExecuted(id, pid, carol);
        vm.expectEmit(true, true, false, true, address(usdc));
        emit IERC20.Transfer(address(ss), recipient, 10e6);
        _execute(id, pid, carol);
    }

    function test_Withdraw_WholeBalance() public {
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 1_000e6);
        _approve(id, pid, bob);
        _execute(id, pid, alice);
        assertEq(_vaultBalance(id), 0);
        assertEq(usdc.balanceOf(address(ss)), 0);
        assertEq(usdc.balanceOf(recipient), 1_000e6);
    }

    function test_Withdraw_ToProposerOrMemberAllowed() public {
        uint256 pid = _propose(id, alice, WITHDRAW, alice, 5e6);
        _approve(id, pid, bob);
        _execute(id, pid, bob);
        assertEq(usdc.balanceOf(alice), 5e6);
    }

    // ---------------------------------------------------------------- Withdraw validation
    function test_Withdraw_RecipientProxyRejected() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidRecipient.selector, address(ss)));
        ss.propose(id, WITHDRAW, address(ss), 1e6, "x");
    }

    function test_Withdraw_ZeroRecipientRejected() public {
        vm.prank(alice);
        vm.expectRevert(SharedSavings.ZeroAddress.selector);
        ss.propose(id, WITHDRAW, address(0), 1e6, "x");
    }

    function test_Withdraw_ZeroAmountRejected() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidAmount.selector, 0));
        ss.propose(id, WITHDRAW, recipient, 0, "x");
    }

    function test_Withdraw_AmountAboveBalanceRevertsAtExecuteNotPropose() public {
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 1_000e6 + 1);
        _approve(id, pid, bob);
        vm.prank(carol);
        vm.expectRevert(
            abi.encodeWithSelector(SharedSavings.InsufficientBalance.selector, id, uint128(1_000e6), uint128(1_000e6 + 1))
        );
        ss.execute(id, pid);
        // revert rolled everything back: still pending, funds intact
        assertEq(uint8(ss.getProposal(id, pid).status), uint8(SharedSavings.Status.Pending));
        assertEq(usdc.balanceOf(address(ss)), 1_000e6);
        // topping up makes it executable
        _deposit(id, carol, 1);
        _execute(id, pid, carol);
        assertEq(usdc.balanceOf(recipient), 1_000e6 + 1);
    }

    function test_Withdraw_CannotDrainOtherVault() public {
        uint256 other = _create(2, 2);
        _deposit(other, alice, 50e6);
        // vault `id` has 1000e6; vault `other` only 50e6 even though the proxy holds 1050e6
        uint256 pid = _propose(other, alice, WITHDRAW, recipient, 51e6);
        _approve(other, pid, bob);
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(SharedSavings.InsufficientBalance.selector, other, uint128(50e6), uint128(51e6))
        );
        ss.execute(other, pid);
    }

    function test_Propose_ReasonLength() public {
        vm.prank(alice);
        ss.propose(id, WITHDRAW, recipient, 1, _longStr(140, "r"));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.ReasonTooLong.selector, 141));
        ss.propose(id, WITHDRAW, recipient, 1, _longStr(141, "r"));
    }

    // ---------------------------------------------------------------- access control
    function test_NonMemberCannotProposeApproveExecuteCancel() public {
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 1e6);
        _approve(id, pid, bob);
        bytes memory err = abi.encodeWithSelector(SharedSavings.NotMember.selector, id, stranger);
        vm.startPrank(stranger);
        vm.expectRevert(err);
        ss.propose(id, WITHDRAW, recipient, 1e6, "x");
        vm.expectRevert(err);
        ss.approve(id, pid);
        vm.expectRevert(err);
        ss.execute(id, pid);
        vm.expectRevert(err);
        ss.cancel(id, pid);
        vm.stopPrank();
    }

    function test_ProposalNotFound() public {
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.ProposalNotFound.selector, 0));
        ss.approve(id, 0);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.ProposalNotFound.selector, 1));
        ss.execute(id, 1);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.ProposalNotFound.selector, 1));
        ss.cancel(id, 1);
        vm.stopPrank();
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.ProposalNotFound.selector, 1));
        ss.getProposal(id, 1);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.ProposalNotFound.selector, 1));
        ss.approvedBy(id, 1, alice);
    }

    // ---------------------------------------------------------------- approvals
    function test_ProposerAutoApprovalCountsAsOne() public {
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 1e6);
        assertTrue(ss.approvedBy(id, pid, alice));
        assertFalse(ss.approvedBy(id, pid, bob));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InsufficientApprovals.selector, id, pid, 1, 2));
        ss.execute(id, pid);
    }

    function test_OneApprovalPerMember() public {
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 1e6);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.AlreadyApproved.selector, id, pid, alice));
        ss.approve(id, pid);
        _approve(id, pid, bob);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.AlreadyApproved.selector, id, pid, bob));
        ss.approve(id, pid);
        assertEq(ss.getProposal(id, pid).currentApprovals, 2);
    }

    function test_ExecuteRevertsWithoutEnoughApprovals_AllMembersThreshold() public {
        uint256 v5 = _create(5, 5);
        _deposit(v5, alice, 10e6);
        uint256 pid = _propose(v5, alice, WITHDRAW, recipient, 1e6);
        for (uint256 i = 1; i < 4; ++i) {
            _approve(v5, pid, actors[i]);
            vm.prank(alice);
            vm.expectRevert(
                abi.encodeWithSelector(SharedSavings.InsufficientApprovals.selector, v5, pid, uint8(i + 1), uint8(5))
            );
            ss.execute(v5, pid);
        }
        _approve(v5, pid, actors[4]);
        _execute(v5, pid, alice);
        assertEq(usdc.balanceOf(recipient), 1e6);
    }

    function test_ApproveEmitsRunningCount() public {
        uint256 v4 = _create(4, 4);
        uint256 pid = _propose(v4, alice, WITHDRAW, recipient, 1);
        vm.expectEmit(true, true, true, true, address(ss));
        emit SharedSavings.ProposalApproved(v4, pid, bob, 2);
        _approve(v4, pid, bob);
        vm.expectEmit(true, true, true, true, address(ss));
        emit SharedSavings.ProposalApproved(v4, pid, carol, 3);
        _approve(v4, pid, carol);
    }

    // ---------------------------------------------------------------- cancel
    function test_CancelByProposer() public {
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 1e6);
        _approve(id, pid, bob);
        vm.expectEmit(true, true, true, true, address(ss));
        emit SharedSavings.ProposalCancelled(id, pid, alice);
        vm.prank(alice);
        ss.cancel(id, pid);

        SharedSavings.ProposalView memory pv = ss.getProposal(id, pid);
        assertEq(uint8(pv.state), uint8(SharedSavings.ProposalState.Cancelled));
        assertEq(uint8(pv.status), uint8(SharedSavings.Status.Cancelled));

        bytes memory err = abi.encodeWithSelector(SharedSavings.ProposalNotPending.selector, id, pid);
        vm.prank(carol);
        vm.expectRevert(err);
        ss.approve(id, pid);
        vm.prank(alice);
        vm.expectRevert(err);
        ss.execute(id, pid);
        vm.prank(alice);
        vm.expectRevert(err);
        ss.cancel(id, pid);
        assertEq(usdc.balanceOf(recipient), 0);
    }

    function test_CancelByNonProposerMemberReverts() public {
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 1e6);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.NotProposer.selector, id, pid, bob));
        ss.cancel(id, pid);
        // approver is still not the proposer
        _approve(id, pid, carol);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.NotProposer.selector, id, pid, carol));
        ss.cancel(id, pid);
    }

    function test_CancelAfterExecutionReverts() public {
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 1e6);
        _approve(id, pid, bob);
        _execute(id, pid, alice);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.ProposalNotPending.selector, id, pid));
        ss.cancel(id, pid);
    }

    // ---------------------------------------------------------------- expiry
    function test_Expiry_ApproveAndExecuteRevertAfterExpiry() public {
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 1e6);
        _approve(id, pid, bob); // already Ready
        uint64 exp = ss.getProposal(id, pid).expiresAt;
        vm.warp(exp + 1);

        SharedSavings.ProposalView memory pv = ss.getProposal(id, pid);
        assertEq(uint8(pv.state), uint8(SharedSavings.ProposalState.Expired)); // even with enough approvals
        assertEq(uint8(pv.status), uint8(SharedSavings.Status.Pending));
        assertEq(pv.currentApprovals, 2);

        bytes memory err = abi.encodeWithSelector(SharedSavings.ProposalExpired.selector, id, pid);
        vm.prank(carol);
        vm.expectRevert(err);
        ss.approve(id, pid);
        vm.prank(alice);
        vm.expectRevert(err);
        ss.execute(id, pid);
        assertEq(usdc.balanceOf(recipient), 0);
    }

    function test_Expiry_ExactBoundaryStillValid() public {
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 1e6);
        uint64 exp = ss.getProposal(id, pid).expiresAt;
        vm.warp(exp); // block.timestamp == expiresAt is not yet expired
        assertEq(uint8(ss.getProposal(id, pid).state), uint8(SharedSavings.ProposalState.Waiting));
        _approve(id, pid, bob);
        _execute(id, pid, alice);
        assertEq(usdc.balanceOf(recipient), 1e6);
    }

    function test_Expiry_ProposerCanStillCancelExpired() public {
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 1e6);
        vm.warp(block.timestamp + 7 days + 1);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.NotProposer.selector, id, pid, bob));
        ss.cancel(id, pid);
        vm.expectEmit(true, true, true, true, address(ss));
        emit SharedSavings.ProposalCancelled(id, pid, alice);
        vm.prank(alice);
        ss.cancel(id, pid);
        assertEq(uint8(ss.getProposal(id, pid).state), uint8(SharedSavings.ProposalState.Cancelled));
    }

    // ---------------------------------------------------------------- ProposalView content
    function test_ProposalView_FieldsPerKind() public {
        uint256 v4 = _create(4, 2);
        vm.prank(alice);
        uint256 p1 = ss.propose(v4, WITHDRAW, recipient, 7e6, "pay");
        vm.prank(alice);
        uint256 p2 = ss.propose(v4, ADD, erin, 0, "add");
        vm.prank(alice);
        uint256 p3 = ss.propose(v4, REMOVE, dave, 0, "rm");
        vm.prank(alice);
        uint256 p4 = ss.propose(v4, SETTHR, address(0), 3, "thr");

        SharedSavings.ProposalView memory a = ss.getProposal(v4, p1);
        assertEq(uint8(a.kind), uint8(WITHDRAW));
        assertEq(a.proposer, alice);
        assertEq(a.to, recipient);
        assertEq(a.amount, 7e6);
        assertEq(a.memberArg, address(0));
        assertEq(a.newThreshold, 0);
        assertEq(a.reason, "pay");

        SharedSavings.ProposalView memory b = ss.getProposal(v4, p2);
        assertEq(uint8(b.kind), uint8(ADD));
        assertEq(b.memberArg, erin);
        assertEq(b.to, address(0));
        assertEq(b.amount, 0);

        SharedSavings.ProposalView memory c = ss.getProposal(v4, p3);
        assertEq(uint8(c.kind), uint8(REMOVE));
        assertEq(c.memberArg, dave);

        SharedSavings.ProposalView memory d = ss.getProposal(v4, p4);
        assertEq(uint8(d.kind), uint8(SETTHR));
        assertEq(d.newThreshold, 3);
        assertEq(d.amount, 0);
        assertEq(d.createdAt, uint64(block.timestamp));
        assertEq(d.expiresAt, uint64(block.timestamp + 7 days));
    }

    // ---------------------------------------------------------------- pagination
    function _makeProposals(uint256 count) internal {
        vm.startPrank(alice);
        for (uint256 i = 1; i <= count; ++i) {
            ss.propose(id, WITHDRAW, recipient, uint128(i), "p");
        }
        vm.stopPrank();
    }

    function test_GetProposals_LimitCappedAt50() public {
        _makeProposals(60);
        SharedSavings.ProposalView[] memory page = ss.getProposals(id, 0, 1000);
        assertEq(page.length, 50);
        assertEq(page[0].amount, 1);
        assertEq(page[49].amount, 50);
        page = ss.getProposals(id, 0, 50);
        assertEq(page.length, 50);
    }

    function test_GetProposals_OffsetsAndTail() public {
        _makeProposals(60);
        SharedSavings.ProposalView[] memory page = ss.getProposals(id, 50, 50);
        assertEq(page.length, 10);
        assertEq(page[0].amount, 51);
        assertEq(page[9].amount, 60);

        page = ss.getProposals(id, 5, 3);
        assertEq(page.length, 3);
        assertEq(page[0].amount, 6);
        assertEq(page[2].amount, 8);

        assertEq(ss.getProposals(id, 60, 10).length, 0);
        assertEq(ss.getProposals(id, 1000, 10).length, 0);
        assertEq(ss.getProposals(id, 0, 0).length, 0);
    }

    function test_GetProposals_ReportsStatesPerEntry() public {
        uint256 p1 = _propose(id, alice, WITHDRAW, recipient, 1e6); // will execute
        uint256 p2 = _propose(id, alice, WITHDRAW, recipient, 2e6); // will cancel
        uint256 p3 = _propose(id, alice, WITHDRAW, recipient, 3e6); // stays waiting
        _approve(id, p1, bob);
        _execute(id, p1, alice);
        vm.prank(alice);
        ss.cancel(id, p2);
        _approve(id, p3, bob); // Ready

        SharedSavings.ProposalView[] memory page = ss.getProposals(id, 0, 10);
        assertEq(page.length, 3);
        assertEq(uint8(page[0].state), uint8(SharedSavings.ProposalState.Executed));
        assertEq(uint8(page[1].state), uint8(SharedSavings.ProposalState.Cancelled));
        assertEq(uint8(page[2].state), uint8(SharedSavings.ProposalState.Ready));
        vm.warp(block.timestamp + 8 days);
        page = ss.getProposals(id, 0, 10);
        assertEq(uint8(page[0].state), uint8(SharedSavings.ProposalState.Executed));
        assertEq(uint8(page[1].state), uint8(SharedSavings.ProposalState.Cancelled));
        assertEq(uint8(page[2].state), uint8(SharedSavings.ProposalState.Expired));
    }
}
