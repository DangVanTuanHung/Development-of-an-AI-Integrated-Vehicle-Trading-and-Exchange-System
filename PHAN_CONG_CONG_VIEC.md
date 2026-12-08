Tổng quát

Hùng — Đăng tin, AI và kết nối người mua với người bán
Cụm chức năng	Hùng trình bày	Bảng dữ liệu tiêu biểu
Đăng tin và quản lý tin của tôi	Chọn danh mục, hãng và dòng xe. Tải ảnh/video, nhận diện xe, điền thông tin, sửa tin và gửi duyệt. Giải thích cách lưu thông số và ảnh của cùng một tin.	vehicle_listings, vehicle_details, vehicle_images
ChatBox AI và gợi ý giá	Nhập nhu cầu, ngân sách, xem xe được đề xuất, lưu lịch sử chat và xem gợi ý giá. Trình bày cách backend lấy dữ liệu xe để trả lời và xử lý khi AI chưa có kết quả.	chat_sessions, chat_messages, valuations
Đặt lịch xem xe	Người mua gửi lời hẹn, hai bên nhập giờ rảnh, hệ thống tìm giờ chung, đề xuất điểm gặp, hai bên đồng ý và chốt lịch. Trình bày nhắc hẹn và tải PDF trên web.	viewing_requests, user_availability, meeting_locations, appointment_proposals, viewing_appointments, viewing_reminders
Tin nhắn người mua–bán	Mở hội thoại từ tin xe, gửi nội dung và ảnh, hiển thị tin chưa đọc. Giải thích cách API kiểm tra người dùng có thuộc hội thoại.	conversations, conversation_members, messages
Thông báo	Hiển thị thông báo, cập nhật số chưa đọc, đánh dấu đã đọc và mở màn hình liên quan. Dùng lịch xem xe làm ví dụ xuyên suốt.	notifications, viewing_reminders
Phần kỹ thuật Hùng dẫn dắt: Giao diện web và Android cho các luồng trên, API tải ảnh, lưu tệp trên Supabase Storage, luồng nhận diện qua Gemini và quy trình build APK.
Lộc — Tìm xe, so sánh, giao dịch và vận hành sàn
Cụm chức năng	Lộc trình bày	Bảng dữ liệu tiêu biểu
So sánh xe	Chọn các tin để so sánh giá, đời xe, số km và thông số. Trình bày bảng so sánh và cách hệ thống phân tích theo ngân sách, nhu cầu người mua.	vehicle_listings, vehicle_details, vehicle_models
Trang chủ, tìm kiếm và yêu thích	Lọc theo danh mục, hãng, giá, xem chi tiết xe, lưu yêu thích, xem hồ sơ, đánh giá và theo dõi người bán.	vehicle_categories, vehicle_brands, vehicle_models, listing_favorites, seller_reviews, seller_follows
Tài khoản và phân quyền	Đăng ký, đăng nhập, hồ sơ, ảnh đại diện, đổi mật khẩu. Giải thích JWT và cách phân quyền người dùng, Manager, Admin ở API.	users, roles, permissions, user_roles, role_permissions
Giao dịch mua bán	Tạo đề nghị giá, thương lượng, theo dõi trạng thái đặt cọc, thanh toán, bàn giao và tranh chấp. Giải thích cách lưu lịch sử chuyển trạng thái.	offers, transactions, transaction_events, marketplace_payment.payments, disputes
Trao đổi xe	Chọn xe của hai bên, đưa ra đề nghị, thỏa thuận tiền chênh lệch, xác nhận kiểm tra xe và bàn giao.	exchange_requests, exchange_offers, exchange_transactions, exchange_confirmations
Admin, Manager và hỗ trợ	Tổng quan, quản lý danh mục và tài khoản, duyệt tin, xử lý báo cáo vi phạm, tiếp nhận và phản hồi yêu cầu hỗ trợ.	
Chi tiết như sau
1. Tài khoản, hồ sơ cá nhân và khám phá xe
Chức năng	Phần cần trình bày	Phụ trách
Đăng ký, đăng nhập, đăng xuất	Kiểm tra dữ liệu đăng ký, đăng nhập bằng tên hoặc email, quản lý phiên, xử lý phiên hết hạn và điều hướng theo vai trò.	Lộc
Trang thông tin cá nhân	Hiển thị ảnh đại diện, họ tên, tên đăng nhập, email, số điện thoại, vai trò, trạng thái tài khoản và trạng thái xác minh. Cho phép sửa họ tên và số điện thoại.	Lộc
Ảnh đại diện, mật khẩu và địa chỉ	Tải ảnh đại diện lên, đổi mật khẩu, thêm/sửa/xóa địa chỉ giao hàng hoặc hóa đơn và đặt địa chỉ mặc định. Mobile có màn hình hồ sơ riêng và mở trang hồ sơ Web cho phần cài đặt nâng cao.	Lộc
Màn tài khoản sau khi đăng nhập trên Mobile	Hiển thị hồ sơ, lối tắt tới Tin của tôi, Lịch xem xe, Giao dịch, Trao đổi xe và số đếm ở Yêu thích, Tin nhắn, Thông báo. Hùng phụ trách nguồn cập nhật số đếm.	Lộc
Trang chủ và tìm kiếm xe	Hiển thị danh mục, danh sách xe, tìm kiếm, lọc theo tiêu chí, sắp xếp và xử lý trạng thái đang tải, lỗi hoặc không có kết quả.	Lộc
Chi tiết tin đăng	Hiển thị ảnh và thông số xe, giá, tình trạng, khu vực, thông tin người bán và các nút để nhắn tin, đặt lịch, đề nghị giá hoặc trao đổi xe.	Lộc
Hồ sơ công khai của người bán	Xem thông tin người bán, các tin đang hiển thị, đánh giá và thao tác theo dõi người bán.	Lộc
Yêu thích	Thêm hoặc bỏ yêu thích từ tin đăng, xem danh sách đã lưu và mở lại chi tiết xe.	Lộc
So sánh xe	Chọn, thêm hoặc bỏ xe, đối chiếu ảnh, giá và thông số. Nhập ngân sách, nhu cầu và ưu tiên để xem đề xuất phù hợp. Trình bày cách hệ thống đưa ra gợi ý từ dữ liệu xe.	Lộc
[Hồ sơ Web](/D:/KTTPM_EBikeStore-main/KTTPM_EBikeStore-main/packages/web/src/pages/customer/CustomerProfilePage.tsx) · [Màn tài khoản Mobile](/D:/KTTPM_EBikeStore-main/KTTPM_EBikeStore-main/packages/mobile/src/AccountScreen.tsx) · [So sánh xe](/D:/KTTPM_EBikeStore-main/KTTPM_EBikeStore-main/packages/web/src/pages/CompareListingsPage.tsx)
2. Đăng tin, ChatBox AI, Tin nhắn, Lịch xem xe và Thông báo
Chức năng	Phần cần trình bày	Phụ trách
Đăng tin xe	Chọn loại xe, hãng, mẫu, nhập thông số, tình trạng, giá, khu vực và mô tả. Kiểm tra thông tin trước khi gửi duyệt.	Hùng
Ảnh, video và nhận diện xe bằng AI	Chọn, xem trước, tải lên và gỡ tệp. Gọi AI để gợi ý thông tin từ ảnh xe, cho người bán kiểm tra và sửa. Giữ tệp đã chọn để tiếp tục nhập tay khi AI gặp lỗi.	Hùng
Gợi ý giá đăng	Trình bày thông tin đầu vào, cách hiển thị giá tham khảo và cách người bán xác nhận giá cuối cùng.	Hùng
Tin của tôi	Lưu nháp, sửa tin, gửi lại để duyệt, rút tin, xem trạng thái và lý do nhân sự yêu cầu chỉnh sửa hoặc từ chối.	Hùng
ChatBox AI	Hỏi đáp về xe, tư vấn theo nhu cầu và ngân sách, gợi ý xe để xem tiếp, mở lại hội thoại đã lưu và xử lý lỗi khi trợ lý chưa phản hồi.	Hùng
Nhắn tin giữa người mua và người bán	Mở hội thoại từ tin xe hoặc lịch hẹn, gửi tin nhắn, tệp đính kèm và vị trí, hiển thị trạng thái đang nhập và số tin chưa đọc.	Hùng
Tạo và xem lịch xem xe	Gửi yêu cầu từ tin đăng, xem danh sách lịch có ảnh xe, mở chi tiết lịch và xác định vai trò người mua hoặc người bán.	Hùng
Thỏa thuận giờ xem xe	Hai bên nhập giờ rảnh, chọn khung giờ đề xuất, gửi giờ khác, phản hồi, đổi hoặc hủy lịch. Hiển thị giờ theo múi giờ Việt Nam.	Hùng
Đề xuất và đồng ý địa điểm gặp	Nhập địa điểm, xem gợi ý gần hai bên và khoảng cách, mở bản đồ, gửi đề xuất và đồng ý địa điểm đối phương gửi. Phân biệt rõ nút Đề xuất và Đồng ý trên Web và Mobile.	Hùng
Sau khi chốt lịch	Hiển thị giờ và địa chỉ đã thống nhất, tải PDF và tệp lịch .ics, gửi thông báo nhắc hẹn 24 giờ và 1 giờ trước buổi hẹn, ghi nhận kết quả buổi xem.	Hùng
Trung tâm thông báo	Hiển thị nội dung, thời gian và trạng thái đã đọc. Chạm vào thông báo để đánh dấu đã đọc và mở đúng lịch, tin đăng hoặc giao dịch liên quan. Web có thao tác đánh dấu toàn bộ đã đọc.	Hùng
Số đếm trên menu Web và Mobile	Chuông đếm thông báo chưa đọc, Tin nhắn đếm tin chưa đọc, Lịch xem xe và Trao đổi xe đếm thông báo theo loại, Yêu thích đếm xe đã lưu, Giao dịch và Tin của tôi đếm theo trạng thái. Kiểm thử số cập nhật sau khi tạo sự kiện hoặc mở mục liên quan.	Hùng
[API lịch xem xe](/D:/KTTPM_EBikeStore-main/KTTPM_EBikeStore-main/backend/src/main/java/com/ebike/marketplaceModule/controller/ViewingController.java) · [API thông báo](/D:/KTTPM_EBikeStore-main/KTTPM_EBikeStore-main/backend/src/main/java/com/ebike/notificationModule/controller/NotificationController.java) · [Logic số đếm dùng chung](/D:/KTTPM_EBikeStore-main/KTTPM_EBikeStore-main/packages/shared-code/src/utils/navigationCounts.ts)
3. Giao dịch, hỗ trợ, Admin và Manager
Chức năng	Phần cần trình bày	Phụ trách
Đề nghị giá mua	Người mua gửi giá, người bán xem và chấp nhận, hai bên theo dõi trạng thái đề nghị.	Lộc
Giao dịch mua bán	Hiển thị giao dịch có ảnh xe, các bên tham gia, giá đã thỏa thuận, quá trình xác nhận thanh toán và bàn giao. Theo dõi lịch sử và trạng thái hoàn tất.	Lộc
Trao đổi xe	Chọn xe để gửi đề nghị, thương lượng phần chênh lệch, gửi đề nghị lại, đồng ý, từ chối, rút hoặc yêu cầu hủy. Theo dõi xác nhận và tiến độ của hai bên.	Lộc
Báo cáo tin đăng	Chọn lý do, gửi nội dung báo cáo, xem lại báo cáo đã gửi và kết quả xử lý.	Lộc
Trung tâm hỗ trợ của khách	Tạo yêu cầu theo chủ đề, xem mã và lịch sử yêu cầu, nhận phản hồi và bổ sung thông tin khi được yêu cầu.	Lộc
Admin – Tổng quan và tài khoản	Xem chỉ số vận hành, tìm kiếm và tạo tài khoản, đổi vai trò hoặc trạng thái, xem nhật ký thao tác quản trị. Giải thích quyền của Admin, Manager và khách hàng.	Lộc
Admin – Danh mục xe	Quản lý loại xe, hãng và mẫu xe. Trình bày cách dữ liệu danh mục được dùng khi đăng tin, lọc và so sánh.	Lộc
Admin/Manager – Kiểm duyệt tin	Xem hàng đợi, mở chi tiết, duyệt, yêu cầu sửa, từ chối, ẩn hoặc khôi phục. Kiểm tra quy tắc tin của nhân sự cần người khác duyệt.	Lộc
Admin/Manager – Xử lý báo cáo và tranh chấp	Lọc báo cáo, xem lý do, bỏ qua hoặc xử lý tin vi phạm. Theo dõi giao dịch, ghi nhận tranh chấp và cho tiếp tục xử lý theo quyền.	Lộc
Admin/Manager – Xử lý yêu cầu hỗ trợ	Lọc theo trạng thái và mức ưu tiên, ghi chú nội bộ, phản hồi khách, yêu cầu bổ sung, cập nhật kết quả và đóng yêu cầu.	Lộc
Manager – Tổng quan và Tin của tôi	Xem số tin chờ duyệt, báo cáo mở và giao dịch đang xử lý, quản lý các tin do Manager đăng. Khi demo tạo hoặc sửa tin, dùng phần Đăng tin do Hùng trình bày.	Lộc
Trang thông tin và cửa hàng	Giới thiệu, điều khoản, bảo mật, an toàn và vận chuyển. Trong phụ lục, liệt kê riêng các màn hình cửa hàng có trong mã nguồn như chi tiết sản phẩm, so sánh sản phẩm, đặt hàng và kết quả thanh toán. Ghi rõ phần nào nhóm đã demo trên bản triển khai.	Lộc
[Danh sách màn hình Web](/D:/KTTPM_EBikeStore-main/KTTPM_EBikeStore-main/packages/web/src/router/index.tsx) · [API vận hành Marketplace](/D:/KTTPM_EBikeStore-main/KTTPM_EBikeStore-main/backend/src/main/java/com/ebike/marketplaceModule/controller/MarketplaceOperationsController.java) · [API hỗ trợ](/D:/KTTPM_EBikeStore-main/KTTPM_EBikeStore-main/backend/src/main/java/com/ebike/supportModule/controller/SupportTicketController.java)
4. Cơ sở dữ liệu, giao diện và triển khai
Phần báo cáo	Hùng	Lộc
Giao diện và điều hướng	React Native, thanh tab, menu mobile, nút quay lại, mở đúng màn hình khi chạm thông báo và xử lý trạng thái tải/lỗi.	React Web, bố cục responsive, thanh điều hướng trước và sau đăng nhập, màn hồ sơ và bố cục Admin/Manager.
ERD và migration	Chi tiết và ảnh tin đăng, hội thoại, tin nhắn, phiên ChatBox AI, yêu cầu xem xe, giờ rảnh, điểm gặp, phản hồi đề xuất, lịch đã chốt, nhắc hẹn và thông báo.	Người dùng, vai trò, quyền, địa chỉ, danh mục xe, yêu thích, đánh giá người bán, báo cáo, đề nghị giá, giao dịch, thanh toán, trao đổi xe, yêu cầu hỗ trợ và nhật ký quản trị.
Kiến trúc và triển khai	Luồng Web/Mobile gọi cùng API, lưu ảnh/video, tích hợp AI và đóng gói APK bằng Expo/EAS.	Luồng Vercel → Spring Boot trên Render → PostgreSQL trên Supabase, chạy migration, phân quyền API và kiểm tra dữ liệu từ bản Web triển khai.
Kiểm thử	Gửi địa điểm từ Web, đồng ý trên Mobile, kiểm tra lịch hai bên và số thông báo. Thử cả trường hợp AI lỗi và người dùng vẫn hoàn thành tin.	Kiểm tra hồ sơ, so sánh, mua bán, trao đổi và hỗ trợ. Dùng ba vai trò để kiểm tra quyền truy cập và chạy lại luồng đọc dữ liệu trên Web khi máy phát triển đã tắt.
[Migrations PostgreSQL](/D:/KTTPM_EBikeStore-main/KTTPM_EBikeStore-main/backend/src/main/resources/db/migration) · [Cấu hình triển khai](/D:/KTTPM_EBikeStore-main/KTTPM_EBikeStore-main/docs/deploy-cloud.md)
Kịch bản bảo vệ chung có thể dùng một tin xe xuyên suốt. Hùng đăng tin có ảnh trên Mobile → Lộc đăng nhập bằng vai trò Manager để duyệt → Lộc dùng tài khoản khách cập nhật hồ sơ, tìm và so sánh xe → Hùng demo ChatBox AI, nhắn tin và gửi địa điểm từ Web sang Mobile để bên kia đồng ý → Lộc tiếp tục đề nghị giá và xác nhận giao dịch → Hùng mở trung tâm thông báo để chỉ ra trạng thái và số đếm thay đổi trên hai thiết bị. Trong báo cáo, mỗi người lấy một thao tác trong kịch bản này và chỉ rõ màn hình nào gọi API nào, dữ liệu lưu ở bảng nào và kiểm thử ra sao.

