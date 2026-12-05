// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {DailySavings365} from "../DailySavings365.sol";
import {DailySavings365TestBase} from "./DailySavings365.Base.t.sol";

contract DailySavings365Test is DailySavings365TestBase {
    // ---------------------------------------------------------------- constructor
    function test_Constructor_SetsImmutables() public view {
        assertEq(address(ds.usdc()), address(usdc));
        assertEq(ds.vndPerUsdc(), RATE);
    }

    function test_Constructor_RevertsZeroAddress() public {
        vm.expectRevert(DailySavings365.ZeroAddress.selector);
        new DailySavings365(address(0), RATE);
    }

    function test_Constructor_RevertsInvalidRate() public {
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.InvalidRate.selector, 9999));
        new DailySavings365(address(usdc), 9999);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.InvalidRate.selector, 100001));
        new DailySavings365(address(usdc), 100001);
        // boundaries are accepted
        new DailySavings365(address(usdc), 10000);
        new DailySavings365(address(usdc), 100000);
    }

    // ---------------------------------------------------------------- startPlan
    function test_StartPlan_InitialisesAndEmits() public {
        vm.expectEmit(true, true, false, true, address(ds));
        emit DailySavings365.PlanStarted(alice, 1, block.timestamp, RATE);
        vm.expectEmit(true, true, false, true, address(ds));
        emit DailySavings365.DrawCommitted(alice, 1, commit(alice, 0), block.number, ds.currentDay());
        _start(alice);

        (uint256 id, DailySavings365.Plan memory p) = ds.getPlan(alice);
        assertEq(id, 1);
        assertEq(uint8(p.status), uint8(DailySavings365.Status.Active));
        assertEq(p.remaining, 365);
        assertEq(p.drawCount, 0);
        assertEq(p.commitment, commit(alice, 0));
        assertEq(p.commitBlock, block.number);
        assertEq(p.vndPerUsdc, RATE);
    }

    function test_StartPlan_RevertsZeroCommitment() public {
        vm.prank(alice);
        vm.expectRevert(DailySavings365.ZeroCommitment.selector);
        ds.startPlan(bytes32(0));
    }

    function test_StartPlan_RevertsWhenActive() public {
        _start(alice);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.InvalidStatus.selector, DailySavings365.Status.Active));
        ds.startPlan(commit(alice, 0));
    }

    function test_PlansAreIndependentPerUser() public {
        _start(alice);
        assertEq(uint8(_plan(bob).status), uint8(DailySavings365.Status.None));
        _start(bob);
        assertEq(_plan(bob).remaining, 365);
    }

    // ---------------------------------------------------------------- happy path
    function test_HappyPath_ConsecutiveDays() public {
        _start(alice);
        uint256 total;
        for (uint256 i; i < 5; ++i) {
            vm.warp(START + i * 1 days);
            _mineLock(alice, i);

            DailySavings365.Plan memory p = _plan(alice);
            assertEq(p.drawCount, i + 1);
            assertEq(p.remaining, 365 - (i + 1));
            assertTrue(p.pendingNumber >= 1 && p.pendingNumber <= 365);
            assertEq(p.pendingAmount, _req(p.pendingNumber));

            // lockNumber moves no USDC
            assertEq(usdc.balanceOf(address(ds)), total);
            assertEq(usdc.balanceOf(alice), FUNDS - total);

            uint256 amt = p.pendingAmount;
            uint16 num = p.pendingNumber;
            vm.expectEmit(true, true, false, true, address(ds));
            emit DailySavings365.DepositMade(alice, 1, num, amt);
            _pay(alice);
            total += amt;

            p = _plan(alice);
            assertEq(p.pendingNumber, 0);
            assertEq(p.pendingAmount, 0);
            assertEq(p.paidCount, i + 1);
            assertEq(p.totalDeposited, total);
            assertEq(usdc.balanceOf(address(ds)), total);
            assertEq(usdc.balanceOf(alice), FUNDS - total);
        }
        DailySavings365.DrawRecord[] memory ds_ = ds.getDraws(alice);
        assertEq(ds_.length, 5);
        for (uint256 i; i < 5; ++i) {
            assertTrue(ds_[i].paid);
            assertEq(ds_[i].amount, _req(ds_[i].number));
        }
    }

    function test_LockNumber_EmitsDrawRevealedAndCommitted() public {
        _start(alice);
        _mine();
        uint256 anchor = _anchor(0);
        // DrawCommitted (next secret) is emitted before DrawRevealed
        vm.expectEmit(true, true, false, true, address(ds));
        emit DailySavings365.DrawCommitted(alice, 1, commit(alice, 1), block.number, ds.currentDay());
        vm.expectEmit(true, true, true, false, address(ds)); // topics only; number/seed are computed
        emit DailySavings365.DrawRevealed(alice, 1, 0, 0, 0, bytes32(0), bytes32(0));
        vm.prank(alice);
        ds.lockNumber(secret(0), anchor, commit(alice, 1));

        DailySavings365.DrawRecord memory d = ds.getDraws(alice)[0];
        bytes32 expectedSeed = keccak256(abi.encode(secret(0), blockhash(anchor), alice, uint256(1), uint256(0)));
        assertEq(d.seed, expectedSeed);
        assertEq(d.blockHashUsed, blockhash(anchor));
        assertEq(d.number, uint16(uint256(expectedSeed) % 365) + 1); // first draw: pool is identity
        assertFalse(d.paid);
        assertEq(_plan(alice).commitment, commit(alice, 1));
        assertEq(_plan(alice).commitBlock, block.number);
    }

    // ---------------------------------------------------------------- once per day / instant draws
    function test_DailyLimit_BlocksSecondDrawSameDay() public {
        _start(alice);
        _mineLock(alice, 0);
        _pay(alice);
        _mine();
        uint256 anchor = _anchor(1);
        uint256 nextDay = (ds.currentDay() + 1) * 1 days;
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.AlreadyDrewToday.selector, nextDay));
        ds.lockNumber(secret(1), anchor, commit(alice, 2));

        // next UTC day it works
        vm.warp(block.timestamp + 1 days);
        _lock(alice, 1);
        assertEq(_plan(alice).drawCount, 2);
    }

    function test_DailyLimit_ResetsAtUtcMidnight() public {
        _start(alice);
        _mineLock(alice, 0);
        _pay(alice);
        // one second before midnight: still blocked
        vm.warp((ds.currentDay() + 1) * 1 days - 1);
        _mine();
        uint256 anchor = _anchor(1);
        vm.prank(alice);
        vm.expectRevert();
        ds.lockNumber(secret(1), anchor, commit(alice, 2));
        // exactly midnight: allowed
        vm.warp((ds.currentDay() + 1) * 1 days);
        vm.prank(alice);
        ds.lockNumber(secret(1), anchor, commit(alice, 2));
    }

    function test_InstantDraws_BypassDailyLimit() public {
        vm.expectEmit(true, false, false, true, address(ds));
        emit DailySavings365.InstantDrawsSet(alice, true);
        vm.prank(alice);
        ds.setInstantDraws(true);
        assertTrue(ds.instantDraws(alice));

        _start(alice);
        for (uint256 i; i < 4; ++i) {
            _mineLock(alice, i); // same UTC day every time
            _pay(alice);
        }
        assertEq(_plan(alice).paidCount, 4);

        // can be switched off again: limit applies once more
        vm.prank(alice);
        ds.setInstantDraws(false);
        _mine();
        uint256 anchor = _anchor(4);
        vm.prank(alice);
        vm.expectRevert();
        ds.lockNumber(secret(4), anchor, commit(alice, 5));
    }

    function test_InstantDraws_SurvivesRestartAndIsPerUser() public {
        vm.prank(alice);
        ds.setInstantDraws(true);
        _start(alice);
        vm.prank(alice);
        ds.cancelPlan();
        _start(alice);
        assertTrue(ds.instantDraws(alice));
        assertFalse(ds.instantDraws(bob));
    }

    // ---------------------------------------------------------------- pending number
    function test_Pending_BlocksLockOnLaterDay_ThenDepositUnblocks() public {
        _start(alice);
        _mineLock(alice, 0);
        vm.warp(block.timestamp + 3 days);
        _mine();
        uint256 anchor = _anchor(1);
        vm.prank(alice);
        vm.expectRevert(DailySavings365.DepositPending.selector);
        ds.lockNumber(secret(1), anchor, commit(alice, 2));

        _pay(alice);
        _lock(alice, 1); // new day, nothing owed -> allowed
        assertEq(_plan(alice).drawCount, 2);
    }

    function test_Pending_BlocksCancel_ThenDepositUnblocks() public {
        _start(alice);
        _mineLock(alice, 0);
        vm.prank(alice);
        vm.expectRevert(DailySavings365.DepositPending.selector);
        ds.cancelPlan();

        uint256 amt = _plan(alice).pendingAmount;
        _pay(alice);
        vm.prank(alice);
        ds.cancelPlan();
        assertEq(usdc.balanceOf(alice), FUNDS);
        assertEq(usdc.balanceOf(address(ds)), 0);
        assertGt(amt, 0);
    }

    function test_Pending_BlocksRecommit_ThenDepositUnblocks() public {
        _start(alice);
        _mineLock(alice, 0);
        vm.prank(alice);
        vm.expectRevert(DailySavings365.DepositPending.selector);
        ds.recommit(keccak256("x"));
        _pay(alice);
        vm.prank(alice);
        ds.recommit(keccak256("x"));
        assertEq(_plan(alice).commitment, keccak256("x"));
    }

    // ---------------------------------------------------------------- cancel
    function test_Cancel_RefundsExactlyAndAllowsNewPlan() public {
        _start(alice);
        uint256 total;
        for (uint256 i; i < 3; ++i) {
            vm.warp(START + i * 1 days);
            _mineLock(alice, i);
            total += _plan(alice).pendingAmount;
            _pay(alice);
        }
        assertEq(_plan(alice).totalDeposited, total);

        vm.expectEmit(true, true, false, true, address(ds));
        emit DailySavings365.PlanCancelled(alice, 1, total);
        vm.prank(alice);
        ds.cancelPlan();
        assertEq(usdc.balanceOf(alice), FUNDS);
        assertEq(usdc.balanceOf(address(ds)), 0);
        assertEq(uint8(_plan(alice).status), uint8(DailySavings365.Status.Cancelled));
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.NoPlan));

        // new plan: fresh id, fresh pool, fresh daily limit
        vm.prank(alice);
        ds.startPlan(commit(alice, 100));
        (uint256 id, DailySavings365.Plan memory p) = ds.getPlan(alice);
        assertEq(id, 2);
        assertEq(p.remaining, 365);
        assertEq(p.totalDeposited, 0);
        assertEq(uint8(ds.getPlanById(alice, 1).status), uint8(DailySavings365.Status.Cancelled));
        _mine();
        uint256 anchor = _anchor(100);
        vm.prank(alice);
        ds.lockNumber(secret(100), anchor, commit(alice, 101)); // same day as old plan; fresh limit
        assertEq(_plan(alice).drawCount, 1);
    }

    function test_Cancel_WithNoDeposits() public {
        _start(alice);
        vm.expectEmit(true, true, false, true, address(ds));
        emit DailySavings365.PlanCancelled(alice, 1, 0);
        vm.prank(alice);
        ds.cancelPlan();
        assertEq(usdc.balanceOf(alice), FUNDS);
    }

    function test_Cancel_RevertsWithoutActivePlan() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.InvalidStatus.selector, DailySavings365.Status.None));
        ds.cancelPlan();
        _start(alice);
        vm.prank(alice);
        ds.cancelPlan();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.InvalidStatus.selector, DailySavings365.Status.Cancelled));
        ds.cancelPlan();
    }

    function test_Cancel_InvalidatesCommitment() public {
        _start(alice);
        vm.prank(alice);
        ds.cancelPlan();
        _mine();
        uint256 anchor = _anchor(0);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.InvalidStatus.selector, DailySavings365.Status.Cancelled));
        ds.lockNumber(secret(0), anchor, commit(alice, 1));
    }

    // ---------------------------------------------------------------- deposit failure atomicity
    function test_Deposit_WithoutAllowanceRevertsAndLeavesStateUnchanged() public {
        _start(alice);
        _mineLock(alice, 0);
        DailySavings365.Plan memory before_ = _plan(alice);

        vm.prank(alice);
        usdc.approve(address(ds), 0);
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                IERC20Errors.ERC20InsufficientAllowance.selector, address(ds), 0, before_.pendingAmount
            )
        );
        ds.deposit();

        DailySavings365.Plan memory after_ = _plan(alice);
        assertEq(after_.pendingNumber, before_.pendingNumber);
        assertEq(after_.pendingAmount, before_.pendingAmount);
        assertEq(after_.paidCount, 0);
        assertEq(after_.totalDeposited, 0);
        assertEq(uint8(after_.status), uint8(DailySavings365.Status.Active));
        assertFalse(ds.getDraws(alice)[0].paid);
        assertEq(usdc.balanceOf(address(ds)), 0);
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.DepositDue));

        // restoring allowance lets the same owed number be paid
        vm.prank(alice);
        usdc.approve(address(ds), type(uint256).max);
        _pay(alice);
        assertEq(_plan(alice).totalDeposited, before_.pendingAmount);
        assertTrue(ds.getDraws(alice)[0].paid);
    }

    function test_Deposit_InsufficientBalanceReverts() public {
        _start(alice);
        _mineLock(alice, 0);
        uint256 bal = usdc.balanceOf(alice);
        vm.prank(alice);
        usdc.transfer(bob, bal);
        vm.prank(alice);
        vm.expectRevert();
        ds.deposit();
        assertEq(_plan(alice).paidCount, 0);
        assertGt(_plan(alice).pendingNumber, 0);
    }
}
