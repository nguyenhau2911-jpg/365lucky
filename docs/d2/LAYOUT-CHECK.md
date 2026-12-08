# Kiểm tra bố cục D2 trên bản triển khai trực tiếp

Chỉ kiểm tra và đo. Chưa sửa code hay giao diện. Đo bằng Chromium thật trên **bản Vercel đang chạy**, ví thử `0xe9Df…525a` (đã xong hôm nay), chế độ tối, tiếng Việt. Chương trình đo: `docs/d2/inspect-layout.mjs`; kết quả thô: `docs/d2/inspect/*-inspect.json`; ảnh: `docs/d2/inspect/`.

## 1. Có nằm cạnh nhau 7:5 từ 1280px không? Có.

Bản triển khai trực tiếp đã có đúng các luật CSS (`.page-grid` 12 cột, `.span-7`, `.span-5` trong `@media (min-width: 1280px)`; đã đọc thẳng từ tệp CSS đang phục vụ). Số đo trên trình duyệt thật:

| Chiều rộng cửa sổ (CSS px) | Số cột lưới | Thẻ quay số (x, rộng × cao) | Thẻ tiến độ (x, rộng × cao) | Cùng hàng |
|---|---|---|---|---|
| 1280 × 720 | 12 | 280, 556 × 422 | 856, 392 × 422 | có |
| **1366 × 768** | 12 | 280, **607** × 418 | 907, **428** × 418 | có |
| 1536 × 730 | 12 | 280, 706 × 418 | 1006, 498 × 418 | có |
| **1920 × 1080** | 12 | 344, **855** × 418 | 1219, **605** × 418 | có |

Khoảng cách giữa hai thẻ là 20px. Tỉ lệ 607:428 và 855:605 là 7:5 (cột đơn 69,5px ở 1366 và 105px ở 1920). Cột lưới thực: `69.5px × 12` ở 1366, và hàng đầu dùng `align-items: stretch` nên hai thẻ cao bằng nhau (418px).

## 2. Vì sao ảnh vẫn cho thấy thẻ quay số chiếm gần hết bề rộng?

Vì cửa sổ của bạn **hẹp hơn 1280px (theo CSS px)**. Khi đó lưới bị ép về một cột:

| Chiều rộng cửa sổ | Bố cục | Thẻ quay số | So với vùng nội dung |
|---|---|---|---|
| 1093 × 620 | 1 cột, giới hạn 768px (`lg:max-w-3xl`) | 768 rộng, x=287 | vùng nội dung 781px: chiếm **98%** |
| 1229 × 650 | 1 cột | 768 rộng, x=355 | vùng nội dung 917px: chiếm 84% |
| 1279 × 700 | 1 cột | 768 rộng, x=380 | vùng nội dung 967px: chiếm 79% |
| dưới 1024 | bố cục điện thoại (ngăn kéo) | gần toàn chiều rộng | 100% |

Những cách làm cửa sổ rơi vào vùng này dù màn hình vật lý rộng: **phóng to hệ điều hành hoặc trình duyệt** (1366px ở 125% còn 1093px; 1440px ở 125% còn 1152px; 1920px ở 150% còn 1280px, ở 175% còn 1097px), **DevTools hoặc bảng khác gắn vào cạnh cửa sổ**, hoặc xem app trong khung của trang chia sẻ của Arc Studio (ảnh lỗi MetaMask lúc trước cho thấy khung app rộng khoảng 880px). Nếu bạn gửi ảnh, mình xác định được chính xác; hoặc bạn mở Console và gõ `innerWidth`. Số dưới 1280 xác nhận nguyên nhân.

## 3. Thẻ tiến độ nằm ở đâu?

- Từ 1280px: cột phải của hàng đầu, cùng đỉnh với thẻ quay số (y=142). Ví dụ 1366: x=907, rộng 428; 1920: x=1219, rộng 605.
- Dưới 1280px: **nằm dưới** thẻ quay số, là khối thứ hai (y=498). Ở 1229×650 nó nằm gần hết dưới nếp gập, chỉ lộ phần đầu.

Chuỗi DOM thực của cả hai thẻ (1366×768), mỗi bậc kèm kiểu hiển thị và tọa độ:

```
main.min-w-0.flex-1.px-4…                         block          x248 y32  1118×4752
└ div.mx-auto.w-full.max-w-[1480px].space-y-6      block          x280 y60  1054×4596   (max-width 1480px)
  └ div.mx-auto.w-full.space-y-5.lg:max-w-3xl.xl:max-w-none   block   x280 y142 1054×4514
    └ div.page-grid.page-grid-stretch              GRID 12 cột    x280 y142 1054×418   (cột 69,5px ×12, gap 20px, align-items: stretch)
      ├ div.span-7.[&>section]:h-full              grid-column: span 7   x280 y142 607×418
      │ └ section.card-hero.draw-shell#draw-card   flex           x280 y142 607×418
      └ div.span-5.[&>section]:h-full              grid-column: span 5   x907 y142 428×418
        └ section.card.progress-shell              flex           x907 y142 428×418
```

Ảnh có cả hai thẻ: `docs/d2/inspect/1366x768-first-row.png`, `1920x1080-first-row.png`; ảnh cả màn hình: `…-fold.png`; ảnh cả khu vực nội dung: `1366x768-main.png`, `1920x1080-main.png`. Cảnh đối chiếu bị xếp dọc: `1093x620-fold.png`, `1229x650-fold.png`.

## 4. Thanh cuộn của thanh bên

Thanh bên (`nav`) dính cố định ngay dưới dải Testnet, cao `100dvh − 32px`. Bên trong có **hai khối**: danh sách trang (cuộn được, `overflow-y: auto`) và **khối ghim dưới cùng** (Cài đặt + "Thu gọn thanh bên", cao 105px).

| Chiều cao cửa sổ | Nội dung danh sách | Vùng nhìn thấy | Có cuộn? |
|---|---|---|---|
| 1080, 950, 768 | 422px | 847 / 717 / 535 | không |
| **650** (laptop 1366×768 thật, đã trừ thanh địa chỉ) | 422px | 417 | **có, thiếu 5px** |
| 620 | 422px | 387 | **có, thiếu 35px**, mục "Nhận USDC thử" bị cắt khỏi tầm nhìn (xem `1093x620-fold.png`) |

Danh sách bắt đầu cuộn khi chiều cao cửa sổ nhỏ hơn khoảng **655px**. Chạy headless thanh cuộn là dạng ẩn (rộng 0); trên Windows với thanh cuộn thường sẽ thấy thanh cuộn ~15px trong thanh bên, ăn vào bề rộng các mục.

**Nguyên nhân là D1:** nút "Thu gọn thanh bên" thêm 48px vào khối ghim dưới cùng (57 lên 105px), nên ngưỡng tăng từ khoảng 607px lên khoảng 655px. Các lần đo D0 và D1 dùng chiều cao 768 và 1080 nên không thấy; mình chưa đo ở chiều cao cửa sổ thật của laptop (khoảng 650). Đây là một thiếu sót của mình.

## 5. Khác biệt giữa báo cáo D2 và bản triển khai

- **Từ 1280px trở lên: không khác.** Các số trong báo cáo D2 (607+428, 650+458, 855+605, chiều cao 418) khớp bản trực tiếp.
- **Điều báo cáo D2 thiếu:**
  1. Chỉ đo ở 390, 768, 1366, 1440, 1920. **Không đo 1024 đến 1279px**, đúng vùng mà phóng to 125% và DevTools gắn cạnh đẩy cửa sổ vào. Báo cáo ghi "dưới 1280px giữ một cột" nhưng không cảnh báo rằng vùng này khá phổ biến và khi đó thẻ quay số rộng 768px, thẻ tiến độ nằm dưới.
  2. Không đo thanh bên ở chiều cao cửa sổ thật (khoảng 650px).

## 6. Đề xuất (chưa làm, chờ bạn quyết)

**A. Hai cột ở cửa sổ hẹp hơn 1280px.** Chọn một:
1. Từ 1024 đến 1279px, thanh bên tự thu gọn thành cột biểu tượng 72px (bạn vẫn mở rộng lại được) và hai cột 7:5 bật từ khoảng 1100px (nội dung khoảng 960px: 540 + 375). Đề nghị của mình.
2. Hai cột bật theo bề rộng thật của vùng nội dung (từ khoảng 940px), nên thanh bên thu gọn thì bật sớm hơn.
3. Giữ nguyên (một cột đến 1279px) và chỉ nới giới hạn 768px lên 960px.

**B. Thanh bên ở màn hình thấp.** Đưa nút thu gọn lên hàng logo (bớt 48px khối ghim), thu khoảng cách khi chiều cao dưới 700px, và đảm bảo không có thanh cuộn ở chiều cao từ 600px trở lên.

**C. Sau khi sửa A và B:** đo lại ở 1093×620, 1229×650, 1280×720, 1366×650, 1366×768, 1920×950, 1920×1080 và chạy thêm các mốc này trong kiểm tra tự động.
