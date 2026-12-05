// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundRulesBase} from "./GroupFund.RulesBase.t.sol";

/// @dev Shared helpers for the case / spin test files. No test functions.
abstract contract GroupFundCasesBase is GroupFundRulesBase {
    GroupFund.VoteKind internal constant CASE = GroupFund.VoteKind.Case;

    function report(uint256 id, address by, address accused, uint256 ruleId) internal returns (uint256 cid) {
        vm.prank(by);
        cid = gf.reportViolation(id, accused, ruleId, "note");
    }

    function castCase(uint256 id, address who, uint256 cid, bool yes) internal {
        vm.prank(who);
        gf.voteCase(id, cid, yes);
    }

    function cv(uint256 id, uint256 cid) internal view returns (GroupFund.CaseView memory) {
        return gf.getCase(id, cid);
    }

    function cstatus(uint256 id, uint256 cid) internal view returns (GroupFund.CaseStatus) {
        return gf.getCase(id, cid).status;
    }

    /// @dev alice (admin), bob, carol, dave; all joined at T0 with 10 USDC.
    function quad() internal returns (uint256 id) {
        id = newFund();
        joinAll(id, 3);
    }

    /// @dev Like newFund() but with allowWaive on and fineCap 100 USDC; rules: 0 = [1,100] USDC, 1 = flat 5 USDC.
    function waiveFund(uint256 minDeposit) internal returns (uint256 id) {
        GroupFund.CreateParams memory p = defaultParams();
        p.allowWaive = true;
        p.fineCap = uint128(100 * U);
        p.minDeposit = uint128(minDeposit);
        GroupFund.RuleInput[] memory r = makeRules();
        r[0] = GroupFund.RuleInput("Wide", "Wide range", uint128(1 * U), uint128(100 * U));
        id = createFund(alice, p, r, noInvitees(), minDeposit);
    }

    // ------------------------------------------------------------------ spin helpers
    /// @dev Fund with fineCap 100 USDC, rule 0 = [lo, hi], rule 1 = flat 5 USDC, minDeposit 10 USDC; alice + bob + carol joined.
    function spinFund(bool waive, uint256 lo, uint256 hi) internal returns (uint256 id) {
        GroupFund.CreateParams memory p = defaultParams();
        p.allowWaive = waive;
        p.fineCap = uint128(100 * U);
        GroupFund.RuleInput[] memory r = makeRules();
        r[0] = ri("Wide", "d", lo, hi);
        id = createFund(alice, p, r, noInvitees(), 10 * U);
        joinAll(id, 2);
    }

    /// @dev Confirmed case 1 on bob (via confession) for rule 0, at a high block number.
    function confessedCase(uint256 id) internal returns (uint256 cid) {
        vm.roll(1000);
        cid = report(id, alice, bob, 0);
        vm.prank(bob);
        gf.confess(id, cid);
    }

    function commitAs(uint256 id, address who, uint256 cid) internal {
        vm.prank(who);
        gf.commitSpin(id, cid);
    }

    /// @dev Rolls to commitBlock+2 and pins blockhash(commitBlock+1) to `h`, then finalizes (as a stranger).
    function finalizeWith(uint256 id, uint256 cid, bytes32 h) internal {
        uint256 target = cv(id, cid).commitBlock + 1;
        vm.roll(target + 1);
        vm.setBlockhash(target, h);
        vm.prank(stranger);
        gf.finalizeSpin(id, cid);
    }

    function expectedOutcome(bytes32 h, uint256 id, uint256 cid, address accused, uint256 slots) internal pure returns (uint8) {
        return uint8(uint256(keccak256(abi.encode(h, id, cid, accused))) % slots);
    }

    /// @dev Independent re-statement of the documented slot table.
    function slotAmount(uint256 lo, uint256 hi, uint256 i) internal pure returns (uint256) {
        return i == 8 ? 0 : lo + (hi - lo) * i / 7;
    }

    /// @dev Finds a pinned hash whose outcome for this case equals `want`.
    function seedFor(uint256 id, uint256 cid, address accused, uint256 slots, uint256 want) internal pure returns (bytes32 h) {
        for (uint256 k; k < 5000; ++k) {
            h = keccak256(abi.encode("seed", k));
            if (expectedOutcome(h, id, cid, accused, slots) == want) return h;
        }
        revert("no seed");
    }
}
