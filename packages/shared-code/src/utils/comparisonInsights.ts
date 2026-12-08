type Category = { id: number; slug: string };
type Listing = {
  publicId: string;
  categoryId: number;
  price: number;
  mileageKm?: number | null;
  manufactureYear?: number | null;
  rangeKm?: number | null;
};

export type Metric = "price" | "mileageKm" | "manufactureYear" | "rangeKm";
export type Recommendation = { publicId: string | null; reasons: string[]; heading: string };
export function sameVehicleFamily(items: Listing[], categories: Category[] = []) {
  const family = (item: Listing) => {
    const slug = categories.find(kind => kind.id === item.categoryId)?.slug;
    if (["xe-may", "xe-may-dien"].includes(slug || "")) return "motorcycle";
    if (["oto", "oto-dien"].includes(slug || "")) return "car";
    if (["xe-dap", "xe-dap-dien"].includes(slug || "")) return "bicycle";
    return "category-" + item.categoryId;
  };
  return items.length >= 2 && new Set(items.map(family)).size === 1;
}
export function metricAdvantage(metric: Metric, item: Listing, items: Listing[], categories: Category[] = []) {
  if (items.length < 2 || metric !== "price" && !sameVehicleFamily(items, categories)) return false;
  const values = items.map(value => value[metric]).filter((value): value is number => value != null && Number.isFinite(value) && (metric !== "price" || value > 0));
  const value = item[metric];
  return value != null && values.length >= 2 && new Set(values).size > 1 && value === (metric === "price" || metric === "mileageKm" ? Math.min(...values) : Math.max(...values));
}
export function recommendFromFacts(items: Listing[], budget: number | undefined, priority: string, categories: Category[] = []): Recommendation {
  const eligible = items.filter(item => item.price > 0 && (budget == null || item.price <= budget));
  const empty = (reason: string): Recommendation => ({ publicId: null, heading: "Kết luận theo thông tin hiện có", reasons: [reason] });
  if (items.length < 2) return empty("Chọn ít nhất hai xe để đối chiếu.");
  if (!eligible.length) return empty("Chưa có xe nào có giá bán nằm trong ngân sách. Hãy tăng ngân sách hoặc chọn thêm xe.");
  if (budget && eligible.length === 1) return { publicId: eligible[0].publicId, heading: "Phù hợp hơn với ngân sách của bạn", reasons: ["Đây là xe duy nhất trong các xe đã chọn có giá không vượt ngân sách.", "Cần xác nhận tình trạng thực tế và chi phí phát sinh trước khi quyết định."] };
  if (!sameVehicleFamily(items, categories) && priority !== "PRICE") return empty("Các xe thuộc nhóm phương tiện khác nhau. Hãy ưu tiên loại xe cần dùng; bạn vẫn có thể đối chiếu giá hoặc chọn ưu tiên Giá thấp.");
  const weights: [Metric, number][] = priority === "PRICE" ? [["price", 1]] : priority === "MILEAGE" ? [["mileageKm", 1]] : priority === "YEAR" ? [["manufactureYear", 1]] : priority === "RANGE" ? [["rangeKm", 1]] : [["price", .4], ["mileageKm", .35], ["manufactureYear", .25]];
  const known = weights.filter(([metric]) => eligible.every(item => item[metric] != null && Number.isFinite(item[metric])));
  if (!known.length) return empty("Thiếu thông số cho tiêu chí đã chọn. Hãy hỏi người bán hoặc chọn tiêu chí khác.");
  const ranked = eligible.map(item => ({ item, score: known.reduce((sum, [metric, weight]) => { const values = eligible.map(value => value[metric]!); const min = Math.min(...values); const max = Math.max(...values); return sum + weight * (min === max ? .5 : metric === "price" || metric === "mileageKm" ? (max - item[metric]!) / (max - min) : (item[metric]! - min) / (max - min)); }, 0) })).sort((left, right) => right.score - left.score);
  if (ranked.length > 1 && Math.abs(ranked[0].score - ranked[1].score) < .000001) return empty("Các xe đang ngang nhau theo những tiêu chí đủ dữ liệu. Chưa có xe nổi trội rõ ràng; hãy bổ sung nhu cầu hoặc thông số.");
  const winner = ranked[0].item;
  const labels: Record<Metric, string> = { price: "Giá bán thấp hơn", mileageKm: "Số km khai báo ít hơn", manufactureYear: "Năm sản xuất mới hơn", rangeKm: "Tầm hoạt động công bố lớn hơn" };
  const reasons = known.filter(([metric]) => metricAdvantage(metric, winner, eligible, categories)).map(([metric]) => labels[metric] + " so với các xe còn lại.");
  if (budget) reasons.push("Giá bán nằm trong ngân sách bạn nhập.");
  reasons.push("Kết luận dựa trên thông số tin đăng và ưu tiên đã chọn, chưa thay thế việc kiểm tra xe.");
  return { publicId: winner.publicId, heading: "Lựa chọn nổi trội theo tiêu chí của bạn", reasons };
}
