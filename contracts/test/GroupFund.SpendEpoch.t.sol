// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundSpendBase} from "./GroupFund.SpendBase.t.sol";

/// @dev membershipEpoch invalidation of spends, plus the "lone admin" drain attack from the review.
contract GroupFundSpendEpochTest is GroupFundSpendBase {
    uint256 internal id;
    uint256 internal sid; // approved by alice + carol (majority) before the membership change
    uint256 internal sid2; // second spend, used for the cancel / closeExpired checks

    function setUp() public override {
        super.setUp();
        id = poolFund(); // alice 10, bob 5, carol 10, pool 5
        warpDays(1); // satisfy the minimum stay so carol can leave
        sid = propose(id, bob, 3 * U);
        sid2 = propose(id, bob, 2 * U);
        vote(id, alice, sid, true);
        vote(id, carol, sid, true);
        assertEq(sv(id, sid).ballot.yes, sv(id, sid).ballot.needed);
    }

    function _assertStaleThenRecoverable() internal {
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.StaleProposal.selector, id, sid));
        gf.voteSpend(id, sid, true);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.StaleProposal.selector, id, sid));
        gf.executeSpend(id, sid);
        assertEq(bal(sink), 0);
        // cancel still works for the proposer
        vm.expectEmit(true, true, true, true, address(gf));
        emit GroupFund.SpendCancelled(id, sid2, bob);
        vm.prank(bob);
        gf.cancelSpend(id, sid2);
        // a stale spend is closed immediately by anyone, long before its deadline
        assertLt(block.timestamp, sv(id, sid).ballot.deadline);
        vm.expectEmit(true, false, true, true, address(gf));
        emit GroupFund.Rejected(id, SPEND, sid);
        vm.prank(stranger);
        gf.closeExpired(id, SPEND, sid);
        assertEq(uint8(sv(id, sid).status), uint8(GroupFund.SpendStatus.Rejected));
    }

    function test_Epoch_JoinInvalidatesEarlierSpend() public {
        uint256 e = fv(id).membershipEpoch;
        joinCode(id, dave, 10 * U);
        assertEq(fv(id).membershipEpoch, e + 1);
        _assertStaleThenRecoverable();
    }

    function test_Epoch_LeaveInvalidatesEarlierSpend() public {
        uint256 e = fv(id).membershipEpoch;
        leaveAs(id, carol);
        assertEq(fv(id).membershipEpoch, e + 1);
        _assertStaleThenRecoverable();
    }

    function test_Epoch_KickInvalidatesEarlierSpend() public {
        uint256 e = fv(id).membershipEpoch;
        vm.prank(alice);
        gf.kick(id, carol);
        assertEq(fv(id).membershipEpoch, e + 1);
        _assertStaleThenRecoverable();
    }

    /// @dev closeFund bumps the epoch too, but a closed fund blocks every spend entry point earlier
    ///      with WrongStatus(Closed) (the open-fund check runs before the freshness check).
    function test_Epoch_CloseBumpsEpochAndBlocksSpendFunctions() public {
        uint256 e = fv(id).membershipEpoch;
        closeAs(id, alice);
        assertEq(fv(id).membershipEpoch, e + 1);
        bytes memory closed = abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1);
        vm.prank(bob);
        vm.expectRevert(closed);
        gf.voteSpend(id, sid, true);
        vm.prank(alice);
        vm.expectRevert(closed);
        gf.executeSpend(id, sid);
        vm.prank(bob);
        vm.expectRevert(closed);
        gf.cancelSpend(id, sid2);
        vm.prank(stranger);
        vm.expectRevert(closed);
        gf.closeExpired(id, SPEND, sid);
        assertEq(bal(sink), 0);
    }

    function test_Epoch_FineDepositAndAdminTransferKeepSpendFresh() public {
        depositAs(id, bob, 1 * U);
        vm.prank(alice);
        gf.transferAdmin(id, carol);
        uint256 cid = confirmedCase(id, bob, carol); // stays within the fresh epoch; no membership change
        assertGt(cid, 0);
        exec(id, alice, sid);
        assertEq(uint8(sv(id, sid).status), uint8(GroupFund.SpendStatus.Executed));
        assertEq(bal(sink), 3 * U);
    }

    function test_Epoch_FreshProposalAfterChangeWorks() public {
        joinCode(id, dave, 10 * U);
        uint256 s3 = propose(id, bob, 4 * U); // 4 members: needed 3
        assertEq(sv(id, s3).ballot.eligible, 4);
        assertEq(sv(id, s3).ballot.needed, 3);
        vote(id, alice, s3, true);
        vote(id, carol, s3, true);
        vote(id, dave, s3, true);
        exec(id, bob, s3);
        assertEq(bal(sink), 4 * U);
    }

    // ------------------------------------------------------------------ the review attack
    function test_Attack_LoneAdminSelfApprovedSpendsFailOnceDepositorsJoin() public {
        uint256 f = newFund(); // alice is the only member, deposit 10
        uint256[3] memory ids;
        uint256[3] memory amounts = [uint256(4 * U), 3 * U, 3 * U];
        for (uint256 i; i < 3; ++i) {
            ids[i] = propose(f, alice, amounts[i]);
            assertEq(sv(f, ids[i]).ballot.needed, 1);
            vote(f, alice, ids[i], true); // self-approved: yes >= needed
        }
        uint256 aliceBefore = bal(alice);
        joinCode(f, bob, 10 * U); // depositors arrive
        joinCode(f, carol, 10 * U);
        for (uint256 i; i < 3; ++i) {
            vm.prank(alice);
            vm.expectRevert(abi.encodeWithSelector(GroupFund.StaleProposal.selector, f, ids[i]));
            gf.executeSpend(f, ids[i]);
        }
        assertEq(bal(alice), aliceBefore);
        assertEq(bal(sink), 0);
        assertEq(bal(address(gf)), 60 * U, "setUp fund + this fund untouched");
        assertEq(fv(f).totalDeposits, 30 * U);
    }

    function test_Attack_LoneAdminCannotStealWithNewSpendAfterDepositorsJoin() public {
        uint256 f = newFund();
        joinCode(f, bob, 10 * U);
        joinCode(f, carol, 10 * U);
        uint256 s = propose(f, alice, 25 * U);
        vote(f, alice, s, true);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InsufficientVotes.selector, f, s));
        gf.executeSpend(f, s);
        vote(f, bob, s, false);
        vote(f, carol, s, false); // majority impossible => rejected
        assertEq(uint8(sv(f, s).status), uint8(GroupFund.SpendStatus.Rejected));
        assertEq(bal(sink), 0);
    }

    function test_Attack_AdminWithSybilApprovalStillDiesWhenHonestMemberJoins() public {
        uint256 f = newFund();
        joinCode(f, stranger, 10 * U); // sybil joins first: 2 members, needed 2
        uint256 s = propose(f, alice, 20 * U);
        vote(f, alice, s, true);
        vote(f, stranger, s, true);
        assertEq(sv(f, s).ballot.needed, 2);
        joinCode(f, bob, 10 * U); // honest depositor arrives before the execute
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.StaleProposal.selector, f, s));
        gf.executeSpend(f, s);
        assertEq(bal(sink), 0);
        assertEq(bal(address(gf)), 60 * U);
    }
}
