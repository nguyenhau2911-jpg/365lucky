// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {Vm} from "forge-std/Vm.sol";
import {GroupFund} from "../GroupFund.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

/// @dev Drives random sequences against the proxy. Every call is pranked as one of the actors and wrapped in
///      try/catch, so rejected actions are simply skipped. No test functions: only a shared handler.
///      Every fund starts with 3 members who are handler actors, so cases, fines, spins and spends are reachable.
contract GroupFundHandler is Test {
    uint256 internal constant U = 1e6;
    bytes internal constant CODE = "open-sesame";

    GroupFund public gf;
    MockERC20 public usdc;
    address[] public actors;
    address public sink = address(0x51AC);

    uint256 public ghostPoolIn; // every USDC unit ever moved into a pool (fines + debt repayments)
    mapping(address => uint256) public ghostSpentTo; // executed spends paid to an actor
    mapping(address => uint256) public initialBal;

    // reachability ghosts
    uint256 public fundsCreated;
    uint256 public casesReported;
    uint256 public casesConfirmed;
    uint256 public spinsFinalized;
    uint256 public finesApplied; // FineApplied with a non-zero amount (paid + debt)
    uint256 public spendsExecuted;

    constructor(GroupFund g, MockERC20 t, address[] memory a) {
        gf = g;
        usdc = t;
        actors = a;
        for (uint256 i; i < a.length; ++i) initialBal[a[i]] = t.balanceOf(a[i]);
    }

    modifier rec() {
        vm.recordLogs();
        _;
        Vm.Log[] memory logs = vm.getRecordedLogs();
        for (uint256 i; i < logs.length; ++i) {
            if (logs[i].emitter != address(gf)) continue;
            bytes32 t0 = logs[i].topics[0];
            if (t0 == GroupFund.FineApplied.selector) {
                (uint128 paid, uint128 debt) = abi.decode(logs[i].data, (uint128, uint128));
                ghostPoolIn += paid;
                if (paid + debt > 0) ++finesApplied;
            } else if (t0 == GroupFund.DebtRepaid.selector) {
                (uint128 paid,) = abi.decode(logs[i].data, (uint128, uint128));
                ghostPoolIn += paid;
            } else if (t0 == GroupFund.CaseReported.selector) {
                ++casesReported;
            } else if (t0 == GroupFund.CaseConfirmed.selector) {
                ++casesConfirmed;
            } else if (t0 == GroupFund.SpinFinalized.selector) {
                ++spinsFinalized;
            } else if (t0 == GroupFund.SpendExecuted.selector) {
                ++spendsExecuted;
            }
        }
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }

    // ------------------------------------------------------------------ helpers
    function _actor(uint256 s) internal view returns (address) {
        return actors[s % actors.length];
    }

    function _fund(uint256 s) internal view returns (uint256) {
        uint256 n = gf.fundCount();
        return n == 0 ? 0 : 1 + s % n;
    }

    /// @dev A CURRENT member of the fund (falls back to an actor when the fund is empty).
    function _member(uint256 id, uint256 s) internal view returns (address) {
        address[] memory ms = gf.getFund(id).members;
        return ms.length == 0 ? _actor(s) : ms[s % ms.length];
    }

    /// @dev A current member that is not `not_` (falls back to a plain member when none other exists).
    function _memberExcept(uint256 id, uint256 s, address not_) internal view returns (address) {
        address[] memory ms = gf.getFund(id).members;
        if (ms.length == 0) return _actor(s);
        uint256 i = s % ms.length;
        return ms[i] == not_ ? ms[(i + 1) % ms.length] : ms[i];
    }

    /// @dev Newest-first scan (<= 12 cases) for a case in `status`; 0 when none.
    function _pickCase(uint256 id, uint256 s, GroupFund.CaseStatus status) internal view returns (uint256) {
        uint256 n = gf.getFund(id).caseCount;
        if (n == 0) return 0;
        uint256 start = s % (n < 3 ? n : 3);
        for (uint256 k = start; k < n && k < start + 12; ++k) {
            if (gf.getCase(id, n - k).status == status) return n - k;
        }
        return 0;
    }

    /// @dev Newest-first scan (<= 12 spends) for a pending spend; 0 when none.
    function _pickSpend(uint256 id, uint256 s) internal view returns (uint256) {
        uint256 n = gf.getFund(id).spendCount;
        if (n == 0) return 0;
        uint256 start = s % (n < 3 ? n : 3);
        for (uint256 k = start; k < n && k < start + 12; ++k) {
            if (gf.getSpend(id, n - k).status == GroupFund.SpendStatus.Pending) return n - k;
        }
        return 0;
    }

    // ------------------------------------------------------------------ fund lifecycle
    /// @dev Creates a fund as an actor, then seeds two more handler actors so it starts with 3 members.
    function createFund(uint256 s, uint256 a, uint256 b, uint256 c) external rec {
        if (gf.fundCount() >= 3) return;
        GroupFund.CreateParams memory p;
        p.name = "F";
        p.goalName = "G";
        p.goalAmount = uint128(1000 * U);
        p.maxMembers = uint8(bound(a, 3, 10));
        p.allowWaive = b % 2 == 0;
        p.minDeposit = uint128(bound(b / 2, 0, 10 * U));
        p.fineCap = c % 8 == 0 ? 0 : uint128(bound(c >> 3, 1 * U, 100 * U));
        p.inviteHash = keccak256(CODE);
        GroupFund.RuleInput[] memory r = new GroupFund.RuleInput[](1 + c % 3);
        for (uint256 i; i < r.length; ++i) {
            uint256 lo = bound(uint256(keccak256(abi.encode(c, i))), 0, p.fineCap);
            uint256 hi = bound(uint256(keccak256(abi.encode(c, i, 1))), lo, p.fineCap);
            r[i] = GroupFund.RuleInput("Rule", "d", uint128(lo), uint128(hi));
        }
        uint256 amount = bound(a >> 8, p.minDeposit == 0 ? 1 : p.minDeposit, 60 * U);
        vm.prank(_actor(s));
        try gf.createFund(p, r, new address[](0), amount) returns (uint256 id) {
            ++fundsCreated;
            bytes32 h = gf.getFund(id).rulesHash;
            for (uint256 k = 1; k <= 2; ++k) {
                vm.prank(_actor(s % 10 + k));
                try gf.joinWithCode(id, CODE, h, amount) {} catch {}
            }
        } catch {}
    }

    function join(uint256 fs, uint256 as_, uint256 amount) external rec {
        uint256 id = _fund(fs);
        if (id == 0 || amount % 3 != 0) return; // joins bump membershipEpoch (stale proposals): keep them rarer
        GroupFund.FundView memory v = gf.getFund(id);
        amount = bound(amount, v.minDeposit == 0 ? 1 : v.minDeposit, 60 * U);
        vm.prank(_actor(as_));
        try gf.joinWithCode(id, CODE, v.rulesHash, amount) {} catch {}
    }

    function deposit(uint256 fs, uint256 as_, uint256 amount) external rec {
        uint256 id = _fund(fs);
        if (id == 0) return;
        vm.prank(_member(id, as_));
        try gf.deposit(id, bound(amount, 1, 30 * U)) {} catch {}
    }

    /// @dev Gated (1 in 6, > 3 members) so that exits do not drain every fund.
    function leave(uint256 fs, uint256 as_) external rec {
        uint256 id = _fund(fs);
        if (id == 0 || as_ % 6 != 0 || gf.getFund(id).memberCount <= 3) return;
        vm.prank(_member(id, as_ >> 3));
        try gf.leave(id) {} catch {}
    }

    function kick(uint256 fs, uint256 as_) external rec {
        uint256 id = _fund(fs);
        if (id == 0 || as_ % 6 != 0 || gf.getFund(id).memberCount <= 3) return;
        vm.prank(gf.getFund(id).admin);
        try gf.kick(id, _member(id, as_ >> 3)) {} catch {}
    }

    function closeFund(uint256 fs, uint256 x) external rec {
        uint256 id = _fund(fs);
        if (id == 0 || x % 64 != 0) return;
        vm.prank(gf.getFund(id).admin);
        try gf.closeFund(id) {} catch {}
    }

    function transferAdmin(uint256 fs, uint256 as_) external rec {
        uint256 id = _fund(fs);
        if (id == 0 || as_ % 8 != 0) return;
        vm.prank(gf.getFund(id).admin);
        try gf.transferAdmin(id, _member(id, as_ >> 3)) {} catch {}
    }

    // ------------------------------------------------------------------ cases
    /// @dev Reporter and a DIFFERENT accused are both current members; the rule is an active one.
    function report(uint256 fs, uint256 rs, uint256 as_, uint256 ruleSeed) external rec {
        uint256 id = _fund(fs);
        if (id == 0) return;
        GroupFund.FundView memory v = gf.getFund(id);
        uint256 n = v.members.length;
        if (n < 2) return;
        uint256 ri = rs % n;
        address accused = v.members[(ri + 1 + as_ % (n - 1)) % n];
        for (uint256 k; k < v.ruleCount; ++k) {
            uint256 rule = (ruleSeed + k) % v.ruleCount;
            if (!gf.getRule(id, rule).active) continue;
            vm.prank(v.members[ri]);
            try gf.reportViolation(id, accused, rule, "n") {} catch {}
            return;
        }
    }

    /// @dev A run of 1..n consecutive members (excluding the accused) vote on a Voting case, mostly yes.
    function voteCase(uint256 fs, uint256 cs, uint256 as_, bool yes) external rec {
        uint256 id = _fund(fs);
        if (id == 0) return;
        uint256 cid = _pickCase(id, cs, GroupFund.CaseStatus.Voting);
        if (cid == 0) return;
        address accused = gf.getCase(id, cid).accused;
        address[] memory ms = gf.getFund(id).members;
        uint256 k = (as_ >> 4) % 4 == 0 ? 1 + (as_ >> 6) % ms.length : ms.length;
        for (uint256 j; j < k; ++j) {
            address who = ms[(as_ % ms.length + j) % ms.length];
            if (who == accused) continue;
            vm.prank(who);
            try gf.voteCase(id, cid, yes || (as_ >> j) % 4 != 0) {} catch {}
        }
    }

    function confess(uint256 fs, uint256 cs) external rec {
        uint256 id = _fund(fs);
        if (id == 0) return;
        uint256 cid = _pickCase(id, cs, GroupFund.CaseStatus.Voting);
        if (cid == 0) return;
        vm.prank(gf.getCase(id, cid).accused);
        try gf.confess(id, cid) {} catch {}
    }

    function commitSpin(uint256 fs, uint256 cs, uint256 as_) external rec {
        uint256 id = _fund(fs);
        if (id == 0) return;
        uint256 cid = _pickCase(id, cs, GroupFund.CaseStatus.Confirmed);
        if (cid == 0) return;
        vm.prank(as_ % 3 != 0 ? gf.getCase(id, cid).accused : _member(id, as_ >> 2));
        try gf.commitSpin(id, cid) {} catch {}
    }

    /// @dev Rolls past commitBlock + 1 and pins a fuzzed blockhash for it (within the 256 window).
    function finalizeSpin(uint256 fs, uint256 cs, bytes32 h) external rec {
        uint256 id = _fund(fs);
        if (id == 0) return;
        uint256 cid = _pickCase(id, cs, GroupFund.CaseStatus.Spinning);
        if (cid == 0) return;
        uint256 target = gf.getCase(id, cid).commitBlock + 1;
        if (block.number < target + 1) vm.roll(target + 1);
        if (block.number - target <= 256) vm.setBlockhash(target, h);
        try gf.finalizeSpin(id, cid) {} catch {}
    }

    // ------------------------------------------------------------------ rules
    function proposeRule(uint256 fs, uint256 as_) external rec {
        uint256 id = _fund(fs);
        if (id == 0) return;
        uint128 cap = gf.getFund(id).fineCap;
        uint128 hi = cap < uint128(5 * U) ? cap : uint128(5 * U);
        vm.prank(_member(id, as_));
        try gf.proposeRule(id, GroupFund.RuleKind.Add, 0, GroupFund.RuleInput("R", "d", 0, hi)) {} catch {}
    }

    function voteRule(uint256 fs, uint256 ps, uint256 as_, bool yes) external rec {
        uint256 id = _fund(fs);
        uint256 n = id == 0 ? 0 : gf.getFund(id).ruleProposalCount;
        if (n == 0) return;
        vm.prank(_member(id, as_));
        try gf.voteRule(id, n - ps % (n < 3 ? n : 3), yes || as_ % 4 != 0, "R", "d") {} catch {}
    }

    // ------------------------------------------------------------------ spends
    function proposeSpend(uint256 fs, uint256 as_, uint256 amount, uint256 to) external rec {
        uint256 id = _fund(fs);
        if (id == 0) return;
        GroupFund.FundView memory v = gf.getFund(id);
        uint256 avail = uint256(v.pool) + v.totalDeposits;
        if (avail == 0 || (_pickSpend(id, 0) != 0 && to % 8 != 0)) return; // mostly one pending spend at a time
        address recipient = to % 3 == 0 ? sink : _actor(to);
        vm.prank(_member(id, as_));
        try gf.proposeSpend(id, uint128(bound(amount, 1, avail)), recipient, "r") {} catch {}
    }

    /// @dev A run of 1..n consecutive members (excluding the proposer) vote on a pending spend, mostly yes.
    function voteSpend(uint256 fs, uint256 ss, uint256 as_, bool yes) external rec {
        uint256 id = _fund(fs);
        if (id == 0) return;
        uint256 sid = _pickSpend(id, ss);
        if (sid == 0) return;
        address proposer = gf.getSpend(id, sid).proposer;
        address[] memory ms = gf.getFund(id).members;
        uint256 k = (as_ >> 4) % 4 == 0 ? 1 + (as_ >> 6) % ms.length : ms.length;
        for (uint256 j; j < k; ++j) {
            address who = ms[(as_ % ms.length + j) % ms.length];
            if (who == proposer) continue;
            vm.prank(who);
            try gf.voteSpend(id, sid, yes || (as_ >> j) % 4 != 0) {} catch {}
        }
        if ((as_ >> 12) % 2 == 0) _exec(id, sid, ms[as_ % ms.length]); // often execute right after the vote run
    }

    function executeSpend(uint256 fs, uint256 ss, uint256 as_) external rec {
        uint256 id = _fund(fs);
        if (id == 0) return;
        uint256 sid = _pickSpend(id, ss);
        if (sid == 0) return;
        _exec(id, sid, _member(id, as_));
    }

    function _exec(uint256 id, uint256 sid, address who) internal {
        GroupFund.SpendView memory s = gf.getSpend(id, sid);
        vm.prank(who);
        try gf.executeSpend(id, sid) {
            ghostSpentTo[s.recipient] += s.amount;
        } catch {}
    }

    /// @dev Anyone closes an expired / stale case, rule proposal or spend among the newest three.
    function closeExpired(uint256 fs, uint256 ks, uint256 is_) external rec {
        uint256 id = _fund(fs);
        if (id == 0) return;
        GroupFund.FundView memory v = gf.getFund(id);
        uint256 kind = ks % 3;
        uint256 n = kind == 0 ? v.caseCount : kind == 1 ? v.ruleProposalCount : v.spendCount;
        if (n == 0) return;
        vm.prank(_actor(is_ >> 4));
        try gf.closeExpired(id, GroupFund.VoteKind(kind), n - is_ % (n < 3 ? n : 3)) {} catch {}
    }

    function warp(uint256 secs) external {
        vm.warp(block.timestamp + bound(secs, 0, 2 days));
        vm.roll(block.number + 1);
    }
}
