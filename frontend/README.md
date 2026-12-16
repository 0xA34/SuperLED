# LED Center — Web Admin (SRS v1.2)

Web Admin cho **Hệ thống quản lý và điều khiển trình chiếu màn hình LED tập trung**.
Người vận hành tải video/ảnh, lập lịch và giao lịch qua Internet cho Android Box tại nhiều địa điểm.
Web hiển thị rõ **lịch dự kiến (server đã giao)** khác với **nội dung thực phát (Box báo về)**.

> ⚠️ Trạng thái: **Giai đoạn 1 + Giai đoạn 2 hoàn tất** (khung dự án, design tokens, layout, router, phân quyền, MSW, i18n, UI nền, Đăng nhập; Tổng quan, Thiết bị + Ghép thiết bị, Thư viện media).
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
│   │   ├── ui/                 # Button, Field, DataTable, StatusBadge, Dialog, Drawer, Tabs, dropdown, Toast, States,
│   │   │                       #   OtpInput, FileDropzone, ProgressBar, StatCard, DateTimeField (múi giờ đơn vị), icons/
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
| FE-01 | Dashboard: KPI Online/Offline, dung lượng, lịch đang phát, thiết bị chờ ghép; donut + thanh dung lượng theo đơn vị; "Đang phát lúc này" (phân biệt lịch máy chủ đã giao vs Box báo); sự cố đang mở | `features/dashboard/{aggregate.ts (+test),api.ts,hooks.ts,pages/DashboardPage.tsx,components/*}`, `mocks/handlers/incidents.ts` | ✅ GĐ2 |
| FE-02 / BE-06 | Danh sách thiết bị (lọc/sắp xếp/phân trang, tự cập nhật trạng thái kết nối), Drawer chi tiết 3 tab, thu hồi + "Chờ thiết bị xác nhận", hàng chờ ghép ẩn mã, OTP 6 số 3 bước, 409 khi duyệt đồng thời, Box liên lạc lại → về hàng chờ | `features/devices/{types,api,hooks,logic(+test),pages/*,components/*}`, `features/pairing/{types,api,hooks,pages/*,components/*}`, `shared/ui/{OtpInput,StatCard,ProgressBar}`, `mocks/handlers/{devices,pairing,helpers}.ts`, `mocks/simulator/deviceSimulator.ts`, `shared/lib/{deviceStatus(+test),otp(+test)}`, `shared/config/realtime.ts`, `features/pairing/pairing.integration.test.ts` | ✅ GĐ2 |
| FE-03 / BE-07/08 / VH-04 | Thư viện media: lưới/danh sách, lọc thư mục/thẻ/trạng thái/loại/đơn vị, tải lên kéo thả nhiều tệp (kiểm định dạng nêu tên), hàng đợi 2 worker FFmpeg mô phỏng, Drawer chi tiết + bản xuất + nơi dùng, hạn sử dụng theo múi giờ đơn vị sở hữu (cờ `contentExpiry`), xóa cảnh báo trì hoãn | `features/media/{types,api,hooks,logic(+test),use-upload-queue.ts,pages/MediaPage.tsx,components/*}`, `shared/ui/{FileDropzone,DateTimeField}`, `shared/lib/{upload(+test),expiry(+test)}`, `mocks/handlers/media.ts`, `mocks/simulator/mediaQueue.ts`, `mocks/db/{seed-media,seed-usage}.ts`, `features/media/media.integration.test.ts` | ✅ GĐ2 |
| NT-03 | 2 Box trùng tên, mã dùng lại/hết hạn bị từ chối, 2 lần duyệt đồng thời chỉ 1 liên kết | `features/pairing/pairing.integration.test.ts` (9 ca qua MSW) | ✅ GĐ2 |
| NT-04 | Rút mạng Box sau heartbeat → Offline ≤ 40s, giữ dữ liệu cuối; thu hồi khi offline → "Chờ thiết bị xác nhận"; Box nối lại → hàng chờ ghép | `mocks/simulator/deviceSimulator.ts` (heartbeat 15–30s; Offline khi quá 35s từ last_seen; quét 5s), `shared/lib/deviceStatus.ts (+test)`, nút DEV "Mô phỏng: rút mạng" trong Drawer thiết bị | ✅ GĐ2 |
| NT-06 | Đơn vị A không đọc được thiết bị/file của B (kiểm tra phía "server" mock) | `mocks/handlers/helpers.ts` (`requireWritableUnit`, 404 ngoài phạm vi đọc), `pairing.integration.test.ts`, `media.integration.test.ts` | ✅ GĐ2 |
| BE-09 | Playlist | `features/playlists`, `mocks/handlers/playlists.ts` | ✅ GĐ3 |
| FE-04 / mục 2.3 | Lịch phát, logic chọn lịch | `features/schedules`, `shared/schedule-engine` | ✅ GĐ3 |
| VH-06 | So sánh, duyệt, phát hành | `features/releases`, `mocks/handlers/releases.ts` | 🚧 GĐ3 — mock, còn giới hạn nêu bên dưới |
| VH-05 | Thông báo tức thời | GĐ4 | ⏳ |
| mục 3.3 | Cấu hình màn hình LED | GĐ4 | ⏳ |
| VH-01 | Cảnh báo sự cố | GĐ4 | ⏳ |
| VH-02 | Kiểm tra màn LED / Player Simulator | GĐ4 | ⏳ |
| VH-03 | Báo cáo lượt phát | GĐ4 | ⏳ |
| VH-07 | Chính sách tải | GĐ4 | ⏳ |
| FE-05 / BE-05 | Đơn vị & người dùng | GĐ4 | ⏳ |
| NT-02 | Logic chọn lịch (ví dụ 08:00–17:00 vs 09:00–09:15, qua đêm 22:00–02:00) | `features/schedules/schedules.integration.test.ts` | ✅ GĐ3 |

## Xem thử GĐ2 — kịch bản theo vai trò

**Chung:** `npm run dev` → đăng nhập; đổi tài khoản nhanh bằng nút **DEV** trên thanh trên cùng; đổi phạm vi bằng **ScopePicker** ở thanh trên cùng (số liệu Dashboard đổi theo và luôn khớp danh sách thiết bị + kho media).

**Super Admin / Unit Admin (`superadmin`, `hcm.admin`, `hanoi.admin`)**
1. **Tổng quan**: KPI Online/Offline, dung lượng đã dùng, lịch đang phát, thẻ "Thiết bị chờ ghép" (bấm → mở hàng chờ ghép). Donut trạng thái + thanh dung lượng có nhãn số đọc được. Khối "Đang phát lúc này" phân biệt *Thực phát (Box báo)* vs *Bản máy chủ đã giao*. Khối sự cố đang mở chỉ đọc `/incidents?status=open`.
2. **Thiết bị**: lọc theo trạng thái/đơn vị/tìm kiếm; mở Drawer (3 tab Tổng quan / Phiên bản / Nhật ký; cảnh báo lệch phiên bản khi Đã giao > Đã nhận > Đang hoạt động); nút **Thu hồi** (ConfirmDialog nêu hậu quả) → thiết bị chuyển "Chờ thiết bị xác nhận".
3. **NT-04 (mô phỏng thời gian thực)**: trong Drawer thiết bị nhấn **Mô phỏng: rút mạng** (chỉ hiện ở `npm run dev`) → sau ~35–40 giây thiết bị chuyển **Mất kết nối** trên cả Drawer, danh sách và Dashboard, vẫn giữ nội dung cuối + thời điểm. Bấm **Mô phỏng: nối mạng** để hồi. Với thiết bị đã thu hồi: khi Box có mạng trở lại (~7 giây), Box rời danh sách và xuất hiện ở **hàng chờ ghép** (kèm nếu muốn, mã mới trên Box giả lập là `837461`).
4. **Ghép thiết bị** (`/devices/pair`): hàng chờ **không hiện mã 6 số**. Mã demo: `482913` (HN · Sảnh phụ), `715204` và `604217` (**hai Box trùng tên** — ghép một mã thì chỉ Box đó nhận liên kết, Box kia vẫn chờ), `390118`, `246801` (lần xác nhận đầu báo lỗi "chưa cấp được device_token", thử lại thành công). Mã hết hạn `560377`, mã đã dùng `901884`, mã sai `000000`. Dán cả chuỗi 6 số vào ô OTP cũng được.
5. **Media**: tải lên nhiều tệp (định dạng nhận: MP4/AVI/MOV/GIF/PNG/JPG/JPEG; tệp `.pdf` bị từ chối và nêu tên). Đặt tên tệp có chữ **"hong"** (vd `video_hong.mp4`) để ra trạng thái **Lỗi** có lý do; chọn 3 video cùng lúc để thấy 2 tệp "Đang xử lý" còn tệp thứ 3 "Chờ xử lý" (2 worker FFmpeg mô phỏng). Ảnh/video lỗi bị khóa kèm tooltip lý do. Drawer chi tiết: thông số gốc, bản xuất theo cấu hình (1920×1080), nơi đang sử dụng. **Hạn sử dụng (VH-04)** chỉ hiện ở đơn vị bật cờ `contentExpiry` (vd `u-hcm`, `u-hcm-q7` hoặc bật cờ cho đơn vị khác), nhập theo **múi giờ đơn vị sở hữu**. Xóa tệp đang được phiên bản hiệu lực dùng → cảnh báo *xóa vật lý bị trì hoãn*.

**Operator (`op.hcm`, `op.q1`)**: không thấy Ghép thiết bị/Thu hồi; chỉ thấy thiết bị được giao (OP.HCM: 2 thiết bị); Dashboard đếm theo đúng phần được thấy; gọi trực tiếp API ghép → 403 (đã có test).

**Kiểm tra trạng thái rỗng/lỗi (chaos)**: trong Console trình duyệt chạy `localStorage.setItem('led-mock-chaos', '1')` rồi làm mới — các API danh sách (thiết bị, media, hàng chờ ghép, sự cố, lịch) trả 503 ngẫu nhiên ~35% để thấy ErrorState có nút "Thử lại". Tắt bằng `localStorage.removeItem('led-mock-chaos')`.

## Thay mock bằng API thật

1. Đặt biến môi trường: `VITE_API_MODE=real` để **tắt MSW** (`src/main.tsx`), và `VITE_API_BASE_URL=https://api.ten-mien` (`src/shared/lib/api.ts`).
2. Tầng gọi API đã tách riêng: mọi feature đi qua `api` (`shared/lib/api.ts`) — **không sửa component**.
3. Auth header `Authorization: Bearer <accessToken>`; gặp `401` sẽ tự gọi `POST /auth/refresh` một lần rồi gửi lại; refresh thất bại → về `/login`.
4. Các endpoint dự kiến (đối chiếu với `mocks/handlers/`): `POST /auth/login`, `/auth/captcha`, `/auth/refresh`, `/auth/logout`, `GET /auth/me`, `GET /units`, `PATCH /units/:id/features`, `GET /search`, `GET /pairing/pending`… (bổ sung theo từng giai đoạn trong `mocks/handlers/`).
5. Zod schema ở `features/*/types.ts` sẽ kiểm tra phản hồi thật — cập nhật schema nếu backend khác tên trường.

## Lộ trình triển khai

- **GĐ1 (xong)**: khung dự án · tokens · layout · router · phân quyền · MSW · i18n · UI nền · Đăng nhập (BE-01/02/03).
- **GĐ2 (xong)**: Dashboard (FE-01) · Thiết bị + Ghép thiết bị (FE-02/BE-06) · Thư viện media (FE-03/BE-07/08/VH-04) · mô phỏng thời gian thực (heartbeat/offline) + 2 worker chuyển mã.
- **GĐ3**: Playlist · Lịch phát (kèm logic chọn lịch + test) · Phát hành/so sánh/duyệt.
- **GĐ4**: Thông báo tức thời · Cấu hình màn hình · Cảnh báo sự cố · Player Simulator · Báo cáo · Chính sách tải · Đơn vị & người dùng · Nhật ký.
- **GĐ5**: Hoàn thiện trạng thái rỗng/lỗi/tải, bàn phím, responsive, README đầy đủ, rà soát cuối.

## Tiến độ GĐ3 — playlist, lịch và phát hành

- `/playlists` và `/playlists/:playlistId`: tạo/sửa playlist, kéo thả, kiểm tra media và liên kết đang sử dụng.
- `/schedules`: danh sách, lịch tuần, dòng thời gian theo Box, xem trước nội dung, nội dung mặc định; logic múi giờ, qua đêm, ưu tiên và xung đột nằm trong `src/shared/schedule-engine/`.
- `/releases`: chọn đơn vị, xem chênh lệch và lỗi/cảnh báo, gửi duyệt, duyệt độc lập, từ chối có lý do và xác nhận phát hành. Nháp/Box thay đổi sau duyệt bị chặn; bản phát hành có ảnh chụp riêng. Bảng Box hiển thị các phiên bản đã giao/đã nhận/đang hoạt động từ dữ liệu thiết bị.
- Ví dụ: `hcm.admin` gửi duyệt HCM; `superadmin` duyệt; quay lại `hcm.admin` để phát hành. `op.hcm` không được phát hành toàn đơn vị; `op.q1` có quyền toàn đơn vị Q1 nhưng seed có xung đột lịch cần xử lý trước.
- Kiểm tra: `npm run lint`, `npm run build`, `npx vitest run`. Bộ kiểm thử gồm NT-02 và các ca duyệt độc lập, đổi nháp hoặc thêm Box sau duyệt.
- **Còn giới hạn:** mô phỏng chưa thực thi chính sách khung giờ tải hoặc giới hạn băng thông (NT-13/VH-07 thuộc GĐ4). Trang phát hành hiển thị tiến độ mô phỏng, thao tác lỗi/tải lại trong DEV và tối đa 20 bản phát hành gần nhất. Các phần GĐ4 vẫn là placeholder. Dữ liệu và phát hành là MSW trong bộ nhớ, không phải backend hay Box thật.

## Tiến độ GĐ4A (đang triển khai, chưa nghiệm thu)

| SRS | Thành phần đã có | Trạng thái |
| --- | --- | --- |
| BE-10 | `mocks/services/audit-log.ts`, `mocks/handlers/audit.ts`, `features/audit-log` | Có nhật ký, bộ lọc và làm sạch; cần rà soát bảo mật dữ liệu nhạy cảm và đầy đủ các ca thất bại. |
| FE-05, BE-04/05 | `features/units-users`, `mocks/handlers/{unit-management,user-management}.ts` | Có cây, form và API; khóa vô hiệu phiên; cần hoàn thiện kiểm thử UI và phạm vi. |
| mục 3.3, NT-05 | `features/screen-config`, `shared/ui/ScreenPreview.tsx`, `mocks/handlers/screen-config.ts` | Có nhóm, cấu hình, preview và hàng đợi bản xuất mô phỏng; chưa kiểm thử trên đầu ra LED thật. |
| VH-01, NT-07 | `features/incidents`, `mocks/simulator/incidentMonitor.ts` | Có cấu hình, hộp thư mô phỏng, vòng đời và kiểm thử rút mạng; đã có kiểm tra người nhận theo tài khoản/phạm vi; cần kiểm thử đầu-cuối UI. |
| VH-02, NT-08 | `features/simulator`, `mocks/handlers/simulator.ts` | Có preview/mẫu thử và engine trên ảnh chụp hoạt động; có màn ghép DEV; cần kiểm thử toàn bộ kịch bản UI/ngoại tuyến. |

Không có backend thật hay email thật. Các mục 4B (VH-03, VH-05, VH-07) chưa được triển khai.
