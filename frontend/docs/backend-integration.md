# Đấu nối frontend với Go backend

`frontend/` là giao diện duy nhất được build vào Go/Docker. Mặc định gọi API thật, không tự chuyển sang dữ liệu demo khi API lỗi. Đặt `VITE_USE_MOCK=true` để dùng lại toàn bộ demo MSW; kiểm thử hiện có tiếp tục dùng hợp đồng mock.

## Chạy

Từ thư mục gốc, khởi động Docker Desktop rồi chạy `./Start-Windows.ps1` (PowerShell) hoặc `./start.sh` (Linux). Compose build frontend và nhúng vào server; truy cập cổng đã cấu hình (mặc định 8879). Các binary trong `server/dist` là bản dựng cũ; phải build lại để có giao diện mới.

Phát triển riêng giao diện: trong `frontend`, chạy `npm ci` và `npm run dev`, đồng thời chạy backend ở `http://127.0.0.1:8879`. Proxy Vite chuyển tiếp `/api` và `/health`. Đổi backend bằng `LED_BACKEND_URL`. Khi build Go thủ công, chạy `npm run bundle` trong frontend trước khi `go build` trong server. React Router có fallback cho tải trực tiếp các trang; API và asset không tồn tại vẫn trả 404.

## API đã nối

| Giao diện | Go backend | Chuyển đổi |
|---|---|---|
| Đăng nhập, CAPTCHA, phiên, đăng xuất | `/api/captcha`, `/api/login`, `/api/me`, `/api/refresh`, `/api/logout` | CAPTCHA PNG bắt buộc; `access/refresh` thành session frontend; refresh qua bearer token; `super/admin/operator` thành vai trò frontend |
| Đơn vị, tài khoản | `/api/units`, `/api/users`, `/api/config` | Tổng hợp theo từng đơn vị trong phạm vi được server cho phép; tạo/sửa dùng POST; timezone qua config |
| Thiết bị, chi tiết, thu hồi | `/api/devices`, `/api/devices/{id}/revoke` | Chi tiết đọc từ danh sách; trạng thái lấy từ heartbeat thật; poll định kỳ |
| Ghép Box | `/api/pair/pending`, `/api/pair/inspect`, `/api/pair/claim` | Hiện số lượng chờ; tra mã rồi xác nhận cho đơn vị; inspect bổ sung thời điểm hết hạn thật, giữ các trường metadata cũ |
| Media, thumbnail, hạn dùng, xóa | `/api/media`, `/api/media/{id}`, `/api/media/{id}/thumb` | Upload từng tệp dạng binary; PUT sửa hạn hoặc archive; thumbnail lấy bằng bearer rồi tạo blob URL; lọc/phân trang ở client trên dữ liệu được phép đọc |
| Playlist, lịch phát | `/api/plans`, `/api/plans/save` | Chuyển `Lists/Slots`; giữ nguyên phần còn lại của kế hoạch; gửi `Rev` hiện tại và không tự ghi đè khi gặp 409 |
| Nội dung mặc định và xem trước | `/api/plans`, `/api/plans/save`, `/api/preview` | Trang thật chọn trực tiếp một media mặc định; xem kết quả lịch đã phát hành theo Box và thời điểm, chuyển giờ đơn vị sang ISO |
| Duyệt, trả lại, phát hành, phiên bản Box | `/api/plans/approve`, `/api/plans/reject`, `/api/plans/publish`, `/api/preflight`, `/api/devices` | Trang API thật hiển thị revision/publication và phiên bản đã giao/nhận/phát; xác nhận giữ revision tại lúc mở hộp thoại |
| Cấu hình màn hình | `/api/config` | Khung/vùng ảnh, fit, bitrate, timezone, yêu cầu duyệt; áp dụng toàn đơn vị |
| Chính sách tải | `/api/config` | Khung tải hằng ngày, Kbps từng Box và toàn điểm; 0 là không giới hạn |
| Sự cố và email | `/api/incidents`, `/api/config` | Danh sách thật; một email nhận và thời gian chờ tính bằng giây |
| Thông báo tức thời | `/api/notices` | Một notice/một thiết bị; gửi nhiều thiết bị tạo nhiều notice độc lập; hủy theo từng notice |
| Báo cáo lượt phát, CSV | `/api/events` | Epoch ms thành ISO; thời lượng ms thành giây; frontend giữ bộ lọc, phân trang và xuất CSV |
| Nhật ký | `/api/audit` | Chuyển schema, lọc/phân trang trên tối đa 250 dòng mỗi đơn vị do backend cung cấp |

## Những phần chưa có backend

Giữ mã nguồn, API và test của các chức năng frontend chưa có backend; không thêm backend giả hoặc trả kết quả thành công giả. Bộ demo đầy đủ vẫn có khi bật mock. Các trang cấu hình/phát hành API thật chỉ cung cấp thao tác mà Go hỗ trợ; trang demo gốc được giữ riêng.

Backend chưa hỗ trợ nhóm màn hình độc lập, pattern test từ web, simulator, nhật ký sự kiện riêng từng Box, bước gửi duyệt riêng, lịch sử phát hành đầy đủ/diff có hash, ngày trong tuần cho khung tải, outbox email, nhiều người nhận/ngưỡng riêng từng loại sự cố, tắt lịch, text mặc định hoặc playlist mặc định nhiều tệp. Các trường như thư mục media, mô tả playlist, campaign lịch, họ tên/email tài khoản, cờ tính năng ngoài yêu cầu duyệt và cấp quyền toàn bộ Box/bao gồm con chưa có trường lưu tương ứng: không gửi các trường này sang Go. Tên thông báo thật dùng tên media vì backend không lưu tiêu đề riêng. Backend cũng không trả một số mốc tạo/cập nhật hoặc dung lượng tổng, nên không thể hiển thị các dữ liệu này như bản demo.

Không dùng kết quả tổng hợp từ `/api/audit` (250 dòng/đơn vị), `/api/notices` và `/api/incidents` (200 dòng/đơn vị), `/api/events` (50.000 dòng/đơn vị) như một bản xuất toàn bộ lịch sử. Phân quyền cuối cùng luôn do backend kiểm tra. Backend hiện không hỗ trợ chuyển đơn vị cho tài khoản đã có; việc chỉnh tài khoản vẫn cần giữ đơn vị gốc.

## Kiểm tra

`npm run build`, `npm run lint`, `npm test`, `npm run test:dist` trong frontend. Trong server: `go test -mod=vendor ./...`; các bài kiểm thử cơ sở dữ liệu cần PostgreSQL và biến môi trường theo `integration_test.go`. Chạy thực tế cần PostgreSQL, FFmpeg và Go hoặc Docker.
