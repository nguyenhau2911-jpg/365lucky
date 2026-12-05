// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundTestBase} from "./GroupFund.Base.t.sol";

/// @dev Shared spend helpers. No test functions.
abstract contract GroupFundSpendBase is GroupFundTestBase {
    address internal sink = makeAddr("sink");
    GroupFund.VoteKind internal constant SPEND = GroupFund.VoteKind.Spend;

    // ------------------------------------------------------------------ helpers
    function propose(uint256 id, address by, uint256 amount) internal returns (uint256 sid) {
        vm.prank(by);
        sid = gf.proposeSpend(id, uint128(amount), sink, "reason");
    }

    function vote(uint256 id, address who, uint256 sid, bool yes) internal {
        vm.prank(who);
        gf.voteSpend(id, sid, yes);
    }

    function exec(uint256 id, address who, uint256 sid) internal {
        vm.prank(who);
        gf.executeSpend(id, sid);
    }

    function sv(uint256 id, uint256 sid) internal view returns (GroupFund.SpendView memory) {
        return gf.getSpend(id, sid);
    }

    function sumDeposits(uint256 id) internal view returns (uint256 s) {
        address[] memory ms = fv(id).members;
        for (uint256 i; i < ms.length; ++i) s += mem(id, ms[i]).deposit;
    }

    /// @dev poolFund (alice 10, bob 5, carol 10, pool 5) plus a spend proposed by carol that alice + bob approved.
    function approved(uint256 amount) internal returns (uint256 id, uint256 sid) {
        id = poolFund();
        sid = propose(id, carol, amount);
        vote(id, alice, sid, true);
        vote(id, bob, sid, true);
    }

    /// @dev alice 1, bob (debt 4, deposit 0), carol 1; pool 1.
    function debtTrio() internal returns (uint256 id) {
        id = newDebtFund();
        joinCode(id, bob, 1 * U);
        joinCode(id, carol, 1 * U);
        fined(id, bob, alice);
        assertEq(mem(id, bob).debt, 4 * U);
    }

}
