import { ArrowUpRight, Bike, Check, CheckCircle2, CreditCard, HandCoins, MapPin, RefreshCw, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "@ebike/shared-code/hooks";
import { formatMarketplacePrice, marketplaceAPI, resolveMarketplaceMediaUrl } from "../services/marketplace";
import { marketplaceOfferStatusLabel, marketplacePaymentStatusLabel, marketplaceTransactionStatusLabel, marketplaceStatusTone, marketplaceTransactionProgress } from "../../../shared-code/src/utils/marketplaceStatus";
import MarketplaceHandoverPanel from "../components/MarketplaceHandoverPanel";
import MarketplaceTradeDetails from "../components/MarketplaceTradeDetails";
import MarketplaceTradePaymentActions from "../components/MarketplaceTradePaymentActions";
import MarketplaceOfferActions from "../components/MarketplaceOfferActions";
import { orderMarketplaceOffers, type MarketplaceOffer } from "../../../shared-code/src/utils/marketplaceOfferNegotiation";
import "../styles/marketplace-deals.css";

type Row = Record<string, unknown>;
const money = (value: unknown) => formatMarketplacePrice(Number(value || 0));
const valueOrMissing = (value: unknown) => value ? String(value) : "Chưa cập nhật";

function VehicleImage({ row }: { row: Row }) {
  const [failed, setFailed] = useState(false);
  const image = typeof row.listingImageUrl === "string" ? row.listingImageUrl : "";
  useEffect(() => setFailed(false), [image]);
  const content = image && !failed
    ? <img src={resolveMarketplaceMediaUrl(image)} alt={`Ảnh xe ${row.listingTitle || ""}`} loading="lazy" onError={() => setFailed(true)} />
    : <div className="deals-photo__empty"><Bike size={42} strokeWidth={1.4} /><span>Chưa có ảnh xe</span></div>;
  return row.listingPublicId ? <Link to={`/listing/${row.listingPublicId}`} className="deals-photo" aria-label={`Xem xe ${row.listingTitle}`}>{content}<span className="deals-photo__link">Xem tin đăng <ArrowUpRight size={14} /></span></Link> : <div className="deals-photo">{content}</div>;
}

function Status({ value, payment = false, offer = false }: { value: unknown; payment?: boolean; offer?: boolean }) {
  return <span className={`deals-status deals-status--${marketplaceStatusTone(value)}`}><span />{payment ? marketplacePaymentStatusLabel(value) : offer ? marketplaceOfferStatusLabel(value) : marketplaceTransactionStatusLabel(value)}</span>;
}

function Progress({ status }: { status: unknown }) {
  const completed = marketplaceTransactionProgress(status);
  if (completed == null) return null;
  return <ol className="deals-progress" aria-label="Tiến độ giao dịch">{["Chốt giá", "Thanh toán", "Bàn giao"].map((label, index) => <li key={label} className={index < completed ? "is-done" : index === completed ? "is-current" : ""} aria-current={index === completed ? "step" : undefined}><span>{index < completed ? <Check size={13} /> : index + 1}</span>{label}</li>)}</ol>;
}

const MarketplaceDealsPage = () => {
  const { user } = useAuth();
  const { transactionId } = useParams();
  const [offers, setOffers] = useState<MarketplaceOffer[]>([]);
  const [search] = useSearchParams();
  const selectedOffer = search.get("offer") || undefined;
  const [transactions, setTransactions] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const locked = useRef(false);
  const load = async () => {
    setError(""); setLoading(true);
    try {
      const [nextOffers, nextTransactions] = await Promise.all([marketplaceAPI.myOffers(), marketplaceAPI.myTransactions()]);
      setOffers(nextOffers); setTransactions(nextTransactions);
    } catch { setError("Chưa tải được giao dịch. Hãy kiểm tra kết nối và thử lại."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (selectedOffer && !loading) document.getElementById("offer-" + selectedOffer)?.scrollIntoView({ block: "center" });
  }, [selectedOffer, loading]);
  const act = async (key: string, action: () => Promise<unknown>) => {
    if (locked.current) return;
    locked.current = true; setBusy(key); setError("");
    try { await action(); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Thao tác chưa thể hoàn tất. Hãy thử lại."); }
    finally { locked.current = false; setBusy(""); }
  };

  const waiting = offers.filter(row => row.status === "PENDING").length;
  const active = transactions.filter(row => !["COMPLETED", "CANCELLED", "REFUNDED"].includes(String(row.status))).length;
  const completed = transactions.filter(row => row.status === "COMPLETED").length;
  return <main className="deals-page"><div className="deals-container">
    <header className="deals-hero">
      <div className="deals-hero__intro"><span className="deals-eyebrow"><ShieldCheck size={16} /> TRUNG TÂM GIAO DỊCH</span><h1>Giao dịch của bạn</h1><p>Mỗi chiếc xe, một hành trình mới. Theo dõi đề nghị, thanh toán và bàn giao tại một nơi.</p>
        <div className="deals-toolbar"><button type="button" disabled={loading || !!busy} onClick={() => void load()}><RefreshCw size={16} className={loading ? "deals-spinning" : ""} />Làm mới</button><Link to="/exchanges">Đề nghị trao đổi xe <ArrowUpRight size={16} /></Link></div>
      </div>
      <div className="deals-stats" aria-label="Tổng quan giao dịch">{[{ label: "Chờ phản hồi", count: waiting, icon: HandCoins }, { label: "Đang theo dõi", count: active, icon: CreditCard }, { label: "Đã hoàn tất", count: completed, icon: CheckCircle2 }].map(({ label, count, icon: Icon }) => <div key={label}><Icon size={21} /><strong>{loading ? "—" : count}</strong><span>{label}</span></div>)}</div>
    </header>
    {error && <div className="deals-alert" role="alert">{error}{!user && <Link to="/auth">Đăng nhập</Link>}</div>}
    {loading && <p className="deals-loading" role="status">Đang tải giao dịch của bạn...</p>}
    <section className="deals-section" aria-labelledby="offers-heading"><div className="deals-section__heading"><div><span className="deals-section__icon"><HandCoins size={21} /></span><div><h2 id="offers-heading">Đề nghị mua bán <span>{offers.length}</span></h2><p>Giá đề nghị và phản hồi giữa hai bên.</p></div></div></div>
      <div className="deals-list">{orderMarketplaceOffers(offers, selectedOffer).map(offer => {
        const seller = Number(offer.sellerId) === Number(user?.id);
        return <article key={offer.publicId} id={"offer-" + offer.publicId} className={`deals-card ${offer.publicId === selectedOffer ? "ring-2 ring-violet-500" : ""}`}>
          <VehicleImage row={offer} />
          <div className="deals-card__body"><div className="deals-card__top"><span className="deals-role">{seller ? "Bạn là người bán" : "Bạn là người mua"}</span><Status value={offer.status} offer /></div>
            <h3>{offer.listingPublicId ? <Link to={`/listing/${offer.listingPublicId}`}>{String(offer.listingTitle)}</Link> : String(offer.listingTitle)}</h3>
            <div className="deals-meta"><span><UserRound size={14} />{seller ? "Người mua" : "Người bán"}: {valueOrMissing(seller ? offer.buyerName : offer.sellerName)}</span>{!!offer.listingProvince && <span><MapPin size={14} />{String(offer.listingProvince)}</span>}</div>
            <dl className="deals-amounts"><div><dt>Giá đề nghị</dt><dd>{money(offer.amount)}</dd></div><div><dt>Tiền cọc dự kiến</dt><dd>{money(offer.depositAmount)}</dd></div></dl>
            {offer.expiresAt && offer.status === "PENDING" && <p className="text-sm text-slate-600">Hạn phản hồi · {new Date(offer.expiresAt).toLocaleString("vi-VN")}</p>}
            {offer.parentOfferPublicId && <Link to={"/deals?offer=" + offer.parentOfferPublicId} className="text-sm font-semibold text-violet-700">Xem đề nghị trước</Link>}
            {!!offer.message && <p className="deals-message">{String(offer.message)}</p>}
            {seller && <details className="deals-contact"><summary>Thông tin liên hệ người mua</summary><div><p><b>Họ tên:</b> {valueOrMissing(offer.buyerName)}</p><p><b>Điện thoại:</b> {valueOrMissing(offer.buyerPhone)}</p><p><b>Email:</b> {valueOrMissing(offer.buyerEmail)}</p><p><b>Nơi ở:</b> {valueOrMissing(offer.buyerAddress)}</p></div></details>}
            <MarketplaceOfferActions offer={offer} viewerId={user?.id == null ? undefined : Number(user.id)} busy={!!busy}
              act={task => act(offer.publicId, task)} />
          </div>
        </article>;
      })}</div>
      {!offers.length && !loading && <div className="deals-empty"><HandCoins size={32} /><h3>Chưa có đề nghị mua bán</h3><p>Các đề nghị bạn gửi hoặc nhận sẽ xuất hiện ở đây.</p><Link to="/">Khám phá xe <ArrowUpRight size={15} /></Link></div>}
    </section>
    <section className="deals-section" aria-labelledby="transactions-heading"><div className="deals-section__heading"><div><span className="deals-section__icon deals-section__icon--green"><CreditCard size={21} /></span><div><h2 id="transactions-heading">Thanh toán & bàn giao <span>{transactions.length}</span></h2><p>Theo dõi từng bước đến khi nhận xe.</p></div></div></div>
      {transactionId && !loading && !error && !transactions.some(tx => tx.publicId === transactionId) &&
        <p className="deals-alert" role="status">Không tìm thấy giao dịch trong tài khoản này.</p>}
      <div className="deals-list">{transactions.map(tx => {
        const seller = Number(tx.sellerId) === Number(user?.id);
        return <article key={String(tx.publicId)} className="deals-card deals-card--transaction">
          <VehicleImage row={tx} />
          <div className="deals-card__body"><div className="deals-card__top"><span className="deals-reference">{String(tx.transactionNumber || "Giao dịch")}</span><Status value={tx.status} /></div>
            <h3>{tx.listingPublicId ? <Link to={`/listing/${tx.listingPublicId}`}>{String(tx.listingTitle)}</Link> : String(tx.listingTitle)}</h3>
            <div className="deals-meta"><span className="deals-role">{seller ? "Bạn là người bán" : "Bạn là người mua"}</span><span><UserRound size={14} />{seller ? "Người mua" : "Người bán"}: {valueOrMissing(seller ? tx.buyerName : tx.sellerName)}</span></div>
            <dl className="deals-amounts"><div><dt>Giá chốt</dt><dd>{money(tx.agreedPrice)}</dd></div><div><dt>Tiền cọc thỏa thuận</dt><dd>{money(tx.depositAmount)}</dd></div></dl>
            <Progress status={tx.status} />
            {!!tx.paymentReference && <div className="deals-payment"><div className="deals-payment__heading"><span><CreditCard size={16} />{tx.paymentProvider === "CASH_ON_DELIVERY" ? "Tiền mặt khi nhận xe" : tx.paymentStage === "DEPOSIT" ? "Chuyển khoản tiền cọc" : "Chuyển khoản phần còn lại"}</span><strong>{money(tx.paymentAmount)}</strong></div><div className="deals-payment__details"><span>Mã thanh toán: <b>{String(tx.paymentReference)}</b></span><Status value={tx.paymentStatus} payment /></div></div>}
            <div className="deals-card__actions">{user && <MarketplaceTradePaymentActions transaction={tx}
              transactionId={String(tx.publicId)} viewerId={Number(user.id)} busy={!!busy} act={task => act(String(tx.publicId), task)} />}</div>
            {user && (seller || Number(tx.buyerId) === Number(user.id)) && <MarketplaceHandoverPanel
              transaction={tx} transactionId={String(tx.publicId)} status={String(tx.status)}
              buyer={!seller} busy={!!busy} act={task => act(String(tx.publicId), task)} />}
            <Link to={transactionId === tx.publicId ? "/deals" : "/deals/" + tx.publicId} className="mt-3 inline-block text-sm font-semibold text-violet-700">
              {transactionId === tx.publicId ? "Thu gọn chi tiết" : "Xem lịch sử và xử lý giao dịch"}
            </Link>
            {transactionId && transactionId === tx.publicId && <MarketplaceTradeDetails key={transactionId} id={transactionId} viewerId={user?.id == null ? undefined : Number(user.id)} busy={!!busy} onChange={load} />}
          </div>
        </article>;
      })}</div>
      {!transactions.length && !loading && <div className="deals-empty"><CreditCard size={32} /><h3>Chưa có giao dịch</h3><p>Khi đề nghị được chấp nhận, bạn có thể theo dõi thanh toán và bàn giao tại đây.</p></div>}
    </section>
  </div></main>;
};
export default MarketplaceDealsPage;
