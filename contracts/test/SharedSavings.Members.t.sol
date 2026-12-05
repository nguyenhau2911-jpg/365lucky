// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {SharedSavingsBase} from "./SharedSavings.Base.t.sol";
import {SharedSavings} from "../SharedSavings.sol";

contract SharedSavingsMembersTest is SharedSavingsBase {
    // ---------------------------------------------------------------- AddMember
    function test_AddMember_HappyPath() public {
        uint256 id = _create(2, 2);
        uint256 pid = _propose(id, alice, ADD, carol, 0);
        _approve(id, pid, bob);

        vm.expectEmit(true, true, false, true, address(ss));
        emit SharedSavings.MemberAdded(id, carol);
        vm.expectEmit(true, true, true, true, address(ss));
        emit SharedSavings.ProposalExecuted(id, pid, alice);
        _execute(id, pid, alice);

        assertTrue(ss.isMember(id, carol));
        assertEq(ss.getVault(id).members.length, 3);
        assertEq(ss.getVault(id).members[2], carol);
        assertEq(ss.getVault(id).contributions.length, 3);
        uint256[] memory ids = ss.vaultsOfPage(carol, 0, 10);
        assertEq(ids.length, 1);
        assertEq(ids[0], id);
        // new member can now deposit and propose
        _deposit(id, carol, 3e6);
        assertEq(ss.contributionOf(id, carol), 3e6);
        _propose(id, carol, WITHDRAW, stranger, 1e6);
    }

    function test_AddMember_ProposeValidation() public {
        uint256 id = _create(2, 2);
        vm.startPrank(alice);
        vm.expectRevert(SharedSavings.ZeroAddress.selector);
        ss.propose(id, ADD, address(0), 0, "x");
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.AlreadyMember.selector, bob));
        ss.propose(id, ADD, bob, 0, "x");
        vm.stopPrank();

        uint256 full = _create(5, 2);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidMemberCount.selector, 5));
        ss.propose(full, ADD, frank, 0, "x");
    }

    function test_AddMember_RevalidatedAtExecution_Duplicate() public {
        uint256 id = _create(2, 2);
        uint256 p1 = _propose(id, alice, ADD, carol, 0);
        uint256 p2 = _propose(id, alice, ADD, carol, 0);
        _approve(id, p1, bob);
        _approve(id, p2, bob);
        _execute(id, p1, alice);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.AlreadyMember.selector, carol));
        ss.execute(id, p2);
    }

    function test_AddMember_RevalidatedAtExecution_MaxMembers() public {
        uint256 id = _create(4, 2);
        uint256 p1 = _propose(id, alice, ADD, erin, 0);
        uint256 p2 = _propose(id, alice, ADD, frank, 0);
        _approve(id, p1, bob);
        _approve(id, p2, bob);
        _execute(id, p1, alice);
        assertEq(ss.getVault(id).members.length, 5);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidMemberCount.selector, 5));
        ss.execute(id, p2);
        assertEq(ss.getVault(id).members.length, 5);
        assertFalse(ss.isMember(id, frank));
    }

    // ---------------------------------------------------------------- RemoveMember
    function test_RemoveMember_HappyPath() public {
        uint256 id = _create(3, 2);
        _deposit(id, carol, 7e6);
        uint256 pid = _propose(id, alice, REMOVE, carol, 0);
        _approve(id, pid, bob);

        vm.expectEmit(true, true, false, true, address(ss));
        emit SharedSavings.MemberRemoved(id, carol);
        vm.expectEmit(true, true, true, true, address(ss));
        emit SharedSavings.ProposalExecuted(id, pid, bob);
        _execute(id, pid, bob);

        assertFalse(ss.isMember(id, carol));
        assertEq(ss.getVault(id).members.length, 2);
        assertEq(ss.vaultsOfPage(carol, 0, 10).length, 0);
        // lifetime contribution is kept and vault funds stay in the vault
        assertEq(ss.contributionOf(id, carol), 7e6);
        assertEq(_vaultBalance(id), 7e6);
        // removed member loses all access
        bytes memory err = abi.encodeWithSelector(SharedSavings.NotMember.selector, id, carol);
        _fund(carol, 1);
        vm.startPrank(carol);
        vm.expectRevert(err);
        ss.deposit(id, 1);
        vm.expectRevert(err);
        ss.propose(id, WITHDRAW, carol, 1, "x");
        vm.expectRevert(err);
        ss.approve(id, pid);
        vm.stopPrank();
    }

    function test_RemoveMember_SwapAndPopMemberOrder() public {
        uint256 id = _create(4, 2); // alice bob carol dave
        _proposeApproveExecute(id, 2, REMOVE, alice, 0);
        address[] memory m = ss.getVault(id).members;
        assertEq(m.length, 3);
        assertEq(m[0], dave); // last swapped into index 0
        assertEq(m[1], bob);
        assertEq(m[2], carol);
    }

    function test_RemoveMember_ProposeValidation() public {
        uint256 id = _create(3, 2);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.MemberNotFound.selector, stranger));
        ss.propose(id, REMOVE, stranger, 0, "x");

        uint256 two = _create(2, 2);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidMemberCount.selector, 2));
        ss.propose(two, REMOVE, bob, 0, "x");

        uint256 three = _create(3, 3);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidThreshold.selector, 3, 2));
        ss.propose(three, REMOVE, carol, 0, "x");
    }

    function test_RemoveMember_RevalidatedAtExecution_MinMembers() public {
        uint256 id = _create(3, 2);
        uint256 p1 = _propose(id, alice, REMOVE, carol, 0);
        uint256 p2 = _propose(id, alice, REMOVE, bob, 0);
        _approve(id, p1, bob);
        _approve(id, p2, bob);
        _execute(id, p1, alice);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidMemberCount.selector, 2));
        ss.execute(id, p2);
        assertTrue(ss.isMember(id, bob));
    }

    function test_RemoveMember_RevalidatedAtExecution_ThresholdTooHigh() public {
        uint256 id = _create(3, 2);
        uint256 rm = _propose(id, alice, REMOVE, carol, 0);
        _approve(id, rm, bob);
        _approve(id, rm, carol); // all three approved
        _proposeApproveExecute(id, 2, SETTHR, address(0), 3); // threshold -> 3
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidThreshold.selector, 3, 2));
        ss.execute(id, rm);
        assertEq(ss.getVault(id).members.length, 3);
    }

    // ---------------------------------------------------------------- SetThreshold
    function test_SetThreshold_HappyPath() public {
        uint256 id = _create(4, 2);
        uint256 pid = _propose(id, alice, SETTHR, address(0), 4);
        _approve(id, pid, bob);
        vm.expectEmit(true, false, false, true, address(ss));
        emit SharedSavings.ThresholdChanged(id, 2, 4);
        vm.expectEmit(true, true, true, true, address(ss));
        emit SharedSavings.ProposalExecuted(id, pid, alice);
        _execute(id, pid, alice);
        assertEq(ss.getVault(id).threshold, 4);
    }

    function test_SetThreshold_ProposeValidation() public {
        uint256 id = _create(4, 2);
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidThreshold.selector, 0, 4));
        ss.propose(id, SETTHR, address(0), 0, "x");
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidThreshold.selector, 1, 4));
        ss.propose(id, SETTHR, address(0), 1, "x");
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidThreshold.selector, 5, 4));
        ss.propose(id, SETTHR, address(0), 5, "x");
        vm.stopPrank();
    }

    function test_SetThreshold_RevalidatedAtExecution() public {
        uint256 id = _create(3, 2);
        uint256 thr = _propose(id, alice, SETTHR, address(0), 3);
        _approve(id, thr, bob);
        _proposeApproveExecute(id, 2, REMOVE, carol, 0); // n becomes 2
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidThreshold.selector, 3, 2));
        ss.execute(id, thr);
        assertEq(ss.getVault(id).threshold, 2);
    }

    // ---------------------------------------------------------------- recount at execution
    function test_Recount_RemovedMembersApprovalNoLongerCounts() public {
        uint256 id = _create(3, 2);
        _deposit(id, alice, 10e6);
        address r = makeAddr("recipient");
        uint256 w = _propose(id, carol, WITHDRAW, r, 5e6);
        _approve(id, w, bob);
        assertEq(uint8(ss.getProposal(id, w).state), uint8(SharedSavings.ProposalState.Ready));

        uint256 rm = _propose(id, alice, REMOVE, bob, 0);
        _approve(id, rm, carol);
        _execute(id, rm, alice);

        SharedSavings.ProposalView memory pv = ss.getProposal(id, w);
        assertEq(pv.currentApprovals, 1);
        assertEq(uint8(pv.state), uint8(SharedSavings.ProposalState.Waiting));
        assertTrue(ss.approvedBy(id, w, bob)); // raw flag stays, but is not counted

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InsufficientApprovals.selector, id, w, 1, 2));
        ss.execute(id, w);

        _approve(id, w, alice);
        _execute(id, w, alice);
        assertEq(usdc.balanceOf(r), 5e6);
    }

    function test_Recount_ReAddedMemberOldApprovalCountsAgain() public {
        uint256 id = _create(3, 2);
        uint256 w = _propose(id, carol, WITHDRAW, stranger, 1);
        _approve(id, w, bob);
        uint256 rm = _propose(id, alice, REMOVE, bob, 0);
        _approve(id, rm, carol);
        _execute(id, rm, alice);
        assertEq(ss.getProposal(id, w).currentApprovals, 1);
        // design: approvals are stored per address and recounted against current members
        uint256 ad = _propose(id, alice, ADD, bob, 0);
        _approve(id, ad, carol);
        _execute(id, ad, alice);
        assertEq(ss.getProposal(id, w).currentApprovals, 2);
    }

    function test_Recount_ThresholdRaisedAfterApprovals() public {
        uint256 id = _create(3, 2);
        _deposit(id, alice, 10e6);
        uint256 w = _propose(id, alice, WITHDRAW, stranger, 4e6);
        _approve(id, w, bob);
        assertEq(uint8(ss.getProposal(id, w).state), uint8(SharedSavings.ProposalState.Ready));

        _proposeApproveExecute(id, 2, SETTHR, address(0), 3);
        assertEq(uint8(ss.getProposal(id, w).state), uint8(SharedSavings.ProposalState.Waiting));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InsufficientApprovals.selector, id, w, 2, 3));
        ss.execute(id, w);

        _approve(id, w, carol);
        _execute(id, w, alice);
        assertEq(usdc.balanceOf(stranger), 4e6);
    }

    function test_Recount_ThresholdLoweredAfterApprovals() public {
        uint256 id = _create(3, 3);
        _deposit(id, alice, 10e6);
        uint256 w = _propose(id, alice, WITHDRAW, stranger, 4e6);
        _approve(id, w, bob);
        assertEq(uint8(ss.getProposal(id, w).state), uint8(SharedSavings.ProposalState.Waiting));

        uint256 t = _propose(id, alice, SETTHR, address(0), 2);
        _approve(id, t, bob);
        _approve(id, t, carol);
        _execute(id, t, alice);

        assertEq(uint8(ss.getProposal(id, w).state), uint8(SharedSavings.ProposalState.Ready));
        _execute(id, w, bob);
        assertEq(usdc.balanceOf(stranger), 4e6);
    }

    // ---------------------------------------------------------------- vaultsOf bookkeeping
    function _removeFromVault(uint256 vid, address who) internal {
        // vault members include alice,bob,carol, threshold 2: pick two of them other than `who`.
        address a = who == alice ? bob : alice;
        address b = (who == alice || who == bob) ? carol : (who == carol ? bob : bob);
        uint256 pid = _propose(vid, a, REMOVE, who, 0);
        _approve(vid, pid, b);
        _execute(vid, pid, a);
    }

    function test_VaultsOf_AfterCreateInOrder() public {
        _create(3, 2);
        _create(2, 2);
        _create(3, 3);
        uint256[] memory ids = ss.vaultsOfPage(alice, 0, 50);
        assertEq(ids.length, 3);
        assertEq(ids[0], 1);
        assertEq(ids[1], 2);
        assertEq(ids[2], 3);
        assertEq(ss.vaultsOfPage(carol, 0, 50).length, 2); // vaults 1 and 3
        assertEq(ss.vaultsOfPage(carol, 0, 50)[0], 1);
        assertEq(ss.vaultsOfPage(carol, 0, 50)[1], 3);
    }

    function test_VaultsOf_SwapAndPopKeepsIndexes() public {
        _create(3, 2);
        _create(3, 2);
        _create(3, 2); // alice in [1,2,3]
        _removeFromVault(1, alice); // [3,2]
        uint256[] memory ids = ss.vaultsOfPage(alice, 0, 50);
        assertEq(ids.length, 2);
        assertEq(ids[0], 3);
        assertEq(ids[1], 2);

        _removeFromVault(3, alice); // 3 was moved to index 0 -> [2]
        ids = ss.vaultsOfPage(alice, 0, 50);
        assertEq(ids.length, 1);
        assertEq(ids[0], 2);

        _removeFromVault(2, alice);
        assertEq(ss.vaultsOfPage(alice, 0, 50).length, 0);
        // other members untouched
        assertEq(ss.vaultsOfPage(bob, 0, 50).length, 3);
    }

    function test_VaultsOf_RemoveMiddleThenReAdd() public {
        _create(3, 2);
        _create(3, 2);
        _create(3, 2);
        _removeFromVault(2, carol); // carol [1,3]
        uint256[] memory ids = ss.vaultsOfPage(carol, 0, 50);
        assertEq(ids.length, 2);
        assertEq(ids[0], 1);
        assertEq(ids[1], 3);

        _proposeApproveExecute(2, 2, ADD, carol, 0); // [1,3,2]
        ids = ss.vaultsOfPage(carol, 0, 50);
        assertEq(ids.length, 3);
        assertEq(ids[2], 2);

        _removeFromVault(1, carol); // [2,3]
        ids = ss.vaultsOfPage(carol, 0, 50);
        assertEq(ids.length, 2);
        assertEq(ids[0], 2);
        assertEq(ids[1], 3);
        _removeFromVault(2, carol); // idx0 -> swap with 3: [3]
        ids = ss.vaultsOfPage(carol, 0, 50);
        assertEq(ids.length, 1);
        assertEq(ids[0], 3);
    }

    function test_VaultsOf_NoCapOnVaultsAnAddressIsAddedTo() public {
        for (uint256 i; i < 30; ++i) {
            _create(3, 2);
            _proposeApproveExecute(i + 1, 2, ADD, dave, 0);
        }
        uint256[] memory all = ss.vaultsOfPage(dave, 0, 50);
        assertEq(all.length, 30);
        for (uint256 i; i < 30; ++i) {
            assertEq(all[i], i + 1);
            assertTrue(ss.isMember(i + 1, dave));
        }
        uint256[] memory mid = ss.vaultsOfPage(dave, 10, 5);
        assertEq(mid.length, 5);
        assertEq(mid[0], 11);
        assertEq(mid[4], 15);
        assertEq(ss.vaultsOfPage(dave, 30, 5).length, 0);
        assertEq(ss.vaultsOfPage(dave, 0, 0).length, 0);

        // removal from the middle and from the tail stays consistent
        _removeFromVault(15, dave);
        uint256[] memory after1 = ss.vaultsOfPage(dave, 0, 50);
        assertEq(after1.length, 29);
        assertEq(after1[14], 30);
        _removeFromVault(30, dave);
        uint256[] memory after2 = ss.vaultsOfPage(dave, 0, 50);
        assertEq(after2.length, 28);
        assertEq(after2[14], 29);
        // every remaining id is a vault dave is still a member of
        for (uint256 i; i < after2.length; ++i) {
            assertTrue(ss.isMember(after2[i], dave));
        }
    }

    function test_VaultsOf_PageLimitCappedAt50() public {
        for (uint256 i; i < 55; ++i) {
            _create(2, 2);
        }
        assertEq(ss.vaultsOfPage(alice, 0, 1000).length, 50);
        assertEq(ss.vaultsOfPage(alice, 50, 1000).length, 5);
        assertEq(ss.vaultsOfPage(alice, 55, 10).length, 0);
    }
}
