# Kiểm chứng tìm kiếm, so sánh và danh mục xe

Ngày kiểm tra: 08/12/2026.

Tài liệu này đối chiếu phần Trang chủ, tìm kiếm, yêu thích, So sánh xe và Admin – Danh mục xe trong bảng phân công với thay đổi trên nhánh Loc. File phân công DOCX được giữ ngoài repository.

## Luồng sử dụng và dữ liệu

| Luồng | Web | Mobile | API và bảng dữ liệu |
| --- | --- | --- | --- |
| Lưu, mở lại, xóa bộ lọc | MarketplaceSavedSearches | SavedSearches | /marketplace/discovery/saved; marketplace.saved_searches |
| Xem lại xe đã mở, xóa lịch sử của mình | MarketplaceRecentViews | RecentViews | /marketplace/discovery/recent; marketplace.recent_views |
| Lưu và mở danh sách so sánh theo tài khoản | SavedComparison | SavedComparison | /marketplace/discovery/comparison; marketplace.comparison_lists |
| So sánh giá, đời xe, số km, phân tích nhu cầu | CompareListingsPage | ComparisonScreen | /marketplace/comparisons và /analyze |
| Quản lý loại xe, hãng, dòng xe | AdminVehicleCatalogPage | AdminCatalogScreen | /admin/vehicle-catalog/{categories,brands,models} |
| Gia hạn, ẩn và đăng lại tin của mình | MyListingsDashboard | MyListingsScreen | /marketplace/listings/{id}/manage/{action} và /statistics |

Bộ lọc lưu cả danh mục, hãng, tỉnh/thành, từ khóa, khoảng giá và thứ tự sắp xếp. Danh mục xe tải được chuyển giữa slug dữ liệu xe-thuong-mai và khóa giao diện xe-tai khi mở lại.

Danh sách so sánh trên máy được tách theo tài khoản; sự kiện storage cập nhật các tab web cùng tài khoản. Ngân sách, nhu cầu và phân tích lưu trong phiên trình duyệt cũng tách theo tài khoản. Nút lưu vào tài khoản ghi tối đa ba mã xe lên backend; thao tác mở lại bỏ các tin không còn hiển thị hoặc thuộc người bán đã ngừng hoạt động.

## Quy tắc đã kiểm chứng bằng API thật

Môi trường riêng: Spring Boot trên 127.0.0.1:18172 và PostgreSQL thử nghiệm trên 127.0.0.1:55487. Tài khoản và tin đăng kiểm thử được tạo trong cơ sở dữ liệu này; không dùng dữ liệu production làm bằng chứng.

| Tình huống | Kết quả quan sát |
| --- | --- |
| Tìm nhiều từ, dấu phần trăm và gạch dưới | Từ khóa được tách theo khoảng trắng; ký tự wildcard được tìm như văn bản |
| Giá tối thiểu lớn hơn tối đa, năm có phần thập phân, mã hãng bằng 0 | HTTP 400 |
| Lưu 20 tìm kiếm rồi lưu thêm | 20 mục được giữ; yêu cầu tiếp theo HTTP 409 |
| Tài khoản khác đọc hoặc xóa bộ lọc | Danh sách riêng rỗng; xóa mục không sở hữu HTTP 403 |
| Xóa lịch sử xe đã xem | Chỉ lịch sử của tài khoản thực hiện bị xóa |
| Tin so sánh chuyển sang HIDDEN | Không còn trong lịch sử công khai và danh sách so sánh được khôi phục |
| Khách và Manager truy cập danh mục quản trị | HTTP 403; Admin được quản lý |
| Tạo trùng slug danh mục | HTTP 409 |
| Đổi hãng của dòng xe đã có tin đăng | HTTP 409, liên kết cũ được giữ |
| Đổi slug loại xe đã được sử dụng | HTTP 409 |
| Ngừng dòng xe khi hãng đã ngừng | Thực hiện được; kích hoạt lại khi hãng còn ngừng bị HTTP 400 |
| Người khác xem thống kê hoặc quản lý tin | HTTP 404, không tiết lộ tin thuộc tài khoản khác |
| Gia hạn liên tiếp trong 24 giờ | Lần tiếp theo HTTP 429 |
| Ẩn và đăng lại tin sở hữu | HIDDEN rồi DRAFT |
| Đổi trạng thái hiển thị khi tin có giao dịch đang xử lý | HTTP 409 |

Các thao tác quản lý danh mục thành công được ghi vào nhật ký quản trị. Việc thay đổi hãng hoặc loại của dòng xe đã được sử dụng phải tạo dòng xe mới để bảo toàn dữ liệu tin cũ.

## Kiểm tra tự động ở trạng thái cuối

Chạy từ thư mục repository:

- Maven 3.9.6: mvn -B -f backend/pom.xml package — 231 tests, không lỗi, đóng gói thành công.
- npm run build:web — TypeScript và Vite thành công; còn cảnh báo kích thước chunk lớn.
- npm run build:mobile — TypeScript thành công.
- npm -w @ebike/mobile test — năm test-file đạt; trong flows.test.cjs có 50 kịch bản PASS, bao gồm lưu/mở/xóa bộ lọc, xóa lịch sử sau xác nhận, phản hồi danh mục chậm, lưu/khôi phục so sánh và tách ngân sách theo tài khoản.
- Trong packages/mobile: npm exec -- expo export --platform android --max-workers 2 --output-dir <thu-muc-tam> — xuất Android Hermes bundle thành công.

Các kiểm tra backend liên quan nằm ở:

- backend/src/test/java/com/ebike/marketplaceModule/service/MarketplaceDiscoveryServiceTest.java
- backend/src/test/java/com/ebike/marketplaceModule/controller/MarketplaceCatalogControllerTest.java
- backend/src/test/java/com/ebike/marketplaceModule/service/ListingManagementServiceTest.java

## Kiểm tra demo trên thiết bị

Build TypeScript, test renderer và Expo export chưa chứng minh thao tác trên điện thoại thật. Khi demo, dùng cùng một tài khoản trên web và Android:

1. Lọc xe theo hãng, tỉnh và khoảng giá; lưu bộ lọc trên web rồi mở lại trên Android.
2. Chọn hai xe; lưu danh sách so sánh trên Android rồi mở trên web.
3. Chuyển tài khoản và xác nhận ngân sách, nhu cầu, danh sách so sánh không lấy từ tài khoản trước.
4. Dùng Admin tạo hãng và dòng xe; dùng khách đăng tin với dòng xe đó. Xác nhận việc đổi hãng của dòng xe bị chặn.
5. Dùng Manager kiểm tra bị từ chối quyền quản lý danh mục; dùng Admin ngừng hãng rồi ngừng dòng xe.
6. Kiểm tra các tin bị ẩn không còn được mở từ lịch sử hoặc danh sách so sánh đã lưu.
7. Kiểm tra màn hình với mạng chậm, lỗi API, nút thử lại và thao tác chạm liên tiếp.

Các bước thiết bị thật và bản triển khai công khai cần được chạy riêng. Kiểm tra local không chứng minh Gemini, email, thanh toán hoặc dịch vụ lưu trữ bên ngoài đang hoạt động.
