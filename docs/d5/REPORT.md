# D5: final polish of the Savings page

Polish only. The hooks, the transactions, the contract, the formulas (chart, history, board, withdrawal rules, badge conditions), the saved data and the text keys that already existed are untouched. No component was removed. Nothing in the app uses made-up data (the cases a test wallet is not in were drawn in the lab under `docs/d4/lab`, which is not part of the app).

## What the audit found (real browser, six sizes, both themes, both languages) and what was done

| Finding | Before | After |
|---|---|---|
| Text with too little contrast | several cases: the "Chưa mở" tag and the empty history tile (4.1 to 4.4), the mint tags and "Có thể rút ..." on the light theme (3.1 and 3.9) | none (0) |
| Card titles | three looks: a 12px capital label, a 20px heading ("Lịch sử"), a small greeting heading | one: the same 12px capital label on every card, each a real `h2` (the greeting is plain text) |
| Page outline | only 3 headings, the chart, badges and board titles were not headings | `h1` for the page, an `h2` for every card |
| Chart shape | 557 × 590, nearly square, with a gap under it | 557 × 446 (about 5 to 4); 805 × 274 on a wide card; never flatter than about 3 to 1 |
| Chart with 365 days | 365 dots on the line, crowded | days with a deposit become small marks along the bottom when they are crowded; all 365 are still there and readable by hover or arrow keys |
| Badges | 82px rows with a "Chưa mở" tag; one column at 1920px | one line each (icon, name, bar with "3/7", or the share button), two columns from 520px of room, so also at 1920px; the "not yet" state is still said (outlined icon, bar, and read out by screen readers) |
| Hover on rows | history and badge rows did not react | all of them get the same soft highlight |
| Keyboard focus | checked | every one of the first 90 tab stops shows a visible focus mark, on all 12 page views |
| Sidebar on a short window | checked in D2 | still no scrollbar from 600px tall; the list scrolls alone only below 565px |

Left as they are, on purpose:
- The wallet button ("0xe9Df....525a", 157 × 40px) and the four 3px "$" marks come from the wallet library, not from this app.
- The "Built with Arc Studio" label is added by the platform and was not touched. At the end of the page nothing is under it (the page leaves 128px; the label needs 52px). While you scroll it passes over whatever is at the bottom right, which cannot be avoided.

## Files changed
`src/index.css` (mint text colour for both themes, badge rows, row hover), `src/components/Accordion.tsx` (the title is a heading with the button inside it), `ProgressChart.tsx`, `Achievements.tsx`, `ProgressCard.tsx` (title is an `h2`, mint text colour), `HistoryCard.tsx` (title style, empty tile colour), `Greeting.tsx` (greeting is plain text), `DrawCard.tsx` (one colour), `TESTING.md`, and the checks and pictures in `docs/d3`, `docs/d4`, `docs/d5`.

## Results (real browser)
- `bun docs/d4/page-check.mjs`: 12 views in Vietnamese and 12 in English, all passed: the three rows share the same 7 to 5 columns (1366px: 607 + 428; 1920px: 855 + 605; 1093px: 550 + 387), the same edges, 20px between rows, equal heights in each row, no sideways scroll, no nested scroll except the history list, no text cut off, no console errors.
- `bun docs/d3/board-history-check.mjs` (board and history), `bun docs/d2/refine-check.mjs` (sidebar and the one-column switch, 36 views and the drag test): all passed again.
- `bun docs/d5/audit.mjs` (12 views): contrast 0 problems, focus 0 missing, touch targets only the wallet button, nothing cut.
- Lint 0, typecheck 0, 142 unit tests, production build done.

Pictures: `docs/d5/check-vi/` (the whole Savings page at all six sizes, both themes; each row at 1366px and 1920px), `docs/d5/check-en/`, and the badge/chart cases in `docs/d5/lab-shots/`.

## Still open
- The wallet button is 40px tall and the wallet library gives no setting for it.
- At 1920px the two cards of the chart row have about 50px of free space at the bottom of the badge card.
- Only one test wallet with real data; the all-badges and one-deposit cases come from the lab.
