import {useEffect,useState} from "react";
import {Link,Navigate} from "react-router-dom";
import {useAuth} from "@ebike/shared-code/hooks";
import {tradeAPI,tradeError,tradeLabels,refundPolicy,type Offer,type TradeSummary} from "../services/trades";
import {formatMarketplacePrice as money} from "../services/marketplace";
import OfferComposer from "../components/OfferComposer";

function OfferCard({offer,userId,onRefresh}:{offer:Offer;userId:number;onRefresh:()=>Promise<void>}){
  const [counter,setCounter]=useState(false);const [accepted,setAccepted]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  const act=async(action:()=>Promise<unknown>)=>{setBusy(true);setError("");try{await action();await onRefresh();}catch(e){setError(tradeError(e));}finally{setBusy(false);}};
  const pending=offer.status==="PENDING";const proposer=Number(offer.proposedBy)===userId;
  return <article className="rounded-2xl border border-violet-100 bg-white p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><Link to={`/listing/${offer.listingPublicId}`} className="text-lg font-bold text-violet-800">{offer.listingTitle}</Link><p className="mt-2 text-sm text-slate-500">Người mua: {offer.buyerName} · Người bán: {offer.sellerName}</p></div><span className="rounded-full bg-violet-50 px-3 py-2 text-xs font-bold">{tradeLabels[offer.status]||offer.status}</span></div>
    <p className="mt-3 font-bold">Giá trị xe: {money(Number(offer.amount))} · Cọc: {money(Number(offer.depositAmount))}</p>
    {offer.exchangeListingPublicId&&<p className="mt-2 text-sm">Xe trao đổi: <Link className="font-bold text-violet-700 underline" to={`/listing/${offer.exchangeListingPublicId}`}>{offer.exchangeListingTitle}</Link> · Giá trị {money(Number(offer.exchangeValue))}</p>}
    {offer.message&&<p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">{offer.message}</p>}<p className="mt-3 text-xs text-slate-400">Hết hạn: {new Date(offer.expiresAt).toLocaleString("vi-VN")}{offer.parentOfferId?" · Đề nghị thương lượng thay thế":""}</p>
    {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}
    {pending&&<div className="mt-4 space-y-3">{proposer?<button disabled={busy} onClick={()=>void act(()=>tradeAPI.withdraw(offer.publicId))} className="rounded-xl border px-4 py-2 font-bold">Rút đề nghị</button>:<><details className="text-sm text-slate-500"><summary className="cursor-pointer font-bold">Điều kiện hủy và hoàn tiền</summary><p className="mt-2 leading-6">{refundPolicy}</p></details><label className="flex gap-2 text-sm"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/>Tôi đồng ý điều kiện hủy và hoàn tiền.</label><div className="flex flex-wrap gap-3"><button disabled={busy||!accepted} onClick={()=>void act(()=>tradeAPI.accept(offer.publicId))} className="rounded-xl bg-violet-700 px-4 py-2 font-bold text-white disabled:opacity-40">Chấp nhận đề nghị</button><button disabled={busy} onClick={()=>setCounter(x=>!x)} className="rounded-xl border px-4 py-2 font-bold">Thương lượng lại</button><button disabled={busy} onClick={()=>void act(()=>tradeAPI.reject(offer.publicId))} className="rounded-xl border border-red-200 px-4 py-2 font-bold text-red-700">Từ chối</button></div></>}
    {counter&&<OfferComposer listingId={offer.listingPublicId} price={Number(offer.amount)} counter={offer} onSuccess={()=>{setCounter(false);void onRefresh();}} onCancel={()=>setCounter(false)}/>}</div>}
  </article>;
}
export default function MarketplaceDealsPage(){
  const {user,isAuthenticated,isBootstrapping}=useAuth();const [offers,setOffers]=useState<Offer[]>([]);const [transactions,setTransactions]=useState<TradeSummary[]>([]);const [error,setError]=useState("");const [loading,setLoading]=useState(true);const [filter,setFilter]=useState("ALL");
  const [tradeKind, setTradeKind] = useState<"all" | "sale" | "exchange">("all");
  const load=async()=>{setLoading(true);setError("");try{const [o,t]=await Promise.all([tradeAPI.offers(),tradeAPI.mine()]);setOffers(o);setTransactions(t);}catch(e){setError(tradeError(e));}finally{setLoading(false);}};
  useEffect(()=>{if(isAuthenticated)void load();},[isAuthenticated]);
  if(isBootstrapping)return <p className="pt-32 text-center">Đang kiểm tra đăng nhập...</p>;
  if(!isAuthenticated)return <Navigate to="/auth" replace state={{from:"/deals"}}/>;
  const uid=Number(user?.id);const visible=offers.filter(o=>filter==="ALL"||filter==="PENDING"&&o.status==="PENDING"||filter==="SENT"&&Number(o.proposedBy)===uid||filter==="RECEIVED"&&Number(o.proposedBy)!==uid);
  const visibleTrades = transactions.filter(transaction => {
    const isExchange = Number(transaction.exchangeValue) > 0;
    return tradeKind === "all" || (tradeKind === "exchange" ? isExchange : !isExchange);
  });
  return <main className="min-h-screen bg-[#fff8f5] px-5 pb-24 pt-32"><div className="mx-auto max-w-6xl"><div className="flex items-center justify-between gap-4"><h1 className="text-3xl font-extrabold">Đề nghị & giao dịch</h1><button onClick={()=>void load()} className="rounded-xl border bg-white px-4 py-2 font-bold">Làm mới</button></div><p className="mt-3 text-slate-500">Thương lượng, theo dõi tiền cọc và bàn giao với xác nhận của cả hai bên.</p>{error&&<p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
    <section className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Giao dịch của tôi</h2>
        <select aria-label="Lọc loại giao dịch" value={tradeKind} onChange={event => setTradeKind(event.target.value as typeof tradeKind)} className="rounded-xl border bg-white px-4 py-2">
          <option value="all">Tất cả giao dịch</option>
          <option value="sale">Mua bán</option>
          <option value="exchange">Trao đổi xe</option>
        </select>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">{visibleTrades.map(tx=><Link key={tx.publicId} to={`/deals/${tx.publicId}`} className="rounded-2xl border border-violet-100 bg-white p-5 hover:border-violet-400"><p className="text-xs font-bold text-violet-700">{Number(tx.exchangeValue) > 0 ? "Trao đổi xe" : "Mua bán"} · {tx.transactionNumber}</p><h3 className="mt-2 text-lg font-bold">{tx.listingTitle}</h3><p className="mt-2 text-sm">{tradeLabels[tx.status]||tx.status}</p><p className="mt-2 text-sm text-slate-500">Tiền thanh toán/bù: {money(Number(tx.payableAmount))}</p><span className="mt-4 block text-sm font-bold text-violet-700">Mở chi tiết giao dịch →</span></Link>)}{!visibleTrades.length && !loading && !error && <p className="p-5 text-slate-500">Không có giao dịch phù hợp.</p>}</div></section>
    <section className="mt-10"><div className="flex flex-wrap justify-between gap-3"><h2 className="text-2xl font-bold">Đề nghị mua / trao đổi</h2><select aria-label="Lọc đề nghị" value={filter} onChange={e=>setFilter(e.target.value)} className="rounded-xl border bg-white px-4 py-2"><option value="ALL">Tất cả</option><option value="PENDING">Đang chờ</option><option value="SENT">Tôi gửi</option><option value="RECEIVED">Tôi nhận</option></select></div><div className="mt-4 space-y-4">{visible.map(offer=><OfferCard key={offer.publicId} offer={offer} userId={uid} onRefresh={load}/>)}{!visible.length&&!loading&&<p className="p-5 text-slate-500">Không có đề nghị phù hợp.</p>}{loading&&<p role="status">Đang tải...</p>}</div></section>
  </div></main>;
}
