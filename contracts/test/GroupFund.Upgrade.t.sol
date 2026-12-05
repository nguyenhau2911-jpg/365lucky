// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import {IERC1967} from "@openzeppelin/contracts/interfaces/IERC1967.sol";
import {GroupFund} from "../GroupFund.sol";
import {GroupFundTestBase} from "./GroupFund.Base.t.sol";
import {GroupFundV2, NotUUPS} from "./GroupFund.Mocks.sol";

/// @dev Scheduled UUPS upgrades, Ownable2Step, renounce lock, ERC-7201 namespace.
contract GroupFundUpgradeTest is GroupFundTestBase {
    bytes32 internal constant IMPL_SLOT = 0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc;
    GroupFundV2 internal v2;

    function setUp() public override {
        super.setUp();
        v2 = new GroupFundV2();
    }

    function _unauthorized(address who) internal pure returns (bytes memory) {
        return abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", who);
    }

    function _schedule() internal {
        vm.prank(owner);
        gf.scheduleUpgrade(address(v2));
    }

    function _upgrade(bytes memory data) internal {
        vm.prank(owner);
        gf.upgradeToAndCall(address(v2), data);
    }

    function _implementation() internal view returns (address) {
        return address(uint160(uint256(vm.load(address(gf), IMPL_SLOT))));
    }

    // ------------------------------------------------------------------ scheduleUpgrade / cancelUpgrade
    function test_Schedule_OwnerOnlyAndEmitsReadyAt() public {
        vm.prank(alice);
        vm.expectRevert(_unauthorized(alice));
        gf.scheduleUpgrade(address(v2));
        assertEq(gf.UPGRADE_DELAY(), 2 days);
        vm.expectEmit(true, false, false, true, address(gf));
        emit GroupFund.UpgradeScheduled(address(v2), uint64(block.timestamp + 2 days));
        _schedule();
        (address pending, uint64 readyAt) = gf.pendingUpgrade();
        assertEq(pending, address(v2));
        assertEq(readyAt, block.timestamp + 2 days);
    }

    function test_Schedule_RejectsZeroAndNonContract() public {
        vm.startPrank(owner);
        vm.expectRevert(GroupFund.ZeroAddress.selector);
        gf.scheduleUpgrade(address(0));
        vm.expectRevert(GroupFund.InvalidImplementation.selector);
        gf.scheduleUpgrade(makeAddr("eoa"));
        vm.stopPrank();
    }

    function test_Schedule_ReschedulingRestartsTheDelay() public {
        _schedule();
        warpDays(1);
        _schedule();
        (, uint64 readyAt) = gf.pendingUpgrade();
        assertEq(readyAt, block.timestamp + 2 days);
        skip(1 days + 1); // original ready time has passed, new one has not
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.UpgradeNotReady.selector, readyAt));
        gf.upgradeToAndCall(address(v2), "");
    }

    function test_Cancel_OwnerOnlyAndClearsSchedule() public {
        vm.prank(owner);
        vm.expectRevert(GroupFund.UpgradeNotScheduled.selector);
        gf.cancelUpgrade();
        _schedule();
        vm.prank(alice);
        vm.expectRevert(_unauthorized(alice));
        gf.cancelUpgrade();
        vm.expectEmit(true, false, false, true, address(gf));
        emit GroupFund.UpgradeCancelled(address(v2));
        vm.prank(owner);
        gf.cancelUpgrade();
        (address pending, uint64 readyAt) = gf.pendingUpgrade();
        assertEq(pending, address(0));
        assertEq(readyAt, 0);
        skip(3 days);
        vm.prank(owner);
        vm.expectRevert(GroupFund.UpgradeNotScheduled.selector);
        gf.upgradeToAndCall(address(v2), "");
    }

    // ------------------------------------------------------------------ upgradeToAndCall gates
    function test_Upgrade_OnlyOwner() public {
        _schedule();
        skip(2 days);
        vm.prank(alice);
        vm.expectRevert(_unauthorized(alice));
        gf.upgradeToAndCall(address(v2), "");
    }

    function test_Upgrade_RevertsWhenNothingScheduled() public {
        vm.prank(owner);
        vm.expectRevert(GroupFund.UpgradeNotScheduled.selector);
        gf.upgradeToAndCall(address(v2), "");
    }

    function test_Upgrade_RevertsOnMismatchedImplementation() public {
        _schedule();
        skip(2 days);
        GroupFundV2 other = new GroupFundV2();
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.UpgradeMismatch.selector, address(v2)));
        gf.upgradeToAndCall(address(other), "");
    }

    function test_Upgrade_DelayIsExactlyTwoDays() public {
        _schedule();
        (, uint64 readyAt) = gf.pendingUpgrade();
        skip(2 days - 1);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.UpgradeNotReady.selector, readyAt));
        gf.upgradeToAndCall(address(v2), "");
        skip(1);
        vm.expectEmit(true, false, false, false, address(gf));
        emit IERC1967.Upgraded(address(v2));
        _upgrade("");
        assertEq(_implementation(), address(v2));
    }

    function test_Upgrade_ScheduleIsConsumedAndCannotBeReplayed() public {
        _schedule();
        skip(2 days);
        _upgrade("");
        (address pending, uint64 readyAt) = gf.pendingUpgrade();
        assertEq(pending, address(0));
        assertEq(readyAt, 0);
        vm.prank(owner);
        vm.expectRevert(GroupFund.UpgradeNotScheduled.selector);
        gf.upgradeToAndCall(address(v2), "");
    }

    function test_Upgrade_NonUUPSImplementationIsRejectedAndStateKept() public {
        NotUUPS bad = new NotUUPS();
        vm.prank(owner);
        gf.scheduleUpgrade(address(bad));
        skip(2 days);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSignature("ERC1967InvalidImplementation(address)", address(bad)));
        gf.upgradeToAndCall(address(bad), "");
        assertEq(_implementation(), address(impl));
        (address pending,) = gf.pendingUpgrade();
        assertEq(pending, address(bad)); // revert rolled back the schedule consumption
    }

    function test_Upgrade_CannotBeCalledOnBareImplementation() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSignature("UUPSUnauthorizedCallContext()"));
        impl.upgradeToAndCall(address(v2), "");
    }

    // ------------------------------------------------------------------ state preserved
    function test_Upgrade_PreservesFundStateFundsAndOwnership() public {
        uint256 id = poolFund(); // alice 10, bob 5, carol 10, pool 5
        uint256 id2 = newDebtFund();
        joinCode(id2, bob, 1 * U);
        fined(id2, bob, alice); // bob: debt 4
        bytes32 hashBefore = rulesHash(id);
        uint256 proxyBal = bal(address(gf));
        _schedule();
        skip(2 days);
        _upgrade(abi.encodeCall(GroupFundV2.initializeV2, (42)));

        GroupFundV2 up = GroupFundV2(address(gf));
        assertEq(up.version(), 2);
        assertEq(up.extra(), 42);
        assertEq(up.owner(), owner);
        assertEq(up.usdc(), address(usdc));
        assertEq(up.fundCount(), 2);
        assertEq(fv(id).pool, 5 * U);
        assertEq(fv(id).totalDeposits, 25 * U);
        assertEq(fv(id).memberCount, 3);
        assertEq(rulesHash(id), hashBefore);
        assertEq(mem(id, bob).deposit, 5 * U);
        assertEq(mem(id2, bob).debt, 4 * U);
        assertEq(up.fundsOfPage(bob, 0, 10).length, 2);
        assertEq(bal(address(gf)), proxyBal);

        // old logic keeps working on old data; new namespace is independent
        uint256 before = bal(bob);
        depositAs(id, bob, 1 * U);
        assertEq(before - bal(bob), 1 * U);
        up.setExtra(7);
        assertEq(up.extra(), 7);
        assertEq(fv(id).totalDeposits, 26 * U);
        warpDays(8);
        leaveAs(id, carol); // exit path still pays out from preserved funds
        assertFalse(mem(id, carol).joined);
    }

    function test_Upgrade_WithoutInitDataLeavesNewNamespaceEmptyAndInitializeV2OnlyOnce() public {
        _schedule();
        skip(2 days);
        _upgrade("");
        GroupFundV2 up = GroupFundV2(address(gf));
        assertEq(up.extra(), 0);
        up.initializeV2(5);
        assertEq(up.extra(), 5);
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        up.initializeV2(6);
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        up.initialize(address(usdc), alice); // original initializer stays spent
    }

    // ------------------------------------------------------------------ Ownable2Step / renounce
    function test_Ownership_TwoStepTransfer() public {
        vm.prank(alice);
        vm.expectRevert(_unauthorized(alice));
        gf.transferOwnership(alice);
        vm.prank(owner);
        gf.transferOwnership(alice);
        assertEq(gf.owner(), owner);
        assertEq(gf.pendingOwner(), alice);
        vm.prank(bob);
        vm.expectRevert(_unauthorized(bob));
        gf.acceptOwnership();
        vm.expectEmit(true, true, false, false, address(gf));
        emit OwnershipTransferred(owner, alice);
        vm.prank(alice);
        gf.acceptOwnership();
        assertEq(gf.owner(), alice);
        assertEq(gf.pendingOwner(), address(0));
        vm.prank(owner);
        vm.expectRevert(_unauthorized(owner));
        gf.scheduleUpgrade(address(v2));
        vm.prank(alice);
        gf.scheduleUpgrade(address(v2));
    }

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    function test_Ownership_RenounceAlwaysReverts() public {
        vm.prank(owner);
        vm.expectRevert(GroupFund.RenounceDisabled.selector);
        gf.renounceOwnership();
        vm.prank(alice);
        vm.expectRevert(GroupFund.RenounceDisabled.selector);
        gf.renounceOwnership();
        assertEq(gf.owner(), owner);
    }

    // ------------------------------------------------------------------ ERC-7201 namespace
    function test_StorageSlot_MatchesErc7201Formula() public {
        bytes32 expected = keccak256(abi.encode(uint256(keccak256("lucky365.storage.GroupFund")) - 1)) & ~bytes32(uint256(0xff));
        assertEq(expected, 0x7519932c79d3810cba7c874147012b54368aa0f7658df186aa7d9d4b34d8bf00);
        // first field of the namespaced Layout is the token; second is the fund counter
        assertEq(vm.load(address(gf), expected), bytes32(uint256(uint160(address(usdc)))));
        newFund();
        assertEq(uint256(vm.load(address(gf), bytes32(uint256(expected) + 1))), 1);
    }
}
