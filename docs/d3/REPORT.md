# D3: number board and history

Only the look and the way things are laid out changed. The data, the draw logic, the history formulas, what is saved in the browser and the translation keys already in use are untouched.

## What changed

**Number board** (`NumberBoard.tsx`)
- Four blocks as tabs: 1-100, 101-200, 201-300 and 301-365. The last block holds exactly 65 numbers. Each tab shows "used / total" and a thin mint bar.
- Ten numbers to a row (five when the card is narrower than 480px), every cell the same size, 6px between cells. Cells are 45px (1280 and below) up to 67px (1920).
- States: paid (mint, a small check), waiting to send (gold, a small clock), not drawn (outlined), today (blue ring), latest draw (gold ring), 300 and up (dashed border). One small mark per cell at most. The legend explains each.
- The filter (All / Used / Not drawn) now dims the cells that do not match instead of removing them, so each block keeps its shape.
- "Go to number" is kept: it opens the right block, selects the cell and focuses it. A bad number shows an error. The arrow keys, Home and End move between the four tabs.
- The detail of the chosen number is kept (below the grid, so the grid never jumps).

**History** (`HistoryCard.tsx`)
- A timeline: a line down the left with one dot per day (mint paid, gold waiting, red missed).
- Missed days that follow each other are folded into one line ("Bỏ lỡ 6 ngày liên tiếp", with the date range). Open it to see every day, each one still opens its own detail. Several folded lines can be open at once. A single missed day stays a normal line.
- "Xem thêm (n)" shows the next 14 lines, so old history is still reachable. The filter counts (All, Sent, Waiting, Missed) are the true counts and do not change when lines are folded.
- On a narrow card the status label shortens to its icon (the colour and the icon still tell the state).

**Layout** (`App.tsx`, `index.css`)
- The board and the history use the same container-query grid as the top row: 7 and 5 columns once the content area is 944px wide, one column below.
- Side by side they share one height. The history list is the only thing that scrolls (on its own, inside its card). In one column nothing scrolls inside the page.

## Files changed

`src/components/NumberBoard.tsx`, `src/components/HistoryCard.tsx`, `src/components/Accordion.tsx` (one optional title class), `src/App.tsx`, `src/index.css`, `src/lib/board.ts` (adds `zoneOf`), `src/lib/history.ts` (adds `collapseMissed`; the existing functions are unchanged), `src/i18n/en.ts` and `vi.ts` (three new keys: `history.missedRun`, `history.more`, `board.jumpPhShort`), `tests/board.test.ts`, `tests/history-collapse.test.ts` (new), `TESTING.md`, and under `docs/d3/`: this report, `board-history-check.mjs`, `lab-shots.mjs`, `lab/`, `check/` and `lab-shots/` (pictures).

Not touched: `DrawCard`, `ProgressCard`, `ProgressChart`, `Achievements`, `useSavings`, `useSavingsTx`, the contracts and the ABI.

## Measured in a real browser (dark; light gives the same numbers)

| Window | Content area | Board | History | Cell | Per row |
|---|---|---|---|---|---|
| 1093 × 620 | 957 | 550 × 912 | 387 × 912 | 45px | 10 |
| 1229 × 650 | 1093 | 629 × 911 | 444 × 911 | 53px | 10 |
| 1280 × 720 | 968 | 556 × 918 | 392 × 918 | 45px | 10 |
| 1366 × 768 | 1054 | 607 × 917 | 428 × 917 | 50px | 10 |
| 1440 × 900 | 1128 | 650 × 932 | 458 × 932 | 55px | 10 |
| 1920 × 1080 | 1480 | 855 × 1052 | 605 × 1052 | 67px | 10 |

- Blocks hold 100, 100, 100 and 65 numbers (365 in all) at every size.
- The board and the history have the same height at every size, and the board is 7 columns wide.
- Before D3 (measured at D0, 1366px) the board alone was about 3200px tall and the history about 2340px. Now the pair is 917px tall.
- With the test wallet's history, 4 folded lines hold 6, 8, 2 and 3 missed days (19 days) plus one single missed day: 20 missed days on screen, and the filter says 20. 10 paid days on screen, the filter says 10.
- Spacing between cells is the same across and down (within 1px). No sideways scroll, no nested scroll except the history list, no text cut off with "...", no text under 12px in the two cards.

## Cases the test wallet is not in

The wallet used for the real-browser checks has only paid days. The design lab (`docs/d3/lab`, never part of the app) draws the real cards with made-up data for: a deposit waiting today (gold clock cell), a plan with a hundred days and many gaps, a plan just started, and a finished plan (365 paid). Pictures are in `docs/d3/lab-shots/`.

## Checks

Lint and typecheck 0 errors, 142 unit tests pass (7 new), production build passes, and the real-browser check passes for the six sizes in both themes.

## Still open

- The top row is 7:5 and the board row is 7:5, but the badges and chart row between them is still 6:6 (D4), so the column edge does not line up between rows.
- Below a content width of 944px the board sits above the history; in that case the history grows with its lines (14 at first) instead of scrolling.
- Cells are 45px at the narrowest two-column width (1093 and 1280): just over the usual 44px target, with 6px between them.
- The Testnet strip and the platform's "Built with Arc Studio" label can cover a corner of the cards in screenshots of a short window.
- A real wallet with a waiting (pending) deposit was not available, so that state was checked in the lab only.
