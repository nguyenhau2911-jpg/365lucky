// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {DailySavings365} from "../DailySavings365.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

/// @dev Shared fixtures/helpers. Contains no test functions.
abstract contract DailySavings365TestBase is Test {
    DailySavings365 internal ds;
    MockERC20 internal usdc;

    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");

    uint256 internal constant RATE = 26000;
    uint256 internal constant START = 19675 days + 1 hours; // inside a UTC day
    uint256 internal constant FUNDS = 1_000_000e6;

    function setUp() public virtual {
        vm.warp(START);
        vm.roll(1000);
        usdc = new MockERC20();
        ds = new DailySavings365(address(usdc), RATE);
        _fund(alice);
        _fund(bob);
    }

    function _fund(address u) internal {
        usdc.mint(u, FUNDS);
        vm.prank(u);
        usdc.approve(address(ds), type(uint256).max);
    }

    // ---- secrets / commitments ----
    function secret(uint256 i) internal pure returns (bytes32) {
        return keccak256(abi.encode("secret", i));
    }

    function commit(address u, uint256 i) internal pure returns (bytes32) {
        return keccak256(abi.encode(secret(i), u));
    }

    // ---- actions ----
    function _start(address u) internal {
        vm.prank(u);
        ds.startPlan(commit(u, 0));
    }

    /// @dev Mine enough blocks so that (block.number - 1) is a valid anchor after the commit block.
    function _mine() internal {
        vm.roll(block.number + 2);
    }

    /// @dev Set a known non-zero hash for the anchor (block.number - 1) and return it.
    function _anchor(uint256 salt) internal returns (uint256 anchor) {
        anchor = block.number - 1;
        vm.setBlockhash(anchor, keccak256(abi.encode("bh", anchor, salt)));
    }

    /// @dev Lock the i-th draw (secret i, committing secret i+1) at anchor = block.number - 1.
    function _lock(address u, uint256 i) internal {
        uint256 anchor = _anchor(i);
        vm.prank(u);
        ds.lockNumber(secret(i), anchor, commit(u, i + 1));
    }

    function _mineLock(address u, uint256 i) internal {
        _mine();
        _lock(u, i);
    }

    function _pay(address u) internal {
        vm.prank(u);
        ds.deposit();
    }

    // ---- views ----
    function _plan(address u) internal view returns (DailySavings365.Plan memory p) {
        (, p) = ds.getPlan(u);
    }

    function _state(address u) internal view returns (DailySavings365.DrawState s) {
        (s,,) = ds.getDrawState(u);
    }

    function _req(uint256 n) internal pure returns (uint256) {
        return Math.ceilDiv(n * 1000 * 1e6, RATE);
    }
}
