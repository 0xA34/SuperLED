# Checklist bàn giao — cần người nghiệm thu thực hiện

Không đánh dấu đạt trước khi có bằng chứng và môi trường thực.

## Theo vai trò
- [ ] Super Admin: đăng nhập, cây đơn vị, cấu hình, cờ; thử tạo/sửa và kiểm tra audit.
- [ ] Unit Admin: chỉ xem/sửa trong cây được cấp; không cấp Super Admin hoặc mở rộng ra ngoài phạm vi.
- [ ] Operator: URL `/system/units`, `/system/audit` và API quản trị bị từ chối; chỉ thao tác Box được giao.
- [ ] Theo từng vai trò và cờ: thử menu, URL trực tiếp, API khi bật/tắt.
- [ ] Chỉ dùng bàn phím: login, palette, OTP, upload, sắp xếp playlist, lịch, duyệt/phát hành, simulator mock.
- [ ] Thử loading, rỗng, lỗi 401/403/404/409/422/429/503, retry; kiểm tra hai theme, reduced motion, tương phản AA.
- [ ] Đo tại 360/768/1024/1280/1536 px; các bảng chỉ cuộn ngang trong vùng bảng.

## Backend thật và Box/LED thật
- [ ] Thỏa thuận OpenAPI, schema, scope, vòng đời token, rate limit, CAPTCHA thật và quyền ở server; bỏ giả định MSW.
- [ ] Kiểm tra HTTPS/WSS, xác thực thiết bị, lệnh idempotent, retry, mất mạng, đồng hồ và log không lộ bí mật.
- [ ] NT-01: kiểm chức năng tích hợp thật theo SRS; NT-04 thu hồi và ghép lại bằng Box thật.
- [ ] NT-05: kiểm vùng ảnh, hướng, tỉ lệ, màu và cắt hình tại đầu ra LED thực tế.
- [ ] NT-07/08: kiểm cảnh báo và mẫu thử ở điểm lắp; phân biệt mất Internet với trạng thái tấm LED.
- [ ] NT-09–13: chạy toàn bộ với Backend/Box; NT-13 đo lưu lượng thực, heartbeat và lịch trước khung tải.
- [ ] Đo thời gian khởi động thiết bị theo SRS 5.3 và lưu kết quả, môi trường và phiên bản.
- [ ] Đánh giá hiệu năng và bảo mật server thật; rà vận hành/sao lưu/giám sát.
