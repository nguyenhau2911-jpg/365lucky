// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import {GroupFund} from "../GroupFund.sol";
import {GroupFundProxy} from "../GroupFundProxy.sol";
import {GroupFundTestBase} from "./GroupFund.Base.t.sol";
import {Token18, NoDecimals} from "./GroupFund.Mocks.sol";

/// @dev initialize + createFund + join/joinWithCode. Deposit/leave/kick/close live in GroupFund.Exit.t.sol.
contract GroupFundFundTest is GroupFundTestBase {
    // ------------------------------------------------------------------ initialize
    function test_Initialize_SetsTokenOwnerAndEmptyState() public view {
        assertEq(gf.usdc(), address(usdc));
        assertEq(gf.owner(), owner);
        assertEq(gf.fundCount(), 0);
    }

    function test_Initialize_SecondCallReverts() public {
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        gf.initialize(address(usdc), alice);
    }

    function test_Initialize_BareImplementationIsLocked() public {
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        impl.initialize(address(usdc), alice);
    }

    function _proxyWith(address token, address own) internal returns (address) {
        return address(new GroupFundProxy(address(impl), abi.encodeCall(GroupFund.initialize, (token, own))));
    }

    function test_Initialize_EoaTokenReverts() public {
        address eoa = makeAddr("eoa");
        vm.expectRevert(GroupFund.InvalidToken.selector);
        _proxyWith(eoa, owner);
    }

    function test_Initialize_EighteenDecimalTokenReverts() public {
        Token18 t = new Token18();
        vm.expectRevert(GroupFund.InvalidToken.selector);
        _proxyWith(address(t), owner);
    }

    function test_Initialize_TokenWithoutDecimalsReverts() public {
        NoDecimals t = new NoDecimals();
        vm.expectRevert(GroupFund.InvalidToken.selector);
        _proxyWith(address(t), owner);
    }

    function test_Initialize_ZeroOwnerReverts() public {
        vm.expectRevert(GroupFund.ZeroAddress.selector);
        _proxyWith(address(usdc), address(0));
    }

    // ------------------------------------------------------------------ createFund: happy path
    function _expectedHash(uint256 version, GroupFund.RuleInput[] memory rules) internal pure returns (bytes32) {
        GroupFund.RuleTerms[] memory terms = new GroupFund.RuleTerms[](rules.length);
        uint256[] memory ids = new uint256[](rules.length);
        for (uint256 i; i < rules.length; ++i) {
            terms[i] = GroupFund.RuleTerms(rules[i].minFine, rules[i].maxFine, keccak256(abi.encode(rules[i].name, rules[i].description)));
            ids[i] = i;
        }
        return keccak256(abi.encode(version, terms, ids));
    }

    function test_CreateFund_StoresStateAndPullsDeposit() public {
        uint256 before = bal(alice);
        uint256 id = newFund();
        assertEq(id, 1);
        assertEq(gf.fundCount(), 1);
        GroupFund.FundView memory v = fv(id);
        assertEq(v.admin, alice);
        assertEq(uint8(v.status), uint8(GroupFund.FundStatus.Open));
        assertEq(v.maxMembers, 5);
        assertEq(v.minDeposit, 10 * U);
        assertEq(v.fineCap, 10 * U);
        assertEq(v.goalAmount, 1000 * U);
        assertEq(v.inviteHash, CODE_HASH);
        assertEq(v.memberCount, 1);
        assertEq(v.members[0], alice);
        assertEq(v.ruleCount, 2);
        assertEq(v.activeRules, 2);
        assertEq(v.rulesVersion, 1);
        assertEq(v.totalDeposits, 10 * U);
        assertEq(v.pool, 0);
        assertEq(bal(address(gf)), 10 * U);
        assertEq(before - bal(alice), 10 * U);
        GroupFund.Member memory m = mem(id, alice);
        assertTrue(m.joined);
        assertEq(m.deposit, 10 * U);
        assertEq(m.joinedAt, block.timestamp);
        assertEq(m.vestFrom, block.timestamp);
    }

    function test_CreateFund_RulesHashMatchesPublishedFormula() public {
        uint256 id = newFund();
        assertEq(rulesHash(id), _expectedHash(1, makeRules()));
        GroupFund.Rule memory r0 = gf.getRule(id, 0);
        assertTrue(r0.active);
        assertEq(r0.minFine, 1 * U);
        assertEq(r0.maxFine, 5 * U);
        assertEq(r0.textHash, keccak256(abi.encode("Late", "Arrived late to the meetup")));
    }

    function test_CreateFund_EmitsEventsInOrder() public {
        bytes32 h = _expectedHash(1, makeRules());
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.RuleDefined(1, 0, "Late", "Arrived late to the meetup");
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.FundCreated(1, alice, h, "Friends", "Trip");
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.MemberInvited(1, bob);
        vm.expectEmit(true, false, false, true, address(gf));
        emit GroupFund.InviteCodeChanged(1, CODE_HASH);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.Deposited(1, alice, uint128(10 * U), uint128(10 * U));
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.MemberJoined(1, alice, h, uint128(10 * U));
        createFund(alice, defaultParams(), makeRules(), addrs1(bob), 10 * U);
    }

    function test_CreateFund_BoundaryValuesAccepted() public {
        GroupFund.CreateParams memory p = defaultParams();
        p.name = "0123456789012345678901234567890123456789"; // 40 bytes
        p.maxMembers = 10;
        p.fineCap = gf.MAX_FINE_CAP();
        GroupFund.RuleInput[] memory rules = new GroupFund.RuleInput[](20);
        for (uint256 i; i < 20; ++i) rules[i] = GroupFund.RuleInput("r", _bytes(140), 0, gf.MAX_FINE_CAP());
        uint256 id = createFund(alice, p, rules, noInvitees(), 10 * U);
        assertEq(fv(id).activeRules, 20);
        p.maxMembers = 2;
        createFund(bob, p, rules, noInvitees(), 10 * U);
    }

    function test_CreateFund_ZeroMinDepositAllowsZeroDeposit() public {
        GroupFund.CreateParams memory p = defaultParams();
        p.minDeposit = 0;
        uint256 id = createFund(alice, p, makeRules(), noInvitees(), 0);
        assertTrue(mem(id, alice).joined);
        assertEq(fv(id).totalDeposits, 0);
        assertEq(bal(address(gf)), 0);
    }

    // ------------------------------------------------------------------ createFund: reverts
    function _bytes(uint256 n) internal pure returns (string memory s) {
        bytes memory b = new bytes(n);
        for (uint256 i; i < n; ++i) b[i] = "x";
        s = string(b);
    }

    function _tryCreate(GroupFund.CreateParams memory p, GroupFund.RuleInput[] memory rules, address[] memory inv, uint256 amt, bytes memory err) internal {
        vm.expectRevert(err);
        createFund(alice, p, rules, inv, amt);
    }

    function test_CreateFund_RevertsOnBadNames() public {
        GroupFund.CreateParams memory p = defaultParams();
        p.name = "";
        _tryCreate(p, makeRules(), noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidName.selector, 0));
        p.name = _bytes(41);
        _tryCreate(p, makeRules(), noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidName.selector, 41));
        p = defaultParams();
        p.goalName = "";
        _tryCreate(p, makeRules(), noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidName.selector, 0));
        p.goalName = _bytes(41);
        _tryCreate(p, makeRules(), noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidName.selector, 41));
    }

    function test_CreateFund_RevertsOnMemberCountBounds() public {
        GroupFund.CreateParams memory p = defaultParams();
        p.maxMembers = 1;
        _tryCreate(p, makeRules(), noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidMemberCount.selector, 1));
        p.maxMembers = 0;
        _tryCreate(p, makeRules(), noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidMemberCount.selector, 0));
        p.maxMembers = 11;
        _tryCreate(p, makeRules(), noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidMemberCount.selector, 11));
    }

    function test_CreateFund_RevertsOnFineCapAboveMax() public {
        GroupFund.CreateParams memory p = defaultParams();
        p.fineCap = gf.MAX_FINE_CAP() + 1;
        _tryCreate(p, makeRules(), noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidFineRange.selector));
    }

    function test_CreateFund_RevertsOnRuleCount() public {
        GroupFund.RuleInput[] memory none = new GroupFund.RuleInput[](0);
        _tryCreate(defaultParams(), none, noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidRuleCount.selector, 0));
        GroupFund.RuleInput[] memory many = new GroupFund.RuleInput[](21);
        for (uint256 i; i < 21; ++i) many[i] = GroupFund.RuleInput("r", "d", 1, 2);
        _tryCreate(defaultParams(), many, noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidRuleCount.selector, 21));
    }

    function test_CreateFund_RevertsOnRuleTextAndRange() public {
        GroupFund.RuleInput[] memory r = new GroupFund.RuleInput[](1);
        r[0] = GroupFund.RuleInput("", "d", 1, 2);
        _tryCreate(defaultParams(), r, noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidName.selector, 0));
        r[0] = GroupFund.RuleInput(_bytes(41), "d", 1, 2);
        _tryCreate(defaultParams(), r, noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidName.selector, 41));
        r[0] = GroupFund.RuleInput("n", _bytes(141), 1, 2);
        _tryCreate(defaultParams(), r, noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.TextTooLong.selector, 141));
        r[0] = GroupFund.RuleInput("n", "d", uint128(11 * U), uint128(11 * U)); // above fineCap (10 USDC)
        _tryCreate(defaultParams(), r, noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidFineRange.selector));
        r[0] = GroupFund.RuleInput("n", "d", 3, 2); // min > max
        _tryCreate(defaultParams(), r, noInvitees(), 10 * U, abi.encodeWithSelector(GroupFund.InvalidFineRange.selector));
    }

    function test_CreateFund_RevertsOnBadInvitees() public {
        address[] memory zero = addrs1(address(0));
        _tryCreate(defaultParams(), makeRules(), zero, 10 * U, abi.encodeWithSelector(GroupFund.ZeroAddress.selector));
        _tryCreate(defaultParams(), makeRules(), addrs1(alice), 10 * U, abi.encodeWithSelector(GroupFund.DuplicateInvitee.selector));
        address[] memory dup = new address[](2);
        dup[0] = bob;
        dup[1] = bob;
        _tryCreate(defaultParams(), makeRules(), dup, 10 * U, abi.encodeWithSelector(GroupFund.DuplicateInvitee.selector));
        address[] memory tooMany = new address[](11);
        for (uint256 i; i < 11; ++i) tooMany[i] = address(uint160(0x1000 + i));
        _tryCreate(defaultParams(), makeRules(), tooMany, 10 * U, abi.encodeWithSelector(GroupFund.InvalidMemberCount.selector, 11));
    }

    function test_CreateFund_EnforcesMinDeposit() public {
        _tryCreate(defaultParams(), makeRules(), noInvitees(), 9 * U, abi.encodeWithSelector(GroupFund.MinimumDeposit.selector, 9 * U, 10 * U));
        _tryCreate(defaultParams(), makeRules(), noInvitees(), 0, abi.encodeWithSelector(GroupFund.MinimumDeposit.selector, 0, 10 * U));
    }

    // ------------------------------------------------------------------ join (invited)
    function test_Join_InvitedMemberJoinsAndInviteIsConsumed() public {
        uint256 id = createFund(alice, defaultParams(), makeRules(), addrs1(bob), 10 * U);
        bytes32 h = rulesHash(id);
        vm.expectEmit(true, true, false, true, address(gf));
        emit GroupFund.MemberJoined(id, bob, h, uint128(10 * U));
        vm.prank(bob);
        gf.join(id, h, 10 * U);
        assertTrue(mem(id, bob).joined);
        assertEq(mem(id, bob).deposit, 10 * U);
        assertEq(fv(id).memberCount, 2);
        assertEq(fv(id).totalDeposits, 20 * U);
        // after leaving and waiting out the cooldown, the one-shot invite is gone
        warpDays(1);
        leaveAs(id, bob);
        warpDays(7);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotInvited.selector, id));
        gf.join(id, h, 10 * U);
    }

    function test_Join_RevertsWhenNotInvited() public {
        uint256 id = newFund();
        bytes32 h = rulesHash(id);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotInvited.selector, id));
        gf.join(id, h, 10 * U);
    }

    function test_Join_RevertsOnStaleRulesHashMinDepositAndAlreadyMember() public {
        uint256 id = createFund(alice, defaultParams(), makeRules(), addrs1(bob), 10 * U);
        bytes32 h = rulesHash(id);
        vm.startPrank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RulesChanged.selector, id));
        gf.join(id, bytes32(uint256(1)), 10 * U);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.MinimumDeposit.selector, 9 * U, 10 * U));
        gf.join(id, h, 9 * U);
        gf.join(id, h, 10 * U);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.AlreadyMember.selector, id, bob));
        gf.joinWithCode(id, CODE, h, 10 * U);
        vm.stopPrank();
    }

    function test_Join_RevertsOnClosedOrMissingFund() public {
        uint256 id = createFund(alice, defaultParams(), makeRules(), addrs1(bob), 10 * U);
        bytes32 h = rulesHash(id);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotFound.selector, 99));
        gf.join(99, h, 10 * U);
        closeAs(id, alice);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.WrongStatus.selector, id, 1));
        gf.join(id, h, 10 * U);
    }

    // ------------------------------------------------------------------ joinWithCode / setInviteCode
    function test_JoinWithCode_AnyoneWithCodeJoins() public {
        uint256 id = newFund();
        joinCode(id, carol, 12 * U);
        assertTrue(mem(id, carol).joined);
        assertEq(mem(id, carol).deposit, 12 * U);
    }

    function test_JoinWithCode_WrongOrUnsetCodeReverts() public {
        uint256 id = newFund();
        bytes32 h = rulesHash(id);
        vm.prank(bob);
        vm.expectRevert(GroupFund.InvalidInviteCode.selector);
        gf.joinWithCode(id, "wrong", h, 10 * U);
        vm.prank(alice);
        gf.setInviteCode(id, bytes32(0));
        vm.prank(bob);
        vm.expectRevert(GroupFund.InvalidInviteCode.selector);
        gf.joinWithCode(id, CODE, h, 10 * U);
        vm.prank(bob);
        vm.expectRevert(GroupFund.InvalidInviteCode.selector);
        gf.joinWithCode(id, "", h, 10 * U); // empty code must not match a cleared hash
    }

    function test_JoinWithCode_StaleHashAndMinimumDepositRevert() public {
        uint256 id = newFund();
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RulesChanged.selector, id));
        gf.joinWithCode(id, CODE, bytes32(uint256(7)), 10 * U);
        bytes32 h = rulesHash(id);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.MinimumDeposit.selector, 1, 10 * U));
        gf.joinWithCode(id, CODE, h, 1);
    }

    function test_SetInviteCode_RotatesCodeAndEmits() public {
        uint256 id = newFund();
        bytes32 newHash = keccak256("fresh");
        vm.expectEmit(true, false, false, true, address(gf));
        emit GroupFund.InviteCodeChanged(id, newHash);
        vm.prank(alice);
        gf.setInviteCode(id, newHash);
        assertEq(fv(id).inviteHash, newHash);
        bytes32 h = rulesHash(id);
        vm.prank(bob);
        vm.expectRevert(GroupFund.InvalidInviteCode.selector);
        gf.joinWithCode(id, CODE, h, 10 * U); // old code revoked
        vm.prank(bob);
        gf.joinWithCode(id, "fresh", h, 10 * U);
        assertTrue(mem(id, bob).joined);
    }

    function test_SetInviteCode_OnlyAdminAndOnlyWithRoom() public {
        GroupFund.CreateParams memory p = defaultParams();
        p.maxMembers = 2;
        uint256 id = createFund(alice, p, makeRules(), noInvitees(), 10 * U);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.NotAdmin.selector, id));
        gf.setInviteCode(id, keccak256("x"));
        joinCode(id, bob, 10 * U);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidMemberCount.selector, 2));
        gf.setInviteCode(id, keccak256("x")); // full fund: cannot open a new code
        vm.prank(alice);
        gf.setInviteCode(id, bytes32(0)); // but clearing is always allowed
        assertEq(fv(id).inviteHash, bytes32(0));
    }

    function test_Join_RevertsWhenFund_IsFull() public {
        GroupFund.CreateParams memory p = defaultParams();
        p.maxMembers = 2;
        uint256 id = createFund(alice, p, makeRules(), noInvitees(), 10 * U);
        joinCode(id, bob, 10 * U);
        bytes32 h = rulesHash(id);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.InvalidMemberCount.selector, 2));
        gf.joinWithCode(id, CODE, h, 10 * U);
    }

    function test_Join_ZeroDepositAllowedWhenMinDepositZero() public {
        GroupFund.CreateParams memory p = defaultParams();
        p.minDeposit = 0;
        uint256 id = createFund(alice, p, makeRules(), noInvitees(), 10 * U);
        joinCode(id, bob, 0);
        assertTrue(mem(id, bob).joined);
        assertEq(mem(id, bob).deposit, 0);
        assertEq(fv(id).memberCount, 2);
    }

    // ------------------------------------------------------------------ rejoin cooldown
    function test_Join_RejoinCooldownIsSevenDaysFromLeave() public {
        uint256 id = newFund();
        joinCode(id, bob, 10 * U);
        warpDays(1);
        leaveAs(id, bob);
        uint64 retryAt = uint64(block.timestamp + 7 days);
        bytes32 h = rulesHash(id);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RejoinCooldown.selector, id, retryAt));
        gf.joinWithCode(id, CODE, h, 10 * U);
        vm.warp(retryAt - 1);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GroupFund.RejoinCooldown.selector, id, retryAt));
        gf.joinWithCode(id, CODE, h, 10 * U);
        vm.warp(retryAt);
        joinCode(id, bob, 10 * U);
        GroupFund.Member memory m = mem(id, bob);
        assertTrue(m.joined);
        assertEq(m.deposit, 10 * U);
        assertEq(m.joinedAt, retryAt);
        assertEq(m.vestFrom, retryAt);
    }
}
