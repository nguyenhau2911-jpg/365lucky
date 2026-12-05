// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {SharedSavingsBase} from "./SharedSavings.Base.t.sol";
import {SharedSavings} from "../SharedSavings.sol";

contract SharedSavingsFuzzTest is SharedSavingsBase {
    address internal recipient = makeAddr("recipient");

    function _amountFor(uint256 seed, uint256 i) internal pure returns (uint256) {
        return bound2(uint256(keccak256(abi.encode(seed, i))), 1, 1e15);
    }

    function bound2(uint256 x, uint256 lo, uint256 hi) internal pure returns (uint256) {
        return lo + (x % (hi - lo + 1));
    }

    /// deposits from every member, then two withdrawals (partial + remainder) with exactly `t` approvals
    function testFuzz_DepositThenWithdrawAccounting(uint8 nRaw, uint8 tRaw, uint256 seed, uint256 wSeed) public {
        uint256 n = bound(nRaw, 2, 5);
        uint8 t = uint8(bound(tRaw, 2, n));
        uint256 id = _create(n, t);

        uint256 total;
        for (uint256 i; i < n; ++i) {
            uint256 amt = _amountFor(seed, i);
            _deposit(id, actors[i], amt);
            total += amt;
            assertEq(ss.contributionOf(id, actors[i]), amt);
        }
        assertEq(_vaultBalance(id), total);
        assertEq(usdc.balanceOf(address(ss)), total);

        uint256 w1 = bound(wSeed, 1, total);
        uint256 p1 = _propose(id, actors[0], WITHDRAW, recipient, uint128(w1));
        for (uint256 i = 1; i < t; ++i) {
            _approve(id, p1, actors[i]);
        }
        _execute(id, p1, actors[n - 1]);
        assertEq(usdc.balanceOf(recipient), w1);
        assertEq(_vaultBalance(id), total - w1);
        assertEq(usdc.balanceOf(address(ss)), total - w1);

        uint256 rest = total - w1;
        if (rest > 0) {
            uint256 p2 = _propose(id, actors[1], WITHDRAW, recipient, uint128(rest));
            _approve(id, p2, actors[0]);
            for (uint256 i = 2; i < t; ++i) {
                _approve(id, p2, actors[i]);
            }
            _execute(id, p2, actors[1]);
        }
        assertEq(usdc.balanceOf(recipient), total);
        assertEq(_vaultBalance(id), 0);
        assertEq(usdc.balanceOf(address(ss)), 0);
        // lifetime contributions are unaffected by withdrawals
        for (uint256 i; i < n; ++i) {
            assertEq(ss.contributionOf(id, actors[i]), _amountFor(seed, i));
        }
    }

    function testFuzz_SubThresholdSetCannotMoveFunds(uint8 nRaw, uint8 tRaw, uint8 kRaw, uint256 amtRaw) public {
        uint256 n = bound(nRaw, 2, 5);
        uint8 t = uint8(bound(tRaw, 2, n));
        uint256 k = bound(kRaw, 1, t - 1); // number of distinct approvers (incl. proposer), always < t
        uint256 id = _create(n, t);
        _deposit(id, actors[0], 1_000e6);
        uint256 amt = bound(amtRaw, 1, 1_000e6);

        uint256 pid = _propose(id, actors[0], WITHDRAW, recipient, uint128(amt));
        for (uint256 i = 1; i < k; ++i) {
            _approve(id, pid, actors[i]);
        }
        // the same approver cannot be counted twice, and non-members do not count
        vm.prank(actors[0]);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.AlreadyApproved.selector, id, pid, actors[0]));
        ss.approve(id, pid);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.NotMember.selector, id, stranger));
        ss.approve(id, pid);

        for (uint256 i; i < k; ++i) {
            vm.prank(actors[i]);
            vm.expectRevert(abi.encodeWithSelector(SharedSavings.InsufficientApprovals.selector, id, pid, uint8(k), t));
            ss.execute(id, pid);
        }
        assertEq(usdc.balanceOf(recipient), 0);
        assertEq(_vaultBalance(id), 1_000e6);

        // reaching exactly t approvals unlocks it
        for (uint256 i = k; i < t; ++i) {
            _approve(id, pid, actors[i]);
        }
        _execute(id, pid, actors[0]);
        assertEq(usdc.balanceOf(recipient), amt);
    }

    function testFuzz_SubThresholdCannotChangeMembersOrThreshold(uint8 nRaw, uint8 tRaw) public {
        uint256 n = bound(nRaw, 2, 4);
        uint8 t = uint8(bound(tRaw, 2, n));
        uint256 id = _create(n, t);
        uint256 p1 = _propose(id, actors[0], ADD, erin, 0);
        uint256 p2 = _propose(id, actors[0], SETTHR, address(0), 2);
        uint256 p3 = (n > 2 && t < n) ? _propose(id, actors[0], REMOVE, actors[n - 1], 0) : 0;
        for (uint256 i = 1; i + 1 < t; ++i) {
            _approve(id, p1, actors[i]);
            _approve(id, p2, actors[i]);
            if (p3 != 0) _approve(id, p3, actors[i]);
        }
        // proposer + (t-2) approvers = t-1 < t
        vm.startPrank(actors[0]);
        vm.expectRevert();
        ss.execute(id, p1);
        vm.expectRevert();
        ss.execute(id, p2);
        if (p3 != 0) {
            vm.expectRevert();
            ss.execute(id, p3);
        }
        vm.stopPrank();
        assertEq(ss.getVault(id).members.length, n);
        assertEq(ss.getVault(id).threshold, t);
        assertFalse(ss.isMember(id, erin));
    }

    function testFuzz_DepositAnyAmountExact(uint96 amount) public {
        uint256 amt = bound(amount, 1, type(uint96).max);
        uint256 id = _create(2, 2);
        _deposit(id, alice, amt);
        _deposit(id, bob, amt);
        assertEq(_vaultBalance(id), 2 * amt);
        assertEq(usdc.balanceOf(address(ss)), 2 * amt);
        assertEq(ss.contributionOf(id, alice), amt);
        assertEq(ss.contributionOf(id, bob), amt);
    }

    function testFuzz_ProposalExpiryBoundary(uint32 dt) public {
        uint256 id = _create(2, 2);
        _deposit(id, alice, 10e6);
        uint256 pid = _propose(id, alice, WITHDRAW, recipient, 1e6);
        uint256 created = block.timestamp;
        skip(dt);
        if (dt <= 7 days) {
            _approve(id, pid, bob);
            _execute(id, pid, alice);
            assertEq(usdc.balanceOf(recipient), 1e6);
        } else {
            vm.prank(bob);
            vm.expectRevert(abi.encodeWithSelector(SharedSavings.ProposalExpired.selector, id, pid));
            ss.approve(id, pid);
            assertEq(uint8(ss.getProposal(id, pid).state), uint8(SharedSavings.ProposalState.Expired));
            assertEq(uint256(ss.getProposal(id, pid).expiresAt), created + 7 days);
        }
    }
}
