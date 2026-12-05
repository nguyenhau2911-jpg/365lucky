# GroupFund: design doc

## 1. Metadata

- **Status:** Draft, waiting for the requester's confirmation.
- **Authors:** Arc Studio.
- **Target chain:** Arc Testnet (chain id 5042002). USDC (6 decimals) is the only token.
- **Language / toolchain:** Solidity ^0.8.20, compiled with 0.8.28 (optimizer 200 runs, no `via_ir`), EVM `cancun`, Foundry. OpenZeppelin 5.6.1 (+ upgradeable 5.6.1).
- **Milestone:** testnet only. Not for real funds.
- **Review tracker:**
  - [ ] Design (this doc, confirmed by the requester)
  - [ ] Security (automated review, up to 3 rounds, plus static analysis)
  - [ ] Ops (monitoring list in section 22)
  - [ ] Data / Compliance: N/A (testnet; no personal data stored onchain apart from wallet addresses and short free-text notes)

## 2. Action items (living)

- None yet. Filled in after each review round.

## 3. Goals / Non-goals

**Goals**
- A group of 2 to 10 friends keeps one shared USDC fund (trips, meals). Anyone can deposit.
- The group writes house rules (late, no-show, "has a partner"...), each with a fine range. Members agree to the rules onchain before joining.
- A member reports a breach; the other members vote; if a majority confirms, the accused spins a **wheel of fate** whose result is chosen by the contract (commit / finalize with a block hash). The fine goes into the shared pool.
- Fines are taken from the accused's own deposit; any shortfall becomes a recorded **fine debt**.
- Spending the fund and changing the rules both need a majority vote.
- Fun leaderboards (who was fined most, per rule totals, spin history) are computed from events and views.

**Non-goals**
- No real-money use. A block hash is not a secure random source; fines are capped to small amounts (see 10 and 15).
- No private votes, no reputation system, no fiat rails, no cross-chain.
- No rescue of tokens sent straight to the contract (unrecoverable, stated in the header).
- No change of the fine cap, member limit or minimum deposit after creation (a new fund is the migration path).

## 4. Requirements

**Functional**
1. `createFund` registers the creator as admin and first member, with rules, caps and invitees.
2. A member joins only after proving they saw the **current rules** (`rulesHash`), by invitation or by invite code, and depositing at least `minDeposit`.
3. Rules change only by a majority vote of members.
4. Deposits of any size by members; a deposit first repays the depositor's fine debt.
5. Any member reports another member for a rule with a note up to 140 bytes. Other members (not the accused) vote within 48 hours. More than half of the eligible voters decide. The accused may confess.
6. A confirmed case lets the accused commit a spin. Anyone finalizes it with the block hash. After 72 hours without a spin, any member may commit it.
7. A fine is applied from the accused's deposit; the unpaid part is debt. Fines stay in the fund's `pool`.
8. A member with debt cannot propose or vote on spending and cannot leave.
9. Spending: proposal (amount, recipient, reason), majority vote, then execute. The pool pays first; any remainder is taken pro rata from all deposits.
10. A member may leave (refund of deposit minus debt) when they have no open case. The admin may kick a member or close the fund without a vote; both only refund people their own money (see 16).
11. Events for every state change.

**Security (testable assertions)**
- S1. Only members call member functions; only the admin calls admin functions; only the owner schedules upgrades.
- S2. A vote counts once per voter per item; the accused never votes on their own case.
- S3. No fine exceeds the case's snapshot `maxFine`, the fund's `fineCap`, or the absolute `MAX_FINE_CAP`.
- S4. The USDC balance of the proxy is always at least the sum over all funds of `pool + totalDeposits`.
- S5. `sum(member.deposit) == totalDeposits` for every fund, after every call.
- S6. Spin outcome depends only on chain data fixed after the commit, never on a value chosen by the frontend.
- S7. An upgrade can only install the scheduled implementation, after the 2-day delay.
- S8. Every state-changing function that moves USDC is `nonReentrant` and follows checks-effects-interactions.

## 5. Terminology and actors

- **Fund**: one group. **Pool**: the shared money (collected fines). **Deposit**: a member's own refundable share.
- **Rule**: name, description, fine range (min to max, USDC). **Case**: a reported breach. **Spin**: the wheel step that picks the fine. **Debt**: a fine not yet covered by the member's deposit.
- **Majority**: `eligible / 2 + 1` votes in favour, where `eligible` is a snapshot taken when the vote starts.

| Actor | On/off-chain | Trust | Can do |
| --- | --- | --- | --- |
| Owner (upgrade authority) | onchain | trusted, high blast radius | schedule / cancel an upgrade, transfer ownership (two-step) |
| Fund admin (creator) | onchain | semi-trusted | invite, set / revoke invite code, kick a member, close the fund, nominate a new admin |
| Member | onchain | semi-trusted | deposit, report, vote, spin, propose spending / rule changes, leave |
| Accused member | onchain | untrusted (adversarial) | confess, commit their own spin |
| Anyone | onchain | untrusted | finalize a spin, close an expired vote, read |
| Frontend | off-chain | untrusted for results | animates; shows what the contract chose |

## 6. Language / runtime

Solidity ^0.8.20 (checked arithmetic), compiled by 0.8.28 as configured in the project. `cancun` EVM. `blockhash` is available for the last 256 blocks only. Base contracts: OpenZeppelin `Initializable`, `Ownable2StepUpgradeable`, `UUPSUpgradeable`, the namespaced `ReentrancyGuard`, `SafeERC20`. Same pattern as the existing `SharedSavings` contract in this project.

## 7. Transaction and execution model

Every function is atomic. External calls exist only in USDC transfers (`safeTransferFrom` on deposit and join, `safeTransfer` on refunds and spending). All of them come last, after state is written, inside `nonReentrant`. Voting functions that apply a result (a rule change, a confirmed case) do not move USDC. The loops are bounded: members at most 10, rules at most 20.

## 8. Chain standards and interfaces

ERC-20 (USDC) only. ERC-1967 proxy with UUPS (ERC-1822). Storage uses ERC-7201 namespaces. No EIP-712 or permit: approvals are ordinary `approve` transactions.

## 9. Architecture overview

```mermaid
sequenceDiagram
  participant A as Accused
  participant M as Other members
  participant C as GroupFund
  participant X as Anyone
  M->>C: reportViolation(fund, accused, rule, note)
  M->>C: voteCase(yes) until majority (48h)
  C-->>A: case Confirmed
  A->>C: commitSpin  (stores commitBlock)
  X->>C: finalizeSpin  (uses blockhash(commitBlock + 1))
  C->>C: outcome = hash % slots, fine from deposit, rest as debt, fine into pool
```

**Flow of funds**

| Step | Who moves what | Invariant |
| --- | --- | --- |
| join / deposit | member to proxy, `amount` (debt repaid first into pool, remainder into `deposit`) | proxy balance rises by `amount`; `deposit + pool` rise by `amount` |
| fine applied | from `deposit` to `pool` (no transfer) | `totalDeposits + pool` unchanged |
| spend executed | proxy to recipient; pool first, then deposits pro rata | `pool + totalDeposits` falls by `amount` |
| leave / kick | proxy to member, `deposit - paid debt` | totals fall by the payout |
| close, then claim | proxy to member, `deposit + pool share` | totals fall by the payout |

Resting-state invariant: `USDC.balanceOf(proxy) >= sum over funds of (pool + totalDeposits)`. It can be greater only because of direct transfers (unrecoverable).

Dependencies: Arc Testnet USDC at `0x3600000000000000000000000000000000000000` (issuer can block addresses, see 15); `blockhash` semantics of Arc Testnet; `block.timestamp` for 48 h / 72 h / 7 d windows (tolerance: minutes).

## 10. Contract design

**Roles**: Owner (upgrades only; `Ownable2Step`, `renounceOwnership` reverts). Fund admin (per fund). Member (per fund).

**Storage** (one ERC-7201 struct `Layout`, slot documented in source, append-only):
- `Layout`: `usdc`, `fundCount`, `funds`, `fundsOf` (address to ids) plus index map for O(1) removal, `pendingImplementation`, `upgradeReadyAt`.
- `Fund`: `name`, `goalName` (each 1 to 40 bytes), `goalAmount`, `admin`, `pendingAdmin`, `status` (Open/Closed), `maxMembers` (2 to 10), `allowWaive`, `minDeposit`, `fineCap` (at most `MAX_FINE_CAP`), `inviteHash`, `pool`, `totalDeposits`, `rulesVersion`, `rulesHash`, `createdAt`, `members[]`, `member` map, `invited` map, `rules[]`, and counters + maps for rule proposals, cases and spends.
- `Member`: `joined`, `deposit`, `contributed`, `debt`, `finesPaid`, `fineCount`, `openCases`, `joinedAt`.
- `Rule`: `name` (1 to 40 B), `description` (0 to 140 B), `minFine`, `maxFine`, `active`, `totalFined`, `timesFined`.
- `Case`: `accused`, `reporter`, `ruleId`, `note` (0 to 140 B), snapshot of `minFine`, `maxFine`, `allowWaive`, `createdAt`, `votingEnds`, `confirmedAt`, `yes`, `no`, `needed`, `eligible`, `status` (Voting, Confirmed, Rejected, Spinning, Fined), `commitBlock`, `outcome`, `fine`, voted map.
- `RuleProposal` and `Spend`: proposer, payload, `createdAt`, `expiresAt` (7 days), `yes`, `no`, `needed`, `status`, voted map.
- Layout rule for upgrades: never reorder or remove a field; add new fields only at the end of `Layout`, `Fund`, or by a new namespace.
- Absolute limits: `MAX_MEMBERS = 10`, `MAX_RULES = 20`, `MAX_FINE_CAP = 100 USDC`, `SLOTS = 8` (+1 waive slot), `CASE_VOTE_WINDOW = 48 h`, `SPIN_GRACE = 72 h`, `PROPOSAL_WINDOW = 7 d`, `UPGRADE_DELAY = 2 d`.

**Write functions** (caller / state changed / main reverts)

| Function | Caller | What it does | Main reverts |
| --- | --- | --- | --- |
| `createFund(params, rules[], invitees[], deposit)` | anyone | new fund; caller becomes admin and first member; deposit at least `minDeposit` | bad sizes, fine range above cap, duplicate invitee, no rules |
| `invite(id, addr)` / `setInviteCode(id, hash)` | admin | allow a specific address / set or revoke (zero) the code hash | not admin, closed, full |
| `join(id, rulesHash, amount)` | invitee | records agreement, deposit at least `minDeposit` | not invited, rules changed (`RulesChanged`), full |
| `joinWithCode(id, code, rulesHash, amount)` | anyone | same, when `keccak256(code) == inviteHash` | wrong code |
| `deposit(id, amount)` | member | repays debt first, then adds to `deposit` | not member, zero |
| `leave(id)` | member (not admin) | refund `deposit - debt`; debt paid into pool | open case, debt above deposit |
| `kick(id, member)` / `closeFund(id)` / `claimAfterClose(id)` | admin / admin / member | refunds only; close freezes the fund, claim pays deposit plus pro-rata pool | not admin, wrong status |
| `nominateAdmin` / `acceptAdmin` | admin / nominee | two-step admin change | not member |
| `proposeRule(id, kind, ruleId, ...)` / `voteRule(id, pid, yes)` | member | add / edit / remove a rule; applies automatically when the majority is reached, rejects when it can no longer be reached or at expiry | bad range, vote twice |
| `reportViolation(id, accused, ruleId, note)` | member | opens a case (snapshots fine range); reporter's vote counts as yes | self-report, inactive rule, accused not member |
| `voteCase(id, cid, yes)` | member except accused | one vote; confirms or rejects when decisive | vote twice, expired |
| `confess(id, cid)` | accused | confirms the case | not accused |
| `closeExpiredCase(id, cid)` | anyone | rejects an unconfirmed case after 48 h | too early |
| `commitSpin(id, cid)` | accused; any member after 72 h | stores `commitBlock = block.number`, status Spinning | not confirmed, not allowed yet |
| `finalizeSpin(id, cid)` | anyone | picks the outcome, applies the fine | too early (`block.number < commitBlock + 2`) |
| `proposeSpend` / `voteSpend` / `executeSpend` / `cancelSpend` | member without debt (propose, vote), member (execute), proposer (cancel) | spending flow | debt, amount above fund, expired, not enough yes |
| `scheduleUpgrade` / `cancelUpgrade` | owner | 2-day timelock for `upgradeToAndCall` | not owner |

**Read functions**: `getFund`, `getMember`, `getRules`, `getCase`, `getCases(offset, limit)`, `getRuleProposals`, `getSpends`, `slotAmounts(id, cid)` (the 8 or 9 wheel values the frontend draws), `fundsOfPage(user, offset, limit)`, `fundCount`, `pendingUpgrade`.

**Spin pseudocode**
```
commitSpin: require status == Confirmed; require msg.sender == accused or (isMember and now >= confirmedAt + 72h)
            commitBlock = block.number; status = Spinning
finalizeSpin: require status == Spinning and block.number >= commitBlock + 2
              h = block.number - (commitBlock + 1) <= 256 ? blockhash(commitBlock + 1) : blockhash(block.number - 1)
              outcome = uint256(keccak256(abi.encode(h, fundId, caseId, accused))) % (SLOTS + (allowWaive ? 1 : 0))
              fine = outcome == SLOTS ? 0 : min + (max - min) * outcome / (SLOTS - 1)
              apply: paid = min(fine, deposit); deposit -= paid; totalDeposits -= paid; pool += paid; debt += fine - paid
              status = Fined; openCases -= 1
```

**Events**: `FundCreated`, `MemberInvited`, `InviteCodeChanged`, `MemberJoined` (with `rulesHash`), `Deposited`, `DebtRepaid`, `MemberLeft`, `MemberKicked`, `FundClosed`, `Claimed`, `AdminNominated`, `AdminChanged`, `RuleProposed`, `RuleVoted`, `RuleApplied`, `RuleRejected`, `CaseReported`, `CaseVoted`, `CaseConfirmed`, `CaseRejected`, `SpinCommitted`, `SpinFinalized(outcome, fine)`, `FineApplied(paid, debtAdded)`, `SpendProposed`, `SpendVoted`, `SpendExecuted`, `SpendCancelled`, `UpgradeScheduled`, `UpgradeCancelled`. IDs and actors are indexed.

## 11. Specification tables

N/A: no baseline external specification (this is an application contract).

## 12. Deployment and initialization

Constructor calls `_disableInitializers()`. `initialize(usdc, owner)` runs through the proxy constructor. Two deployments: the implementation, then `GroupFundProxy` (an `ERC1967Proxy` wrapper) with the encoded `initialize` call. Owner at genesis: the platform deployer wallet on testnet (default); the requester can give another address. The proxy address is the one the app uses.

## 13. Upgradeability

UUPS. `_authorizeUpgrade` is `onlyOwner` **and** requires the implementation to have been scheduled at least `UPGRADE_DELAY` (2 days) earlier. Storage rule in section 10. Members get notice through `UpgradeScheduled`. The delay does not protect a group that cannot react in 2 days.

## 14. Key management and signing

No off-chain signatures. The owner key controls upgrades only; a multisig is recommended before any real funds.

## 15. Security considerations

| Vulnerability | Applicable? | Mitigation |
| --- | --- | --- |
| Reentrancy | Yes, USDC transfers | CEI order and `nonReentrant` on every function that moves USDC |
| Access control | Yes | Member checks on every member function; admin and owner checks; accused excluded from voting |
| Integer overflow | Checked arithmetic | No `unchecked`; amounts stored as `uint128` with explicit overflow reverts |
| Unchecked external call | Yes | `SafeERC20`; deposits credit the balance actually received |
| Fee-on-transfer / rebasing | Possible | Balance-delta check on every pull |
| Signature replay | N/A | No signatures |
| Front-running / MEV | Yes | Invite codes are secrets until used (a watcher could take the seat); spin commit happens before the block that decides it |
| Oracle / flash loan | N/A | No price source |
| Denial of service | Yes | Bounded loops (10 members, 20 rules); pagination on views; pull payouts |
| Delegatecall / proxy | Yes | UUPS, locked implementation, ERC-7201 layout, timelocked upgrades |
| Timestamp dependence | Yes | Used only for 48 h / 72 h / 7 d windows, minute-level tolerance |
| Approval persistence | Yes | The app approves exactly the amount for each deposit |
| Centralization | Yes | Owner can upgrade after 2 days; admin can kick or close. See section 16 |
| **Weak randomness (`blockhash`)** | **Yes, accepted** | See below |
| USDC issuer can block the proxy | Yes | Documented; freezes every fund at once |
| Griefing by spam reports | Yes | A report costs the reporter nothing but a vote can reject it; accused can confess or ignore; rejected cases carry no penalty |

**Randomness note (required by the requester).** `blockhash(commitBlock + 1)` is unknown when the accused commits, but a block producer can influence it, and after 256 blocks `blockhash` is unavailable so a late finalizer gets a fallback hash they can time. It is acceptable only for small amounts: `MAX_FINE_CAP = 100 USDC` is enforced in the contract. Anyone can finalize, and the frontend of every connected member tries to finalize within a few blocks, so the fallback is rare. Not a VRF; Arc has none.

## 16. Trust model and threat analysis

| Privileged actor | Worst case if compromised | Mitigation | Detection |
| --- | --- | --- | --- |
| Owner | Upgrade to a malicious implementation and take every fund after 2 days | Timelock, two-step transfer, no renounce, multisig advised | `UpgradeScheduled` event, monitoring |
| Fund admin | Kick members or close the fund. **Cannot** take anyone's money: kick and close only refund each person their own deposit (debt first), and close shares the pool pro rata | Refund-only design; the admin cannot vote extra or spend | `MemberKicked`, `FundClosed` events |
| Majority of members | Spend the fund; change rules to fine a minority | Inherent to a majority group; fines are capped | proposal events |
| Accused | Delay the spin up to 72 h | Any member can commit after 72 h | `CaseConfirmed` without `SpinCommitted` |
| Block producer | Bias a spin within the cap | Low cap; testnet only | outlier outcomes |

## 17. Emergency response and circuit breakers

No pause (a pause would let one key freeze everyone). Escape routes: members can always leave when they have no open case; the admin can close the fund so everyone claims; spending needs a majority. If a bug is found, the owner schedules a fix (2-day notice) and members can leave or claim in the meantime. Tokens sent directly to the proxy are not recoverable (no rescue function, to avoid a path that moves user funds).

## 18. Failure scenarios

- **Recipient or USDC transfer reverts on spend:** the whole `executeSpend` reverts; the proposal stays pending; balances unchanged.
- **Accused has no deposit left when fined:** the fine becomes debt; they cannot leave, propose or vote on spending until they deposit enough.
- **Nobody finalizes within 256 blocks:** the fallback hash is used; documented as weaker.
- **A member leaves while a vote they could have joined is open:** thresholds are snapshots, so the vote still resolves.
- **Accused is kicked before the spin:** the fine is applied to an empty deposit and recorded as a skipped case; no loop can get stuck.

## 19. Priorities and tradeoffs

| Decision | Tradeoff | Rationale / rejected alternatives |
| --- | --- | --- |
| Upgradeable with a 2-day timelock (chosen by requester) | Owner holds large power | Immutable was offered and not chosen; the timelock gives notice |
| Majority is more than half of eligible voters | One vote can decide in small groups | 2/3 offered, not chosen |
| Pool pays first, then deposits pro rata | Slightly more bookkeeping | Pure pro rata offered, not chosen |
| Admin can kick and close without a vote (chosen) | Admin has strong group powers | Safe because it only refunds; vote-based version offered, not chosen |
| `blockhash` randomness | Weak against producers | Small cap on fines; commit/finalize as the requester specified |
| One contract for many funds | Shared USDC balance and shared blast radius | A factory per fund costs gas and complicates the app |

## 20. Testing strategy

Foundry unit tests for every function and revert, fuzz tests for the accounting, and invariants: S4 and S5, no fine above the cap, one vote per voter. Dedicated tests: majority maths for 2 to 10 members, early reject, expiry, confess, debt blocks spending votes and leaving, pro-rata spending with rounding, close and claim, spin with `vm.setBlockhash` (normal and fallback paths), upgrade timelock and layout preservation with a V2 mock, re-entrancy with a malicious token. Static analysis with Slither. Command: `forge test`; gates: all pass, Slither has no unaddressed Medium or above.

## 21. Third-party libraries

| Library | Version | Already a dependency? | Why |
| --- | --- | --- | --- |
| `@openzeppelin/contracts` | 5.6.1 | yes | ERC-20, SafeERC20, UUPS, proxy |
| `@openzeppelin/contracts-upgradeable` | 5.6.1 | yes (added for SharedSavings) | Ownable2Step, Initializable |

## 22. Monitoring and alerting

| Event | Threshold | Severity |
| --- | --- | --- |
| `UpgradeScheduled` | any | High: members should review |
| `FundClosed`, `MemberKicked` | any | Medium |
| `SpendExecuted` above 50% of a fund | any | Medium |
| `CaseConfirmed` with no `SpinCommitted` after 72 h | any | Low |

## 23. Stakeholders

Requester (product), Arc Studio automated review (security), group admins (operations).

## 24. Message encoding

N/A (no cross-chain messages).

## 25. Types and enums

`FundStatus {Open, Closed}`, `RuleKind {Add, Edit, Remove}`, `ProposalStatus {Pending, Applied, Rejected}`, `CaseStatus {Voting, Confirmed, Rejected, Spinning, Fined}`, `SpendStatus {Pending, Executed, Rejected, Cancelled}`.

## 26. Worked example

Fund of 4: Lan (admin), Minh, Hoa, Tuan, `fineCap` 5 USDC, rule "Đi muộn" 0.5 to 2 USDC. Minh reports Tuan ("trễ 30 phút"). Eligible voters = 3, majority = 2: Minh (auto yes) and Hoa vote yes, so the case is confirmed. Tuan commits a spin at block N. Anyone finalizes at block N+2 or later using `blockhash(N+1)`; slot 5 of 8 gives 1.5 USDC. It moves from Tuan's deposit (3 USDC) to the pool; his deposit is now 1.5 USDC, no debt.

## Changes after review and build (the code is the source of truth)

- Texts (fund name, goal, rule names and descriptions, case notes, spending reasons) live only in events. The contract keeps a hash of each rule text; `voteRule` re-supplies the text so the applied rule can be re-emitted.
- Membership epochs: any join, leave, kick or close makes pending spend and rule proposals stale; they can only be closed or cancelled.
- The pool is co-owned pro rata by deposits held at least 7 days (one settlement for leave, kick and closed-fund exits). Newer deposits forfeit their pool share when leaving.
- Reports: 7-day reporter and accused cooldown, unconfirmed cases block exit for at most 48 hours followed by a 3-day exit window, confirmed cases always block leaving and removal until the fine is applied.
- Spending votes count only members without debt. A member who left or was removed cannot rejoin for 7 days and cannot leave in the first day.
- Limits: 20 active rules and 40 rules ever created, 10 members, 100 USDC absolute fine cap.
- Admin transfer is one step to an existing member (accepted). Views removed to fit the size limit: `slotAmounts`, `isInvited`, `voteInfo`, `getMembers`, `claimAfterClose`, `invite`.
- The contract only fits the 24,576-byte limit when built with the `groupfund` profile in `foundry.toml` (24,462 bytes).

## Open decision before building

Owner / upgrade authority: default is the shared platform deployer wallet on testnet. If you want your own wallet to hold it, give the address before deployment.
