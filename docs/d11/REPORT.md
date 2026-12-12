# D11: Leaderboard UI redesign

Scope: only the Leaderboard page. Ranking maths, hooks, data sources, wallet use, localStorage keys and the translation structure are untouched. No contract, ABI or `config.ts` change. Not pushed, not deployed.

## Summary

The page now follows the layout used in D7 to D10: two columns (7 and 5 of 12) from 944px of room, one column below that.

- Left column: the filters card (the same three rankings and three time ranges), then the board.
- Right column: a "Your rank" card with your position, then the hide switch and the explanation of how the board is read.
- On a phone the order is: your rank, filters, board, hide switch.
- Top three rows have a gold tint with a crown, silver or bronze icon. Your own row has a mint border and a "You" chip. Ties share a rank, as before.
- The board has a small header row (rank, wallet, the chosen ranking) and a skeleton while it first loads.
- Reading progress, the error message, the empty state and the "deploy block unknown" notice are restyled, with the same texts.
- The "Your rank" card shows only values that the board already has: your rank and value, how many people are on the board (the number of rows), and the top value (the first row). Nothing else was added.

## Files changed

| File | Change |
|---|---|
| `src/components/Leaderboard.tsx` | Layout and styling rewritten. The logic block (state, `buildBoard` call, `shown`, `myRow`, `myBelow`, `loadingFirst`, `left`, `empty`) is byte-identical to before (21 lines, compared). One display-only helper added (`useValueText`, the same unit text the rows already used). |
| `src/i18n/en.ts`, `src/i18n/vi.ts` | 5 new keys each: `rank.connectPrompt`, `rank.participants`, `rank.leader`, `rank.colRank`, `rank.colWallet`. No key removed or renamed. |
| `docs/d11/states.mjs`, `docs/d11/pages-check.mjs` | Test scripts (new). |
| `docs/d11/states/`, `docs/d11/pages/` | Screenshots and comparison output (new). |
| `docs/d11/REPORT.md` | This report. |

No change to `src/lib/leaderboard.ts`, `src/lib/chainScan.ts`, `src/hooks/useLeaderboard.ts`, `src/lib/prefs.ts`, `src/index.css`, `src/App.tsx`, `src/config.ts`, ABIs or contracts. The page reuses the layout classes added in D7 (`splurge-*`), so no CSS was added.

## Existing behavior (before D11), and what was kept

- Three rankings: longest streak, progress (%), days drawn. Three time ranges: this week, this month, all time. Default: streak, all time.
- Ranking by `buildBoard`: only people who drew in the range are listed, values sorted high to low, ties share a rank (1, 2, 2, 4), at most 50 rows shown. If you are below row 50 your row is shown separately under "Your rank".
- "Hide me" switch: hides only your own address on this screen (key `lucky365-hide-board:<address>`).
- Data: `DrawRevealed` events read from the chain in the browser, cached in `lucky365-board:<contract>`, with a progress bar while reading, a Refresh button, an error with Try again, and a notice when the deploy block is unknown.
- All of this is kept. `tests/leaderboard.test.ts` and `tests/chain-scan.test.ts` (13 tests) still pass.

## Test coverage and results

Made with a stand-in wallet and a stand-in network. Nothing was signed or sent. The board's data in the tests is lab data: made-up draws written into the browser's storage in the format the app already uses, with the block number pinned so the app does not scan the chain. The "real" run uses no stand-in data. Script: `docs/d11/states.mjs`.

Total: 88 runs, all passed the automatic checks (no sideways scroll, no element sticking out of the screen, no page error, ranks never decrease down the list, values never increase, equal values share a rank).

| Group | Runs | Coverage |
|---|---|---|
| Vietnamese, dark, 1440x900 and 390x844 | 32 | all 16 states below |
| Vietnamese and English, dark and light, 1920x1080, 1440x900, 1366x768, 390x844 | 32 | connected with a mid rank (tie), connected with a rank below the first 50 |
| English, light, 1440x900 and 390x844 | 24 | empty, error, hidden, loading with progress, refreshing, progress ranking, disconnected, rank 1, not listed, error with old data, this week, days drawn |

States checked: wallet not connected; connected and ranked in the middle with a three-way tie (rank 5); ranked first; ranked below row 50 (shown separately, rank 58); connected but not on the board; hidden from the board; progress ranking; days-drawn ranking; this-week range; empty board; loading before any progress is known; loading with the progress bar; refreshing with old rows kept; error with no data; error with old data kept; real Arc Testnet data with no stand-in.

Checked values: rank order and ties (for example 41, 33, 33, 28, 21, 21, 21, and you at 21 all show rank 5); your row is marked exactly once, with the correct rank; the "Your rank" card matches your row; the progress ranking shows percent with one decimal.

Languages and themes: Vietnamese dark and light, English dark and light were all run for the connected states. The other states were run in the combinations in the table.

Screenshots are in `docs/d11/states/`. I looked at: connected 1440x900 dark Vietnamese, rank below 50 at 390x844 dark Vietnamese, and connected 1366x768 light English. I did not look at all of them.

## Regression against the D11 checkpoint

The checkpoint is `refs/checkpoints/d11-before` (commit `f2743ec`, the tree before any D11 edit); a copy of `src` was run on a second server and compared with the new build. Script: `docs/d11/pages-check.mjs`. Savings, Splurge Wallet, Send Money, Shared Wallets, Group Fund and Settings, at 1366x768 and 390x844, dark and light: 24 pairs. Measured: page height, sideways scroll, position and size of every card, and all text.

- 23 pairs identical on every measurement.
- 1 pair differed on the first run: Settings, 1366x768 dark, height 1860 against 1874. Run again on its own, the same pair was identical (1874 and 1874), and so was a build compared with itself. It was a load-time difference, not a code change.
- Screenshots of the compared pages are in `docs/d11/pages/`. They do not match byte for byte even for pages the change cannot reach, so the measurements, not file hashes, are the evidence.

## Final commands

| Check | Result |
|---|---|
| `bunx tsc --noEmit` | 0 errors |
| `bunx oxlint --type-aware src scripts` (no `--fix`) | 2 errors, both old (see below) |
| `bun test tests` | 141 pass, 1 fail (old) |
| `bun test tests/leaderboard.test.ts tests/chain-scan.test.ts` | 13 pass, 0 fail |
| `bun run build` | `Script not found "build"` (the project has no build script; old) |
| `bunx vite build` | built in 22.5 s, exit 0; warning: a chunk larger than 500 kB (old) |

Errors from before D11 (same as in D7 to D10, none added by D11):
- Lint: `src/components/GroupWheel.tsx:76` and `src/components/FreeSavingsPanel.tsx:108` (a variable reassigned in an effect).
- Test: `tests/mascot.test.ts` reads files from the fixed path `/home/user/app/...`, which does not exist because the project sits in `365lucky/`.
- Build: no `build` script in `package.json`; the bundle warning is about size.

Errors introduced by D11: none.

## Known issues and unverified areas

- The real-data run (no stand-in) showed an empty board after 9 seconds. The app reads only the most recent 30,000 blocks because `VITE_SAVINGS_DEPLOY_BLOCK` is not set in this environment, so the "deploy block unknown" notice applies. I did not confirm whether the real chain had draws in that window or whether the read was still running, so I cannot say what the production board will hold.
- A real, long scan from the contract's deploy block was not tested, so the progress bar was only seen with the stand-in network (it showed 0 of about 30,000 blocks, then waited).
- Refresh, Try again, the empty-board draw button and the hide switch were not clicked in the first round. They were exercised in the final smoke test below.
- Keyboard use, screen readers, other browsers and a real phone were not tested. Colour contrast was judged by eye in the few screenshots I opened, not measured.
- Screenshots: I opened three of the 80+ files in `docs/d11/states/`. The rest were checked by the automatic measurements only.
- The "Your rank" card is a reading of the existing rows (your row, the number of rows, the first row). It is not a new ranking, but it is new on screen, so please confirm you want it.
- The Settings 1366x768 dark pair differed once (height 1860 against 1874) and was identical on a second run; I attribute it to load timing, not to the change.
- Clean-up: the comparison server on port 4177 and its temporary copy were removed. The dev server on port 4174 is still running. A copy of the pre-D11 `src` is kept in `/tmp/d11-backup` and the checkpoint ref `refs/checkpoints/d11-before` is kept locally.
- Not pushed to GitHub, not deployed. The Netlify site still holds the D8 build.

## Final smoke test (after review)

Review outcome: the redesign and the "Your rank" card were accepted. This round only tested behaviour; nothing was redesigned.

Script: `docs/d11/smoke.mjs`. It drives the page in a real browser with a stand-in wallet and a stand-in network. The wallet refuses every signature and counts the attempts. The network answers the block number and the event logs from settings the test changes while the page is open. The board data is lab data written into the browser's storage. Nothing real was signed or sent.

Result: 59 checks, 59 passed, 0 failed. (A first run reported 2 failures. Both were a mistake in my check, which counted an empty always-present notice region as a visible notice. The page behaved correctly. I fixed the check and ran everything again.)

| Test | English | Vietnamese | What was checked |
|---|---|---|---|
| Refresh | pass | pass | Button disabled and a progress notice shown while reading; enabled again and notice gone at the end; one new event-log request; same 15 rows and same "Your rank" card; no error. |
| Try again | pass | pass | With the network failing: error notice, no rows. Pressing Try again reads again (4 requests, one per block range) and shows the error again. Once the network answers, Try again clears the error. |
| Draw button (empty board) | pass | pass | The empty board offers "Draw today's number". Pressing it opens the savings page. Signing attempts: 0. |
| Hide switch ("Hide me from the leaderboard") | pass | pass | Off to on: your row leaves the list (15 to 14 rows), the card shows the hidden notice and no rank, the setting is stored in the existing key. A reload keeps it. On to off: you are back and the stored setting is removed. Also run on a 390x844 phone screen (English). |
| "Your rank" card, ranked | pass | pass | #5 with 21 days. |
| "Your rank" card, unranked | pass | pass | Dash and the "not on the board for this time range" notice. |
| "Your rank" card, empty board | pass | pass | Dash, 0 on the board, no rank. |
| "Your rank" card, loading | pass | pass | Placeholders instead of numbers, no rank. |
| "Your rank" card, error | pass | pass | Dash in the card; the error notice with Try again shows in the list. |
| "Your rank" card, hidden | pass | pass | The card explains you are hidden and shows no rank. |
| No wallet | pass | pass | The card asks you to connect a wallet. |
| Global hide-balance setting on | pass | pass | The "Your rank" card is not masked, because it shows days and not money. |

Notes on what could and could not be tested:
- "Hide-balance switch": the Leaderboard has one switch, "Hide me from the leaderboard". I tested that. The page has no balance eye button; the app-wide hide-balance setting exists elsewhere, and I tested only that turning it on does not mask the "Your rank" card.
- The existing draw button on the Leaderboard is the empty-board "Draw today's number" button, which only opens the savings page. I tested it. I also tried to follow it through to a real draw on the savings page with the refusing wallet, but this test wallet had no draw available at that moment (its plan state), so there was no spin button to press. The signing path (Stop, then the wallet refusing) was therefore not exercised. Signing attempts across the whole run: 0 for the Leaderboard buttons.
- The loading card was tested with the network's block-number answer delayed by 30 seconds, and the list's progress notice with a delayed log answer (in the Refresh test).

No change to behaviour, checked against the checkpoint `refs/checkpoints/d11-before`:
- The only files changed are `Leaderboard.tsx` and 5 added keys each in `en.ts` and `vi.ts`. `git diff` for `src/lib`, `src/hooks`, `src/abi`, `src/config.ts`, `contracts` and `tests` is empty.
- The block of logic in `Leaderboard.tsx` (state, `buildBoard` call, `shown`, `myRow`, `myBelow`, `loadingFirst`, `left`, `empty`, 21 lines) is identical to the checkpoint version.
- The imports of hooks, library files and wagmi are the same as before. The file contains no contract read or write, no transaction call and no direct storage access.
- The 13 leaderboard and chain-scan unit tests pass; typecheck is clean.

Defects found in this round: none in the app. Nothing was pushed or deployed, and D12 was not started.
