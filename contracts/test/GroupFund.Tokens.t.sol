// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GroupFund} from "../GroupFund.sol";
import {GroupFundTestBase} from "./GroupFund.Base.t.sol";
import {FeeToken, ReenteringToken, Attacker} from "./GroupFund.Mocks.sol";

/// @dev Hostile-token behaviour: fee-on-transfer accounting and re-entrancy through token callbacks.
contract GroupFundTokensTest is GroupFundTestBase {
    bytes internal constant REENTRANT = abi.encodeWithSignature("ReentrancyGuardReentrantCall()");

    // ------------------------------------------------------------------ fee-on-transfer
    function _useFeeToken() internal returns (FeeToken t) {
        t = new FeeToken();
        _redeploy(t);
        t.setFeeTarget(address(gf));
    }

    function _lowMinParams() internal pure returns (GroupFund.CreateParams memory p) {
        p = defaultParams();
        p.minDeposit = uint128(1 * U);
    }

    function test_FeeToken_CreateFundCreditsOnlyWhatArrived() public {
        _useFeeToken();
        uint256 id = createFund(alice, _lowMinParams(), makeRules(), noInvitees(), 10 * U);
        assertEq(mem(id, alice).deposit, 9 * U);
        assertEq(mem(id, alice).contributed, 9 * U);
        assertEq(fv(id).totalDeposits, 9 * U);
        assertEq(bal(address(gf)), 9 * U);
    }

    function test_FeeToken_MinimumDepositIsCheckedOnReceivedNotSent() public {
        _useFeeToken();
        vm.expectRevert(abi.encodeWithSelector(GroupFund.MinimumDeposit.selector, 9 * U, 10 * U));
        createFund(alice, defaultParams(), makeRules(), noInvitees(), 10 * U);
    }

    function test_FeeToken_DepositAndEventsUseReceivedAmount() public {
        _useFeeToken();
        uint256 id = createFund(alice, _lowMinParams(), makeRules(), noInvitees(), 10 * U);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.Deposited(id, alice, uint128(90 * U), uint128(99 * U));
        depositAs(id, alice, 100 * U);
        assertEq(mem(id, alice).deposit, 99 * U);
        assertEq(bal(address(gf)), fv(id).totalDeposits + fv(id).pool);
    }

    function test_FeeToken_LeaveRefundsExactlyTheCreditedAmount() public {
        FeeToken t = _useFeeToken();
        uint256 id = createFund(alice, _lowMinParams(), makeRules(), noInvitees(), 10 * U);
        joinCode(id, bob, 10 * U); // credited 9
        warpDays(1);
        uint256 before = t.balanceOf(bob);
        leaveAs(id, bob);
        assertEq(t.balanceOf(bob) - before, 9 * U); // outbound transfers carry no fee in this mock
        assertEq(bal(address(gf)), fv(id).totalDeposits + fv(id).pool);
    }

    function test_FeeToken_DebtRepaymentUsesReceivedAmount() public {
        _useFeeToken();
        uint256 id = createFund(alice, _lowMinParams(), makeRules(), noInvitees(), 2 * U);
        joinCode(id, bob, 2 * U); // credited 1.8
        fined(id, bob, alice); // 5 fine: deposit 1.8 -> pool, debt 3.2
        assertEq(mem(id, bob).debt, 3_200_000);
        depositAs(id, bob, 4 * U); // received 3.6: repays 3.2, remainder 0.4
        assertEq(mem(id, bob).debt, 0);
        assertEq(mem(id, bob).deposit, 400_000);
        assertEq(bal(address(gf)), fv(id).totalDeposits + fv(id).pool);
    }

    function test_FeeToken_TotalLossTransferRevertsInvalidAmount() public {
        FeeToken t = _useFeeToken();
        uint256 id = createFund(alice, _lowMinParams(), makeRules(), noInvitees(), 10 * U);
        t.setFeeBps(10_000); // everything is burned: zero arrives
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidAmount.selector, 0));
        gf.deposit(id, 1 * U);
    }

    // ------------------------------------------------------------------ re-entrancy
    function _attackerFund() internal returns (ReenteringToken t, Attacker a, uint256 id) {
        t = new ReenteringToken();
        _redeploy(t);
        a = new Attacker(gf, t);
        t.mint(address(a), 100 * U);
        id = newFund();
        bytes32 h = rulesHash(id);
        a.exec(abi.encodeCall(GroupFund.joinWithCode, (id, CODE, h, 10 * U)));
        assertTrue(mem(id, address(a)).joined);
    }

    function _assertBlocked(Attacker a) internal view {
        assertTrue(a.fired(), "callback never ran");
        assertFalse(a.lastOk(), "re-entrant call succeeded");
        assertEq(a.lastRet(), REENTRANT);
    }

    function test_Reentrancy_DepositCallbackCannotReenterAnyGuardedFunction() public {
        (ReenteringToken t, Attacker a, uint256 id) = _attackerFund();
        a.setPayload(abi.encodeCall(GroupFund.deposit, (id, 1 * U)));
        t.arm(a);
        a.exec(abi.encodeCall(GroupFund.deposit, (id, 5 * U)));
        _assertBlocked(a);
        assertEq(mem(id, address(a)).deposit, 15 * U); // only the outer deposit counted
        assertEq(bal(address(gf)), fv(id).totalDeposits + fv(id).pool);
    }

    function test_Reentrancy_LeavePayoutCallbackCannotLeaveTwiceOrDeposit() public {
        (ReenteringToken t, Attacker a, uint256 id) = _attackerFund();
        warpDays(1);
        a.setPayload(abi.encodeCall(GroupFund.leave, (id)));
        t.arm(a);
        uint256 before = t.balanceOf(address(a));
        a.exec(abi.encodeCall(GroupFund.leave, (id)));
        _assertBlocked(a);
        assertEq(t.balanceOf(address(a)) - before, 10 * U); // paid exactly once
        assertEq(bal(address(gf)), fv(id).totalDeposits + fv(id).pool);
    }

    function test_Reentrancy_LeaveCallbackCannotDepositMidPayout() public {
        (ReenteringToken t, Attacker a, uint256 id) = _attackerFund();
        warpDays(1);
        a.setPayload(abi.encodeCall(GroupFund.deposit, (id, 1 * U)));
        t.arm(a);
        a.exec(abi.encodeCall(GroupFund.leave, (id)));
        _assertBlocked(a);
        assertFalse(mem(id, address(a)).joined);
        assertEq(mem(id, address(a)).deposit, 0);
    }

    function test_Reentrancy_JoinCallbackIsBlocked() public {
        ReenteringToken t = new ReenteringToken();
        _redeploy(t);
        Attacker a = new Attacker(gf, t);
        t.mint(address(a), 100 * U);
        uint256 id = newFund();
        bytes32 h = rulesHash(id);
        a.setPayload(abi.encodeCall(GroupFund.deposit, (id, 1 * U)));
        t.arm(a);
        a.exec(abi.encodeCall(GroupFund.joinWithCode, (id, CODE, h, 10 * U)));
        _assertBlocked(a);
        assertEq(mem(id, address(a)).deposit, 10 * U);
    }

    function test_Reentrancy_CreateFundCallbackIsBlocked() public {
        ReenteringToken t = new ReenteringToken();
        _redeploy(t);
        Attacker a = new Attacker(gf, t);
        t.mint(address(a), 100 * U);
        a.setPayload(abi.encodeCall(GroupFund.deposit, (1, 1 * U)));
        t.arm(a);
        a.exec(abi.encodeCall(GroupFund.createFund, (defaultParams(), makeRules(), noInvitees(), 10 * U)));
        _assertBlocked(a);
        assertEq(gf.fundCount(), 1);
    }
}
