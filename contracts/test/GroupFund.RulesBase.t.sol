// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundTestBase} from "./GroupFund.Base.t.sol";

/// @dev Shared helpers for the rule-governance test files. No test functions.
abstract contract GroupFundRulesBase is GroupFundTestBase {
    GroupFund.RuleKind internal constant ADD = GroupFund.RuleKind.Add;
    GroupFund.RuleKind internal constant EDIT = GroupFund.RuleKind.Edit;
    GroupFund.RuleKind internal constant REMOVE = GroupFund.RuleKind.Remove;
    // ------------------------------------------------------------------ helpers
    function ri(string memory n, string memory d, uint256 lo, uint256 hi) internal pure returns (GroupFund.RuleInput memory) {
        return GroupFund.RuleInput(n, d, uint128(lo), uint128(hi));
    }

    function blank() internal pure returns (GroupFund.RuleInput memory) {
        return ri("", "", 0, 0);
    }

    function quiet() internal pure returns (GroupFund.RuleInput memory) {
        return ri("Quiet", "No phones at dinner", 2 * U, 4 * U);
    }

    function th(string memory n, string memory d) internal pure returns (bytes32) {
        return keccak256(abi.encode(n, d));
    }

    /// @dev alice (admin), bob, carol.
    function trio() internal returns (uint256 id) {
        id = newFund();
        joinAll(id, 2);
    }

    function propose(uint256 id, address who, GroupFund.RuleKind k, uint256 ruleId, GroupFund.RuleInput memory r)
        internal returns (uint256 pid)
    {
        vm.prank(who);
        pid = gf.proposeRule(id, k, ruleId, r);
    }

    function voteAs(uint256 id, address who, uint256 pid, bool yes, GroupFund.RuleInput memory r) internal {
        vm.prank(who);
        gf.voteRule(id, pid, yes, r.name, r.description);
    }

    /// @dev bob proposes, alice + carol vote yes => applied in a trio fund.
    function applyRule(uint256 id, GroupFund.RuleKind k, uint256 ruleId, GroupFund.RuleInput memory r) internal returns (uint256 pid) {
        pid = propose(id, bob, k, ruleId, r);
        voteAs(id, alice, pid, true, r);
        voteAs(id, carol, pid, true, r);
    }

    function status(uint256 id, uint256 pid) internal view returns (GroupFund.ProposalStatus) {
        return gf.getRuleProposal(id, pid).status;
    }

    function manyRules(uint256 n) internal pure returns (GroupFund.RuleInput[] memory r) {
        r = new GroupFund.RuleInput[](n);
        for (uint256 i; i < n; ++i) r[i] = ri(string.concat("Rule", vm.toString(i)), "d", 1 * U, 5 * U);
    }

    function limitFund(uint256 n) internal returns (uint256 id) {
        id = createFund(alice, defaultParams(), manyRules(n), noInvitees(), 10 * U);
        joinAll(id, 2);
    }

    function terms(GroupFund.RuleInput memory r) internal pure returns (GroupFund.RuleTerms memory) {
        return GroupFund.RuleTerms(uint128(r.minFine), uint128(r.maxFine), th(r.name, r.description));
    }
}
