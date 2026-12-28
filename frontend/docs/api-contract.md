> Tài liệu lịch sử của bộ mô phỏng đã bị xóa, bao gồm các handler và kiểm thử được nhắc bên dưới. Không dùng tài liệu này để xác nhận API hoặc kết quả kiểm thử hiện tại. Xem [đấu nối backend](backend-integration.md) và mã nguồn `server/` cho hệ thống đang chạy.

# Hợp đồng API — bản kiểm kê cần Backend rà soát

Tài liệu này mô tả hợp đồng mock của giao diện. API Go thật hiện đã được nối qua lớp chuyển đổi; xem [bảng đấu nối backend](backend-integration.md) để biết endpoint thực tế và các giới hạn.

**Chưa phải hợp đồng hoàn chỉnh**: danh sách sinh tĩnh từ `src/mocks/handlers`; không suy đoán schema hoặc quyền động. Đội Backend phải đối chiếu từng handler và schema Zod trước khi triển khai. Không coi mock là kiểm tra bảo mật phía server thật.

## Ràng buộc chung

- Backend xác thực phiên, kiểm tra permission trong `src/shared/auth/permissions.ts`, cây đơn vị, thiết bị được giao, `fullUnitAccess` và cờ tính năng ở chính server; không tin ID do client gửi.
- Lỗi mock có thể dùng 400/401/403/404/409/422/429/503; chi tiết và mã lỗi cụ thể phải đối chiếu từng handler. Tầng client đọc `{code,message,details?}` hoặc các trường bổ sung top-level. Không trả stack trace cho client.
- Ghép Box: mã sáu chữ số, hạn 5 phút, chỉ dùng một lần; xử lý cạnh tranh tại server, ghi audit, không đưa mã vào danh sách chờ công khai. WSS/thiết bị thật chưa triển khai.
- Release chứa snapshot bất biến (lịch, playlist, file, Box đích); phiên bản theo Box; kiểm tra hash và duyệt độc lập trước phát hành.
- Báo cáo có khóa duy nhất `(deviceId, playId)`; nhận lại cùng lô phải idempotent. Không chứa token/mật khẩu.
- MSW không phải backend Go. Endpoint sync báo cáo hiện dùng phiên Web để thử nghiệm; phương thức xác thực Player cần Backend thiết kế.

## Danh sách handler được phát hiện

Cột quyền là kết quả quét tĩnh, không thay thế kiểm tra theo phạm vi, cờ và các hàm helper. Request/response, lỗi và side effect cụ thể cần đọc handler/schema dẫn chiếu; mục này **chưa đủ** để ký nghiệm thu hợp đồng.

| Phương thức | Đường dẫn | Quyền phát hiện / cần rà | Nguồn |
|---|---|---|---|
| GET | `/api/v1/announcements` | announcements.view | `src/mocks/handlers/announcements.ts` |
| POST | `/api/v1/announcements` | announcements.manage | `src/mocks/handlers/announcements.ts` |
| POST | `/api/v1/announcements/:id/cancel` | announcements.manage | `src/mocks/handlers/announcements.ts` |
| GET | `/api/v1/audit` | audit.view | `src/mocks/handlers/audit.ts` |
| POST | `/api/v1/auth/captcha` | Xem handler | `src/mocks/handlers/auth.ts` |
| POST | `/api/v1/auth/login` | Xem handler | `src/mocks/handlers/auth.ts` |
| POST | `/api/v1/auth/refresh` | Xem handler | `src/mocks/handlers/auth.ts` |
| GET | `/api/v1/auth/me` | Xem handler | `src/mocks/handlers/auth.ts` |
| POST | `/api/v1/auth/logout` | Xem handler | `src/mocks/handlers/auth.ts` |
| GET | `/api/v1/devices` | Đăng nhập; xem handler | `src/mocks/handlers/devices.ts` |
| GET | `/api/v1/devices/:deviceId` | Đăng nhập; xem handler | `src/mocks/handlers/devices.ts` |
| GET | `/api/v1/devices/:deviceId/events` | Đăng nhập; xem handler | `src/mocks/handlers/devices.ts` |
| POST | `/api/v1/devices/:deviceId/revoke` | devices.revoke | `src/mocks/handlers/devices.ts` |
| POST | `/api/v1/devices/:deviceId/sim/network` | devices.edit | `src/mocks/handlers/devices.ts` |
| GET | `/api/v1/download-policy/:unitId` | downloadpolicy.view | `src/mocks/handlers/download-policy.ts` |
| PUT | `/api/v1/download-policy/:unitId` | downloadpolicy.manage | `src/mocks/handlers/download-policy.ts` |
| GET | `/api/v1/incidents/config` | incidents.manage | `src/mocks/handlers/incidents.ts` |
| PUT | `/api/v1/incidents/config/:unitId` | incidents.manage | `src/mocks/handlers/incidents.ts` |
| GET | `/api/v1/incidents/outbox` | incidents.manage | `src/mocks/handlers/incidents.ts` |
| GET | `/api/v1/incidents` | Đăng nhập; xem handler | `src/mocks/handlers/incidents.ts` |
| GET | `/api/v1/media` | Đăng nhập; xem handler | `src/mocks/handlers/media.ts` |
| GET | `/api/v1/media/:mediaId` | Đăng nhập; xem handler | `src/mocks/handlers/media.ts` |
| POST | `/api/v1/media/upload` | media.upload | `src/mocks/handlers/media.ts` |
| PATCH | `/api/v1/media/:mediaId/expiry` | media.edit | `src/mocks/handlers/media.ts` |
| DELETE | `/api/v1/media/:mediaId` | media.delete | `src/mocks/handlers/media.ts` |
| GET | `/api/v1/search` | Đăng nhập; xem handler | `src/mocks/handlers/misc.ts` |
| GET | `/api/v1/pairing/pending` | devices.pair | `src/mocks/handlers/pairing.ts` |
| POST | `/api/v1/pairing/lookup` | devices.pair | `src/mocks/handlers/pairing.ts` |
| POST | `/api/v1/pairing/confirm` | devices.pair | `src/mocks/handlers/pairing.ts` |
| GET | `/api/v1/playlists` | Đăng nhập; xem handler | `src/mocks/handlers/playlists.ts` |
| GET | `/api/v1/playlists/:playlistId` | Đăng nhập; xem handler | `src/mocks/handlers/playlists.ts` |
| POST | `/api/v1/playlists` | playlists.manage | `src/mocks/handlers/playlists.ts` |
| PATCH | `/api/v1/playlists/:playlistId` | playlists.manage | `src/mocks/handlers/playlists.ts` |
| DELETE | `/api/v1/playlists/:playlistId` | playlists.manage | `src/mocks/handlers/playlists.ts` |
| POST | `/api/v1/releases/sim/:deviceId` | devices.edit | `src/mocks/handlers/releases.ts` |
| GET | `/api/v1/releases` | Đăng nhập; xem handler | `src/mocks/handlers/releases.ts` |
| GET | `/api/v1/releases/unit/:unitId` | Đăng nhập; xem handler | `src/mocks/handlers/releases.ts` |
| POST | `/api/v1/releases/unit/:unitId/submit` | releases.publish | `src/mocks/handlers/releases.ts` |
| POST | `/api/v1/releases/unit/:unitId/approve` | Đăng nhập; xem handler | `src/mocks/handlers/releases.ts` |
| POST | `/api/v1/releases/unit/:unitId/reject` | Đăng nhập; xem handler | `src/mocks/handlers/releases.ts` |
| POST | `/api/v1/releases/unit/:unitId/publish` | releases.publish | `src/mocks/handlers/releases.ts` |
| GET | `/api/v1/reports/plays` | reports.view | `src/mocks/handlers/reports.ts` |
| POST | `/api/v1/reports/plays/sync` | reports.view | `src/mocks/handlers/reports.ts` |
| GET | `/api/v1/schedules` | Đăng nhập; xem handler | `src/mocks/handlers/schedules.ts` |
| POST | `/api/v1/schedules` | schedules.manage | `src/mocks/handlers/schedules.ts` |
| PATCH | `/api/v1/schedules/:scheduleId` | schedules.manage | `src/mocks/handlers/schedules.ts` |
| DELETE | `/api/v1/schedules/:scheduleId` | schedules.manage | `src/mocks/handlers/schedules.ts` |
| PUT | `/api/v1/units/:unitId/default-content` | schedules.manage | `src/mocks/handlers/schedules.ts` |
| GET | `/api/v1/screen-groups` | screenconfig.view | `src/mocks/handlers/screen-config.ts` |
| POST | `/api/v1/screen-groups` | screenconfig.manage | `src/mocks/handlers/screen-config.ts` |
| PUT | `/api/v1/screen-groups/:groupId` | screenconfig.manage | `src/mocks/handlers/screen-config.ts` |
| POST | `/api/v1/simulator/:deviceId/pattern` | simulator.view | `src/mocks/handlers/simulator.ts` |
| GET | `/api/v1/simulator/pairing-demo` | devices.pair | `src/mocks/handlers/simulator.ts` |
| GET | `/api/v1/simulator/:deviceId` | simulator.view | `src/mocks/handlers/simulator.ts` |
| POST | `/api/v1/units` | units.manage | `src/mocks/handlers/unit-management.ts` |
| PATCH | `/api/v1/units/:unitId` | units.manage | `src/mocks/handlers/unit-management.ts` |
| DELETE | `/api/v1/units/:unitId` | units.manage | `src/mocks/handlers/unit-management.ts` |
| GET | `/api/v1/units` | Đăng nhập; xem handler | `src/mocks/handlers/units.ts` |
| PATCH | `/api/v1/units/:unitId/features` | Đăng nhập; xem handler | `src/mocks/handlers/units.ts` |
| GET | `/api/v1/users` | users.view | `src/mocks/handlers/user-management.ts` |
| POST | `/api/v1/users` | users.manage | `src/mocks/handlers/user-management.ts` |
| PATCH | `/api/v1/users/:userId` | users.manage | `src/mocks/handlers/user-management.ts` |

## Simulator và WSS

Simulator nội bộ phát sự kiện `heartbeat`, `went-offline`, `came-online`, `revoked-returned-to-pairing`, `delivery-received`, `delivery-activated`, `delivery-failed`; payload TypeScript chính xác nằm tại `src/mocks/simulator/deviceSimulator.ts` (`SimEvent`). Đây là sự kiện **nội bộ**, chưa phải giao thức WSS đã thỏa thuận; Backend/Box phải thống nhất tên, payload, xác thực, thứ tự, retry và phiên bản giao thức.

## Phân trang Web Admin (mới, cần Backend xác nhận tương thích)

Ba endpoint dưới đây chỉ trả một trang khi client gửi `page`; không có `page` vẫn trả toàn bộ để hỗ trợ các luồng cũ đang lựa chọn nội dung. `scope` là query parameter lặp lại; server **phải** giao với phạm vi đã xác thực, không được coi tham số này là quyền. Kích thước trang hiện cố định, đánh số từ 1. Các phản hồi phải giữ bộ lọc và kiểm tra quyền/cờ trước khi tính tổng.

- `GET /api/v1/audit?page=1&scope=<id>&unit=<id>&action=<action>&result=<result>&search=<text>&from=<ISO>&to=<ISO>&sort=asc|desc`: cần `audit.view`. Response `{entries,total,page,pageSize,actions}`; `entries` theo `auditEntrySchema`, `pageSize=25`, `actions` lấy từ phạm vi nhìn thấy. Chỉ `sort` theo thời điểm. 401/403/503 tương ứng phiên, quyền hoặc chaos mock; tham số sai chưa được mock validate đầy đủ.
- `GET /api/v1/reports/plays?page=1&scope=<id>&unit=<id>&device=<substring>&media=<substring>&campaign=<substring>&from=<ISO>&to=<ISO>&sort=asc|desc`: cần `reports.view`, cờ `reports` và quyền với từng Box. Response `{plays,total,page,pageSize,counts,sync}` theo `playsSchema`, `pageSize=50`; `counts` và `sync` là tổng hợp **toàn bộ** kết quả lọc, không chỉ trang. UI tải lần lượt mọi trang để xuất CSV. Kết quả có thể thay đổi giữa các trang nếu dữ liệu đang ghi; Backend thật cần snapshot/cursor để xuất nhất quán.
- `GET /api/v1/media?page=1&scope=<id>&search=<text>&folder=<folder>&tag=<tag>&status=<status>&type=<type>&unitId=<id>&sort=<field>&direction=asc|desc`: phạm vi được xác thực; response `{media,jobs,activeJobs,total,page,pageSize,facets,storage,unitIds}` theo `mediaPageSchema`, `pageSize=20`. `facets`/`storage` tính theo phạm vi được chọn trước khi áp dụng lọc. Các khóa sort: `name`, `type`, `size`, `duration`, `unit`, `status`, `uploadedAt`.
- `GET /api/v1/releases/unit/:unitId?historyPage=1`: lịch sử trả 20 dòng, thêm `historyPage`, `historyTotal`; có thể truy xuất trang kế tiếp, các phần draft/diff vẫn trong response. Quyền, scope và cờ giữ nguyên handler.
