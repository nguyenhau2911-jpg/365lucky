// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {DailySavings365} from "../DailySavings365.sol";
import {DailySavings365TestBase} from "./DailySavings365.Base.t.sol";

contract DailySavings365RevertTest is DailySavings365TestBase {
    function _expectStatus(DailySavings365.Status s) internal {
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.InvalidStatus.selector, s));
    }

    // ---------------------------------------------------------------- lockNumber reverts
    function test_Lock_InvalidSecret() public {
        _start(alice);
        _mine();
        uint256 anchor = _anchor(0);
        vm.prank(alice);
        vm.expectRevert(DailySavings365.InvalidSecret.selector);
        ds.lockNumber(secret(999), anchor, commit(alice, 1));
    }

    function test_Lock_InvalidSecret_WhenCommitmentBelongsToOtherUser() public {
        _start(alice);
        _mine();
        uint256 anchor = _anchor(0);
        // bob has no plan
        vm.prank(bob);
        _expectStatus(DailySavings365.Status.None);
        ds.lockNumber(secret(0), anchor, commit(bob, 1));
        // bob with own plan cannot use alice's secret/commitment binding
        _start(bob); // commits commit(bob,0) == keccak(secret0, bob)
        _mine();
        anchor = _anchor(0);
        vm.prank(bob);
        vm.expectRevert(DailySavings365.InvalidSecret.selector);
        ds.lockNumber(secret(1), anchor, commit(bob, 2));
    }

    function test_Lock_AnchorTooEarly_AtOrBeforeCommitBlock() public {
        _start(alice);
        uint256 commitBlock = block.number;
        vm.roll(block.number + 5);
        vm.setBlockhash(commitBlock, keccak256("c"));
        vm.prank(alice);
        vm.expectRevert(DailySavings365.AnchorTooEarly.selector);
        ds.lockNumber(secret(0), commitBlock, commit(alice, 1));
        vm.prank(alice);
        vm.expectRevert(DailySavings365.AnchorTooEarly.selector);
        ds.lockNumber(secret(0), commitBlock - 1, commit(alice, 1));
        // commitBlock + 1 is fine
        vm.setBlockhash(commitBlock + 1, keccak256("d"));
        vm.prank(alice);
        ds.lockNumber(secret(0), commitBlock + 1, commit(alice, 1));
    }

    function test_Lock_AnchorTooOld_FutureOrCurrentBlock() public {
        _start(alice);
        _mine();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.AnchorTooOld.selector, 250));
        ds.lockNumber(secret(0), block.number, commit(alice, 1));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.AnchorTooOld.selector, 250));
        ds.lockNumber(secret(0), block.number + 1, commit(alice, 1));
    }

    function test_Lock_AnchorTooOld_Beyond250_AndBoundaryAt250() public {
        _start(alice);
        uint256 commitBlock = block.number;
        vm.roll(commitBlock + 300);
        // age 251 -> too old
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.AnchorTooOld.selector, 250));
        ds.lockNumber(secret(0), block.number - 251, commit(alice, 1));
        // age exactly 250 -> allowed
        uint256 anchor = block.number - 250;
        vm.setBlockhash(anchor, keccak256("edge"));
        vm.prank(alice);
        ds.lockNumber(secret(0), anchor, commit(alice, 1));
        assertEq(_plan(alice).drawCount, 1);
    }

    function test_Lock_BlockHashUnavailable_WhenHashIsZero() public {
        _start(alice);
        _mine();
        uint256 anchor = block.number - 1;
        vm.setBlockhash(anchor, bytes32(0));
        vm.prank(alice);
        vm.expectRevert(DailySavings365.BlockHashUnavailable.selector);
        ds.lockNumber(secret(0), anchor, commit(alice, 1));
    }

    function test_Lock_InvalidNextCommitment_Zero() public {
        _start(alice);
        _mine();
        uint256 anchor = _anchor(0);
        vm.prank(alice);
        vm.expectRevert(DailySavings365.InvalidNextCommitment.selector);
        ds.lockNumber(secret(0), anchor, bytes32(0));
    }

    function test_Lock_InvalidNextCommitment_EqualToCurrent() public {
        _start(alice);
        _mine();
        uint256 anchor = _anchor(0);
        vm.prank(alice);
        vm.expectRevert(DailySavings365.InvalidNextCommitment.selector);
        ds.lockNumber(secret(0), anchor, commit(alice, 0));
        // a failed lock leaves nothing recorded
        assertEq(_plan(alice).drawCount, 0);
        assertEq(_plan(alice).remaining, 365);
        assertEq(_plan(alice).pendingNumber, 0);
    }

    function test_Lock_RevertsWithoutPlan() public {
        _mine();
        uint256 anchor = _anchor(0);
        vm.prank(alice);
        _expectStatus(DailySavings365.Status.None);
        ds.lockNumber(secret(0), anchor, commit(alice, 1));
    }

    function test_Lock_SecretCannotBeReused() public {
        vm.prank(alice);
        ds.setInstantDraws(true);
        _start(alice);
        _mineLock(alice, 0);
        _pay(alice);
        _mine();
        uint256 anchor = _anchor(1);
        vm.prank(alice);
        vm.expectRevert(DailySavings365.InvalidSecret.selector);
        ds.lockNumber(secret(0), anchor, commit(alice, 2));
    }

    // ---------------------------------------------------------------- deposit / withdraw / start
    function test_Deposit_NoDepositPending() public {
        _start(alice);
        vm.prank(alice);
        vm.expectRevert(DailySavings365.NoDepositPending.selector);
        ds.deposit();
        // paying twice is also rejected
        _mineLock(alice, 0);
        _pay(alice);
        vm.prank(alice);
        vm.expectRevert(DailySavings365.NoDepositPending.selector);
        ds.deposit();
    }

    function test_Deposit_RevertsWithoutActivePlan() public {
        vm.prank(alice);
        _expectStatus(DailySavings365.Status.None);
        ds.deposit();
    }

    function test_Withdraw_BeforeCompletion() public {
        vm.prank(alice);
        _expectStatus(DailySavings365.Status.None);
        ds.withdraw();
        _start(alice);
        vm.prank(alice);
        _expectStatus(DailySavings365.Status.Active);
        ds.withdraw();
        _mineLock(alice, 0);
        _pay(alice);
        vm.prank(alice);
        _expectStatus(DailySavings365.Status.Active);
        ds.withdraw();
        vm.prank(alice);
        ds.cancelPlan();
        vm.prank(alice);
        _expectStatus(DailySavings365.Status.Cancelled);
        ds.withdraw();
    }

    // ---------------------------------------------------------------- recommit
    function test_Recommit_WhenNothingOwed_ReplacesCommitment() public {
        _start(alice);
        bytes32 c = commit(alice, 50);
        vm.roll(block.number + 3);
        vm.expectEmit(true, true, false, true, address(ds));
        emit DailySavings365.DrawCommitted(alice, 1, c, block.number, ds.currentDay());
        vm.prank(alice);
        ds.recommit(c);
        assertEq(_plan(alice).commitment, c);
        assertEq(_plan(alice).commitBlock, block.number);

        // old secret is dead, new one works
        _mine();
        uint256 anchor = _anchor(0);
        vm.prank(alice);
        vm.expectRevert(DailySavings365.InvalidSecret.selector);
        ds.lockNumber(secret(0), anchor, commit(alice, 51));
        vm.prank(alice);
        ds.lockNumber(secret(50), anchor, commit(alice, 51));
        assertEq(_plan(alice).drawCount, 1);
    }

    function test_Recommit_ResetsAnchorWindow() public {
        _start(alice);
        uint256 oldAnchor = block.number + 1;
        vm.roll(block.number + 10);
        vm.prank(alice);
        ds.recommit(commit(alice, 7));
        vm.setBlockhash(oldAnchor, keccak256("old"));
        vm.prank(alice);
        vm.expectRevert(DailySavings365.AnchorTooEarly.selector);
        ds.lockNumber(secret(7), oldAnchor, commit(alice, 8));
    }

    function test_Recommit_DoesNotResetDailyLimit() public {
        _start(alice);
        _mineLock(alice, 0);
        _pay(alice);
        vm.prank(alice);
        ds.recommit(commit(alice, 50));
        _mine();
        uint256 anchor = _anchor(50);
        vm.prank(alice);
        vm.expectRevert();
        ds.lockNumber(secret(50), anchor, commit(alice, 51));
        assertEq(_plan(alice).remaining, 364);
    }

    function test_Recommit_RevertsZeroCommitment() public {
        _start(alice);
        vm.prank(alice);
        vm.expectRevert(DailySavings365.ZeroCommitment.selector);
        ds.recommit(bytes32(0));
    }

    function test_Recommit_RevertsWithoutActivePlan() public {
        vm.prank(alice);
        _expectStatus(DailySavings365.Status.None);
        ds.recommit(commit(alice, 1));
    }

    // ---------------------------------------------------------------- views
    function test_RequiredDeposit_InvalidNumber() public {
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.InvalidNumber.selector, uint16(0)));
        ds.requiredDeposit(0);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.InvalidNumber.selector, uint16(366)));
        ds.requiredDeposit(366);
        assertEq(ds.requiredDeposit(1), 38462); // ceil(1e9 / 26000)
        assertEq(ds.requiredDeposit(365), _req(365));
    }

    function test_DrawState_Transitions() public {
        DailySavings365.DrawState S;
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.NoPlan));

        _start(alice);
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.WaitingForBlock));
        vm.roll(block.number + 1);
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.WaitingForBlock));
        vm.roll(block.number + 1);
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.ReadyToDraw));
        (, uint256 cb, uint256 nextDay) = ds.getDrawState(alice);
        assertEq(cb, _plan(alice).commitBlock);
        assertEq(nextDay, (ds.currentDay() + 1) * 1 days);

        _lock(alice, 0);
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.DepositDue));
        vm.warp(block.timestamp + 5 days); // DepositDue takes precedence over everything
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.DepositDue));
        vm.warp(START);

        _pay(alice);
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.WaitingForBlock));
        _mine();
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.DoneToday));
        vm.warp(START + 1 days);
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.ReadyToDraw));

        vm.prank(alice);
        ds.cancelPlan();
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.NoPlan));
        S; // silence unused
    }

    function test_DrawState_InstantDrawsSkipDoneToday() public {
        vm.prank(alice);
        ds.setInstantDraws(true);
        _start(alice);
        _mineLock(alice, 0);
        _pay(alice);
        _mine();
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.ReadyToDraw));
    }
}
