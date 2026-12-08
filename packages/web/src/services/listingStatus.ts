export const listingNeedsAttention = (status: string) => ["DRAFT", "PENDING_REVIEW", "REJECTED", "SUSPENDED"].includes(status);
export const listingStatusInfo = (status: string) => {
  const statuses: Record<string, { label: string; message: string; tone: string }> = {
    DRAFT: { label: "Bản nháp • Chưa gửi duyệt", message: "Chưa có trên Khám phá. Hoàn thiện thông tin và chọn Gửi duyệt.", tone: "bg-slate-100 text-slate-700" },
    PENDING_REVIEW: { label: "Chưa duyệt • Đang chờ kiểm duyệt", message: "Chưa có trên Khám phá. Tin đã được gửi; bạn không cần gửi lại. Chờ bộ phận quản lý xét duyệt.", tone: "bg-amber-50 text-amber-800" },
    PUBLISHED: { label: "Đã duyệt • Đang công khai", message: "Đã có trên Khám phá. Người mua có thể xem và liên hệ về xe này.", tone: "bg-emerald-50 text-emerald-800" },
    REJECTED: { label: "Không được duyệt • Cần chỉnh sửa", message: "Chưa có trên Khám phá. Xem lý do bên dưới, sửa tin và gửi duyệt lại.", tone: "bg-rose-50 text-rose-800" },
    SUSPENDED: { label: "Tin bị đình chỉ", message: "Không còn trên Khám phá. Xem lý do xử lý hoặc liên hệ Hỗ trợ.", tone: "bg-rose-50 text-rose-800" },
    RESERVED: { label: "Đang giao dịch", message: "Không nằm trong danh sách Khám phá. Trang chi tiết vẫn có thể truy cập qua liên kết.", tone: "bg-blue-50 text-blue-800" },
    SOLD: { label: "Đã bán", message: "Không nằm trong danh sách Khám phá. Trang chi tiết vẫn hiển thị trạng thái đã bán.", tone: "bg-slate-100 text-slate-700" },
    EXCHANGED: { label: "Đã trao đổi", message: "Xe đã hoàn tất giao dịch trao đổi và không còn nhận đề nghị.", tone: "bg-slate-100 text-slate-700" },
    HIDDEN: { label: "Đã ẩn", message: "Không hiển thị trên Khám phá.", tone: "bg-slate-100 text-slate-700" },
    ARCHIVED: { label: "Đã gỡ / lưu trữ", message: "Không hiển thị trên Khám phá.", tone: "bg-slate-100 text-slate-700" }
  };
  return statuses[status] || { label: "Chưa xác định trạng thái", message: "Hãy tải lại để kiểm tra trạng thái công khai của tin.", tone: "bg-slate-100 text-slate-700" };
};
