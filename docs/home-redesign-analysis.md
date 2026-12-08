# 365 Lucky: phân tích trang chủ trước khi nâng cấp giao diện

Báo cáo này chỉ đọc mã nguồn, chưa chỉnh sửa dòng code nào, chưa xóa component, chưa đụng tới logic blockchain, địa chỉ hợp đồng, ABI hay cơ chế giao dịch.

**Cách kiểm tra:** đọc mã nguồn các tệp được nêu, dựng ứng dụng trong môi trường DOM giả lập (đã dùng ở lượt trước) để xác nhận các trang hiển thị không lỗi, và tính tỉ lệ tương phản màu từ các biến CSS. **Chưa xem bằng mắt** trên trình duyệt thật: sandbox không chạy được trình duyệt đồ họa (thiếu thư viện hệ thống). Các nhận xét về bố cục dưới đây suy ra từ mã (lớp Tailwind, điểm gãy, CSS), nên cần ảnh chụp thật của bạn để xác nhận trước khi sửa.

---

## 1. Cấu trúc trang chủ hiện tại

"Trang chủ" là trang `savings` (Ví tiết kiệm 365 ngày). Ứng dụng không dùng router: `src/App.tsx` giữ một `useState<Page>` (`savings`, `free`, `send`, `shared`, `group`, `rank`, `settings`) và chỉ hiển thị `pages[page]`. Trang mở sẵn là `savings`, trừ khi URL có `?quy=` (link mời quỹ nhóm).

```
App
└─ I18nProvider
   └─ AppContent                      (mọi hook dữ liệu và giao dịch nằm ở đây)
      ├─ TestnetBanner                (dải cam "Testnet, no real money")
      ├─ ToastRegion                  (thông báo giao dịch, mạng)
      ├─ Onboarding                   (hướng dẫn 4 bước lần đầu)
      └─ AppShell                     (khung: menu trái / ngăn kéo trên điện thoại)
         ├─ [tiêu đề trang + BalanceChip + ProfileChip + ConnectKitButton + chuông]
         ├─ Mascot                    (heo đất, lời nhắn ngắn)
         └─ trang "savings":
            ├─ Greeting                       (chỉ khi đã nối ví đúng mạng)
            ├─ lưới 2 cột (từ 1280px):  DrawCard  |  ProgressCard (hoặc CardSkeleton)
            ├─ Accordion "Huy hiệu"  →  Achievements
            ├─ Accordion "Biểu đồ"   →  ProgressChart       (mở sẵn trên màn rộng)
            └─ lưới 2 cột (từ 1280px):
                  màn rộng:      Accordion "Bảng số" → NumberBoard | HistoryCard
                  điện thoại:    HistoryCard rồi Accordion "Bảng số" → NumberBoard
```

**Điểm gãy bố cục**
- Dưới 640px (`useIsDesktop` = false): một cột, `max-w-2xl`, thanh trên có nút menu, logo, hồ sơ, chuông, nút ví; số dư nằm dòng riêng; đệm đáy `pb-52` để chừa chỗ cho nút hành động nổi.
- Từ 640px: menu trái cố định, nội dung `max-w-5xl`, đệm đáy `pb-32`.
- Từ 1280px (`xl:`): hai cột cho hai lưới. Từ 640 đến 1279px vẫn một cột dù màn hình rộng.

**Thứ tự nội dung trên điện thoại** (cuộn dọc): dải Testnet, thanh trên, tiêu đề, số dư, heo đất (khi có lời nhắn), lời chào, thẻ quay số, thẻ tiến độ, ba thẻ gập (huy hiệu, biểu đồ), lịch sử, bảng số gập.

---

## 2. Từng component: chức năng, props, state, dữ liệu, kết nối chuỗi

| Component | Chức năng | Props | State cục bộ | Dữ liệu dùng | Kết nối ví / chuỗi |
|---|---|---|---|---|---|
| `Greeting` (56 dòng) | Lời chào theo giờ, một câu gợi ý theo trạng thái, chip hồ sơ | `view: SavingsView` | `useNow(30)` | `view.drawState`, `view.address` | Chỉ đọc. Không gọi chuỗi. |
| `DrawCard` (374) | Thẻ hành động chính, máy trạng thái 9 nhánh (chưa nối ví, sai mạng, đang tải, chưa có kế hoạch, hoàn tất, phải nộp số đã khóa, đã xong hôm nay, thiếu mã bí mật, chờ khối, sẵn sàng quay, đang quay) | `view`, `actions`, `sticky?` | `phase` (idle/spinning), `stopping`, `bump`, đồng hồ giây (`useNowSeconds`, cập nhật mỗi 1 giây) | `plan`, `drawState`, `draws`, `balance`, `allowance`, `targetRaw`, `vndPerUsdc`, `nextDayStart`, `planId`, bí mật lưu trong trình duyệt | **Có.** `useAccount`, `useSwitchChain`, `usePublicClient`; giao dịch qua `actions`: `startPlan`, `approveUsdc`, `lockNumber`, `deposit`, `recommit`, `withdraw`; đọc số khối neo trước khi khóa số |
| `ProgressCard` (248) | Số đã tiết kiệm, % mục tiêu, thanh tiến độ, 3 ô số liệu, phần mở rộng (số nhỏ/lớn nhất còn lại, còn nợ, chuỗi ngày, ngày dự kiến xong), nút rút | `plan`, `draws`, `remainingSet`, `todayDay`, `targetRaw`, `vndPerUsdc`, `busy`, `onWithdrawAll` | `confirming`, `expanded` | `computeSavingsStats` (lib thuần), `useMoney`, `useHideBalance` | **Có, gián tiếp:** nút rút gọi `onWithdrawAll` (`withdraw` nếu đã hoàn tất, `cancelPlan` nếu chưa). Có bước xác nhận. |
| `NumberBoard` (267) | Lưới 365 ô: đã nộp, chờ nộp, còn trong hộp; lọc; chi tiết ô; chú giải | `plan`, `draws`, `remainingSet`, `todayIndex`, `planId`, `user` | `filter`, `selected` | `remainingSet`, nhật ký giao dịch cục bộ (`loadDepositTxs`), `requiredDepositRaw` | Không gửi giao dịch. Chỉ tạo liên kết trình khám phá. |
| `ProgressChart` (76) | Đường tích lũy tiền theo ngày (SVG tự vẽ) | `plan`, `draws`, `todayDay` | không | `cumulativeSeries` (lib thuần) | Không. |
| `HistoryCard` (265) | Lịch sử theo tháng, lọc (tất cả/đã nộp/chờ/bỏ lỡ), chi tiết từng lượt, xuất CSV, trạng thái rỗng có nút kêu gọi | `plan`, `draws`, `todayDay`, `planId`, `user`, `cta`, `onAction` | `filter`, `open`, `filtersOpen` | `buildHistoryRows`, `groupByMonth`, `savingsCsv`, nhật ký giao dịch cục bộ | Không gửi giao dịch. `onAction` chỉ cuộn tới `#draw-card`. |
| `Achievements` (68) | Lưới huy hiệu, chia sẻ ảnh | `list`, `onShare` | không | `useAchievements` (lib thuần `achievements.ts`) | Không. Chỉ đọc kế hoạch và lượt quay. |

**Hook ở cấp `AppContent`** (không nằm trong các component trên): `useSavings` (đọc hợp đồng), `useSavingsTx` (mọi lệnh ghi), `useTxToasts`, `useNetworkToast`, `useResumeSync` (làm mới khi quay lại tab, đổi tài khoản/mạng, không tải lại trang), `useDrawReminder`, `useAchievements`, `useIsDesktop`.

**Thành phần nối ví hoặc gửi giao dịch:** `DrawCard` (nặng nhất), `ProgressCard` (nút rút), `SettingsPage` (bật/tắt quay tức thì), cùng `AppShell` (ConnectKitButton) và `App` (connectPrompt). Greeting, NumberBoard, ProgressChart, HistoryCard, Achievements thuần hiển thị.

---

## 3. Hệ thống CSS (`src/index.css`, `tailwind.config.js`)

- **Tailwind v3** (`@tailwind base/components/utilities`), `theme.extend` rỗng. Toàn bộ màu đi qua **biến CSS** trong `:root` (tối, mặc định) và `[data-theme='light']`; thành phần dùng chúng qua `style={{ color: 'var(--muted)' }}` rất nhiều lần, ít dùng lớp màu của Tailwind. Hệ quả: đổi màu dễ (một chỗ) nhưng mã dài và khó đọc.
- **Token:** nền, `--surface`, `--surface-strong`, `--surface-muted`, chữ `--ink`, `--ink-2`, `--muted`, `--subtle`, viền, vàng `--accent` (+ gradient), trạng thái `--paid`, `--pending`, `--free`, `--today`, `--danger`, `--large`, `--success/--warn` và nền mờ tương ứng, bán kính thẻ 18px, đổ bóng thẻ.
- **Lớp dùng chung:** `.card`, `.inner`, `.label`, `.btn-primary` (48px, gradient vàng), `.btn-ghost` (44px), `:focus-visible`, `.display` (Space Grotesk), `.mono`; hoạt hình `cell-today`, `bill-fall`, `toast-bar`, `mascot-wiggle`.
- **Chuyển động:** có `prefers-reduced-motion` (tắt hoạt hình, rút ngắn chuyển tiếp).
- **Phông:** DM Sans, Space Grotesk, JetBrains Mono tải từ Google Fonts trong `index.html` (một phụ thuộc mạng bên ngoài).
- **Chủ đề:** `lib/theme.ts` đặt `data-theme` lên `<html>`, lưu `localStorage` (`lucky365-theme`), mặc định tối.

**Tương phản đã tính** (WCAG, cần ≥ 4,5 cho chữ thường):
- Tối: chữ chính trên thẻ 15,45; `--muted` 6,88; `--subtle` 5,40; chữ đậm trên nút vàng 11,66; chữ trên ô đã nộp 9,85, ô chờ 8,82. Đạt.
- Sáng: `--subtle` trên nền mint 4,72 (sát ngưỡng); `--muted` 5,80; chữ trắng trên ô đã nộp 5,38, ô chờ 5,02; chữ trên nút vàng 7,42; liên kết 5,78. Đạt nhưng `--subtle` không còn dư địa.

---

## 4. Đánh giá desktop, mobile, tối/sáng, đa ngôn ngữ

- **Desktop:** menu trái + `max-w-5xl`. Hai cột chỉ bật từ 1280px; ở 640 đến 1279px các thẻ trải một cột rất rộng (thẻ quay số và thẻ tiến độ xếp chồng, nhiều khoảng trống ngang). Đây là chỗ cần xem ảnh thật.
- **Mobile (< 640px):** một cột, nút hành động chính nổi ở đáy (`StickyAction`, portal, cách đáy 64px để chừa nhãn "Built with Arc Studio"). Hậu quả: nút chính xuất hiện hai lần về mặt DOM nhưng chỉ một lần thấy; `pb-52` tạo khoảng đệm lớn cuối trang. Ba thẻ gập ở giữa giúp trang gọn, nhưng thẻ quay số nằm sau dải Testnet, heo đất, lời chào nên có thể bị đẩy xuống dưới màn hình đầu tiên.
- **Tối / sáng:** cả hai đều có đủ token. Nền sáng mint với thẻ bán trong suốt (`rgba(255,255,255,0.72)`), phụ thuộc màu nền phía sau. Mọi trạng thái đều có biểu tượng đi kèm màu (đúng quy tắc đã đặt).
- **Đa ngôn ngữ:** `vi.ts` và `en.ts` đều 1.189 khóa, kiểu `MessageKey` buộc hai bên khớp nhau. Chọn ngôn ngữ theo `navigator.language`, lưu `lucky365-lang`. Ngày tháng dùng `locale`. Còn vài chuỗi gắn cứng: `D{order}` trong ô NumberBoard, nhãn "USDC", "365 Lucky", dấu "—". Chuỗi tiếng Việt thường dài hơn tiếng Anh nên cần thử các nhãn nút, tab lọc (4 tab chia đều trên điện thoại).

---

## 5. Component có thể tái sử dụng

**Đã dùng chung toàn app (giữ nguyên):** `.card`, `.inner`, `.label`, `.btn-primary`, `.btn-ghost`, `Accordion`, `CardSkeleton`, `StickyAction`, `FriendlyTime`, `ShortHex`, `BalanceToggle`, `AmountField`, `Avatar`/`ProfileChip`, `NumberRoller`, `useMoney`, `useNow`.

**Đang bị lặp, nên gom thành một thành phần chung (chỉ phần trình bày):**
- `Tile` (ProgressCard) và ô số liệu ở các trang khác: ô nhãn + số lớn + chú thích.
- `StateChip` (NumberBoard) và `STATUS` chip (HistoryCard): cùng ý "biểu tượng + chữ + màu trạng thái".
- `Detail` (NumberBoard) và `Row` (HistoryCard): hàng khóa/giá trị.
- Mẫu tab lọc (NumberBoard, HistoryCard): cùng cấu trúc `role="tablist"` 3 đến 4 nút.
- Đồng hồ đếm ngược (đang nằm lẫn trong `DrawCard`).

---

## 6. Phần cần cải thiện về giao diện

**Ưu tiên cao**
1. **Thứ tự và nhịp trang:** nên có một "thẻ đầu trang" gộp lời chào, trạng thái hôm nay (đã quay/chưa, chuỗi ngày, % mục tiêu) và nút hành động chính, để người dùng biết phải làm gì ngay màn hình đầu. Hiện lời chào chỉ là chữ, còn thẻ quay số ở dưới.
2. **Chữ quá nhỏ:** ô NumberBoard dùng chữ 9px, 10px, 13px và chồng 4 loại ký hiệu trong một ô 44px (số, `D#`, biểu tượng hôm nay/mới nhất, dấu đã nộp, sao). Khó đọc, nhất là trên điện thoại. Nên tối thiểu 12px và giảm số ký hiệu mỗi ô.
3. **Điểm gãy 640 đến 1279px:** một cột quá rộng; cần cột chính + cột phụ sớm hơn hoặc giới hạn độ rộng thẻ.
4. **Thẻ đều nhau về trọng lượng thị giác:** mọi thẻ cùng `card p-5`; thẻ quay số (hành động) không nổi hơn thẻ tiến độ (thông tin). Cần phân cấp: một thẻ chính, các thẻ phụ nhẹ hơn.
5. **Trạng thái rỗng và chưa nối ví** trên trang chủ là chữ + nút; có thể dùng minh họa heo đất đã có sẵn để thân thiện hơn.

**Ưu tiên vừa**
6. `DrawCard` render lại mỗi giây (`useNowSeconds`) ngay cả khi không hiện đồng hồ; chuyển bộ đếm vào một thành phần nhỏ.
7. `ProgressCard` quá dài: tiêu đề, số lớn, thanh, 3 ô, nút mở rộng, 5 ô nữa. Có thể thu gọn thành số lớn + vòng/thanh tiến độ + 3 chỉ số, phần còn lại để mở rộng (đã có, cần sắp xếp lại).
8. Thẻ gập (Accordion) dùng `span.label` chứ không phải tiêu đề (`h2`/`h3`), nên cấu trúc đề mục cho trình đọc màn hình bị đứt.
9. Mã dài vì `style={{ color: 'var(--...)' }}`: ánh xạ token vào `tailwind.config.js` (`text-muted`, `bg-surface`...) để mã ngắn, ít lỗi.
10. Biểu đồ chỉ có một đường, không có trục tiền, không tương tác; có thể thêm mốc đầu cuối và điểm hôm nay.
11. Tab lọc 4 nút `grid-cols-4` có thể tràn nhãn tiếng Việt trên màn hẹp.
12. `Achievements` là lưới 2 cột dài; có thể dùng dải cuộn ngang hoặc chỉ hiện huy hiệu tiếp theo.

**Nên làm cùng lúc**
13. Chuỗi gắn cứng (`D#`, `USDC`) đưa vào i18n hoặc hằng số.
14. Phông từ Google Fonts: thêm phông dự phòng gần giống để không nhảy bố cục khi tải chậm.

---

## 7. Những phần tuyệt đối không được thay đổi (liên quan logic)

Chỉ được đổi **cách hiển thị**; các mục sau giữ nguyên hành vi, tên, thứ tự và tham số.

**Hợp đồng và cấu hình**
- `src/abi/savings.ts`, biến môi trường địa chỉ (`VITE_SAVINGS_CONTRACT` và các biến khác), `src/lib/savings.ts` (hằng số, `DrawState`, `PlanStatus`, `PLAN_LENGTH`, `vndFor`, `requiredDepositRaw`, `loadSecret`, `fmtCountdown`), `src/config.ts` (chuỗi, vận chuyển, gom đọc), `src/onchain-*.ts`.

**Đọc dữ liệu**
- `useSavings`: nhóm đọc nhẹ 5 giây, nhóm đọc nặng 30 giây, `enabled` chỉ khi có ví, `allowFailure: false`, các giá trị ví chưa nối ví phải rỗng. Không đổi khóa truy vấn, chu kỳ hay thứ tự trong mảng kết quả.

**Ghi giao dịch** (`useSavingsTx`)
- Mọi lệnh `startPlan`, `lockNumber`, `deposit`, `recommit`, `approveUsdc`, `cancelPlan`, `withdraw`, `withdrawAll`, `setInstantDraws`, đối số của chúng, và việc ghi nhật ký giao dịch (`recordDepositTx`).

**Luồng trong `DrawCard`** (đổi giao diện từng nhánh được, đổi điều kiện nhánh thì không)
- Thứ tự nhánh theo `isConnected`, `chainId`, `view.isLoading`, `DrawState.*`; điều kiện `hasSecret`; công thức hạn mức duyệt `budget = targetRaw + PLAN_LENGTH − totalDeposited`; luồng "nộp = duyệt (nếu thiếu) rồi `deposit`"; `stopAndLock` (lấy số khối neo bằng `getBlockNumber`, đọc bí mật cục bộ, gọi `lockNumber`); nhắc sao lưu một lần mỗi ví; `BackupImportButton` và `bump`.
- Bí mật quay số chỉ nằm trong trình duyệt, theo ví và `commitment`; không được hiển thị, ghi log hay gửi đi.

**Quy tắc hiển thị có ý nghĩa nghiệp vụ**
- `ProgressCard`: điều kiện `blocked` (đang có số chờ nộp thì không rút), `canWithdraw`, bước xác nhận trước khi rút, chọn `withdraw` hay `cancelPlan` theo `PlanStatus.Completed`.
- `NumberBoard`: ô "còn trong hộp" là số **thuộc** `remainingSet`; `todayIndex` lấy từ giờ chuỗi (`nextDayStart / 86400 − 1`), không dùng đồng hồ máy.
- Phần tử `id="draw-card"` (đích cuộn của `HistoryCard.onAction`) và mọi `aria-*`/`role` hiện có (tab, thanh tiến độ, `role="timer"`, `aria-live`).
- Tiền: nguyên tắc một số dư USDC duy nhất, hiển thị qua `useMoney`; không tự đổi đơn vị ngoài `onchain-money`.
- Mọi giá trị hiển thị lấy từ `lib/stats.ts`, `lib/history.ts`, `lib/chart.ts`, `lib/achievements.ts` (đã có kiểm thử); đổi giao diện không được sửa công thức.

**Hạ tầng quanh trang**
- `useResumeSync`, `useTxToasts` (`scope: 'tx:savings'`), `useNetworkToast`, `useDrawReminder`, `StickyAction` (cổng, vị trí cách đáy để không đè nhãn "Built with Arc Studio"), `ToastRegion`, `Onboarding`, `TestnetBanner`.
- Khóa i18n: không đổi tên hay xóa; thêm khóa mới phải thêm đủ cả `vi.ts` và `en.ts`. Khóa `localStorage` (`lucky365-theme`, `lucky365-lang`, ...) giữ nguyên để không mất cài đặt người dùng.

---

## 8. Kế hoạch chỉnh sửa theo giai đoạn

Mỗi giai đoạn nhỏ, xong là chạy `lint`, `typecheck`, `bun test`, dựng thử và để bạn xem trước khi sang giai đoạn tiếp. Không giai đoạn nào đụng vào danh sách ở mục 7.

| GĐ | Nội dung | Tệp chủ yếu | Rủi ro |
|---|---|---|---|
| **0. Chuẩn bị** | Bạn gửi ảnh chụp hiện trạng (điện thoại và máy tính, tối và sáng, tiếng Việt và tiếng Anh) làm mốc so sánh; mình thêm bài kiểm tra "dựng trang không lỗi" cho trang chủ. | `tests/` | Rất thấp |
| **1. Nền tảng thiết kế** | Ánh xạ token vào Tailwind, thang cỡ chữ (không dưới 12px), khoảng cách, lớp mới (ô số liệu, chip trạng thái), phông dự phòng. Chưa đổi bố cục. | `index.css`, `tailwind.config.js` | Thấp |
| **2. Thẻ đầu trang** | Gộp Greeting + trạng thái hôm nay + chỉ số nhanh (chuỗi ngày, % mục tiêu) và vị trí linh vật; chỉ đọc dữ liệu `view` có sẵn. | `Greeting.tsx` (+ 1 component trình bày mới) | Thấp |
| **3. DrawCard** | Làm đẹp từng trạng thái (số lớn, đồng hồ, biểu tượng), tách bộ đếm giây thành thành phần nhỏ; giữ nguyên máy trạng thái, handler, `id="draw-card"`. | `DrawCard.tsx` | **Trung bình** (thẻ gần giao dịch nhất) |
| **4. Tiến độ và biểu đồ** | Sắp xếp lại ProgressCard (số lớn, vòng/thanh, 3 chỉ số, phần mở rộng), biểu đồ có mốc đầu/cuối/hôm nay, dải huy hiệu gọn. | `ProgressCard.tsx`, `ProgressChart.tsx`, `Achievements.tsx` | Thấp |
| **5. Bảng số và lịch sử** | Ô dễ đọc (chữ ≥ 12px, ít ký hiệu hơn), chế độ gọn/rộng, phân trang lịch sử, gom `StateChip`/`Detail`/tab lọc dùng chung. | `NumberBoard.tsx`, `HistoryCard.tsx` | Thấp đến trung bình |
| **6. Đáp ứng và hoàn thiện** | Điểm gãy 640 đến 1279px, thanh hành động nổi trên điện thoại, đề mục thẻ gập, rà tương phản sáng/tối, đồ độ dài chuỗi tiếng Việt, giảm chuyển động. | `App.tsx` (chỉ bố cục), `Accordion.tsx`, `AppShell.tsx` | Trung bình |
| **7. Kiểm tra và đưa lên** | Lint, typecheck, toàn bộ bài kiểm thử, dựng DOM từng trang, bạn xem ảnh thật, rồi triển khai. | | Thấp |

**Cách đảm bảo không phá logic:** mỗi giai đoạn chỉ sửa tệp trình bày; sau mỗi giai đoạn so sánh danh sách `useSavingsTx`/`useSavings` (không đổi), chạy bộ kiểm thử `lib/*`, và dùng bản dựng DOM để chắc các trạng thái của `DrawCard` vẫn hiển thị đúng. Có thể quay về bản trước từng giai đoạn.

---

## Câu hỏi cần bạn xác nhận trước khi làm

1. **Hướng thị giác:** giữ nền navy + vàng và làm tinh tế hơn, hay muốn đổi mạnh (tươi, vui hơn, nhiều minh họa heo đất)?
2. **Ưu tiên:** điện thoại trước hay máy tính trước?
3. **Thẻ gập:** giữ huy hiệu, biểu đồ, bảng số dạng gập, hay đưa một phần ra hiển thị sẵn trên máy tính?
4. **Thẻ đầu trang:** đồng ý gộp lời chào + trạng thái hôm nay + nút chính thành một thẻ không?
5. **Phạm vi:** chỉ trang chủ `savings`, hay sau đó áp cùng phong cách cho Ví tự do, Ví chung, Quỹ nhóm?
6. Bạn có thể gửi ảnh chụp hiện trạng (GĐ 0) không?
