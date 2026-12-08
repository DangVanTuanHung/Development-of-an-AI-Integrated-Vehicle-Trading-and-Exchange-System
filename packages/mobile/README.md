# MOTIONX trên Android với Expo Go

Ứng dụng có Trang chủ, yêu thích, đăng nhập/đăng ký, chi tiết tin, nhắn tin, đăng và sửa tin, so sánh xe, lịch xem xe, trợ lý AI và hồ sơ bằng React Native. Đăng tin hỗ trợ chụp ảnh/chọn ảnh, nhận diện bằng AI, lưu nháp và gửi duyệt. So sánh hỗ trợ 2–3 xe và phân tích AI. Lịch xem xe hỗ trợ giờ rảnh, địa điểm, đề xuất, xác nhận, thay đổi/hủy lịch và tải PDF/ICS. Các luồng này gọi trực tiếp API. Những chức năng còn lại mở trong WebView với cùng phiên đăng nhập.

Trợ lý AI có form tư vấn native để chọn loại xe, mục đích, ngân sách theo triệu hoặc tỷ đồng, khu vực, quãng đường và ưu tiên. Có thể mở form từ trang chat hoặc hỏi trực tiếp trong thanh nhập.

Các màn hình React Native gọi API hiện có qua địa chỉ web cấu hình. Các chức năng chưa chuyển thành giao diện React Native mở bằng WebView tại đúng trang của website.

Trang chủ dùng cùng ảnh banner và danh mục xe với web, có header/menu tím, tìm theo từ khóa/khu vực/loại xe, yêu thích và chọn so sánh ngay trên thẻ tin. Tin nhắn có hộp thư tìm kiếm/lọc chưa đọc, tự cập nhật khi ứng dụng đang mở, bong bóng gửi/nhận, trạng thái đang nhập/đã xem, gửi lại tin lỗi, ảnh phóng to, video, tệp và vị trí. Có thể chọn ảnh/video, chụp ảnh, xem trước trước khi gửi, lưu hoặc chia sẻ tệp.

Nút tải PDF/lịch xem xe tạo trên web sẽ mở hộp chọn thư mục Android và lưu tệp vào đó. Tệp lớn hơn 12 MB cần tải bằng trình duyệt.

## Dùng bản web đã triển khai

Từ thư mục gốc dự án:

```powershell
npm install
$env:EXPO_PUBLIC_WEB_URL = "https://kineticstore.online"
npm run dev:mobile
```

Mở Expo Go trên Android và quét mã QR. Có thể thay URL này bằng địa chỉ web đã triển khai của bạn. Kết nối mạng là bắt buộc.

## Dùng bản web và backend đang chạy trên máy tính

Điện thoại và máy tính phải ở cùng mạng Wi-Fi. Trong terminal thứ nhất:

```powershell
npm run dev
```

Trong terminal thứ hai:

```powershell
npm run dev:mobile
```

Trong chế độ phát triển, ứng dụng lấy IP LAN từ Expo Go và mở web ở cổng 5173. Nếu cổng web không phải 5173, đặt `EXPO_PUBLIC_WEB_URL` trước khi chạy Expo:

```powershell
$env:EXPO_PUBLIC_WEB_URL = "http://192.168.1.10:5174"
npm run dev:mobile
```

Thay IP và cổng bằng địa chỉ Vite in ra ở terminal thứ nhất. Vite trên máy tính chuyển tiếp yêu cầu `/api` đến backend. `localhost` trong URL mobile trỏ về điện thoại nên không dùng được. Chạy Expo ở chế độ LAN thay vì tunnel.

Repo dùng Expo SDK 58, phù hợp với Expo Go SDK 58 trên Android.

## Kiểm tra

```powershell
npm run build:mobile
```

Kiểm thử tương tác native: `npm -w @ebike/mobile test`.
Kiểm tra API đăng nhập, nhận diện ảnh và lưu ảnh tin nháp bằng tài khoản QA riêng: `node packages/mobile/scripts/live-audit.cjs`.
Kiểm tra so sánh/trao đổi native ở 320/390 px: `node packages/mobile/scripts/features-layout-check.cjs`.
Rà soát trang khách hàng web ở 390 px: `node packages/mobile/scripts/web-remaining-audit.cjs` (chạy `live-audit.cjs` trước).
Kiểm tra API thật khi web/backend đã chạy: `node packages/mobile/scripts/api-smoke.cjs`.
Kiểm tra bố cục web 320/390 px: mở Chrome nền với cổng debug 9222 rồi chạy `node packages/mobile/scripts/web-layout-check.cjs`.
Xem trước các màn hình native bằng Expo web: `node packages/mobile/scripts/native-layout-check.cjs` (Expo cổng 8082, Chrome debug cổng 9222). Hội thoại trong bản xem trước dùng dữ liệu giả; script không gửi tin cho người dùng thật.
Kiểm tra bố cục chat và form tư vấn ở 320/390 px: `node packages/mobile/scripts/chatbot-layout-check.cjs` (cùng các cổng trên; câu trả lời dùng dữ liệu giả).

Phạm vi, kết quả và giới hạn xác minh: [Báo cáo kiểm tra mobile](../../docs/mobile-verification.md).
