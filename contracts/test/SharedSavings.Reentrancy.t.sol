// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {SharedSavingsBase} from "./SharedSavings.Base.t.sol";
import {SharedSavings} from "../SharedSavings.sol";
import {ReentrantToken, ReentrantMember, FeeOnTransferToken} from "./SharedSavings.Mocks.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract SharedSavingsReentrancyTest is SharedSavingsBase {
    ReentrantToken internal rtoken;
    SharedSavings internal rss;
    ReentrantMember internal attacker;

    function _rcreate() internal returns (uint256 vid) {
        address[] memory m = new address[](3);
        m[0] = alice;
        m[1] = address(attacker);
        m[2] = bob;
        vm.prank(alice);
        vid = rss.createVault("Re", "Goal", 1_000e6, m, 2);
    }

    function _setupReentrant() internal {
        rtoken = new ReentrantToken();
        rss = _deployProxy(address(rtoken));
        attacker = new ReentrantMember(rss, rtoken);
    }

    function _rdeposit(uint256 vid, address who, uint256 amount) internal {
        rtoken.mint(who, amount);
        vm.startPrank(who);
        rtoken.approve(address(rss), amount);
        rss.deposit(vid, amount);
        vm.stopPrank();
    }

    // ---------------------------------------------------------------- reentry from payout
    function test_Reentrancy_ExecutePayoutCannotReenterExecute() public {
        _setupReentrant();
        uint256 vid = _rcreate();
        _rdeposit(vid, alice, 1_000e6);

        vm.prank(address(attacker));
        uint256 pid = rss.propose(vid, WITHDRAW, address(attacker), 400e6, "pay me");
        vm.prank(alice);
        rss.approve(vid, pid);

        rtoken.setHooks(true);
        attacker.arm(0, vid, pid); // re-enter execute during the payout
        attacker.executeProposal(vid, pid);

        assertTrue(attacker.attempted());
        assertFalse(attacker.reentrySucceeded());
        assertEq(attacker.reentryRevertSelector(), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        // paid exactly once
        assertEq(rtoken.balanceOf(address(attacker)), 400e6);
        assertEq(rtoken.balanceOf(address(rss)), 600e6);
        assertEq(rss.getVault(vid).balance, 600e6);
    }

    function test_Reentrancy_ExecutePayoutCannotReenterDeposit() public {
        _setupReentrant();
        uint256 vid = _rcreate();
        _rdeposit(vid, alice, 1_000e6);
        rtoken.mint(address(attacker), 10e6);

        vm.prank(address(attacker));
        uint256 pid = rss.propose(vid, WITHDRAW, address(attacker), 100e6, "pay me");
        vm.prank(alice);
        rss.approve(vid, pid);

        rtoken.setHooks(true);
        attacker.arm(1, vid, pid);
        attacker.executeProposal(vid, pid);

        assertFalse(attacker.reentrySucceeded());
        assertEq(attacker.reentryRevertSelector(), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        assertEq(rss.getVault(vid).balance, 900e6);
        assertEq(rtoken.balanceOf(address(rss)), 900e6);
    }

    function test_Reentrancy_ApproveDuringPayoutCannotRevive() public {
        // approve() is not nonReentrant, but the executed proposal is closed before the transfer
        _setupReentrant();
        uint256 vid = _rcreate();
        _rdeposit(vid, alice, 1_000e6);
        vm.prank(address(attacker));
        uint256 pid = rss.propose(vid, WITHDRAW, address(attacker), 100e6, "pay me");
        vm.prank(alice);
        rss.approve(vid, pid);

        rtoken.setHooks(true);
        attacker.arm(2, vid, pid);
        attacker.executeProposal(vid, pid);

        assertFalse(attacker.reentrySucceeded());
        assertEq(
            attacker.reentryRevertSelector(), SharedSavings.ProposalNotPending.selector
        );
        assertEq(rtoken.balanceOf(address(attacker)), 100e6);
    }

    // ---------------------------------------------------------------- reentry from deposit
    function test_Reentrancy_DepositCannotReenterDeposit() public {
        _setupReentrant();
        uint256 vid = _rcreate();
        rtoken.mint(address(attacker), 50e6);

        rtoken.setHooks(true);
        attacker.arm(1, vid, 0);
        attacker.depositToVault(vid, 20e6);

        assertTrue(attacker.attempted());
        assertFalse(attacker.reentrySucceeded());
        assertEq(attacker.reentryRevertSelector(), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        assertEq(rss.getVault(vid).balance, 20e6);
        assertEq(rss.contributionOf(vid, address(attacker)), 20e6);
        assertEq(rtoken.balanceOf(address(rss)), 20e6);
        assertEq(rtoken.balanceOf(address(attacker)), 30e6);
    }

    function test_Reentrancy_DepositCannotTriggerExecuteOfReadyProposal() public {
        _setupReentrant();
        uint256 vid = _rcreate();
        _rdeposit(vid, alice, 500e6);
        // a ready withdraw to the attacker, which it tries to execute from inside a deposit's token hook
        vm.prank(address(attacker));
        uint256 pid = rss.propose(vid, WITHDRAW, address(attacker), 300e6, "pay me");
        vm.prank(alice);
        rss.approve(vid, pid);
        rtoken.mint(address(attacker), 10e6);

        rtoken.setHooks(true);
        attacker.arm(0, vid, pid);
        attacker.depositToVault(vid, 10e6);

        assertFalse(attacker.reentrySucceeded());
        assertEq(attacker.reentryRevertSelector(), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        assertEq(rss.getVault(vid).balance, 510e6);
        assertEq(uint8(rss.getProposal(vid, pid).status), uint8(SharedSavings.Status.Pending));
        assertEq(rtoken.balanceOf(address(attacker)), 0); // 10 deposited, nothing withdrawn
    }

    // ---------------------------------------------------------------- fee-on-transfer
    function test_FeeOnTransfer_DepositCreditsOnlyWhatArrived() public {
        FeeOnTransferToken ftoken = new FeeOnTransferToken(100); // 1%
        SharedSavings fss = _deployProxy(address(ftoken));
        address[] memory m = _members(2);
        vm.prank(alice);
        uint256 vid = fss.createVault("Fee", "Goal", 1e6, m, 2);

        ftoken.mint(alice, 1_000e6);
        vm.startPrank(alice);
        ftoken.approve(address(fss), 1_000e6);
        vm.expectEmit(true, true, false, true, address(fss));
        emit SharedSavings.Deposited(vid, alice, 990e6, 990e6);
        fss.deposit(vid, 1_000e6);
        vm.stopPrank();

        assertEq(ftoken.balanceOf(address(fss)), 990e6);
        assertEq(fss.getVault(vid).balance, 990e6);
        assertEq(fss.contributionOf(vid, alice), 990e6);
        assertEq(ftoken.balanceOf(alice), 0);
    }

    function test_FeeOnTransfer_VaultNeverCreditedMoreThanHeld() public {
        FeeOnTransferToken ftoken = new FeeOnTransferToken(250); // 2.5%
        SharedSavings fss = _deployProxy(address(ftoken));
        address[] memory m = _members(2);
        vm.prank(alice);
        uint256 vid = fss.createVault("Fee", "Goal", 1e6, m, 2);
        ftoken.mint(alice, 400e6);
        ftoken.mint(bob, 600e6);
        vm.prank(alice);
        ftoken.approve(address(fss), type(uint256).max);
        vm.prank(bob);
        ftoken.approve(address(fss), type(uint256).max);
        vm.prank(alice);
        fss.deposit(vid, 400e6);
        vm.prank(bob);
        fss.deposit(vid, 600e6);
        assertEq(fss.getVault(vid).balance, ftoken.balanceOf(address(fss)));
        assertEq(fss.getVault(vid).balance, 390e6 + 585e6);
    }

    function test_FeeOnTransfer_FullFeeDepositRevertsWithZeroReceived() public {
        FeeOnTransferToken ftoken = new FeeOnTransferToken(10_000); // 100%
        SharedSavings fss = _deployProxy(address(ftoken));
        address[] memory m = _members(2);
        vm.prank(alice);
        uint256 vid = fss.createVault("Fee", "Goal", 1e6, m, 2);
        ftoken.mint(alice, 10e6);
        vm.startPrank(alice);
        ftoken.approve(address(fss), 10e6);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidAmount.selector, 0));
        fss.deposit(vid, 10e6);
        vm.stopPrank();
    }

    function test_FeeOnTransfer_WithdrawOfCreditedBalanceDrainsExactly() public {
        FeeOnTransferToken ftoken = new FeeOnTransferToken(100);
        SharedSavings fss = _deployProxy(address(ftoken));
        address[] memory m = _members(2);
        vm.prank(alice);
        uint256 vid = fss.createVault("Fee", "Goal", 1e6, m, 2);
        ftoken.mint(alice, 1_000e6);
        vm.startPrank(alice);
        ftoken.approve(address(fss), 1_000e6);
        fss.deposit(vid, 1_000e6);
        uint256 pid = fss.propose(vid, WITHDRAW, carol, 990e6, "all");
        vm.stopPrank();
        vm.prank(bob);
        fss.approve(vid, pid);
        vm.prank(bob);
        fss.execute(vid, pid);
        assertEq(fss.getVault(vid).balance, 0);
        assertEq(ftoken.balanceOf(address(fss)), 0);
        // recipient gets the amount net of the token's own transfer fee
        assertEq(ftoken.balanceOf(carol), 990e6 - 9_900_000);
    }
}
