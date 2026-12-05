// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundTestBase} from "./GroupFund.Base.t.sol";

/// @dev Fuzzed conservation / exit-bound properties over random member counts, deposits, fines, spends and exits.
contract GroupFundFuzzTest is GroupFundTestBase {
    address[10] internal actors;
    address internal sink = makeAddr("sink");

    function setUp() public override {
        super.setUp();
        for (uint256 i; i < 10; ++i) {
            actors[i] = address(uint160(0xA000 + i));
            usdc.mint(actors[i], 1_000_000 * U);
            vm.prank(actors[i]);
            usdc.approve(address(gf), type(uint256).max);
        }
    }

    // ------------------------------------------------------------------ helpers
    function rnd(uint256 seed, uint256 salt, uint256 lo, uint256 hi) internal pure returns (uint256) {
        return lo + uint256(keccak256(abi.encode(seed, salt))) % (hi - lo + 1);
    }

    /// @dev n members (actors[0] admin), random deposits in [10, 60] USDC, all aged past the stay and vest windows.
    function buildFund(uint256 n, uint256 seed) internal returns (uint256 id) {
        GroupFund.CreateParams memory p = defaultParams();
        p.maxMembers = 10;
        id = createFund(actors[0], p, makeRules(), noInvitees(), rnd(seed, 0, 10, 60) * U);
        for (uint256 i = 1; i < n; ++i) joinCode(id, actors[i], rnd(seed, i, 10, 60) * U);
        warpDays(8);
    }

    function sumDeposits(uint256 id) internal view returns (uint256 s) {
        address[] memory ms = fv(id).members;
        for (uint256 i; i < ms.length; ++i) s += mem(id, ms[i]).deposit;
    }

    function totalHeld() internal view returns (uint256 s) {
        for (uint256 i; i < 10; ++i) s += bal(actors[i]);
        s += bal(address(gf)) + bal(sink);
        s += bal(alice) + bal(bob) + bal(carol) + bal(dave) + bal(erin) + bal(stranger);
    }

    function checkConservation(uint256 id) internal view {
        GroupFund.FundView memory v = fv(id);
        assertGe(bal(address(gf)), uint256(v.pool) + v.totalDeposits, "proxy underfunded");
        assertEq(sumDeposits(id), v.totalDeposits, "sum(deposits) != totalDeposits");
        assertEq(totalHeld(), usdc.totalSupply(), "token supply not conserved");
        assertLe(v.memberCount, 10);
    }

    function pick(uint256 id, uint256 seed, uint256 salt) internal view returns (address) {
        address[] memory ms = fv(id).members;
        return ms[rnd(seed, salt, 0, ms.length - 1)];
    }

    function nonAdmin(uint256 id) internal view returns (address) {
        address[] memory ms = fv(id).members;
        return ms[0] == fv(id).admin ? ms[1] : ms[0];
    }

    // ------------------------------------------------------------------ operations
    function opFine(uint256 id, uint256 seed, uint256 step) internal {
        address[] memory ms = fv(id).members;
        if (ms.length < 2) return;
        uint256 a = rnd(seed, step, 0, ms.length - 1);
        uint256 r = (a + 1 + rnd(seed, step + 100, 0, ms.length - 2)) % ms.length;
        warpDays(8); // clears the per-pair report cooldown
        uint256 cid = confirmedCase(id, ms[a], ms[r]);
        fineCase(id, cid);
    }

    function opSpend(uint256 id, uint256 seed, uint256 step) internal {
        GroupFund.FundView memory v = fv(id);
        uint256 avail = uint256(v.pool) + v.totalDeposits;
        address proposer = pick(id, seed, step);
        if (avail == 0 || mem(id, proposer).debt != 0) return;
        uint256 amount = rnd(seed, step + 200, 1, avail);
        vm.prank(proposer);
        uint256 sid = gf.proposeSpend(id, uint128(amount), sink, "fuzz");
        address[] memory ms = v.members;
        for (uint256 i; i < ms.length; ++i) {
            if (gf.getSpend(id, sid).ballot.yes >= gf.getSpend(id, sid).ballot.needed) break;
            if (mem(id, ms[i]).debt != 0) continue;
            vm.prank(ms[i]);
            gf.voteSpend(id, sid, true);
        }
        uint256 before = bal(address(gf));
        uint256 sinkBefore = bal(sink);
        vm.prank(proposer);
        gf.executeSpend(id, sid);
        assertEq(before - bal(address(gf)), amount, "USDC must leave the proxy exactly once");
        assertEq(bal(sink) - sinkBefore, amount);
    }

    function opLeave(uint256 id, uint256 seed, uint256 step) internal {
        address who = pick(id, seed, step);
        if (who == fv(id).admin) return;
        uint256 dep = mem(id, who).deposit;
        uint256 pool = fv(id).pool;
        uint256 before = bal(who);
        vm.prank(who);
        try gf.leave(id) {
            assertLe(bal(who) - before, dep + pool, "exit paid more than deposit + pool");
        } catch {}
    }

    function opDeposit(uint256 id, uint256 seed, uint256 step) internal {
        depositAs(id, pick(id, seed, step), rnd(seed, step + 300, 1, 20) * U);
    }

    // ------------------------------------------------------------------ fuzz tests
    function testFuzz_ConservationAfterEveryOperation(uint8 nRaw, uint256 seed) public {
        uint256 n = bound(nRaw, 2, 10);
        uint256 id = buildFund(n, seed);
        checkConservation(id);
        for (uint256 step; step < 12; ++step) {
            uint256 op = rnd(seed, step + 400, 0, 3);
            if (op == 0) opDeposit(id, seed, step);
            else if (op == 1) opFine(id, seed, step);
            else if (op == 2) opSpend(id, seed, step);
            else opLeave(id, seed, step);
            warpDays(rnd(seed, step + 500, 0, 3));
            checkConservation(id);
        }
    }

    function testFuzz_SpendTakesPoolFirstThenProRataWithExactDust(uint8 nRaw, uint256 seed, uint256 amountSeed) public {
        uint256 n = bound(nRaw, 3, 10);
        uint256 id = buildFund(n, seed);
        opFine(id, seed, 1);
        opFine(id, seed, 2);
        GroupFund.FundView memory v = fv(id);
        address[] memory ms = v.members;
        uint256[] memory dep = new uint256[](ms.length);
        for (uint256 i; i < ms.length; ++i) dep[i] = mem(id, ms[i]).deposit;
        uint256 amount = bound(amountSeed, 1, uint256(v.pool) + v.totalDeposits);
        vm.prank(ms[0]);
        uint256 sid = gf.proposeSpend(id, uint128(amount), sink, "x");
        for (uint256 i; i < ms.length; ++i) {
            if (gf.getSpend(id, sid).ballot.yes >= gf.getSpend(id, sid).ballot.needed) break;
            vm.prank(ms[i]);
            gf.voteSpend(id, sid, true);
        }
        uint256 held = bal(address(gf));
        vm.prank(ms[0]);
        gf.executeSpend(id, sid);

        uint256 fromPool = amount < v.pool ? amount : v.pool;
        uint256 rest = amount - fromPool;
        GroupFund.FundView memory w = fv(id);
        assertEq(w.pool, v.pool - fromPool, "pool is spent first");
        assertEq(w.totalDeposits, v.totalDeposits - rest, "deposits cover only the remainder");
        assertEq(sumDeposits(id), w.totalDeposits, "dust must be assigned: sum == total");
        assertEq(bal(address(gf)), held - amount);
        assertEq(bal(sink), amount);
        for (uint256 i; i < ms.length; ++i) {
            uint256 cut = dep[i] - mem(id, ms[i]).deposit;
            uint256 exact = rest * dep[i] / v.totalDeposits;
            assertGe(cut, exact, "cut below the floor share");
            assertLe(cut, exact + 1, "cut more than one wei above the floor share");
            assertLe(cut, dep[i]);
        }
    }

    function testFuzz_ExitPaysDepositPlusExactVestedPoolShare(uint8 nRaw, uint256 seed, uint256 topUpMask) public {
        uint256 n = bound(nRaw, 3, 10);
        uint256 id = buildFund(n, seed);
        opFine(id, seed, 1);
        opFine(id, seed, 2);
        warpDays(8);
        address[] memory ms = fv(id).members;
        for (uint256 i; i < ms.length; ++i) {
            if (topUpMask >> i & 1 == 1) depositAs(id, ms[i], 1 * U); // resets vesting: no pool share on exit
        }
        warpDays(1); // not yet vested again for the top-up members
        for (uint256 k = 1; k < ms.length; ++k) {
            address who = nonAdmin(id);
            GroupFund.FundView memory v = fv(id);
            uint256 vestedSum;
            for (uint256 j; j < v.members.length; ++j) {
                GroupFund.Member memory o = mem(id, v.members[j]);
                if (block.timestamp >= uint256(o.vestFrom) + 7 days) vestedSum += o.deposit;
            }
            GroupFund.Member memory m = mem(id, who);
            bool vested = block.timestamp >= uint256(m.vestFrom) + 7 days;
            uint256 expected = m.deposit + (vested && vestedSum != 0 ? uint256(v.pool) * m.deposit / vestedSum : 0);
            uint256 before = bal(who);
            leaveAs(id, who);
            assertEq(bal(who) - before, expected, "exit payout != deposit + vested pool share");
            assertLe(bal(who) - before, uint256(m.deposit) + v.pool);
            checkConservation(id);
        }
    }

    function testFuzz_LeavingInAnyOrderEmptiesProxyExceptDust(uint8 nRaw, uint256 seed, bool closeFirst) public {
        uint256 n = bound(nRaw, 2, 10);
        uint256 id = buildFund(n, seed);
        if (n >= 3) opFine(id, seed, 1);
        warpDays(8);
        if (closeFirst) closeAs(id, actors[0]);
        uint256 step;
        while (fv(id).members.length > (closeFirst ? 0 : 1)) {
            address who = pick(id, seed, ++step);
            if (!closeFirst && who == fv(id).admin) continue;
            leaveAs(id, who);
            checkConservation(id);
        }
        if (!closeFirst) {
            closeAs(id, actors[0]);
            leaveAs(id, actors[0]);
        }
        GroupFund.FundView memory v = fv(id);
        assertEq(v.memberCount, 0, "fund still has members");
        assertEq(v.totalDeposits, 0);
        assertEq(bal(address(gf)), v.pool, "proxy holds exactly the unclaimed pool");
        assertLe(bal(address(gf)), n - 1, "more than members-1 wei of dust");
    }
}
