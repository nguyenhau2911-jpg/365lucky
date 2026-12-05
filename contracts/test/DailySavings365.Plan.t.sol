// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {DailySavings365} from "../DailySavings365.sol";
import {DailySavings365TestBase} from "./DailySavings365.Base.t.sol";

contract DailySavings365PlanTest is DailySavings365TestBase {
    /// @dev Full 365-day simulation, cross-checked against an independent Fisher-Yates model.
    function test_FullPlan_EveryNumberDrawnExactlyOnce_AndWithdrawReturnsAll() public {
        _start(alice);

        uint16[] memory pool = new uint16[](365);
        for (uint256 k; k < 365; ++k) pool[k] = uint16(k + 1);
        uint256 poolLen = 365;

        bool[366] memory seen;
        uint256 sum;

        for (uint256 i; i < 365; ++i) {
            vm.warp(START + i * 1 days);
            _mine();
            uint256 anchor = _anchor(i);
            vm.prank(alice);
            ds.lockNumber(secret(i), anchor, commit(alice, i + 1));

            // reference model
            bytes32 seed = keccak256(abi.encode(secret(i), blockhash(anchor), alice, uint256(1), i));
            uint256 idx = uint256(seed) % poolLen;
            uint16 expected = pool[idx];
            pool[idx] = pool[poolLen - 1];
            poolLen--;

            DailySavings365.Plan memory p = _plan(alice);
            uint16 n = p.pendingNumber;
            assertEq(n, expected, "number != reference model");
            assertTrue(n >= 1 && n <= 365, "out of range");
            assertFalse(seen[n], "number repeated");
            seen[n] = true;
            assertEq(p.remaining, poolLen);
            assertEq(p.pendingAmount, _req(n));
            // Never Completed before the last deposit, even after the final lock
            assertEq(uint8(p.status), uint8(DailySavings365.Status.Active));

            sum += p.pendingAmount;
            _pay(alice);

            p = _plan(alice);
            assertEq(p.totalDeposited, sum);
            assertEq(p.paidCount, i + 1);
            if (i < 364) {
                assertEq(uint8(p.status), uint8(DailySavings365.Status.Active));
            }
        }

        for (uint256 n = 1; n <= 365; ++n) assertTrue(seen[n], "number missing");

        DailySavings365.Plan memory fin = _plan(alice);
        assertEq(uint8(fin.status), uint8(DailySavings365.Status.Completed));
        assertEq(fin.remaining, 0);
        assertEq(fin.drawCount, 365);
        assertEq(fin.paidCount, 365);
        assertEq(fin.totalDeposited, sum);
        assertEq(fin.commitment, bytes32(0));
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.Completed));
        assertEq(ds.getRemainingNumbers(alice).length, 0);
        assertEq(ds.getDraws(alice).length, 365);

        // sum of individually-rounded amounts vs aggregate target (up to 364 base units higher)
        uint256 target = ds.totalPlanTargetUsdc();
        assertGe(sum, target);
        assertLe(sum, target + 364);
        assertEq(usdc.balanceOf(address(ds)), sum);

        // a completed plan accepts no further actions
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.InvalidStatus.selector, DailySavings365.Status.Completed));
        ds.startPlan(commit(alice, 1000));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.InvalidStatus.selector, DailySavings365.Status.Completed));
        ds.cancelPlan();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.InvalidStatus.selector, DailySavings365.Status.Completed));
        ds.deposit();

        // withdraw returns everything
        vm.expectEmit(true, true, false, true, address(ds));
        emit DailySavings365.PlanWithdrawn(alice, 1, sum);
        vm.prank(alice);
        ds.withdraw();
        assertEq(usdc.balanceOf(alice), FUNDS);
        assertEq(usdc.balanceOf(address(ds)), 0);
        assertEq(uint8(_plan(alice).status), uint8(DailySavings365.Status.Withdrawn));
        assertEq(_plan(alice).totalDeposited, sum); // historical total retained
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.NoPlan));

        // double-withdraw impossible
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DailySavings365.InvalidStatus.selector, DailySavings365.Status.Withdrawn));
        ds.withdraw();

        // a fresh plan can be started after withdrawal
        vm.prank(alice);
        ds.startPlan(commit(alice, 2000));
        (uint256 id,) = ds.getPlan(alice);
        assertEq(id, 2);
    }

    function test_PlanCompleted_EmittedOnlyOnLastDeposit() public {
        // Drive 365 instant draws cheaply (same day) and check the completion event timing
        vm.prank(alice);
        ds.setInstantDraws(true);
        _start(alice);
        for (uint256 i; i < 364; ++i) {
            _mineLock(alice, i);
            _pay(alice);
        }
        _mineLock(alice, 364);
        // final lock: nothing to commit next, commitment cleared, plan not yet complete
        assertEq(_plan(alice).commitment, bytes32(0));
        assertEq(uint8(_plan(alice).status), uint8(DailySavings365.Status.Active));
        assertEq(uint8(_state(alice)), uint8(DailySavings365.DrawState.DepositDue));
        // cancel is blocked while the last number is owed
        vm.prank(alice);
        vm.expectRevert(DailySavings365.DepositPending.selector);
        ds.cancelPlan();

        uint256 total = _plan(alice).totalDeposited + _plan(alice).pendingAmount;
        vm.expectEmit(true, true, false, true, address(ds));
        emit DailySavings365.PlanCompleted(alice, 1, total);
        _pay(alice);
        assertEq(uint8(_plan(alice).status), uint8(DailySavings365.Status.Completed));
    }

    function test_FinalDraw_IgnoresNextCommitment() public {
        vm.prank(alice);
        ds.setInstantDraws(true);
        _start(alice);
        for (uint256 i; i < 364; ++i) {
            _mineLock(alice, i);
            _pay(alice);
        }
        _mine();
        uint256 anchor = _anchor(364);
        vm.prank(alice);
        ds.lockNumber(secret(364), anchor, bytes32(0)); // zero next commitment OK on final draw
        assertEq(_plan(alice).remaining, 0);
    }

    function test_Isolation_TwoUsersHaveIndependentPoolsAndFunds() public {
        _start(alice);
        _start(bob);
        _mineLock(alice, 0);
        _mineLock(bob, 0);
        _pay(alice);
        assertEq(_plan(bob).paidCount, 0);
        assertEq(usdc.balanceOf(address(ds)), _plan(alice).totalDeposited);
        _pay(bob);
        vm.prank(bob);
        ds.cancelPlan();
        assertEq(_plan(alice).totalDeposited, usdc.balanceOf(address(ds)));
        assertEq(usdc.balanceOf(bob), FUNDS);
    }

    // ---------------------------------------------------------------- fuzz
    function testFuzz_RequiredDeposit_MatchesCeilDiv(uint16 n) public view {
        n = uint16(bound(n, 1, 365));
        assertEq(ds.requiredDeposit(n), Math.ceilDiv(uint256(n) * 1000 * 1e6, RATE));
    }

    function testFuzz_RequiredDeposit_VariousRates(uint256 rate, uint16 n) public {
        rate = bound(rate, 10000, 100000);
        n = uint16(bound(n, 1, 365));
        DailySavings365 d = new DailySavings365(address(usdc), rate);
        uint256 got = d.requiredDeposit(n);
        assertEq(got, Math.ceilDiv(uint256(n) * 1000 * 1e6, rate));
        // ceiling property: never under-collects, over-collects less than one base unit
        assertGe(got * rate, uint256(n) * 1000 * 1e6);
        assertLt((got - 1) * rate, uint256(n) * 1000 * 1e6);
    }

    function test_RequiredDeposit_SumOverAllNumbersMatchesTarget() public view {
        uint256 sum;
        for (uint16 n = 1; n <= 365; ++n) {
            assertEq(ds.requiredDeposit(n), Math.ceilDiv(uint256(n) * 1000 * 1e6, RATE));
            sum += ds.requiredDeposit(n);
        }
        uint256 target = ds.totalPlanTargetUsdc();
        assertEq(target, Math.ceilDiv(uint256(66795) * 1000 * 1e6, RATE));
        assertGe(sum, target);
        assertLe(sum, target + 364);
    }

    function testFuzz_SumOverAllNumbers_AnyRate(uint256 rate) public {
        rate = bound(rate, 10000, 100000);
        DailySavings365 d = new DailySavings365(address(usdc), rate);
        uint256 sum;
        for (uint16 n = 1; n <= 365; ++n) sum += d.requiredDeposit(n);
        uint256 target = d.totalPlanTargetUsdc();
        assertGe(sum, target);
        assertLe(sum, target + 364);
    }

    function testFuzz_NumbersAlwaysInPoolAndNeverRepeat(bytes32 salt) public {
        vm.prank(alice);
        ds.setInstantDraws(true);
        vm.prank(alice);
        ds.startPlan(_c(salt, 0));
        bool[366] memory seen;
        for (uint256 i; i < 40; ++i) {
            _mine();
            uint256 anchor = block.number - 1;
            vm.setBlockhash(anchor, keccak256(abi.encode(salt, i)));
            vm.prank(alice);
            ds.lockNumber(_s(salt, i), anchor, _c(salt, i + 1));
            uint16 n = _plan(alice).pendingNumber;
            assertTrue(n >= 1 && n <= 365);
            assertFalse(seen[n]);
            seen[n] = true;
            _pay(alice);
        }
    }

    function _s(bytes32 salt, uint256 i) internal pure returns (bytes32) {
        return keccak256(abi.encode(salt, "s", i));
    }

    function _c(bytes32 salt, uint256 i) internal view returns (bytes32) {
        return keccak256(abi.encode(_s(salt, i), alice));
    }
}
