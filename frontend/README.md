# LED Center — Web Admin (SRS v1.2)

Web Admin cho **Hệ thống quản lý và điều khiển trình chiếu màn hình LED tập trung**.
Người vận hành tải video/ảnh, lập lịch và giao lịch qua Internet cho Android Box tại nhiều địa điểm.
Web hiển thị rõ **lịch dự kiến (server đã giao)** khác với **nội dung thực phát (Box báo về)**.

> ⚠️ Trạng thái: **Giai đoạn 1 hoàn tất** (khung dự án, design tokens, layout, router, phân quyền, MSW, i18n, UI nền, Đăng nhập).
> Các màn hình nghiệp vụ còn lại được triển khai theo lộ trình trong phần "Lộ trình" bên dưới.
> Toàn bộ dữ liệu hiện là **mock (MSW)** — backend Go chưa có.

## Chạy nhanh

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

| Lệnh | Mô tả |
| --- | --- |
| `npm run dev` | Chạy dev server (MSW bật, mock API) |
| `npm run build` | Kiểm tra kiểu toàn dự án (`tsc -b`) + build production (`vite build`) |
| `npm run preview` | Chạy thử bản build |
| `npm run lint` | ESLint (0 lỗi, 0 cảnh báo) |
| `npm run test` | Vitest + Testing Library (unit test hàm thuần + tích hợp luồng chính) |

## Tài khoản demo

Mật khẩu chung: **`Demo@2026`** (chỉ là dữ liệu mô phỏng, không phải thông tin thật).

| Tài khoản | Vai trò | Phạm vi |
| --- | --- | --- |
| `superadmin` | Super Admin | Toàn hệ thống, cây đơn vị, tài khoản, cấu hình |
| `hcm.admin` | Unit Admin | Cụm TP.HCM + đơn vị con được cấp (Q1, Q7) |
| `op.hcm` | Operator | Cụm TP.HCM, chỉ 2 thiết bị được giao, **không** quản trị tài khoản |
| `op.q1` | Operator | Quận 1, có cờ quyền toàn phạm vi |
| `hanoi.admin` | Unit Admin | Cụm Hà Nội + Hội nghị Hà Nội |
| `locked.user` | Unit Admin (đã khóa) | Demo trạng thái khóa tài khoản (BE-01) |

Khi chạy `npm run dev`, nút **DEV** ở thanh trên cùng (chỉ hiện khi `import.meta.env.DEV`) cho phép đổi nhanh tài khoản mock.
Nút **Giao diện** đổi theme Sáng / Tối / Theo hệ thống. `Ctrl/Cmd+K` mở Command Palette.

## Cấu trúc thư mục

```
frontend/
├── public/
│   ├── fonts/                  # Be Vietnam Pro (self-host, hỗ trợ tiếng Việt đầy đủ)
│   ├── favicon.svg
│   └── mockServiceWorker.js    # MSW service worker (sinh bởi `msw init`)
├── src/
│   ├── app/                    # router, providers, layout (AppShell, Topbar, Sidenav, CommandPalette), guards
│   ├── features/               # theo tính năng: auth, dashboard, devices, pairing, media, playlists, schedules,
│   │                           #   releases, announcements, screen-config, incidents, reports, download-policy,
│   │                           #   units-users, audit-log
│   │   └── <feature>/          # api.ts · types.ts (Zod) · hooks.ts · components/ · <Page>.tsx · *.test.ts
│   ├── shared/
│   │   ├── auth/               # permissions.ts (MA TRẬN QUYỀN — một chỗ duy nhất), Can.tsx, usePermission.ts, session-store.ts
│   │   ├── ui/                 # Button, Field, DataTable, StatusBadge, Dialog, Drawer, Tabs, dropdown, Toast, States, icons/
│   │   ├── hooks/              # useUnits/useScope (phạm vi đơn vị + cờ tính năng theo đơn vị)
│   │   ├── lib/                # api.ts (tầng gọi API), scope.ts, format.ts, datetime.ts, cx.ts
│   │   ├── i18n/               # vi.ts (toàn bộ chuỗi giao diện tiếng Việt), index.ts (t)
│   │   ├── tokens/             # tokens.css — màu, spacing, radius, shadow, font-size (một nơi duy nhất)
│   │   └── types/              # domain.ts (Unit, Device, PairingSession, AuditEntry, FeatureKey…)
│   ├── mocks/                  # MSW: handlers/ (auth, units, misc…), db/ (CSDL trong bộ nhớ + seed), lib/ (delay, chaos)
│   ├── styles/                 # index.css (Tailwind v4 + ánh xạ tokens), fonts.css
│   └── test/                   # setup.ts (jest-dom, polyfill matchMedia/ResizeObserver)
├── eslint.config.js · tsconfig.json · vite.config.ts · package.json
```

Quy tắc kiến trúc:
- Mỗi feature có `api.ts` (hàm gọi API) + `types.ts` (Zod schema là nguồn kiểu duy nhất). Khi có Backend thật **chỉ đổi base URL và tắt MSW — không sửa component**.
- Logic nghiệp vụ (chọn lịch, xung đột, hợp lệ hóa) là **hàm thuần** trong `lib/` của feature, có unit test; component không chứa logic.
- `permissions.ts` là **nơi duy nhất** định nghĩa vai trò ↔ quyền. UI dùng `<Can permission="...">`, `usePermission`, route guard `RequirePermission`.
- Không dùng `any`, không `console.log`, mỗi file ≤ 300 dòng, comment chỉ giải thích "vì sao".

## Design tokens & giao diện

- Hướng thiết kế: **"phòng điều khiển hiện đại"** — nền tối mặc định, mật độ thông tin vừa phải, lưới kỹ thuật nhạt,
  đường kẻ 1px, góc bo nhỏ kiểu thiết bị (3–10px), màu nhấn **signal amber** (`--accent: #ff8a3c`), font **Be Vietnam Pro** tự host,
  số liệu dùng `font-variant-numeric: tabular-nums`.
- Mọi màu/spacing/radius/shadow/cỡ chữ nằm trong `src/shared/tokens/tokens.css` (CSS variables), có 2 bộ `dark` / `light`.
- Màu trạng thái cố định ngữ nghĩa: `ok` (xanh lá) · `warn` (vàng hổ phách) · `danger` (đỏ) · `info` (xanh dương) · `idle` (xám).
  **Không bao giờ chỉ dùng màu**: mọi `StatusBadge` luôn kèm icon + nhãn chữ; đạt tương phản WCAG AA ở cả 2 theme.
- Chuyển động ≤ 180ms, tôn trọng `prefers-reduced-motion`; focus ring rõ ràng (`--ring`), điều hướng toàn bộ bằng bàn phím.

## Ma trận quyền (trích — nguồn: `src/shared/auth/permissions.ts`)

| Quyền | Super Admin | Unit Admin | Operator |
| --- | :-: | :-: | :-: |
| Xem tổng quan, thiết bị, media, playlist, lịch, phát hành, cảnh báo, báo cáo, mô phỏng | ✅ | ✅ | ✅ |
| Ghép thiết bị bằng mã (`devices.pair`) / sửa / thu hồi thiết bị | ✅ | ✅ (trong phạm vi) | ❌ |
| Tải media, biên tập playlist | ✅ | ✅ | ✅ (đơn vị được cấp) |
| Xóa media (`media.delete`) | ✅ | ✅ | ❌ |
| Lập lịch (`schedules.manage`) | ✅ | ✅ | ✅ (chỉ thiết bị được giao) |
| Gán lịch cho **cả đơn vị** (`schedules.assignUnit` + quyền toàn phạm vi) | ✅ | ✅ | ❌ mặc định (✅ nếu có cờ `fullUnitAccess`) |
| Phát hành bản (`releases.publish`) | ✅ | ✅ | ✅ (khi đơn vị không bật duyệt) |
| Duyệt bản nháp (`releases.approve`, phải ≠ người soạn) | ✅ | ✅ | ❌ |
| Thông báo tức thời (`announcements.*`) | ✅ | ✅ | ✅ (theo quyền thiết bị) |
| Cấu hình màn hình LED (`screenconfig.manage`) | ✅ | ✅ | ❌ (chỉ xem) |
| Cấu hình cảnh báo sự cố (`incidents.manage`) | ✅ | ✅ | ❌ (chỉ xem) |
| Chính sách tải (`downloadpolicy.manage`) | ✅ | ✅ | ❌ (chỉ xem) |
| Xem cây đơn vị & tài khoản (`units.view`, `users.view`) | ✅ | ✅ | ❌ (chặn cả khi gõ URL) |
| Quản lý cây đơn vị (`units.manage`) | ✅ | ❌ | ❌ |
| Quản lý tài khoản (`users.manage`; Unit Admin không cấp được Super Admin, không mở phạm vi ngoài cây) | ✅ | ✅ | ❌ |
| Nhật ký thao tác (`audit.view`) | ✅ | ✅ | ❌ |
| Cờ tính năng theo đơn vị (`settings.flags`) | ✅ | ❌ | ❌ |

Chi tiết đầy đủ (kèm kiểm tra động: người duyệt ≠ người soạn, phạm vi thiết bị được giao, chặn cấp Super Admin) ở `permissions.ts` + `permissions.test.ts`.

## Cờ tính năng theo đơn vị (SRS 1.2)

Bật/tắt theo từng đơn vị (`Unit.features`), **tắt thì không hiện menu** và gõ URL cũng bị chặn (`RequireFeature`):

| Cờ | Màn hình | VH |
| --- | --- | --- |
| `reports` | Báo cáo lượt phát | VH-03 |
| `contentExpiry` | Hạn sử dụng nội dung (media) | VH-04 |
| `announcements` | Thông báo tức thời | VH-05 |
| `approvalWorkflow` | Quy trình duyệt khi phát hành | VH-06 |
| `downloadPolicy` | Chính sách tải | VH-07 |

Seed demo: `u-hcm` bật tất cả; `u-hcm-q1` bật `announcements` + `downloadPolicy`; `u-hcm-q7` bật `reports`, `contentExpiry`, `announcements`, `downloadPolicy`; `u-dn` bật `approvalWorkflow`; `u-hn` bật `reports` + `announcements`…

## Bảng truy vết yêu cầu SRS → file

| Mã SRS | Nội dung | File triển khai | Trạng thái |
| --- | --- | --- | --- |
| BE-01 | Đăng nhập, JWT access/refresh, khóa tài khoản | `mocks/handlers/auth.ts`, `features/auth/api.ts`, `features/auth/LoginPage.tsx`, `shared/lib/api.ts` (refresh) | ✅ GĐ1 |
| BE-02 | CAPTCHA tại API đăng nhập | `mocks/handlers/auth.ts` (sinh + kiểm tra), `features/auth/CaptchaWidget.tsx` (component trừu tượng) | ✅ GĐ1 |
| BE-03 | Giới hạn đăng nhập (429, đếm ngược) | `mocks/handlers/auth.ts` (sliding window 5 req/s, khóa sau 5 lần sai), `LoginPage.tsx` (đồng hồ đếm ngược) | ✅ GĐ1 |
| BE-04 / FE-05 | Cây đơn vị, chặn chu trình | `shared/lib/scope.ts` (+test), `mocks/handlers/units.ts` — UI quản trị: GĐ4 | 🚧 GĐ4 |
| BE-10 | Nhật ký thao tác (không chứa mật khẩu/token) | `mocks/db` (ghi nhật ký đăng nhập…), trang nhật ký: GĐ4 | 🚧 GĐ4 |
| FE-01 | Dashboard | GĐ2 | ⏳ |
| FE-02 / BE-06 | Thiết bị, ghép bằng mã | GĐ2 | ⏳ |
| FE-03 / BE-07/08 / VH-04 | Thư viện media, hạn nội dung | GĐ2 | ⏳ |
| BE-09 | Playlist | GĐ3 | ⏳ |
| FE-04 / mục 2.3 | Lịch phát, logic chọn lịch | GĐ3 | ⏳ |
| VH-06 | So sánh, duyệt, phát hành | GĐ3 | ⏳ |
| VH-05 | Thông báo tức thời | GĐ4 | ⏳ |
| mục 3.3 | Cấu hình màn hình LED | GĐ4 | ⏳ |
| VH-01 | Cảnh báo sự cố | GĐ4 | ⏳ |
| VH-02 | Kiểm tra màn LED / Player Simulator | GĐ4 | ⏳ |
| VH-03 | Báo cáo lượt phát | GĐ4 | ⏳ |
| VH-07 | Chính sách tải | GĐ4 | ⏳ |
| FE-05 / BE-05 | Đơn vị & người dùng | GĐ4 | ⏳ |
| NT-02 | Logic chọn lịch (ví dụ 08:00–17:00 vs 09:00–09:15, qua đêm 22:00–02:00) | GĐ3 | ⏳ |

## Thay mock bằng API thật

1. Đặt biến môi trường: `VITE_API_MODE=real` để **tắt MSW** (`src/main.tsx`), và `VITE_API_BASE_URL=https://api.ten-mien` (`src/shared/lib/api.ts`).
2. Tầng gọi API đã tách riêng: mọi feature đi qua `api` (`shared/lib/api.ts`) — **không sửa component**.
3. Auth header `Authorization: Bearer <accessToken>`; gặp `401` sẽ tự gọi `POST /auth/refresh` một lần rồi gửi lại; refresh thất bại → về `/login`.
4. Các endpoint dự kiến (đối chiếu với `mocks/handlers/`): `POST /auth/login`, `/auth/captcha`, `/auth/refresh`, `/auth/logout`, `GET /auth/me`, `GET /units`, `PATCH /units/:id/features`, `GET /search`, `GET /pairing/pending`… (bổ sung theo từng giai đoạn trong `mocks/handlers/`).
5. Zod schema ở `features/*/types.ts` sẽ kiểm tra phản hồi thật — cập nhật schema nếu backend khác tên trường.

## Lộ trình triển khai

- **GĐ1 (xong)**: khung dự án · tokens · layout · router · phân quyền · MSW · i18n · UI nền · Đăng nhập (BE-01/02/03).
- **GĐ2**: Dashboard · Thiết bị + Ghép thiết bị · Thư viện media.
- **GĐ3**: Playlist · Lịch phát (kèm logic chọn lịch + test) · Phát hành/so sánh/duyệt.
- **GĐ4**: Thông báo tức thời · Cấu hình màn hình · Cảnh báo sự cố · Player Simulator · Báo cáo · Chính sách tải · Đơn vị & người dùng · Nhật ký.
- **GĐ5**: Hoàn thiện trạng thái rỗng/lỗi/tải, bàn phím, responsive, README đầy đủ, rà soát cuối.
