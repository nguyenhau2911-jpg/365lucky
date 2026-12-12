# D12 - Settings page redesign

Scope: only the Settings page. Checkpoint before the work: `refs/checkpoints/d12-before` (a snapshot commit that also holds the earlier, still uncommitted D11 changes; a copy of `src` is in `/tmp/d12-backup`). Nothing was pushed or deployed, and no contract was touched. D13 was not started.

## 1. Summary

Settings now follows the layout of D7 to D11: two columns (7 and 5 of 12) from 944px of room, one column on a phone, each setting group in its own card.

- Left column: Profile, Preferences (language, appearance, deposit currency), Switches (reset draw turn, daily reminder, keep notifications longer), Piggy mascot.
- Right column: a Wallet card in the gold/navy hero style (network chip, USDC balance with the hide-balance eye, address, network, savings contract, Disconnect), then Back-up, Daily calendar reminder, and the Guide.
- Phone order: Wallet, Profile, Preferences, Switches, Mascot, Back-up, Calendar reminder, Guide.
- Language, appearance and currency are three segmented controls with a small icon on each label. The on/off rows keep the existing row component. Expanded content (profile editor, mascot choices) opens inside its own card.
- Not connected: the Wallet card shows a dash instead of "..." for the balance, Disconnect and Export are disabled, and the profile asks you to connect, as before.
- No new setting, no new text and no new translation key. `en.ts`, `vi.ts` and `index.css` are unchanged: the page reuses the layout classes from D7.

## 2. Files changed

| File | Change |
|---|---|
| `src/components/SettingsPage.tsx` | New layout (cards, two columns, a small local segmented-control helper). The 21-line block of hooks and handlers at the top is identical to the checkpoint. |
| `src/components/WalletPanel.tsx` | Presentation only: hero card, balance as a large number, rows for address / network / contract. A dash is shown instead of "..." when no wallet is connected. |
| `src/components/ProfileSettings.tsx`, `BackupSection.tsx` | The group title is now an `h2` (same class and text). |
| `src/components/ReminderSection.tsx` | Title is an `h2`; the time field has a minimum width so "08:00 AM" is no longer cut off on a phone. |
| `src/App.tsx` | The page is no longer wrapped in an extra card (the cards are inside the page now). |
| `docs/d12/` | `lab.mjs`, `shots.mjs`, `smoke.mjs`, `pages-check.mjs`, this report, and the screenshots (`states`, `pages`, `pages-prefs`). |

Existing files not changed: all hooks, `src/lib`, ABI, `config.ts`, contracts, tests, `index.css`, translations.

## 3. What was kept as it was

Checked against the checkpoint:
- `git diff` for `src/lib`, `src/hooks`, `src/abi`, `src/config.ts`, `contracts`, `tests`, `src/i18n` and `src/index.css` is empty.
- The hooks, library and wagmi imports of the five changed components are the same as before.
- The count of lines that touch storage, wallet calls or setting handlers (`localStorage`, `lucky365-` keys, `useAccount`, `useDisconnect`, `setLang`, `setTheme`, `setCurrency`, `setLonger`, `setReminder`, `onToggleInstant`, `disconnect`, `requestNotifyPermission`, `exportBackupFile`, `buildReminderIcs`, `startTour`) is the same before and after in every changed file.
- Storage keys stay: `lucky365-lang`, `lucky365-theme`, `lucky365-amount-currency`, `lucky365-daily-reminder`, `lucky365-long-toasts`, `lucky365-hide-balance`, `lucky365-mascot-prefs`, `lucky365-reminder-time`, `lucky365-profile:<address>`.
- The "Reset draw turn" switch still asks the wallet to sign a transaction, as before.
- The Settings page has no hide-balance switch of its own. The only one is the eye button inside the Wallet card, which is where it was. I did not add a new one.

## 4. Tests

All tests used a stand-in wallet and a stand-in network. The wallet refuses every signature and counts the attempts. Nothing real was signed or sent.

### 4.1 Screens (`docs/d12/shots.mjs`, 58 screenshots in `docs/d12/states`)

No page error and no sideways scroll in any run.

| Scenario | Sizes / themes / languages |
|---|---|
| Connected | 1920x1080, 1440x900, 1366x768, 390x844, dark and light, Vietnamese and English (16) |
| Profile editor open | the same 16 combinations |
| Not connected | 1440x900 and 390x844, dark and light, Vietnamese and English (8) |
| Mascot on, balances hidden, VND currency, reminder on | 1440x900 and 390x844, Vietnamese dark (4 each) |
| Balance still loading | 1440x900 and 390x844, Vietnamese dark (2) |

The automatic overflow check lists one thing at 390x844 with the profile editor open: the row of background chips in the avatar picker. It sits inside its own horizontal scroll area (existing component, not changed), so the page itself does not scroll sideways.

### 4.2 Behaviour (`docs/d12/smoke.mjs`): 39 checks, 39 passed, 0 failed (run in English)

- Language: Tieng Viet is saved in `lucky365-lang`, the page switches, a reload keeps it, and the Savings, Splurge, Send and Leaderboard pages follow. Back to English works.
- Appearance: Light is applied and saved, a reload keeps it, the other pages stay Light, the background colour really changes. Back to Dark works.
- Currency: VND is saved, a reload keeps it, the Splurge wallet amount field switches to VND. Back to USDC works.
- Switches: daily reminder and longer notifications turn on, are saved, survive a reload and turn off again. "Reset draw turn" asks the wallet once; the stand-in refuses; the switch stays off (1 signing attempt, refused).
- Hide balances (eye in the Wallet card): balance masked, saved, the Splurge wallet balance is masked too, a reload keeps it, and Show brings it back.
- Profile: save writes `lucky365-profile:<address>`, a reload shows the name, delete removes it.
- Mascot: on and off, tone and frequency saved and kept after a reload.
- Back-up: export with nothing to export shows the "no secret code yet" notice. Calendar reminder downloads `365lucky-reminder.ics` and saves the time. "Replay the guide" opens the guide.
- Wallet states: not connected (card says Not connected, profile asks to connect, Disconnect and Export disabled); connected (address shown, Disconnect enabled); Disconnect returns the page to not connected. Signing attempts in the wallet test: 0.

### 4.3 Regression against the checkpoint (`docs/d12/pages-check.mjs`)

Savings, Splurge wallet, Send money, Shared wallets, Group fund and Leaderboard, compared with a copy of the app taken from the checkpoint: 54 comparisons, 46 identical (height, position and size of every card, text, no sideways scroll), 8 differences, all on Group fund.
- 36 comparisons: Vietnamese, dark and light, 1366x768, 1440x900, 390x844.
- 18 comparisons with the settings that Settings controls turned on: English, light, VND currency, balances hidden. Savings, Splurge, Send, Shared and Leaderboard were identical, so those pages follow the new settings the same way as before.
- The Group fund differences are load timing, not D12: the page reads the chain's events, and comparing the same copy with itself also differs on that page.

## 5. Code checks

| Check | Result |
|---|---|
| TypeScript | 0 errors |
| Lint (no `--fix`) | 2 errors, both in code that D12 did not change: `GroupWheel.tsx` and the fee effect in `FreeSavingsPanel.tsx` |
| Unit tests | 141 passed, 1 failed (`mascot.test.ts`, which has a hard-coded `/home/user/app/...` path) |
| `bun run build` | `Script not found "build"`: `package.json` has no build script |
| `bunx vite build` | Succeeded in about 21 seconds, with the usual warning about chunks over 500 kB |

Old errors: the 2 lint errors, the failing mascot test, the missing build script and the bundle size warning. New errors introduced by D12: none.

## 6. Known issues and what was not verified

- I looked at 4 of the 58 state screenshots (connected, Vietnamese dark at 1440 and 390; connected English light at 1366; not connected, English light at 390). The not-connected dash for the balance was added after that last screenshot and the screens were not looked at again. The rest were checked by the automatic measurements only.
- The behaviour test ran in English. The language switch and the Vietnamese screens were covered separately.
- Not tested: a real transaction for "Reset draw turn" (only the refusal path), importing a backup file (the file picker), the browser notification permission prompt, keyboard and screen reader use, other browsers, a real phone.
- The "Daily draw reminder" caption (alerts blocked or allowed) depends on the browser's notification permission, which the headless browser does not grant, so only the switch itself was tested.
- The Group fund page changes between two runs of the same build; I could not use it as a stable comparison.
- The earlier D11 changes were still uncommitted in the working tree when D12 started. They are part of the checkpoint snapshot.
