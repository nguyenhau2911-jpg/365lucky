# D8: Send Money redesign

Only the look, layout and presentation of the Send Money page changed. The transfer logic, the contract call, the hooks, the ABI, the contract address, the chain settings and the saved history are untouched. Nothing was pushed, deployed or changed on chain.

## Overview of the new page

Same two-column layout as the Splurge wallet (7 and 5 of 12 columns from 944px of room; one column below that).

| Area | What it shows |
|---|---|
| A. Balance overview (left) | Your USDC balance as the largest number, its VND equivalent when the VND unit is on, the network name (Arc Testnet) and your wallet address. A placeholder shows while the balance is still loading, so a loading balance never looks like 0. The eye button still hides balances. |
| D. Transfer summary (left, under the overview) | Amount, network fee, the USDC kept for fees (`GAS_RESERVE`), the most you can send, the balance after sending (before the network fee), and a short explanation of why a little USDC must stay in the wallet. Before the review step the fee row says it is shown on the review step; after it, it shows the estimate. |
| B. Recipient (right, form) | Address field with a status icon, the existing error messages (format, checksum, zero address, own address, USDC contract), a "Valid address" line when it passes, and a hint when empty. The address is never changed for you. |
| C. Amount (right, form) | Large amount field with the USDC tag and a Max button inside it, the VND equivalent, the existing error messages (invalid amount, gas reserve, balance) and the reserve note. |
| E. Review (right, replaces the form) | Large amount, then from, to, network and estimated fee. Nothing is sent until you press "Confirm and sign" and approve in your wallet. A step indicator (Details, Review) sits above both. |
| Status strip (right, under the card) | Waiting for the wallet, processing (with transaction link), success, failed or cancelled (with the reason, what to do next, Try again, and the faucet link when funds are short). It uses the same transaction state and the same texts as the notification. |
| F. Transfer history (full width) | A table (date, to, amount, note, status, transaction) when the area is at least 960px wide; one card per transfer below that. Notes can still be added and edited (inline row in the table, collapsible panel on cards). CSV button and the "saved in this browser" note kept. An empty state is shown when there are no transfers. |

The only calculation added for display is "balance after sending" (balance minus the typed amount, shown before the network fee). Everything else shown was already computed on this page.

## Files

Changed:
- `src/components/SendPanel.tsx` (markup only; `Row` helper now wraps long labels)
- `src/components/TransferHistory.tsx` (table, cards, empty state, status chips)
- `src/index.css` (19 lines added: `.fhs-*` rules for the Send history; none removed or edited)
- `src/i18n/en.ts`, `src/i18n/vi.ts` (10 new keys each: address ok and hint, balance after, summary title, reserve, max, fee later, why, step names; none renamed or removed)

New:
- `src/components/SendStatus.tsx`
- `docs/d8/send-states.mjs`, `docs/d8/pages-check.mjs` (test scripts, not part of the app)
- `docs/d8/states/`, `docs/d8/pages/` (screenshots and a report file from the checks)
- `docs/d8/REPORT.md`

The layout classes `.splurge-*` and `.fh-*` from D7 are reused.

Checkpoint: git ref `refs/checkpoints/d8-before` (a saved copy of the working tree before D8, no commit in the history) and a copy of `src` in `/tmp/d8-backup` (kept for now).

## Transaction logic is unchanged

The logic block of `SendPanel.tsx` (from `ADDRESS_ERRORS` to `vndOf`) is identical to the version before D8 (95 lines compared). It contains `checkRecipient` use, `GAS_RESERVE`, `maxSendable`, `parseSendAmount`, the balance and reserve checks, the fee estimate in `review`, `sign` with `writeContractAsync`, the history `add`, `useTxRunner`, `useTxToasts` and `useTransferHistory`. `src/lib/transfers.ts`, the hooks, the ABI, the contract address and the chain settings were not edited. Every transfer still needs the review step, the sign button and the wallet confirmation.

## Test results (80 runs)

Real browser, stand-in wallet (answers account and network questions; its send is answered with a made-up hash that never reaches the chain) and a stand-in network (balance and receipt answers). The fee estimate in the review step is the real one from the chain. Result: no sideways scroll, no page error, no element sticking out of the screen in any of the 80 runs. The wallet counted its own send attempts only.

| Group | Runs | What it covered |
|---|---|---|
| Vietnamese, dark, 1440x900 and 390x844 | 40 | 20 states x 2 sizes |
| Vietnamese and English, dark and light, 1920x1080 and 1366x768 | 24 | connected, review, history with data (3 states x 2 sizes x 2 themes x 2 languages) |
| English, light, 1440x900 and 390x844 | 10 | failed, success, balance short, reserve short, Max |
| English, dark, 1440x900 | 6 | invalid address, bad checksum, invalid amount, rejected, processing, waiting for wallet (no screenshots) |

States checked (Vietnamese dark at both sizes): not connected, connected, valid address ("Valid address" shown), invalid address, wrong checksum, own address, invalid amount (0), balance too low, not enough left for gas (reserve), Max (fills the balance minus the 0.02 USDC reserve), review step, waiting for wallet, processing, success (history row added), failed (history row added as failed, form kept), rejected in the wallet (nothing sent, Try again offered), empty history, history with data, hidden balance, loading (balance placeholder).

Notes:
- History rows in the "history with data" state are lab data written to this browser's storage, not real transfers.
- The success, failed and processing results come from the stand-in network, not from the real chain.

## Other pages

Savings, Splurge wallet, Shared wallets, Group fund, Leaderboard and Settings were opened before (the D7 version) and after D8, at 1366x768 and 390x844, dark and light (24 pairs). Page height, position and size of the cards, and text matched in 21 pairs, with no sideways scroll anywhere. Group fund differed in 3 pairs (text, and in one also height). Comparing the same version with itself on that page also gave differences, so it comes from chain data arriving at different moments, not from D8. The D8 changes to `index.css` only add new rules.

## Typecheck, lint, test, build

| Step | Result |
|---|---|
| Typecheck (`tsc --noEmit`) | 0 errors |
| Lint (`oxlint --type-aware src scripts`, no `--fix`) | 2 errors, both existing before D8: `GroupWheel.tsx:76` and the fee-estimate effect in `FreeSavingsPanel.tsx` (original code) |
| Tests (`bun test tests`) | 141 passed, 1 failed: the mascot privacy test reads files from the fixed path `/home/user/app/src/...` and the repository is in `/home/user/app/365lucky` (fails before D8 too) |
| `bun run build` | Fails with `Script not found "build"`: `package.json` has no `build` script (not added) |
| `bunx vite build` (output to `/tmp`, removed) | Passed (about 19 s). Warning: the main chunk is over 500 kB (it was already so) |

## Known problems (not fixed, outside D8)

1. The two lint errors above.
2. The mascot test with the hard-coded path.
3. No `build` script in `package.json`.
4. Main bundle over 500 kB.
5. While a transfer is in progress, the new status strip and the existing notification show the same message. The notification system was not changed.
6. On a phone the "From" wallet chip in the balance overview is large because the address, copy and explorer icons wrap.
7. Group fund page measurements vary between loads (chain data), so it cannot be compared pixel for pixel.

## Not tested

- Real transfers on Arc Testnet (deliberately not signed or sent). The states for waiting, processing, success and failure come from the stand-in wallet and network.
- Clicking Try again, editing or saving a note in the table or on cards, the CSV download.
- Keyboard-only use and screen readers.
- Other browsers and real phones (only headless Chromium at 1920x1080, 1440x900, 1366x768 and 390x844).
- English at 1920x1080 and 1366x768 beyond three states (connected, review, history with data); light theme in Vietnamese beyond those three states.
- Not all state screenshots were looked at. Only a few were reviewed (review, history, failed on a phone). The others in `docs/d8/states` were not reviewed, so please check them yourself.

## Cleanup

The temporary copy of the previous version (`/tmp/wt8`), its server on port 4176, the temporary build output (`/tmp/dist-d8`), the self-comparison output (`/tmp/d8self`) and the `/tmp/node_modules` link were removed. The dev server on port 4174 is still running. `/tmp/d8-backup` and the git ref `refs/checkpoints/d8-before` were kept as the checkpoint.
