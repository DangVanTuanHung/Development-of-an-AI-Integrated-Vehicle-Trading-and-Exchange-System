import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeftRight, CalendarDays, CheckCircle2, Clock3, RefreshCw, ShieldCheck } from "lucide-react";
import { useAuth } from "@ebike/shared-code/hooks";
import { exchangeAPI, type ExchangeDetail, type ExchangePayer, type ExchangeTransactionStatus } from "../services/exchanges";
import { formatMarketplacePrice, marketplaceAPI, resolveMarketplaceMediaUrl, type MarketplaceListing } from "../services/marketplace";

const openRequests = new Set(["PENDING", "COUNTERED"]);
const stages: { status: ExchangeTransactionStatus; label: string }[] = [
  { status: "AGREED", label: "Đã thỏa thuận" },
  { status: "VIEWING_PENDING", label: "Chờ xem xe" },
  { status: "INSPECTION_PENDING", label: "Chờ kiểm tra xe và giấy tờ" },
  { status: "PAYMENT_PENDING", label: "Chờ xử lý tiền bù" },
  { status: "HANDOVER_PENDING", label: "Chờ bàn giao" },
  { status: "COMPLETED", label: "Hoàn thành" },
];
const requestLabels: Record<string, string> = {
  PENDING: "Chờ phản hồi", COUNTERED: "Có đề nghị lại", AGREED: "Đã thỏa thuận", REJECTED: "Đã từ chối",
  WITHDRAWN: "Đã rút", EXPIRED: "Hết hiệu lực", CANCELLED: "Đã hủy", COMPLETED: "Hoàn thành",
};
const errorText = (error: unknown) => error instanceof Error ? error.message : "Thao tác chưa hoàn tất. Hãy thử lại.";
const money = (amount: number) => formatMarketplacePrice(Number(amount));

export default function VehicleExchangePage() {
  const { user, isAuthenticated } = useAuth();
  const [params, setParams] = useSearchParams();
  const listingId = params.get("listing") || "";
  const requestId = params.get("request") || "";
  const me = Number(user?.id);
  const [requests, setRequests] = useState<ExchangeDetail[]>([]);
  const [detail, setDetail] = useState<ExchangeDetail | null>(null);
  const [target, setTarget] = useState<MarketplaceListing | null>(null);
  const [mine, setMine] = useState<MarketplaceListing[]>([]);
  const [chosen, setChosen] = useState("");
  const [payer, setPayer] = useState<ExchangePayer>("NONE");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [counterOpen, setCounterOpen] = useState(false);
  const [counterPayer, setCounterPayer] = useState<ExchangePayer>("NONE");
  const [counterAmount, setCounterAmount] = useState("");
  const [counterMessage, setCounterMessage] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) { setLoading(false); return; }
    let active = true;
    setLoading(true);setError("");
    void Promise.all([exchangeAPI.list(), marketplaceAPI.ownListings(), listingId ? marketplaceAPI.detail(listingId) : Promise.resolve(null)])
      .then(async ([items, own, selected]) => {
        if (!active) return;
        setRequests(items);setMine(own);setTarget(selected);
        setChosen(current => own.some(item => item.publicId === current && item.publicId !== listingId && item.status === "PUBLISHED" && item.exchangeAllowed)
          ? current : own.find(item => item.publicId !== listingId && item.status === "PUBLISHED" && item.exchangeAllowed)?.publicId || "");
        if (requestId) {
          const selectedRequest = items.find(item => item.publicId === requestId) || await exchangeAPI.detail(requestId);
          if (active) setDetail(selectedRequest);
        }
        else setDetail(null);
      })
      .catch(err => { if (active) setError(errorText(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isAuthenticated, listingId, requestId]);

  const refresh = async () => {
    const items = await exchangeAPI.list();setRequests(items);
    if (requestId) setDetail(items.find(item => item.publicId === requestId) || await exchangeAPI.detail(requestId));
  };
  const act = async (action: () => Promise<ExchangeDetail>) => {
    setBusy(true);setError("");
    try { const next = await action();setDetail(next);setCounterOpen(false);await refresh(); }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  };
  const send = async (event: FormEvent) => {
    event.preventDefault();setError("");
    const value = payer === "NONE" ? 0 : Number(amount);
    if (!chosen || !Number.isSafeInteger(value) || value < 0 || payer !== "NONE" && value === 0) {
      setError("Chọn xe của bạn và nhập số tiền bù hợp lệ.");return;
    }
    setBusy(true);
    try {
      const next = await exchangeAPI.create({ offeredListingId: chosen, requestedListingId: listingId, payer, amount: value, message });
      setDetail(next);setParams({ request: next.publicId });
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  };
  const counter = async (event: FormEvent) => {
    event.preventDefault();if (!detail) return;
    const value = counterPayer === "NONE" ? 0 : Number(counterAmount);
    if (!Number.isSafeInteger(value) || value < 0 || counterPayer !== "NONE" && value === 0) {
      setError("Nhập số tiền bù hợp lệ hoặc chọn Không có tiền bù.");return;
    }
    await act(() => exchangeAPI.counter(detail.publicId, { payer: counterPayer, amount: value, message: counterMessage }));
  };

  if (!isAuthenticated) return <main className="min-h-screen bg-[#fff8f5] px-5 pb-20 pt-32"><div className="mx-auto max-w-5xl rounded-3xl bg-white p-8"><h1 className="text-3xl font-black">Trao đổi xe</h1><p className="mt-3 text-slate-600">Đăng nhập để gửi đề nghị và theo dõi giao dịch trao đổi.</p><Link to="/auth" state={{ from: `/exchanges${listingId ? `?listing=${listingId}` : ""}` }} className="mt-5 inline-block rounded-xl bg-violet-700 px-5 py-3 font-bold text-white">Đăng nhập</Link></div></main>;

  const eligible = mine.filter(item => item.status === "PUBLISHED" && item.exchangeAllowed && item.publicId !== listingId);
  const offer = detail?.offers[detail.offers.length - 1];
  const isInitiator = detail?.initiatorId === me;
  const responder = !!detail && openRequests.has(detail.status) && offer?.proposerId !== me;
  const tx = detail?.transaction;
  const payerName = (payerId: number | null) => payerId == null ? "Không có tiền bù" : payerId === detail?.initiatorId ? detail.initiatorName + " trả tiền bù" : detail?.recipientName + " trả tiền bù";
  const payerOptions = (value: ExchangePayer, change: (next: ExchangePayer) => void, creating: boolean) => {
    const selfRole = creating || isInitiator ? "INITIATOR" : "RECIPIENT";
    const otherRole = selfRole === "INITIATOR" ? "RECIPIENT" : "INITIATOR";
    return <div className="grid gap-2 sm:grid-cols-3">{[
      { id: selfRole, label: "Tôi trả tiền bù" },
      { id: otherRole, label: "Đối phương trả tiền bù" },
      { id: "NONE", label: "Không có tiền bù" },
    ].map(option => <label key={option.id} className={`cursor-pointer rounded-xl border p-3 text-sm font-semibold ${value === option.id ? "border-violet-600 bg-violet-50 text-violet-800" : "border-slate-200 bg-white text-slate-600"}`}><input type="radio" className="mr-2 accent-violet-700" checked={value === option.id} onChange={() => change(option.id as ExchangePayer)} />{option.label}</label>)}</div>;
  };
  const vehicle = (name: string, price: number, image: string | null, id: string, label: string) => <Link to={`/listing/${id}`} className="flex min-w-0 items-center gap-4 rounded-2xl border border-violet-100 bg-white p-4 hover:border-violet-400">
    <div className="h-24 w-28 shrink-0 overflow-hidden rounded-xl bg-violet-50">{image && <img src={resolveMarketplaceMediaUrl(image)} alt={name} className="h-full w-full object-cover" />}</div>
    <div className="min-w-0"><p className="text-xs font-bold uppercase text-violet-600">{label}</p><h3 className="mt-1 truncate font-extrabold text-slate-900">{name}</h3><p className="mt-1 text-sm text-slate-600">{money(price)}</p></div>
  </Link>;

  return <main className="min-h-screen bg-[#fff8f5] px-5 pb-24 pt-32"><div className="mx-auto max-w-6xl">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-violet-600">Không sử dụng AI</p><h1 className="mt-2 text-4xl font-black tracking-tight text-slate-950">Trao đổi xe</h1><p className="mt-3 text-slate-600">Hai bên chọn xe, thương lượng tiền bù và cùng xác nhận từng bước bàn giao.</p></div><button type="button" onClick={() => void refresh().catch(err => setError(errorText(err)))} className="flex items-center gap-2 rounded-xl border border-violet-200 bg-white px-4 py-3 font-bold text-violet-700"><RefreshCw size={17} />Làm mới</button></div>
    {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">{error}</p>}
    {loading && <p className="mt-8 text-slate-500">Đang tải đề nghị trao đổi...</p>}

    {target && !requestId && <section className="mt-8 rounded-3xl border border-violet-100 bg-white p-6 shadow-sm sm:p-8"><h2 className="flex items-center gap-2 text-2xl font-extrabold"><ArrowLeftRight className="text-violet-700" />Gửi đề nghị trao đổi</h2>
      {target.exchangeAllowed && target.status === "PUBLISHED" && target.sellerId !== me ? <form onSubmit={event => void send(event)} className="mt-6 space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">{vehicle(target.title,target.price,target.imageUrl || target.images[0] || null,target.publicId,"Xe muốn đổi")}
          <div className="rounded-2xl border border-violet-100 bg-violet-50 p-4"><label className="text-sm font-bold text-slate-700">Xe của bạn<select required value={chosen} onChange={event => setChosen(event.target.value)} className="mt-3 w-full rounded-xl border border-violet-200 bg-white p-3 text-sm"><option value="">Chọn xe đang đăng</option>{eligible.map(item => <option key={item.publicId} value={item.publicId}>{item.title} · {money(item.price)}</option>)}</select></label>{chosen && <p className="mt-3 text-sm text-slate-600">{money(eligible.find(item => item.publicId === chosen)?.price || 0)}</p>}</div></div>
        {!eligible.length && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Bạn cần một tin xe đang công khai và bật “Cho phép trao đổi”. <Link className="font-bold underline" to="/sell">Đăng xe của bạn</Link></p>}
        <div><h3 className="mb-3 font-extrabold">Thỏa thuận tiền bù chênh lệch</h3>{payerOptions(payer,setPayer,true)}{payer !== "NONE" && <label className="mt-4 block text-sm font-bold">Số tiền đề xuất (VNĐ)<input type="number" min="1" step="1" required value={amount} onChange={event => setAmount(event.target.value)} className="mt-2 w-full rounded-xl border border-violet-200 p-3" /></label>}<p className="mt-3 text-xs text-slate-500">Tiền bù do hai bên đề xuất, không tự tính theo chênh lệch giá tin đăng. Chưa có khoản thanh toán nào ở bước này.</p></div>
        <label className="block text-sm font-bold">Lời nhắn cho người nhận<textarea maxLength={1000} rows={3} value={message} onChange={event => setMessage(event.target.value)} className="mt-2 w-full rounded-xl border border-violet-200 p-3" placeholder="Ví dụ: Hai bên có thể xem xe và giấy tờ trước khi bàn giao." /></label>
        <button disabled={busy || !eligible.length || !chosen} className="rounded-xl bg-violet-700 px-6 py-3 font-extrabold text-white disabled:opacity-50">{busy ? "Đang gửi..." : "Gửi đề nghị trao đổi"}</button>
      </form> : <p className="mt-5 rounded-xl bg-amber-50 p-4 text-amber-800">Tin này không nhận trao đổi hoặc do bạn đăng.</p>}
    </section>}

    <div className="mt-8 grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]"><aside className="h-fit rounded-3xl border border-violet-100 bg-white p-5"><h2 className="font-extrabold">Đề nghị của bạn ({requests.length})</h2><div className="mt-4 space-y-2">{requests.map(item => <button type="button" key={item.publicId} onClick={() => setParams({ request: item.publicId })} className={`w-full rounded-xl border p-3 text-left ${requestId === item.publicId ? "border-violet-500 bg-violet-50" : "border-slate-100 bg-white hover:bg-slate-50"}`}><span className="block truncate text-sm font-bold">{item.offeredTitle} ↔ {item.requestedTitle}</span><span className="mt-1 block text-xs text-violet-700">{requestLabels[item.status] || item.status}</span></button>)}{!requests.length && <p className="text-sm text-slate-500">Chưa có đề nghị nào.</p>}</div><Link to="/products" className="mt-5 block text-sm font-bold text-violet-700 underline">Tìm xe để trao đổi</Link></aside>
      <div className="min-w-0">{detail && <div className="space-y-6"><section className="rounded-3xl border border-violet-100 bg-white p-6 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-extrabold">Đề nghị trao đổi xe</h2><span className="rounded-full bg-violet-50 px-4 py-2 text-sm font-bold text-violet-700">{requestLabels[detail.status] || detail.status}</span></div><p className="mt-2 text-sm text-slate-500">{detail.initiatorName} và {detail.recipientName} · Điều kiện chỉ có hiệu lực khi người nhận phương án hiện tại chấp nhận.</p><div className="mt-5 grid gap-4 sm:grid-cols-2">{vehicle(detail.offeredTitle,detail.offeredPrice,detail.offeredImageUrl,detail.offeredListingPublicId,"Xe bên đề nghị")}{vehicle(detail.requestedTitle,detail.requestedPrice,detail.requestedImageUrl,detail.requestedListingPublicId,"Xe bên nhận")}</div></section>
        <section className="rounded-3xl border border-violet-100 bg-white p-6 shadow-sm"><h2 className="text-xl font-extrabold">Lịch sử thương lượng</h2><div className="mt-5 space-y-3">{detail.offers.map(item => <article key={item.id} className={`rounded-2xl border p-4 ${item.id === detail.currentOfferId ? "border-violet-400 bg-violet-50" : "border-slate-100"}`}><p className="text-xs font-bold uppercase text-violet-600">Phương án {item.version} · {item.proposerId === me ? "Bạn đề nghị" : "Đối phương đề nghị"}</p><p className="mt-2 font-extrabold">{item.payerId == null ? "Không có tiền bù" : `${payerName(item.payerId)} ${money(item.amount)}`}</p>{item.message && <p className="mt-2 text-sm text-slate-600">{item.message}</p>}</article>)}</div>
          {responder && <div className="mt-5 rounded-2xl border-2 border-violet-500 bg-violet-50 p-5"><h3 className="font-extrabold">Bạn cần phản hồi phương án hiện tại</h3><div className="mt-4 flex flex-wrap gap-3"><button disabled={busy} onClick={() => void act(() => exchangeAPI.accept(detail.publicId))} className="rounded-xl bg-emerald-600 px-5 py-3 font-bold text-white disabled:opacity-50">Chấp nhận thỏa thuận</button><button disabled={busy} onClick={() => setCounterOpen(value => !value)} className="rounded-xl border border-violet-400 bg-white px-5 py-3 font-bold text-violet-700">Đề nghị lại</button><button disabled={busy} onClick={() => void act(() => exchangeAPI.reject(detail.publicId))} className="rounded-xl border border-red-300 bg-white px-5 py-3 font-bold text-red-700">Từ chối</button></div>
            {counterOpen && <form onSubmit={event => void counter(event)} className="mt-5 space-y-4"><h4 className="font-bold">Điều kiện bạn đề nghị lại</h4>{payerOptions(counterPayer,setCounterPayer,false)}{counterPayer !== "NONE" && <label className="block text-sm font-bold">Số tiền bù mới (VNĐ)<input type="number" min="1" step="1" required value={counterAmount} onChange={event => setCounterAmount(event.target.value)} className="mt-2 w-full rounded-xl border border-violet-200 p-3" /></label>}<textarea maxLength={1000} rows={3} value={counterMessage} onChange={event => setCounterMessage(event.target.value)} className="w-full rounded-xl border border-violet-200 p-3" placeholder="Điều kiện khác hoặc lời nhắn" /><button disabled={busy} className="rounded-xl bg-violet-700 px-5 py-3 font-bold text-white">Gửi đề nghị lại</button></form>}
          </div>}
          {openRequests.has(detail.status) && isInitiator && <button disabled={busy} onClick={() => void act(() => exchangeAPI.withdraw(detail.publicId))} className="mt-5 text-sm font-bold text-red-700 underline">Rút đề nghị</button>}
          {openRequests.has(detail.status) && !responder && !isInitiator && <p className="mt-5 text-sm text-slate-500">Bạn đã gửi phương án mới. Chờ đối phương phản hồi.</p>}
        </section>
        {tx && <section className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm"><h2 className="flex items-center gap-2 text-xl font-extrabold"><ShieldCheck className="text-emerald-600" />Tiến độ giao dịch trao đổi</h2><p className="mt-2 text-sm text-slate-600">Đồng ý điều kiện chưa có nghĩa là đã kiểm tra, thanh toán hoặc bàn giao xe.</p><div className="mt-5 grid gap-2 sm:grid-cols-3">{stages.filter(stage => stage.status !== "PAYMENT_PENDING" || (offer?.amount || 0) > 0).map((stage,index) => <div key={stage.status} className={`rounded-xl border p-3 text-sm font-bold ${tx.status === stage.status ? "border-violet-600 bg-violet-50 text-violet-700" : stages.findIndex(item => item.status === tx.status) > stages.findIndex(item => item.status === stage.status) ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-100 text-slate-500"}`}>{index + 1}. {stage.label}</div>)}</div>
          {tx.status === "AGREED" && <button disabled={busy} onClick={() => void act(() => exchangeAPI.advance(detail.publicId,"START_VIEWING"))} className="mt-5 rounded-xl bg-violet-700 px-5 py-3 font-bold text-white">Bắt đầu bước xem xe</button>}
          {tx.status === "VIEWING_PENDING" && <button disabled={busy} onClick={() => void act(() => exchangeAPI.advance(detail.publicId,"START_INSPECTION"))} className="mt-5 rounded-xl bg-violet-700 px-5 py-3 font-bold text-white">Chuyển sang kiểm tra xe và giấy tờ</button>}
          {["VIEWING_PENDING","INSPECTION_PENDING"].includes(tx.status) && <div className="mt-5 rounded-xl bg-violet-50 p-4"><h3 className="flex items-center gap-2 font-bold"><CalendarDays size={17} />Lịch xem hai xe</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">{[
            { id: detail.offeredListingPublicId, title: detail.offeredTitle, own: isInitiator },
            { id: detail.requestedListingPublicId, title: detail.requestedTitle, own: !isInitiator },
          ].map(item => { const viewing=tx.viewings.find(entry => entry.listingPublicId === item.id && !["CANCELLED","EXPIRED"].includes(entry.status));return viewing
            ? <Link key={item.id} to={`/viewings?request=${viewing.requestPublicId}`} className="rounded-xl border border-violet-200 bg-white p-3 text-sm font-bold text-violet-700">{item.title} · Xem lịch đã gửi</Link>
            : item.own ? <p key={item.id} className="rounded-xl border border-violet-200 bg-white p-3 text-sm text-slate-600">{item.title} · Đối phương sẽ gửi lịch xem</p>
            : <Link key={item.id} to={`/viewings?listing=${item.id}&exchange=${detail.publicId}`} className="rounded-xl border border-violet-200 bg-white p-3 text-sm font-bold text-violet-700">{item.title} · Đặt lịch xem xe</Link>; })}</div></div>}
          {(["INSPECTION_PENDING","PAYMENT_PENDING","HANDOVER_PENDING"] as const).includes(tx.status as "INSPECTION_PENDING" | "PAYMENT_PENDING" | "HANDOVER_PENDING") && (() => {
            const kind = tx.status === "INSPECTION_PENDING" ? "INSPECTION" : tx.status === "PAYMENT_PENDING" ? "PAYMENT" : "HANDOVER";
            const already = tx.confirmations.some(item => item.kind === kind && item.userId === me);
            const count = tx.confirmations.filter(item => item.kind === kind).length;
            const label = kind === "INSPECTION" ? "Tôi đã kiểm tra xe và giấy tờ" : kind === "PAYMENT" ? "Tôi xác nhận đã xử lý tiền bù ngoài nền tảng" : "Tôi xác nhận đã bàn giao và nhận xe";
            return <div className="mt-5 rounded-2xl border-2 border-violet-400 bg-violet-50 p-5"><p className="font-bold">{count}/2 bên đã xác nhận bước này</p>{kind === "PAYMENT" && <p className="mt-2 text-sm text-amber-800">Xác nhận này là lời khai của hai bên, không phải xác minh thanh toán từ cổng thanh toán.</p>}<button disabled={busy || already} onClick={() => void act(() => exchangeAPI.confirm(detail.publicId,kind))} className="mt-3 rounded-xl bg-violet-700 px-5 py-3 font-bold text-white disabled:opacity-50">{already ? "Bạn đã xác nhận · Chờ đối phương" : label}</button></div>;
          })()}
          {tx.status === "CANCELLATION_REQUESTED" || tx.status === "DISPUTED" ? <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4"><p className="font-bold text-amber-900">{tx.status === "DISPUTED" ? "Có tranh chấp về việc hủy" : "Đang chờ xác nhận hủy"}</p><p className="mt-1 text-sm">{tx.cancellationReason}</p>{tx.cancellationRequestedBy !== me && <div className="mt-3 flex flex-wrap gap-3"><button disabled={busy} onClick={() => void act(() => exchangeAPI.respondCancellation(detail.publicId,true))} className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white">Đồng ý hủy</button>{tx.status === "CANCELLATION_REQUESTED" && <button disabled={busy} onClick={() => void act(() => exchangeAPI.respondCancellation(detail.publicId,false))} className="rounded-xl border border-amber-400 px-4 py-2 font-bold text-amber-800">Không đồng ý · Báo tranh chấp</button>}</div>}<Link to="/support" className="mt-3 inline-block text-sm font-bold text-violet-700 underline">Liên hệ hỗ trợ</Link></div> : null}
          {!["COMPLETED","CANCELLED","CANCELLATION_REQUESTED","DISPUTED"].includes(tx.status) && <div className="mt-6 border-t pt-4"><label className="block text-sm font-bold text-slate-700">Muốn hủy trước khi hoàn tất?<input value={cancelReason} maxLength={1000} onChange={event => setCancelReason(event.target.value)} placeholder="Nêu rõ lý do để đối phương xem xét" className="mt-2 w-full rounded-xl border border-slate-200 p-3" /></label><button disabled={busy || !cancelReason.trim()} onClick={() => void act(() => exchangeAPI.cancel(detail.publicId,cancelReason))} className="mt-3 rounded-xl border border-red-300 px-4 py-2 text-sm font-bold text-red-700 disabled:opacity-50">Gửi yêu cầu hủy</button></div>}
          <details className="mt-6 border-t pt-4"><summary className="cursor-pointer font-bold">Lịch sử trạng thái</summary><ol className="mt-3 space-y-2 text-sm text-slate-600">{tx.history.map((item,index) => <li key={index}><Clock3 size={14} className="mr-1 inline" />{item.note || item.toStatus} · {new Date(item.createdAt).toLocaleString("vi-VN")}</li>)}</ol></details>
        </section>}
      </div>}{!detail && !loading && !target && <div className="rounded-3xl border border-dashed border-violet-200 bg-white p-10 text-center text-slate-500"><CheckCircle2 className="mx-auto mb-3 text-violet-400" size={34} />Chọn một đề nghị bên trái hoặc tìm xe để gửi đề nghị mới.</div>}</div>
    </div>
  </div></main>;
}
