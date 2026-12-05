// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundTestBase} from "./GroupFund.Base.t.sol";

/// @dev closeFund + settlement by leave, transferAdmin, fundsOfPage bookkeeping.
contract GroupFundCloseTest is GroupFundTestBase {
    // ------------------------------------------------------------------ closeFund
    function test_CloseFund_AdminClosesAndEmits() public {
        uint256 id = newFund();
        uint32 epoch = fv(id).membershipEpoch;
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.FundClosed(id, alice);
        closeAs(id, alice);
        assertEq(uint8(fv(id).status), uint8(GroupFund.FundStatus.Closed));
        assertEq(fv(id).membershipEpoch, epoch + 1);
    }

    function test_CloseFund_OnlyAdminAndOnlyOnce() public {
        uint256 id = newFund();
        joinAll(id, 1);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotAdmin.selector, id));
        gf.closeFund(id);
        closeAs(id, alice);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.closeFund(id);
    }

    function test_CloseFund_BlocksJoinKickTransferAndInviteChange() public {
        uint256 id = newFund();
        joinAll(id, 1);
        bytes32 h = rulesHash(id);
        closeAs(id, alice);
        bytes memory wrong = abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1);
        vm.prank(carol);
        vm.expectRevert(wrong);
        gf.joinWithCode(id, CODE, h, 10 * U);
        vm.startPrank(alice);
        vm.expectRevert(wrong);
        gf.kick(id, bob);
        vm.expectRevert(wrong);
        gf.transferAdmin(id, bob);
        vm.expectRevert(wrong);
        gf.setInviteCode(id, bytes32(0));
        vm.stopPrank();
    }

    // ------------------------------------------------------------------ leave after close
    function test_ClosedLeave_EveryoneIncludingAdminSettlesByVestedDeposits() public {
        uint256 id = poolFund(); // pool 5; alice 10, bob 5, carol 10
        warpDays(8);
        closeAs(id, alice);
        uint256 a0 = bal(alice);
        uint256 b0 = bal(bob);
        uint256 c0 = bal(carol);
        leaveAs(id, alice); // admin leaves closed fund: 5*10/25 = 2
        assertEq(bal(alice) - a0, 12 * U);
        assertEq(fv(id).pool, 3 * U);
        leaveAs(id, bob); // 3*5/15 = 1
        assertEq(bal(bob) - b0, 6 * U);
        assertEq(fv(id).pool, 2 * U);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.MemberLeft(id, carol, uint128(12 * U));
        leaveAs(id, carol); // last member takes the entire remainder
        assertEq(bal(carol) - c0, 12 * U);
        assertEq(fv(id).pool, 0);
        assertEq(fv(id).totalDeposits, 0);
        assertEq(fv(id).memberCount, 0);
        assertEq(bal(address(gf)), 0, "dust left in the proxy");
    }

    function test_ClosedLeave_EqualSplitWhenNobodyVestedLeavesNoDust() public {
        uint256 id = poolFund(); // pool 5 USDC, nobody older than 7 days
        closeAs(id, alice);
        uint256 total = bal(alice) + bal(bob) + bal(carol);
        leaveAs(id, alice); // 10 + 5_000_000/3
        assertEq(bal(address(gf)), fv(id).pool + fv(id).totalDeposits);
        leaveAs(id, bob);
        leaveAs(id, carol);
        assertEq(fv(id).pool, 0);
        assertEq(bal(address(gf)), 0, "dust left in the proxy");
        // closed system: the three members together got back exactly what they put in
        assertEq(bal(alice) + bal(bob) + bal(carol), total + 30 * U);
    }

    function test_ClosedLeave_IgnoresMinimumStay() public {
        uint256 id = newFund();
        joinAll(id, 1);
        closeAs(id, alice);
        leaveAs(id, bob); // same block as joining
        assertFalse(mem(id, bob).joined);
    }

    function test_ClosedLeave_UnvestedMemberWaitsForVestedOnesThenSplitsEqually() public {
        uint256 id = poolFund();
        warpDays(8);
        depositAs(id, carol, 1 * U); // carol unvested again (deposit 11)
        closeAs(id, alice);
        uint256 c0 = bal(carol);
        leaveAs(id, carol); // vested deposits exist (alice, bob) but carol is not vested: no share
        assertEq(bal(carol) - c0, 11 * U);
        assertEq(fv(id).pool, 5 * U);
        leaveAs(id, alice); // 5*10/15
        leaveAs(id, bob); // remainder
        assertEq(fv(id).pool, 0);
        assertEq(bal(address(gf)), 0);
    }

    function test_ClosedLeave_BlockedWhileConfirmedCaseUntilFinalized() public {
        uint256 id = newFund();
        joinAll(id, 2);
        uint256 cid = confirmedCase(id, bob, alice);
        closeAs(id, alice);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.OpenCases.selector, id, 1));
        gf.leave(id);
        fineCase(id, cid); // commit + finalize still work on a closed fund
        uint256 before = bal(bob);
        leaveAs(id, bob);
        assertGt(bal(bob), before);
        assertFalse(mem(id, bob).joined);
    }

    function test_ClosedLeave_OutstandingDebtDoesNotBlockAndNeverTakesOthersMoney() public {
        uint256 id = newDebtFund();
        joinCode(id, bob, 1 * U);
        fined(id, bob, alice); // bob: deposit 0, debt 4; pool 1; alice deposit 1
        warpDays(8);
        closeAs(id, alice);
        uint256 before = bal(bob);
        leaveAs(id, bob);
        assertEq(bal(bob), before); // zero deposit, vested => zero pool share
        assertEq(mem(id, bob).debt, 4 * U); // debt remains on record
        assertEq(bal(address(gf)), fv(id).pool + fv(id).totalDeposits);
    }

    // ------------------------------------------------------------------ transferAdmin
    function test_TransferAdmin_ToMemberMovesAllAdminRights() public {
        uint256 id = newFund();
        joinAll(id, 2);
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.AdminChanged(id, alice, bob);
        vm.prank(alice);
        gf.transferAdmin(id, bob);
        assertEq(fv(id).admin, bob);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotAdmin.selector, id));
        gf.setInviteCode(id, bytes32(0));
        vm.prank(bob);
        gf.setInviteCode(id, bytes32(0));
        // old admin may now leave (after min stay); new admin may not
        warpDays(1);
        vm.prank(bob);
        vm.expectRevert(GroupFund.AdminCannotExit.selector);
        gf.leave(id);
        leaveAs(id, alice);
        assertFalse(mem(id, alice).joined);
    }

    function test_TransferAdmin_OnlyAdminAndOnlyToCurrentMember() public {
        uint256 id = newFund();
        joinAll(id, 1);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotAdmin.selector, id));
        gf.transferAdmin(id, bob);
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, stranger));
        gf.transferAdmin(id, stranger);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, address(0)));
        gf.transferAdmin(id, address(0));
        vm.stopPrank();
        // a member who left is no longer a valid target
        warpDays(1);
        leaveAs(id, bob);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotMember.selector, id, bob));
        gf.transferAdmin(id, bob);
    }

    // ------------------------------------------------------------------ fundsOfPage / members bookkeeping
    function test_FundsOfPage_TracksJoinsAndSwapAndPopOnLeave() public {
        uint256 f1 = newFund();
        uint256 f2 = newFund();
        uint256 f3 = newFund();
        joinCode(f1, bob, 10 * U);
        joinCode(f2, bob, 10 * U);
        joinCode(f3, bob, 10 * U);
        uint256[] memory ids = gf.fundsOfPage(bob, 0, 10);
        assertEq(ids.length, 3);
        assertEq(ids[0], f1);
        assertEq(ids[1], f2);
        assertEq(ids[2], f3);
        warpDays(1);
        leaveAs(f1, bob); // swap-and-pop: [f3, f2]
        ids = gf.fundsOfPage(bob, 0, 10);
        assertEq(ids.length, 2);
        assertEq(ids[0], f3);
        assertEq(ids[1], f2);
        leaveAs(f3, bob);
        ids = gf.fundsOfPage(bob, 0, 10);
        assertEq(ids.length, 1);
        assertEq(ids[0], f2);
        leaveAs(f2, bob);
        assertEq(gf.fundsOfPage(bob, 0, 10).length, 0);
        // creator keeps all three
        assertEq(gf.fundsOfPage(alice, 0, 10).length, 3);
    }

    function test_FundsOfPage_PaginationAndKickRemoval() public {
        uint256 f1 = newFund();
        uint256 f2 = newFund();
        uint256[] memory page = gf.fundsOfPage(alice, 1, 5);
        assertEq(page.length, 1);
        assertEq(page[0], f2);
        assertEq(gf.fundsOfPage(alice, 0, 1).length, 1);
        assertEq(gf.fundsOfPage(alice, 2, 5).length, 0); // offset == total
        assertEq(gf.fundsOfPage(alice, 9, 5).length, 0); // offset beyond total
        joinCode(f1, carol, 10 * U);
        vm.prank(alice);
        gf.kick(f1, carol);
        assertEq(gf.fundsOfPage(carol, 0, 5).length, 0);
    }

    function test_FundsOfPage_LimitCappedAtMaxPage() public {
        for (uint256 i; i < 52; ++i) newFund();
        assertEq(gf.MAX_PAGE(), 50);
        assertEq(gf.fundsOfPage(alice, 0, 1000).length, 50);
        assertEq(gf.fundsOfPage(alice, 50, 1000).length, 2);
    }

    function test_Members_SwapRemovedOnLeaveAndKick() public {
        uint256 id = newFund();
        joinAll(id, 3); // [alice, bob, carol, dave]
        warpDays(1);
        leaveAs(id, bob); // [alice, dave, carol]
        address[] memory ms = fv(id).members;
        assertEq(ms.length, 3);
        assertEq(ms[0], alice);
        assertEq(ms[1], dave);
        assertEq(ms[2], carol);
        vm.prank(alice);
        gf.kick(id, dave); // [alice, carol]
        ms = fv(id).members;
        assertEq(ms.length, 2);
        assertEq(ms[1], carol);
        leaveAs(id, carol);
        assertEq(fv(id).memberCount, 1);
    }
}
