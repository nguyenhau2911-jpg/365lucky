// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title DailySavings365
 * @notice Permissionless personal savings plans using six-decimal USDC.
 * A drawn number is recorded on chain by lockNumber and MUST be paid with deposit()
 * before any further draw, including on later days. cancelPlan is blocked while
 * a number is owed: pay first, then cancel to recover deposits; funds are never lost.
 * @dev Intended for Arc Testnet (5042002), with USDC at
 * 0x3600000000000000000000000000000000000000 and a rate of 26000 VND/USDC.
 * Arc charges native USDC gas separately; this contract only transfers ERC-20 deposits.
 * Randomness uses a user secret committed one draw earlier (the first at plan start),
 * mixed with a block hash the CALLER chooses from the last 250 blocks, strictly
 * after the commitment block. This is NOT a VRF and is weaker than using a single
 * prescribed future block: a custom client can preview each of up to 250 recent
 * anchors off-chain and choose which anchor to lock. Consequently, the caller can
 * bias draws toward small numbers. Validators may also influence block hashes.
 * Arc has no VRF or randomness beacon. Only the caller's own plan is affected:
 * there is no shared pool and nothing is owed to anyone else.
 * lockNumber records an unpaid draw without moving USDC; deposit() pays that
 * recorded amount in a separate transaction with prior USDC allowance.
 * A successful nonfinal draw commits the secret for the next draw.
 * By default, a user can draw only once per UTC day. Each user can switch off
 * this limit for their own plan with setInstantDraws; the setting survives restarts.
 * Recommitting recovers a lost secret without consuming or resetting the daily limit,
 * but is blocked while a number is owed.
 * Cancelling and restarting creates a fresh plan, including a fresh daily limit;
 * this is not a Sybil-resistant game.
 * There is no 365-calendar-day deadline: completion requires 365 paid draws.
 * The immutable conversion rate is a configured quote, not a live FX oracle.
 * All amounts are USDC base units (1 USDC = 1e6); draw indices are zero-based.
 * Verify a draw using its event secret and stored blockHashUsed:
 * keccak256(abi.encode(secret, blockHashUsed, user, planId, uint256(drawIndex))).
 * Replay the lazy Fisher-Yates pool from 1..365 using seed % remaining to verify
 * each number. DrawCommitted events allow checking the secret commitment and,
 * together with transaction and chain history, the caller-selected anchor block.
 */
contract DailySavings365 is ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint16 public constant PLAN_LENGTH = 365;
    uint256 public constant VND_PER_NUMBER_UNIT = 1000;
    uint256 public constant USDC_SCALE = 1e6;
    uint256 public constant MAX_ANCHOR_AGE = 250;

    IERC20 public immutable usdc;
    uint256 public immutable vndPerUsdc;

    enum Status { None, Active, Completed, Withdrawn, Cancelled }
    enum DrawState {
        NoPlan,
        NeedsCommit,
        WaitingForBlock,
        ReadyToDraw,
        DepositDue,
        DoneToday,
        Completed
    }

    struct Plan {
        Status status;
        uint64 startedAt;
        uint256 vndPerUsdc;
        uint16 remaining;
        uint16 drawCount;
        uint16 paidCount;
        uint64 lastCommitDayPlusOne;
        uint256 totalDeposited;
        uint16 pendingNumber;
        uint256 pendingAmount;
        bytes32 commitment;
        uint256 commitBlock;
    }

    struct DrawRecord {
        uint16 number;
        uint64 day;
        uint64 revealedAt;
        uint256 amount;
        bool paid;
        uint64 paidAt;
        bytes32 seed;
        bytes32 blockHashUsed;
    }

    mapping(address => uint256) public currentPlanId;
    mapping(address => mapping(uint256 => Plan)) private _plans;
    mapping(address => mapping(uint256 => mapping(uint256 => uint16))) private _pool;
    mapping(address => mapping(uint256 => DrawRecord[])) private _draws;
    mapping(address => bool) public instantDraws;

    /// @notice The token address cannot be zero.
    error ZeroAddress();
    /// @notice The configured VND per USDC rate is outside [10000, 100000].
    /// @param rate The rejected rate.
    error InvalidRate(uint256 rate);
    /// @notice The plan status does not permit this operation.
    /// @param actual The current plan status.
    error InvalidStatus(Status actual);
    /// @notice An initial or recovery commitment cannot be zero.
    error ZeroCommitment();
    /// @notice The plan has no numbers left to draw.
    error NoNumbersRemaining();
    /// @notice Pay the recorded number before drawing, recommitting, or cancelling.
    error DepositPending();
    /// @notice No recorded number is awaiting payment.
    error NoDepositPending();
    /// @notice The plan already drew today and instant draws are disabled.
    /// @param nextDayStart The timestamp of the next UTC midnight.
    error AlreadyDrewToday(uint256 nextDayStart);
    /// @notice No secret commitment is stored for this plan.
    error NoCommitment();
    /// @notice The supplied secret does not match the stored commitment.
    error InvalidSecret();
    /// @notice The anchor must be strictly after the secret commitment block.
    error AnchorTooEarly();
    /// @notice The anchor is not a past block within the permitted age.
    /// @param maxAge The maximum permitted anchor age in blocks.
    error AnchorTooOld(uint256 maxAge);
    /// @notice The selected anchor block hash is unavailable.
    error BlockHashUnavailable();
    /// @notice The next commitment must be nonzero and different from the current one.
    error InvalidNextCommitment();
    /// @notice A deposit quote requires a number from 1 through 365.
    /// @param number The rejected number.
    error InvalidNumber(uint16 number);

    event PlanStarted(address indexed user, uint256 indexed planId, uint256 startedAt, uint256 vndPerUsdc);
    event DrawCommitted(
        address indexed user, uint256 indexed planId, bytes32 commitment, uint256 commitBlock, uint256 day
    );
    event DrawRevealed(
        address indexed user, uint256 indexed planId, uint256 indexed drawIndex,
        uint16 number, uint256 requiredAmount, bytes32 seed, bytes32 secret
    );
    event DepositMade(
        address indexed user, uint256 indexed planId, uint16 number, uint256 amount
    );
    event PlanCompleted(address indexed user, uint256 indexed planId, uint256 totalDeposited);
    event PlanWithdrawn(address indexed user, uint256 indexed planId, uint256 amount);
    event PlanCancelled(address indexed user, uint256 indexed planId, uint256 amount);
    event InstantDrawsSet(address indexed user, bool enabled);

    /// @param usdc_ Six-decimal, standard non-rebasing, non-fee-on-transfer USDC ERC-20.
    /// @param vndPerUsdc_ VND per whole USDC, within [10000, 100000].
    constructor(address usdc_, uint256 vndPerUsdc_) {
        if (usdc_ == address(0)) revert ZeroAddress();
        if (vndPerUsdc_ < 10000 || vndPerUsdc_ > 100000) revert InvalidRate(vndPerUsdc_);
        usdc = IERC20(usdc_);
        vndPerUsdc = vndPerUsdc_;
    }

    /// @notice Start a fresh plan; an existing completed plan must first be withdrawn.
    /// @param firstCommitment keccak256(abi.encode(firstSecret, msg.sender)).
    function startPlan(bytes32 firstCommitment) external nonReentrant {
        Status status = _plans[msg.sender][currentPlanId[msg.sender]].status;
        if (status == Status.Active || status == Status.Completed) revert InvalidStatus(status);
        if (firstCommitment == bytes32(0)) revert ZeroCommitment();
        uint256 id = ++currentPlanId[msg.sender];
        Plan storage plan = _plans[msg.sender][id];
        plan.status = Status.Active;
        plan.startedAt = uint64(block.timestamp);
        plan.vndPerUsdc = vndPerUsdc;
        plan.remaining = PLAN_LENGTH;
        plan.commitment = firstCommitment;
        plan.commitBlock = block.number;
        emit PlanStarted(msg.sender, id, block.timestamp, vndPerUsdc);
        emit DrawCommitted(msg.sender, id, firstCommitment, block.number, currentDay());
    }

    /// @notice Toggle only your own daily draw limit, with or without a plan.
    /// @dev Persists across plan restarts; each draw still requires an eligible anchor and payment.
    function setInstantDraws(bool enabled) external {
        instantDraws[msg.sender] = enabled;
        emit InstantDrawsSet(msg.sender, enabled);
    }

    /// @notice Record a number on chain; pay it with deposit() before any further draw.
    /// @dev No USDC moves. Uses the prescribed modulo mapping (negligible modulo bias,
    /// not exact rejection sampling). The caller-selected anchor permits additional
    /// selection bias, as described above.
    /// @param secret The secret matching the existing commitment.
    /// @param anchorBlock A past block after commitBlock, at most MAX_ANCHOR_AGE blocks old.
    /// @param nextCommitment Commitment to the next secret; ignored on the final draw.
    function lockNumber(bytes32 secret, uint256 anchorBlock, bytes32 nextCommitment)
        external nonReentrant
    {
        uint256 id = currentPlanId[msg.sender];
        Plan storage plan = _plans[msg.sender][id];
        _requireActive(plan);
        if (plan.pendingNumber != 0) revert DepositPending();
        if (plan.commitment == bytes32(0)) revert NoCommitment();
        uint256 day = currentDay();
        if (!instantDraws[msg.sender] && day + 1 <= plan.lastCommitDayPlusOne) {
            revert AlreadyDrewToday((day + 1) * 1 days);
        }
        uint256 drawIndex = plan.drawCount;
        DrawRecord memory draw = _recordDraw(plan, id, day, secret, anchorBlock);
        _advanceCommitment(plan, id, nextCommitment, day);
        emit DrawRevealed(msg.sender, id, drawIndex, draw.number, draw.amount, draw.seed, secret);
    }

    /// @notice Pay the last locked number, even on a later day, using approved USDC.
    /// @dev Effects precede the token transfer; a failed transfer reverts all payment effects.
    function deposit() external nonReentrant {
        uint256 id = currentPlanId[msg.sender];
        Plan storage plan = _plans[msg.sender][id];
        _requireActive(plan);
        if (plan.pendingNumber == 0) revert NoDepositPending();
        uint16 number = plan.pendingNumber;
        uint256 amount = plan.pendingAmount;
        DrawRecord storage draw = _draws[msg.sender][id][plan.drawCount - 1];
        draw.paid = true;
        draw.paidAt = uint64(block.timestamp);
        plan.paidCount++;
        plan.totalDeposited += amount;
        delete plan.pendingNumber;
        delete plan.pendingAmount;
        if (plan.remaining == 0 && plan.paidCount == PLAN_LENGTH) {
            plan.status = Status.Completed;
            delete plan.commitment;
            delete plan.commitBlock;
            emit PlanCompleted(msg.sender, id, plan.totalDeposited);
        }
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        emit DepositMade(msg.sender, id, number, amount);
    }

    function _validateReveal(Plan storage plan, uint256 id, bytes32 secret, uint256 anchorBlock)
        private view returns (bytes32 anchorHash, bytes32 seed)
    {
        if (keccak256(abi.encode(secret, msg.sender)) != plan.commitment) revert InvalidSecret();
        if (anchorBlock <= plan.commitBlock) revert AnchorTooEarly();
        if (anchorBlock >= block.number || block.number - anchorBlock > MAX_ANCHOR_AGE) {
            revert AnchorTooOld(MAX_ANCHOR_AGE);
        }
        anchorHash = blockhash(anchorBlock);
        if (anchorHash == bytes32(0)) revert BlockHashUnavailable();
        uint256 drawIndex = plan.drawCount;
        seed = keccak256(abi.encode(secret, anchorHash, msg.sender, id, drawIndex));
    }

    function _recordDraw(Plan storage plan, uint256 id, uint256 day, bytes32 secret, uint256 anchorBlock)
        private returns (DrawRecord memory draw)
    {
        (draw.blockHashUsed, draw.seed) = _validateReveal(plan, id, secret, anchorBlock);
        draw.number = _takeNumber(msg.sender, id, plan, draw.seed);
        draw.amount = _requiredDeposit(draw.number, plan.vndPerUsdc);
        draw.day = uint64(day);
        draw.revealedAt = uint64(block.timestamp);
        draw.paid = false;
        draw.paidAt = 0;
        _draws[msg.sender][id].push(draw);
        plan.drawCount++;
        plan.pendingNumber = draw.number;
        plan.pendingAmount = draw.amount;
        plan.lastCommitDayPlusOne = uint64(day + 1);
    }

    function _advanceCommitment(Plan storage plan, uint256 id, bytes32 nextCommitment, uint256 day) private {
        if (plan.remaining == 0) {
            delete plan.commitment;
            delete plan.commitBlock;
        } else {
            if (nextCommitment == bytes32(0) || nextCommitment == plan.commitment) {
                revert InvalidNextCommitment();
            }
            plan.commitment = nextCommitment;
            plan.commitBlock = block.number;
            emit DrawCommitted(msg.sender, id, nextCommitment, block.number, day);
        }
    }

    /// @notice Replace a lost or missing secret commitment without changing the day rule or pool.
    /// @dev Any recorded number must be paid first.
    /// @param newCommitment keccak256(abi.encode(newSecret, msg.sender)); must be nonzero.
    function recommit(bytes32 newCommitment) external {
        uint256 id = currentPlanId[msg.sender];
        Plan storage plan = _plans[msg.sender][id];
        _requireActive(plan);
        if (plan.pendingNumber != 0) revert DepositPending();
        if (plan.remaining == 0) revert NoNumbersRemaining();
        if (newCommitment == bytes32(0)) revert ZeroCommitment();
        plan.commitment = newCommitment;
        plan.commitBlock = block.number;
        emit DrawCommitted(msg.sender, id, newCommitment, block.number, currentDay());
    }

    /// @notice Return all deposits after completion. totalDeposited remains a historical total.
    function withdraw() external nonReentrant {
        uint256 id = currentPlanId[msg.sender];
        Plan storage plan = _plans[msg.sender][id];
        if (plan.status != Status.Completed) revert InvalidStatus(plan.status);
        uint256 amount = plan.totalDeposited;
        plan.status = Status.Withdrawn;
        usdc.safeTransfer(msg.sender, amount);
        emit PlanWithdrawn(msg.sender, id, amount);
    }

    /// @notice Cancel while active with no number owed and return all deposits without penalty.
    /// @dev Pay any pending number first. Paid history is retained, but no open commitment remains actionable.
    function cancelPlan() external nonReentrant {
        uint256 id = currentPlanId[msg.sender];
        Plan storage plan = _plans[msg.sender][id];
        _requireActive(plan);
        if (plan.pendingNumber != 0) revert DepositPending();
        uint256 amount = plan.totalDeposited;
        plan.status = Status.Cancelled;
        delete plan.pendingNumber;
        delete plan.pendingAmount;
        delete plan.commitment;
        delete plan.commitBlock;
        if (amount != 0) usdc.safeTransfer(msg.sender, amount);
        emit PlanCancelled(msg.sender, id, amount);
    }

    function getPlan(address user) external view returns (uint256 planId, Plan memory plan) {
        planId = currentPlanId[user];
        plan = _plans[user][planId];
    }

    /// @notice Retrieve retained historical plan data; a nonexistent id has Status.None.
    function getPlanById(address user, uint256 planId) external view returns (Plan memory) {
        return _plans[user][planId];
    }

    function getDraws(address user) external view returns (DrawRecord[] memory) {
        return _draws[user][currentPlanId[user]];
    }

    function getDrawsByPlan(address user, uint256 planId) external view returns (DrawRecord[] memory) {
        return _draws[user][planId];
    }

    /// @notice Remaining numbers in virtual-pool order, not sorted; at most 365 entries.
    function getRemainingNumbers(address user) external view returns (uint16[] memory numbers) {
        uint256 id = currentPlanId[user];
        uint256 remaining = _plans[user][id].remaining;
        numbers = new uint16[](remaining);
        for (uint256 i; i < remaining; ++i) numbers[i] = _poolValue(user, id, i);
    }

    /// @notice UTC day index since Unix epoch.
    function currentDay() public view returns (uint256) {
        return block.timestamp / 1 days;
    }

    function requiredDeposit(uint16 number) external view returns (uint256) {
        if (number == 0 || number > PLAN_LENGTH) revert InvalidNumber(number);
        return _requiredDeposit(number, vndPerUsdc);
    }

    /// @notice Aggregate VND target converted once, rounded up to a USDC base unit.
    /// @dev Actual deposits sum 365 individually rounded amounts and can be up to 364 base units higher.
    function totalPlanTargetUsdc() external view returns (uint256) {
        uint256 numerator = 66795 * VND_PER_NUMBER_UNIT * USDC_SCALE;
        return (numerator + vndPerUsdc - 1) / vndPerUsdc;
    }

    /// @notice UI state, current open commit block (zero if none), and next UTC midnight.
    /// @dev NoPlan also represents Withdrawn/Cancelled; inspect getPlan for terminal status.
    /// DepositDue takes precedence over commitment readiness and the daily limit.
    /// WaitingForBlock takes precedence over DoneToday. Instant draws skip the daily limit,
    /// but still require a mined anchor strictly after the commitment block.
    function getDrawState(address user) external view returns (
        DrawState state, uint256 commitBlock, uint256 nextDayStart
    ) {
        Plan storage plan = _plans[user][currentPlanId[user]];
        commitBlock = plan.commitBlock;
        nextDayStart = (currentDay() + 1) * 1 days;
        if (plan.status == Status.Completed) return (DrawState.Completed, commitBlock, nextDayStart);
        if (plan.status != Status.Active) return (DrawState.NoPlan, commitBlock, nextDayStart);
        if (plan.pendingNumber != 0) return (DrawState.DepositDue, commitBlock, nextDayStart);
        if (plan.commitment == bytes32(0)) return (DrawState.NeedsCommit, commitBlock, nextDayStart);
        if (block.number <= commitBlock + 1) return (DrawState.WaitingForBlock, commitBlock, nextDayStart);
        if (!instantDraws[user] && currentDay() + 1 <= plan.lastCommitDayPlusOne) {
            return (DrawState.DoneToday, commitBlock, nextDayStart);
        }
        return (DrawState.ReadyToDraw, commitBlock, nextDayStart);
    }

    function _requireActive(Plan storage plan) private view {
        if (plan.status != Status.Active) revert InvalidStatus(plan.status);
    }

    function _requiredDeposit(uint16 number, uint256 rate) private pure returns (uint256) {
        uint256 numerator = uint256(number) * VND_PER_NUMBER_UNIT * USDC_SCALE;
        return (numerator + rate - 1) / rate;
    }

    function _poolValue(address user, uint256 id, uint256 index) private view returns (uint16) {
        uint16 stored = _pool[user][id][index];
        return stored == 0 ? uint16(index + 1) : stored;
    }

    /// @dev Constant-time lazy Fisher-Yates removal; no initialization or mutation loops.
    function _takeNumber(address user, uint256 id, Plan storage plan, bytes32 seed)
        private returns (uint16 number)
    {
        uint256 remaining = plan.remaining;
        uint256 index = uint256(seed) % remaining;
        number = _poolValue(user, id, index);
        uint256 last = remaining - 1;
        if (index != last) _pool[user][id][index] = _poolValue(user, id, last);
        delete _pool[user][id][last];
        plan.remaining = uint16(last);
    }
}
