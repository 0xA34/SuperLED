# Nghiệm thu LED Control 1.0.0 theo SRS 1.2

## Phạm vi đã chạy

Máy chủ Linux x86-64 chạy cùng PostgreSQL 16.2 và FFmpeg. Chromium đăng nhập bằng tài khoản khởi tạo và CAPTCHA, ghép phiên WebSocket thay mặt Box, tải tệp MP4 và PNG, biên tập playlist, phát hành rồi tải lại hai bản thực phát. Kích thước và SHA-256 của cả hai khớp manifest. Một MP4 hỏng trong cùng đợt chuyển sang trạng thái lỗi. Đã mở bảy trang quản trị và thử điều hướng ở kích thước 390 × 844.

Bản Android dùng Java, AndroidX Media3 và SQLite. Bộ kiểm thử Robolectric có năm ca, gồm mở lại cơ sở dữ liệu sau lỗi tệp, lịch xuyên đêm, thông báo/hạn media, khung tải và gửi bù sự kiện sau khởi động. Đã biên dịch APK pilot và bản release dùng R8, đồng thời kiểm tra chữ ký APK v2. Bản release thử dùng khóa tạm để xác minh quy trình build. ZIP bàn giao APK pilot cùng mã nguồn để đơn vị tự ký bản chính thức.

Chạy kiểm thử Go với cơ sở dữ liệu PostgreSQL thật, gồm tình huống hai yêu cầu ghép đồng thời, hết hạn mã, cô lập dữ liệu giữa đơn vị, bản nháp sửa sau duyệt, xung đột lịch, thu hồi quyền và sự kiện gửi lặp. Đã kiểm tra cấu hình Docker Compose cho LAN và cấu hình bổ sung HTTPS. Máy chủ Windows đã biên dịch chéo. Cài đặt Docker Desktop trên máy Windows, gửi email qua nhà cung cấp thật và triển khai trên VPS của điểm lắp là phần thử tại môi trường vận hành.

## Đối chiếu 13 tình huống

| Mã SRS | Bằng chứng trên bản bàn giao | Bước xác nhận tại công trình |
|---|---|---|
| NT-01 · Mất điện trong lúc tải | SQLite kích hoạt A. Tệp B cùng kích thước nhưng sai SHA-256 bị từ chối. Mở lại cơ sở dữ liệu vẫn chọn A. B chỉ kích hoạt sau khi tải đủ file đúng. Một bản cũ gửi lại sau B không làm lùi phiên bản. | Rút điện ngay giữa lúc tải B, giữ mất mạng khi cấp điện, ghi lần phát đầu là A hay nội dung mặc định theo thời điểm. |
| NT-02 · Ưu tiên và xuyên đêm | Go kiểm tra lịch riêng thắng lịch đơn vị ở 09:00 và nhường lại lúc 09:15. Go và Android kiểm tra lịch tối thứ Hai còn hiệu lực lúc 01:59 thứ Ba và kết thúc lúc 02:00. | Chuyển lịch khi Box đang ngoại tuyến, ghi nội dung đầu ra và thời điểm đổi thực tế. |
| NT-03 · Ghép đúng Box | Đã ghép qua WebSocket và đối chiếu thông tin trên giao diện. PostgreSQL cho đúng một yêu cầu trong hai lần xác nhận đồng thời thành công. Mã quá hạn bị từ chối và token chỉ được cấp một lần. | Đặt cạnh nhau hai Box cùng model và tên. Giữ nguyên Box thứ hai ở màn hình chờ để đối chiếu. |
| NT-04 · Offline và thu hồi | Qua hai lần thử, trình duyệt đổi từ Online sang Offline sau **34,2 giây** và **33,7 giây** kể từ heartbeat cuối cùng. Sau thu hồi, yêu cầu dùng token cũ nhận HTTP 401. | Đo lại khi rút dây mạng thật và xác nhận Box quay về màn hình ghép sau khi nối lại. |
| NT-05 · Khớp hình | FFmpeg tạo ảnh và video theo kích thước cấu hình. Đã tải và xác minh bản mã hóa ở đầu ra thử 320 × 180. Có lựa chọn giữ tỷ lệ, cắt giữa, kéo giãn và vị trí vùng LED. | Thử màn ngang, dọc, banner qua bộ xử lý thật. Ghi đủ bốn mép chữ, độ tròn và vùng bị cắt. |
| NT-06 · Phân tách đơn vị | Tài khoản A bị từ chối khi gọi API kho B. Bản nháp A chứa media B bị từ chối. Token của tài khoản đã khóa không truy cập tiếp được. | Tạo đơn vị con và tài khoản được cấp quản lý rõ ràng, thử lại trên dữ liệu bàn giao thực tế. |
| NT-07 · Sự cố và phục hồi | Khi mất heartbeat và kết nối lại, máy chủ SMTP nhận thư cục bộ ghi nhận đúng một thư mất kết nối và một thư phục hồi. Ngưỡng gửi thư trong phép thử là 2 giây sau khi mở sự cố. | Dùng địa chỉ người trực thật, thử ngưỡng 5 phút, cả trường hợp Box vẫn online trong khi lịch tới giờ chưa kích hoạt. |
| NT-08 · Kiểm tra màn hình | APK có ba màu cơ bản, lưới, vòng tròn, bốn số góc và hẹn tự thoát 60 giây. Mẫu thử được vẽ theo vùng ảnh đã giao cho Box. | Mở thử bằng remote khi mất mạng. Kiểm tra sau bộ xử lý LED, thao tác thoát và khởi động lại. |
| NT-09 · Lượt phát | Gửi trùng sự kiện cho ra một dòng CSV. Ca SQLite giữ trạng thái chưa xác định sau gián đoạn, bảo toàn thời lượng cuối và chỉ xóa sự kiện sau xác nhận. | Phát đủ 10 lượt và ngắt lượt thứ 11. Đối soát thời lượng, số hoàn tất và CSV sau khi có mạng lại. |
| NT-10 · Hạn media | Bộ chọn ngoại tuyến bỏ media tại đúng thời điểm hết hạn. Khi thiếu đồng hồ đáng tin cậy, ứng dụng trở về màn hình chờ. | Thử một media cùng xuất hiện trong hai playlist qua thời điểm hết hạn trong lúc mất mạng. |
| NT-11 · Thông báo tức thời | API tạo, nhận và hủy thông báo theo Box. Android chọn thông báo còn hạn và trở về lịch tại đúng thời điểm kết thúc dù đang ngoại tuyến. | Quan sát lần thật phát đầu tiên, hủy lúc offline và kiểm tra xác nhận khi có mạng. |
| NT-12 · So sánh và duyệt | Máy chủ từ chối tự duyệt và phát hành khi thiếu duyệt. Tài khoản độc lập có thể trả lại, duyệt rồi phát hành. Sửa bản nháp giữ nguyên lịch đã giao và buộc duyệt lại. Web đã lưu, xem lại và phát hành playlist thật. | Dùng tài khoản bàn giao tại hai máy. Đổi danh sách thiết bị đích giữa bước duyệt và phát hành, kiểm tra yêu cầu duyệt lại và nhật ký. |
| NT-13 · Khung tải và băng thông | Android kiểm tra cửa sổ tải qua nửa đêm và biên đóng cửa sổ. Máy chủ và Box đều có giới hạn khung tải. Web kiểm tra khả năng trễ khung phát khi xem lại. | Giới hạn tốc độ, tải đồng thời trên hai Box, đo tổng kbps. Theo dõi heartbeat khi cửa sổ tải đóng. |

## Ghi tại điểm lắp

| Thông số | Giá trị cần điền |
|---|---|
| Đơn vị, vị trí, người vận hành, ngày thử | |
| Model Box, firmware, Android, cấu hình tự bật sau cấp điện | |
| Cách đặt Player làm Home mặc định, phiên bản APK, mã Box | |
| Loại bộ xử lý LED, kích thước HDMI và vùng ảnh X/Y/W/H | |
| Thời gian từ cấp điện đến hệ điều hành; từ hệ điều hành đến khung hình hợp lệ | |
| Sai lệch đồng hồ sau khi rút điện, thời gian ngắt mạng | |
| Chuỗi video → ảnh → video, vị trí hoặc thời gian có khung đen nếu gặp | |
| Số Box đồng thời, giới hạn băng thông, tốc độ và bộ nhớ sau phát lặp | |
| Các ca đạt, ca cần sửa và người xác nhận | |

Có thể chạy lại `go test -mod=vendor ./...` trong `server`. Đặt `LED_TEST_DATABASE_URL` tới cơ sở dữ liệu kiểm thử có quyền tạo schema để chạy thêm ca tích hợp PostgreSQL. Trong `android`, dùng `./gradlew :app:testDebugUnitTest` hoặc `.\gradlew.bat :app:testDebugUnitTest` trên Windows. Việc kích hoạt tại công trình cần biên bản từ chính thiết bị và bộ xử lý sẽ sử dụng.
