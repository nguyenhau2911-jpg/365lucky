// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title FreeSavings
 * @notice Permissionless USDC savings with immediate withdrawals and a permanent activity history.
 * @dev Intended for Arc Testnet (5042002), using six-decimal USDC at
 * 0x3600000000000000000000000000000000000000 as the constructor argument.
 * Amounts are ERC-20 base units (1 USDC = 1e6). Native USDC gas is paid separately.
 * Assumes standard non-rebasing, non-fee-on-transfer USDC; no balance-delta accounting is used.
 * Notes are public onchain data readable by anyone. Never include secrets or sensitive information.
 * There is no owner, administrator, upgrade mechanism, fee, or withdrawal delay.
 */
contract FreeSavings is ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Maximum UTF-8 byte length of a note; empty notes are permitted.
    uint256 public constant MAX_NOTE_BYTES = 200;

    /// @notice Immutable ERC-20 used for all deposits and withdrawals.
    IERC20 public immutable usdc;

    /// @notice One historical activity, with amount in USDC base units and Unix timestamp in seconds.
    struct Entry {
        uint128 amount;
        uint64 timestamp;
        bool isWithdrawal;
        string note;
    }

    mapping(address => Entry[]) private _entries;

    /// @notice User's net deposited balance available for withdrawal, in USDC base units.
    mapping(address => uint256) public balanceOf;

    error ZeroAddress();
    error ZeroAmount();
    error AmountTooLarge();
    error NoteTooLong(uint256 len, uint256 max);
    error InsufficientBalance(uint256 balance, uint256 amount);

    /// @notice Emitted after a successful deposit; entryIndex is zero-based within the user's history.
    event Deposited(
        address indexed user,
        uint256 indexed entryIndex,
        uint256 amount,
        string note,
        uint64 timestamp
    );

    /// @notice Emitted after a successful withdrawal; entryIndex includes both deposits and withdrawals.
    event Withdrawn(
        address indexed user,
        uint256 indexed entryIndex,
        uint256 amount,
        string note,
        uint64 timestamp
    );

    /// @param usdc_ Standard six-decimal USDC ERC-20; must not be the zero address.
    constructor(address usdc_) {
        if (usdc_ == address(0)) revert ZeroAddress();
        usdc = IERC20(usdc_);
    }

    /// @notice Deposit USDC at any time after approving this contract to spend amount.
    /// @param amount Positive USDC base units, at most type(uint128).max per entry.
    /// @param note Public note of at most 200 bytes; do not include secrets.
    function deposit(uint256 amount, string calldata note) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        if (amount > type(uint128).max) revert AmountTooLarge();
        _validateNote(note);

        uint256 entryIndex = _entries[msg.sender].length;
        uint64 timestamp = uint64(block.timestamp);
        balanceOf[msg.sender] += amount;
        _entries[msg.sender].push(Entry({
            amount: uint128(amount),
            timestamp: timestamp,
            isWithdrawal: false,
            note: note
        }));

        usdc.safeTransferFrom(msg.sender, address(this), amount);
        emit Deposited(msg.sender, entryIndex, amount, note, timestamp);
    }

    /// @notice Withdraw your USDC immediately, without fees; prior history is retained.
    /// @dev Each withdrawal is limited to uint128 to preserve exact history amounts.
    /// Larger aggregate balances can be withdrawn through multiple calls without delay.
    /// @param amount Positive USDC base units, not exceeding your balance or type(uint128).max.
    /// @param note Public note of at most 200 bytes; do not include secrets.
    function withdraw(uint256 amount, string calldata note) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        uint256 balance = balanceOf[msg.sender];
        if (amount > balance) revert InsufficientBalance(balance, amount);
        if (amount > type(uint128).max) revert AmountTooLarge();
        _validateNote(note);

        uint256 entryIndex = _entries[msg.sender].length;
        uint64 timestamp = uint64(block.timestamp);
        balanceOf[msg.sender] = balance - amount;
        _entries[msg.sender].push(Entry({
            amount: uint128(amount),
            timestamp: timestamp,
            isWithdrawal: true,
            note: note
        }));

        usdc.safeTransfer(msg.sender, amount);
        emit Withdrawn(msg.sender, entryIndex, amount, note, timestamp);
    }

    /// @notice Return the number of retained deposits and withdrawals for any user.
    function entryCount(address user) external view returns (uint256) {
        return _entries[user].length;
    }

    /// @notice Read a chronological page of public history (index zero is oldest).
    /// @param user Account whose history to retrieve; anyone may read any account.
    /// @param offset Zero-based starting index; an out-of-range offset returns an empty array.
    /// @param limit Requested page length, capped at 100; zero returns an empty array.
    /// @return entries At most 100 entries, clamped to the remaining history.
    function getEntries(address user, uint256 offset, uint256 limit)
        external view returns (Entry[] memory entries)
    {
        uint256 count = _entries[user].length;
        if (offset >= count) return new Entry[](0);
        if (limit > 100) limit = 100;
        uint256 remaining = count - offset;
        if (limit > remaining) limit = remaining;

        entries = new Entry[](limit);
        for (uint256 i; i < limit; ++i) {
            entries[i] = _entries[user][offset + i];
        }
    }

    /// @dev Validate byte length rather than character count, including multi-byte UTF-8 notes.
    function _validateNote(string calldata note) private pure {
        uint256 len = bytes(note).length;
        if (len > MAX_NOTE_BYTES) revert NoteTooLong(len, MAX_NOTE_BYTES);
    }
}
