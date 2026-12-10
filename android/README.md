# SuperLED — Android Player

App Android chạy trên box/TV gắn màn hình LED. App ghép nối với server SuperLED, nhận lịch phát, tải video/ảnh về máy và phát theo lịch, kể cả khi mất mạng.

Phần này được xây lại từ đầu, lấy project **SmartDisplay** làm tham khảo. Không chép nguyên code cũ. Làm theo từng mốc nhỏ, mốc nào cũng chạy được.

> Trạng thái: **chưa có code**. Mới có kế hoạch này.

---

## 1. Yêu cầu theo đề bài

Dấu `*` là yêu cầu nâng cao.

| # | Yêu cầu trong đề | Mức | Cách làm dự kiến | Mốc |
|---|---|---|---|---|
| R1 | Kết nối được tới backend | Cơ bản | Ghép nối bằng mã số (mục 4), sau đó gọi API có xác thực | M2 |
| R2 | Điều khiển từ xa (đề ghi "nâng cao nếu và tiến về xa", hiểu là *điều khiển từ xa*) | `*` | WebSocket: phát ngay, đổi âm lượng, tải lại lịch, khởi động lại app | M5 |
| R3 | Phát video theo lịch server đặt ra | Cơ bản | ExoPlayer (Media3) và bộ lập lịch thuần logic | M1, M3 |
| R4 | Lưu được video | Cơ bản | Cache trên bộ nhớ trong, tải tiếp khi đứt mạng, kiểm tra SHA-256 | M3 |
| R5 | Lưu được lịch phát | Cơ bản | Lưu bản lịch đang dùng thành file JSON, ghi kiểu atomic | M3 |
| R6 | Mất điện thì tự bật lại (làm Home Screen mặc định) | `*` | Làm launcher HOME, nhận `BOOT_COMPLETED`, chạy foreground service | M4 |
| R7 | Server tắt hoặc mất kết nối vẫn chạy offline | `*` | Offline-first: chỉ phát từ lịch và file đã lưu, mạng chỉ dùng để cập nhật | M3 |
| R8 | Không tràn bộ nhớ | `*` | Bộ nhớ trong: giới hạn cache và dọn file thừa. RAM: chỉ một player, giải mã ảnh có thu nhỏ, kiểm tra rò rỉ | M3, M6 |
| R9 | Obfuscate (xáo trộn code) | Chung | R8 minify và shrink resources ở bản release | M7 |
| R10 | Script build tự động | Chung | `gradlew` và biến môi trường để ký app, được gọi từ script build chung của repo | M7 |

**Luồng ghép nối theo đề:**
1. Người dùng mở app, app gửi yêu cầu kết nối tới server.
2. App hiện một mã số.
3. Trang web quản trị hiện mã đó, kèm tên thiết bị, IP, Android SDK.
4. Người quản trị xác nhận có muốn kết nối hay không.
5. App nhận kết quả và chuyển sang chế độ phát.

**Chưa làm** (SmartDisplay có nhưng đề không yêu cầu): phát trang web, phát luồng HLS trực tiếp, chụp màn hình gửi về, tiến trình watchdog riêng. Làm xong R1–R10 rồi mới cân nhắc.

---

## 2. Công nghệ

| Phần | Lựa chọn | Ghi chú |
|---|---|---|
| Ngôn ngữ / IDE | Kotlin, Android Studio | Theo đề |
| Build | Gradle Kotlin DSL và version catalog (`libs.versions.toml`) | Dùng bản stable mới nhất lúc tạo project |
| SDK | `minSdk` 28 (Android 9), `targetSdk` theo yêu cầu mới nhất của Android Studio | Xem câu hỏi Q1 ở mục 9 |
| Phát media | AndroidX Media3 ExoPlayer | Video local, sau này thêm HLS nếu cần |
| Mạng | OkHttp (HTTP và WebSocket) | |
| JSON | kotlinx.serialization | Cần keep rule cho R8 |
| Bất đồng bộ | Coroutines và Flow | |
| Lưu trữ | File JSON ghi atomic, SharedPreferences, Android Keystore để mã hóa token | Chưa cần Room |
| Kiểm thử | JUnit cho logic thuần, LeakCanary ở bản debug | |

---

## 3. Kiến trúc dự kiến

Bắt đầu với **một tiến trình**, chia package rõ ràng. Khi cần thì tách watchdog ra tiến trình riêng (M6).

```
app/src/main/java/<package>/
  protocol/    Model JSON và chữ ký: giao kèo với backend, không phụ thuộc Android
  network/     ApiClient (HTTP), DeviceSocket (WebSocket)
  pairing/     Máy trạng thái ghép nối: register → hiện mã → hỏi trạng thái → paired/expired
  sync/        Tải lịch, gọi cache, kích hoạt lịch mới (có khóa mutex, không chạy trùng)
  cache/       MediaCache: tải tiếp bằng Range, kiểm tra SHA-256, dọn file, giới hạn dung lượng
  storage/     DeviceStore (prefs và token mã hóa), ScheduleStore (file JSON atomic)
  scheduler/   SchedulerEngine: logic thuần, chọn mục cần phát tại thời điểm T
  playback/    PlaybackController: giữ ExoPlayer, chuẩn bị trước mục kế tiếp
  ui/          PlayerActivity (chỉ hiển thị), PairingScreen, SetupScreen
  system/      BootReceiver, foreground service, kiosk / Device Owner
```

**Ranh giới giữa hai người** (chốt ở M0 để làm song song, mỗi bên dùng bản giả của bên kia):

```kotlin
interface ScheduleRepository {            // Dev A cài đặt, Dev B dùng
    val activeSchedule: StateFlow<ScheduleDocument?>
}
interface MediaCache {                    // Dev A cài đặt, Dev B dùng
    fun fileFor(mediaId: String): File?   // null nghĩa là chưa tải xong, bỏ qua mục này
}
```

Hướng phụ thuộc một chiều: `ui → playback → scheduler → protocol`, và `sync → network/cache/storage → protocol`. Package `scheduler` và `protocol` không import gì của Android, nên test bằng JUnit thuần được.

---

## 4. Giao kèo với Backend (làm trước khi viết code mạng)

Backend cũng đang xây lại, nên **giao thức phải được viết thành văn bản trước** (ví dụ `docs/protocol.md` ở gốc repo) và cả hai phía cùng duyệt. Nội dung tối thiểu:

| API | Mục đích | Mốc |
|---|---|---|
| `POST /api/device/register` | Gửi `device_id`, tên, model, Android SDK, phiên bản app. Nhận lại mã ghép nối | M2 |
| `GET /api/device/pairing-status` | Hỏi định kỳ: `pending`, `paired` (kèm token), hoặc `expired` | M2 |
| `GET /api/device/schedule` | Lấy bản lịch có `version`, `server_time`, `timezone`, `media[]`, `playlists[]`, `schedules[]` | M3 |
| `GET /media/{id}` | Tải file, có hỗ trợ `Range` | M3 |
| `WS /api/device/ws` | `hello`, `heartbeat`, `schedule_updated`, `command`, `ack` | M5 |

Cần chốt cùng backend:
- Cách xác thực thiết bị: token kiểu Bearer cho đơn giản, hoặc ký HMAC như SmartDisplay.
- Định dạng giờ và múi giờ. Thứ trong tuần dùng ISO (1 = thứ Hai).
- Mã lỗi khi token bị thu hồi.
- Tốt nhất có vài **ví dụ JSON mẫu** để Android dùng làm fixture test và backend dùng làm test hợp đồng.

Khi backend chưa có API, Android dùng **server giả** để chạy thử: MockWebServer của OkHttp trong test, hoặc file JSON tĩnh.

---

## 5. Phân công 2 người

Chia theo chiều dọc để ít đụng file của nhau. Điền tên thật vào bảng.

| | **Dev A**: Kết nối và dữ liệu | **Dev B**: Phát và thiết bị |
|---|---|---|
| Người | **Minh Hiền** | **Chí Thái** |
| Package | `protocol`, `network`, `pairing`, `sync`, `cache`, `storage` | `scheduler`, `playback`, `ui`, `system` |
| Yêu cầu | R1, R2, R4, R5, R7 (phần dữ liệu), R8 (bộ nhớ trong) | R3, R6, R7 (phần phát), R8 (RAM), R9 |
| Làm việc với BE | Chốt giao kèo ở mục 4 | Ít |
| Việc chung | Review PR của Dev B | Review PR của Dev A |

Mỗi PR do **người kia review**. Ai cũng phải đọc hiểu được phần của người còn lại.

---

## 6. Lộ trình

Mỗi mốc phải chạy được và có điều kiện "xong" kiểm tra được.

| Mốc | Dev A (Minh Hiền) | Dev B (Chí Thái) | Xong khi |
|---|---|---|---|
| **M0**: Khung | Tạo project, version catalog, CI build. Viết bản nháp giao kèo | Viết interface ở mục 3 và bản giả của chúng | `./gradlew assembleDebug testDebugUnitTest` chạy được trên CI, hai interface đã merge |
| **M1**: Phát offline cứng | Model `ScheduleDocument` và test parse JSON mẫu | ExoPlayer phát 2–3 video có sẵn trên máy, `SchedulerEngine` và unit test | Box phát lặp playlist từ JSON giả, không cần mạng |
| **M2**: Ghép nối | `ApiClient`, register, hỏi trạng thái ghép nối, lưu token mã hóa | Màn hình hiện mã số và các trạng thái chờ, lỗi, đã ghép nối | Mở app, admin xác nhận trên web, app chuyển sang chế độ phát |
| **M3**: Đồng bộ và offline | Tải lịch, tải media (Range, SHA-256), lưu lịch, kích hoạt lịch mới, dọn file thừa **sau** khi kích hoạt | Phát theo lịch thật, đổi playlist khi lịch đổi, bỏ qua mục chưa tải xong | Rút mạng hoặc tắt server mà box vẫn phát đúng lịch, cắm mạng lại thì tự cập nhật |
| **M4**: Tự bật lại | Foreground service giữ đồng bộ chạy nền | Launcher HOME, `BootReceiver`, chặn nút BACK, màn hình Setup có PIN | Rút điện, cắm lại thì app tự lên và phát tiếp đúng vị trí trong lịch |
| **M5**: Điều khiển từ xa `*` | WebSocket, kết nối lại có backoff, heartbeat, hàng đợi sự kiện, ack | Thực hiện lệnh: phát ngay, âm lượng, khởi động lại app | Admin bấm lệnh trên web, box làm theo trong vòng 2 giây |
| **M6**: Bền bỉ `*` | Giới hạn cache, ngưỡng dung lượng trống, xử lý khi đầy bộ nhớ | Theo dõi RAM bằng LeakCanary, xử lý crash và tự khởi động lại, chuyển mục mượt | Chạy liên tục 72 giờ trên box thật, không crash, RAM không tăng dần, đĩa không đầy |
| **M7**: Phát hành | Ký app bằng biến môi trường, tích hợp vào script build chung | R8 obfuscate, keep rule, lưu file `mapping.txt` riêng | `assembleRelease` ra APK đã obfuscate, cài lên box chạy đúng như bản debug |

---

## 7. Bài học từ SmartDisplay

Những điểm **giữ lại**:
- Offline-first: luôn phát từ dữ liệu đã lưu, mạng chỉ để cập nhật.
- Ghi file kiểu atomic (ghi ra file tạm rồi đổi tên). Tải tiếp bằng `Range` và kiểm tra hash.
- `SchedulerEngine` thuần logic: hỗ trợ khung giờ qua nửa đêm, có ưu tiên, tính vị trí trong vòng lặp theo giờ thực.
- Hiệu chỉnh lệch giờ theo `server_time`. Chỉ xóa token khi server báo rõ là đã thu hồi.

Những điểm **làm khác**:
1. Không dồn mọi thứ vào `PlayerActivity`. Activity chỉ hiển thị.
2. Chuẩn bị sẵn mục kế tiếp để chuyển cảnh không bị màn đen.
3. Chỉ dọn cache **sau** khi lịch mới đã kích hoạt, hoặc khi thật sự thiếu chỗ.
4. Không băm lại SHA-256 toàn bộ file mỗi lần đồng bộ. Lưu lại kết quả đã kiểm tra.
5. Retry đồng bộ phải loại trùng. Mọi lượt tải đi chung một hàng đợi.
6. Sự kiện chỉ xóa khỏi hàng đợi khi server đã ack.
7. Safe mode và danh sách media bị cách ly phải tự hết hạn. Phân biệt "đang buffer" với "bị treo".
8. Không ghi file heartbeat mỗi giây để tránh mòn flash. Không làm I/O hay giải mã ảnh trên main thread.
9. Màn hình Setup phải có PIN. Viết test cho `sync` và `cache`, không chỉ cho scheduler.

---

## 8. Quy ước làm việc

- Nhánh: chỉ có `main` và nhánh riêng của từng người: `MinhHien`, `ChiThai`. Mỗi người làm trên nhánh của mình, push lên, rồi mở PR vào `main`. Không push thẳng `main`. Trước khi làm tiếp, cập nhật nhánh của mình từ `main`.
- Không commit keystore, `local.properties`, token hay URL nội bộ. Ký app bằng các biến môi trường `SUPERLED_KEYSTORE_*`.
- Trước khi mở PR: `./gradlew lint testDebugUnitTest assembleDebug` phải chạy thành công.

Lệnh dự kiến (sẽ cập nhật khi có project):

```powershell
.\gradlew.bat assembleDebug
.\gradlew.bat testDebugUnitTest
.\gradlew.bat lint
.\gradlew.bat assembleRelease
```

---

## 9. Câu hỏi cần chốt

Cột "SmartDisplay đã làm" để tham khảo, không bắt buộc làm theo.

| # | Câu hỏi | SmartDisplay đã làm |
|---|---|---|
| Q1 | Box thật chạy Android bản mấy? Quyết định `minSdk` | `minSdk` 28 (Android 9), `targetSdk` 34 |
| Q2 | Có cấp quyền Device Owner cho box không? | Không bắt buộc. Có `AdminReceiver`: nếu box là Device Owner thì bật kiosk (lock task, tắt màn hình khóa và thanh trạng thái) và cho reboot từ xa. Không có thì app vẫn chạy, chỉ thiếu hai tính năng đó |
| Q3 | Xác thực thiết bị: Bearer token hay ký HMAC? | Ký HMAC hai chiều, khóa là `sha256(device_token)`. Đây chính là `token_hash` trong DB, nên lộ DB là giả được thiết bị (xem mục 7) |
| Q4 | GIF, AVI, MOV có được server chuyển sang MP4 trước không? | Video (mp4, mov, m4v, mkv, webm, avi) đều được ffmpeg chuyển sang MP4 H.264/AAC, tối đa 1080p. Nếu server không có ffmpeg thì giữ nguyên file. **Không nhận GIF**, ảnh chỉ có jpg, png, webp |
