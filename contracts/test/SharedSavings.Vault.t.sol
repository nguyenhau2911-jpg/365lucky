// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {SharedSavingsBase} from "./SharedSavings.Base.t.sol";
import {SharedSavings} from "../SharedSavings.sol";
import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";

contract SharedSavingsVaultTest is SharedSavingsBase {
    // ---------------------------------------------------------------- init
    function test_InitialState() public view {
        assertEq(ss.usdc(), address(usdc));
        assertEq(ss.owner(), owner);
        assertEq(ss.vaultCount(), 0);
        assertEq(ss.UPGRADE_DELAY(), 2 days);
    }

    // ---------------------------------------------------------------- createVault happy
    function test_CreateVault_HappyPath() public {
        vm.warp(1_000_000);
        address[] memory m = new address[](3);
        m[0] = bob;
        m[1] = alice; // creator not first
        m[2] = carol;
        vm.prank(alice);
        uint256 id = ss.createVault("Trip", "Beach", 5_000e6, m, 2);
        assertEq(id, 1);
        assertEq(ss.vaultCount(), 1);

        SharedSavings.VaultView memory v = ss.getVault(1);
        assertEq(v.name, "Trip");
        assertEq(v.goalName, "Beach");
        assertEq(v.goalAmount, 5_000e6);
        assertEq(v.balance, 0);
        assertEq(v.threshold, 2);
        assertEq(v.createdAt, 1_000_000);
        assertEq(v.members.length, 3);
        assertEq(v.members[0], bob);
        assertEq(v.members[1], alice);
        assertEq(v.members[2], carol);
        assertEq(v.contributions.length, 3);
        for (uint256 i; i < 3; ++i) {
            assertEq(v.contributions[i], 0);
            assertTrue(ss.isMember(1, v.members[i]));
            uint256[] memory ids = ss.vaultsOfPage(v.members[i], 0, 10);
            assertEq(ids.length, 1);
            assertEq(ids[0], 1);
        }
        assertFalse(ss.isMember(1, stranger));
        assertEq(ss.vaultsOfPage(stranger, 0, 10).length, 0);
        assertEq(ss.proposalCount(1), 0);
    }

    function test_CreateVault_EmitsEventsWithExactArgs() public {
        address[] memory m = _members(3);
        vm.expectEmit(true, true, false, true, address(ss));
        emit SharedSavings.VaultCreated(1, alice, "Trip", 1_000e6, 3);
        for (uint256 i; i < 3; ++i) {
            vm.expectEmit(true, true, false, true, address(ss));
            emit SharedSavings.MemberAdded(1, m[i]);
        }
        vm.prank(alice);
        ss.createVault("Trip", "Goal", 1_000e6, m, 3);
    }

    function test_CreateVault_IdsIncrementAndBoundaries() public {
        uint256 a = _create(2, 2);
        uint256 b = _create(5, 5);
        assertEq(a, 1);
        assertEq(b, 2);
        assertEq(ss.getVault(2).members.length, 5);
        assertEq(ss.getVault(2).threshold, 5);
        // 40-char names are the max accepted
        address[] memory m = _members(2);
        vm.prank(alice);
        ss.createVault(_longStr(40, "a"), _longStr(40, "b"), 1, m, 2);
        assertEq(ss.vaultCount(), 3);
    }

    // ---------------------------------------------------------------- createVault reverts
    function test_CreateVault_RevertsWhenCreatorNotMember() public {
        address[] memory m = new address[](2);
        m[0] = bob;
        m[1] = carol;
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.NotMember.selector, 1, alice));
        ss.createVault("Trip", "Goal", 1, m, 2);
    }

    function test_CreateVault_RevertsOnOneMember() public {
        address[] memory m = _members(1);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidMemberCount.selector, 1));
        ss.createVault("Trip", "Goal", 1, m, 2);
    }

    function test_CreateVault_RevertsOnSixMembers() public {
        address[] memory m = _members(6);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidMemberCount.selector, 6));
        ss.createVault("Trip", "Goal", 1, m, 2);
    }

    function test_CreateVault_RevertsOnZeroMembers() public {
        address[] memory m = new address[](0);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidMemberCount.selector, 0));
        ss.createVault("Trip", "Goal", 1, m, 2);
    }

    function test_CreateVault_RevertsOnDuplicateMember() public {
        address[] memory m = new address[](3);
        m[0] = alice;
        m[1] = bob;
        m[2] = alice;
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.DuplicateMember.selector, alice));
        ss.createVault("Trip", "Goal", 1, m, 2);
    }

    function test_CreateVault_RevertsOnZeroMember() public {
        address[] memory m = new address[](2);
        m[0] = alice;
        m[1] = address(0);
        vm.prank(alice);
        vm.expectRevert(SharedSavings.ZeroAddress.selector);
        ss.createVault("Trip", "Goal", 1, m, 2);
    }

    function test_CreateVault_RevertsOnThresholdBelowTwo() public {
        address[] memory m = _members(3);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidThreshold.selector, 1, 3));
        ss.createVault("Trip", "Goal", 1, m, 1);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidThreshold.selector, 0, 3));
        ss.createVault("Trip", "Goal", 1, m, 0);
    }

    function test_CreateVault_RevertsOnThresholdAboveN() public {
        address[] memory m = _members(3);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidThreshold.selector, 4, 3));
        ss.createVault("Trip", "Goal", 1, m, 4);
    }

    function test_CreateVault_RevertsOnEmptyOrLongName() public {
        address[] memory m = _members(2);
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidName.selector, 0));
        ss.createVault("", "Goal", 1, m, 2);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidName.selector, 41));
        ss.createVault(_longStr(41, "x"), "Goal", 1, m, 2);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidName.selector, 0));
        ss.createVault("Trip", "", 1, m, 2);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidName.selector, 41));
        ss.createVault("Trip", _longStr(41, "x"), 1, m, 2);
        vm.stopPrank();
    }

    function test_CreateVault_RevertsOnZeroGoal() public {
        address[] memory m = _members(2);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidGoalAmount.selector, 0));
        ss.createVault("Trip", "Goal", 0, m, 2);
    }

    function test_CreateVault_FailedCreateDoesNotConsumeId() public {
        address[] memory m = _members(1);
        vm.prank(alice);
        vm.expectRevert();
        ss.createVault("Trip", "Goal", 1, m, 2);
        assertEq(ss.vaultCount(), 0);
    }

    // ---------------------------------------------------------------- deposit
    function test_Deposit_ExactAccountingAndContributions() public {
        uint256 id = _create(3, 2);
        _deposit(id, alice, 100e6);
        _deposit(id, bob, 250e6);
        _deposit(id, alice, 50e6);

        assertEq(usdc.balanceOf(address(ss)), 400e6);
        assertEq(usdc.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(bob), 0);
        SharedSavings.VaultView memory v = ss.getVault(id);
        assertEq(v.balance, 400e6);
        assertEq(v.contributions[0], 150e6); // alice
        assertEq(v.contributions[1], 250e6); // bob
        assertEq(v.contributions[2], 0); // carol
        assertEq(ss.contributionOf(id, alice), 150e6);
        assertEq(ss.contributionOf(id, bob), 250e6);
        assertEq(ss.contributionOf(id, carol), 0);
        assertEq(ss.contributionOf(id, stranger), 0);
    }

    function test_Deposit_EmitsEvent() public {
        uint256 id = _create(2, 2);
        _fund(alice, 100e6);
        vm.prank(alice);
        ss.deposit(id, 40e6);
        vm.expectEmit(true, true, false, true, address(ss));
        emit SharedSavings.Deposited(id, alice, 60e6, 100e6);
        vm.prank(alice);
        ss.deposit(id, 60e6);
    }

    function test_Deposit_VaultsAreIsolated() public {
        uint256 a = _create(2, 2);
        uint256 b = _create(3, 3);
        _deposit(a, alice, 10e6);
        _deposit(b, bob, 20e6);
        assertEq(_vaultBalance(a), 10e6);
        assertEq(_vaultBalance(b), 20e6);
        assertEq(ss.contributionOf(a, bob), 0);
        assertEq(ss.contributionOf(b, alice), 0);
        assertEq(usdc.balanceOf(address(ss)), 30e6);
    }

    function test_Deposit_RevertsForNonMember() public {
        uint256 id = _create(2, 2);
        _fund(stranger, 10e6);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.NotMember.selector, id, stranger));
        ss.deposit(id, 10e6);
        assertEq(usdc.balanceOf(address(ss)), 0);
    }

    function test_Deposit_MemberOfOtherVaultCannotDepositHere() public {
        _create(2, 2); // alice, bob
        uint256 id2 = _create(3, 2); // alice, bob, carol
        _fund(carol, 5e6);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.NotMember.selector, 1, carol));
        ss.deposit(1, 5e6);
        vm.prank(carol);
        ss.deposit(id2, 5e6);
    }

    function test_Deposit_RevertsOnZeroAmount() public {
        uint256 id = _create(2, 2);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidAmount.selector, 0));
        ss.deposit(id, 0);
    }

    function test_Deposit_RevertsOnUnknownVault() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.VaultNotFound.selector, 0));
        ss.deposit(0, 1);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.VaultNotFound.selector, 1));
        ss.deposit(1, 1);
    }

    function test_Deposit_RevertsWithoutAllowanceOrBalance() public {
        uint256 id = _create(2, 2);
        usdc.mint(alice, 10e6); // no approval
        vm.prank(alice);
        vm.expectRevert();
        ss.deposit(id, 10e6);
        _fund(bob, 5e6);
        vm.prank(bob);
        vm.expectRevert(); // insufficient balance
        ss.deposit(id, 6e6);
        assertEq(_vaultBalance(id), 0);
    }

    function test_Deposit_RevertsOnUint128Overflow() public {
        uint256 id = _create(2, 2);
        uint256 big = uint256(type(uint128).max) + 1;
        _fund(alice, big);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.AmountOverflow.selector, big));
        ss.deposit(id, big);

        // cumulative overflow: fill to max then add 1
        usdc.mint(alice, 1);
        vm.prank(alice);
        ss.deposit(id, type(uint128).max);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.AmountOverflow.selector, uint256(type(uint128).max) + 1));
        ss.deposit(id, 1);
    }

    // ---------------------------------------------------------------- views
    function test_Views_RevertOnUnknownVault() public {
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.VaultNotFound.selector, 1));
        ss.getVault(1);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.VaultNotFound.selector, 0));
        ss.isMember(0, alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.VaultNotFound.selector, 1));
        ss.contributionOf(1, alice);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.VaultNotFound.selector, 1));
        ss.proposalCount(1);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.VaultNotFound.selector, 1));
        ss.getProposals(1, 0, 10);
    }

    function test_Initialize_CannotBeCalledTwice() public {
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        ss.initialize(address(usdc), stranger);
    }
}
