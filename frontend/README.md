# Toàn Trung — Web Admin (SRS v1.2)

Thông tin công ty được cấu hình tại `src/shared/config/company.ts`, theo [website Toàn Trung](https://toantrung.com.vn/) và [trang liên hệ chính thức](https://toantrung.com.vn/lien-he-bao-gia-man-hinh-led/). Logo đã duyệt được dựng bằng SVG trực tiếp trong `src/shared/ui/CompanyLogo.tsx`, gồm bản đầy đủ và biểu tượng TT thu gọn; màu sáng/tối được cấu hình trong `src/shared/tokens/tokens.css`. Favicon SVG nằm tại `public/favicon.svg`. Dữ liệu thiết bị, lịch phát, nội dung và người dùng trong mock là dữ liệu minh họa theo sản phẩm, dự án của Toàn Trung; email đuôi `@toantrung.example` không phải địa chỉ liên hệ thật.

GĐ1–4 đã được chủ dự án xác nhận hoàn thành; GĐ5 **đang hoàn thiện, chưa nghiệm thu**. Ứng dụng dùng React/TypeScript/Vite; backend Go, email và Android Player thật chưa có. MSW, CSDL và simulator là mô phỏng, không phải bằng chứng an toàn hay hiệu năng server thật.

## Chạy và cấu hình

```sh
npm install
npm run dev                      # DEV: MSW mặc định bật
VITE_USE_MOCK=false VITE_API_BASE_URL=https://api.example.com npm run dev
npm run build                    # production mặc định không dùng MSW
VITE_USE_MOCK=true npm run build # bản demo chứa dữ liệu mock; không dùng làm production thật
npm run preview
```

`VITE_USE_MOCK=false` tắt mock; `VITE_USE_MOCK=true` bật mock và simulator khi build. `VITE_API_BASE_URL` là origin của Backend, không gồm `/api/v1`; rỗng dùng cùng origin. Biến Vite được chốt khi build. Tương thích cũ `VITE_API_MODE=real` tắt mock mặc định ở DEV; ưu tiên cấu hình mới. Khi dùng Backend thật cần đối chiếu hợp đồng, auth, CORS và schema; không thể đảm bảo chỉ thay URL là đủ.

| Lệnh | Ý nghĩa |
|---|---|
| `npm run dev` | Vite DEV |
| `npm run build` | TypeScript + bundle production |
| `npm run lint` | ESLint |
| `npm test` | Vitest |
| `npm run test:dist` | Quét chuỗi demo trong bản production mặc định đã build |
| `npm run audit:code` | Quét AST / quy ước mã nguồn; hiện còn phát hiện, chưa đạt |

## Tài khoản demo — chỉ DEV/mock

Mật khẩu chung: `Demo@2026` (dữ liệu mô phỏng). `superadmin`, `hcm.admin`, `op.hcm`, `op.q1`, `hanoi.admin`, `locked.user`. Không dùng tài khoản/mật khẩu này trên hệ thống thật. Simulator và menu chỉ được bật trong mock; dữ liệu mock server reset khi tải lại. Hàng đợi lượt phát chưa gửi được lưu localStorage nếu trình duyệt cho phép; đây không phải lưu trữ bền vững của Android Player.

## Cấu trúc

- `src/app`: route, guard, shell, điều hướng.
- `src/features`: API, schema, hook, giao diện, logic và test theo nghiệp vụ.
- `src/shared`: quyền, scope, i18n, datetime, engine lịch, tokens và UI dùng chung.
- `src/mocks`: handler MSW, dữ liệu seed và simulator; không thay Backend.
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
