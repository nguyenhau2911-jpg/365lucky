# Manual test checklist (real wallet, real phone)

Automated tests cover the contracts (`forge test`) and the pure logic (`bun test`). They cannot open a wallet
app on a phone, so run this list yourself on Arc Testnet before sharing the app. Use a wallet with a little test USDC
(the Arc Studio sidebar has "Get test USDC", or use the faucet link in the app menu).

## Before you start
- [ ] Open the app on your phone's browser and in a desktop browser. Language and theme switch in Settings.
- [ ] The yellow "Testnet" bar is visible. Connect the wallet. If the wallet is on another network, the warning with
      "Switch to Arc Testnet" appears and works.

## 365-day plan
- [ ] Start a plan. You sign twice (create the plan, allow USDC). A reminder to back up the secret code appears once.
- [ ] Settings, "Back up your secret code", Export. A `.json` file downloads.
- [ ] Press Quay, then Stop, then sign. The lucky number and the amount appear, with VND first.
- [ ] Press "Gửi ngay" and sign. The history shows the deposit, the progress card updates, "See you tomorrow" appears.
- [ ] Close the tab while the deposit is pending (right after signing), reopen it. The notification shows the transaction
      as processing, then success, with no reload.
- [ ] Draw a number but do not pay. Reload and open the app the next day: the same number and amount are still owed and you
      cannot draw or withdraw until you pay.
- [ ] Settings, "Reset draw turn" on: you can draw again the same day, after paying the earlier number.
- [ ] Clear this site's data in the browser, reconnect: the "Reset your secret code" card appears. Import the backup file
      and the draw works again without an extra signature.
- [ ] Withdraw (progress card) with no number owed: all deposits come back and the plan resets.

## Splurge wallet, transfers, notifications
- [ ] Settings, "Deposit currency": with VND every amount (balance, progress, history, notices) shows VND and USDC together; with USDC only USDC appears, the quick buttons turn into 1/2/5/10 USDC and goal amounts are typed in USDC.
- [ ] Deposit with the quick buttons and a note; the receipt card shows VND first, closes with X, and hides after 6 seconds.
- [ ] Add a goal (try the suggestions), edit its name and amount, delete it. Its progress follows what is in the jar, and drops after a withdrawal.
- [ ] Withdraw with the two-step review; the notification says how much is left in the jar.
- [ ] Send USDC to another address you control: address checks, Max leaves a little for fees, the history keeps a note you add.
- [ ] Export CSV from the savings history, the splurge history and the transfer history; open them in a spreadsheet.
- [ ] Reject a signature in the wallet: a friendly error stays until closed and "Try again" works.
- [ ] Switch accounts and networks inside the wallet: the page does not reload and the data refreshes.
- [ ] Switch to the wallet app and back on the phone: the data refreshes and the wallet is still connected.
- [ ] Hover or touch-and-hold a notification: its countdown bar pauses. Swipe it sideways to dismiss. The bell keeps the history.

## Leaderboard
- [ ] Open "Xếp hạng": the first visit shows a progress bar of blocks read (never "up to date" while behind); the second visit is quick.
- [ ] Switch between the three tabs and the three time ranges; the top three have a crown, silver and bronze medal, and your row is outlined with a "You" tag.
- [ ] Turn on "Hide me": your row disappears on this screen only. Turn the network off and press Refresh: a clear error with Try again appears and old data stays.

## Reminders and sharing
- [ ] Settings, "Daily calendar reminder": download the `.ics`, open it in your calendar, check it repeats daily.
- [ ] After the first deposit, open "Achievements": "First deposit" is unlocked. Share saves or shares a picture.

## Make the site public (Netlify, done in your Netlify account)
1. Open Netlify, choose the site, then Site configuration, then Access control (team settings).
2. Turn off "Require authentication", or set the site to "Open".
3. Optional: Domain management, then add a custom domain.
Link previews use the title and description in `index.html`. There is no preview picture yet.

## Shared wallets (Ví chung)
1. With three test wallets A, B, C: A creates a wallet with B and C as members, threshold 2/3, a goal in VND. Check the USDC conversion shown before signing.
2. B opens the wallet (it appears in B's list) and deposits; confirm the balance, B's contribution and the progress bar.
3. A proposes a withdrawal to an outside address with a reason. B approves ("Đồng ý"), then press "Thực thi". Check the state chips: Chờ duyệt, Đủ chữ ký, Đã thực thi.
4. Try to approve twice with the same wallet (the button must be gone), withdraw more than the balance, withdraw to the contract address, and propose from a wallet that is not a member; each must show a clear Vietnamese message.
5. Create a proposal and cancel it as the proposer; create another and wait 7 days (or check on a later day): it must show Hết hạn and cannot be executed.
6. Propose adding a fourth member, approve, execute, and check that the new member sees the wallet and can approve other proposals. Remove a member and check their old approval no longer counts.
7. Check the history list shows deposits and proposal steps with links to the explorer, and that the upgrade notice with the owner address is visible.

## Group fund (Quỹ nhóm)
Use three or more test wallets A (admin), B, C with test USDC (sidebar "Get test USDC").
1. A taps "Tạo quỹ": name, goal, 3 members, cap, add the quick rules "Đi muộn" and "Bùng kèo", keep the invite link on, deposit a little. Check the USDC conversion and the warning "Giao dịch không thể hoàn tác" before signing. Copy the invite link when the fund is created.
2. B opens the invite link (works while signed out too: it asks to connect). Read the rules, tick the agreement, deposit and join. C does the same with the fund number and code typed by hand.
3. Violations tab: B reports C for "Đi muộn" with a note. A votes yes; check the counts and the status chips with icons. Try voting twice (the buttons must be gone) and reporting yourself.
4. Once confirmed, C opens the "Vòng quay" tab, taps "Quay", and watches the wheel settle. Check the amount matches the result, the sound switch works (on and off), and "Chia sẻ kết quả" gives a picture with who, why and how much (no wallet balance).
5. Check the fine left C's balance and landed in "Tiền phạt đã thu" in Tổng quan. Report and fine C until the deposit runs out and check the debt line, and that a member with debt cannot propose or vote on spending until they deposit.
6. Quy định tab: propose adding a rule; vote; confirm it appears. Propose editing and removing one.
7. Rút quỹ tab: propose spending to an outside address, vote yes, then "Thực thi". Join or remove a member while a proposal is pending and check it becomes out of date.
8. Bảng vàng và bảng đen: check the most-fined member, the "never fined" list, fines per rule and the history. Leave the fund as a member, and try to leave as admin (must be blocked until the role is handed over). Close the fund as admin and check everyone can take their share.

## Piggy mascot
1. Settings, "Linh vật heo đất": press "Xem thử một lời nhắn" a few times. A short note with the piggy appears at the top of the page, changes between presses, and closes with the X or by itself after about 12 seconds.
2. Switch tone between Vui, Nghiêm túc and Tối giản and preview again: the wording changes each time. Switch the language to English and repeat.
3. Earn a new badge (for example your first deposit) and check the piggy congratulates you next to the usual badge notice.
4. Withdraw from the splurge wallet or take your 365-day savings out: the piggy answers in a friendly, joking way and never blames you. Set the frequency to "Ít": a withdrawal then gets no note, a new badge still does.
5. Late in the day with today's turn not finished (about 3 hours left on "Vừa phải", 6 on "Thường xuyên", 1 on "Ít"), wait up to a minute: one reminder per day appears. After you finish today's turn, one "done for today" note appears.
6. Turn the switch off: the piggy disappears, the preview and tone choices are hidden, and no note shows up after a withdrawal or a badge. Reload and check it stays off.
7. Check a note you wrote on a deposit or withdrawal never appears in any of the piggy's lines.

## Profile (Hồ sơ)
1. Connect wallet A. Settings, "Hồ sơ": while no name is set the short wallet address shows in the top corner next to the wallet button, under the greeting and under the history title.
2. Open "Chỉnh sửa". Try these names and check the Vietnamese message each time: "A" (too short), 21 letters (too long), "0xabc" (looks like a wallet address), "admin", "Support", "Arc", "Chủ app", "Hỗ trợ", "Adm1n" (could pass for official), "田中" and "a<b>" (characters not allowed). Names like "Heo Đất 🐷", "Nguyễn Văn A", "Mai 👩🏽‍🚀" must be accepted, and an emoji with a skin tone or a flag counts as one character.
3. Pick several avatars and colours: the preview changes at once and nothing is saved until you press "Lưu hồ sơ". Leave without saving and reopen: the old profile is still there.
4. Save. The name and picture appear in the top corner, under the greeting and under the history title. On a phone only the picture shows at the top.
5. Reload the page, then switch to wallet B: B shows its own short address with the default piggy, A's profile does not leak. Switch back to A: the profile returns.
6. "Xóa hồ sơ" asks for a second tap, then everything goes back to the short address. Check the reminder line "Tên và hình chỉ hiển thị trong app..." is visible in the editor and that no transaction or wallet prompt was needed to save or delete.

## Names and pictures in groups (simulated data)
1. Create a group fund: below the rules there is "Dùng tên và hình này trong nhóm?" with "Chỉ hiển thị địa chỉ ví" already selected. Create it without changing the choice and open the fund: the Tổng quan member list shows only your short address with a person icon (no name).
2. In "Tên và hình của bạn trong nhóm", choose "Dùng hồ sơ hiện tại" (needs a profile from Settings) and save: your picture and name appear in the member list. Rename the profile in Settings: the group follows.
3. Choose "Đặt tên riêng cho nhóm này", try invalid names ("admin", "0xabc", one letter) and check the Vietnamese messages, then save a valid name. Check the profile in Settings did not change. Tick "Áp dụng cho tất cả nhóm tôi đã tham gia" with two groups and save: both show the name.
4. Press "Ẩn tên, chỉ hiện địa chỉ ví": back to the address only, in the member list and the hall of fame.
5. Join a second fund through an invite link: the same question appears before you join, and the default is address only. Joining without changing it shows only the address.
6. Switch on "Thử với thành viên mô phỏng": six made-up members appear (marked "Mô phỏng"), with their pictures, names and short addresses. One has no name (address only) and one made-up name that breaks the naming rules ("Admin Support") is refused and shown as an address. In the Bảng vàng và bảng đen tab the made-up fines fill the blacklist, the never-fined list, fines per rule and the history, all with pictures and names.
7. Under a member who shows a name press "Báo cáo tên không phù hợp", choose a reason and send: a notice says it is simulated, that member's name is hidden for you with a "Bỏ ẩn tên" link, and nothing is sent anywhere. The button is missing for your own row and for members with no name.
8. Check no wallet prompt or transaction happens for any name or picture action, and that the Violations list shows picture, name and short address for the accused and the reporter.

## Avatars (24 pictures)
1. Settings, "Hồ sơ", "Chỉnh sửa". Under "Hình đại diện" there are tabs: Heo đất (8), Tài lộc (6), Động vật (6), Biểu tượng (4) and "Hình cũ" (14). Each tab shows its title and count. The left and right arrow keys move between tabs.
2. On a phone-width screen the grid has 4 columns, on a wide screen 6. Every picture is easy to tap (at least 44px). The chosen picture has a thick gold outline.
3. Pick a picture from each group and each of the 8 background colours (xanh navy, xanh ngọc, vàng, cam, hồng, tím, đỏ, xám). The preview shows the picture at 96px and 32px. Check each one reads clearly at 32px on navy, gold, pink and gray.
4. Start without a profile: the default picture is the basic pink piggy. A profile saved before this update that used an old picture (for example "Heo đất đội vương miện" or a "Hồ sơ" colour like Bạc hà) still shows exactly the same picture and colour, and the old picture's tab opens first when you edit.
5. The new pictures also show in the top corner, under the greeting, in the history card and in the group member lists and use the same colours there.


## Home page redesign (phase 1: Savings page only)

Check on a phone (about 390px wide), a tablet (about 900px) and a desktop (1280px or wider), in dark and light mode, in Vietnamese and English:

- The first card holds the greeting, your picture and name, a chip with today's state, one headline line, three quick numbers (streak, goal, draws left) and the main action. It is the first thing you see.
- Phone and tablet: Achievements, the chart and the number board are folded; the history comes before the board. Desktop 1280px and up: Achievements and the chart are open side by side.
- Number board: numbers are grouped 1-100, 101-200, 201-300, 301-365 with "x of y used". Type a number (1 to 365) in "Go to a number": the cell is selected and scrolled into view. 0, 366 or letters show an error. Each cell shows one small mark only.
- History: one month on a phone (two on a larger screen); "Show earlier months" adds two more; changing the filter starts again.
- The main action still works in every state: start a plan, draw, stop and lock, pay, done for today, recover the secret, completed. Nothing about the transactions changed.
- Dark and light: text is readable on every card, badges have their own colours and still show an icon and words.

## D1: khung trang và thanh bên (Desktop First)

- 1024px trở lên: thanh bên 248px luôn cố định bên trái; nút "Thu gọn thanh bên" ở dưới cùng đổi thành cột 72px chỉ có biểu tượng (di chuột hoặc dùng đọc màn hình sẽ thấy tên từng mục); tải lại trang vẫn giữ lựa chọn.
- Dưới 1024px (ví dụ 768px): không có thanh bên; nút menu ở góc trên trái mở ngăn kéo, chọn trang thì ngăn kéo đóng, Escape hoặc bấm nền cũng đóng.
- Nội dung rộng tối đa 1480px, căn giữa ở màn hình lớn. Không có cuộn ngang ở 390, 768, 1366, 1440 và 1920px.
- Đầu trang không còn chip hồ sơ ở trang chủ Savings (hồ sơ nằm trong thẻ đầu trang); các trang khác vẫn có chip và bấm vào mở Cài đặt.
- Chạy lại bằng `docs/baseline/layout-audit.mjs` (đặt `CHECK=1`) và `docs/baseline/shell-smoke.mjs`; cách chạy ở `docs/baseline/README.md`.

## D2: thẻ quay số và thẻ tiến độ

- Từ 1280px hai thẻ nằm cạnh nhau 7:5 và cao bằng nhau; dưới 1280px một cột. Không cuộn ngang ở 390, 768, 1366, 1440, 1920px.
- Ở 1366×768 nút chính của thẻ quay số (ví chưa có kế hoạch, ví sẵn sàng quay, cần nạp) nằm hẳn trong màn hình mà không phải cuộn.
- Thẻ quay số: kiểm từng trạng thái (chưa kết nối, sai mạng, đang tải, chưa có kế hoạch, sẵn sàng quay, đang quay, chờ khối, mất bí mật, cần nạp chưa cho phép USDC có hai bước 1/2 và 2/2, cần nạp đã cho phép, thiếu số dư, đã xong hôm nay có đồng hồ đếm ngược, hoàn thành kế hoạch). Mỗi trạng thái có một nút chính cao 56px, và nút chạy đúng như trước.
- Thẻ tiến độ: số tiền lớn, vòng tiến độ, ba chỉ số, "Còn phải gửi tối đa", "Xem thêm"; dòng "Có thể rút X" khi đủ điều kiện, lời nhắc khi đang chặn rút (có số đang chờ gửi), "Chưa có khoản nào để rút" khi chưa có tiền. Rút tiền vẫn hỏi xác nhận trước khi gửi.
- Sáng và tối, tiếng Việt và tiếng Anh: chữ đọc rõ, mỗi trạng thái có biểu tượng đi kèm màu.
- Phòng thử để xem mọi trạng thái mà không ký gì: chạy `bun run dev` rồi mở `/docs/d2/lab/index.html?state=ready&theme=dark&width=607` (xem `docs/d2/lab-shots.mjs` để chụp hàng loạt). Phòng thử không nằm trong bản dựng production.

## Layout refinement (D1/D2): window sizes and the sidebar

Run in a window you can resize. Check dark and light.

- Two columns: at 1366px, 1440px and 1920px the two top cards sit side by side (left wider, about 7 to 5) and have the same height.
- Narrow window: drag the window from 1500px down to 1000px. The sidebar folds to icons by itself just under 1280px and opens again from about 1296px (it does not flip back and forth while you sit on the edge). The two cards stack into one column when the content area gets narrower than about 944px (with the sidebar folded that is a window of about 1080px).
- Your choice wins: fold or open the sidebar with the round button on its edge (level with the logo). After a reload it stays as you left it. Pressing the button again to go back to what the window size would do clears your choice (automatic again).
- Short window: at 650px tall every page, "Nhận USDC thử" and Cài đặt are visible, the list shows no scrollbar, and the fold button is reachable. On very short windows only the page list scrolls; Cài đặt stays at the bottom.
- Nothing scrolls sideways at 390, 768, 1093, 1229, 1280, 1366, 1920px.
- Automatic check: `CHECK=1 bun docs/d2/refine-check.mjs` (needs the stand-in browser setup described in `docs/baseline/README.md`) runs all of the above for six sizes, both themes and three sidebar modes, plus a drag test.

## Number board and history (D3)

- Board: four blocks as tabs, 1-100, 101-200, 201-300 and 301-365 (the last one has 65 numbers). Each tab shows how many of its numbers are used. Ten numbers to a row (five on a narrow card), all cells the same size and spacing, at least 44px on the cards of 1280px and up.
- Colours and marks: paid (mint, a small check), waiting to send (gold, a small clock), not drawn (outlined), today (blue ring), the latest draw (gold ring), 300 and up (dashed border). At most one small mark per cell.
- Filter (All / Used / Not drawn) dims the cells that do not match, it does not hide them, so the block keeps its shape.
- "Go to number": type 1 to 365, press Go. The block of that number opens, the cell is selected and focused. 366 or text shows an error. The arrow keys, Home and End move between the four tabs.
- History: a line down the left with one dot per day (mint paid, gold waiting, red missed). Missed days that follow each other fold into one line ("Bỏ lỡ 6 ngày liên tiếp", with the date range); open it to see every day. "Xem thêm (n)" shows more lines. The filter counts (All, Sent, Waiting, Missed) never change when lines are folded.
- Side by side: when the content area is 944px or wider the board takes 7 columns and the history 5, both the same height; the history list scrolls on its own and nothing else scrolls. Narrower: one column, the history grows with its lines.
- Automatic check: `CHECK=1 bun docs/d3/board-history-check.mjs` (real browser, six window sizes, both themes). Pictures of cases a test wallet is not in (a deposit waiting, a plan with long gaps, a finished plan): `bun docs/d3/lab-shots.mjs` (needs the dev server).

## Chart, badges and the whole Savings page (D4)

- Three rows, one split: the draw card and progress card, the chart and the badges, the number board and the history all use the same 7 to 5 columns once the content area is 944px wide or more (same left edge, same column widths, same right edge, 20px between rows). Narrower: every row is one column.
- Chart: the amount and date range on top (the latest day until you move over the chart), three guide lines with amounts, five or six dates along the bottom, a mint dot on each day with a deposit, the first deposit named, the latest amount in a tag. Move the pointer over the chart (or press the arrow keys, Home, End on it) to read any day; Escape or leaving clears it. Long amounts do not get cut on the left.
- Badges: an earned badge is filled with its colour with a check and says what it is for; one still to earn is outlined, shows a bar and "Tiến độ x/y" and the "Chưa mở" tag. The share button is on earned badges only. The progress bar at the top counts the earned ones.
- Automatic check: `CHECK=1 bun docs/d4/page-check.mjs` (real browser, six window sizes, both themes) checks all of this and the console. Pictures of cases a test wallet is not in (no deposit, one deposit, a finished plan with all eight badges): `bun docs/d4/lab-shots.mjs` (needs the dev server).

## Final polish (D5)

- One look everywhere: every card title is the same small capital label and a real heading (the page is `h1`, each card `h2`); cards share the same corners (22px for the first card, 18px for the others, 14px inside), padding (24px) and 20px between rows; the success tags and the amounts in mint are readable on the light theme too.
- Chart: about 5 to 4 wide (a wide card is never flatter than about 3 to 1). With a long plan (many days with a deposit) the days show as small marks along the bottom instead of dots on the line; every day is still there and still readable by hover or the arrow keys.
- Badges: one line each (icon, name, bar and "3/7", or the share button); two columns once the card has room (about 1920px).
- Check everything: `CHECK=1 bun docs/d4/page-check.mjs` (rows, chart, badges; add `PAGE_LANG=en` for English), `CHECK=1 bun docs/d3/board-history-check.mjs`, `CHECK=1 bun docs/d2/refine-check.mjs`, and `bun docs/d5/audit.mjs` (small text, contrast, touch targets, keyboard focus, the platform label, both themes, both languages).

## Group fund: deposit history

Open a fund (Quỹ nhóm), tab Tổng quan.

- The "Lịch sử nạp tiền / Deposit history" card is below the numbers (balance) card and the members card; on a phone it sits right after the members.
- Each deposit shows: the member (name if they share one, otherwise the shortened address), the amount in USDC, the date and time (13/12/2026 02:04), the status (Thành công / Đang chờ / Thất bại, with a check, a clock or a cross) and the transaction hash as a link to the Arc Testnet explorer.
- Deposits that went through are read from the chain (everyone's, including the first deposit when joining or creating a fund). Waiting and failed ones appear only for deposits you sent from this browser: deposit 1 USDC and approve, then look at the card while the wallet is open (nothing yet), after confirming (success), and reject or revert one (a rejected prompt leaves no transaction, so no row; a reverted one shows as failed).
- 10 rows at first, "Xem thêm (n)" for more. Desktop: a table with column titles. Phone: one card per deposit, no sideways scroll.
- If the chain history cannot be read (public RPC busy) the card says so and offers "Thử lại".
- Automatic check: `CHECK=1 bun docs/dh/history-check.mjs` (real browser, desktop and phone, both themes, both languages). Pictures of waiting, failed, many and empty cases: `bun docs/dh/lab-shots.mjs` (needs the dev server; lab in `docs/dh/lab`).
