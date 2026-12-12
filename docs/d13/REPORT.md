# D13: full QA and pre-release check

Date: 2026-12-12. Code under test: commit `f9ffe2c`. All source changes of this run are in that commit; a few test-script edits, the saved logs and this report are not committed yet. Nothing was pushed or deployed by me, no real transaction was signed, and no contract, ABI or `config.ts` was changed. Checkpoints `refs/checkpoints/d13-before` (and all older ones) are kept.

## 1. Executive summary

**Verdict: READY WITH KNOWN ISSUES.** No confirmed functional or interaction-safety defect remains. One was found and fixed (a floating action bar covering a button on Savings at 390px). The known issues are listed in section 13; none of them can sign or send anything by mistake.

- Defects found and fixed in D13 (each re-tested): the Savings phone overlap; "Not started" and "No history yet" shown while the plan was loading or the network was down; `<html lang>` always "en"; unreadable test-network banner in the light theme; pale gold unit text and a few other light-theme contrast failures; a menu button squeezed to 23px; small tap targets. Commit `0cfb5ee` (made outside this run) also changed how saved data is read in `transfers.ts` and `txlog.ts`, the tap targets, and added two test files; I ran its tests but did not review that code line by line.
- Wallet and transaction safety (fake wallet, fake network): 27 of 27 checks passed on the final build. Repeated presses never make a second signing request.
- Seven-page UI matrix (140 runs, committed results): no sideways scroll, overflow, clipped text, broken text, page error or wrong theme.
- Final code checks: typecheck 0 errors; lint only the 2 old errors; tests 148 pass, 1 old failure; build succeeds.
- Not re-run after the last edits (stated again in section 13): the Group Fund suite, the 140-run matrix, the seven-page comparison against `f2743ec` and the full accessibility scan. Their saved results come from builds made before the final fixes.

## 2. What was tested, and where the results are

| Area | Script (in `docs/d13/`) | Run on |
|---|---|---|
| 7 pages x 5 sizes x 4 theme/language, 140 runs | `matrix.mjs`, `matrix/results.json` | build before the final fixes |
| Phone tap and hit test (Savings overlap) | `hittest.mjs`, `tapfix.mjs` | final build |
| Wallet, transaction, network and storage safety | `safety.mjs`, `storage-extra.mjs` | final build |
| Savings working and error states | `savings.mjs` | final build |
| Contrast, measured from the picture | `contrast.mjs`, `contrast-group.mjs`, `a11y.mjs` | final build / earlier build |
| Keyboard focus | `focus.mjs`, `focus/results.json` | build before the final fixes |
| Tap-target sizes | `targets.mjs` | final build |
| The six D13 fixes one by one | `fixes.mjs` | final build |
| Earlier suites (Splurge D7, Send D8, Shared D9, Group D10, Leaderboard D11, Settings D12) | `docs/d7` to `docs/d12` scripts | see section 4 |
| Seven pages against the D10 end state `f2743ec` | `pages-check.mjs`, `pages/`, `pages-en/` | build before the final fixes |

## 3. Results for the seven pages

| Page | UI matrix (140 runs) | Behaviour checked | Result |
|---|---|---|---|
| Savings | clean, except the phone overlap (fixed) | working state, network down (error card and Retry), slow network, wallet without a plan, expandable sections, wallet refusing, two-tap test, tap test: `savings.mjs` 28/28 (isolated rerun), `tapfix.mjs` 24/24, `fixes.mjs` | Pass |
| Splurge wallet | clean | deposit presses, wallet reject and hang (`safety.mjs`); D7 states rerun (section 4) | Pass (D7 rerun: 32 of 32) |
| Send money | clean | three quick presses give one request, reject then retry, hash that never confirms (`safety.mjs`); D8 states earlier | Pass |
| Shared wallets | clean | cut-off and slow network, empty wallet, broken storage (`safety.mjs`); D9 states earlier: 94 runs, exit 0 | Pass |
| Group fund | clean | the same safety checks; D10 states earlier (see section 4) | Pass, D10 suite not re-run on the final build |
| Leaderboard | clean | D11 states and smoke test earlier: 59/59 | Pass |
| Settings | clean | D12 smoke test rerun on the final build: 39/39 | Pass |

The 140 runs (7 pages x 1920x1080, 1440x900, 1366x768, 768x1024, 390x844 x English and Vietnamese x dark and light) were checked for sideways scroll (0), anything outside the window (0), clipped text (0), broken text such as `undefined` or `NaN` (0), page errors (0) and the wrong theme (0). Two runs listed overlapping controls: Savings at 390px in English, dark and light: "Hide balances" under "Reset secret code". That is the defect fixed in section 5. Those results were produced by an earlier build, before the final fixes; the matrix was not run again. I looked at 6 of the 140 pictures myself earlier in D13; the rest were checked by the automatic measurements only.

## 4. Earlier suites, rerun in D13

| Suite | Run on | Result |
|---|---|---|
| D12 Settings smoke (`docs/d12/smoke.mjs`) | final build, alone | 39 of 39 passed. The one failure in the first run (hide balances) happened while other tests were running at the same time and did not repeat. |
| D11 Leaderboard states + smoke | dev server, in parallel with other runs | states exit 0; smoke 59 of 59 |
| D8 Send states | dev server, in parallel | exit 0 |
| D9 Shared wallets states (94 runs) | dev server, in parallel | exit 0 |
| D7 Splurge states (`docs/d7/states.mjs`), Vietnamese dark, 1440x900 and 390x844 | final build, alone | exit 0; 32 of 32 results (16 states x 2 sizes), 0 sideways scroll, 0 errors; signing requests: 1 in each of the 5 transaction states and in withdraw success, 0 in the others. The first run (in parallel with other tests) exited 1 because the test helper crashed on an error answer from the real network; the app was not at fault. |
| D10 Group fund states | dev server, in parallel | exit 1: the test helper reported "socket connection closed" while talking to the real network; all result lines were written, none had sideways scroll. **Not rerun on the final build.** |

Several suites were run at the same time against the public network and some helpers failed on a slow or refused answer (a test-script problem, not an app problem). Where I reran a suite alone it passed: Settings smoke (39/39) and Savings (28/28; the first, concurrent run had 4 failed checks).

## 5. The Savings phone overlap (found, fixed, re-tested)

**Defect.** At 390px, English, dark and light, at scroll position 0, the "Hide balances" button of the progress card sat under the floating "Reset secret code" bar. A tap on it reached the bar, which asks the wallet to sign.

**Cause.** On phones the main action of the first card floats in a fixed bar above the bottom of the screen at all times, and at scroll 0 that bar covers the part of the page at y 700 to 780.

**Fix** (`src/components/StickyAction.tsx`, display only, no transaction code touched). The action stays inside its card while the place where it belongs is on screen, and floats only after that place has scrolled out of view. The wrapper keeps the same height so nothing jumps.

**Before.** The hit test (`hittest.mjs`: for each visible control it asks the browser what is on top at its centre) reported at scroll 0: "Hide balances is under Reset secret code at 155,721".
**After.** The same test on Savings at 390px, English and Vietnamese, dark and light, at 7 scroll positions each, reports nothing covered at scroll 0.

**Tap test** (`tapfix.mjs`, real mouse taps at the centre of each control, fake wallet counting every signing request): 24 of 24 passed in English and Vietnamese, dark and light:
- At scroll 0 each of the 2 "Hide balances" buttons is on top at its centre, a tap toggles the balances and sends no signing request.
- "Reset secret code" at scroll 0 asks the wallet exactly once and does not touch the balances.
- Scrolled down, the action floats; one tap on it asks the wallet once. A "Hide balances" button scrolled to mid-screen still only toggles (0 signing requests).
- Two quick taps while the wallet is waiting make 1 request.

**Wider hit test, all 7 pages at 390px** (2 languages x 2 themes, scroll stops through the page): 947 controls checked, 25 found under something. All are expected overlays at scroll positions where the user can see the cover: 6 under the floating action bar, 5 under the sticky test-network banner, and the rest under the fixed "Built with Arc Studio" label (platform, bottom right). Five were at scroll 0, all under the platform label: the Send "Max" button (3 runs), the Splurge "10.00 USDC" chip (1) and one Group fund list item (1). A tap on the part of the control that the label covers opens the label's link (studio.arc.io); none of them can sign or send. See known issue 1.

**Not covered:** only the "reset secret code" state of the draw card could be tried, because the test wallet has no secret code in a fresh browser. The same component wraps the other draw states (draw, deposit due, waiting, locking); those states were not run on a phone.

## 6. Wallet and transaction safety (fake wallet, fake network)

`safety.mjs`, full run on the final build, exit 0: **27 passed, 0 failed.** The wallet refuses, rejects (code 4001), never answers, or returns a made-up hash that never confirms; every signing request is counted. Nothing reaches the chain.

- Not connected, and a wallet with no history: all 7 pages show content and nothing throws.
- Send money: three quick presses on "Confirm and sign" make 1 signing request and the button stays disabled while the wallet waits. After a rejection the page returns to "Review transfer", sends nothing by itself, and pressing again asks the wallet once more (2 requests in all). With a hash that never confirms: 3 presses make 1 request and the button stays disabled while processing.
- Splurge wallet: three quick presses on "Step 1/2: Allow" make 1 request; after a rejection the button is enabled again and a rejected notice shows.
- Network cut off: all 7 pages still show content and nothing throws. Slow network (5 seconds per answer): the pages show content straight away.
- Savings (`savings.mjs`, 28 of 28 in an isolated run): the wallet refusing, rejecting, hanging and returning a hash; the network error card with Retry; wallet with no plan.
- Signing requests from every other control in these runs: 0.
- Shared wallets and Group fund transaction states (waiting, rejected, failed, success) come from the D9 and D10 suites, not from `safety.mjs`.

## 7. Storage and data resilience

- Broken saved data in all 32 storage keys found in the code (text that is not JSON, JSON of the wrong shape, an array of junk, `null`, a huge number): all 7 pages open and nothing throws.
- `storage-extra.mjs`, 6 of 6: an unknown language alone, an unknown theme alone, empty values, `{}` and a number as theme, an unknown currency with hide-balance "maybe", and a 400-digit number in all 32 keys: all 7 pages open, the theme falls back to a valid one.
- Settings follow you across all 7 pages: light theme on every page; hidden balances masked on every page; VND shows on the Splurge wallet; after a reload the theme, currency and hide-balance are still there; no page error.
- Reload keeps language (`<html lang>` too), theme, currency and hide-balance (`fixes.mjs`, `safety.mjs`).
- My D13 edits did not touch storage keys or structures. Commit `0cfb5ee` changed how `transfers.ts` and `txlog.ts` read saved data and added tests for it (`tests/transfers-storage.test.ts`, `tests/txlog.test.ts`, which pass); I did not check whether the stored format itself changed.

## 8. Accessibility

Scan of all 7 pages, English and Vietnamese, dark and light (`a11y.mjs`, 28 page runs, earlier build) and keyboard focus (`focus.mjs`, 28 page runs on the final build):
- Controls without an accessible name: 0. Inputs without a label: 0. Images without alt text: 0. Duplicate ids: 0. Pages with exactly one `h1`: 28 of 28. Heading jumps: 0.
- Page language: `<html lang>` was "en" even in Vietnamese (found and fixed). Now "vi" in Vietnamese from the first load, changes at once when you switch, and is kept after a reload (`fixes.mjs`, 6 checks).
- Keyboard: 712 Tab stops on the final build, every one shows a visible change when it gets focus (a small picture around the control is compared with and without focus): 0 without a visible change, 0 unknown. No keyboard trap (the time field of the calendar reminder keeps focus while you move between its parts, which is normal). Tab was pressed up to 70 times per page, so not every one of the 152 controls on the Savings page was reached within that limit.
- The first scan listed 32 stops as "no visible focus"; that came from a method that only looked at the control's own style (the ring is drawn by the box around the input). The picture-based `focus.mjs` is the reliable one.
- Not tested: a screen reader, focus order judged by a person, zoom and text-size settings, reduced-motion.

## 9. Contrast (WCAG AA, 4.5:1 for normal text), measured from the picture

Direct measurements on the final build, 1440x900, English and Vietnamese. Light theme unless noted. "Before" is a direct measurement for the paid cell, sidebar and grey labels, and the scan value for the others (banner, gold text, chip counts).

| Item | Before | After |
|---|---|---|
| Test-network banner text | 2.75 (light) | 5.92 light, 9.24 dark |
| Gold "USDC" unit text on white cards | about 1.94 (light) | 5.61 to 5.68 light, 10.44 to 10.72 dark |
| Filter chip counts ("365", "33", "used", "free") | 4.31 (scan; 4.17 reported) | 5.46 to 6.36 light, 7.72 to 8.1 dark |
| Paid number-board cell | 4.22 | 4.97 |
| Sidebar group labels ("Wallets", "COMMUNITY") | 5.35 to 5.39 | 6.05 to 6.1 |
| Grey labels (the "subtle" colour) | 5.18 to 5.42 | 5.86 to 6.14 |
| Group fund page: headings, grey and muted text | not measured before | lowest 4.99 light, 5.08 dark |

Fixes: the banner text is white in the light theme; gold text uses the deeper amber in the light theme; chip counts use 80% instead of 70% opacity; the paid and pending cells use a smaller white mix in the light theme; the light-theme grey ("subtle") colour is a little deeper. The design is otherwise unchanged.

Scan values that turned out to be artifacts (the scan reads pixels under moving or overlapping parts), checked directly: "Paid" 3.84 in the scan, 4.54 measured; "Success" 4.43, 5.12 measured; "Missed" 1.2, 4.79 to 5.38 measured; the numbers "94" and "273" 1.01 and 1.07 in the scan, 12.44 measured. No item measured directly is below 4.5:1. Not measured: the pending number-board cell (none on screen with this wallet), and the scan was not rerun on the final build.

## 10. Tap-target sizes (390px wide unless noted)

| Control | Before | After |
|---|---|---|
| Menu button (all 7 pages, English and Vietnamese) | 23 x 44 | 44 x 44 |
| "now" time button | 23 x 44 | 27 x 44 (Vietnamese "bây giờ": 46 x 44); at 1440px 27 x 24 and 46 x 24 |
| "View wallet on explorer" link | under 24 px high (exact size not recorded) | 135 x 44 (Vietnamese 118 x 44); at 1440px 24 px high |
| Hide balances, Reset secret code | covered, see section 5 | tapped at their centre, 24 of 24 |

At 1440px the two small controls are 24 px high, which is the WCAG 2.2 minimum of 24 x 24; on phones they are 44 px high.

## 11. Regression

**Seven pages against the D10 end state `f2743ec`** (`pages-check.mjs`; the old copy and the current copy side by side; page height, position and size of every card, text and sideways scroll):
- Vietnamese, 1366x768, 1440x900, 390x844, dark and light (42 comparisons) and English, 1440x900 and 390x844 (28 comparisons).
- Savings, Splurge wallet, Send money, Shared wallets and Group fund: identical in every comparison (6 of 6 and 4 of 4 per page). 0 sideways scroll, 0 page errors.
- Leaderboard and Settings differ in every comparison (0 of 10), as expected, because D11 and D12 redesigned them on purpose.
- Limits: this comparison was made on the build at commit `0cfb5ee`, before the Savings phone fix and the contrast fixes. I could not repeat it here because the old copy used for it is not in this sandbox. The Savings phone fix changes Savings at phone width only (the action sits in its card at the top of the page); at 640px and wider the component returns exactly what it did before. The contrast edits change colours, not layout.
- Differences were separated into real changes (Leaderboard, Settings: intended) and none that were caused by dynamic data or timing. Group fund, which loads chain events, matched here; in earlier runs (D10 to D12) it sometimes differed from itself between two loads, and those differences were not counted as regressions.

**Theme, language, currency and hide-balance across all 7 pages:** 27 of 27 in `safety.mjs` (section 7), run on the final build.

## 12. Final code checks

Run after the last change to anything in `src/` (the later edits were to test scripts in `docs/` only, and the checks were run again after them). Full output: `docs/d13/logs/final-checks.txt`.

| Command | Exit code | Result |
|---|---|---|
| `bunx tsc --noEmit` | 0 | no errors |
| `bunx oxlint --type-aware src scripts` | 1 | 0 warnings, 2 errors (both old, below) on 164 files |
| `bunx oxlint .` | 1 | 0 warnings, 2 errors (the same two) on 243 files |
| `bun test tests` | 1 | 148 pass, 1 fail, 149 tests in 25 files; the one failure is the old mascot test |
| `bunx vite build` (there is no `build` script in `package.json`; `bun run build` says "Script not found") | 0 | 9083 modules, built in about 19 seconds; warning: some chunks larger than 500 kB (main chunk 2,170 kB, 642 kB gzipped) |

**Old problems, not introduced by D13 and not fixed:**
1. Lint `react(immutability)` in `src/components/GroupWheel.tsx:76` (`last` is reassigned after render).
2. Lint `react(immutability)` in `src/components/FreeSavingsPanel.tsx:108` (`alive` in the fee estimate effect; the task forbids changing the fee estimate).
3. `tests/mascot.test.ts` ("mascot code stays private and offline") reads files from the fixed path `/home/user/app/src/...`, so it cannot find them in `/home/user/app/365lucky`. It fails on the version before D7 too.
4. No `build` script in `package.json`.
5. Main bundle over 500 kB.

**New problems from D13:** none left. Two lint findings I introduced in my own test scripts (an unused expression in `tapfix.mjs`, an unused import in `docs/d12/smoke.mjs`) were found by the first final run and fixed; the later run shows only the two old errors. The unit tests went from 141 pass / 1 fail to 148 pass / 1 fail because commit `0cfb5ee` added tests.

## 13. Known issues and what was not verified

Known issues (none can sign or send by mistake):
1. **Platform label.** The fixed "Built with Arc Studio" label (bottom right, from `src/main.tsx`) covers part of the page on phones at some scroll positions: the Send "Max" button, a Splurge quick-amount chip and a Group fund list item at scroll 0. A tap on the covered part opens the label's link. It belongs to the platform, so I did not change it.
2. **Network down on Savings.** The error card with Retry shows, but it alternates with the loading shapes about every 5 seconds because the page keeps retrying in the background. The draw card shows loading shapes the whole time.
3. **First load of Savings.** For the first moments the chart, badges and number board show their empty wording ("0/8 badges", "365 numbers left") before the plan is read. This is the old behaviour; I only fixed "Not started", "Start plan" and "No history yet".
4. The 5 old problems in section 12.
5. The Settings "Reset draw turn" switch and every other signing action were only tried against a wallet that refuses, rejects, hangs or returns a made-up hash.

Not verified, or not re-run after the final fixes:
- **Group fund suite (D10):** its run exited 1 (test helper network error) and was not repeated. D8, D9 and D11 ran on the dev server in parallel with other runs, before the final edits; D7 and D12 were rerun alone on the final build (section 4).
- **The 140-run matrix, the full accessibility scan and the seven-page regression** are from builds before the final fixes. The contrast, focus, tap-target and phone-tap checks were redone on the final build.
- Other draw-card states on a phone (draw, deposit due, waiting, locking): the test wallet is only in the "reset secret code" state.
- The pending number-board cell contrast.
- Real chain: no real transaction, no real wallet, no real gas or fees. The public network endpoint was slow or refused answers when several tests ran together; I did not test how the app behaves under the real network's rate limits.
- Browsers and devices: only headless Chromium. No Firefox, Safari, real phone or tablet. No screen reader. I looked at about 10 of the several hundred screenshots myself.
- Commit `0cfb5ee` (storage reading, tap targets, Splurge chip contrast) was made outside this run; I ran the tests but did not read it line by line.

## 14. Final verdict: READY WITH KNOWN ISSUES

Why not NOT READY: the one confirmed interaction-safety defect (a floating bar over "Hide balances", whose tap reached a signing action) is fixed and re-tested 24 of 24; no other control was found that signs or sends on a tap meant for something else; the safety suite is 27 of 27 and a repeated press never makes a second signing request; there is no sideways scroll, overflow, broken text or page error in the 140 matrix runs; typecheck and build are clean and the only lint and test failures are the old ones.

Why not READY: the fixed platform label still sits over a few bottom-right controls on phones (it opens a link, never signs); the Savings error card flickers with the loading shapes while the network is down; the Group fund suite, the matrix, the accessibility scan and the seven-page regression were not rerun on the very last build; other draw-card states were not run on a phone; and everything was tried only in headless Chromium against a fake wallet and fake network, not with a real wallet, real transactions or real devices.

If you accept the known issues in section 13, the app can be released in the scope tested. Before a real release I would rerun the Group fund suite and the 140-run matrix on the final build, and try the app once on a real phone with a test wallet on the test network.

## 15. Files

Changed in D13 by this run: `src/components/StickyAction.tsx`, `NumberBoard.tsx`, `Greeting.tsx`, `AppShell.tsx`, `TestnetBanner.tsx`, `App.tsx`, `src/i18n/index.tsx`, `src/index.css`. Added: the test scripts in `docs/d13/` (`lib.mjs`, `matrix.mjs`, `a11y.mjs`, `safety.mjs`, `fixes.mjs`, `hittest.mjs`, `tapfix.mjs`, `contrast.mjs`, `contrast-group.mjs`, `contrast-scan-items.mjs`) and the saved outputs in `docs/d13/logs/`. Commit `0cfb5ee` (outside this run) added `savings.mjs`, `storage-extra.mjs`, `focus.mjs`, `overlap.mjs`, `targets.mjs`, `pages-check.mjs`, the storage-reading changes and two test files.
