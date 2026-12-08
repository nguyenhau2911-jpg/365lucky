# D1/D2 layout refinement: report

Scope: only the page frame (sidebar, content width, the first row of the home page). No logic, contract, hook, formula, stored data or existing i18n key changed. D3 not started: NumberBoard, HistoryCard, the chart and the badges are untouched.

## 1. Files changed

| File | What changed |
|---|---|
| `src/lib/sidebar.ts` (new) | The folding rules as plain functions: saved value, automatic state with the two limits, effective state |
| `src/lib/prefs.ts` | The sidebar store now knows "your choice" and "what the window size says" (same storage key `lucky365-sidebar-collapsed`, same `1`/`0` values) |
| `src/components/SideNav.tsx` | Fold button moved to the sidebar edge, level with the logo; the bottom area now holds only Settings; spacing classes |
| `src/components/AppShell.tsx` | The content wrapper became a layout container (`page-container`) |
| `src/App.tsx` | First row uses the new grid; rows below keep their old behaviour |
| `src/index.css` | `.side-nav` spacing (tighter under 700px tall), `.page-container`, `.page-grid-fit` (7:5 by content width) |
| `src/components/ProgressCard.tsx` | Stat labels wrap instead of being cut with "..." in a narrow card |
| `tests/sidebar.test.ts` (new) | Rules for the saved value, the two limits, no flicker, crossing the edge back and forth |
| `docs/d2/refine-check.mjs` (new) | Real-browser check: six sizes x two themes x three sidebar modes, button actions, a window drag test |
| `TESTING.md`, `docs/d2/refine/`, this report | Manual checklist, screenshots and numbers |

## 2. The real breakpoints

| What | Rule |
|---|---|
| Sidebar or drawer | Window 1024px or wider: fixed sidebar. Under 1024px: drawer menu (unchanged from D1) |
| Sidebar folds by itself | Window under 1280px. Opens again from 1296px. Between 1280 and 1295 it keeps whatever it was (no flicker). Checked on the resize event once per frame |
| Your choice | The round button on the sidebar edge. A saved choice (`1` folded, `0` open) always wins. Pressing it to return to what the window size would do clears the choice, so it is automatic again |
| Top cards side by side (7:5) | When the **content area** is at least 944px wide (a container query on the content, not the window). With the sidebar folded that is a window of about 1080px; with it open, about 1256px |
| One column | Content area under 944px. So an open 248px sidebar in a 1093px window gives one column of 781px instead of two cramped cards |
| Rows below the first (badges, chart, board, history) | Unchanged: two columns from a 1280px window, one capped column (768px) below |
| Sidebar height | Spacing tightens under 700px tall. The page list scrolls by itself only when it truly cannot fit; Settings stays at the bottom |

## 3. Card widths measured (Chromium, dark theme, automatic sidebar; the explicit rows show the sidebar kept open)

| Window | Sidebar | Content area | Columns | Draw card | Progress card |
|---|---|---|---|---|---|
| 1093x620 | 72 (auto) | 957 | 12 | 550 x 446 | 387 x 446 |
| 1093x620 | 248 (open by you) | 781 | 1 | 781 x 376 | 781 x 417 |
| 1229x650 | 72 (auto) | 1093 | 12 | 629 x 417 | 444 x 417 |
| 1229x650 | 248 (open by you) | 917 | 1 | 917 x 376 | 917 x 417 |
| 1280x720 | 248 | 968 | 12 | 556 x 446 | 392 x 446 |
| 1366x650 | 248 | 1054 | 12 | 607 x 417 | 428 x 417 |
| 1920x950 | 248 | 1480 | 12 | 855 x 417 | 605 x 417 |
| 1920x1080 | 248 | 1480 | 12 | 855 x 417 | 605 x 417 |

The two cards always have the same height. Left and right spans match 7 and 5 of 12 columns to within 2px in every case.

## 4. Sidebar on short windows

| Window height | Sidebar open | Sidebar folded |
|---|---|---|
| 620 and 650 | no scrollbar, every page, Settings and the fold button visible | same |
| 600 | no scrollbar | no scrollbar |
| 560 | list scrolls by 5px, Settings still at the bottom | no scrollbar |
| 500 | list scrolls by 65px alone, Settings pinned | list scrolls by 22px alone, Settings pinned |

Before: the list started scrolling below about 655px (the fold button took 48px). Now it needs about 565px.

## 5. What was checked

- `CHECK=1 bun docs/d2/refine-check.mjs`: **all passed**. 36 combinations (six sizes x dark/light x automatic/open/folded). For each: no sideways scroll, sidebar width as expected, no nav item cut or outside the window, no scrollbar from 600px tall, cards side by side exactly when the content area is 944px or more with 7:5 widths, equal heights, no text cut with "...", the fold button works and restores, Settings opens, and the home page opens again.
- Window drag: 66 widths from 1500px down to 1000px, back up, then tiny steps around 1280 to 1296 in both directions. The sidebar changed exactly 5 times (down, up, and three crossings of the edge), never in between; the layout matched the content width at every step; no sideways scroll at any width.
- `docs/baseline/shell-smoke.mjs` (21 page and drawer checks): passed. The saved fold choice still survives a reload.
- Lint 0 warnings and 0 errors, typecheck clean, 135 unit tests pass (5 new), production build succeeds.
- Screenshots: `docs/d2/refine/` (every size in dark and light with the automatic sidebar, plus open and folded examples). Numbers: `docs/d2/refine/refine-results.json`.

## 6. Left over

- Below a 1280px window the rows under the first row are still one capped column (768px) while the first row can be two full-width columns. They line up again in D3/D4.
- A browser that saved `0` (open) in D1 keeps the sidebar open at every width until you press the fold button twice (fold, then open) to return to automatic.
- The Chromium used here shows overlay scrollbars, so a classic Windows scrollbar (about 15px) was not seen on the sidebar list. It only appears when the window is below about 565px tall.
- A window narrower than 1024px uses the drawer menu, as before. The 944px content limit only applies from 1024px up.
- The progress card is 446px tall (not 417px) when the content area is under about 970px, because its labels and amounts wrap.
- The "Built with Arc Studio" label in the bottom-right corner belongs to the platform and can cover the lower part of a card in short windows.
