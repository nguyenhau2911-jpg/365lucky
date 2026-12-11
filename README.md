# 365 Lucky

A 365-day savings challenge on Arc. Each day you draw one random number from 1 to 365 (no repeats) and deposit that number times 1,000 VND, shown and paid in USDC. Progress, history and the remaining numbers are all tracked onchain.

Built with [Arc Studio](https://studio.arc.io)

## What you can do

- Connect a wallet and start a plan on Arc Testnet.
- Send USDC to any wallet address from the "Chuyển tiền" (Send) tab: address check, a Max button that keeps a little USDC for network fees, a confirmation screen, live status with an explorer link, and a history of your transfers (saved in your browser).
- From about 640px wide, a left navigation menu (365 savings wallet, splurge wallet, send money, settings) switches between pages. Below that the app is a single column and the same menu opens from a menu button. Nothing is hidden on a phone: the main card, balance, progress and history stay on the page, and the big number board folds into an accordion.
- The app never reloads when your wallet changes account or network; it refreshes the data in place and keeps the old numbers on screen (with an "Updating" marker) while the new ones load. A transaction that was still pending when you left the page is read back from the chain when you return. When you come back to the tab, the wallet you used last is reconnected.
- Draw one number per UTC day, then pay the deposit due.
- Watch your progress bar, number board and draw history, including the proof behind each number.
- Switch the interface between English and Vietnamese, and between dark and light, in Settings.
- Turn on "Reset draw turn" in Settings to draw again right away instead of waiting for the next UTC day (an unpaid deposit still blocks the next draw).
- Turn on the daily draw reminder in Settings to get an alert each day your draw turn is back (works while the app is open in a browser tab).
- Tuck the whole 365-day savings screen into Settings with a switch, and bring it back the same way.
- Open the "Ví tiết kiệm hoang phí" (splurge savings) wallet to deposit any amount whenever you like, choose in Settings whether you type amounts in USDC or VND (with VND every amount in the app also shows its VND and USDC equivalents; with USDC only USDC is shown), add a note to each deposit, and review your dated history. You can withdraw from it at any time.
- Use the Withdraw tile on the 365 savings card to take out all your savings at once and reset every draw to 0 (blocked while a drawn deposit is unpaid).
- Cancel at any time for a full refund of what you deposited, or withdraw once all 365 numbers are drawn and paid.

Deposits and network fees are both paid in USDC. The VND to USDC rate is fixed in the contract at 26,000 VND per USDC.

## Tech stack

- React, Vite, TypeScript, Tailwind CSS
- wagmi, viem, ConnectKit
- Solidity 0.8.28 with Foundry and OpenZeppelin

## Display conventions

- VND shows with dots between thousands and the ₫ sign (183.000 ₫). USDC shows 2 decimals on overview screens and all 6 on detail screens, always with its VND equivalent.
- Times are friendly ("2 hours ago"); tap one to see the exact date and time.
- Wallet addresses and transaction hashes are shortened (0xe9Df...525a); tap to copy, or use the link to open the explorer.

## History

The 365 savings history is grouped by month with a deposit summary per month, filters (all, paid, pending, missed) and a detail view per day. Days with no draw show as missed. Deposit transaction links are remembered in this browser for deposits sent from it.

## Feedback on actions

- Every action (start plan, lock a draw, reveal the number, deposit, withdraw, send) shows the same four states: waiting for the wallet, processing, success and error.
- Success notices clear themselves after a few seconds and link to the explorer. Errors stay until closed, explain what to do and offer Try again (and a test USDC link when funds are short).
- A banner at the top reminds you this is a testnet, and a warning with a one-tap switch appears when your wallet is on another network.

## Getting around

- A greeting by time of day sits at the top of the savings screen, with a gentle reminder when a deposit deadline is close.
- The eye button next to a balance hides or shows every balance in the app.
- All secondary options live on one Settings screen: language, theme, amount currency, notifications, instant draws, wallet details and disconnect, and a replay of the first-run guide.
- A short four-screen guide (wallet, testnet, test USDC, how drawing works) opens the first time you visit.

## On phones

- One column. The main action (start plan, draw, deposit, withdraw) floats near the bottom of the screen above the Arc Studio label, and the deposit amount is the largest number on the card.
- Secondary numbers (savings stats, history, the number board in Settings) sit below. Buttons are at least 44px tall and text is at least 12px; the 365 cells fill the width and each stays at least 44px.

## Splurge wallet deposits

The deposit form formats VND with dots (500.000), offers quick VND amounts (20.000 to 200.000), shows the fixed rate and a rounded USDC amount, and walks through two steps (allow, then deposit) with an estimated gas fee. The allowance is for exactly the amount you typed.

## Splurge wallet this month

The splurge wallet shows this month's total and number of deposits against last month, bars by week, a bubble-tea comparison (estimated at 45.000 ₫ a cup), and a history you can filter by month. Monthly numbers cover the latest 100 entries.

## Drawing a number

Press Draw and watch the digits spin, then press Stop and sign once to lock your lucky number. The number and the deposit then appear, and the deposit has to be paid before you can draw again, even tomorrow. A drawn number cannot be skipped. Starting a plan takes two signatures (create the plan and allow USDC); after that each day takes two (lock the number, then deposit).

The splurge savings wallet shows short, encouraging notices for every step (waiting for your wallet, allowed, processing, slow network, success, errors). Amounts read VND first, then USDC. Successes fade after 5 seconds. Errors stay until closed, say whether any money was taken, and offer Try again.

After a deposit into the splurge savings wallet goes through, a confirmation card shows the amount (VND and USDC), the time, the new wallet total and a link to the transaction, with Deposit more and View history buttons.

Notifications use one system: they appear at the top of the screen (at most three, newest first), close with the X or a swipe, pause while you hover, hold or when the tab is hidden, and show a small countdown bar. Successes close on their own (6 seconds, or 10 for milestones and notices with a link; 3 for small notes), processing notices stay until there is a result, and errors or warnings that need action stay until you close them or fix the problem. A bell icon in the header keeps recent notifications, and Settings has "Keep notifications longer" to double the times.

- Back up and restore the secret code of your next draw (Settings), with a one-time reminder after you start a plan. Restoring a file only works for the same wallet and is checked secret by secret.
- Savings goals in the splurge wallet ("Đi du lịch", "Mua điện thoại mới"...): a name and a target in VND you can edit, each with a progress bar measured against what is in the jar. Goals live in this browser only.
- A public leaderboard ("Xếp hạng"): longest streak, plan progress, and total days drawn, for this week, this month or all time. It ranks days and streaks, never money. It is built in the browser from the contract's draw events (nothing extra is stored onchain) and remembers what it has read, so later visits only read new blocks. The "hide me" switch only hides you on your own screen, since the events are public.
- Download a daily calendar reminder (`.ics`) at a time you choose, since an app without a server cannot push notifications once it is closed.
- Money-over-time chart for the 365-day plan, and CSV export for the 365-day history, the splurge history and the transfer history.
- Achievements (first deposit, 7/30/100-day streaks, 25/50/75/100% of the plan) with a notice when you earn one and a shareable picture that shows the badge and plan progress only (no address, no amounts).

## Shared wallets

The Ví chung page opens with an overview (total held, number of wallets and people, goals reached), then one card per wallet with its balance, progress to the goal, members and signature rule. Creating a wallet is a short three-step form with a review panel. Inside a wallet you see the members and their share of the deposits, the deposit form, the proposals (with a signature progress bar and an All, Open, Closed filter) and a timeline of everything that happened. The page lets 2 to 5 people keep a USDC wallet together with a goal. Any member can deposit. Money leaves only through a proposal that reaches the signature threshold (for example 2 of 3), and a proposal expires after 7 days. Adding or removing a member and changing the threshold also need enough signatures. The contract is upgradeable by its owner after a 2-day notice, so only test money belongs in it.

## Profile

In Settings, the Hồ sơ section lets you pick a display name (2 to 20 characters; Vietnamese accents and emoji are fine), an avatar and a background colour, with a live preview at large (96px) and small (32px) size before you save. There are 24 round, hand-drawn avatars in four tabs: piggy banks (8), money and good luck (6), funny animals (6) and symbols (4), plus a small "Hình cũ" tab with the earlier 14 pictures, so nobody loses the one they already picked. Eight background colours are offered (navy, teal, gold, orange, pink, purple, red, gray). All pictures are drawn inside the app as vector graphics: no outside images and no licensed characters. The basic pink piggy is the default. Names that start with 0x or could pass for the app, admin, support or the owner are refused with a clear message in Vietnamese. Your name and picture show next to your wallet address at the top, under the greeting on the main card and on the history card. With no name set, the shortened wallet address is shown instead. The profile is kept only in this browser, separately for each wallet address, can be deleted with "Xóa hồ sơ", and is never written onchain.

### Names and pictures in a group fund

When you create or join a group fund you are asked "Dùng tên và hình này trong nhóm?": use your profile, pick a name just for that group, or show only your shortened wallet address. The default is the address only, and nothing more is shown until you agree. You can change or hide it at any time from the fund's overview, and apply the choice to every group you joined. Renaming your profile updates every group set to "use my profile". Member lists, the violations list and the hall of fame and shame show each member's picture, name and shortened address, and any member's name can be reported with "Báo cáo tên không phù hợp" (names from other people go through the same naming rules before they are shown). Names and pictures in groups are kept outside the chain and are never written to the contract.

This is a first version on simulated data: there is no shared directory yet, so your choice is kept only in this browser, other members appear as addresses, and reports only hide that name on your device. A "Thử với thành viên mô phỏng" switch adds made-up members and fines (clearly marked) so the screens can be tried.

## Piggy mascot

A small piggy bank shows a short note at the top of the page: congratulations on a new milestone, a gentle reminder when only a few hours are left to finish today's turn, a kind and playful word after you take money out (never a scolding), and now and then a word of encouragement. Notes come from a set of sentences kept in the app, in Vietnamese and English, with a few variants each, so nothing is sent to an outside service. You can choose the tone (fun, serious, minimal) and how often it speaks (often, normal, rarely), or turn it off completely, in Settings. The piggy never reads your private notes, amounts or addresses, and it gives encouragement only, never investment or financial advice.

## Group fund (Quỹ nhóm)

The Quỹ nhóm page lets 2 to 10 friends keep a USDC fund together with a goal and a set of group rules. Every rule has a fine range, and joining means agreeing to the current rules. Anyone can report a violation; the other members vote for 48 hours, and a confirmed violation sends the person to a lucky wheel. The wheel result is chosen by the contract (not the screen), the fine comes out of that person's deposit into the shared pool, and any shortfall becomes a debt. Rules are changed by majority vote, spending the fund needs a majority too, and pool money is shared out to members by how long and how much they deposited. The admin can invite (by wallet list or invite link), remove members and close the fund, but can only hand people back their own money. There is a hall of fame and shame, a sound switch for the wheel, and a shareable result picture. The contract is upgradeable by its owner after a 2-day notice and its randomness is only suitable for small amounts, so only test money belongs in it.

## Development

Prerequisites: [Bun](https://bun.sh) and [Foundry](https://getfoundry.sh).

```bash
bun install
bun run dev
```

Other scripts: `bun run check` (lint and typecheck), `bun run contracts:build`, `bun run contracts:test`.

### Environment variables

- `VITE_SAVINGS_CONTRACT`: address of the deployed 365-day savings contract on Arc Testnet (public).
- `VITE_FREE_SAVINGS_CONTRACT`: address of the deployed splurge savings wallet contract on Arc Testnet (public).
- `VITE_SHARED_SAVINGS_CONTRACT`: address of the shared wallet contract (the proxy) on Arc Testnet (public).
- `VITE_SHARED_SAVINGS_DEPLOY_BLOCK`: block the shared wallet proxy was deployed in (public). Its history is read from there.
- `VITE_GROUP_FUND_CONTRACT`: address of the group fund contract (the proxy) on Arc Testnet (public).
- `VITE_GROUP_FUND_DEPLOY_BLOCK`: block the group fund proxy was deployed in (public). Its history is read from there.
- `VITE_SAVINGS_DEPLOY_BLOCK`: block the 365-day contract was deployed in (public). The leaderboard starts reading events there instead of at block 0.

## Testing
- `bun run check` runs lint and typecheck.
- `bun test` runs the logic tests in `tests/` (formatting, stats, history, backup, CSV, calendar, notifications).
- `forge test` runs the contract tests in `contracts/test/` for both contracts.
- `TESTING.md` is a checklist to run by hand with a real wallet on a phone.
