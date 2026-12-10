# D7: Splurge Wallet redesign

Only the look and layout of the Splurge Wallet page changed. The transactions, the contract, the ABI, the contract addresses, the saved data and the existing text keys are untouched. Nothing was pushed, deployed or changed on chain.

## Files changed

| File | Change |
|---|---|
| `src/components/FreeSavingsPanel.tsx` | New page layout (markup only). Added one display-only state (which status strip you closed). |
| `src/components/FreeHero.tsx` | New. Balance overview with the Deposit and Withdraw buttons. |
| `src/components/FreeStats.tsx` | This month as small cards, trend row, weekly bars, bubble tea line. |
| `src/components/FreeGoals.tsx` | Goal cards with progress bars, a clear empty state with an "Add goal" button. |
| `src/components/FreeHistory.tsx` | Table on wide areas, one card per entry on narrow ones, loading and empty states. |
| `src/components/FreeReceipt.tsx` | Receipt restyled; new `FreeTxStatus` strip for waiting for wallet, processing, done and failed. |
| `src/App.tsx` | Removed the outer card around the Splurge page (it would have been a card inside a card). |
| `src/index.css` | Added `.splurge-*` and `.fh-*` rules only. No existing rule was edited or removed. |
| `src/i18n/en.ts`, `src/i18n/vi.ts` | Six new keys for the history table headings. No key renamed or removed. |
| `docs/d7/shots.mjs`, `states.mjs`, `pages-check.mjs` | Test scripts (not part of the app). |

## Interface changes

- Page layout: from 944px of room, two columns of 7 and 5 (same as Savings). Left: balance overview, then this month. Right: deposit/withdraw form, then goals. History across the full width. On a phone it is one column in the order overview, form, month, goals, history.
- Balance overview: the saved amount is the largest number, the wallet balance sits under it, Deposit (gold) and Withdraw (outlined) buttons. They only switch the form below; nothing is sent from them. While a balance is still being read it shows a loading placeholder instead of 0.
- Form: large amount field with a currency tag, quick amounts, note counter, step indicator, a preview box (exact allowance, estimated fee), error messages in a tinted box. The review step for withdrawals is unchanged in content.
- Status strip next to the main button: waiting for wallet, processing (with explorer link), allowed or withdrawn, failed or cancelled (with the reason, what to do next and Try again). It uses the existing transaction state and existing text.
- Receipt: success badge, large amount, time, new total, transaction link. The auto-hide timer logic is the same as before.
- Statistics: only the figures the page already computed (month total, number of deposits, change against last month, weekly totals, bubble tea comparison).
- Goals: name, saved against target, percent and what is missing; empty state when there are none.
- History: columns Date and time, Type, Amount, Note, Status, Transaction (status is "Success" because every row is read back from the contract). Month filter and CSV button kept.
- Light and dark themes use the existing colour variables. Weekly bars and goal bars have a neutral track that shows in both themes.

## Functional checks

All run in a real browser with a stand-in wallet (answers account and network only, never signs) and a stand-in network (answers balance, allowance, history and receipt questions). The stand-in wallet counted its own send attempts; none reached the chain.

| Check | Result |
|---|---|
| Not connected | Opens the connect prompt, no errors |
| Loading | Placeholders instead of 0 for the balance; history placeholders |
| Empty history, no goals | Both empty states shown |
| Wallet balance too low | Error "more than you have" shown, button disabled |
| Deposit fee too high for the balance | Message "keep about 0.001630 USDC for gas" (real estimate, mocked balance) |
| Withdraw with too little for gas | Message about gas (about 0.002801 USDC), button disabled |
| Withdraw review step | Review box shown, nothing sent |
| Deposit: waiting for wallet, processing, success, failed, cancelled | Each state shown (strip, and receipt on success) |
| Withdraw success | Strip shown with the remaining jar amount |
| Goals in USDC and in VND unit, VND deposit typed | Two goals shown, VND equivalents shown |
| Hide balances | Balance and wallet show dots |
| Vietnamese and English | Both run; no sideways scroll and no page errors in any run |
| Savings, Send money, Settings vs. the version before D7 | 18 pairs (3 pages, 3 sizes, 2 themes): same page height, same card positions and sizes, same text, no sideways scroll |

Notes on coverage:
- Light theme in English was only run for the failed-transaction, success, fee, review, goals and empty states; the last three English runs (goals in VND, hidden balance, withdraw success) were dark only, at 1440x900 and 390x844.
- In the final run (96 state runs) there was no sideways scroll and no page error.

## Transaction logic is unchanged

Compared with the original file, the whole logic block of `FreeSavingsPanel.tsx` (from the `encoder` constant to the end of the hooks, before the "no contract" check) is identical except for two added lines for the display-only state. That block holds `toRaw`, `clipToBytes`, `depositAmount`, `withdrawAmount`, rounding (deposit up, withdraw down), the fee estimate and its effect, `needsApproval`, `canDeposit`, `canWithdraw`, the balance, fee and minimum checks, `onDeposit`, `onWithdraw`, `retry`, and the calls to `free.approve`, `free.deposit`, `free.withdraw` and `free.retry`. The hooks, ABI, contract address, chain configuration, localStorage keys and translation keys were not edited. Every transaction still needs the button press and the wallet confirmation.

## Results

| Step | Result |
|---|---|
| `bun run build` | Fails: `Script not found "build"`. This repository has no `build` script in `package.json`; I did not add one. |
| Build with `bunx vite build` (output to `/tmp`, removed afterwards) | Passed in about 25 s. One warning that the main chunk is over 500 kB (it was already so). |
| Typecheck (`tsc --noEmit`) | 0 errors |
| Lint (`oxlint --type-aware src scripts`, no `--fix`) | 2 errors, both in code that existed before D7 (see below) |
| Tests (`bun test tests`) | 141 passed, 1 failed (see below) |

## Remaining problems (not fixed, outside D7)

1. Lint: `src/components/GroupWheel.tsx:76` reassigns a variable after render.
2. Lint: the fee-estimate effect in `FreeSavingsPanel.tsx` reassigns `alive` after render. This is the original code and the task forbids changing the fee estimate. Both lint errors appear on the version before D7 too.
3. Test: `tests/mascot.test.ts` ("mascot code stays private and offline") reads files from the fixed path `/home/user/app/src/...`. The repository lives in `/home/user/app/365lucky`, so the files are not found. It fails on the version before D7 too. The same rules checked on the correct path find no violations.
4. `package.json` has no `build` script.
5. While a transaction is in progress, the new status strip and the existing notices (toasts) say the same thing. The notices were not changed.

## Not tested

- Real transactions on Arc Testnet (deliberately not signed or sent). Success, failure and receipt states come from the stand-in wallet and network.
- Clicking Try again on a failed transaction, and the receipt's auto-hide timing.
- The missing contract address message.
- English light theme for goals in VND, hidden balances and withdraw success.
- Keyboard-only use and screen readers.
- Real phones and other browsers (only a headless Chromium at 1920x1080, 1440x900, 1366x768 and 390x844).
- Screenshots: they exist in `docs/d7/before`, `after`, `states` and `pages`, but they were not reviewed in the final pass. Please check them yourself.

## Cleanup

The temporary comparison copy `/tmp/wt` was removed with `git worktree remove` (only the main worktree is listed now) and its server on port 4175 was stopped. The dev server on port 4174 for this project is still running.
