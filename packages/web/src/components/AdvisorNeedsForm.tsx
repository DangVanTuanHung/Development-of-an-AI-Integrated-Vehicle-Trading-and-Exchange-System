import { useState, type FormEvent } from "react";
import { vehicleCategories } from "../services/vehicleCategories";

type Props = { onSubmit: (message: string) => void; onClose: () => void };
type BudgetUnit = "triệu" | "tỷ";

const parseBudget = (amount: string, unit: BudgetUnit) => {
  const normalized = amount.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (value > 999.99 || (unit === "triệu" && value < 1) || (unit === "tỷ" && value < 0.01)) return null;
  return { value: value * (unit === "tỷ" ? 1_000 : 1), label: `${normalized} ${unit}` };
};

export default function AdvisorNeedsForm({ onSubmit, onClose }: Props) {
  const [error, setError] = useState("");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) || "").trim();
    const minText = value("min");
    const min = minText ? parseBudget(minText, value("minUnit") as BudgetUnit) : null;
    const max = parseBudget(value("max"), value("maxUnit") as BudgetUnit);
    if (minText && !min) { setError("Mức từ phải từ 1 đến 999,99 triệu hoặc từ 0,01 đến 999,99 tỷ."); return; }
    if (!max) { setError("Mức tối đa phải từ 1 đến 999,99 triệu hoặc từ 0,01 đến 999,99 tỷ."); return; }
    if (min && min.value > max.value) { setError("Ngân sách tối đa phải lớn hơn hoặc bằng mức từ."); return; }
    const budget = min ? `từ ${min.label} đến ${max.label}` : `tối đa ${max.label}`;
    const parts = ["Đổi nhu cầu. Tư vấn mua xe theo biểu mẫu", `Loại xe: ${value("category")}`, `Ngân sách: ${budget}`, `Mục đích: ${value("usage")}`];
    if (value("province")) parts.push(`Khu vực: ${value("province")}`);
    if (value("distance")) parts.push(`Di chuyển ${value("distance")} km mỗi ngày`);
    if (value("priority")) parts.push(`Ưu tiên: ${value("priority")}`);
    if (value("notes")) parts.push(`Mong muốn bổ sung: ${value("notes")}`);
    parts.push("Đối chiếu tin đang bán và tài liệu, giải thích lựa chọn phù hợp và gợi ý xe tương tự nếu cần.");
    onSubmit(parts.join("; "));
  };
  const field = "mt-2 h-11 w-full min-w-0 rounded-xl border border-violet-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100";
  const label = "block min-w-0 text-sm font-medium text-slate-700";
  return <form onSubmit={submit} onChange={() => setError("")} aria-label="Biểu mẫu nhu cầu mua xe" className="advisor-needs-form rounded-2xl border border-violet-200 bg-white p-4 text-left sm:p-5">
    <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">Tư vấn theo nhu cầu</h2><p className="mt-1 text-xs leading-5 text-slate-500">Cho biết nhu cầu để nhận gợi ý xe đang bán phù hợp với bạn.</p></div><button type="button" onClick={onClose} aria-label="Đóng biểu mẫu" className="shrink-0 rounded-lg px-2 py-1 text-slate-700 hover:bg-violet-50">✕</button></div>
    <div className="mt-5 grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">
      <label className={label}>Loại xe <span className="text-rose-600">*</span><select name="category" defaultValue="Xe máy điện" className={field}>{vehicleCategories.map(c=><option key={c.key}>{c.label}</option>)}</select></label>
      <label className={label}>Mục đích sử dụng<select name="usage" className={field}><option>Đi làm hằng ngày</option><option>Đi học</option><option>Gia đình, đi chơi</option><option>Giao hàng, vận chuyển</option><option>Kinh doanh, công trình</option></select></label>
      <fieldset className="min-w-0 sm:col-span-2">
        <legend className="text-sm font-semibold text-slate-800">Ngân sách</legend>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className={label}>Từ <span className="text-xs font-normal text-slate-500">(nếu có)</span><span className="advisor-budget-control mt-2"><input name="min" type="text" inputMode="decimal" autoComplete="off" maxLength={6} placeholder="20" aria-describedby="budget-help"/><select name="minUnit" aria-label="Đơn vị ngân sách từ"><option value="triệu">triệu</option><option value="tỷ">tỷ</option></select></span></label>
          <label className={label}>Đến <span className="text-rose-600">*</span><span className="advisor-budget-control mt-2"><input name="max" type="text" inputMode="decimal" autoComplete="off" maxLength={6} placeholder="30" aria-describedby="budget-help"/><select name="maxUnit" aria-label="Đơn vị ngân sách tối đa"><option value="triệu">triệu</option><option value="tỷ">tỷ</option></select></span></label>
        </div>
        <p id="budget-help" className="mt-2 text-xs text-slate-500">Chọn triệu hoặc tỷ đồng cho từng mức.</p>
      </fieldset>
      <label className={label}>Tỉnh/thành phố<input name="province" maxLength={80} placeholder="Ví dụ: Hà Nội" className={field}/></label>
      <label className={label}>Đi mỗi ngày (km)<input name="distance" type="number" min="1" max="1500" placeholder="Ví dụ: 30" className={field}/></label>
      <label className={`${label} sm:col-span-2`}>Ưu tiên<select name="priority" className={field}><option>Phù hợp ngân sách</option><option>Đi xa, thuận tiện sạc</option><option>Gọn nhẹ, dễ di chuyển</option><option>Không gian và tiện nghi</option><option>Chi phí sử dụng</option></select></label>
      <label className={`${label} sm:col-span-2`}>Hãng, mẫu xe hoặc yêu cầu khác<textarea name="notes" rows={2} maxLength={300} placeholder="Ví dụ: thích VinFast, cần xe có thể trao đổi..." className="mt-2 w-full min-w-0 rounded-xl border border-violet-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"/></label>
    </div>
    {error ? <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
    <button type="submit" className="mt-4 w-full rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-500 px-4 py-3 text-sm font-bold text-white transition hover:from-violet-700 hover:to-fuchsia-600">Nhận tư vấn phù hợp</button>
  </form>;
}
