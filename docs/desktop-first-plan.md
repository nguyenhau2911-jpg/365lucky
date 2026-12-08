# 365 Lucky: kế hoạch giao diện theo hướng Desktop First (bản cập nhật)

Tài liệu này **thay thế phần "Kế hoạch" của bản mobile-first trước**. Chưa có dòng code nào được sửa theo kế hoạch này. Mỗi giai đoạn chỉ bắt đầu sau khi bạn xác nhận.

Mọi thứ trong mục 7 của `docs/home-redesign-analysis.md` (hook, hợp đồng, ABI, địa chỉ, giao dịch, công thức, khóa lưu trữ, khóa i18n) **vẫn tuyệt đối giữ nguyên**.

## 1. Hiện trạng ở ba cỡ màn hình mục tiêu

Số liệu tính từ mã hiện tại: thanh bên rộng 248px, nội dung có lề ngang 32px mỗi bên và bị giới hạn `max-w-5xl` (1024px). Hai cột chỉ bật từ 1280px.

| Màn hình | Chỗ cho nội dung | Nội dung thực tế dùng | Cột | Vấn đề |
|---|---|---|---|---|
| 1366px | khoảng 1054px | 1024px | 2 (mỗi cột ~500px) | Vừa khít nhưng thẻ hẹp; Bảng số chen 365 ô trong ~500px nên rất dài |
| 1440px | khoảng 1128px | 1024px | 2 (~500px) | Thừa ~100px, thẻ vẫn hẹp |
| 1920px | khoảng 1672px | 1024px | 2 (~500px) | **Bỏ phí gần 650px bên phải**; trang trông lép, phải cuộn rất dài |

Thêm hai điểm cần lưu ý:
- Bố cục "desktop" (có thanh bên) hiện bật từ **640px**, nghĩa là ở 640 đến 1023px nội dung chỉ còn khoảng 340 đến 700px. Đây là rủi ro lỗi trên màn hình nhỏ nên cần xử lý trong giai đoạn khung (xem D1).
- Màn hình 1366×768 chỉ còn khoảng 600 đến 650px chiều cao nhìn thấy sau thanh trình duyệt. Thẻ quay số phải hiện đủ nút chính **mà không phải cuộn**.

## 2. Bố cục đề xuất

Lưới 12 cột, khoảng cách 24px, thanh bên cố định bên trái. Nội dung rộng tối đa 1480px (căn giữa ở màn hình rất rộng).

### 1366px và 1440px: hai cột 7 : 5

```
┌────────┬──────────────────────────────────────────────────────────────┐
│        │ Tiêu đề trang                    [Số dư] [Hồ sơ] [Ví] [Chuông]│
│ SIDE   ├───────────────────────────────────────┬──────────────────────┤
│ BAR    │ THẺ QUAY SỐ (nổi bật nhất)            │ TIẾN ĐỘ              │
│ 248px  │ lời chào + trạng thái + 3 chỉ số      │ số lớn, thanh, 3 ô   │
│ cố     │ ─────────────────────────────────     │                      │
│ định   │ SỐ LỚN / NÚT QUAY / NÚT GỬI           │ Huy hiệu (lưới 2x4)  │
│        ├───────────────────────────────────────┼──────────────────────┤
│        │ BIỂU ĐỒ (rộng, có mốc)                │ LỊCH SỬ (khung cao   │
│        ├───────────────────────────────────────┤ bằng Bảng số, cuộn   │
│        │ BẢNG SỐ: 4 khối 10x10 (2x2) + chi tiết│ riêng, theo tháng)   │
└────────┴───────────────────────────────────────┴──────────────────────┘
```

### 1920px: giữ 7 : 5 nhưng rộng hơn và thoáng hơn

Nội dung ~1480px nên mỗi cột gần gấp rưỡi hiện nay. Bảng số xếp 4 khối 10x10 thành một hàng ngang (hoặc 2x2) và chi tiết ô được chọn hiện ở khung bên cạnh. **Phương án 3 cột (5 : 4 : 3)** cho 1920px được nêu ở câu hỏi 2 bên dưới.

### Thứ bậc thị giác

1. **Thẻ quay số** lớn nhất, đứng đầu bên trái, có nền riêng (viền vàng, ánh sáng nhẹ), chữ số và nút chính lớn nhất trang.
2. Thẻ Tiến độ (số tiền lớn) bên phải.
3. Các thẻ còn lại nhẹ hơn: không viền vàng, chữ và độ đậm thấp hơn.

## 3. Những gì giữ nguyên, những gì chỉ đổi trình bày

- **Giữ nguyên:** toàn bộ logic ở mục 7 báo cáo trước; máy trạng thái của thẻ quay số; `id="draw-card"`; các khóa lưu trữ và khóa i18n cũ.
- **Chỉ đổi trình bày:** lưới, khoảng cách, cỡ chữ, màu, thứ tự các thẻ trên desktop, cách xếp ô của Bảng số, khung cuộn của Lịch sử, biểu đồ.
- **Màn hình nhỏ:** chưa tối ưu, nhưng giữ bố cục điện thoại hiện có và không để lỗi nặng (xem mục 5).

## 4. Kế hoạch theo giai đoạn (mỗi giai đoạn chờ bạn xác nhận)

| GĐ | Nội dung | Tệp chủ yếu | Rủi ro |
|---|---|---|---|
| **D0. Mốc và lưới an toàn** | Bạn gửi ảnh hiện trạng ở 1366, 1440, 1920 (tối và sáng). Mình thêm kiểm tra "dựng trang không lỗi" ở 390, 768, 1366, 1440, 1920 px. Chưa đổi giao diện. | `tests/` | Rất thấp |
| **D1. Khung trang** | Nội dung rộng tới 1480px thay vì 1024px; thanh bên cố định cao hết màn hình, thêm nút thu gọn thành cột biểu tượng (nhớ lựa chọn); thanh tiêu đề gọn hơn; **đưa ngưỡng thanh bên từ 640 lên 1024px** (màn hình nhỏ dùng menu ngăn kéo, tránh nội dung bị ép); lưới 12 cột và các điểm gãy 1280 / 1536 / 1760px. | `AppShell.tsx`, `SideNav.tsx`, `index.css`, `useIsDesktop.ts` | Trung bình thấp |
| **D2. Thẻ quay số nổi bật** | Sắp xếp lại bên trong thẻ cho màn hình rộng: chữ số và nút chính lớn hơn, chỉ số nhanh nằm ngang, đồng hồ đếm rõ; ngân sách chiều cao để nút chính hiện đủ trong 1366×768; thẻ Tiến độ chuyển sang bố cục rộng. Giữ nguyên máy trạng thái, handler, giao dịch. | `DrawCard.tsx` (chỉ phần bố cục và lớp CSS), `Greeting.tsx`, `ProgressCard.tsx`, `App.tsx` (lưới) | **Trung bình** (gần giao dịch nhất) |
| **D3. Bảng số và Lịch sử** | Bảng số: mỗi 100 số là một khối 10x10, ô lớn rõ, ô đã chọn mở chi tiết ở khung bên cạnh, giữ ô "Đi tới số". Lịch sử: khung có chiều cao bằng Bảng số, cuộn riêng trong khung (chỉ desktop), phân trang theo tháng, hàng gọn hơn. | `NumberBoard.tsx`, `HistoryCard.tsx` | Thấp đến trung bình |
| **D4. Biểu đồ và Huy hiệu** | Biểu đồ rộng hơn có trục, mốc 25/50/75%, hôm nay và chú giải khi rê chuột; huy hiệu thành lưới 2x4 màu sắc có thanh tiến độ, luôn hiện sẵn trên desktop. | `ProgressChart.tsx`, `Achievements.tsx` | Thấp |
| **D5. Hoàn thiện sáng và tối** | Rà tương phản từng thẻ ở cả hai chế độ, trạng thái rê chuột và bàn phím, hiệu ứng nhẹ, mật độ ở 1366×768 và cỡ chữ ở 1920px. | `index.css`, các thẻ | Thấp |
| **D6. Kiểm tra và đưa lên** | Lint, typecheck, toàn bộ bài kiểm thử, dựng trang ở năm cỡ và hai chế độ sáng tối, hai ngôn ngữ; bạn xem ảnh thật; rồi triển khai. | | Thấp |
| **D7. Về sau (khi bạn xác nhận)** | Áp hệ thiết kế cho Ví tự do, Ví chung, Quỹ nhóm; sau đó mới tối ưu riêng cho điện thoại. | | |

Mốc nhanh nhất để bạn thấy kết quả là sau D1 và D2: khung trang và thẻ quay số.

## 5. Điều kiện để màn hình nhỏ không phát sinh lỗi nặng

Chưa làm tối ưu riêng cho điện thoại, nhưng mỗi giai đoạn phải đạt các điều kiện sau ở 390px và 768px:
- Không có thanh cuộn ngang, không chữ hoặc nút bị cắt ra ngoài mép màn hình.
- Nút chính của thẻ quay số luôn bấm được (nút nổi dưới đáy chỉ dùng dưới 640px, giữ nguyên).
- Mọi trang vẫn dựng được, không lỗi console, thanh bên không đè lên nội dung.
- Khi ngưỡng thanh bên chuyển lên 1024px, màn hình tablet 640 đến 1023px dùng menu ngăn kéo giống điện thoại thay vì thanh bên 248px.

Cách kiểm: dựng trang bằng DOM giả lập ở các cỡ trên (như lượt trước) và đọc cấu trúc. Mình vẫn **chưa chụp được ảnh thật** trong môi trường này, nên bạn cần xem ảnh thật để xác nhận mắt nhìn.

## 6. Rủi ro và cách giảm

- Thẻ quay số là nơi gọi giao dịch: chỉ sửa bố cục, giữ cây điều kiện và handler; sau mỗi bước so sánh danh sách lệnh gọi trong `useSavingsTx` (không đổi).
- Khung Lịch sử cuộn riêng chỉ bật trên desktop, tránh lỗi "cuộn lồng nhau" của điện thoại.
- Đổi ngưỡng thanh bên chạm cả `AppShell` và vài trang khác (Ví chung, Quỹ nhóm vẫn dùng chung khung): sẽ kiểm tra từng trang ở năm cỡ trước khi bàn giao.

## 7. Cần bạn quyết định trước khi bắt đầu

1. **Thanh bên:** cố định 248px, hay có nút thu gọn thành cột biểu tượng (mình đề nghị có nút thu gọn, nhớ lựa chọn)?
2. **Màn hình 1920px:** giữ 2 cột (7 : 5) rộng tới 1480px, hay dùng 3 cột (thẻ quay số | tiến độ và huy hiệu | lịch sử)? Mình đề nghị 2 cột để thẻ quay số lớn, dễ nhìn.
3. **Bảng số:** đồng ý chuyển thành 4 khối 10x10, chi tiết ô hiện ở khung bên cạnh?
4. **Lịch sử:** đồng ý khung cao bằng Bảng số và cuộn riêng trên desktop?
5. **Tablet 640 đến 1023px:** đồng ý dùng menu ngăn kéo (đưa ngưỡng thanh bên lên 1024px)?
6. **Bề rộng tối đa** của nội dung: 1480px (căn giữa) hay kéo giãn hết ở 1920px?
7. Bạn gửi được ảnh hiện trạng ở 1366, 1440 hoặc 1920 (tối và sáng) cho D0 không?
