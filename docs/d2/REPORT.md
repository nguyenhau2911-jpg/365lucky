# D2: thẻ quay số (DrawCard) và thẻ tiến độ (ProgressCard)

Chỉ đổi giao diện, bố cục và cách trình bày. Không đổi `useSavings`, `useSavingsTx`, các hàm `startPlan`, `approveUsdc`, `lockNumber`, `deposit`, `recommit`, `withdraw`, thứ tự và điều kiện xử lý giao dịch, công thức hạn mức phê duyệt USDC, kết nối ví, ABI, địa chỉ hợp đồng, công thức tiết kiệm và tiến độ, quy tắc rút tiền, dữ liệu và khóa localStorage, cách lưu số bí mật, khóa i18n cũ và `id="draw-card"`. Không có dữ liệu giả trong ứng dụng.

## 1. Thay đổi giao diện

**Bố cục (App.tsx):** từ 1280px hàng đầu là hai cột 7:5 (DrawCard 7 cột, ProgressCard 5 cột) và hai thẻ cao bằng nhau. Dưới 1280px giữ một cột như trước. Các hàng bên dưới (huy hiệu, biểu đồ, bảng số, lịch sử) chưa đổi, vẫn 6:6, thuộc D3 và D4.

**DrawCard** (thẻ nổi bật nhất, viền vàng, ánh sáng nhẹ, nút chính 56px cao, chữ 16px, có bóng vàng; hover, focus và disabled có sẵn):
- Đầu thẻ gọn: lời chào, hình và tên, chip trạng thái hôm nay (biểu tượng + chữ), một dòng "Ngày 29/365 · Đã quay 9 số · Chuỗi 1 ngày" và thanh tiến độ mảnh. Bỏ khối ba số liệu cũ vì thẻ tiến độ đã có.
- Thẻ tự đo bề rộng của mình (container query) nên xếp ngang khi đủ chỗ, không phụ thuộc kích thước cửa sổ.
- Nút hành động nằm sát đáy thẻ, nội dung nằm giữa.
- Mỗi trạng thái có hình dạng riêng, các trạng thái có trong code (không thêm trạng thái mới):
  - chưa kết nối ví: heo đất, tiêu đề, nút "Kết nối ví";
  - sai mạng: biểu tượng cảnh báo, nút "Chuyển mạng";
  - đang tải: khung chờ đúng hình dạng thẻ;
  - chưa có kế hoạch: tiêu đề, hai dòng cách chơi có biểu tượng, nút bắt đầu, ghi chú số chữ ký;
  - sẵn sàng quay: ba ô "?" và nút "Quay số hôm nay";
  - đang quay và chờ khối: các chữ số quay, nút Dừng;
  - mất bí mật trong trình duyệt: biểu tượng chìa khóa, nút khôi phục, nút nhập bản sao lưu;
  - cần nạp tiền: số may mắn bằng ô vàng lớn, số tiền lớn; nếu chưa cho phép USDC thì hiện hai bước "Bước 1/2: Cho phép USDC" và "Bước 2/2: Gửi khoản nạp" cùng giới hạn cho phép; cảnh báo hạn nộp và cảnh báo thiếu số dư vẫn giữ;
  - đã xong hôm nay: số hôm nay bằng ô vàng, chip mint "Đã gửi xong", đồng hồ đếm ngược ở đáy thẻ;
  - hoàn thành kế hoạch: biểu tượng mint, nút rút.
- Đồng hồ đếm ngược tách thành thành phần riêng (từ D0), nên thẻ không vẽ lại mỗi giây.

**ProgressCard** (kiểu bảng điều khiển tài chính):
- Số tiền đã tiết kiệm lớn, quy đổi VND (khi bật VND) và mục tiêu, bên phải là vòng tiến độ (vàng, mint khi đạt 100%).
- Ba chỉ số: chuỗi ngày, lượt còn lại, lượt bỏ lỡ; dòng "Còn phải gửi tối đa" đưa lên ngoài; "Xem thêm" giữ số nhỏ nhất, số lớn nhất và ngày dự kiến xong.
- Cuối thẻ: dòng "Có thể rút X" (mint) hoặc lý do chưa rút được, và nút "Rút tiền" cao 48px. Luồng xác nhận rút và điều kiện rút (`canWithdraw`, `blocked`) giữ nguyên.
- Hai thành phần giao diện mới, chỉ để trình bày: `ProgressRing.tsx`, và lớp CSS `.draw-shell`, `.draw-split`, `.stat`, `.progress-*` trong `index.css`.

## 2. Tệp đã chỉnh sửa
`src/components/DrawCard.tsx`, `src/components/ProgressCard.tsx`, `src/components/Greeting.tsx` (phần đầu của thẻ quay số), `src/components/ProgressRing.tsx` (mới), `src/App.tsx` (chỉ hàng đầu: lưới 7:5 và cao bằng nhau), `src/index.css`, `src/i18n/en.ts` và `src/i18n/vi.ts` (thêm khóa mới: `hero.dayOf`, `hero.drawn`, `hero.streak`, `draw.due.step2`, `progress.canWithdraw`, `progress.nothingToWithdraw`, `stats.streakShort`), `docs/baseline/layout-audit.mjs` (thêm tùy chọn chọn mạng và không kết nối ví), `TESTING.md`, thư mục `docs/d2/` (phòng thử và ảnh).

## 3. Giữ nguyên
Toàn bộ logic ở mục trên. Thân hàm của `start`, `payNow`, `stopAndLock` và các điều kiện rẽ nhánh trạng thái trong `DrawCard` được giữ nguyên từng chữ; chỉ JSX bên trong đổi.

## 4. Kiểm tra
- Lint: 0 lỗi, 0 cảnh báo. Typecheck: đạt. Kiểm thử đơn vị: **130 đạt, 0 lỗi**. Dựng bản production: đạt.
- Chromium thật, ví thử chỉ trả lời tài khoản và mạng (không ký, không gửi giao dịch): 1366×768, 1440×900, 1920×1080, sáng và tối.
  - Ví đã xong hôm nay, ví chưa có kế hoạch, chưa kết nối ví: ảnh trong `docs/d2/real/`.
  - Các trạng thái mà ví thật hôm nay không ở (sai mạng, đang tải, sẵn sàng quay, đang quay, chờ khối, mất bí mật, cần nạp tiền chưa cho phép, đã cho phép, thiếu số dư, hoàn thành; thẻ tiến độ khi chưa có kế hoạch, hoàn thành, bị chặn rút): vẽ bằng phòng thử `docs/d2/lab/` với số liệu dựng sẵn, **chỉ để xem giao diện**, không có trong ứng dụng. Ảnh ở `docs/d2/after-shots/` (sau) và `docs/d2/before-shots/` (trước), cùng chữ số đo ở `draw-*.json` và `progress-*.json`.
- Quy tắc cứng của `layout-audit.mjs` (`CHECK=1`): không cuộn ngang, không lỗi trang, thanh bên và nội dung đúng, nút chính nằm trong màn hình: **đạt** ở cả 390, 768, 1366, 1440, 1920. Bài bấm thử `shell-smoke.mjs`: đạt (21 mục).

## 5. Trước và sau
Trang thật (cùng ví, chế độ tối; "trước" là bản D1):

| Màn hình | Thẻ quay số trước | Thẻ quay số sau | Hai cột trước | Hai cột sau | Nút chính (ví chưa có kế hoạch), đáy nút |
|---|---|---|---|---|---|
| 1366×768 | 517 × 573 | 607 × 418 | 517 + 517 | 607 + 428 | 634 → **467** |
| 1440×900 | 554 × 541 | 650 × 418 | 554 + 554 | 650 + 458 | không đo trước → 476 |
| 1920×1080 | 730 × 541 | 855 × 386 | 730 + 730 | 855 + 605 | 530 → **475** |

(Chiều cao thẻ quay số trên trang thật bằng chiều cao thẻ tiến độ vì hai thẻ cùng hàng và cao bằng nhau. Trình duyệt laptop 1366×768 thật chỉ còn khoảng 650px cho trang, nên đáy nút 467px còn dư khoảng 180px, trước đây chỉ dư khoảng 16px.)

Phòng thử, từng thẻ đứng riêng, bề rộng tương ứng 1440 (trước 554px, sau 650px; thẻ tiến độ trước 554px, sau 458px). Đơn vị px:

| Trạng thái | Cao trước | Cao sau | Đáy nút trước | Đáy nút sau |
|---|---|---|---|---|
| Chưa kết nối ví | 231 | 270 | 206 | 245 |
| Chưa có kế hoạch | 485 | 322 | 460 | 269 |
| Sẵn sàng quay | 443 | 308 | 418 | 283 |
| Đang quay | 575 | 424 | 550 | 399 |
| Mất bí mật | 507 | 376 | 430 | 299 |
| Cần nạp, chưa cho phép USDC | 681 | 474 | 632 | 401 |
| Cần nạp, đã cho phép | 657 | 396 | 632 | 343 |
| Cần nạp, thiếu số dư | 681 | 420 | 656 | 367 |
| Đã xong hôm nay | 541 | 336 | không có nút | không có nút |
| Hoàn thành kế hoạch | 439 | 344 | 414 | 319 |
| Thẻ tiến độ (đang chạy) | 319 | 418 | không có | không có |

Thẻ quay số thấp hơn 25 đến 40% ở hầu hết trạng thái. Thẻ tiến độ cao hơn khoảng 100px vì có thêm vòng tiến độ, dòng còn phải gửi và dòng điều kiện rút; nó nằm trong khoảng chiều cao của thẻ quay số (308 đến 474) nên khoảng trống dưới thẻ tiến độ không còn.

## 6. Còn tồn tại hoặc chưa kiểm tra
1. Các hàng bên dưới (huy hiệu và biểu đồ, bảng số và lịch sử) vẫn 6:6 nên cạnh giữa lệch với hàng đầu 7:5 (D3 và D4).
2. Trạng thái "cần nạp", "sẵn sàng quay", "đang quay" và các trạng thái khác chưa thể thấy trên ví thật hôm nay (ví thử đang ở trạng thái "đã xong hôm nay"), nên chỉ kiểm bằng phòng thử có số liệu dựng. Chưa bấm thử luồng ký với ví thật theo đúng yêu cầu không giao dịch thật.
3. Trong trạng thái "đã xong hôm nay", thẻ quay số cao hơn nội dung của nó khoảng 60px nên có khoảng thở giữa; đã đặt nội dung ở giữa.
4. Khi thẻ cao hơn nội dung ở các trạng thái ngắn (sẵn sàng quay, chưa có kế hoạch), nút chính nằm sát đáy thẻ thay vì ngay dưới nội dung; vẫn trong màn hình ở 1366×768.
5. Điện thoại: nút nổi vẫn dùng cơ chế cũ; thẻ chừa thêm khoảng 20px trống phía trên vị trí nút khi nút nổi tách ra (D6).
6. Còn 3 đến 5 chữ nhỏ hơn 12px ở các thẻ khác (nhãn `.label` 11px) và vùng chạm nhỏ hơn 44px của nút ví (40px) và nhãn "Built with Arc Studio" do nền tảng thêm (không sửa được). Hai thẻ D2 không còn chữ dưới 12px và vùng chạm dưới 44px.
7. Chưa kiểm bằng bàn phím thật; nút có vòng focus sẵn của giao diện và đủ vùng chạm.
