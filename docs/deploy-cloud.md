# Triển khai web MOTIONX trên Supabase, Render và Vercel

Supabase lưu PostgreSQL và tệp tải lên. Render chạy Spring Boot và Redis. Vercel phục vụ web, chuyển các yêu cầu `/api/v1/*` tới Render. Web dùng đăng nhập MOTIONX sẵn có trong Spring Boot.

## Supabase

1. Dùng một project mới dành cho MOTIONX. Giữ các schema của ứng dụng ngoài danh sách **Exposed schemas** của Data API.
2. Trong **Connect**, chọn **Session pooler**. Điền thông tin vào Render theo bảng bên dưới. Flyway tạo các bảng ứng dụng và lưu lịch sử migration trong `motionx_migrations` khi Render khởi động lần đầu.
3. Trong **Storage**, tạo bucket riêng tư `motionx-media`. Bật S3 protocol, tạo một cặp S3 access keys và lấy **Endpoint** cùng **Region** từ Dashboard. Giữ bucket ở chế độ private. API cấp liên kết tải có thời hạn để hiển thị ảnh và tệp đính kèm.

## Render

Dùng **New → Blueprint**, kết nối repo GitHub và chọn nhánh chứa bản đã kiểm thử cùng file `render.yaml` ở gốc. Blueprint tạo một web service Docker và một Key Value nội bộ, cả hai chọn plan Free. Điền các biến dưới đây trong Render, giữ các giá trị bí mật ngoài Git.

| Biến | Giá trị |
| --- | --- |
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://<session-pooler-host>:5432/postgres?sslmode=require` |
| `SPRING_DATASOURCE_USERNAME` | `postgres.<project-ref>` theo thông tin từ Supabase |
| `SPRING_DATASOURCE_PASSWORD` | Mật khẩu PostgreSQL của project |
| `APP_BOOTSTRAP_ADMIN_USERNAME` | Tên quản trị ban đầu do bạn chọn |
| `APP_BOOTSTRAP_ADMIN_EMAIL` | Email quản trị của bạn |
| `APP_BOOTSTRAP_ADMIN_PASSWORD` | Mật khẩu ngẫu nhiên ít nhất 16 ký tự |
| `APP_STORAGE_S3_ENDPOINT` | Endpoint S3 từ Supabase, gồm `/storage/v1/s3` |
| `APP_STORAGE_S3_REGION` | Region S3 từ Supabase |
| `APP_STORAGE_S3_ACCESS_KEY` | S3 Access Key ID |
| `APP_STORAGE_S3_SECRET_KEY` | S3 Secret Access Key |

Render tự tạo `APP_JWT_SECRET` và lấy kết nối Redis từ Blueprint. Sau khi service lên, mở `https://<render-service>/api/v1/health/ready` và kiểm tra JSON có `application: "ebike-backend"` và `status: "UP"`.

## Vercel

1. Import cùng repo và nhánh triển khai. Đặt **Root Directory** là thư mục gốc của repo, **Node.js Version** là `24.x`, để Vercel đọc `vercel.mjs`.
2. Đặt `MOTIONX_BACKEND_ORIGIN=https://<render-service>` cho Production, dùng URL gốc HTTPS của service. Đặt `VITE_API_BASE_URL=/api/v1` để giữ API cùng địa chỉ với web. Deploy và lấy URL Vercel do project này cấp.
3. Từ thư mục dự án, chạy `node scripts/deployment-smoke.mjs https://<vercel-project>` để kiểm tra đường dẫn web, tài nguyên tĩnh, trạng thái API và phân quyền. Sau đó thử đăng nhập, đăng tin có ảnh, nhắn tin kèm ảnh và tải lại trang.

Blueprint dành cho bản demo Free. Render có thể ngủ sau khi không có truy cập nên lần mở đầu có thể chậm. AI Gemini, gửi OTP bằng email và VNPay cần cấu hình dịch vụ tương ứng để dùng. Dữ liệu hiện có trên máy và các tệp cũ chưa được chuyển lên cloud. Nếu cần giữ chúng, chuyển dữ liệu và tệp trước khi dùng site công khai.
