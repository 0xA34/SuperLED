# LED Control 1.0.0

Bộ quản lý trình chiếu theo SRS 1.2 dành cho Web Admin, máy chủ Go và Android Box. Người vận hành tải nội dung lên, chọn màn hình và phát hành lịch. Box lưu file đã kiểm tra SHA-256 và lịch vào bộ nhớ trong. Khi mất Internet, Box tiếp tục chọn nội dung theo giờ từ phiên bản đã kích hoạt. Khi máy chủ đặt trên VPS, máy tính của người quản trị có thể tắt mà Box vẫn nhận được lịch mới qua Internet.

## Cấu trúc chung của nhóm

| Thư mục | Phần việc | Điểm bắt đầu |
|---|---|---|
| `android/` | Player trên Box, phát ngoại tuyến, đồng bộ và điều khiển từ xa | Mở thư mục này bằng Android Studio. Mã Java ở `app/src/main/java/`. |
| `frontend/` | Giao diện React/TypeScript quản trị trên trình duyệt | Chạy `npm ci`, `npm run dev` để phát triển; `npm run bundle` để build và chép giao diện vào server. |
| `server/` | API Go, PostgreSQL, FFmpeg, phân quyền và ghép Box | Chạy `go test -mod=vendor ./...` trong thư mục này. Cấu trúc dữ liệu ở `schema.sql`. |

Cả nhóm dùng chung một kho Git. Đưa cấu trúc này lên nhánh chính trước. Khi nhận công việc, mỗi thành viên tạo nhánh từ cùng mốc đó. README, SRS, biên bản nghiệm thu, Docker Compose và các lệnh chạy toàn hệ thống nằm ở thư mục gốc.

Frontend và Android gọi API của `server/`. Khi phát triển, chạy server ở cổng 8879 rồi `npm run dev` trong `frontend/`; Vite chuyển tiếp `/api` tới server. Khi chạy giao diện qua Go, chạy `npm run bundle` trong `frontend/`, rồi biên dịch hoặc chạy lại Go. Lệnh này cập nhật `server/ui_dist/`, bộ giao diện được nhúng vào chương trình Go. Docker Compose tự build giao diện từ `frontend/` khi chạy với `--build`. Xem [bảng API đã nối và giới hạn backend](frontend/docs/backend-integration.md).

## Chạy lần đầu trên Windows

1. Giải nén ZIP. Mở thư mục **LED-Control** nơi có `Start-Windows.ps1`. Khởi động Docker Desktop ở chế độ Linux containers. Lần đầu cần Internet để tải image.
2. Mở PowerShell tại thư mục đó. Nếu file tải về bị đánh dấu chặn, dùng `Unblock-File .\Start-Windows.ps1`. Để thử cả máy tính và Android cùng Wi-Fi, chạy lệnh sau.

   ```powershell
   .\Start-Windows.ps1 -Lan
   ```

3. Khi lệnh báo máy chủ đã sẵn sàng, mở **http://localhost:8879**. Dùng tài khoản `admin`; mật khẩu khởi tạo nằm ở dòng `ADMIN_PASSWORD` trong file `.env` ngay cạnh script. Mỗi bộ cài mới tự sinh mật khẩu riêng. Có thể đổi mật khẩu tại **Quản trị → Tài khoản**. Biến này chỉ tạo tài khoản đầu tiên trên cơ sở dữ liệu trống.
4. Cài `android/dist/LED-Player-pilot.apk` trên Android Box hoặc Android TV từ **Android 9**. Có thể chép APK qua USB rồi chọn mở hoặc dùng ADB trên thiết bị đã cho phép gỡ lỗi.
5. Trên máy Windows, chạy `ipconfig` để xem **IPv4** của card Wi-Fi/Ethernet. Mở Player trên Box và nhập địa chỉ của máy tính, ví dụ `http://192.168.1.20:8879`. Thay IP ví dụ bằng IP thực. Nếu Box không kết nối, thử mở địa chỉ ấy bằng trình duyệt trên điện thoại cùng Wi-Fi. Kiểm tra Docker Desktop, chế độ mạng Private, quyền qua tường lửa cho cổng đã chọn và khả năng hai thiết bị liên lạc với nhau.
6. Trên Web chọn **Thiết bị → Ghép thiết bị**, nhập mã 6 số đang hiện trên Box, đối chiếu tên/IP/SDK rồi xác nhận. Mỗi mã có hiệu lực 5 phút và dùng cho một lần ghép.

Nếu chỉ dùng trình duyệt trên chính máy tính, chạy `.\Start-Windows.ps1` không có tham số. Nếu cổng mặc định đã có ứng dụng dùng, sửa `LED_PORT` trong `.env` rồi chạy lại script và dùng cổng mới trên cả Web lẫn Box. Bản pilot cho phép HTTP trong LAN. Dùng HTTPS khi kết nối qua Internet.

## Phát nội dung đầu tiên

1. Tại **Quản trị**, chọn đúng đơn vị. Đặt kích thước đầu ra và vùng LED (X, Y, rộng, cao) trước khi nhập media. Với màn 1920 × 1080 phủ đầy khung, chọn vùng 1920 × 1080 ở vị trí 0, 0. Preset mới dùng cho các file tải sau đó.
2. Vào **Kho nội dung**, tải một video và một ảnh. Đợi cả hai báo **Sẵn sàng**. Chọn **Sửa** nếu cần gán chiến dịch hoặc hạn sử dụng.
3. Vào **Lịch phát → Thêm playlist**, thêm media và sắp thứ tự. Đặt số giây cho ảnh. Thêm **khung giờ**, chọn ngày, thứ và phạm vi. Lịch từ 22:00 đến 02:00 dùng thứ của tối hôm bắt đầu. Lịch riêng và lịch đơn vị cùng mức ưu tiên thì lịch riêng thắng.
4. Chọn **nội dung mặc định** để lấp giờ trống, rồi **Lưu bản nháp → Xem lại và phát hành**. Khi đơn vị bật duyệt độc lập, một quản trị viên khác người soạn phải duyệt đúng bản đang chờ. Sửa bản nháp hoặc đổi phạm vi Box dẫn tới kiểm tra lại lúc phát hành.
5. Trong **Thiết bị**, so sánh **lịch đã giao** với **bản đang chạy** và tên nội dung Box báo. Chờ hai phiên bản khớp rồi ngắt Wi-Fi để thử phát cục bộ. Có thể chọn **Thông báo** để phát ưu tiên đến một thời điểm nhất định.
6. Trên Box, nhấn **OK/Menu** bằng remote hoặc nhấn giữ màn hình để mở bộ mẫu kiểm tra. Chọn nền đỏ, lục, lam hoặc lưới có vòng tròn và số góc. Nhấn để thoát, hoặc chờ 60 giây. Đặt ứng dụng làm Home mặc định trên Box hỗ trợ chức năng này.

## Đặt máy chủ trên VPS Ubuntu

Chép cả thư mục dự án lên VPS có Docker Compose v2. Chạy từ thư mục chứa `compose.yaml`.

```bash
chmod +x start.sh
./start.sh
curl -fsS http://127.0.0.1:8879/health
```

Mặc định cổng quản trị chỉ lắng nghe ở loopback của máy chủ. Dùng một hostname riêng cho hệ thống LED. Nếu VPS đã có Caddy/Nginx hoặc Cloudflare Tunnel, trỏ hostname đến dịch vụ LED ở cổng 8879. Với Caddy chạy **trực tiếp trên máy chủ**, có thể thêm khối sau vào cấu hình Caddy đang vận hành và thay `led.example.com` bằng tên thật.

```caddyfile
led.example.com {
    reverse_proxy 127.0.0.1:8879
}
```

Nếu Caddy hoặc cloudflared nằm trong container, `127.0.0.1` bên trong container chỉ tới chính container đó. Kết nối container proxy với mạng Docker `led-control_default` (hoặc khai báo mạng này là external trong Compose của proxy), rồi dùng đích `http://server:8879`. Giữ nguyên các hostname hiện có. Proxy cần chuyển tiếp WebSocket và hỗ trợ kích thước upload dự kiến. Giới hạn của proxy có thể thấp hơn `MAX_UPLOAD_MB`.

Nếu VPS **chưa có reverse proxy** và cổng 80/443 còn trống, trỏ DNS về VPS, thêm `LED_DOMAIN=ten-mien-thuc` vào `.env`, rồi chạy `./start.sh --https`. Cấu hình đi kèm cho Caddy xử lý TLS. Sau khi kết nối được qua HTTPS, dùng hostname ấy trên Box ở địa điểm khác. Box đã ghép với máy chủ thử có thể đổi máy chủ từ menu kỹ thuật và ghép vào hệ thống mới.

## Vận hành hằng ngày

| Việc cần làm | Vị trí và hành vi |
|---|---|
| Quản lý chi nhánh | Super Admin tạo cây đơn vị và tài khoản. Unit Admin chỉ quản lý đơn vị chính và những đơn vị con được cấp rõ ràng. Operator biên tập và lập lịch trên các Box được phân công. |
| Xác nhận lịch đang phát | Dashboard và chi tiết Box hiển thị thời điểm báo cuối, nội dung, dung lượng trống và phiên bản. Offline cho biết máy chủ đã mất liên lạc với Box. Đầu ra vật lý của tấm LED cần đối chiếu tại chỗ. |
| Chống phát file tải dở | Box tải vào tệp tạm, kiểm tra SHA-256, đổi tên tệp rồi đổi phiên bản bằng giao dịch SQLite. Tải lỗi hoặc thiếu chỗ sẽ giữ bản đang hoạt động. |
| Nhận cảnh báo email | Đặt `SMTP_ADDR` (host:port), `SMTP_FROM`, và nếu nhà cung cấp yêu cầu thì thêm `SMTP_USER` cùng `SMTP_PASSWORD` trong `.env`. Dùng SMTP hỗ trợ STARTTLS nếu gửi qua Internet. Chạy lại Compose rồi đặt email và số giây chờ tại **Quản trị** của từng đơn vị. |
| Giảm tải đường truyền | Đặt khung tải theo múi giờ của đơn vị. Trần mỗi Box và trần cả điểm lắp tính bằng kilobit/giây. Trần cả điểm được chia cho các lượt tải đang hoạt động. File bị ngắt sẽ được tải lại ở khung sau. |
| Xem kết quả quảng cáo | **Báo cáo** lọc theo Box, media, chiến dịch và ngày. Chỉ kết quả **Hoàn tất** cộng vào tổng lượt hoàn tất. Sau mất điện, bản ghi cuối có thể là **Chưa xác định**. CSV ghi rõ mã lượt, phiên bản, thời lượng thực phát theo mili giây và giờ đồng bộ. |
| Thu hồi Box | Chọn Box → **Thu hồi**. Máy chủ chặn token cũ. Box đang mất mạng vẫn có thể phát bản đã lưu cho tới khi kết nối lại và nhận trạng thái thu hồi. |

## Bản bàn giao và biên dịch

| Đường dẫn | Nội dung |
|---|---|
| `android/dist/LED-Player-pilot.apk` | APK Android để cài thử. Package `vn.toantrung.led.pilot`. |
| `server/dist/led-server-linux-amd64`, `server/dist/led-server-windows-amd64.exe` | Backend x86-64 tích hợp Web Admin, dùng khi chạy trực tiếp bên ngoài Docker. |
| `SHA256SUMS.txt` | Mã SHA-256 của từng tệp đã biên dịch. |
| `SRS_He_thong_trinh_chieu_LED_v1.2.docx`, `NGHIEM-THU.md` | Đặc tả chung và đối chiếu 13 ca nghiệm thu. |

Khi chạy server trực tiếp, cần PostgreSQL 16, `ffmpeg` và `ffprobe` trên PATH. Đặt `DATABASE_URL` theo URI PostgreSQL, `JWT_SECRET` ngẫu nhiên ít nhất 32 ký tự, `ADMIN_PASSWORD` từ 12 ký tự và `MEDIA_DIR` trỏ đến nơi lưu media. `LISTEN` mặc định là `:8879`. Tài khoản PostgreSQL cần quyền tạo bảng trong cơ sở dữ liệu của ứng dụng. Docker Compose thiết lập các phụ thuộc này tự động.

Để tạo bản Android phát hành lâu dài, dùng JDK 17, Android SDK Platform/Build Tools 35, Go 1.24+, Node.js 20+ và keystore của đơn vị. Khai báo `LED_KEYSTORE` bằng đường dẫn tuyệt đối, `LED_KEY_ALIAS`, `LED_STORE_PASSWORD`, `LED_KEY_PASSWORD` trong môi trường build rồi chạy `./build_all.sh`. Script chạy test, đóng gói JavaScript, build hai server và APK release đã thu gọn bằng R8. Package release là `vn.toantrung.led`, yêu cầu HTTPS và ghép lại khi chuyển từ pilot. Đơn vị giữ khóa ký để có thể nâng cấp cùng ứng dụng về sau.

## Dữ liệu và bảo trì

Compose lưu PostgreSQL và thư viện media trong hai volume riêng. `docker compose stop` dừng các dịch vụ. `docker compose up -d` khởi động lại. Trước khi nâng cấp, lưu đồng thời bản sao cơ sở dữ liệu, thư mục media và `.env`. Tệp sao lưu và khóa ký nên đặt trong nơi lưu trữ của đơn vị có kiểm soát truy cập. Dùng `docker compose logs --tail=100 server` để đọc nhật ký khởi động hoặc chẩn đoán lỗi.

Các giao diện và API đã được thử bằng PostgreSQL, Chromium và FFmpeg. Việc trình chiếu sau bộ xử lý LED, tự bật điện, chọn Home theo firmware, độ mượt khi chuyển ảnh/video và sức tải ở công trình cần đo trên thiết bị thật. Chi tiết nằm trong **NGHIEM-THU.md**.
