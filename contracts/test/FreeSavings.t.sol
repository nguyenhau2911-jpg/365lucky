// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {FreeSavings} from "../FreeSavings.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

contract FreeSavingsTest is Test {
    FreeSavings internal fs;
    MockERC20 internal usdc;

    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    uint256 internal constant FUNDS = 1_000_000e6;

    function setUp() public {
        vm.warp(1_700_000_000);
        usdc = new MockERC20();
        fs = new FreeSavings(address(usdc));
        _fund(alice);
        _fund(bob);
    }

    function _fund(address u) internal {
        usdc.mint(u, FUNDS);
        vm.prank(u);
        usdc.approve(address(fs), type(uint256).max);
    }

    function _dep(address u, uint256 amt, string memory note) internal {
        vm.prank(u);
        fs.deposit(amt, note);
    }

    function _wd(address u, uint256 amt, string memory note) internal {
        vm.prank(u);
        fs.withdraw(amt, note);
    }

    function _bytes(uint256 n) internal pure returns (string memory) {
        return string(new bytes(n)); // n NUL bytes; valid for byte-length checks
    }

    // ---------------------------------------------------------------- constructor
    function test_Constructor() public {
        assertEq(address(fs.usdc()), address(usdc));
        assertEq(fs.MAX_NOTE_BYTES(), 200);
        vm.expectRevert(FreeSavings.ZeroAddress.selector);
        new FreeSavings(address(0));
    }

    // ---------------------------------------------------------------- deposit
    function test_Deposit_UpdatesBalancesAndHistory() public {
        _dep(alice, 100e6, "first");
        assertEq(fs.balanceOf(alice), 100e6);
        assertEq(usdc.balanceOf(address(fs)), 100e6);
        assertEq(usdc.balanceOf(alice), FUNDS - 100e6);
        assertEq(fs.entryCount(alice), 1);
        FreeSavings.Entry[] memory e = fs.getEntries(alice, 0, 10);
        assertEq(e.length, 1);
        assertEq(e[0].amount, 100e6);
        assertEq(e[0].timestamp, 1_700_000_000);
        assertFalse(e[0].isWithdrawal);
        assertEq(e[0].note, "first");
    }

    function test_Deposit_EmitsEvent() public {
        vm.expectEmit(true, true, false, true, address(fs));
        emit FreeSavings.Deposited(alice, 0, 5e6, "hello", uint64(block.timestamp));
        _dep(alice, 5e6, "hello");
        vm.expectEmit(true, true, false, true, address(fs));
        emit FreeSavings.Deposited(alice, 1, 7e6, "", uint64(block.timestamp));
        _dep(alice, 7e6, "");
    }

    function test_Deposit_AccumulatesAndIsPerUser() public {
        _dep(alice, 10e6, "a");
        _dep(alice, 5e6, "b");
        _dep(bob, 1e6, "c");
        assertEq(fs.balanceOf(alice), 15e6);
        assertEq(fs.balanceOf(bob), 1e6);
        assertEq(usdc.balanceOf(address(fs)), 16e6);
        assertEq(fs.entryCount(alice), 2);
        assertEq(fs.entryCount(bob), 1);
    }

    function test_Deposit_ZeroAmount() public {
        vm.prank(alice);
        vm.expectRevert(FreeSavings.ZeroAmount.selector);
        fs.deposit(0, "x");
    }

    function test_Deposit_AmountTooLarge() public {
        uint256 big = uint256(type(uint128).max) + 1;
        usdc.mint(alice, big);
        vm.prank(alice);
        vm.expectRevert(FreeSavings.AmountTooLarge.selector);
        fs.deposit(big, "x");
    }

    function test_Deposit_MaxUint128Accepted() public {
        uint256 max = type(uint128).max;
        usdc.mint(alice, max);
        _dep(alice, max, "max");
        assertEq(fs.balanceOf(alice), max);
        assertEq(fs.getEntries(alice, 0, 1)[0].amount, uint128(max));
    }

    function test_Deposit_NoteBoundary() public {
        _dep(alice, 1, _bytes(200)); // ok
        assertEq(fs.entryCount(alice), 1);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(FreeSavings.NoteTooLong.selector, 201, 200));
        fs.deposit(1, _bytes(201));
        assertEq(fs.entryCount(alice), 1);
        assertEq(fs.balanceOf(alice), 1);
    }

    function test_Note_LengthIsBytesNotCharacters() public {
        // "é" is 2 bytes in UTF-8: 100 chars = 200 bytes OK, 101 chars = 202 bytes too long
        bytes memory ok = new bytes(200);
        for (uint256 i; i < 100; ++i) {
            ok[2 * i] = 0xC3;
            ok[2 * i + 1] = 0xA9;
        }
        _dep(alice, 1, string(ok));
        bytes memory bad = new bytes(202);
        for (uint256 i; i < 101; ++i) {
            bad[2 * i] = 0xC3;
            bad[2 * i + 1] = 0xA9;
        }
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(FreeSavings.NoteTooLong.selector, 202, 200));
        fs.deposit(1, string(bad));
    }

    function test_Deposit_WithoutAllowanceRevertsAtomically() public {
        vm.prank(alice);
        usdc.approve(address(fs), 0);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, address(fs), 0, 1e6));
        fs.deposit(1e6, "x");
        assertEq(fs.balanceOf(alice), 0);
        assertEq(fs.entryCount(alice), 0);
    }

    // ---------------------------------------------------------------- withdraw
    function test_Withdraw_Partial() public {
        _dep(alice, 100e6, "in");
        vm.warp(block.timestamp + 10);
        _wd(alice, 30e6, "out");
        assertEq(fs.balanceOf(alice), 70e6);
        assertEq(usdc.balanceOf(alice), FUNDS - 70e6);
        assertEq(usdc.balanceOf(address(fs)), 70e6);
        FreeSavings.Entry[] memory e = fs.getEntries(alice, 0, 10);
        assertEq(e.length, 2);
        assertTrue(e[1].isWithdrawal);
        assertEq(e[1].amount, 30e6);
        assertEq(e[1].timestamp, 1_700_000_010);
        assertEq(e[1].note, "out");
    }

    function test_Withdraw_FullBalance() public {
        _dep(alice, 100e6, "in");
        _wd(alice, 100e6, "all");
        assertEq(fs.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(alice), FUNDS);
        assertEq(usdc.balanceOf(address(fs)), 0);
        // nothing left
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(FreeSavings.InsufficientBalance.selector, 0, 1));
        fs.withdraw(1, "");
    }

    function test_Withdraw_EmitsEvent() public {
        _dep(alice, 10e6, "");
        vm.expectEmit(true, true, false, true, address(fs));
        emit FreeSavings.Withdrawn(alice, 1, 4e6, "bye", uint64(block.timestamp));
        _wd(alice, 4e6, "bye");
    }

    function test_Withdraw_ZeroAmount() public {
        _dep(alice, 10e6, "");
        vm.prank(alice);
        vm.expectRevert(FreeSavings.ZeroAmount.selector);
        fs.withdraw(0, "");
    }

    function test_Withdraw_InsufficientBalance() public {
        _dep(alice, 10e6, "");
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(FreeSavings.InsufficientBalance.selector, 10e6, 10e6 + 1));
        fs.withdraw(10e6 + 1, "");
        assertEq(fs.balanceOf(alice), 10e6);
    }

    function test_Withdraw_NoteTooLong() public {
        _dep(alice, 10e6, "");
        _wd(alice, 1e6, _bytes(200)); // ok
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(FreeSavings.NoteTooLong.selector, 201, 200));
        fs.withdraw(1e6, _bytes(201));
        assertEq(fs.balanceOf(alice), 9e6);
    }

    function test_Withdraw_AmountTooLarge() public {
        uint256 big = uint256(type(uint128).max) + 1;
        usdc.mint(alice, big);
        _dep(alice, type(uint128).max, "a");
        _dep(alice, 2, "b"); // aggregate balance exceeds uint128
        assertGt(fs.balanceOf(alice), type(uint128).max);
        vm.prank(alice);
        vm.expectRevert(FreeSavings.AmountTooLarge.selector);
        fs.withdraw(big, "");
        // can still withdraw in chunks
        _wd(alice, type(uint128).max, "");
        assertEq(fs.balanceOf(alice), 2);
    }

    function test_Withdraw_CannotTakeAnotherUsersBalance() public {
        _dep(alice, 100e6, "alice");
        // bob has nothing: cannot withdraw alice's funds
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(FreeSavings.InsufficientBalance.selector, 0, 1));
        fs.withdraw(1, "");
        // bob with some of his own cannot exceed his own balance
        _dep(bob, 10e6, "bob");
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(FreeSavings.InsufficientBalance.selector, 10e6, 11e6));
        fs.withdraw(11e6, "");
        assertEq(fs.balanceOf(alice), 100e6);
        assertEq(usdc.balanceOf(address(fs)), 110e6);
    }

    // ---------------------------------------------------------------- history paging
    function _seed(address u, uint256 n) internal {
        for (uint256 i; i < n; ++i) {
            vm.warp(1_700_000_000 + i);
            _dep(u, i + 1, "n");
        }
    }

    function test_Entries_ChronologicalOrder() public {
        _dep(alice, 10, "d1");
        vm.warp(block.timestamp + 1);
        _wd(alice, 3, "w1");
        vm.warp(block.timestamp + 1);
        _dep(alice, 5, "d2");
        FreeSavings.Entry[] memory e = fs.getEntries(alice, 0, 100);
        assertEq(e.length, 3);
        assertEq(e[0].note, "d1");
        assertEq(e[1].note, "w1");
        assertEq(e[2].note, "d2");
        assertLt(e[0].timestamp, e[1].timestamp);
        assertLt(e[1].timestamp, e[2].timestamp);
        assertEq(fs.balanceOf(alice), 12);
    }

    function test_Entries_OffsetAndLimit() public {
        _seed(alice, 10);
        FreeSavings.Entry[] memory e = fs.getEntries(alice, 3, 4);
        assertEq(e.length, 4);
        for (uint256 i; i < 4; ++i) assertEq(e[i].amount, 3 + i + 1);
    }

    function test_Entries_LimitClampedToRemaining() public {
        _seed(alice, 10);
        FreeSavings.Entry[] memory e = fs.getEntries(alice, 7, 50);
        assertEq(e.length, 3);
        assertEq(e[2].amount, 10);
    }

    function test_Entries_LimitClampedTo100() public {
        _seed(alice, 130);
        assertEq(fs.getEntries(alice, 0, 1000).length, 100);
        assertEq(fs.getEntries(alice, 0, 100).length, 100);
        assertEq(fs.getEntries(alice, 0, type(uint256).max).length, 100);
        FreeSavings.Entry[] memory e = fs.getEntries(alice, 100, 1000);
        assertEq(e.length, 30);
        assertEq(e[0].amount, 101);
    }

    function test_Entries_EmptyPastEndOrZeroLimitOrNoHistory() public {
        _seed(alice, 5);
        assertEq(fs.getEntries(alice, 5, 10).length, 0); // offset == count
        assertEq(fs.getEntries(alice, 999, 10).length, 0);
        assertEq(fs.getEntries(alice, type(uint256).max, 10).length, 0);
        assertEq(fs.getEntries(alice, 0, 0).length, 0);
        assertEq(fs.getEntries(bob, 0, 10).length, 0);
        assertEq(fs.entryCount(bob), 0);
    }

    // ---------------------------------------------------------------- fuzz
    function testFuzz_DepositThenPartialWithdraw(uint128 dep, uint128 wd) public {
        dep = uint128(bound(dep, 1, FUNDS));
        wd = uint128(bound(wd, 1, dep));
        _dep(alice, dep, "d");
        _wd(alice, wd, "w");
        assertEq(fs.balanceOf(alice), uint256(dep) - wd);
        assertEq(usdc.balanceOf(address(fs)), uint256(dep) - wd);
        assertEq(usdc.balanceOf(alice), FUNDS - dep + wd);
        assertEq(fs.entryCount(alice), 2);
    }

    function testFuzz_WithdrawMoreThanBalanceReverts(uint128 dep, uint128 extra) public {
        dep = uint128(bound(dep, 1, FUNDS));
        extra = uint128(bound(extra, 1, FUNDS));
        _dep(alice, dep, "");
        uint256 amt = uint256(dep) + extra;
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(FreeSavings.InsufficientBalance.selector, uint256(dep), amt));
        fs.withdraw(amt, "");
    }

    function testFuzz_NoteLength(uint16 len) public {
        len = uint16(bound(len, 0, 400));
        vm.prank(alice);
        if (len > 200) vm.expectRevert(abi.encodeWithSelector(FreeSavings.NoteTooLong.selector, uint256(len), 200));
        fs.deposit(1, _bytes(len));
        assertEq(fs.entryCount(alice), len > 200 ? 0 : 1);
    }

    function testFuzz_PagingMatchesHistory(uint8 count, uint8 offset, uint8 limit) public {
        count = uint8(bound(count, 0, 40));
        _seed(alice, count);
        FreeSavings.Entry[] memory e = fs.getEntries(alice, offset, limit);
        uint256 expected = offset >= count ? 0 : (count - offset < limit ? count - offset : limit);
        assertEq(e.length, expected);
        for (uint256 i; i < e.length; ++i) assertEq(e[i].amount, uint256(offset) + i + 1);
    }
}
