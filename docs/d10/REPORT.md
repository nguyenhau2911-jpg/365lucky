# D10 – Group Fund UI Redesign: report

Scope: the Group Fund pages only. UI, layout, CSS and the way existing data is shown. No contract, ABI, config, hook or transaction logic was changed.
Checkpoint kept: `refs/checkpoints/d10-before` (working tree before D10, including D9; commit `150617bc6261`).
Nothing was pushed or deployed and no real transaction was sent.

## 1. What was redesigned

Same look as D7 to D9 (navy, gold accent, mint for success, clear cards). The shared grid, stat tiles, progress bar and timeline rules from D9 (`sw-*`) are reused; a few `gf-*` rules were added.

| Area | What changed |
| --- | --- |
| Fund list (`GroupFunds`) | Overview card (total in your funds, number of funds, distinct people, open funds), "how a group fund works" card, fund cards (name, number, open or closed, members n/max, total, goal progress, "View details"), join-by-code card, success screen after creating a fund, one status strip for every transaction (waiting, processing, success, failed, cancelled) |
| Create fund (`GroupFundCreate`) | Four grouped steps (basics, members and limits, rules, invitations and first deposit) and a review panel with a checklist of the existing conditions. The review panel holds the Create button |
| Join fund (`GroupFundJoin`) | Fund information and the active rules before joining, access step (invited, code accepted, wrong code), your deposit with wallet balance, agree and join |
| Fund detail (`GroupFundDetail`) | Header with name, number, open or closed, your role, total and goal progress, balance toggle next to the back button, a tab strip with icons (overview and members, rules and votes, violations, wheel, spending, history), loading and error states per tab |
| Overview and members (`GroupOverview`) | Fund numbers, members with deposit, total deposited, fines, debt and share of deposits, deposit panel with the two steps, leave, identity, admin tools |
| Rules (`GroupRules`) | Active rules with fine range and history of fines, proposals (add, edit, remove) with vote progress and result |
| Votes (`GroupBallot`) | Segmented vote bar: yes, no, votes needed, voters eligible, deadline |
| Violations (`GroupCases`) | Report form and the list of cases with status, vote, deadline, fine and result |
| Spending (`GroupSpend`) | Available amount, proposals with status and vote, execute and cancel |
| Lucky wheel (`GroupSpin`) | Wheel card, a card with the three steps of the case and the possible fines taken from the contract's own slots |
| History (`GroupHall`) | Timeline of fines, king and blacklist, gold list, per-rule totals, loading, error with "Try again" |

Two small corrections were made after reviewing screenshots: the wheel's status card was wrongly titled "Report a violation" (now "Where this case stands", new text key `gf.w.progress`), and an unreadable history no longer says nobody was ever fined.

## 2. Files

Changed (tracked): `GroupBallot`, `GroupCases`, `GroupFundCreate`, `GroupFundDetail`, `GroupFundJoin`, `GroupFunds`, `GroupHall`, `GroupOverview`, `GroupRules`, `GroupSpend`, `GroupSpin` (all in `src/components/`), `src/i18n/en.ts`, `src/i18n/vi.ts` (new keys only), `src/index.css` (new rules only).
New: `src/components/GroupUi.tsx` (shared title, step, stat and empty-state pieces).
Test material: `docs/d10/states.mjs`, `docs/d10/pages-check.mjs`, `docs/d10/pixdiff.mjs`, pictures in `docs/d10/states` (284 files) and `docs/d10/pages*`, run logs in `docs/d10/logs`.
`src/components/SharedOverview.tsx` shows up as new next to the checkpoint only because it is a D9 file that is still untracked.

## 3. Protected logic and boundaries

- `git diff refs/checkpoints/d10-before` for `src/hooks`, `src/abi`, `src/config.ts`, `src/lib`, `contracts`, `foundry.toml`, `package.json`, `bun.lock`: no difference.
- `GroupWheel.tsx` and `FreeSavingsPanel.tsx` are unchanged (they hold the two old lint errors).
- For every changed Group component I compared the calls to `wallet.*`, `use…(` hooks and `localStorage`/read/write calls with the checkpoint. The write calls (create, join, deposit, leave, kick, close, transfer admin, invite code, propose and vote rule, report, vote case, confess, spin, finalize, propose and vote spend, execute, cancel, close expired) are the same as before and keep the same arguments.
- Additions are display only: `wallet.walletBalance` and `wallet.allowance` shown as text, `wallet.dismiss` to close the status strip, `useHideBalance` and `useMoney`, and one read-only multi-call (`useFundTotals`, `getFund` per fund) for the overview totals. It reads data and never sends a transaction.
- The create, join, deposit, rule, vote, violation, spending and wheel flows still use the same checks and error messages. No new right, penalty, vote rule or wheel rule was added; the possible fines on the wheel are computed with the existing `wheelSlots`.
- The check is by comparing calls and by the passing flows below. I did not run the Foundry contract tests (the contracts were not touched).

## 4. State tests (fake wallet and fake network, nothing signed or sent)

Method: a script (`docs/d10/states.mjs`) opens the app in a real browser, uses a fake wallet and a fake RPC that answers the Group Fund contract with lab data, and records for every run: sideways scroll, elements wider than the screen, the status strip text, alerts, counts of cards, members, vote bars and timeline items, a full-page picture. Transaction sends only reach the fake wallet (it answers, hangs, rejects or reverts on demand).

A run counts as passed here only when all of these held: no sideways scroll, no element wider than the screen, no page error, no step error, no error from the fake network, a valid picture, and the content I expected for that state was in the output. That is a mix of automatic flags and my reading of the results; I did not write per-state assertions.

Runs recorded in `docs/d10/logs` (332 run results):

| Batch | Language, theme, sizes | Runs | Step errors | Notes |
| --- | --- | --- | --- | --- |
| First pass | Vietnamese, dark, 1440x900 and 390x844, 67 states | 134 | 6 | The 6 step errors were the history states (hall-empty, hall-loading, hall-error) whose script could not find the fund card. Fixed in the script and rerun (below) |
| Rerun 1 | same | 8 | 0 | hall-empty, hall-loading, hall-error, detail-member |
| Batch R | same | 22 | 0 | cases (5 states), spend (3), detail-hidden, admin-confirm, tab-loading, after the script fixes |
| Rerun 3 | same | 2 | 0 | spend-execute-wallet (now clicks Execute) |
| Wheel | same | 12 | 0 | spin-mine, spinning, fined, none, wallet, rejected |
| Batch B | Vietnamese, dark, 1920x1080 and 1366x768, 15 states | 30 | 0 | |
| Batch C1 | English, dark, 1440x900 and 390x844, 20 states | 40 | 0 | |
| Batch C2 | Vietnamese, light, 1440x900 and 390x844, 15 states | 30 | 0 | |
| Batch C3 | English, light, 1440x900 and 390x844, 20 states | 40 | 0 | |
| Batch C4 | English, light, 1920x1080 and 1366x768, list, detail, rules, cases, wheel | 10 | 0 | |
| Wheel (light) | English, light, 4 sizes, spin-mine | 4 | 0 | after the wheel title fix |

Totals over all batches: 0 runs with sideways scroll, 0 with an element wider than the screen, 0 page errors, 0 errors from the fake network in the final batches. The first full run (before the id fix in the fake network) was overwritten by the repeated run and is not in the logs. Of the 134 first-pass runs, 1 had an invalid picture (detail-member at 390, rerun and valid).

States covered (all in the first pass, at Vietnamese dark 1440x900 and 390x844):
- Not connected, empty list, loading list, list with data, balances hidden, VND unit.
- Create: empty, filled, invalid, waiting for wallet, processing, success (created screen), failed (reverted), cancelled in wallet.
- Join: with code, filled, error (rules not accepted), no code, wrong code, full fund, closed fund, already a member, waiting for wallet, success, cancelled.
- Detail: overview as admin, as member, closed fund, viewer who is not a member, hidden balances, VND, admin confirmation, tab loading.
- Deposit: typed, more than wallet balance, waiting for wallet, success, failed, cancelled.
- Rules: list, proposal form, form error, vote waiting, vote success, vote cancelled.
- Violations: list, report error, vote waiting, vote failed, vote cancelled, as member, closed fund.
- Wheel: own confirmed case, spinning, fined, none, waiting for wallet, cancelled.
- Spending: list, form, form error, execute waiting for wallet, closed fund.
- History: filled, empty, loading, error.

The priority states at the other sizes, languages and themes are those listed in the batch table: list, create (filled, invalid, success, cancelled), join (error, no code), detail (member and viewer), deposit (too much, success), rules and rule form error, violations and report error, wheel, spend form error, history and history error. States not in that list (for example vote success or failed, wheel waiting, spending execute) were only run in Vietnamese dark at 1440 and 390.

Pictures I looked at myself: list, detail (1440 dark, 1920 dark, 390 English dark, 1366 English light), rules (1440, 390 English light), violations (1440, 1366), wheel (1440 and 390), create filled (1440 Vietnamese and English), create success (1440 and 390), join no code (1440), closed detail (1440), empty list (1440), history error (390 and 1366), wheel at 1920 English light. I did not look at the other pictures; for those only the measurements were read.

Changes made after the first pass, and what covers them: the balance toggle moved next to the back button (affects every detail tab; covered by detail, hidden, admin, cases, spend and tab-loading in Batch R, and by every later batch), the history-unreadable change (hall-error in Batches B, C1, C2, C3 and rerun 1), and the wheel title (wheel batches). Vietnamese dark states that were run only in the first pass (deposit and vote transaction states, join states, create states) did not see these three changes, but those changes do not touch their markup.

## 5. Regression against the old copy

The old copy is the checkpoint, served from `/tmp/wt` on port 4176 with its own Vite cache (`/tmp/vite-cache-old`); the new copy on 4174 also had its own cache. The first attempt failed because both copies and the preview shared one Vite dependency cache and the old copy answered `504 Outdated Optimize Dep`. That was an environment problem; no D10 source was changed to fix it. Both copies were confirmed to load with no console errors before comparing.

The two copies were compared on Savings, Splurge, Send, Shared wallets, Leaderboard and Settings (real network, same fake wallet, same account), comparing page height, sideways scroll, position and size of every card, all text, and the picture.

| Run | Pairs | Result |
| --- | --- | --- |
| 1366x768 and 390x844, dark and light | 24 | 21 identical (height, cards, text), 3 DIFF: Shared 390 dark (1417 vs 1472), Shared 390 light (1472 vs 1343), Leaderboard 390 light (1434 vs 1310) |
| 1440x900, dark | 6 | 6 identical |
| Re-run of Shared and Leaderboard at 390, dark and light, old vs new | 4 + 4 | all identical (twice) |
| Old vs old, new vs new (same four pages) | 4 + 4 | all identical |

The 3 DIFF rows did not reproduce in two repeats and the same pages are identical when the old copy is compared with itself and the new copy with itself. In those first runs the pages were captured while their data was still loading (the first load after a fresh cache is slow), which changed the heights. I treat them as loading-time variation, not a regression, but I cannot prove the cause beyond that they did not come back.

Pictures: in all other pairs the pictures differ by at most 0.013% of pixels and only in the header rows (roughly rows 54 to 86), which hold live values (balance and address chips); many pairs are pixel-identical. No sideways scroll on any of these pages in either copy.

Not compared: Savings, Splurge, Send, Shared wallets, Leaderboard and Settings at 1920x1080, in English, and in light mode at 1440x900. Their behaviour (clicks, transactions) was not tested, only layout and text; none of those files were changed in D10 (D10 changed only `index.css` and the text files for them, by adding rules and keys).

## 6. Final code checks (run after the last edit)

| Check | Command | Exit | Result |
| --- | --- | --- | --- |
| TypeScript | `bunx tsc --noEmit` | 0 | no errors |
| Lint | `bunx oxlint --type-aware src scripts` and `bunx oxlint .` (no `--fix`) | 1 and 1 | 0 warnings, 2 errors in each run. Both errors were there before D10: `GroupWheel.tsx:76` and `FreeSavingsPanel.tsx:108` (react immutability rule), files D10 did not change. No new lint message from D10 files or from the D10 scripts |
| Tests | `bun test tests` | 1 | 141 pass, 1 fail, 142 tests in 23 files. The failing test is "mascot code stays private and offline > no network calls, no keys, and no access to notes or amounts"; it reads a hard-coded path and also failed before D10 (and D9) |
| Build | `bunx vite build --outDir /tmp/d10-dist --emptyOutDir` (there is no `build` script; the output folder was moved only to keep the repo clean) | 0 | 9083 modules, built in 20.5 s. Warnings: a comment-position warning inside a dependency (`@base-org/account` / `ox`), and chunks over 500 kB (largest 1,597.73 kB, existing) |

Old and new errors: no new error from D10 in any check. Old errors still present: the 2 lint errors and the 1 failing test above.

## 7. Known issues and what is not verified

- Old problems left alone: the 2 lint errors, the failing mascot test, the large bundle, and the pending-upgrade wording from D9.
- The full-page screenshot tool sometimes shrinks the browser to 1x1 for a moment, which makes the app switch layout and lose its open page; the script redoes the run (up to 5 or 8 attempts) and prints each redo. 129 redos happened across these batches. Those redos hide nothing about the app: they are detected from the window size, and the same app state is shown again.
- Test data is lab data. The fake network answers only the Group Fund contract, the USDC balance and allowance, and logs; the real contract was not exercised. Real chain behaviour, real wallets and real signing were not tested.
- Per-state expectations were checked by reading the run output, not by automatic assertions.
- States in languages, themes and sizes outside the matrix in section 4 were not run (for example vote success and wheel waiting in English or light).
- I did not check keyboard use, screen readers, real phones or other browsers.
- On the history error page the goal line shows "-" when the fund name and goal are unknown (no cached events); this placeholder was already used before D10.
- The regression covered layout and text only, and not Savings, Splurge, Send, Shared wallets, Leaderboard or Settings in English.
- Pictures take about 100 MB in `docs/d10`.

## 8. Cleanup

The dev servers on ports 4174 and 4176 and the temporary old copy `/tmp/wt` were stopped and removed after this report and the logs were saved. `refs/checkpoints/d10-before` is kept.
