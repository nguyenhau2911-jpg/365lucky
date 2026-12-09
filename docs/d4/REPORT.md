# D4: chart, badges and the whole Savings page

Only the chart, the badges and the page layout changed. The draw card, the progress card, the number board and the history were not touched (their components are unchanged). Nothing about the contract, the hooks, the formulas, the saved data or the existing text keys changed.

## What changed

**Chart (`ProgressChart.tsx`)**
- The data is the same day-by-day series as before (`cumulativeSeries`, same inputs, same formula). No new number was added.
- It now draws at the real size of its card (a small hook measures the card), so the text is always 12px and readable at 1366px and at 1920px. Before, a fixed 320px drawing was stretched, so the labels became huge on a wide card.
- Top left: the amount for the day you are looking at (the latest day until you move over the chart) and the date range.
- Three guide lines with their amounts (nothing, half, the most so far). Room on the left grows with long amounts, so nothing is cut.
- Five or six dates along the bottom, spaced so they never touch.
- A mint dot on every day with a deposit, the first deposit named, the latest amount in a tag. Gold line and area, mint for the deposits (success).
- Move over the chart, or press the arrow keys, Home, End, to read any day; Escape or leaving clears it. The chart had no filter or other interaction before, so nothing was removed.

**Badges (`Achievements.tsx`)**
- A bar at the top counts the earned badges (the same "Đã mở n/8 huy hiệu" text as before).
- Earned badge: filled in its colour with a check, its name, what it is for, and the share button (44px).
- Badge still to earn: the same icon as an outline in its colour (not greyed out), its name, a progress bar with "Tiến độ x/y" and the "Chưa mở" tag.
- The same eight badges, the same conditions and the same share picture. Two columns when the card is wide enough (560px of room), one column otherwise.

**Page layout**
- All three rows use the same 7 to 5 split. The chart and the badges moved from two equal halves to 7 and 5, and the two cards of each row share one height.
- One column, for every row at once, when the content area is under 944px (the same container rule as before). The chart comes before the badges when stacked.
- Both cards of the row still fold on a phone and a tablet and are open by default on a wider screen.

## Files changed
`src/components/ProgressChart.tsx`, `src/components/Achievements.tsx`, `src/components/Accordion.tsx` (a `fill` option so a folded card can use the height of its neighbour; nothing changes without it), `src/hooks/useElementSize.ts` (new), `src/App.tsx` (the second row only, and one unused import), `src/index.css`, `src/i18n/en.ts` and `vi.ts` (two new keys), `TESTING.md`, and `docs/d4/` (checks, pictures, this report).

## Result in a real browser (`CHECK=1 bun docs/d4/page-check.mjs`, both themes, six window sizes)

| Window | Content | Row 1 draw + progress | Row 2 chart + badges | Row 3 board + history | Chart |
|---|---|---|---|---|---|
| 1093×620 | 957 | 550 + 387 | 550 + 387 | 550 + 387 | 500×607 |
| 1229×650 | 1093 | 629 + 444 | 629 + 444 | 629 + 444 | 579×590 |
| 1280×720 | 968 | 556 + 392 | 556 + 392 | 556 + 392 | 506×607 |
| 1366×768 | 1054 | 607 + 428 | 607 + 428 | 607 + 428 | 557×590 |
| 1440×900 | 1128 | 650 + 458 | 650 + 458 | 650 + 458 | 600×590 |
| 1920×1080 | 1480 | 855 + 605 | 855 + 605 | 855 + 605 | 805×590 |

All passed: the same left edge, column widths and right edge on the three rows, 20px between the rows, the two cards of each row the same height, no sideways scroll, no scrolling area inside the page other than the history list, no text cut off, chart labels (all 12px or more) never overlapping, eight badges with earned ones marked and the others showing progress, the hover and the arrow keys reading a day, and no console error.

Pictures: whole page in `docs/d4/check/*-page.png`, the chart/badges row in `docs/d4/check/*-row2.png`. Cases a test wallet is not in (no deposit, one deposit, a finished plan with all eight badges) are in `docs/d4/lab-shots/`, drawn by a lab in `docs/d4/lab/` that is not part of the app.

## Still open
- The chart takes the height of the badges beside it (about 590px), so on a narrow card it is nearly as tall as it is wide.
- The badges stay one column at 1920px (the card has 557px of room, the two-column rule needs 560), so that row is as tall as at 1366px.
- A finished plan has 365 deposit dots on the line, which look dense but stay readable (the dots shrink above 120 days).
- The platform's "Built with Arc Studio" label can cover the bottom right corner of a card on a short window.
- Only tested with the test wallet and the lab; no real second wallet with more badges.
