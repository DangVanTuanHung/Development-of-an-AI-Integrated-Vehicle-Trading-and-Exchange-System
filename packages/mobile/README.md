# MOTIONX Mobile

Ứng dụng Expo có giao diện native cho trang chủ, tài khoản, yêu thích, chi tiết xe, so sánh, danh sách giao dịch, hỗ trợ và các màn quản trị. Đăng tin, nhắn tin, lịch xem xe và thao tác thanh toán mở trang tương ứng trong WebView. WebView có phiên đăng nhập riêng.

## Chạy trên máy phát triển

Cài Node.js, chạy backend và web MOTIONX. Từ thư mục gốc dự án, cài dependency và khởi động Expo.

```powershell
npm ci
npm run dev:mobile
```

Điện thoại và máy tính cần kết nối cùng mạng khi dùng server LAN. Trong chế độ phát triển, Expo mặc định mở web ở cổng 5173 và API ở cổng 8080 trên máy chạy Metro. Có thể sao chép `.env.example` thành `.env` trong `packages/mobile` để cấu hình địa chỉ riêng.

- `EXPO_PUBLIC_WEB_URL` là origin của trang web.
- `EXPO_PUBLIC_API_URL` là địa chỉ API có đuôi `/api/v1`. Có thể để trống nếu dùng API chung origin với Web hoặc dùng cấu hình LAN mặc định.
- `EXPO_PUBLIC_EAS_PROJECT_ID` chỉ cần khi cấu hình build bằng EAS.

## Kiểm tra

```powershell
npm run build:mobile
npm -w @ebike/mobile test
npm -w @ebike/mobile exec -- expo export --platform android
```
