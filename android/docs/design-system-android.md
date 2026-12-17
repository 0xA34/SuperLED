# Android Player · Thiết kế cho Box và màn LED

**Đã duyệt và triển khai • 17/12/2026 • Android Player**

Người lắp đặt cần đọc được mã ghép ngay khi nhìn lên tấm LED. Khi màn hình trống, họ cần biết vì sao và Box sẽ làm gì tiếp theo. Khi phát, toàn bộ diện tích dành cho nội dung. Đây là thứ tự ưu tiên khi thiếu chỗ.

## 1. Hành vi đã xác minh

Đọc README gốc và Android, hai manifest, cấu hình Gradle, PlayerActivity, BootReceiver, toàn bộ ui, res và ba lớp kiểm thử UI. README gốc còn nói Java. Player hiện dùng Kotlin 2.0.21, XML Views, theme hệ thống Material.NoActionBar.Fullscreen, AGP 8.7.3, SDK 28–35, Media3, OkHttp, coroutines và serialization. Có 97 string và 4 plurals. Ba tệp Java cũ nằm ngoài phạm vi.

Manifest khai báo một Activity, Leanback và cảm ứng tùy chọn, launcher TV, banner và Home. BootReceiver thử mở sau khởi động nếu chưa là Home. Android 10+ có thể chặn mở từ nền. Giữ nguyên quyền, HTTPS release và ngoại lệ HTTP pilot.

### Sơ đồ hiển thị

```text
PlayerActivity.onCreate → thiếu máy chủ → Setup bắt buộc
PlayerActivity.evaluate mỗi 500 ms
  ├─ đang thử mẫu → giữ mẫu đến khi thoát hoặc đủ 60 giây
  └─ Scheduler → BoxPlayer → BoxStatus → PlayerScreens.render
       ├─ chưa ghép                         → Pairing
       ├─ đã ghép và playingCount > 0       → Video / ảnh
       └─ đã ghép và không có mục đang phát → Idle
INFO hoặc chạm → Info 15 giây trên một trong ba trạng thái
Công cụ → Info / mẫu / đổi máy chủ / chọn Home / tiếp tục
```

Setup là lớp riêng, có thể che Pairing. Khi đổi máy chủ, kiểm tra URL rồi xác nhận nếu địa chỉ hợp lệ đã chuẩn hóa khác địa chỉ cũ. Giữ nguyên thông báo mất lịch và ghép nối. Khi mất ghép, quy tắc ưu tiên Pairing. Khi đang phát ngoại tuyến, không tự hiện lỗi hay huy hiệu.

- **Ghép** ưu tiên lỗi → mã chưa hợp lệ → hết hạn → chờ duyệt. Chỉ hiện mã khi đủ sáu chữ số, còn hạn trong 5 phút và không lỗi. Giữ số 0 đầu, nhóm 3 + 3 và làm tròn giây lên.
- **Chờ** ưu tiên NO_CLOCK. Nếu chưa kích hoạt hoặc đang nhận bản mới hơn, xét DOWNLOADING, WINDOW, ERROR rồi LOADING khi chưa có bản. Sau đó xét NO_SCHEDULE (v0), EMPTY_SCHEDULE, UNPLAYABLE, NOTHING_NOW. Lỗi mạng khi lịch hiện hành vẫn hợp lệ không thay lý do. Đồng hồ dùng giờ máy khi chưa có giờ tin cậy, độc lập với quyết định phát.
- **Kết nối** dùng ngưỡng hiện tại của ScreenRules là dưới 40 giây. Không nhập ngưỡng Web vào Box. Info cho biết mục đang phát và vị trí trong danh sách. BoxStatus không cung cấp tổng lượt phát lịch sử.

| Thao tác hiện tại | Kết quả phải giữ |
|---|---|
| OK ở giữa D-pad, Enter hoặc Menu ngoài Setup | Mở công cụ trực tiếp. Chọn Thông tin thiết bị nếu remote thiếu INFO |
| INFO hoặc chạm video, nội dung ghép, chờ | Bật/tắt Info. Chạm chính bảng để đóng |
| Nhấn giữ video hoặc nội dung ghép, chờ | Mở công cụ. Bản hiện tại không gắn nhấn giữ cho chính bảng Info |
| Back | Đóng dialog theo hệ thống, thoát mẫu, xử lý Setup hoặc ẩn Info theo ngữ cảnh. Nếu không có lớp nào, mở công cụ |
| Setup | Focus URL và mở bàn phím. Go, Done, Enter hoặc Kết nối gửi URL. Back không bỏ qua lần đầu. Đổi máy chủ cho phép hủy |
| Trong mẫu | Chạm, Back hoặc phím được Activity nhận đủ nhấn–nhả để thoát. Hết 60 giây tự trở về đánh giá lịch |

### Hợp đồng kiểm thử

PlayerScreensTest (10 ca, Robolectric API 28) truy cập trực tiếp các ID sau. Giữ cả loại View và giá trị thật trên màn hình, không dùng bản sao ẩn.

| Nhóm | ID | Điều kiện |
|---|---|---|
| Ghép | pairing_root, pairing_code, pairing_countdown, pairing_status, pairing_details | Hiện/ẩn, tắt highlight mặc định, “042 917”, “Mã còn hiệu lực 4:32”, “––– –––”, xin mã, chờ duyệt, hết hạn, lỗi, tên, IP, URL |
| Chờ | idle_root, idle_content, idle_title, idle_detail, idle_status | Phân biệt chưa phát hành, trống, ngoài giờ. Giữ nguyên câu kết nối, phiên bản, tiền tố chi tiết và alpha |
| Info | info_text | TextView giữ cụm nhãn và giá trị cách hai khoảng trắng, lịch đang chạy/đang nhận, tệp, vị trí, nguồn, mã Box, Tự bật |
| Setup | setup_url, setup_cancel, setup_connect, setup_error | EditText, callback, lỗi, trạng thái hủy và Back |

ScreenRulesTest (16 ca) kiểm tra quyết định, thời hạn, kết nối và định dạng. ServerUrlTest (3 ca) kiểm tra URL. Không đổi ID khác, chuỗi đã kiểm, hàm nghiệp vụ hoặc test.

## 2. Web Admin làm chuẩn thị giác

Đối chiếu thủ công tokens.css, vi.ts và các phần common, pairing, devices, releases, LoginPage, Sidenav, DashboardPage, PairingWizard, StatusBadge, nền tảng icon và favicon. Phân tích từ mã nguồn, chưa xác nhận bằng ảnh chụp. Đăng nhập tách nhận diện và biểu mẫu. Tổng quan dùng lưới chỉ số, nhóm chi tiết bên dưới. Ghép chia theo nhiệm vụ, dùng nhãn nhỏ và giá trị đậm. Trên TV, chỉ giữ một nhiệm vụ chính mỗi màn.

**Độc lập hoàn toàn.** Android tự khai báo giá trị trong res, tự vẽ vector và tự soạn chuỗi tiếng Việt. Không chép tệp, trích đường SVG, chuyển đổi WOFF2 của Web, liên kết thư mục hay sinh tài nguyên từ frontend. Font lấy riêng từ bản phát hành gốc Be Vietnam Pro có giấy phép phân phối phù hợp, đóng gói TTF và giấy phép trong Android, kiểm tra đủ dấu trước khi dùng. Không tải lúc chạy. Khi tách kho, chỉ cần Android và công cụ build hiện có.

Tên Web là **LED Center**. Theo yêu cầu cập nhật, Android dùng dấu hiệu màn hình viền sáng và chân đế, có tam giác phát màu cam lấy từ brand_primary. Giữ tên TOÀN TRUNG và LED CONTROL PLAYER hiện có trên Box. Dùng “Ghép thiết bị”, “Mã ghép 6 số”, “Đối chiếu thông số”, “Lịch phát”, “Trực tuyến”, “Mất kết nối” đúng ngữ cảnh. “Chờ thiết bị xác nhận” là góc nhìn quản trị. Trên Box giữ “Đang chờ quản trị viên xác nhận trên web…”.

## 3. Hạn chế hiện tại

| Vấn đề | Bằng chứng | Mức độ |
|---|---|---|
| Khó đọc xa | ui_idle dùng đồng hồ mảnh 72sp, lý do 24sp, chi tiết 16sp. Info 14sp, gợi ý 12sp | Cao |
| Tương phản | Trắng trên đỏ #E53935 khoảng 4,23∶1. Tiêu đề đỏ trên thẻ #1B263B khoảng 3,58∶1. Hint #80B0BEC5 trên nền màn khoảng 3,3∶1 | Cao |
| Focus remote | LedButton và LedDialog dựa vào theme hệ thống. ScrollView tắt highlight nhưng không đặt focusable=false rõ ràng. touch() tắt focus trên nội dung | Cao |
| Overscan và tràn | Info cách mép 16dp, tối đa 640dp, 11 dòng trước khi xuống hàng. Ghép chia đôi mọi màn ngang, mã cao cố định 128dp | Cao |
| Trạng thái | pairing_progress luôn có mặt kể cả lỗi. idle_dot chưa phân biệt bằng hình. Gợi ý chờ ưu tiên chạm | Vừa |
| Giá trị rải rác | 85 lần ghi số dp/sp trong layout, 12 mã màu trong drawable. fitIdle và fitForm gắn cỡ trực tiếp. rows dùng dấu gạch và khoảng cách, idle ghép dấu phân cách trong Kotlin | Vừa |

Số liệu tĩnh lấy bằng rg -o với mẫu [0-9]+(dp|sp) và #[A-F0-9]{6,8} trên hai thư mục tương ứng. Tỷ lệ tính từ màu sRGB danh định, chưa đo phần cứng.

## 4. Hệ thiết kế

### Màu tối cố định

Tên Web bỏ tiền tố `--`. Mỗi giá trị là một màu gốc Android trong colors.xml, các vai trò bên phải tham chiếu qua alias. Dùng #AARRGGBB khi có alpha, làm tròn tới byte gần nhất. Không bật giao diện sáng theo hệ thống, tránh mảng sáng lớn trên LED.

| Web | Giá trị Android | Vai trò Android |
|---|---|---|
| bg | #0B0E13 | screen_background |
| surface | #11151C | card_background, info_panel_background đặc |
| surface-2 | #161B24 | dialog_background |
| surface-3 | #1C232E | row_focused |
| surface-inset | #0D1117 | input_background |
| border / border-strong | #222B38 / #334053 | divider / panel_outline trang trí |
| text / text-2 / text-3 | #E9EEF5 / #A9B4C4 / #7A879B | text_primary / text_secondary / input_outline |
| accent / accent-hover / accent-press | #FF8A3C / #FF9E5E / #F07A2C | brand_primary / action_hover / action_pressed |
| accent-ink / accent-text | #1D0E04 / #FFB27D | on_primary / text_accent |
| accent-soft / accent-line | #21FF8A3C / #61FF8A3C | action_soft / accent_divider |
| scrim / selection | #AD040609 / #52FF8A3C | dialog_scrim / input_selection |
| Riêng Player | #000000 | led_black, giữ nền video và cửa sổ khi khởi động |

Mỗi hàng sau ánh xạ lần lượt từ tên Web, hậu tố -bg, -line và -fg sang status_&lt;tên&gt;, _bg, _line, _fg. status_error tham chiếu status_danger_fg cho thông báo. Viền mờ chỉ trang trí.

| Tên | Biểu tượng | Nền | Viền | Chữ | Hình và ý nghĩa |
|---|---|---|---|---|---|
| ok | #3ECF8E | #1F3ECF8E | #613ECF8E | #7CE4B5 | Sóng mạng hoặc dấu kiểm, trực tuyến hoặc đã cập nhật |
| warn | #F3B83F | #1FF3B83F | #61F3B83F | #F7CD78 | Đồng hồ, chờ duyệt hoặc chờ khung tải |
| danger | #FF6464 | #1FFF6464 | #66FF6464 | #FF9494 | Dấu chấm than trong vòng tròn, lỗi, mã hết hạn hoặc không phát được |
| info | #64A9FF | #1F64A9FF | #6164A9FF | #94C2FF | Tải xuống hoặc đồng bộ, xin mã, đồng bộ giờ, tải lịch hoặc nội dung |
| idle | #8D99AC | #1F8D99AC | #578D99AC | #AAB5C6 | Sóng gạch chéo khi mất liên lạc, lịch trống khi chưa có nội dung |

Phân biệt trạng thái kết nối và lý do chờ. Không suy ra lỗi từ việc chưa có lịch. Màu amber dành cho nhận diện, hành động chính và focus. Bỏ bg-grid để tránh nhiễu. Không dùng đỏ cho thương hiệu.

| Cặp kiểm tra danh định | Tỷ lệ |
|---|---|
| text trên bg | 16,58∶1 |
| text-2 trên surface | 8,72∶1 |
| accent-ink trên accent | 8,02∶1 |
| accent trên surface-3 | 6,74∶1 |
| danger-fg trên surface | 8,64∶1 |

Mục tiêu AA ≥4,5∶1 cho chữ và ≥3∶1 cho biên điều khiển, focus và hình có nghĩa. text-3 trên surface-3 chỉ đạt 4,34∶1 nên dùng text-2 cho chữ phụ và hint. Kiểm lại sau khi pha alpha. Khi Info mở, chỉ lớp phía sau bị mờ.

### Chữ và hình học

Be Vietnam Pro dùng bốn trọng lượng 400/500/600/700. Ưu tiên 500 trở lên cho thông tin ở xa. Đặt số tabular bằng tnum cho mã, giờ, phiên bản và đếm ngược. Kiểm tra độ rộng chữ số trong font thực, dành chiều rộng cố định cho bộ đếm nếu thiếu tính năng. Không giãn chữ tiếng Việt quá mức. Giữ khoảng trên dưới cho dấu.

| Web ở gốc 16px | Style Android | Cỡ TV / độ đậm | Ứng dụng |
|---|---|---|---|
| text-2xs 11, xs 12 | Label, Hint | 18sp/600, 18sp/400 | Nhãn nhóm, gợi ý phụ |
| text-sm 13 | Data | 20sp/500 | Chi tiết kỹ thuật, Info |
| text-md 14 | Body | 24sp/500 | Mô tả chính và địa chỉ |
| text-lg 16 | Action | 24sp/600 | Nút, menu và trạng thái chính |
| text-xl 19 | Section | 28sp/600 | Tên sản phẩm, tiêu đề bảng |
| text-2xl 24 | Title | 36sp/700 | Tiêu đề biểu mẫu, đồng hồ phụ |
| text-3xl 30 | Reason | 48sp/700 | Lý do chờ, hạ đến 32sp khi hẹp |
| Riêng TV | PairCode | 96sp/700, tối đa 120sp, tối thiểu 40sp, bước 2sp | Một dòng lớn nhất, đo cả placeholder |
| leading-tight / normal | line_title / line_body | 1,25 / 1,5 lần cỡ chữ | Ưu tiên font metrics nếu dấu cần thêm chỗ |

Ở 1080p giữ thân bài chính ít nhất 24sp trên TV thông thường. Khi màn thấp, giảm khoảng trống và đổi vị trí trước. Mức phụ compact 16sp cho nhãn, 18sp cho dữ liệu, 20sp cho mô tả trên màn dev nhỏ. Giữ cỡ hệ thống, đo lại theo chiều rộng và chiều cao thực tế.

| Web | Token Android và giá trị | Quy tắc |
|---|---|---|
| sp-1/2/3/4/5/6/8/10/12 | space_1/2/3/4/5/6/8/10/12 = 4/8/12/16/20/24/32/40/48dp | 8 giữa icon và nhãn, 12 giữa hàng, 24 trong thẻ, 32 giữa cột, 48 giữa nhóm lớn |
| r-xs/sm/md/lg | radius_xs/sm/md/lg = 3/4/6/10dp | Chi tiết, huy hiệu, nút và ô nhập, bảng và dialog. Bỏ r-full |
| border và ring | stroke_divider 1dp, stroke_control 2dp, focus_gap 2dp, focus_width 4dp | Tăng vành ngoài amber cho khoảng nhìn xa, khe tối ngăn dính nút |
| shadow-sm/md/pop | elevation_flat 0dp | Phân lớp bằng nền đặc, viền và scrim. Không blur hoặc bóng động |
| z-overlay/modal | Thứ tự View và cửa sổ dialog | Giữ trật tự PlayerActivity, không thêm lớp thường trực |
| Riêng TV | control_min 56dp, compact_min 48dp, form_max 640dp | Vùng bấm, hàng menu và độ rộng đọc URL. Bỏ kích thước thanh điều hướng Web |
| Icon Web 16px | icon_status 24dp, icon_action 32dp, brand_size 64dp, brand_compact 40dp | Icon trạng thái tự vẽ trên viewport 24, nét 1,75, đầu và góc tròn. Logo màn hình có nút phát dùng hình học riêng. Cụm logo và tên công ty căn giữa |

### Thành phần và thao tác

- **Header** dùng chung ui_brand cho Setup và Pairing, tái sử dụng style ở Idle để giữ ID. Launcher thường, tròn và đơn sắc dùng cùng hình màn hình có nút phát, giữ khung adaptive 108dp và vùng giữa 66dp. Banner TV giữ 320×180dp, dấu hiệu giữa nền tối.
- **Nút** chính nền amber chữ tối, phụ nền surface-2 chữ sáng. Khi focus, hiện khe tối và vành đặc trong khoảng đệm dành sẵn. Hàng đang chọn đổi cả nền và viền. Nhấn dùng accent-press, nhả trả về focus. Không phóng to hoặc làm dịch nội dung.
- **URL** nền inset, nhãn cố định, viền input_outline. Khi lỗi giữ vành focus và thêm biểu tượng lỗi cùng thông báo dưới ô. URL dài cuộn ngang theo con trỏ. Xuống từ URL tới Kết nối, trái tới Hủy nếu có, phải trở lại, lên về URL. Không giữ focus ở nút ẩn. Hộp xác nhận mặc định chọn Giữ lại.
- **Mã ghép** giữ một TextView, số sáng trên nền tối, khoảng trắng giữa hai nhóm. Không chia thành sáu ô nhập. Hàng đếm ngược ngay dưới. Giữ không gian khi mã biến mất. Không xoay tiến trình liên tục khi chờ hay lỗi.
- **Thẻ và hàng** mỗi nhóm tối đa một nền. Nhãn phụ, giá trị đậm vừa. Dùng chung cách định dạng Spannable cho pairing_details và info_text, tách nhóm bằng khoảng cách dòng. Giữ nguyên văn bản kiểm thử kể cả khoảng trắng. URL, tên tệp, lỗi dài được xuống dòng.
- **Huy hiệu** luôn có hình và nhãn. Tái sử dụng vị trí idle_dot cho hình kết nối. Chỉ đổi hình khi trạng thái đổi. Không dùng chấm đơn độc.
- **Dialog** dùng AlertDialog hệ thống và LedDialog. Lên/xuống qua từng thao tác, OK chọn, Back đóng, tiêu đề nhóm không nhận focus. Giữ mục đang chọn hiển thị trong danh sách gốc khi chiều cao hạn chế.
- **Chuyển động** dur-1 → motion_fast 120ms, dur-2 → motion_enter 180ms, ease → (0,2 / 0 / 0 / 1). Focus tức thời. Chỉ chuyển nhẹ nội dung khi đổi trạng thái, không lặp ở mỗi lần render hoặc mỗi giây. Tắt hoàn toàn khi ValueAnimator.areAnimatorsEnabled() trả false. Nền luôn đặc, vào PLAYING ẩn ngay, không chuyển động trên video hoặc mẫu.

### Bố cục đã duyệt

**Setup** đặt biểu mẫu giữa vùng an toàn, căn trái nhãn, URL, lỗi và ví dụ. Thương hiệu nhỏ phía trên. Hàng hành động cuối có Hủy khi đổi máy chủ và Kết nối bên phải. Màn thấp đặt hướng dẫn bên trái, trường và thao tác bên phải. Giữ adjustPan, kiểm tra khi bàn phím mở.

**Pairing** ưu tiên nhìn thấy mã và hạn cùng lúc. Trên màn ngang dành khoảng 56% bề rộng hữu dụng sau khi trừ khe cho mã. Chuyển sang xếp dọc nếu hai cột không đủ chỗ. Không đưa dữ liệu kỹ thuật lên trước mã.

```text
▦ TOÀN TRUNG    LED CONTROL PLAYER

Ghép thiết bị                         Đối chiếu thông số
                                      Tên thiết bị      …
       042 917                        IP nội bộ         …
                                      Android SDK       …
Mã còn hiệu lực 4:32                  Độ phân giải      …
◷ Đang chờ quản trị viên              Máy chủ           …
  xác nhận trên web…
                                      Hướng dẫn ghép trên Web
OK / Menu   Công cụ                   INFO   Thông tin thiết bị
```

Khi xin mã dùng đồng hồ cát và placeholder. Chờ duyệt dùng đồng hồ. Hết hạn hoặc lỗi ẩn số và đếm ngược ngay, hiện nhãn tương ứng. Không có nút lấy lại mã giả. Gợi ý Web theo thứ tự Ghép thiết bị → Đối chiếu mã → Chọn đơn vị và xác nhận.

**Idle** giữ kết nối và phiên bản ở vùng trên. Chính giữa là biểu tượng, lý do lớn nhất và câu giải thích ngay dưới. Ngày giờ nằm ở vùng phụ, gợi ý remote ở cuối. Không khung lồng, không mảng sáng lớn. Khi thấp, dùng logo gọn 40dp, vẫn hiện tên công ty và chuyển giờ sang bên cạnh lý do. Không tự làm tối sau một khoảng thời gian mới.

**Info** bảng đặc ở góc trên phía đầu dòng trong vùng an toàn, vừa nội dung. Nhóm 1 gồm kết nối, đồng bộ, lịch, đang phát. Nhóm 2 gồm thiết bị, máy chủ, mã Box và giờ máy chủ. Nhóm 3 gồm dung lượng, tự bật và phiên bản app. Giữ một info_text có thể dùng Layout của TextView để vẽ các dải dòng liên tiếp thành nhiều cột khi thấp, đo theo nội dung và ngắt tại ranh giới hàng. Không tạo bản sao hay rút ngắn dữ liệu kiểm thử. Tự ẩn 15 giây. Chỉ idle_content và pairing_content về alpha 0,3 trong lúc mở, root giữ 1. Video không đổi.

**Công cụ** một danh sách, không thêm cấp. Thứ tự Thông tin thiết bị → Tiếp tục phát → Mẫu đỏ → Mẫu lục → Mẫu lam → Lưới, vòng tròn và bốn góc → Đặt làm màn hình chính → Địa chỉ máy chủ. Focus đầu ở Thông tin thiết bị để OK hai lần xem được Info, tránh vô tình bật mẫu đỏ. Giữ đúng callback từng mục.

**Hiệu chuẩn và phát** giữ nguyên TestPattern, RGB thuần, lưới, vòng tròn, số 1–4, vùng cắt X/Y/W/H theo Config và hẹn giờ. Không áp padding hay màu giao diện lên canvas này hoặc PlayerView. Không thêm giao diện vào luồng phát.

### Vùng an toàn và kiểm chứng sau duyệt

Đo lại khi root đổi kích thước, kể cả khi Activity không tạo lại. Lề mỗi cạnh bằng ít nhất 5% trục tương ứng, làm tròn lên theo pixel, lấy giá trị lớn hơn nếu có inset hệ thống. Giữ cả vòng focus bên trong. Bảng tính theo cửa sổ toàn màn hình, chưa trừ inset khác. Kích cỡ chữ dùng sp và khoảng cách dùng dp, không suy mật độ từ độ phân giải.

| Cửa sổ px | Lề ngang / dọc px | Vùng còn lại px | Kiểm tra ưu tiên |
|---|---|---|---|
| 1920×1080 | 96 / 54 | 1728×972 | Hai cột, mã lớn, lý do rõ, Info đủ 11 hàng |
| 1280×720 | 64 / 36 | 1152×648 | Giảm khoảng cách trước khi giảm chữ, kiểm tra dòng cuối |
| 3840×2160 | 192 / 108 | 3456×1944 | Giới hạn chiều dài dòng, kiểm tra nhiều mật độ |
| 1080×1920 | 54 / 96 | 972×1728 | Xếp mã trước chi tiết, giữ thứ tự đọc |
| 1920×360 | 96 / 18 | 1728×324 | Ghép chia ba vùng mã, thông số, hướng dẫn. Info chia theo nhóm ngang |
| 360×640 | 18 / 32 | 324×576 | Màn dev, thử cả xoay ngang, URL dài và bàn phím |

Giữ ScreenRules.sideBySide và compact (chiều cao dưới 520dp) làm tín hiệu ban đầu. Đo nội dung trước khi chốt số cột. Chỉ cuộn khi cần trong ScrollView compact có sẵn và danh sách công cụ hệ thống. Root ghép/chờ không giành OK/Menu. Kiểm tra phím mũi tên khi nội dung dài. Với Info cực thấp và dữ liệu dài bất thường, cần kiểm chứng khả năng vừa khung trước khi chấp nhận, không tự cắt chữ hoặc thêm trang. Vùng cửa sổ Android có thể khác vùng LED vật lý đã cắt. Không tự thay đổi ánh xạ Config.

### Mốc kiểm thử và giới hạn

- Gradle 8.9 trên Windows, chạy `gradlew.bat :app:testDebugUnitTest`. Lần đầu bị chặn mạng. Khi dùng JBR 25 của Android Studio có 95 ca lỗi, nhiều lỗi ClassReader. Chuyển JAVA_HOME riêng cho tiến trình sang JBR 21.0.13.1 có sẵn, **BUILD SUCCESSFUL** trong 1 phút 15 giây. Không đổi Gradle hay JDK toàn máy.
- Mã nguồn có 175 khai báo @Test, trong đó 29 thuộc ui. Đây là số khai báo, chưa đối chiếu số thực thi từ báo cáo trong app/build theo giới hạn phạm vi.
- Danh sách kiểm tra sau duyệt gồm tất cả trạng thái ghép và chín lý do chờ, Info trên cả ba nền, Back và phím nhả sau Enter, bàn phím, focus dialog, giảm chuyển động, font tiếng Việt, offline, thu hồi, Home và hiệu chuẩn. Xem kết quả bên dưới.

## 5. Đối chiếu sau triển khai

Các giá trị trong bảng màu là chuẩn tra cứu. Trong colors.xml, các tên gốc canvas, surface, surface_two, surface_three, inset, line, strong, ink, muted, outline tương ứng lần lượt với bg, surface, surface-2, surface-3, surface-inset, border, border-strong, text, text-2, text-3. Họ amber dùng các giá trị accent. Tên trên bảng chỉ vai trò, một số giá trị dùng trực tiếp màu gốc. Nền badge dùng tint và chữ kèm hình. Các biến viền và hover chưa dùng trên remote.

| Kích thước bổ sung trong dimens.xml | Mục đích |
|---|---|
| code_height 152dp, code_short 100dp | Chừa chiều cao cho dấu và số tự co trong vùng mã |
| column_min 320dp, form_column 360dp | Ngưỡng chia cột thông số và biểu mẫu có hai nút |
| info_max 840dp, read_max 960dp | Giới hạn chiều dài dòng trên TV rộng |
| zero 0dp | Giao phần chiều rộng còn lại cho trọng số của LinearLayout |

PlayerScreens tính lề theo kích thước root, dùng 56% cho cột mã ở màn ngang thông thường. Khi chiều rộng ít nhất gấp ba chiều cao và đủ chỗ, mã, thông số và hướng dẫn chia 40/30/30. InfoRows đo từng nhóm bằng StaticLayout và thử một đến ba cột trước khi giảm cỡ chữ. Khi nội dung dài hơn mọi phương án ở cỡ tối thiểu, vẫn có nguy cơ thiếu chỗ. Cần kiểm trên Box với tên tệp, URL và lỗi thực tế.

Font tĩnh 400/500/600/700 lấy riêng từ [Google Fonts](https://github.com/google/fonts/tree/main/ofl/bevietnampro), giấy phép trong app/src/main/assets/BeVietnamPro-OFL.txt. Logo được dựng lại độc lập. Không có công đoạn build đọc frontend.

Với cạnh ngắn từ 1800dp, values-sw1800dp nhân đôi cỡ chữ và kích thước giao diện để giữ tỷ lệ tương đương 1080p trên Box xuất 4K ở mật độ thấp. Ngưỡng tính bằng dp nên máy đã tự tăng mật độ hiển thị vẫn dùng bộ cơ sở. Đơn vị viewport của vector giữ nguyên.

## 6. Rà soát giao diện

Lần chạy cuối với JBR 21 thành công trong 1 phút 31 giây. Gradle đã thực hiện :app:assembleDebug, :app:testDebugUnitTest và :app:lintDebug. Lượt kiểm tra toàn bộ trước khi sửa focus ghi nhận 181 ca, gồm 2 ca mới và 1 lỗi focus. Sau khi sửa, bộ kiểm thử toàn phần chạy thành công. Không sửa hay bỏ qua test cũ.

- Màn xem thử và dữ liệu mẫu chỉ thuộc src/debug. Xem [hướng dẫn chạy](../README.md#xem-thử-trên-máy-ảo). Manifest chính, tệp Gradle và cấu hình R8 giữ nguyên.
- Robolectric API 28 kiểm tra lề, focus, mã, kích thước bảng trên sáu khung hình, và thời gian tự ẩn 15 giây. Lần đầu phát hiện ScrollView tự nhận focus. Đặt lại sau khi inflate, chuyển phím lên/xuống từ Activity khi nội dung cần cuộn.
- AVD API 37 đã xem bốn trạng thái ghép, chín lý do chờ, thiết lập, Info, menu và lưới hiệu chuẩn. Sáu kích thước được lấy mẫu theo màn, chưa thử mọi tổ hợp. Không suy ra độ sáng, độ nét LED hay độ trễ remote thật từ ảnh giả lập.
- Chưa xác nhận ký release do không có biến LED_*. Chưa xác nhận khởi động sau mất điện, Home, thu hồi, phát ngoại tuyến trên Box thật hoặc hiệu năng thiết bị yếu.

### Kiểm tra trên AVD

| Cửa sổ | Đã quan sát |
|---|---|
| 1280×720 | Mã và ba trạng thái không có mã, chín lý do chờ, Info, Setup, thao tác Menu, OK, D-pad và Back |
| 1920×1080 | Chờ ngoài giờ, trạng thái mất kết nối và phiên bản |
| 3840×2160 | Mã ghép, thông tin và gợi ý sau khi áp dụng bộ kích thước cho màn lớn |
| 1080×1920 | Ghép xếp dọc, mã trước thông số |
| 1920×360 | Ghép ba cột, chờ lịch trống, Info nhiều cột và Setup chia đôi |
| 360×640 | Info hiển thị đủ 11 trường với dữ liệu mẫu |

Trong lần thử Menu đầu tiên, danh sách hệ thống ẩn lựa chọn khi vừa chuyển từ cảm ứng. Dùng các nút trong AlertDialog và yêu cầu focus trên nút Thông tin thiết bị. Đã thấy viền ngay khi mở và bấm OK để xem Info.

Khi chọn mẫu bằng remote, View vẽ màu có thể nhận highlight mặc định. PlayerActivity tắt highlight và focus trên lớp này, vẫn nhận chạm để thoát. Mã vẽ trong TestPattern không thay đổi. AVD 1280×720 cho 49/49 điểm đúng trên từng ảnh PNG gốc với ARGB FFFF0000, FF00FF00, FF0000FF. Lưới có vòng tròn và đủ bốn số. Sau hơn 60 giây không thao tác, mẫu lam tự thoát và màn ghép trở lại. Cần đối chiếu thêm vùng cắt thực tế đã cấu hình ở điểm lắp.

### Rà soát giá trị ghi trực tiếp

Chạy trong android bằng PowerShell. Cả hai truy vấn cho 0 dòng khớp. Phạm vi gồm layout, drawable và Kotlin hiển thị đã sửa. TestPattern và tệp nghiệp vụ nằm ngoài phạm vi. Kiểm tra mẫu văn bản không thay thế chạy lint và xem trực quan.

```powershell
$p='app/src/main'
$ui="$p/java/vn/toantrung/led"
rg -n '#[A-Fa-f0-9]{6,8}|[0-9]+(dp|sp)|android:(text|hint|contentDescription)=\x22[^@?]' "$p/res/layout" "$p/res/drawable"
rg -n 'Color\.|[0-9]+(dp|sp)|dp\([0-9]|COMPLEX_UNIT_SP|\.text\s*=\s*\x22[^\x22]+\x22|setText\(\x22[^\x22]+\x22' "$ui/PlayerActivity.kt" "$ui/ui/PlayerScreens.kt" "$ui/ui/InfoRows.kt"
```

### Danh sách tệp

So với 7194995, bao gồm phần tài liệu và font trong ab37d0f. A là thêm, M là sửa. Tổng cộng 36 tệp thêm, 20 tệp sửa, 0 tệp xóa.

```text
A	android/app/src/debug/java/vn/toantrung/led/ui/GalleryActivity.kt
A	android/app/src/debug/res/values/strings.xml
A	android/app/src/main/assets/BeVietnamPro-OFL.txt
A	android/app/src/main/java/vn/toantrung/led/ui/InfoRows.kt
A	android/app/src/main/res/color/action_text.xml
A	android/app/src/main/res/drawable/bg_input.xml
A	android/app/src/main/res/drawable/bg_pressed.xml
A	android/app/src/main/res/drawable/bg_primary.xml
A	android/app/src/main/res/drawable/bg_row.xml
A	android/app/src/main/res/drawable/bg_secondary.xml
A	android/app/src/main/res/drawable/bg_status.xml
A	android/app/src/main/res/drawable/control_menu.xml
A	android/app/src/main/res/drawable/control_primary.xml
A	android/app/src/main/res/drawable/control_secondary.xml
A	android/app/src/main/res/drawable/focus_ring.xml
A	android/app/src/main/res/drawable/focus_selector.xml
A	android/app/src/main/res/drawable/ic_calendar.xml
A	android/app/src/main/res/drawable/ic_clock.xml
A	android/app/src/main/res/drawable/ic_download.xml
A	android/app/src/main/res/drawable/ic_error.xml
A	android/app/src/main/res/drawable/ic_hourglass.xml
A	android/app/src/main/res/drawable/ic_offline.xml
A	android/app/src/main/res/drawable/ic_wifi.xml
A	android/app/src/main/res/font/be_bold.ttf
A	android/app/src/main/res/font/be_medium.ttf
A	android/app/src/main/res/font/be_regular.ttf
A	android/app/src/main/res/font/be_semibold.ttf
A	android/app/src/main/res/font/be_vietnam.xml
A	android/app/src/main/res/layout/ui_tool_row.xml
A	android/app/src/main/res/values-sw1800dp/dimens.xml
A	android/app/src/main/res/values/dimens.xml
A	android/app/src/main/res/values/motion.xml
A	android/app/src/main/res/values/styles.xml
A	android/app/src/main/res/values/type.xml
A	android/app/src/test/java/vn/toantrung/led/ui/PlayerLayoutTest.kt
A	android/docs/design-system-android.md
M	android/README.md
M	android/app/src/debug/AndroidManifest.xml
M	android/app/src/main/java/vn/toantrung/led/PlayerActivity.kt
M	android/app/src/main/java/vn/toantrung/led/ui/PlayerScreens.kt
M	android/app/src/main/res/drawable/bg_card.xml
M	android/app/src/main/res/drawable/bg_code.xml
M	android/app/src/main/res/drawable/bg_info_panel.xml
M	android/app/src/main/res/drawable/ic_launcher_background.xml
M	android/app/src/main/res/drawable/ic_launcher_foreground.xml
M	android/app/src/main/res/drawable/ic_logo.xml
M	android/app/src/main/res/drawable/status_dot.xml
M	android/app/src/main/res/drawable/tv_banner.xml
M	android/app/src/main/res/layout/ui_brand.xml
M	android/app/src/main/res/layout/ui_idle.xml
M	android/app/src/main/res/layout/ui_info.xml
M	android/app/src/main/res/layout/ui_pairing.xml
M	android/app/src/main/res/layout/ui_setup.xml
M	android/app/src/main/res/values/colors.xml
M	android/app/src/main/res/values/strings.xml
M	android/app/src/main/res/values/themes.xml
```


### Sửa bố cục khi xoay ngang

Giữ cụm thương hiệu trên Setup, Pairing và Idle khi chiều cao dưới 520dp. Logo chuyển từ 64dp sang 40dp. Màn ghép ngang thấp cho phép hai cột từ tổng chiều rộng hữu dụng 480dp. Khi chuyển màn sau khi xoay, PlayerScreens áp dụng lại bố cục theo kích thước root hiện tại. Thêm test xoay 360×640 → 640×360 → 1920×360 → 360×640, kiểm tra thương hiệu, thông số, mã ghép và biểu mẫu kết nối.
