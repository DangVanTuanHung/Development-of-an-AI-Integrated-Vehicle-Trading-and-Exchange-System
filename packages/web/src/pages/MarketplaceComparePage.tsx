import {useEffect,useState} from "react";
import {Link,useSearchParams} from "react-router-dom";
import {useAuth} from "@ebike/shared-code/hooks";
import {discoveryAPI,errorMessage,readComparison} from "../services/community";
import {formatMarketplacePrice as money,type MarketplaceListing} from "../services/marketplace";
import { recommendFromFacts } from "../../../shared-code/src/utils/comparisonInsights";
import { useListingComparison } from "../components/ListingComparisonSelection";
import VehicleThumbnail from "../components/VehicleThumbnail";
import {actionButton} from "../components/CommunityActions";
export default function MarketplaceComparePage(){
 const { remove, replace } = useListingComparison();
 const {isAuthenticated}=useAuth();const [params,setParams]=useSearchParams();const [items,setItems]=useState<MarketplaceListing[]>([]),[status,setStatus]=useState("");const [loading,setLoading]=useState(false);const ids=params.get("ids")?.split(",").filter(Boolean).slice(0,3)||readComparison();
 const [budget, setBudget] = useState("");
 const [priority, setPriority] = useState("BALANCED");
 const budgetLimit = budget && Number(budget) > 0 ? Number(budget) : undefined;
 const recommendation = recommendFromFacts(items, budgetLimit, priority);
 const suggested = items.find(item => item.publicId === recommendation.publicId);
 const comparisonIds = ids.join(",");
 useEffect(() => {
   let active = true;
   setItems([]);
   setStatus("");
   if (ids.length < 2) { setLoading(false); return; }
   setLoading(true);
   void discoveryAPI.compare(ids)
     .then(result => { if (active) setItems(result); })
     .catch(error => { if (active) setStatus(errorMessage(error)); })
     .finally(() => { if (active) setLoading(false); });
   return () => { active = false; };
 }, [comparisonIds]);
 const rows:Array<[string,(x:MarketplaceListing)=>string]>=[["Giá",x=>money(x.price)],["Hãng / dòng",x=>[x.brandName,x.modelName].filter(Boolean).join(" ")||"—"],["Năm sản xuất",x=>String(x.manufactureYear||"—")],["Quãng đường",x=>x.mileageKm!=null?x.mileageKm+" km":"—"],["Nhiên liệu",x=>({GASOLINE:"Xăng",DIESEL:"Dầu diesel",ELECTRIC:"Điện",HYBRID:"Hybrid"} as Record<string,string>)[x.fuelType||""]||x.fuelType||"—"],["Tình trạng",x=>({NEW:"Mới",LIKE_NEW:"Như mới",USED:"Đã sử dụng",RESTORED:"Phục hồi",DAMAGED:"Cần sửa chữa"} as Record<string,string>)[x.condition]||x.condition],["Hộp số",x=>x.transmission||"—"],["Số chỗ",x=>String(x.seats||"—")],["Khu vực",x=>x.province],["Trạng thái tin",x=>({PUBLISHED:"Đang đăng",RESERVED:"Đang giao dịch",SOLD:"Đã bán",EXCHANGED:"Đã trao đổi"} as Record<string,string>)[x.status]||x.status]];
 return <main className="px-5 pb-20 pt-32"><div className="mx-auto max-w-6xl"><h1 className="text-3xl font-bold">So sánh tin xe Marketplace</h1><p className="my-4">Chọn từ 2 đến 3 tin xe. Ô trống nghĩa là người đăng chưa cung cấp thông tin.</p><div className="my-4 flex flex-wrap gap-3"><Link className={actionButton} to="/search">Chọn thêm xe</Link><button className={actionButton} onClick={async()=>{try{const url=new URL(location.href);url.searchParams.set("ids",ids.join(","));await navigator.clipboard.writeText(url.toString());setStatus("Đã sao chép đường dẫn so sánh.");}catch{setStatus("Bạn có thể sao chép đường dẫn trên thanh địa chỉ.");}}}>Chia sẻ so sánh</button>{isAuthenticated&&<><button className={actionButton} disabled={loading || items.length < 2} onClick={async()=>{try{await discoveryAPI.saveComparison(ids);replace(items);setStatus("Đã lưu danh sách so sánh vào tài khoản.");}catch(e){setStatus(errorMessage(e));}}}>Lưu danh sách so sánh</button><button className={actionButton} onClick={async()=>{try{const saved=await discoveryAPI.comparison();setParams({ids:saved.join(",")});setStatus(saved.length?"Đã tải danh sách.":"Chưa có danh sách đã lưu.");}catch(e){setStatus(errorMessage(e));}}}>Tải danh sách đã lưu</button></>}</div>{status&&<p role="status" className="mb-4 text-violet-700">{status}</p>}{loading ? <p role="status" className="my-4">Đang tải thông tin xe...</p> : ids.length < 2 ? <p className="my-4">Cần chọn ít nhất 2 xe để so sánh.</p> : !status && items.length < 2 ? <p className="my-4">Một số tin xe không còn công khai.</p> : null}{items.length >= 2 && <section className="my-5 rounded-2xl border border-violet-100 bg-violet-50 p-5" aria-label="Gợi ý chọn xe">
   <h2 className="text-xl font-bold">Gợi ý theo ngân sách và ưu tiên</h2>
   <div className="mt-3 grid gap-3 sm:grid-cols-2">
     <label className="text-sm font-semibold">Ngân sách tối đa (₫)
       <input type="number" min="1" inputMode="numeric" value={budget} onChange={event => setBudget(event.target.value)} className="input-base mt-1 w-full" />
     </label>
     <label className="text-sm font-semibold">Điều bạn ưu tiên
       <select value={priority} onChange={event => setPriority(event.target.value)} className="input-base mt-1 w-full">
         <option value="BALANCED">Cân bằng</option><option value="PRICE">Giá thấp</option><option value="MILEAGE">Ít km</option>
         <option value="YEAR">Đời xe mới</option><option value="RANGE">Tầm hoạt động xa</option>
       </select>
     </label>
   </div>
   <div className="mt-4" aria-live="polite">
     <h3 className="font-bold">{recommendation.heading}</h3>
     {suggested && <Link className="font-semibold text-violet-700" to={`/listing/${suggested.publicId}`}>{suggested.title}</Link>}
     <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{recommendation.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
   </div>
 </section>}
 <div className="overflow-x-auto"><table className="w-full border-collapse text-sm"><thead><tr><th className="border p-4 text-left">Thông tin</th>{items.map(x=><th key={x.publicId} className="min-w-56 border p-4"><VehicleThumbnail url={x.imageUrl} alt={x.title} className="mx-auto mb-3 h-28 w-40" /><Link className="text-violet-700" to={`/listing/${x.publicId}`}>{x.title}</Link><button className={actionButton+" mt-3 block"} onClick={()=>{const next=ids.filter(id=>id!==x.publicId);remove(x.publicId);setParams({ids:next.join(",")});}}>Bỏ xe</button></th>)}</tr></thead><tbody>{rows.map(([label,value])=><tr key={label}><th className="border bg-violet-50 p-4 text-left">{label}</th>{items.map(x=><td className="border p-4" key={x.publicId}>{value(x)}</td>)}</tr>)}</tbody></table></div></div></main>;
}
