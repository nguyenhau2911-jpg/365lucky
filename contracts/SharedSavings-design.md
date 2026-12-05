# SharedSavings: design doc

## 1. Metadata

- **Status:** Draft (waiting for owner confirmation)
- **Authors:** Arc Studio
- **Target chain:** Arc Testnet (chain id 5042002). USDC (6 decimals) is the only token. Gas is also paid in USDC.
- **Language / toolchain:** Solidity 0.8.28, Foundry (`forge build`, `forge test`), Slither, EVM version Cancun (the project's locked config).
- **Milestone:** a "Ví chung" tab in 365 Lucky.
- **Review tracker**
  - [ ] Design review (this document)
  - [ ] Security review (two independent reviews of the final source)
  - [ ] Ops review: upgrade key custody, monitoring
  - Data and Compliance: N/A (testnet, no personal data onchain, only addresses)

## 2. Action items (living)

_Empty. Filled after each review round._

## 3. Goals / Non-goals

**Goals**
- Several people (2 to 5) save into one shared USDC wallet toward a named goal.
- Any member can deposit. Money leaves only when enough members approve (a threshold, for example 2 of 3).
- Members and the threshold can change later, but only with the same threshold of approvals.
- One deployed contract hosts many shared wallets ("vaults"), so creating a wallet costs one transaction and no deployment.
- The frontend reads everything it needs from view functions; event history is a convenience.

**Non-goals**
- No emergency pause. Members always exit through an approved proposal (owner decision).
- No fees, no yield, no other token than USDC, no ETH-style native transfers.
- No gasless or signature-based approvals (EIP-712 / Permit2 / EIP-1271): every approval is a transaction by the member. This keeps replay surface at zero.
- No timelock or multisig on the upgrade key in v1 (see section 17 and 18: this is the largest accepted risk).
- Goals are informational. Reaching the goal does not lock or release anything.

## 4. Requirements

**Functional**
- F1. Create a vault: name, goal name, goal amount (USDC), 2 to 5 distinct members, threshold between 2 and the member count. The creator must be a member.
- F2. A member deposits USDC. The vault balance and that member's lifetime contribution increase by the amount received.
- F3. A member proposes one of four actions: withdraw (amount, recipient, reason), add a member, remove a member, change the threshold. The proposer's approval counts automatically.
- F4. Another member approves, once per proposal.
- F5. A member executes a proposal once it has enough approvals from current members and has not expired (7 days after creation).
- F6. The proposer cancels a pending proposal.
- F7. Anyone can read vault data, members, contributions, proposals and their derived state: pending, ready (enough approvals), executed, cancelled, expired.

**Security (testable)**
- S1. No path moves a vault's USDC unless a withdraw proposal executed with approvals of at least the threshold, counted from members at execution time.
- S2. A non-member cannot deposit, propose, approve, execute or cancel.
- S3. A member approves each proposal at most once.
- S4. An executed or cancelled proposal can never run again. An expired proposal can never be approved or executed.
- S5. Sum of all vault balances is at most the contract's USDC balance, always.
- S6. Member count stays in 2..5 and threshold stays in 2..member count after every member change.
- S7. All state changing functions that move tokens are non-reentrant and follow checks-effects-interactions.
- S8. Only the owner can upgrade, and ownership moves in two steps.

## 5. Terminology and actors

- **Vault:** one shared wallet inside the contract (balance, members, threshold, proposals).
- **Member:** an address in a vault's member list.
- **Proposal:** a requested action with an expiry and a set of approvals.
- **Threshold:** the number of member approvals needed to execute.
- **Ready:** pending, not expired, and approvals from current members are at least the threshold.

| Actor | On/off chain | Trust | Can do |
| --- | --- | --- | --- |
| Member | Onchain address | Semi-trusted (a threshold of them together control the money by design) | Deposit, propose, approve, execute, cancel own proposal |
| Non-member | Onchain address | Untrusted | Read only; can create their own vault (becomes a member of it) |
| Owner (upgrade key) | Onchain address | Trusted, with very large power | Upgrade the implementation, transfer ownership (two step) |
| USDC token | Onchain contract | Trusted standard token | `transferFrom`, `transfer` |
| Frontend / RPC | Off chain | Untrusted for security | Reads and builds transactions |

## 6. Language / runtime

- Solidity 0.8.28 (checked arithmetic), Cancun EVM, locked by `foundry.toml`.
- Base contracts: OpenZeppelin Contracts and Contracts Upgradeable 5.6.1: `UUPSUpgradeable`, `Ownable2StepUpgradeable`, `ReentrancyGuardTransient` is not used (Cancun transient storage works, but the namespaced guard keeps one pattern); the upgradeable `ReentrancyGuardUpgradeable` is used instead. `SafeERC20` for all token calls.
- Preserved unchanged from OpenZeppelin: proxy mechanics, ownership transfer, upgrade authorization hook. Changed: nothing is forked.

## 7. Transaction and execution model

Every call is atomic. External calls happen at exactly two sites: `deposit` (`transferFrom` into the contract) and `execute` for a withdraw (`transfer` out). Both are `nonReentrant`. In `execute`, all state (status, balance) is written before the transfer (CEI). In `deposit` the contract measures the balance delta around `transferFrom` and credits only what arrived, then writes state.

## 8. Chain standards and interfaces

- ERC-20 (USDC) via `IERC20` + `SafeERC20`.
- ERC-1967 proxy + UUPS (ERC-1822) for upgrades.
- No signature standards are used.
- Role mapping: `owner` is the only role (upgrade + two step ownership). There is no pauser, blocklister or minter.

## 9. Architecture overview

```mermaid
sequenceDiagram
    participant A as Member A (proposer)
    participant B as Member B
    participant C as SharedSavings (proxy)
    participant U as USDC
    A->>C: propose(vault, Withdraw, to, amount, reason)
    C-->>A: ProposalCreated + ProposalApproved(A)
    B->>C: approve(vault, proposal)
    C-->>B: ProposalApproved(B)
    A->>C: execute(vault, proposal)
    C->>C: status=Executed, balance -= amount
    C->>U: transfer(to, amount)
    C-->>A: ProposalExecuted
```

**Flow of funds**

| Step | Who moves what | Invariant |
| --- | --- | --- |
| deposit | member USDC to the contract | vault balance and member contribution rise by the amount actually received; contract USDC balance rises by the same amount |
| propose / approve / cancel | nothing | no token moves |
| execute (withdraw) | contract USDC to the recipient | needs approvals from current members >= threshold; vault balance falls by the amount first; contract USDC balance falls by the same amount |
| execute (member change) | nothing | member count in 2..5, threshold in 2..member count |

Resting invariant: contract USDC balance equals the sum of vault balances (it can be higher only if someone sends USDC directly to the contract by mistake; that surplus is not owned by any vault and has no recovery path in v1, see section 17).

Dependencies: USDC at the Arc Testnet address (set once at initialization), the Arc chain's `block.timestamp`.

## 10. Contract design

### Roles

| Role | Holder | Permissions | Why |
| --- | --- | --- | --- |
| Owner | Single address, `Ownable2Step` | `upgradeToAndCall`, `transferOwnership` (pending until accepted) | The chosen upgrade path. Large power, see section 16 |
| Member (per vault) | 2 to 5 addresses | deposit, propose, approve, execute, cancel own | The product |

### Storage layout (EIP-7201 namespaced, so upgrades cannot collide)

Namespace id: `lucky365.storage.SharedSavings`.

```
struct Layout {
  IERC20 usdc;                                   // set once in initialize
  uint256 vaultCount;                            // ids start at 1
  mapping(uint256 => Vault) vaults;
  mapping(address => uint256[]) vaultsOf;        // vault ids a member belongs to (max 20 each)
}
struct Vault {
  string name;                                   // <= 40 bytes
  string goalName;                               // <= 40 bytes
  uint128 goalAmount;                            // USDC base units, > 0
  uint128 balance;                               // USDC held for this vault
  uint8 threshold;                               // 2..members.length
  address[] members;                             // 2..5, distinct, non-zero
  mapping(address => uint128) contributed;       // lifetime deposits per address
  uint256 proposalCount;                         // ids start at 1
  mapping(uint256 => Proposal) proposals;
}
struct Proposal {
  Kind kind;                                     // Withdraw, AddMember, RemoveMember, SetThreshold
  Status status;                                 // Pending, Executed, Cancelled
  address proposer;
  address target;                                // recipient (Withdraw) or member (Add/Remove)
  uint128 amount;                                // Withdraw amount, or the new threshold for SetThreshold
  uint64 createdAt;
  uint64 expiresAt;                              // createdAt + 7 days
  string reason;                                 // <= 140 bytes
  mapping(address => bool) approvedBy;           // one approval per member
}
```

**Layout compatibility rule for upgrades:** never reorder, remove or change the type of an existing field in `Layout`, `Vault` or `Proposal`; only append new fields at the end of a struct, or add a new namespace. Struct fields that sit inside mappings (`Vault`, `Proposal`) are append-only. A storage-layout check (`forge inspect storageLayout` diff) is part of every upgrade review.

### Modifiers and internal guards

| Name | Guard |
| --- | --- |
| `onlyMember(vaultId)` | caller is in `vault.members` (loop over at most 5) |
| `nonReentrant` | OpenZeppelin upgradeable reentrancy guard on `deposit` and `execute` |
| `onlyOwner` | OpenZeppelin, on upgrades only |

### Functions (write)

| Signature | Caller | State mutated | Events | Reverts |
| --- | --- | --- | --- | --- |
| `initialize(address usdc, address owner)` | once, via proxy | usdc, owner | `OwnershipTransferred` | zero address, already initialized |
| `createVault(string name, string goalName, uint128 goalAmount, address[] members, uint8 threshold)` | anyone who is in `members` | new vault, `vaultsOf` | `VaultCreated`, `MemberAdded` per member | names empty or too long, goal 0, members not 2..5, duplicate or zero member, caller not a member, threshold not in 2..n, a member already in 20 vaults |
| `deposit(uint256 vaultId, uint256 amount)` | member | balance, contributed | `Deposited` | not a member, amount 0, received amount 0, overflow |
| `propose(uint256 vaultId, Kind kind, address target, uint128 amount, string reason)` | member | new proposal, proposer approval | `ProposalCreated`, `ProposalApproved` | not a member, reason too long, invalid arguments for the kind (zero target, amount 0, remove a non-member, add an existing member or into a full vault, threshold outside bounds after the change) |
| `approve(uint256 vaultId, uint256 proposalId)` | member | `approvedBy`, approval count | `ProposalApproved` | not a member, not pending, expired, already approved |
| `execute(uint256 vaultId, uint256 proposalId)` | member | status, then balance or member list or threshold | `ProposalExecuted` and, for member changes, `MemberAdded` / `MemberRemoved` / `ThresholdChanged` | not a member, not pending, expired, approvals from current members below threshold, withdraw above balance, member change now invalid |
| `cancel(uint256 vaultId, uint256 proposalId)` | the proposer | status | `ProposalCancelled` | not the proposer, not pending |
| `upgradeToAndCall(address impl, bytes data)` | owner | implementation | `Upgraded` | not owner, not a UUPS implementation |
| `transferOwnership` / `acceptOwnership` | owner / pending owner | pending owner, owner | `OwnershipTransferStarted`, `OwnershipTransferred` | standard |

`execute` pseudocode (withdraw):

```
require(isMember(vault, msg.sender)); p = vault.proposals[id]
require(p.status == Pending && block.timestamp <= p.expiresAt)
require(currentApprovals(vault, p) >= vault.threshold)   // counts only current members
p.status = Executed                                      // effects first
vault.balance -= p.amount                                // reverts if p.amount > balance
emit ProposalExecuted(...)
usdc.safeTransfer(p.target, p.amount)                    // interaction last, nonReentrant
```

Member change effects re-check the bounds at execution time (the vault may have changed since the proposal was made).

### Functions (read)

`getVault(id)` (name, goal, goalAmount, balance, threshold, members, contributions per member), `getProposal(vaultId, id)` (all fields, approval count from current members, who approved, derived state), `getProposals(vaultId, offset, limit)` (paged, limit capped at 50), `vaultsOf(address)`, `vaultCount()`, `usdc()`, `owner()`.

Derived state: Cancelled and Executed come from `status`; for Pending, expired if `block.timestamp > expiresAt`, otherwise Ready if approvals >= threshold, otherwise Waiting.

### Events (monitoring contract)

| Name | Params (indexed first) | Emitted when |
| --- | --- | --- |
| `VaultCreated` | `vaultId`, `creator`, name, goalAmount, threshold | vault created |
| `MemberAdded` / `MemberRemoved` | `vaultId`, `member` | at creation (added) and when a member proposal executes |
| `ThresholdChanged` | `vaultId`, oldThreshold, newThreshold | a threshold proposal executes |
| `Deposited` | `vaultId`, `member`, amount, newBalance | deposit |
| `ProposalCreated` | `vaultId`, `proposalId`, `proposer`, kind, target, amount, reason, expiresAt | propose |
| `ProposalApproved` | `vaultId`, `proposalId`, `member`, approvals | propose (proposer) and approve |
| `ProposalExecuted` | `vaultId`, `proposalId`, `executor` | execute |
| `ProposalCancelled` | `vaultId`, `proposalId`, `proposer` | cancel |
| `Upgraded` / ownership events | OpenZeppelin standard | upgrade and ownership changes |

## 11. Specification tables

N/A: no baseline token spec is implemented (this is an application contract, not a token).

## 12. Deployment and initialization

- Two deployments through the platform tool: (1) the implementation (no constructor arguments; its constructor calls `_disableInitializers()`), (2) an `ERC1967Proxy` whose constructor takes the implementation address and the `initialize(usdc, owner)` calldata. Users only ever use the proxy address.
- `usdc` = Arc Testnet USDC `0x3600000000000000000000000000000000000000`.
- `owner` at genesis: the platform deploy wallet on testnet (default), unless you give your own address. The owner key has the power described in section 16.
- Order: deploy implementation, deploy proxy with init calldata, read `usdc()` and `owner()` from the proxy to verify, write the proxy address to `.env` and `AGENTS.md`.
- No funds are held after deployment.

## 13. Upgradeability

UUPS (upgrade logic lives in the implementation, so the proxy stays small and cheap). Authority: the owner, via `Ownable2Step` (new owner must accept). No timelock in v1. Storage compatibility: the rule in section 10. Selector clashes: UUPS proxies use transparent-free dispatch, so only the implementation's own selectors exist; `upgradeToAndCall` is guarded by `onlyOwner` and the `proxiableUUID` check. The implementation constructor disables initializers so nobody can take over the bare implementation.

Migration story for a non-compatible change: deploy a new proxy and let members move funds through their own approved withdraw proposals.

## 14. Key management and signing

- Owner key: one key. It should be a hardware wallet or a multisig before any real value is held. Testnet default is the platform deploy wallet.
- Members sign ordinary transactions. No off-chain signatures, so no nonce, deadline or domain separator is needed. Replay protection is the chain's transaction nonce.

## 15. Security considerations

| Vulnerability | Applicable? | Mitigation |
| --- | --- | --- |
| Reentrancy | Yes, at `deposit` and `execute` | `nonReentrant` on both; CEI in `execute`; balance-delta accounting in `deposit` |
| Access control | Yes | `onlyMember` on every member action; `onlyOwner` only for upgrades; no other privileged function |
| Integer overflow / underflow | Checked (0.8.28) | `uint128` balances are range-checked on input; no `unchecked` blocks planned |
| Unchecked external call / return | Yes | `SafeERC20` for every token call |
| Fee-on-transfer / rebasing | Only if USDC behaved so | credit the received delta; USDC is standard |
| Signature replay | N/A | no signatures |
| Front-running / MEV | Low: a threshold vote cannot be front-run for profit | proposals fix recipient and amount at creation |
| Flash-loan / price manipulation | N/A | no prices |
| Oracle manipulation | N/A | no oracle |
| Denial of service | Yes | bounded loops only (5 members, 20 vaults per member); proposals paged; spam proposals cost their sender gas and expire after 7 days |
| Delegatecall / proxy safety | Yes (UUPS) | `_disableInitializers`, `onlyOwner` `_authorizeUpgrade`, namespaced storage, layout rule |
| Timestamp dependence | Yes (7-day expiry) | tolerance of seconds is irrelevant to a 7-day window; not used for randomness |
| Approval persistence | Yes | the UI approves the exact deposit amount, never a max allowance |
| Stale approvals after member change | Yes | approvals are counted only from current members at approval and execution time |
| Member collusion / key loss | Yes, by design | threshold below the member count tolerates lost keys; if more than `n - threshold` keys are lost the vault is stuck (documented) |
| Centralization | Yes, large | owner can replace the logic and drain every vault (section 16) |
| USDC sent directly to the contract | Yes | surplus is unowned and unrecoverable in v1 (documented; recovery would need an upgrade) |

## 16. Trust model and threat analysis

| Actor | Worst case if compromised | Mitigation | Detection |
| --- | --- | --- | --- |
| Owner key | Upgrade to a malicious implementation and take all USDC in every vault | Two-step ownership; recommend hardware wallet or multisig and a timelock before real value; frontend shows the owner address and an "upgradeable" notice | `Upgraded` event alert; compare the implementation address |
| One member key | Can spam proposals and cannot move funds alone (threshold >= 2) | Expiry; cancel; paged views | `ProposalCreated` rate |
| Threshold members together | Can withdraw everything (this is the product) | Choose members you trust; a higher threshold | `ProposalExecuted` |
| Removed member | Their old approvals stop counting | Recount from current members | n/a |
| USDC contract | Could block transfers (centralized token) | Out of scope; funds stay recorded | Transfer failures |

## 17. Emergency response and circuit breakers

- **No pause** (owner decision). If a bug is found, the response is an upgrade by the owner (the only emergency lever) or members withdrawing through proposals.
- Rescue of mistakenly sent tokens: not in v1 (non-goal). A surplus can only be recovered by an upgrade; this is a known limit.
- Incident playbook: stop using the frontend, members propose and execute withdrawals to safe addresses, the owner prepares a fixed implementation.

## 18. Failure scenarios

- `transferFrom` fails in `deposit` (no allowance or balance): whole call reverts, no balance credited.
- `transfer` fails in `execute` (recipient blocked by USDC): whole call reverts including the status change, so the proposal stays Pending and can be retried or cancelled.
- A member change proposal becomes invalid before execution (for example the vault is full): `execute` reverts; the proposer cancels it.
- A member is removed after approving: their approval stops counting; the proposal may drop below the threshold and needs a new approval from a current member.
- Threshold raised above the number of reachable members: prevented by the bounds check; lost keys beyond `n - threshold` still stick funds (accepted).
- Owner upgrades with a storage collision: prevented by the layout rule and a layout diff gate; the namespaced layout limits damage.

## 19. Priorities and tradeoffs

| Decision | Tradeoff | Rationale / rejected alternative |
| --- | --- | --- |
| One contract hosts many vaults | Larger shared blast radius; a bug affects all vaults | Rejected: one deployment per wallet (expensive, slow, poor UX) |
| Upgradeable (UUPS) | Owner can change the logic and take funds | Your choice; mitigations in sections 14 to 16; rejected: immutable (safer but no fixes) |
| Member changes by vote | More code and more states | Your choice; rejected: fixed members (simpler, but a lost key would be permanent) |
| 7-day expiry | Old proposals die and must be redone | Your choice; keeps stale approvals from lingering; rejected: no expiry |
| No pause | No quick stop | Your choice; simpler; funds can leave by vote |
| Proposer auto-approves | Proposer cannot "propose without approving" | Saves a transaction; reduces a spam vector |
| `execute` separate from the last `approve` | One extra transaction | Matches your requested function list; keeps approve cheap and simple |
| Threshold at least 2 | A 1-of-n wallet is not allowed | A single member could move the money, which is not a shared wallet |
| On-chain `vaultsOf` index | A little more gas on create and member changes | Avoids scanning logs (the RPC caps log queries at 10,000 blocks) |
| Event log for history | Needs a cached scan like the leaderboard | Storing history in contract storage costs more gas |

## 20. Testing strategy

- Foundry unit tests: every function, every revert, every event; member changes (add, remove, threshold) including bounds; approvals recount after removal; expiry on both sides of 7 days; double approve; non-member calls; reentrancy attempt with a malicious token; deposit with a fee-on-transfer mock.
- Fuzz: random amounts and member sets; threshold bounds.
- Invariant tests: sum of vault balances <= contract USDC; per-vault contributed total >= withdrawn is not required, balance never negative; member count and threshold bounds hold after any call sequence.
- Upgrade tests: deploy proxy, upgrade to a V2 mock, state preserved; non-owner cannot upgrade; implementation cannot be initialized.
- Static analysis: Slither on the final source.
- Coverage target: 95% branch on `SharedSavings`.
- Gates before deploy: `forge build`, `forge test` green, two independent security reviews clean, Slither reviewed. Full suite command: `forge test`.

## 21. Third-party libraries

| Lib | Version | Already a dependency? | Why | Security-reviewed? |
| --- | --- | --- | --- | --- |
| @openzeppelin/contracts | 5.6.1 | Yes | `SafeERC20`, `ERC1967Proxy`, interfaces | Yes (audited) |
| @openzeppelin/contracts-upgradeable | 5.6.1 | **No, will be added** (and a remapping) | `UUPSUpgradeable`, `Ownable2StepUpgradeable`, `ReentrancyGuardUpgradeable`, `Initializable` | Yes (audited) |
| forge-std | existing | Yes | tests | n/a |

## 22. Monitoring and alerting

| Event / metric | Threshold | Severity | Playbook |
| --- | --- | --- | --- |
| `Upgraded` | any | Critical | verify the new implementation and who sent it |
| `OwnershipTransferStarted` / `OwnershipTransferred` | any | High | confirm it was intended |
| `ProposalExecuted` (withdraw) | large amounts | Medium | members confirm they intended it |
| Contract USDC balance minus sum of vault balances | > 0 | Low | surplus sent by mistake |

## 23. Cross-functional stakeholders

- Product owner (you): confirms behavior and the owner address.
- Security review: both reviews of the final source.
- Frontend: reads the view functions and events listed in section 10.

## 24. Message encoding

N/A: no cross-chain messages.

## 25. Types and enums

`enum Kind { Withdraw, AddMember, RemoveMember, SetThreshold }`, `enum Status { Pending, Executed, Cancelled }`. For `SetThreshold` the new threshold is passed in `amount`; for Add and Remove the member is passed in `target`.

## 26. Worked example

2-of-3 vault "Du lịch Đà Lạt", goal 10,000,000 VND (the UI converts it to USDC at the fixed rate 26,000 VND per USDC and stores the USDC amount), members A, B, C.
1. A calls `createVault("Du lịch Đà Lạt", "Đi du lịch", 384615385, [A,B,C], 2)`. Event `VaultCreated`, three `MemberAdded`.
2. A, B and C each approve USDC and call `deposit(1, amount)`. Event `Deposited` each time, balance and contributions grow.
3. B calls `propose(1, Withdraw, hotel, 100e6, "Đặt khách sạn")`. Events `ProposalCreated`, `ProposalApproved(B)`. State: waiting (1 of 2).
4. C calls `approve(1, 1)`. Event `ProposalApproved(C)`. State: ready (2 of 2).
5. A calls `execute(1, 1)`. Status becomes Executed, balance falls by 100 USDC, USDC goes to `hotel`. Event `ProposalExecuted`.
6. If nobody had approved within 7 days, the proposal shows as expired and cannot be approved or executed.


## Changes made during security review (these override the sections above)

- **No per-member vault cap.** The cap of 20 vaults per address was removed because anyone could use it to block another address from joining real wallets. Adding or removing a member is now O(1) (swap-and-pop with an index map), and `vaultsOfPage(user, offset, limit)` (limit capped at 50) is the only way to list an address's wallets. The unbounded `vaultsOf` getter was removed.
- **2-day upgrade timelock.** `scheduleUpgrade(newImplementation)` and `cancelUpgrade()` are owner-only; `upgradeToAndCall` only works for the scheduled implementation after `UPGRADE_DELAY = 2 days`. `UpgradeScheduled` and `UpgradeCancelled` events give members notice. The owner can still replace the logic after the delay, so a multisig owner is recommended before real funds.
- **Ownership renounce is disabled** (`renounceOwnership` always reverts with `RenounceDisabled`); the two-step transfer is the only way to change the owner.
- **A withdrawal cannot name the contract itself as recipient** (`InvalidRecipient`), since that would reduce a wallet's balance without paying anyone.
- **Errors carry context** (vault id, proposal id, caller, actual and required values).
- **Known, accepted:** a removed member's earlier approval flag stays stored; if the same address is re-added, that old approval counts again for still-pending proposals. The USDC issuer can block the proxy address, which freezes every wallet at once.
- **Deployment (Arc Testnet):** implementation address is recorded in `contracts/contract-metadata/`; the proxy is `0x5062ee093d39cdf54ea274b45c453d8a78691ce9`, initialised with Arc Testnet USDC and the shared platform deployer wallet as owner.
