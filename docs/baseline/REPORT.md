# D0: kết quả đánh giá bố cục hiện tại (trước khi làm D1)

Chưa sửa dòng code nào của ứng dụng. Mọi số liệu lấy từ trình duyệt thật (Chromium headless) với bản dựng đang chạy, ví thử `0xe9Df…525a`, tiếng Việt, linh vật tắt. Ảnh và số đo nằm cùng thư mục.

## 1. Bảng số đo (chế độ tối; chế độ sáng giống hệt về kích thước)

| Kích thước | Thanh bên | Vùng nội dung | Khung nội dung thực dùng | Số cột hàng đầu | Cột rộng | Cao cả trang | Cuộn ngang |
|---|---|---|---|---|---|---|---|
| 390×844 | ngăn kéo | 390 | 358 | 1 | 358 | 2454 | không |
| 768×1024 | 248 cố định | 520 | 472 | 1 | 472 | 7700 | **có** |
| 1366×768 | 248 | 1118 | **1024** | 2 | 502 + 502 | 4843 | không |
| 1440×900 | 248 | 1192 | **1024** | 2 | 502 + 502 | 4843 | không |
| 1920×1080 | 248 | 1672 | **1024** | 2 | 502 + 502 | 4555 | không |

Thẻ quay số (`#draw-card`) cao 573px khi "hôm nay đã xong" và 517px khi chưa có kế hoạch, ở mọi kích thước desktop.

## 2. Vấn đề phát hiện (xếp theo mức nghiêm trọng)

**Nghiêm trọng**
1. **768px bị cuộn ngang.** Thanh bên 248px cộng nội dung chỉ còn 520px: cụm đầu trang (số dư, hồ sơ, nút ví, chuông) tràn tới x=832 và nút ví bị cắt khỏi màn hình. Đây là lỗi thật trên màn hình nhỏ; quyết định 5 (ngăn kéo dưới 1024px) sẽ sửa.

**Cao (liên quan trực tiếp tới mục tiêu Desktop First)**
2. **Khung nội dung luôn 1024px.** Ở 1920px trái và phải mỗi bên bỏ trống 324px; ở 1366px hai cột chỉ rộng 502px. Cao cả trang gần như không giảm khi màn hình rộng hơn (4843 xuống 4555).
3. **Cột phải chừa khoảng trống lớn.** Thẻ tiến độ cao khoảng 320px cạnh thẻ quay số cao 573px nên còn khoảng 250px trống bên dưới; hàng huy hiệu và biểu đồ cũng lệch (huy hiệu cao khoảng 720px, biểu đồ khoảng 310px).
4. **Nút chính sát mép dưới ở 1366×768.** Với ví chưa có kế hoạch nút nằm ở y=580 đến 628 (đủ trong 768px). Nhưng trình duyệt laptop thật chỉ còn khoảng 650px, nên dư khoảng 22px; trạng thái đang quay có thêm khối số cuộn (ước tính khoảng 100px) và trạng thái nộp tiền có thêm vài dòng cảnh báo, nên nhiều khả năng nút nằm dưới nếp gập (chưa đo được hai trạng thái này vì ví thử không ở trạng thái đó). Cần ngân sách chiều cao cho thẻ ở D2.
5. **Bảng số chỉ 8 ô một hàng** (ô 51px) nên mỗi trăm số cao 13 hàng và cả bảng cao khoảng 3200px (lịch sử bên cạnh khoảng 2340px). Khối 10×10 cần khoảng 560px bề rộng thẻ: đủ ở cột 7/12 từ 1366px.
6. **Lịch sử bị lấn bởi dòng "Bỏ lỡ".** Với ví thử, 20 trong 29 dòng là ngày bỏ lỡ, mỗi dòng cao khoảng 58px; ngày thật sự có gửi bị chìm. Đề xuất mới: gộp các ngày bỏ lỡ liên tiếp thành một dòng tóm tắt.

**Trung bình**
7. **Đầu trang lặp địa chỉ ba lần**: chip hồ sơ (`0xe9Df…525a`), nút kết nối của ví (`0xe9Df••••525a`) và chip hồ sơ trong thẻ đầu trang. Bốn thành phần cạnh nhau (số dư, hồ sơ, ví, chuông) làm đầu trang chật ở 1366px.
8. **Tiêu đề lặp ở trạng thái chưa có kế hoạch**: thẻ đầu trang hỏi "Sẵn sàng bắt đầu kế hoạch 365 ngày chưa?" ngay trên tiêu đề lớn "Tiết kiệm mỗi ngày với một con số may mắn".
9. **Tên huy hiệu bị cắt** ("Lần gửi đầ…", "Chuỗi 7 n…") khi huy hiệu xếp hai cột trong thẻ rộng 502px.
10. **Chữ nhỏ hơn 12px**: 14 chỗ trên desktop. Đa số là nhãn `.label` 11px (tên thẻ, nhãn nhóm của thanh bên, nhãn thống kê) và dòng mô tả thương hiệu 10px.
11. **Vùng chạm nhỏ hơn 44px**: hai nút "Ẩn số dư" 36×36px; nút ví 40px cao. (Nhãn "Built with Arc Studio" cố định ở góc phải dưới do nền tảng thêm vào và che một phần góc thẻ ở dưới; không sửa được trong ứng dụng.)

**Thấp**
12. Hình nền hai chế độ sáng và tối đều đọc tốt; thẻ đầu trang viền vàng hiện rõ ở cả hai. Dải Testnet màu hổ phách đậm ở chế độ sáng tương phản vừa đủ.
13. Bốn ký hiệu "$" trang trí rơi ở dải Testnet có chữ 3px; không phải nội dung, đã tách khỏi thống kê chữ nhỏ.

## 3. Đề xuất cho D1 (khung trang và thanh bên), chờ bạn xác nhận

- Khung nội dung rộng tối đa 1480px, căn giữa, lề 32px; thanh bên giữ 248px, thêm nút thu gọn thành cột 72px (nhớ lựa chọn).
- Đưa ngưỡng thanh bên cố định lên 1024px; 640 đến 1023px dùng menu ngăn kéo (sửa lỗi cuộn ngang ở 768px).
- Lưới 12 cột với tỉ lệ 7:5 từ 1280px, thêm điểm gãy 1536px để cột phải không quá hẹp.
- Gọn đầu trang: bỏ lặp địa chỉ (đề xuất giữ số dư, nút ví và chuông; chip hồ sơ chuyển vào thẻ đầu trang, nơi đã có). Cần bạn xác nhận vì trước đó bạn yêu cầu hiển thị hồ sơ cạnh địa chỉ ví.
- Nâng nhãn `.label` lên 12px và vùng chạm lên 44px ở các chỗ ở mục 2 (chỉ CSS).
- Chưa đụng tới bố cục từng thẻ (D2 đến D4).

## 4. Tiêu chí nghiệm thu đo được bằng chương trình này

Chạy lại với `CHECK=1` sau mỗi giai đoạn:
- Không cuộn ngang ở cả 5 kích thước (hiện thất bại ở 768).
- Không lỗi trang hay lỗi console.
- Từ D1: nút chính trong thẻ quay số nằm trọn trong 640px chiều cao ở 1366 (hiện 628, sát).
- Từ D1: khung nội dung ở 1920 rộng 1480; ở 1366 và 1440 dùng hết vùng nội dung trừ lề.
- Từ D3: chữ nhỏ hơn 12px bằng 0 trong bảng số và lịch sử.
