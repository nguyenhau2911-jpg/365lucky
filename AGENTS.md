# 365 Lucky

> Built with Arc Studio - money-powered apps in minutes

This is the **project memory** - what Arc Studio remembers about building this app. It helps future agents (or humans) understand and extend the project.

---

## What This App Does

A 365-day savings challenge. Each UTC day a user draws one unused number 1..365 (commit-reveal + future blockhash, no VRF on Arc) and deposits number x 1,000 VND in USDC at a fixed 26,000 VND/USDC. Cancel anytime for a full refund; withdraw after completion.

Deployed (Arc Testnet): `DailySavings365` v4 at `0x9d76a8e714eaab0cb5eb2bd75c398cc0ebc5a206` (address also in `.env` as `VITE_SAVINGS_CONTRACT`). v4 flow per day: Quay and Dừng need no signature; one signature calls `lockNumber(secret, anchorBlock, nextCommitment)` which records the drawn number and owed amount on chain (no USDC moves), then `deposit()` pays it. Until it is paid the contract blocks further draws on any later day and `cancelPlan`. Each draw's secret is committed in the previous lock (`startPlan(commitment)` for the first). The caller picks the anchor block from the last 250 blocks (weaker randomness, accepted by the owner). Retired: v3 `0x385d374358cb588e5c51e66f7aaaeb3860f119ce`, v2 `0xbf8c76874969974ba9f9aa1a98dd4ab3a356b1d7`, v1 `0x0316c745d4bd787697eafff834e33b5b668170d8` (plans there must be cancelled via the explorer). Constructor: USDC `0x3600000000000000000000000000000000000000`, rate 26000. No owner/admin.
Splurge wallet: `FreeSavings` at `0xbc358c1d540dd7897968ecd2536558337f1cf86c` (Arc Testnet, `.env` key `VITE_FREE_SAVINGS_CONTRACT`). Free deposits/withdrawals with public notes (max 200 bytes) and an onchain dated history. UI: `src/components/FreeSavingsPanel.tsx` inside Settings; ABI `src/abi/freeSavings.ts`.
Decision: user accepted the known limit that a user can skip revealing an unlucky number (costs that whole day). No reveal bond.
Frontend: `src/hooks/useSavings.ts` (reads), `src/hooks/useSavingsTx.ts` (writes), `src/components/*`, ABI in `src/abi/savings.ts` (regenerate from `contracts/out` if the contract changes).

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS
- Web3: wagmi v2, viem v2, ConnectKit
- Contracts: Solidity 0.8.28 + Foundry. Sources in `contracts/`, unit tests in `contracts/test/*.t.sol`. Build with `bun run contracts:build` (`forge build`), test with `bun run contracts:test` (`forge test`).
- Wallet: injected (MetaMask, etc.)
- Chain: Arc Testnet (Chain ID: 5042002, imported from `viem/chains`)
- Token: USDC (6 decimals) (Address: 0x3600000000000000000000000000000000000000, Chain: Arc Testnet)
- Toasts: Sonner

## Key Files

- `src/App.tsx` - Main application logic
- `src/components/` - UI components
- `src/config.ts` - wagmi config (chains, connectors, transports)

## Share links

- Starter apps already ship `getShareBase`, `buildShareLink` and `installShareSync` in `src/lib/share.ts`; import them instead of rewriting them.
- Keep shareable state in the URL path or query, not in the `#fragment`.
- Never put a secret (private key, claim secret, seed phrase, session token, API key) in the URL path or query, encoded or not: every in-app path and query is mirrored to the visitor's studio.arc.io address bar and browser history and reaches servers. A bearer claim secret goes only in the `#fragment` appended to the share link (`` `${await buildShareLink('/claim')}#${secret}` ``) and is read from `location.hash` on load. A link to the app's own share URL shown inside the app must be copy-only or open in a new tab with `target="_blank" rel="noopener noreferrer"`.
- Build every link a user copies or sends with `buildShareLink()` from `src/lib/share.ts`.
- Keep the `installShareSync()` call in `src/main.tsx` when editing it; it keeps the Studio address bar in step with in-app navigation.
- Navigate inside the app with relative links.

## To Run

```bash
bun install
bun run dev
```

## Group fund (Quỹ nhóm) on Arc Testnet
- Proxy (UUPS): 0xfeee82550ed4fcda54376aa0d5d48c63d30f6438, implementation 0x46f6dca6d494b510b65eb54ae939450a5dcb17b3, deploy block 72301574. Owner and upgrade authority: the shared platform deployer wallet, 2-day upgrade timelock.
- Build and test only with the profile: `FOUNDRY_PROFILE=groupfund forge build contracts/GroupFund.sol contracts/GroupFundProxy.sol` and `FOUNDRY_PROFILE=groupfund forge test --match-path 'contracts/test/GroupFund*.t.sol'` (238 tests). The default build is over the contract size limit.
- Frontend: `src/components/GroupFunds.tsx` and friends, `src/lib/groupFund.ts`, `src/lib/groupText.ts` (texts come from events), `src/hooks/useGroupEvents.ts`, `src/hooks/useGroupFund.ts`. Env: VITE_GROUP_FUND_CONTRACT, VITE_GROUP_FUND_DEPLOY_BLOCK.
