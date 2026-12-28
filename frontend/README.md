# Toàn Trung — Web Admin (SRS v1.2)

Thông tin công ty được cấu hình tại `src/shared/config/company.ts`, theo [website Toàn Trung](https://toantrung.com.vn/) và [trang liên hệ chính thức](https://toantrung.com.vn/lien-he-bao-gia-man-hinh-led/). Logo đã duyệt được dựng bằng SVG trực tiếp trong `src/shared/ui/CompanyLogo.tsx`, gồm bản đầy đủ và biểu tượng TT thu gọn; màu sáng/tối được cấu hình trong `src/shared/tokens/tokens.css`. Favicon SVG nằm tại `public/favicon.svg`.

Ứng dụng React/TypeScript/Vite dùng API Go trong `../server` theo mặc định. Lớp chuyển đổi nằm ở `src/shared/lib/backend.ts`; xem [bảng đấu nối và giới hạn](docs/backend-integration.md). Ứng dụng chỉ dùng API thật; bộ mô phỏng và dữ liệu mẫu đã được xóa.

## Chạy và cấu hình

```sh
npm install
npm run dev                      # API thật, proxy tới http://127.0.0.1:8879
npm run build                    # production mặc định không dùng MSW
npm run preview
npm run bundle                   # build và chép dist sang ../server/ui_dist
```

`VITE_API_BASE_URL` là origin backend, không gồm `/api`; để trống khi dùng cùng origin. Trong dev, đặt `LED_BACKEND_URL` để đổi đích proxy (mặc định `http://127.0.0.1:8879`). `VITE_USE_MOCK` không còn được sử dụng.

| Lệnh | Ý nghĩa |
|---|---|
| `npm run dev` | Vite DEV |
| `npm run build` | TypeScript + bundle production |
| `npm run lint` | ESLint |
| `npm test` | Vitest |
| `npm run test:dist` | Quét chuỗi demo trong bản production mặc định đã build |
| `npm run audit:code` | Quét AST / quy ước mã nguồn; hiện còn phát hiện, chưa đạt |

## Cấu trúc

- `src/app`: route, guard, shell, điều hướng.
- `src/features`: API, schema, hook, giao diện, logic và test theo nghiệp vụ.
- `src/shared`: quyền, scope, i18n, datetime, engine lịch, tokens và UI dùng chung.
- `scripts`: kiểm tra build và chất lượng mã; `docs`: bàn giao và truy vết.

## Ma trận quyền tĩnh

Bảng dưới được sinh từ `PERMISSION_MATRIX` trong `src/shared/auth/permissions.ts`. Quyền tĩnh chưa đủ: backend phải kiểm tra phạm vi, quyền Box, `fullUnitAccess`, cờ đơn vị và duyệt độc lập.

| Permission | Super Admin | Unit Admin | Operator |
|---|:---:|:---:|:---:|
| `dashboard.view` | ✓ | ✓ | ✓ |
| `devices.view` | ✓ | ✓ | ✓ |
| `devices.pair` | ✓ | ✓ | — |
| `devices.edit` | ✓ | ✓ | — |
| `devices.revoke` | ✓ | ✓ | — |
| `media.view` | ✓ | ✓ | ✓ |
| `media.upload` | ✓ | ✓ | ✓ |
| `media.edit` | ✓ | ✓ | ✓ |
| `media.delete` | ✓ | ✓ | — |
| `playlists.view` | ✓ | ✓ | ✓ |
| `playlists.manage` | ✓ | ✓ | ✓ |
| `schedules.view` | ✓ | ✓ | ✓ |
| `schedules.manage` | ✓ | ✓ | ✓ |
| `schedules.assignUnit` | ✓ | ✓ | ✓ |
| `releases.view` | ✓ | ✓ | ✓ |
| `releases.publish` | ✓ | ✓ | ✓ |
| `releases.approve` | ✓ | ✓ | — |
| `announcements.view` | ✓ | ✓ | ✓ |
| `announcements.manage` | ✓ | ✓ | ✓ |
| `screenconfig.view` | ✓ | ✓ | ✓ |
| `screenconfig.manage` | ✓ | ✓ | — |
| `incidents.view` | ✓ | ✓ | ✓ |
| `incidents.manage` | ✓ | ✓ | — |
| `simulator.view` | ✓ | ✓ | ✓ |
| `reports.view` | ✓ | ✓ | ✓ |
| `downloadpolicy.view` | ✓ | ✓ | ✓ |
| `downloadpolicy.manage` | ✓ | ✓ | — |
| `units.view` | ✓ | ✓ | — |
| `units.manage` | ✓ | — | — |
| `users.view` | ✓ | ✓ | — |
| `users.manage` | ✓ | ✓ | — |
| `audit.view` | ✓ | ✓ | — |
| `settings.flags` | ✓ | — | — |

## Cờ tính năng

Các cờ theo đơn vị: `reports` (VH-03), `contentExpiry` (VH-04), `announcements` (VH-05), `approvalWorkflow` (VH-06), `downloadPolicy` (VH-07). VH-01 và VH-02 luôn bật theo SRS; trang simulator chỉ ở mock. Server thật phải kiểm tra cờ và scope, không tin ẩn menu ở client.

## Bàn giao và giới hạn

- [Kiểm kê hợp đồng API — chưa đầy đủ](docs/api-contract.md).
- [Truy vết SRS và trạng thái bằng chứng](docs/srs-traceability.md).
- [Checklist nghiệm thu thủ công và tích hợp](docs/handover-checklist.md).
- Ma trận menu/guard × vai trò × cờ đã có test; kiểm tra mọi URL/endpoint, smoke test tất cả trạng thái, bàn phím toàn luồng, tương phản AA và responsive chưa được chứng minh đầy đủ.
- Các trang media, nhật ký và báo cáo đã phân trang phía mock server; các luồng chọn media khác vẫn lấy danh sách đầy đủ. `audit:code` đang thất bại với các phát hiện cần xử lý; xem trực tiếp lệnh để có số liệu mới nhất.
- CAPTCHA hiện hiển thị SVG dưới dạng ảnh; khi tích hợp Backend cần xác nhận định dạng và chính sách an toàn tương thích.
- Chưa xác nhận Backend, Box/LED thật, hiệu năng thật hoặc an toàn phía server. Không có email thật.
