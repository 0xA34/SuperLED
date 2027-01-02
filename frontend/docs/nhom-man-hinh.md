# Quản lý nhóm màn hình

Một nhóm tập hợp các Box cùng đơn vị để dùng chung lịch và playlist. Một Box có thể tham gia nhiều nhóm. Tạo nhóm chỉ thay đổi danh sách quản lý. Muốn đưa nội dung lên màn hình, cần lưu lịch rồi phát hành kế hoạch của đơn vị.

## Cập nhật ứng dụng

Gói mã nguồn được chuẩn bị cho nhánh `fix/backend-superled` tại commit `5a61d6a`. Giữ các thay đổi riêng của bạn trong một commit khác trước khi chép tệp. Nếu bạn đã áp dụng tệp Git patch, bỏ qua bước chép mã nguồn.

1. Mở CMD ở thư mục gốc của bản clone, nơi có `compose.yaml`. Kiểm tra `git status` rồi tạo nhánh bằng `git switch -c feature/screen-groups fix/backend-superled`.
2. Khi dùng ZIP, chép hai thư mục `frontend` và `server` vào thư mục gốc. Gộp với thư mục hiện có và chỉ ghi đè các tệp cùng tên trong gói. Giữ nguyên các tệp khác.
3. Mở Docker Desktop. Nếu đã có `.env` thì chạy `docker compose up -d --build --wait server`. Khi cài lần đầu, mở PowerShell tại thư mục gốc rồi chạy `.\Start-Windows.ps1` để tạo cấu hình và khởi động dự án. Theo mặc định Web ở `http://localhost:8879`.
4. Đăng nhập, mở **Thiết bị → Nhóm màn hình**. Nếu trang đang mở từ trước, tải lại bằng **Ctrl + F5**.

Docker tự biên dịch Web và Go. Khi chạy Go trực tiếp, trong `frontend` chạy `npm ci` và `npm run bundle` để cập nhật `server/ui_dist`, rồi biên dịch và khởi động lại Go. Gói chỉ gồm mã nguồn và tài liệu. Khi khởi động, server tự tạo các bảng `screen_groups` và `screen_group_members` trong PostgreSQL. Giữ lại cơ sở dữ liệu, tệp cấu hình và kho media đang có.

## Thao tác từ Web

1. Vào **Thiết bị → Nhóm màn hình** và chọn đơn vị. Mỗi thẻ nhóm cho biết số lượng Box trực tuyến và ngoại tuyến.
2. Chọn **Tạo nhóm** và nhập tên. Lọc theo tên Box, IP hoặc mã thiết bị rồi chọn từng dòng hoặc chọn tất cả kết quả hiện tại. Có thể lưu nhóm rỗng để bổ sung màn hình sau.
3. Chọn **Lập lịch** trên thẻ nhóm đã có thành viên. Cũng có thể mở **Lịch phát → Thêm lịch phát → Nhóm màn hình**. Kiểm tra tên từng màn hình, chọn playlist, ngày, giờ và mức ưu tiên rồi bấm **Lưu lịch**.
4. Vào **Phát hành**, chọn đúng đơn vị và xem **Nhóm nhận lịch khi phát hành**. Lệnh phát hành áp dụng cho toàn bộ bản nháp của đơn vị, bao gồm cả những lịch khác đã lưu. Nếu quy trình duyệt đang bật, cần người có quyền khác duyệt bản nháp trước.
5. Mở **Phiên bản trên thiết bị** để kiểm tra các phiên bản đã giao, đã nhận và đang phát. Một Box ngoại tuyến cần kết nối lại để nhận bản mới.

## Quyền và kiểm tra dữ liệu

| Vai trò | Quyền |
| --- | --- |
| Super Admin | Quản lý nhóm ở các đơn vị, lập lịch và phát hành theo quy trình duyệt. |
| Unit Admin | Quản lý nhóm, lập lịch và phát hành trong phạm vi đơn vị được cấp quyền. |
| Operator | Xem và lập lịch cho nhóm khi được giao tất cả Box của nhóm. Không được thay đổi thành viên, xóa nhóm, duyệt hoặc phát hành. |

- Tên nhóm có từ 1 đến 100 ký tự sau khi loại khoảng trắng ở hai đầu. Tên phải duy nhất trong đơn vị, so sánh bằng `lower` của PostgreSQL.
- Nhóm có thể chứa Box ngoại tuyến. Box đã thu hồi, không tồn tại hoặc thuộc đơn vị khác bị từ chối. Khi thu hồi một Box, máy chủ loại Box đó khỏi các nhóm của đơn vị.
- Hai lịch cùng mức ưu tiên và trùng thời gian trên một Box sẽ bị chặn khi cả hai đều nhắm vào nhóm hoặc Box cụ thể. Quy tắc áp dụng cả cho lịch qua nửa đêm. Một lịch cả đơn vị cùng mức ưu tiên có thể chạy song song và nhường chỗ cho lịch nhóm hoặc lịch riêng.
- Sửa tên hoặc thành viên của nhóm đang dùng làm tăng phiên bản nháp và hủy lần duyệt cũ. Bản đã phát hành giữ nguyên danh sách Box đến lần phát hành tiếp theo. Nếu màn hình cuối cùng bị thu hồi, hãy thêm màn hình khác hoặc đổi lịch trước khi phát hành.
- Muốn xóa nhóm đang được dùng, hãy đổi đích của các lịch nháp liên quan hoặc xóa các lịch đó trước. Xóa nhóm không xóa Box, playlist hay media.
- Khi Web báo dữ liệu đã thay đổi, tải lại nhóm hoặc mở lại lịch để kiểm tra thành viên mới trước khi lưu.

## API

Các yêu cầu dùng phiên đăng nhập hiện có. Thay `A` bằng mã đơn vị và `{id}` bằng mã nhóm.

| Phương thức | Đường dẫn | Dữ liệu |
| --- | --- | --- |
| GET | `/api/screen-groups?unit=A` | Trả các nhóm tài khoản được xem. |
| POST | `/api/screen-groups?unit=A` | `{"name":"Sảnh chính","boxes":["b1","b2"]}` |
| PUT | `/api/screen-groups/{id}?unit=A` | `{"name":"Sảnh tầng 1","boxes":["b1"],"rev":1}`. Gửi toàn bộ danh sách mới cùng phiên bản vừa đọc. |
| DELETE | `/api/screen-groups/{id}?unit=A&rev=2` | Xóa khi phiên bản còn khớp và nhóm không được dùng trong lịch nháp. |

Trong `Body.Slots` của `POST /api/plans/save?unit=A`, đặt `Group` bằng mã nhóm và `Box` bằng chuỗi rỗng. Web gửi thêm `GroupBoxes` theo thứ tự máy chủ trả về để phát hiện danh sách đã cũ. Máy chủ tra cứu thành viên từ PostgreSQL và kiểm tra quyền trước khi lưu. Bản nháp lưu mã nhóm. Lúc phát hành, máy chủ chốt danh sách rồi tạo lịch riêng cho từng Box theo định dạng Android hiện có.

## Kiểm thử

Trong `frontend`, chạy `npm ci`, `npm test`, `npm run lint`, `npm run build` và `npm run test:dist`. Trong `server`, chạy `go test -count=1 -mod=vendor ./...`. Đặt biến `LED_TEST_DATABASE_URL` trỏ đến một cơ sở dữ liệu PostgreSQL riêng dành cho kiểm thử trước khi chạy để bao gồm các bài kiểm thử tích hợp.

Để kiểm tra thủ công, tạo nhóm gồm Box A và B, giữ Box C ngoài nhóm. Gán một playlist chỉ dùng cho nhóm này rồi phát hành. A và B phải nhận lịch, C phải không nhận lịch đó. Chuyển nhóm thành B và C. Trước lần phát hành mới, A và B vẫn dùng phiên bản cũ. Sau khi duyệt nếu cần và phát hành lại, B và C nhận lịch mới.
