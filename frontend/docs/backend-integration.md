# Đấu nối frontend với Go backend

`frontend/` là giao diện duy nhất được build vào Go/Docker. Mặc định gọi API thật, không tự chuyển sang dữ liệu demo khi API lỗi. Bộ dữ liệu giả, MSW, chế độ demo và các kiểm thử phụ thuộc đã được xóa. Biến `VITE_USE_MOCK` không còn tác dụng.

## Chạy

Từ thư mục gốc, khởi động Docker Desktop rồi chạy `./Start-Windows.ps1` (PowerShell) hoặc `./start.sh` (Linux). Compose build frontend và nhúng vào server; truy cập cổng đã cấu hình (mặc định 8879). Các binary trong `server/dist` là bản dựng cũ; phải build lại để có giao diện mới.

Phát triển riêng giao diện: trong `frontend`, chạy `npm ci` và `npm run dev`, đồng thời chạy backend ở `http://127.0.0.1:8879`. Proxy Vite chuyển tiếp `/api` và `/health`. Đổi backend bằng `LED_BACKEND_URL`. Khi build Go thủ công, chạy `npm run bundle` trong frontend trước khi `go build` trong server. React Router có fallback cho tải trực tiếp các trang; API và asset không tồn tại vẫn trả 404.

## API đã nối

| Giao diện | Go backend | Chuyển đổi |
|---|---|---|
| Đăng nhập, CAPTCHA, phiên, đăng xuất | `/api/captcha`, `/api/login`, `/api/me`, `/api/refresh`, `/api/logout` | CAPTCHA PNG bắt buộc; `access/refresh` thành session frontend; refresh qua bearer token; `super/admin/operator` thành vai trò frontend |
| Đơn vị, tài khoản | `/api/units`, `/api/users`, `/api/config` | Tổng hợp theo phạm vi; tạo/sửa qua POST; giữ đúng đơn vị cha của đơn vị gốc; mã đơn vị mới dùng làm ID và kiểm tra trùng; sửa tên đăng nhập, đổi mật khẩu, vai trò, khóa/mở, cấp đơn vị con cụ thể và Box; đổi tài khoản đang dùng yêu cầu đăng nhập lại |
| Thiết bị, chi tiết, thu hồi | `/api/devices`, `/api/devices/{id}/revoke` | Chi tiết đọc từ danh sách; trạng thái lấy từ heartbeat thật; poll định kỳ |
| Ghép Box | `/api/pair/pending`, `/api/pair/inspect`, `/api/pair/claim` | Hiện số lượng chờ; tra mã rồi xác nhận cho đơn vị; inspect bổ sung thời điểm hết hạn thật, giữ các trường metadata cũ |
| Media, xem trước, thẻ, hạn dùng, xóa | `/api/media`, `/api/media/{id}`, `/api/media/{id}/thumb`, `/api/media/{id}/play` | Upload binary; phân biệt chờ tải/đang gửi/đang xử lý; lỗi lưu thẻ sau upload có thể thử lại mà không tải trùng tệp; PUT sửa thẻ/hạn/archive giữ nguyên các trường khác; thumbnail và bản xem dùng bearer, bản xem chỉ tải khi bấm và có thể hủy; lọc, sắp xếp, phân trang trên dữ liệu được phép đọc |
| Playlist, lịch phát | `/api/plans`, `/api/plans/save` | Chuyển `Lists/Slots`; tạo playlist có ít nhất một media READY cùng đơn vị; giữ nguyên thứ tự và phần còn lại của kế hoạch; giữ revision đã mở khi sửa, chặn ghi đè bản nháp cũ; chặn xóa playlist còn lịch tham chiếu; làm mới cache playlist/lịch/mặc định/phát hành sau thay đổi |
| Nội dung mặc định và xem trước | `/api/plans`, `/api/plans/save`, `/api/preview` | Trang thật chọn trực tiếp một media mặc định; xem kết quả lịch đã phát hành theo Box và thời điểm, chuyển giờ đơn vị sang ISO |
| Duyệt, trả lại, phát hành, phiên bản Box | `/api/plans/approve`, `/api/plans/reject`, `/api/plans/publish`, `/api/preflight`, `/api/devices` | Trang API thật hiển thị revision/publication và phiên bản đã giao/nhận/phát; xác nhận giữ revision tại lúc mở hộp thoại |
| Cấu hình màn hình | `/api/config` | Khung/vùng ảnh, fit, bitrate, timezone, yêu cầu duyệt; áp dụng toàn đơn vị |
| Chính sách tải | `/api/config` | Khung tải hằng ngày, Kbps từng Box và toàn điểm; 0 là không giới hạn |
| Sự cố và email | `/api/incidents`, `/api/config` | Danh sách thật; một email nhận và thời gian chờ tính bằng giây |
| Thông báo tức thời | `/api/notices` | Một notice/một thiết bị; loại Box trùng; nếu gửi thành công một phần, hiển thị số Box đã gửi và chỉ giữ các Box còn lại cho lần thử tiếp; hủy từng notice |
| Báo cáo lượt phát, CSV | `/api/events` | Epoch ms thành ISO; thời lượng ms thành giây; frontend giữ bộ lọc, phân trang và xuất CSV |
| Nhật ký | `/api/audit` | Chuyển schema, lọc/phân trang trên tối đa 250 dòng mỗi đơn vị do backend cung cấp |

Dashboard đọc lịch và playlist từ kế hoạch đã phát hành (`live`) thay vì bản nháp. Nội dung thực phát vẫn lấy từ heartbeat của Box; nội dung mặc định một tệp được chuyển sang dạng mà engine frontend đọc được. Bộ đếm Box chờ ở dashboard, trang ghép và thanh điều hướng đều dùng số lượng backend trả về.

Trang cấu hình API thật kiểm tra khung/vùng ảnh, số chẵn, bitrate, timezone, băng thông, email và khung tải theo các ràng buộc sẵn có trong `Config.valid()`. Chỉ các trường người dùng sửa được ghép vào cấu hình mới nhất trước khi lưu. Dữ liệu đang nhập không bị xóa khi query nền tải lại.

Không thay đổi endpoint hay nới điều kiện xác thực/duyệt của server. Các bài kiểm thử adapter dùng phản hồi và ràng buộc của Go API; chúng không thay thế kiểm thử với PostgreSQL, FFmpeg và Box thật trên môi trường triển khai.

## Những phần chưa có backend

Tương thích backend phát hành cũ: `/api/pair/inspect` có thể chỉ trả metadata Box mà không có `Expires`. Frontend vẫn cho đối chiếu, không tự suy đoán thời điểm hết hạn; backend kiểm tra lại thời hạn và trạng thái một lần nữa ở `/api/pair/claim`. Nếu có `Expires`, giao diện vẫn đếm ngược và chặn mã đã hết hạn.

Giữ mã nguồn, API và test của các chức năng frontend chưa có backend; không thêm backend giả hoặc trả kết quả thành công giả. Bộ demo đầy đủ vẫn có khi bật mock. Các trang cấu hình/phát hành API thật chỉ cung cấp thao tác mà Go hỗ trợ; trang demo gốc được giữ riêng.

Backend chưa hỗ trợ nhóm màn hình độc lập, pattern test từ web, simulator, nhật ký sự kiện riêng từng Box, bước gửi duyệt riêng, lịch sử phát hành đầy đủ/diff có hash, ngày trong tuần cho khung tải, outbox email, nhiều người nhận/ngưỡng riêng từng loại sự cố, tắt lịch, text mặc định hoặc playlist mặc định nhiều tệp. Các trường như thư mục media, mô tả playlist, campaign lịch, họ tên/email tài khoản, cờ tính năng ngoài yêu cầu duyệt và cấp quyền toàn bộ Box/bao gồm con chưa có trường lưu tương ứng: không gửi các trường này sang Go. Tên thông báo thật dùng tên media vì backend không lưu tiêu đề riêng. Backend cũng không trả một số mốc tạo/cập nhật hoặc dung lượng tổng, nên không thể hiển thị các dữ liệu này như bản demo.

Không dùng kết quả tổng hợp từ `/api/audit` (250 dòng/đơn vị), `/api/notices` và `/api/incidents` (200 dòng/đơn vị), `/api/events` (50.000 dòng/đơn vị) như một bản xuất toàn bộ lịch sử. Phân quyền cuối cùng luôn do backend kiểm tra. Backend hiện không hỗ trợ chuyển đơn vị cho tài khoản đã có; việc chỉnh tài khoản vẫn cần giữ đơn vị gốc.

## Kiểm tra

`npm run build`, `npm run lint`, `npm test`, `npm run test:dist` trong frontend. Trong server: `go test -mod=vendor ./...`; các bài kiểm thử cơ sở dữ liệu cần PostgreSQL và biến môi trường theo `integration_test.go`. Chạy thực tế cần PostgreSQL, FFmpeg và Go hoặc Docker.
