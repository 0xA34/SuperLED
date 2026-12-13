# Android Player — LED Control

Player chạy trên Android Box hoặc Android TV, theo SRS 1.2 và [README tổng thể](../README.md). Box ghép với máy chủ `server/`, lưu lịch cùng các file đã kiểm tra SHA-256 vào bộ nhớ trong, rồi phát theo giờ. Khi mất Internet, Box vẫn phát từ phiên bản đã kích hoạt.

**Android thống nhất viết bằng Kotlin.** Bản pilot Java trong `app/src/main/java/vn/toantrung/led/*.java` do Trần Hữu Trọng viết (commit `39c2b25`). Bản này đang chạy được với máy chủ thật và có 5 ca kiểm thử Robolectric. Nhóm Android giữ nó làm bản tham chiếu, rồi **thay dần từng gói bằng Kotlin** trong cùng module. Không thêm file Java mới.

## Cấu trúc

| Đường dẫn | Nội dung | Người phụ trách |
|---|---|---|
| `build.gradle`, `settings.gradle`, `app/build.gradle` | Gradle (AGP 8.7.3), plugin Kotlin, ký release bằng biến `LED_*` | Minh Hiền |
| `app/src/main/java/vn/toantrung/led/protocol/` | Model JSON đúng theo API của `server/`, không phụ thuộc Android | Minh Hiền |
| `…/network/` | `BoxApi`: gọi HTTP và WebSocket tới máy chủ | Minh Hiền |
| `…/pairing/` | Ghép Box: lấy mã 6 số, chờ duyệt, nhận token | Minh Hiền |
| `…/sync/` | Heartbeat, manifest, tải file, khung tải, gửi lượt phát, xác nhận thông báo | Minh Hiền |
| `…/cache/`, `…/storage/` | File media đã xác minh, SQLite (phiên bản đang chạy, lượt phát), token, đồng hồ tin cậy | Minh Hiền |
| `…/scheduler/` | Chọn nội dung: thông báo → lịch → nội dung mặc định, hạn media | Chí Thái |
| `…/playback/` | Media3 ExoPlayer, chuyển video/ảnh, mở và đóng lượt phát | Chí Thái |
| `…/ui/` | Nhập địa chỉ máy chủ, màn hiện mã ghép, mẫu kiểm tra màn hình, menu kỹ thuật | Chí Thái |
| `…/system/` | Tự bật khi khởi động, làm Home mặc định | Chí Thái |
| `app/src/test/` | Kiểm thử JUnit và Robolectric, gồm 5 ca của bản pilot | Cả hai |
| `dist/LED-Player-pilot.apk` | APK pilot để cài thử (`vn.toantrung.led.pilot`) | |

**Thay Java bằng Kotlin:**

| File Java của pilot | Thay bằng | Người |
|---|---|---|
| `Link.java`: ghép, heartbeat, đồng bộ, tải, WebSocket | `pairing/`, `network/`, `sync/` | Minh Hiền |
| `LocalStore.java`: SQLite, file media, lượt phát | `storage/`, `cache/` | Minh Hiền |
| `Rules.java`: chọn lịch, hạn media, khung tải | `scheduler/`; riêng khung tải chuyển sang `sync/` | Chí Thái (khung tải: Minh Hiền) |
| `PlayerActivity.java`: phát, mẫu thử, nhập URL | `playback/`, `ui/` | Chí Thái |
| `Boot.java` | `system/` | Chí Thái |

Một file Java chỉ được xóa khi bản Kotlin thay thế đã chạy qua đúng những ca kiểm thử mà file Java đó đang có.

## Thông số chung

Các thông số này khớp với README tổng thể. Muốn đổi thì phải đổi ở cả hai nơi.

| Mục | Giá trị |
|---|---|
| Package | Release `vn.toantrung.led` (chỉ HTTPS). Debug và pilot thêm hậu tố `.pilot`, cho phép HTTP trong LAN |
| SDK | `minSdk` 27 (Android 8.1), `compileSdk` và `targetSdk` 35, Build Tools 35, JDK 17 |
| Thư viện | Kotlin, coroutines, kotlinx.serialization, OkHttp, Media3, SQLite |
| Ký release | `LED_KEYSTORE` (đường dẫn tuyệt đối), `LED_KEY_ALIAS`, `LED_STORE_PASSWORD`, `LED_KEY_PASSWORD` |
| Build toàn hệ thống | `./build_all.sh` ở thư mục gốc chạy `:app:testDebugUnitTest :app:assembleRelease` (R8), rồi chép APK vào `dist/` |

## Hành vi Box cần đạt

Đánh mã theo ca nghiệm thu trong [NGHIEM-THU.md](../NGHIEM-THU.md).

1. **Kết nối:** người dùng nhập địa chỉ máy chủ trên Box, ví dụ `http://192.168.1.20:8879` cho pilot trong LAN, hoặc tên miền HTTPS cho bản release. Đổi máy chủ từ menu kỹ thuật thì phải ghép lại.
2. **Ghép (NT-03):** Box gửi tên, IP, SDK, mã phần cứng và kích thước màn hình, rồi nhận mã 6 số. Mã có hiệu lực 5 phút và chỉ dùng một lần. Người quản trị đối chiếu thông tin trong **Thiết bị → Ghép thiết bị**. Token chỉ được cấp một lần.
3. **Heartbeat (NT-04, NT-07):** Box gửi heartbeat mỗi 15 giây và lấy giờ máy chủ để làm đồng hồ tin cậy. Máy chủ đánh dấu Box Offline sau khoảng 33 giây không nhận được heartbeat.
4. **Phiên bản (NT-01):** Box tải từng file vào tệp tạm, kiểm tra kích thước và SHA-256, rồi đổi tên. Chỉ khi đủ file mới kích hoạt phiên bản mới, trong một giao dịch SQLite. Phiên bản không bao giờ bị lùi. Tải lỗi hoặc thiếu chỗ thì giữ nguyên bản đang chạy.
5. **Chọn nội dung (NT-02, NT-10, NT-11):**
   - Thông báo còn hạn được phát trước nhất. Sau đó là lịch, rồi đến nội dung mặc định.
   - Cùng mức ưu tiên thì lịch riêng của Box thắng lịch đơn vị.
   - Lịch xuyên đêm (ví dụ 22:00–02:00) tính theo thứ của tối hôm bắt đầu.
   - Media hết hạn bị bỏ đúng thời điểm.
   - Nếu không có đồng hồ tin cậy, Box về màn chờ.
6. **Lượt phát (NT-09):** mỗi lượt được ghi vào SQLite ngay khi bắt đầu. Nếu mất điện giữa chừng, lượt đó thành *chưa xác định* (`unknown`). Box chỉ xóa lượt phát sau khi máy chủ xác nhận đã nhận.
7. **Khung tải (NT-13):** Box chỉ tải trong khung giờ của đơn vị. Máy chủ giới hạn băng thông theo kbps.
8. **Mẫu kiểm tra (NT-08):** nhấn OK/Menu trên remote hoặc nhấn giữ màn hình để mở. Có nền đỏ, lục, lam và lưới có vòng tròn cùng số ở bốn góc. Mẫu được vẽ theo vùng LED đã cấu hình và tự thoát sau 60 giây.
9. **Thu hồi (NT-04):** khi API `/api/box/*` trả 401, Box xóa token và dữ liệu, rồi quay về màn ghép.
10. **Tự chạy:** app làm Home mặc định và tự mở khi Box khởi động xong.

## Giao kèo với máy chủ

Lấy theo `server/devices.go`, `server/ops.go`, `server/plans.go` và `server/media.go` trên `main`.

Lưu ý định dạng:
- Tên trường JSON viết hoa đúng như struct Go, vì server không khai báo tag JSON.
- Khi lỗi, server trả `{"error": "…"}`.

**Ghép thiết bị** (không cần token):

| API | Gửi | Nhận |
|---|---|---|
| `POST /api/pair/start` | `{Name, IP, SDK, Hardware, Size}` | `{Code, Proof, Expires}`. Giới hạn 15 lần mỗi phút cho mỗi IP |
| `POST /api/pair/poll` | `{Code, Proof}` | `{pending: true}` khi chờ duyệt, hoặc `{id, token}`. Trả 410 khi mã đã dùng hoặc hết hạn |
| `GET /api/pair/ws` | Gửi Meta ngay khi mở kết nối | Nhận `{Code, Proof, Expires}`, sau đó `{id, token}` |

**Box đã ghép** (header `Authorization: Bearer <token>`; 401 nghĩa là đã bị thu hồi):

| API | Gửi | Nhận |
|---|---|---|
| `POST /api/box/beat` | `{Active, Received, Free, Playing, State, Error}` | `{now}`: giờ máy chủ, tính bằng mili giây |
| `GET /api/box/manifest` | | `{Version, Config, Plan{Lists, Slots, Fallback}, Files{id: File}}` |
| `GET /api/box/file/{id}` | | File `video/mp4` hoặc `image/png` có `Content-Length`. Kết nối bị cắt khi khung tải đóng |
| `GET /api/box/notice` | | `{}`, hoặc `{id, until, file}` |
| `POST /api/box/notice` | `{ID, State}`, với `State` là `received`, `playing` hoặc `ended` | |
| `POST /api/box/events` | Tối đa 250 lượt: `[{ID, Media, Campaign, Version, Started, Played, Outcome}]` | Server bỏ qua lượt gửi trùng |
| `GET /api/box/ws` | | Nhận `{version, notice}` mỗi khi có thay đổi, kèm ping 3 giây một lần |

Một `File` gồm `{ID, Name, Kind, SHA, Tag, Bytes, ValidFrom, ValidUntil, Seconds}`. Server chuyển GIF, MOV, AVI sang MP4 và ảnh sang PNG, nên Box chỉ cần phát hai loại này.

**Cần đề nghị backend:** hỗ trợ `Range` cho `/api/box/file/{id}`. Hiện tại, nếu đứt kết nối hoặc khung tải đóng giữa chừng, Box phải tải lại file từ đầu.

## Ranh giới giữa hai người

Minh Hiền cài đặt các interface dưới đây, Chí Thái dùng chúng. Chốt ở M0 để hai người làm song song được, mỗi bên dùng bản giả của bên kia khi viết test.

```kotlin
interface ManifestSource {                  // phiên bản đang chạy và thông báo hiện tại
    val active: StateFlow<Manifest?>
    val notice: StateFlow<Notice?>
}
interface MediaFiles {                      // null nghĩa là file chưa sẵn sàng, bỏ qua mục đó
    fun fileFor(entry: FileEntry): File?
}
interface TrustedClock {                    // null nghĩa là chưa có giờ tin cậy, Box về màn chờ
    fun nowMs(): Long?
}
interface PlayLog {                         // ghi lượt phát; phần gửi lên server do sync/ lo
    fun open(event: PlayEvent)
    fun close(id: String, playedMs: Long, outcome: Outcome)
    fun noticeState(noticeId: String, state: NoticeState)
}
```

Hướng phụ thuộc chỉ đi một chiều: `ui → playback → scheduler → protocol`, và `sync → network/cache/storage → protocol`. Hai gói `protocol` và `scheduler` không dùng API của Android, nên test được bằng JUnit thuần.

## Phân công

| | **Minh Hiền**: kết nối và dữ liệu | **Chí Thái**: phát và thiết bị |
|---|---|---|
| Gói | `protocol`, `network`, `pairing`, `sync`, `cache`, `storage` | `scheduler`, `playback`, `ui`, `system` |
| Yêu cầu của đề | Kết nối backend, điều khiển từ xa, lưu video, lưu lịch, offline (phần dữ liệu), không đầy bộ nhớ trong, script build | Phát theo lịch, tự bật khi mất điện và làm Home, offline (phần phát), RAM, obfuscate |
| Ca nghiệm thu | NT-01, NT-03, NT-04, NT-07, NT-09 (gửi), NT-11 (nhận và xác nhận), NT-13 | NT-02, NT-05, NT-08, NT-09 (ghi), NT-10, NT-11 (phát) |

Mỗi PR do người còn lại review.

## Lộ trình

| Mốc | Minh Hiền | Chí Thái | Xong khi |
|---|---|---|---|
| **M0**: Kotlin vào module | Thêm plugin Kotlin và các gói `protocol`, `network`. Viết interface ranh giới | Tạo gói `scheduler` và port `Rules` sang Kotlin cùng test | `:app:testDebugUnitTest` qua cả test Java cũ lẫn test Kotlin mới |
| **M1**: Ghép | `pairing/`: lấy mã, chờ duyệt, lưu token, xử lý 410 và 429 | `ui/`: nhập URL, hiện mã cùng tên, IP, SDK | Ghép được với máy chủ thật chạy bằng `Start-Windows.ps1 -Lan` |
| **M2**: Phiên bản và file | `cache/`, `storage/`: tải, kiểm tra SHA-256, kích hoạt bằng giao dịch SQLite, không lùi phiên bản | `playback/`: phát từ `ManifestSource` và `MediaFiles` | Qua NT-01 trên máy thật |
| **M3**: Đồng bộ và sự kiện | `sync/`: heartbeat, đồng hồ tin cậy, WebSocket, lượt phát, xác nhận thông báo, khung tải | Ghi lượt phát, phát thông báo | Qua NT-04, NT-09, NT-11, NT-13 |
| **M4**: Bỏ Java | Xóa `Link.java`, `LocalStore.java` | Xóa `PlayerActivity.java`, `Rules.java`, `Boot.java` | Không còn file `.java` trong `app/src/main` |
| **M5**: Thiết bị thật | Thử đầy bộ nhớ, mất mạng lâu | Home, tự bật, chuyển cảnh mượt, RAM ổn định | Ghi đủ bảng "Ghi tại điểm lắp" trong NGHIEM-THU.md |
| **M6**: Phát hành | Ký bằng biến `LED_*`, chạy `build_all.sh` | R8 và keep rule cho kotlinx.serialization | APK release đã ký, cài lên Box chạy đúng như bản debug |

## Chạy thử

1. Chạy máy chủ theo README tổng thể: `.\Start-Windows.ps1 -Lan`, rồi mở `http://localhost:8879`.
2. Build và cài bản debug (`vn.toantrung.led.pilot`):

   ```powershell
   cd android
   .\gradlew.bat :app:testDebugUnitTest
   .\gradlew.bat :app:assembleDebug
   adb install -r app\build\outputs\apk\debug\app-debug.apk
   ```

3. Trên Box, nhập `http://<IPv4 của máy tính>:8879`. Trên web, vào **Thiết bị → Ghép thiết bị** và nhập mã 6 số đang hiện trên Box.

## Quy ước

- Chỉ có các nhánh `main`, `MinhHien`, `ChiThai`. Mỗi người làm trên nhánh của mình. Trước khi làm tiếp, cập nhật nhánh của mình từ `main`. Merge vào `main` qua PR. Không push thẳng `main`.
- Code mới viết bằng Kotlin, đặt trong gói `vn.toantrung.led.*` theo bảng ở mục Cấu trúc.
- Không commit keystore, `local.properties`, `.env` hay token.
- Trước khi mở PR, chạy `.\gradlew.bat :app:testDebugUnitTest` và lệnh phải thành công.

## Câu hỏi còn mở

- README tổng thể đang ghi "Mã Java". Cần báo Trọng đổi thành Kotlin sau khi nhóm thống nhất.
- Backend có thêm hỗ trợ `Range` cho tải file không?
- Box thật có được cấp quyền Device Owner không? Quyền này cần để khóa kiosk và reboot từ xa.
