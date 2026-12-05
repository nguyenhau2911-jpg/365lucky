// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {SharedSavingsBase} from "./SharedSavings.Base.t.sol";
import {SharedSavings} from "../SharedSavings.sol";
import {SharedSavingsProxy} from "../SharedSavingsProxy.sol";
import {SharedSavingsV2} from "./SharedSavings.Mocks.sol";
import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts/proxy/utils/UUPSUpgradeable.sol";
import {IERC1967} from "@openzeppelin/contracts/interfaces/IERC1967.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {Ownable2StepUpgradeable} from "@openzeppelin/contracts-upgradeable/access/Ownable2StepUpgradeable.sol";

contract SharedSavingsUpgradeTest is SharedSavingsBase {
    SharedSavingsV2 internal v2;
    bytes32 internal constant IMPL_SLOT = 0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc;

    function setUp() public override {
        super.setUp();
        v2 = new SharedSavingsV2();
    }

    function _implOf(address proxy) internal view returns (address) {
        return address(uint160(uint256(vm.load(proxy, IMPL_SLOT))));
    }

    function _schedule() internal returns (uint64 readyAt) {
        vm.prank(owner);
        ss.scheduleUpgrade(address(v2));
        readyAt = uint64(block.timestamp + 2 days);
    }

    // ---------------------------------------------------------------- initialization
    function test_Initialize_SecondCallReverts() public {
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        ss.initialize(address(usdc), owner);
        vm.prank(owner);
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        ss.initialize(address(usdc), owner);
    }

    function test_Initialize_BareImplementationIsLocked() public {
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        impl.initialize(address(usdc), owner);
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        v2.initialize(address(usdc), owner);
        assertEq(impl.owner(), address(0));
    }

    function test_Initialize_ZeroArgsRevert() public {
        vm.expectRevert(SharedSavings.ZeroAddress.selector);
        new SharedSavingsProxy(address(impl), abi.encodeCall(SharedSavings.initialize, (address(0), owner)));
        vm.expectRevert(SharedSavings.ZeroAddress.selector);
        new SharedSavingsProxy(address(impl), abi.encodeCall(SharedSavings.initialize, (address(usdc), address(0))));
    }

    // ---------------------------------------------------------------- schedule / cancel
    function test_ScheduleUpgrade_OwnerOnly() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, stranger));
        ss.scheduleUpgrade(address(v2));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, alice));
        ss.scheduleUpgrade(address(v2));
    }

    function test_ScheduleUpgrade_HappyPathAndEvent() public {
        vm.warp(10_000);
        vm.expectEmit(true, false, false, true, address(ss));
        emit SharedSavings.UpgradeScheduled(address(v2), uint64(10_000 + 2 days));
        vm.prank(owner);
        ss.scheduleUpgrade(address(v2));
        (address pending, uint64 readyAt) = ss.pendingUpgrade();
        assertEq(pending, address(v2));
        assertEq(readyAt, 10_000 + 2 days);
    }

    function test_ScheduleUpgrade_RejectsZeroAndNonContract() public {
        vm.startPrank(owner);
        vm.expectRevert(SharedSavings.ZeroAddress.selector);
        ss.scheduleUpgrade(address(0));
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.InvalidImplementation.selector, stranger));
        ss.scheduleUpgrade(stranger);
        vm.stopPrank();
    }

    function test_ScheduleUpgrade_RescheduleRestartsDelay() public {
        _schedule();
        skip(1 days);
        SharedSavingsV2 other = new SharedSavingsV2();
        vm.prank(owner);
        ss.scheduleUpgrade(address(other));
        (address pending, uint64 readyAt) = ss.pendingUpgrade();
        assertEq(pending, address(other));
        assertEq(readyAt, block.timestamp + 2 days);
    }

    function test_CancelUpgrade_OwnerOnlyAndEvent() public {
        _schedule();
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, stranger));
        ss.cancelUpgrade();

        vm.expectEmit(true, false, false, true, address(ss));
        emit SharedSavings.UpgradeCancelled(address(v2));
        vm.prank(owner);
        ss.cancelUpgrade();
        (address pending, uint64 readyAt) = ss.pendingUpgrade();
        assertEq(pending, address(0));
        assertEq(readyAt, 0);

        vm.prank(owner);
        vm.expectRevert(SharedSavings.UpgradeNotScheduled.selector);
        ss.cancelUpgrade();
    }

    // ---------------------------------------------------------------- upgradeToAndCall guards
    function test_Upgrade_RevertsForNonOwner() public {
        _schedule();
        skip(2 days);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, stranger));
        ss.upgradeToAndCall(address(v2), "");
    }

    function test_Upgrade_RevertsWhenNothingScheduled() public {
        vm.prank(owner);
        vm.expectRevert(SharedSavings.UpgradeNotScheduled.selector);
        ss.upgradeToAndCall(address(v2), "");
    }

    function test_Upgrade_RevertsBeforeDelay() public {
        uint64 readyAt = _schedule();
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.UpgradeNotReady.selector, readyAt));
        ss.upgradeToAndCall(address(v2), "");
        vm.warp(readyAt - 1);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.UpgradeNotReady.selector, readyAt));
        ss.upgradeToAndCall(address(v2), "");
        assertEq(_implOf(address(ss)), address(impl));
    }

    function test_Upgrade_RevertsOnDifferentImplementation() public {
        _schedule();
        skip(2 days);
        SharedSavingsV2 other = new SharedSavingsV2();
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(SharedSavings.UpgradeMismatch.selector, address(other), address(v2)));
        ss.upgradeToAndCall(address(other), "");
    }

    function test_Upgrade_CannotBeCalledOnBareImplementation() public {
        vm.prank(owner);
        vm.expectRevert(UUPSUpgradeable.UUPSUnauthorizedCallContext.selector);
        impl.upgradeToAndCall(address(v2), "");
    }

    function test_Upgrade_NonUUPSImplementationRejectedEvenIfScheduled() public {
        vm.prank(owner);
        ss.scheduleUpgrade(address(usdc)); // has code, but is not UUPS
        skip(2 days);
        vm.prank(owner);
        vm.expectRevert();
        ss.upgradeToAndCall(address(usdc), "");
        assertEq(_implOf(address(ss)), address(impl));
    }

    // ---------------------------------------------------------------- successful upgrade
    function test_Upgrade_SucceedsExactlyAtDelayAndPreservesState() public {
        // build state under V1: 2 vaults, balances, a pending and an executed proposal
        uint256 v1 = _create(3, 2);
        uint256 v2id = _create(2, 2);
        _deposit(v1, alice, 600e6);
        _deposit(v1, bob, 400e6);
        _deposit(v2id, alice, 50e6);
        uint256 done = _proposeApproveExecute(v1, 2, WITHDRAW, stranger, 100e6);
        uint256 pending = _propose(v1, carol, WITHDRAW, dave, 200e6);
        _approve(v1, pending, bob);

        uint64 readyAt = _schedule();
        vm.warp(readyAt); // exactly UPGRADE_DELAY
        vm.expectEmit(true, false, false, true, address(ss));
        emit IERC1967.Upgraded(address(v2));
        vm.prank(owner);
        ss.upgradeToAndCall(address(v2), abi.encodeCall(SharedSavingsV2.initializeV2, (42)));

        assertEq(_implOf(address(ss)), address(v2));
        SharedSavingsV2 up = SharedSavingsV2(address(ss));
        assertEq(up.version(), 2);
        assertEq(up.newValue(), 42);
        // schedule cleared
        (address pAddr, uint64 pReady) = ss.pendingUpgrade();
        assertEq(pAddr, address(0));
        assertEq(pReady, 0);

        // V1 data preserved
        assertEq(ss.owner(), owner);
        assertEq(ss.usdc(), address(usdc));
        assertEq(ss.vaultCount(), 2);
        SharedSavings.VaultView memory a = ss.getVault(v1);
        assertEq(a.balance, 900e6);
        assertEq(a.members.length, 3);
        assertEq(a.members[2], carol);
        assertEq(a.threshold, 2);
        assertEq(a.contributions[0], 600e6);
        assertEq(a.contributions[1], 400e6);
        assertEq(_vaultBalance(v2id), 50e6);
        assertEq(usdc.balanceOf(address(ss)), 950e6);
        assertEq(ss.vaultsOfPage(alice, 0, 10).length, 2);
        assertEq(ss.proposalCount(v1), 2);
        assertEq(uint8(ss.getProposal(v1, done).state), uint8(SharedSavings.ProposalState.Executed));
        assertEq(uint8(ss.getProposal(v1, pending).state), uint8(SharedSavings.ProposalState.Ready));

        // pending proposal can still be executed after the upgrade
        _execute(v1, pending, alice);
        assertEq(usdc.balanceOf(dave), 200e6);
        assertEq(_vaultBalance(v1), 700e6);

        // V2 state lives in a different namespace and does not collide with V1
        up.setNewValue(7);
        assertEq(up.newValue(), 7);
        assertEq(uint256(vm.load(address(ss), up.V2_LOCATION())), 7);
        assertEq(ss.getVault(v1).balance, 700e6);
        assertEq(ss.vaultCount(), 2);

        // initializeV2 can only run once; schedule is consumed
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        up.initializeV2(1);
        vm.prank(owner);
        vm.expectRevert(SharedSavings.UpgradeNotScheduled.selector);
        ss.upgradeToAndCall(address(v2), "");
    }

    function test_Upgrade_NewImplementationKeepsGuards() public {
        _schedule();
        skip(2 days);
        vm.prank(owner);
        ss.upgradeToAndCall(address(v2), "");
        // still owner-only, still initialised
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, stranger));
        ss.scheduleUpgrade(address(impl));
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        ss.initialize(address(usdc), stranger);
    }

    // ---------------------------------------------------------------- ownership
    function test_Ownable2Step_TransferNeedsAccept() public {
        address newOwner = makeAddr("newOwner");
        vm.expectEmit(true, true, false, false, address(ss));
        emit Ownable2StepUpgradeable.OwnershipTransferStarted(owner, newOwner);
        vm.prank(owner);
        ss.transferOwnership(newOwner);
        assertEq(ss.owner(), owner);
        assertEq(ss.pendingOwner(), newOwner);

        // pending owner has no powers yet
        vm.prank(newOwner);
        vm.expectRevert(abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, newOwner));
        ss.scheduleUpgrade(address(v2));

        // only the pending owner may accept
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, stranger));
        ss.acceptOwnership();
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, owner));
        ss.acceptOwnership();

        vm.expectEmit(true, true, false, false, address(ss));
        emit OwnableUpgradeable.OwnershipTransferred(owner, newOwner);
        vm.prank(newOwner);
        ss.acceptOwnership();
        assertEq(ss.owner(), newOwner);
        assertEq(ss.pendingOwner(), address(0));

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, owner));
        ss.scheduleUpgrade(address(v2));
        vm.prank(newOwner);
        ss.scheduleUpgrade(address(v2));
    }

    function test_Ownable2Step_TransferOnlyByOwner() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, stranger));
        ss.transferOwnership(stranger);
    }

    function test_RenounceOwnershipAlwaysReverts() public {
        vm.prank(owner);
        vm.expectRevert(SharedSavings.RenounceDisabled.selector);
        ss.renounceOwnership();
        vm.prank(stranger);
        vm.expectRevert(SharedSavings.RenounceDisabled.selector);
        ss.renounceOwnership();
        assertEq(ss.owner(), owner);
    }

    // ---------------------------------------------------------------- storage slot
    function test_StorageSlotConstantMatchesEip7201Formula() public {
        bytes32 expected =
            keccak256(abi.encode(uint256(keccak256("lucky365.storage.SharedSavings")) - 1)) & ~bytes32(uint256(0xff));
        // the literal copied from the source (private constant STORAGE_LOCATION)
        assertEq(expected, bytes32(0xb00f39afa5613ec4e797966c6c1d754f5476eb74e8dc029e2c411dccd3f5c100));
        // and the contract really uses it: Layout.usdc is slot+0, vaultCount slot+1
        assertEq(address(uint160(uint256(vm.load(address(ss), expected)))), address(usdc));
        assertEq(uint256(vm.load(address(ss), bytes32(uint256(expected) + 1))), 0);
        _create(2, 2);
        assertEq(uint256(vm.load(address(ss), bytes32(uint256(expected) + 1))), 1);
    }
}
