# Truy vết SRS 1.2 — Web Admin và mock

Trạng thái dưới đây chỉ phản ánh bằng chứng tự động đã biết, không phải nghiệm thu phần cứng hay Backend. “Phụ thuộc Backend/Box/LED thực” bao gồm trường hợp đã có phần mock. Danh sách test tham chiếu là điểm bắt đầu, không khẳng định bao phủ mọi điều kiện nghiệm thu.

| Mã | Triển khai Web / mock | Test hoặc bằng chứng | Trạng thái |
|---|---|---|---|
| 2.1 | `features/pairing`, `mocks/handlers/pairing.ts` | `pairing.integration.test.ts` | Phụ thuộc Box/Backend thực |
| 2.2 | `shared/auth/permissions.ts`, `shared/lib/scope.ts`, `mocks/handlers/helpers.ts` | `permissions.test.ts`, `scope.test.ts` | Đạt tự động (mock); thiếu ma trận route × cờ đầy đủ |
| 2.3 | `shared/schedule-engine`, `mocks/simulator/deviceSimulator.ts` | `engine-rules.test.ts`, `engine-resolve.test.ts` | Phụ thuộc Box thực |
| 3.3 | `features/screen-config`, `shared/ui/ScreenPreview.tsx` | `fit.test.ts`, `screen-config.integration.test.ts` | Phụ thuộc Box/LED thực |
| BE-01 | `features/auth`, `mocks/handlers/auth.ts` | `login.integration.test.tsx` | Phụ thuộc Backend |
| BE-02 | `features/auth/CaptchaWidget.tsx`, `mocks/handlers/auth.ts` | `login.integration.test.tsx` | Phụ thuộc Backend |
| BE-03 | `mocks/handlers/auth.ts`, `features/auth` | `login.integration.test.tsx` | Phụ thuộc Backend |
| BE-04 | `features/units-users`, `mocks/handlers/unit-management.ts` | `management.integration.test.ts` | Phụ thuộc Backend |
| BE-05 | `features/units-users`, `mocks/handlers/user-management.ts` | `management.integration.test.ts` | Phụ thuộc Backend |
| BE-06 | `features/devices`, `features/pairing`, `mocks/simulator` | `pairing.integration.test.ts`, `deviceSimulator.test.ts` | Phụ thuộc Backend/Box thực |
| BE-07 | `features/media`, `mocks/handlers/media.ts` | `media.integration.test.ts` | Phụ thuộc Backend |
| BE-08 | `features/media`, `features/screen-config`, `mocks/simulator/mediaQueue.ts` | `media.integration.test.ts`, `screen-config.integration.test.ts` | Phụ thuộc Backend/LED thực |
| BE-09 | `features/playlists`, `features/schedules`, `features/releases`, `shared/schedule-engine` | `playlists.integration.test.ts`, `schedules.integration.test.ts`, `releases.integration.test.ts` | Phụ thuộc Backend/Box thực |
| BE-10 | `features/audit-log`, `mocks/services/audit-log.ts` | `audit.integration.test.ts`, `audit-log.test.ts` | Phụ thuộc Backend; audit toàn bộ luồng chưa xác minh |
| FE-01 | `features/dashboard` | `aggregate.test.ts`, `api.test.ts` | Đạt tự động (mock); giao diện cần kiểm thủ công |
| FE-02 | `features/devices`, `features/pairing` | `pairing.integration.test.ts`, `devices/logic.test.ts` | Phụ thuộc Box/Backend thực |
| FE-03 | `features/media` | `media.integration.test.ts` | Phụ thuộc Backend |
| FE-04 | `features/schedules`, `shared/schedule-engine` | `schedules.integration.test.ts` | Đạt tự động (mock); giao diện cần kiểm thủ công |
| FE-05 | `features/units-users` | `management.integration.test.ts` | Đạt tự động (mock); giao diện cần kiểm thủ công |
| VH-01 | `features/incidents`, `mocks/simulator/incidentMonitor.ts` | `incident-monitor.test.ts`, `lifecycle.test.ts` | Phụ thuộc Backend/email thật |
| VH-02 | `features/simulator`, `shared/ui/ScreenPreview.tsx` | `pattern.test.ts`, `simulator.integration.test.ts` | Phụ thuộc Box/LED thực |
| VH-03 | `features/reports`, `mocks/simulator/playbackMonitor.ts` | `plays.test.ts`, `playback-simulator.test.ts` | Phụ thuộc Backend/Box thực |
| VH-04 | `shared/lib/expiry.ts`, `shared/schedule-engine` | `expiry.test.ts`, `engine-resolve.test.ts` | Phụ thuộc Box thực |
| VH-05 | `features/announcements`, `mocks/simulator/announcementMonitor.ts` | `announcements.integration.test.ts`, `delivery.test.ts` | Phụ thuộc Backend/Box thực |
| VH-06 | `features/releases`, `mocks/handlers/releases.ts` | `releases.integration.test.ts` | Phụ thuộc Backend |
| VH-07 | `features/download-policy`, `mocks/simulator/deviceSimulator.ts` | `policy.test.ts`, `policy-simulator.test.ts` | Phụ thuộc Backend/Box thực |
| NT-01 | Web/mock theo API auth và dashboard | Chưa có bằng chứng tích hợp thật | Phụ thuộc Backend |
| NT-02 | `shared/schedule-engine`, `features/schedules` | `schedules.integration.test.ts` | Đạt tự động (mock) |
| NT-03 | `features/pairing` | `pairing.integration.test.ts` | Phụ thuộc Box/Backend thực |
| NT-04 | `features/devices`, `mocks/simulator` | `pairing.integration.test.ts` | Phụ thuộc Box/Backend thực |
| NT-05 | `features/screen-config`, `shared/ui/ScreenPreview.tsx` | `fit.test.ts`, `screen-config.integration.test.ts` | Phụ thuộc Box/LED thực |
| NT-06 | `mocks/handlers`, `shared/auth/permissions.ts` | `management.integration.test.ts`, `pairing.integration.test.ts`, `media.integration.test.ts`, `schedules.integration.test.ts` | Phụ thuộc Backend; ma trận đầy đủ còn thiếu |
| NT-07 | `features/incidents`, `mocks/simulator/incidentMonitor.ts` | `incident-monitor.test.ts` | Phụ thuộc Backend/Box thực |
| NT-08 | `features/simulator` | `pattern.test.ts`, `simulator.integration.test.ts` | Phụ thuộc Box/LED thực |
| NT-09 | `features/reports`, `mocks/simulator/playbackMonitor.ts` | `playback-simulator.test.ts`, `plays.test.ts` | Phụ thuộc Box/Backend thực |
| NT-10 | `shared/lib/expiry.ts`, `shared/schedule-engine` | `expiry.test.ts`, `engine-resolve.test.ts` | Phụ thuộc Box thực; chưa chứng minh đầy đủ ca hai playlist offline |
| NT-11 | `features/announcements` | `announcements.integration.test.ts` | Phụ thuộc Box/Backend thực |
| NT-12 | `features/releases` | `releases.integration.test.ts` | Đạt tự động (mock); Backend thật chưa kiểm |
| NT-13 | `features/download-policy` | `policy-simulator.test.ts`, `policy.test.ts` | Phụ thuộc Box/Backend thực |

Các yêu cầu AD-xx thuộc Android Player nằm ngoài phạm vi Frontend; simulator không chứng minh Android. Các bài kiểm thử UI thủ công, responsive, tương phản và hiệu năng thực chưa có bằng chứng đầy đủ. API contract hiện mới là bản kiểm kê, chưa đầy đủ request/response từng endpoint.
