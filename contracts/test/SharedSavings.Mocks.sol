// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SharedSavings} from "../SharedSavings.sol";

interface ITokenHook {
    function onTokenHook(address from, address to, uint256 value) external;
}

/// @dev 6-decimal token that calls onTokenHook on any contract party (ERC-777 style) after each move.
contract ReentrantToken is ERC20 {
    bool public hooksOn;
    bool private inHook;

    constructor() ERC20("Hook USDC", "hUSDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function setHooks(bool on) external {
        hooksOn = on;
    }

    function _update(address from, address to, uint256 value) internal override {
        super._update(from, to, value);
        if (!hooksOn || inHook) return;
        inHook = true;
        if (from.code.length > 0) {
            from.call(abi.encodeCall(ITokenHook.onTokenHook, (from, to, value)));
        }
        if (to.code.length > 0) {
            to.call(abi.encodeCall(ITokenHook.onTokenHook, (from, to, value)));
        }
        inHook = false;
    }
}

/// @dev Burns feeBps of every transfer/transferFrom, so the receiver gets less than `value`.
contract FeeOnTransferToken is ERC20 {
    uint256 public immutable feeBps;

    constructor(uint256 feeBps_) ERC20("Fee USDC", "fUSDC") {
        feeBps = feeBps_;
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from == address(0) || to == address(0) || feeBps == 0) {
            super._update(from, to, value);
            return;
        }
        uint256 fee = (value * feeBps) / 10_000;
        super._update(from, to, value - fee);
        if (fee > 0) super._update(from, address(0), fee);
    }
}

/// @dev A vault member contract that tries to re-enter SharedSavings from the token hook.
contract ReentrantMember is ITokenHook {
    SharedSavings public immutable ss;
    IERC20 public immutable token;

    uint8 public hookMode; // 0 = execute, 1 = deposit, 2 = approve
    uint256 public hookVault;
    uint256 public hookProposal;
    bool public armed;
    bool public attempted;
    bool public reentrySucceeded;
    bytes public reentryRevert;

    constructor(SharedSavings ss_, IERC20 token_) {
        ss = ss_;
        token = token_;
    }

    function arm(uint8 mode, uint256 vaultId, uint256 proposalId) external {
        hookMode = mode;
        hookVault = vaultId;
        hookProposal = proposalId;
        armed = true;
        attempted = false;
    }

    function onTokenHook(address, address, uint256) external override {
        if (msg.sender != address(token) || !armed || attempted) return;
        attempted = true;
        bytes memory data;
        if (hookMode == 0) data = abi.encodeCall(SharedSavings.execute, (hookVault, hookProposal));
        else if (hookMode == 1) data = abi.encodeCall(SharedSavings.deposit, (hookVault, 1));
        else data = abi.encodeCall(SharedSavings.approve, (hookVault, hookProposal));
        (bool ok, bytes memory ret) = address(ss).call(data);
        reentrySucceeded = ok;
        reentryRevert = ret;
    }

    function reentryRevertSelector() external view returns (bytes4 sel) {
        bytes memory r = reentryRevert;
        if (r.length >= 4) {
            assembly {
                sel := mload(add(r, 32))
            }
        }
    }

    function depositToVault(uint256 vaultId, uint256 amount) external {
        token.approve(address(ss), amount);
        ss.deposit(vaultId, amount);
    }

    function proposeWithdraw(uint256 vaultId, address to, uint128 amount) external returns (uint256) {
        return ss.propose(vaultId, SharedSavings.Kind.Withdraw, to, amount, "reenter");
    }

    function approveProposal(uint256 vaultId, uint256 proposalId) external {
        ss.approve(vaultId, proposalId);
    }

    function executeProposal(uint256 vaultId, uint256 proposalId) external {
        ss.execute(vaultId, proposalId);
    }
}

/// @dev Upgrade target: appends a new state variable in its OWN EIP-7201 namespace (V1's Layout is private).
contract SharedSavingsV2 is SharedSavings {
    /// @custom:storage-location erc7201:lucky365.storage.SharedSavingsV2
    struct V2Layout {
        uint256 newValue;
        address newAddr;
    }

    bytes32 public constant V2_LOCATION =
        keccak256(abi.encode(uint256(keccak256("lucky365.storage.SharedSavingsV2")) - 1)) & ~bytes32(uint256(0xff));

    function initializeV2(uint256 value) external reinitializer(2) {
        _v2().newValue = value;
    }

    function setNewValue(uint256 value) external {
        _v2().newValue = value;
    }

    function newValue() external view returns (uint256) {
        return _v2().newValue;
    }

    function version() external pure returns (uint256) {
        return 2;
    }

    function _v2() private pure returns (V2Layout storage s) {
        bytes32 slot = V2_LOCATION;
        assembly {
            s.slot := slot
        }
    }
}
