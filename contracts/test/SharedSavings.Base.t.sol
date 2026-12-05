// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {SharedSavings} from "../SharedSavings.sol";
import {SharedSavingsProxy} from "../SharedSavingsProxy.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

abstract contract SharedSavingsBase is Test {
    SharedSavings internal impl;
    SharedSavings internal ss;
    MockERC20 internal usdc;

    address internal owner = makeAddr("owner");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");
    address internal dave = makeAddr("dave");
    address internal erin = makeAddr("erin");
    address internal frank = makeAddr("frank");
    address internal grace = makeAddr("grace");
    address internal stranger = makeAddr("stranger");
    address[] internal actors;

    SharedSavings.Kind internal constant WITHDRAW = SharedSavings.Kind.Withdraw;
    SharedSavings.Kind internal constant ADD = SharedSavings.Kind.AddMember;
    SharedSavings.Kind internal constant REMOVE = SharedSavings.Kind.RemoveMember;
    SharedSavings.Kind internal constant SETTHR = SharedSavings.Kind.SetThreshold;

    function setUp() public virtual {
        actors.push(alice);
        actors.push(bob);
        actors.push(carol);
        actors.push(dave);
        actors.push(erin);
        actors.push(frank);
        actors.push(grace);
        usdc = new MockERC20();
        impl = new SharedSavings();
        ss = _deployProxy(address(usdc));
    }

    function _deployProxy(address token) internal returns (SharedSavings) {
        SharedSavingsProxy p =
            new SharedSavingsProxy(address(impl), abi.encodeCall(SharedSavings.initialize, (token, owner)));
        return SharedSavings(address(p));
    }

    function _members(uint256 n) internal view returns (address[] memory m) {
        m = new address[](n);
        for (uint256 i; i < n; ++i) {
            m[i] = actors[i];
        }
    }

    /// @dev alice creates a vault of the first n actors (alice is always actors[0]).
    function _create(uint256 n, uint8 threshold) internal returns (uint256 id) {
        address[] memory m = _members(n);
        vm.prank(alice);
        id = ss.createVault("Trip", "Goal", 1_000e6, m, threshold);
    }

    function _fund(address who, uint256 amount) internal {
        usdc.mint(who, amount);
        vm.prank(who);
        usdc.approve(address(ss), type(uint256).max);
    }

    function _deposit(uint256 id, address who, uint256 amount) internal {
        _fund(who, amount);
        vm.prank(who);
        ss.deposit(id, amount);
    }

    function _propose(uint256 id, address who, SharedSavings.Kind kind, address target, uint128 amount)
        internal
        returns (uint256 pid)
    {
        vm.prank(who);
        pid = ss.propose(id, kind, target, amount, "why");
    }

    function _approve(uint256 id, uint256 pid, address who) internal {
        vm.prank(who);
        ss.approve(id, pid);
    }

    function _execute(uint256 id, uint256 pid, address who) internal {
        vm.prank(who);
        ss.execute(id, pid);
    }

    /// @dev propose by `actors[0]`, approve by actors[1..approvers-1], execute by actors[0].
    function _proposeApproveExecute(uint256 id, uint256 approvers, SharedSavings.Kind kind, address target, uint128 amt)
        internal
        returns (uint256 pid)
    {
        pid = _propose(id, actors[0], kind, target, amt);
        for (uint256 i = 1; i < approvers; ++i) {
            _approve(id, pid, actors[i]);
        }
        _execute(id, pid, actors[0]);
    }

    function _vaultBalance(uint256 id) internal view returns (uint128) {
        return ss.getVault(id).balance;
    }

    function _sumVaultBalances() internal view returns (uint256 sum) {
        uint256 n = ss.vaultCount();
        for (uint256 i = 1; i <= n; ++i) {
            sum += ss.getVault(i).balance;
        }
    }

    function _str(uint256 len) internal pure returns (string memory) {
        return string(new bytes(len)) /* NUL bytes: only length matters */;
    }

    function _longStr(uint256 len, bytes1 ch) internal pure returns (string memory) {
        bytes memory b = new bytes(len);
        for (uint256 i; i < len; ++i) {
            b[i] = ch;
        }
        return string(b);
    }
}
