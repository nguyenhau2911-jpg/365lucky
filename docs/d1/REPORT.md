# D1: khung trang và thanh bên (kết quả)

Chỉ đổi phần khung (vỏ trang), thanh bên, đầu trang và khung lưới. Không đổi hợp đồng, ABI, địa chỉ, hook, giao dịch, công thức hay dữ liệu đã lưu; khóa i18n cũ không đổi (chỉ thêm `nav.collapse`, `nav.expand`).

## Đã làm
| Quyết định | Cách làm |
|---|---|
| Thanh bên 248px, thu gọn thành cột biểu tượng | `SideNav` nhận `collapsed` và `onToggleCollapsed`; thu gọn còn 72px, mỗi mục có nhãn đọc màn hình và chú thích. Lựa chọn nhớ trong trình duyệt (khóa mới `lucky365-sidebar-collapsed`). |
| Cố định từ 1024px | Thanh bên dính dưới dải Testnet (dải này đã luôn hiện trên cùng). Điều kiện `min-width: 1024px` nằm ở `SIDEBAR_QUERY`. |
| Dưới 1024px dùng ngăn kéo | `App.tsx` truyền `phone={!sidebarFits}` cho `AppShell`. Trước đây ngưỡng là 640px nên ở 768px bị cuộn ngang. |
| Nội dung tối đa 1480px, căn giữa | `AppShell`: `max-w-[1480px] mx-auto` thay cho `max-w-5xl` (1024px). |
| Lưới 12 cột | `.page-grid` với `.span-5/6/7/12` trong `index.css` (một cột dưới 1280px, mười hai cột từ 1280px). Trang Savings dùng `span-6` nên bố cục tạm giữ tỉ lệ 50/50; D2 chỉ cần đổi sang 7/5. |
| Bỏ chip hồ sơ lặp ở đầu trang | Đầu trang chỉ hiện chip hồ sơ ở các trang khác trang chủ (thẻ đầu trang Savings đã có hồ sơ). Chip vẫn mở Cài đặt. |
| Giữ nút ví, thông báo, hai chế độ sáng tối | Không đổi. |

Làm thêm trong khung: nhãn thanh bên và khẩu hiệu từ 10 và 11px lên 12px; nút ẩn số dư ở đầu trang 36px lên 44px.

## Tệp đã thay đổi
`src/components/AppShell.tsx`, `src/components/SideNav.tsx`, `src/components/BalanceChip.tsx`, `src/App.tsx` (chỉ ngưỡng thanh bên và lớp lưới), `src/hooks/useMediaQuery.ts`, `src/lib/prefs.ts` (thêm trạng thái thu gọn), `src/index.css` (lưới), `src/i18n/en.ts`, `src/i18n/vi.ts` (2 khóa mới), `docs/baseline/layout-audit.mjs` (đo thêm khung, ngăn kéo, quy tắc kiểm tra), `docs/baseline/shell-smoke.mjs` (mới), `TESTING.md`, thư mục `docs/d1/`.

## Kết quả đo trên Chromium thật (tối và sáng)
| Kích thước | Thanh bên | Nội dung | Lề trái / phải | Hai cột | Cuộn ngang |
|---|---|---|---|---|---|
| 768 | không (ngăn kéo, rộng 300) | 640 | 16 / 16 | 1 cột | **không** (trước đây có) |
| 1366 | 248 (72 khi thu gọn) | 1054 (1230) | 32 / 32 | 517 + 517 (605 + 605) | không |
| 1440 | 248 (72) | 1128 (1304) | 32 / 32 | 554 + 554 (642 + 642) | không |
| 1920 | 248 (72) | **1480** | 96 / 96 (184 / 184) | 730 + 730 | không |

- Chiều cao trang ở 1920px giảm từ 4555 xuống 3625px.
- Quy tắc cứng (`CHECK=1`): không cuộn ngang, không lỗi trang, thanh bên đúng 248 hoặc 72, nội dung không quá 1480 và căn giữa, dưới 1024px có nút menu và ngăn kéo mở được: **đạt ở mọi kích thước, cả ba lượt chạy**.
- Nút chính (ví chưa có kế hoạch) ở 1366px: đáy nút ở y=634, trong màn hình 768 nhưng vẫn sát mép với trình duyệt thật (khoảng 650px). Đây là việc của D2.
- Bài kiểm tra bấm thử `shell-smoke.mjs`: 7 trang mở đúng từ thanh bên ở 1366px; thu gọn nhớ sau khi tải lại; 7 trang mở đúng từ ngăn kéo ở 768px và ngăn kéo tự đóng; phím Escape đóng ngăn kéo: **21 mục đạt**.

## Còn tồn tại (chưa làm, đúng phạm vi D1)
1. Thẻ tiến độ vẫn thấp hơn thẻ quay số, cột phải còn khoảng trống khoảng 250px ở 1366px (D2).
2. Nhãn nhỏ `.label` (11px) trong các thẻ và nút ẩn số dư 36px trong thẻ tiến độ vẫn còn (D2 và D5).
3. Bảng số, lịch sử, huy hiệu và biểu đồ chưa đổi (D3, D4).
4. Ngăn kéo ở 768px chưa có bẫy phím Tab; mới hỗ trợ Escape và bấm nền (D6).
5. Ở 640 đến 1023px trang dùng bố cục một cột rộng 672px và còn khoảng trống dưới cùng khoảng 200px (D6).
6. Ký hiệu `$` trang trí trên dải Testnet vẫn có chữ 3px (trang trí, không đọc được bằng màn hình).
7. Nhãn "Built with Arc Studio" ở góc phải dưới do nền tảng thêm vào, không sửa được.
