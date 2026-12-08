# Mốc kiểm tra giao diện (D0)

Bộ tệp này ghi lại trang chủ Savings **trước khi** làm giao diện Desktop First, để các giai đoạn sau so sánh được.

| Tệp | Nội dung |
|---|---|
| `<rộng>-<dark\|light>-fold.png` | Ảnh phần nhìn thấy ngay khi mở (không cuộn) ở 390, 768, 1366, 1440, 1920px |
| `<rộng>-<dark\|light>-full.png` | Ảnh cả trang ở cùng kích thước |
| `noplan-1366-dark-*`, `noplan-1920-dark-*` | Cùng trang cho ví chưa có kế hoạch, lúc này nút hành động chính là một nút thật |
| `metrics.json`, `noplan-metrics.json` | Số đo: bề rộng thanh bên, vùng nội dung, các thẻ, nút chính, chữ nhỏ hơn 12px, vùng chạm nhỏ hơn 44px, tràn ngang |
| `layout-audit.mjs` | Chương trình đo và chụp |
| `REPORT.md` | Kết quả đánh giá và đề xuất cho D1 |

## Cách chạy lại

Cần `playwright-core`, một Chromium headless và app đang chạy (ví dụ `bunx vite build && bunx vite preview --port 4173`).
Trong sandbox của Arc Studio thiếu một số thư viện hệ thống, nên đã tải thêm và đặt `LD_LIBRARY_PATH`, và đặt font qua `FONTCONFIG_FILE`.

```
PLAYWRIGHT_CORE=/đường/dẫn/node_modules/playwright-core \
CHROME=/đường/dẫn/chrome-headless-shell \
BASE_URL=http://localhost:4173 OUT=docs/baseline \
bun docs/baseline/layout-audit.mjs
```

Biến tùy chọn: `ONLY=1366,1920` (chỉ vài kích thước), `THEMES=dark`, `ACCOUNT=0x...` (ví khác), `TAG=noplan` (tiền tố tên tệp),
`VERBOSE=1`, và `CHECK=1` (thoát với mã lỗi khi vi phạm quy tắc cứng: không cuộn ngang, không lỗi trang, nút chính nằm trong màn hình).

## Lưu ý khi đọc kết quả

- Ví dùng để đo là ví "giả" chỉ trả lời câu hỏi về tài khoản và mạng. Mọi lần đọc chuỗi là thật (RPC công khai của Arc Testnet), **không bao giờ ký hay gửi giao dịch**.
- Trạng thái trang phụ thuộc dữ liệu thật hôm đó. Ví thử `0xe9Df…525a` đang ở trạng thái "hôm nay đã xong", nên **không có nút hành động chính**; vì vậy có thêm lần đo với ví chưa có kế hoạch.
- Linh vật tắt và hướng dẫn đầu tiên bỏ qua để ảnh ổn định. Ngôn ngữ tiếng Việt.
- Chiều cao 768px là chiều cao màn hình. Trình duyệt thật trên laptop 1366×768 chỉ còn khoảng 640 đến 660px cho trang (đã trừ thanh địa chỉ và tab).
