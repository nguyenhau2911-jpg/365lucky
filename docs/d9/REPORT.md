# D9: Shared Wallets redesign

Only the look, layout and presentation of the Shared wallets page (Ví chung) changed. The transactions, the contract, the ABI, the contract address, the chain settings, the saved data and the existing text keys are untouched. Nothing was pushed, deployed or changed on chain. No smart contract was edited.

Checkpoint: git ref `refs/checkpoints/d9-before` (the commit before D9; the working tree was clean) and a copy of `src` in `/tmp/d9-backup` (temporary).

## Design

Same vocabulary as Savings, Splurge wallet and Send money (hero card, `.card`, `.inner`, `.chip`, 7 and 5 of 12 columns from 944px of room, one column below that).

| Area | What it shows |
|---|---|
| Overview (hero card) | Total USDC held in your shared wallets, number of wallets, number of different people across them, number of goals reached, and the Create button. The total shows a placeholder until every wallet has been read, so a loading total never looks like zero. The eye button hides the amount. |
| How it works (card) | The rules as the contract enforces them: 2 to 5 members, any member can deposit, money leaves only through a proposal with enough signatures, a proposal expires after 7 days. |
| Wallet cards | Name, wallet number, status chip (saving, goal reached, no money yet), balance (and VND when that unit is on), progress bar to the goal with percent, member count, signature rule, "View details". Three columns from 1000px of card area, two from 640px, one below. Loading shows three placeholders, an empty list shows an empty state. |
| Create form | Three numbered groups (basics, members, approval rule) and a review panel beside it (summary, checklist of what is still missing, the same error as before, the submit button, a line that one signature is needed). The checklist only mirrors checks the form already made. Conditions to create are the same. |
| Detail: balance | Wallet number, member or view-only chip, balance, goal bar, what is left to the goal, the signature rule, the "you can only look" note for non-members. |
| Detail: members | Number, short address (copy and explorer), "You" chip, contributed amount, share of all deposits as a bar. A line about what a member can do. No new roles or rights were invented: the contract has none. |
| Detail: deposit (members only) | Wallet balance, large amount field with its unit, the two steps (allow, deposit) with the current one marked, the exact-allowance note, errors in a tinted box. |
| Detail: proposals | Kind icon, state chip, what it asks for, reason, one segment per required signature (filled for each one given), "N more needed" or "Enough signatures", who proposed and when it expires, the same Approve, Execute and Cancel buttons under the same conditions. Filter All, Open, Closed with counts (display only). New-proposal form with the four kinds as icon buttons. |
| Detail: history | A timeline: one icon and colour per kind of event, kind label, the existing sentence, time, transaction link, a "Success" mark (every row is read back from the chain log). Loading bar with progress, error with Try again, empty state, and a note when more than 40 events exist. |
| Status strip | The existing Send money strip, now on every Shared wallets view: waiting for the wallet, processing (with explorer link), success, failed, cancelled (rejected in the wallet), Try again. Same state and text as the notification. |

Display-only additions: the totals in the overview, the share of deposits per member, "left to the goal", the signature segments, the proposal filter (one `useState`), and percentages written with the language's decimal mark (31,3 in Vietnamese).

## Files

Changed:
- `src/components/SharedWallets.tsx`, `SharedVaultCreate.tsx`, `SharedVaultDetail.tsx`, `SharedDeposit.tsx`, `SharedHistory.tsx`, `SharedProposals.tsx`, `SharedProposalCard.tsx`
- `src/index.css` (added `.sw-*` rules at the end, inside a new `@layer components` block; nothing existing was edited)
- `src/i18n/en.ts`, `src/i18n/vi.ts` (57 new `sw.*` keys each; none renamed or removed)
- `README.md` (the Shared wallets paragraph)

New:
- `src/components/SharedOverview.tsx` (overview card, how-it-works card, and a read-only totals hook)
- `docs/d9/states.mjs`, `docs/d9/pages-check.mjs`, `docs/d9/pixdiff.mjs` (test scripts, not part of the app)
- `docs/d9/states/` (screenshots), `docs/d9/pages/` (before and after pictures of the other pages), `docs/d9/REPORT.md`

## Logic and contract are unchanged

- The logic blocks of `SharedVaultCreate`, `SharedDeposit` and `ProposeForm` (everything before their `return`) were compared with the checkpoint with `diff`: identical apart from `useHideBalance` in the deposit card (for the hidden-balance dots).
- A count of `wallets.*` uses, `use…(` hooks, `writeContract`, `localStorage` and `functionName` in every changed file, before and after, shows no new write call and no storage. The only differences: `wallets.dismiss` (the existing close action of the status strip) and extra reads of `wallets.walletBalance` for display.
- The extra read: `SharedOverview.tsx` calls `getVault` once per wallet through `useReadContracts` (a read-only `eth_call`, batched). It has no `writeContract`, no `sendTransaction`, no storage. It uses the same ABI, address and chain as the existing reads. It adds read traffic (one batched call every 6 seconds on the list page) and nothing else. `useSharedWallets`, `useSharedEvents`, `useTxRunner`, the ABI, the address, the chain id and every localStorage key were not edited.
- `AppShell.tsx` and `App.tsx` have no diff.
- The stand-in wallet counted its own send attempts in every run. None reached the chain.

## Tests

Real browser (headless Chromium), a stand-in wallet (answers account and network questions; its send is answered with a made-up hash or a rejection) and a stand-in network (answers the shared wallet and USDC questions with lab data: made-up members, balances, proposals and events; receipts for the made-up hash). Everything else (chain id, VND rate, gas estimates) is the real answer from Arc Testnet. Lab data is not real.

States covered (47 in total; script `docs/d9/states.mjs`):
- Wallet: not connected, no wallets, loading, list with data (member of several), hidden balances, VND unit.
- Create: empty form, filled form, invalid (error shown, nothing sent), waiting for wallet, processing, success, failed (reverted), rejected in the wallet.
- Detail: with data, hidden balance, VND unit, goal reached, no money yet, not a member (view only), pending upgrade.
- Deposit: typed (allow step), allowance already enough, more than the wallet holds (error), waiting for wallet, processing, success, failed, rejected.
- Proposals: none, list with all five states (waiting, enough signatures, executed, cancelled, expired), "You approved", filters (Open shows 3, Closed shows 3), new-proposal form for withdraw, add member and change threshold, form error ("recipient address is not valid" for the default withdraw kind).
- Approve: waiting for wallet, processing, success, failed, rejected.
- History: with data (all nine event kinds), empty, loading, error.

Final result of the matrix below: no sideways scroll, no page error, no step error, no element sticking out of the screen, in any final run.

| Group | Size | Theme | Language | States | Runs |
|---|---|---|---|---|---|
| A | 1440x900, 390x844 | dark | vi | 18 (the ones that failed before, plus proposal form error) | 36 |
| B | 1920x1080, 1366x768 | dark | vi | 10 priority states | 20 |
| C1 | 1440x900, 390x844 | dark | en | 10 | 20 |
| C2 | 1440x900, 390x844 | light | vi | 10 | 20 |
| C3 | 1440x900, 390x844 | light | en | 14 | 28 |
| C4 | 1920x1080, 1366x768 | light | en | 4 (list, detail, create filled, proposal form error) | 8 |
| First pass | 1440x900, 390x844 | dark | vi | all 47 | 94 |
| Reruns | 1366, 1440, 390 | dark | vi | create filled, proposal filter Open, proposal form error | 7 |

The 10 priority states are: list, create filled, create invalid, detail, deposit too much, proposal form error, approve success, history empty, history error, detail not a member.

### Why some detail runs seemed not to open the wallet

In the first pass several runs at 1440x900 ended on the list. Cause found: taking a full-page picture makes the headless browser shrink the window to 1x1 for a moment (a `resize 1x1` event was logged). Below 1024px and 640px the app switches to its phone layout, which remounts the page and every screen restarts at its first view (here: the list). The step itself had worked (the wallet opened, and the send attempt of the approve runs was counted). It is a picture-taking artefact, not a D9 defect, and `AppShell.tsx` is unchanged by D9, so the same remount on a real resize across those widths is existing behaviour (I did not force a resize on the old copy to prove it).
What the script does now: it measures before the picture, `open()` fails with a message instead of retrying, and it redoes a run only when it saw the 1x1 shrink or the view changed during the picture, printing every redo. Redos in the final matrix: A 4, B 13, C1 13, C2 7, C3 4, C4 0, reruns 3. One run (`create-filled` 1366x768) failed its picture three times and was rerun alone successfully; `proposal-form-error` 1366x768 likewise. The measurements (before the picture) were never affected.

## Regression on the other pages

Old copy (the checkpoint, port 4176) against the new copy (port 4174), real network, stand-in wallet that only answers account and network questions. Savings, Splurge wallet, Send money, Group fund, Leaderboard and Settings at 1366x768 and 390x844 in dark and light, plus 1440x900 dark: 30 pairs.

Result: all 30 `ok`. Page height identical, position and size of every card identical, text identical, no sideways scroll, no page error. A pixel comparison of the pictures (`docs/d9/pixdiff.mjs`, a pixel counts when a colour channel differs by more than 12) shows at most 0.09% of pixels different, always in the header strip or in live values (balance chip, address chip, a timer); 7 of the 30 pairs have no differing pixel at all. The D9 changes to `index.css` only add rules.

## Typecheck, lint, tests, build

| Step | Result |
|---|---|
| Typecheck (`tsc --noEmit`, after the last source edit) | 0 errors |
| Lint (`oxlint --type-aware src scripts`, no `--fix`) | 2 errors, both existing before D9: `GroupWheel.tsx:76` and the fee-estimate effect in `FreeSavingsPanel.tsx`. None in a D9 file. |
| Lint of `docs/d9` | 0 warnings, 0 errors (one unused-variable warning in my script was fixed) |
| Tests (`bun test tests`) | 141 passed, 1 failed: the mascot privacy test reads files from the fixed path `/home/user/app/src/...` (existing, fails on the checkpoint too) |
| `bun run build` | Not available: `package.json` has no `build` script (not added) |
| `bunx vite build` (output to `/tmp`, removed) | Passed in about 18 s. Warning: the main chunk is over 500 kB (it was already so) |

## Old problems (not fixed) and new ones

Old, outside D9:
1. Lint: `GroupWheel.tsx:76` and the effect in `FreeSavingsPanel.tsx`.
2. The mascot test with the hard-coded path.
3. No `build` script in `package.json`.
4. Main bundle over 500 kB.
5. Pending-upgrade message: the text reads "…có hiệu lực . Ngày kia" (English: "…takes effect . in 2 days"). Cause: the translation `sv.d.pendingUpgrade` has a `{when}` placeholder followed by a full stop; `SharedVaultDetail.tsx` passes an empty string for it and then appends the time component after the sentence. Present since the first commit (`git show HEAD:...` shows the same line). Left as it was, as asked.
6. While a transaction is in progress, the status strip and the existing notification say the same thing (the notification system was not changed).
7. The app switches to the phone layout when the window crosses 1024px or 640px and screens restart at their first view (not changed).

New: none found by the checks above.

## Not tested

- Real transactions on Arc Testnet (deliberately not signed or sent). Success, failure and receipt states come from the stand-in wallet and network; "create success" does not open the new wallet because the stand-in network never adds one.
- Light theme and English were run for the 10 to 14 priority states, not for all 47. The transaction states (deposit and approve, processing, failed, waiting) were not run in English or light. 1920x1080 and 1366x768 were run for 10 states in dark Vietnamese and 4 in light English.
- Clicking Try again on a failed or rejected transaction; Execute and Cancel proposal buttons; removing a member from the create form; the missing contract address message.
- Keyboard-only use and screen readers (the new progress bars and steps carry roles and labels, but they were not tried with assistive technology).
- A wallet with more than 50 shared wallets or more than 40 events (the cap notes are in the code, not exercised).
- Real phones and other browsers (only headless Chromium).
- The pictures were looked at only partly (list, detail and create filled at 1440 and 390 in Vietnamese dark; detail 1366 and the proposal form error 390 in English light). The rest were not reviewed one by one: please check them in `docs/d9/states` and `docs/d9/pages`.

## Cleanup

The comparison copy (`/tmp/wt`, a git worktree) and its server on port 4176 were removed, and the dev server on port 4174 was stopped. The temporary debug lines I added to `SharedWallets.tsx` and `AppShell.tsx` while finding the cause above were reverted before the final checks (`AppShell.tsx` has no diff; `SharedWallets.tsx` has no debug lines). The pictures in `docs/d9` take about 90 MB.
