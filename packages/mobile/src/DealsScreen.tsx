import { useEffect, useRef, useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { mediaUrl, priceText, request } from "./api";
import { Action, ErrorNotice, Loading, Screen, errorMessage, ui } from "./ui";
import Icon from "./Icon";
import { marketplaceOfferStatusLabel, marketplacePaymentStatusLabel, marketplaceTransactionStatusLabel, marketplaceStatusTone, marketplaceTransactionProgress } from "../../shared-code/src/utils/marketplaceStatus";

type Vehicle = { listingTitle: string; listingPublicId?: string; listingImageUrl?: string | null; listingProvince?: string; buyerName?: string; sellerName?: string };
type Offer = Vehicle & { publicId: string; amount: number; depositAmount: number; status: string; sellerId: number; buyerPhone?: string; buyerEmail?: string; buyerAddress?: string; message?: string };
type Transaction = Vehicle & { publicId: string; transactionNumber: string; buyerId: number; sellerId: number; agreedPrice: number; depositAmount: number; status: string; paymentPublicId?: string; paymentStatus?: string; paymentProvider?: string; paymentStage?: string; paymentReference?: string; paymentAmount?: number };
const tones = { success: { backgroundColor: "#e7f5ed", color: "#217546" }, warning: { backgroundColor: "#fff5de", color: "#9a6411" }, danger: { backgroundColor: "#fcebed", color: "#b33547" }, neutral: { backgroundColor: "#f0edf3", color: "#80718b" } };

function Badge({ status, label }: { status: string; label: string }) {
  const tone = tones[marketplaceStatusTone(status)];
  return <View style={[s.badge, { backgroundColor: tone.backgroundColor }]}><View style={[s.dot, { backgroundColor: tone.color }]} /><Text style={[s.badgeText, { color: tone.color }]}>{label}</Text></View>;
}
function VehiclePhoto({ row, onDetail }: { row: Vehicle; onDetail?: (id: string) => void }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [row.listingImageUrl]);
  const photo = <View style={s.photoArea}>{row.listingImageUrl && !failed
    ? <Image accessibilityLabel={"Ảnh xe " + row.listingTitle} source={{ uri: mediaUrl(row.listingImageUrl) }} style={s.photo} resizeMode="contain" onError={() => setFailed(true)} />
    : <View style={s.placeholder}><Icon name="bicycle-outline" size={42} color="#b1a0c2" /><Text style={s.placeholderText}>Chưa có ảnh xe</Text></View>}
    {onDetail && row.listingPublicId ? <View style={s.photoLink}><Text style={s.photoLinkText}>Xem tin đăng</Text><Icon name="arrow-up-right-box-outline" size={14} color="#78538f" /></View> : null}
  </View>;
  return onDetail && row.listingPublicId ? <Pressable accessibilityRole="button" accessibilityLabel={"Xem xe " + row.listingTitle} onPress={() => onDetail(row.listingPublicId!)}>{photo}</Pressable> : photo;
}
function Amounts({ amount, deposit, offer }: { amount: number; deposit: number; offer?: boolean }) {
  return <View style={s.amounts}><View style={s.amountCell}><Text style={s.caption}>{offer ? "Giá đề nghị" : "Giá chốt"}</Text><Text style={s.price}>{priceText(amount)}</Text></View><View style={s.amountCell}><Text style={s.caption}>{offer ? "Tiền cọc dự kiến" : "Tiền cọc thỏa thuận"}</Text><Text style={s.deposit}>{priceText(deposit)}</Text></View></View>;
}
function Progress({ status }: { status: string }) {
  const completed = marketplaceTransactionProgress(status);
  if (completed == null) return null;
  return <View style={s.progress} accessibilityLabel="Tiến độ giao dịch">{["Chốt giá", "Thanh toán", "Bàn giao"].map((label, index) => <View key={label} style={s.step}><View style={[s.stepCircle, index < completed && s.stepDone, index === completed && s.stepCurrent]}>{index < completed ? <Icon name="checkmark" color="#35835b" size={13} /> : <Text style={[s.stepNumber, index === completed && { color: "white" }]}>{index + 1}</Text>}</View><Text style={[s.stepText, index < completed && { color: "#35835b" }, index === completed && { color: "#7c3aed" }]}>{label}</Text></View>)}</View>;
}

export default function DealsScreen({ token, userId, onExchanges, onDetail }: { token: string; userId?: number; onExchanges: () => void; onDetail?: (id: string) => void }) {
  const [offers, setOffers] = useState<Offer[]>([]); const [transactions, setTransactions] = useState<Transaction[]>([]); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [version, setVersion] = useState(0); const locked = useRef(false);
  const load = async () => { const [nextOffers, nextTransactions] = await Promise.all([request<Offer[]>("/marketplace/offers/mine", token), request<Transaction[]>("/marketplace/transactions/mine", token)]); setOffers(nextOffers); setTransactions(nextTransactions); };
  useEffect(() => { let active = true; setLoading(true); setError(""); void Promise.all([request<Offer[]>("/marketplace/offers/mine", token), request<Transaction[]>("/marketplace/transactions/mine", token)]).then(([nextOffers, nextTransactions]) => { if (active) { setOffers(nextOffers); setTransactions(nextTransactions); } }).catch(cause => { if (active) setError(errorMessage(cause)); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [token, version]);
  const act = async (path: string, body?: unknown) => { if (locked.current) return; locked.current = true; setBusy(true); setError(""); try { await request(path, token, { method: "POST", body }); await load(); } catch (cause) { setError(errorMessage(cause)); } finally { locked.current = false; setBusy(false); } };
  const payment = (tx: Transaction, stage: string, provider: string) => void act("/marketplace/transactions/" + tx.publicId + "/payments", { stage, provider });
  const waiting = offers.filter(row => ["PENDING", "COUNTERED"].includes(row.status)).length;
  const active = transactions.filter(row => !["COMPLETED", "CANCELLED", "REFUNDED"].includes(row.status)).length;
  const completed = transactions.filter(row => row.status === "COMPLETED").length;
  return <Screen title="Giao dịch của bạn" subtitle="Theo dõi đề nghị mua, tiền cọc, thanh toán và bàn giao xe.">
    <View style={s.hero}><View style={s.heroHeading}><Icon name="shield-checkmark-outline" size={17} /><Text style={s.eyebrow}>CÙNG BẠN ĐẾN LÚC NHẬN XE</Text></View><Text style={s.heroText}>Mỗi chiếc xe, một hành trình mới.</Text>
      <View style={s.stats}>{[{ label: "Chờ phản hồi", count: waiting }, { label: "Đang theo dõi", count: active }, { label: "Đã hoàn tất", count: completed }].map(item => <View key={item.label} style={s.stat}><Text style={[s.statNumber, item.label === "Đã hoàn tất" && { color: "#218454" }]}>{loading ? "—" : item.count}</Text><Text style={s.statLabel}>{item.label}</Text></View>)}</View>
    </View>
    <View style={s.toolbar}><View style={s.toolbarCell}><Action title="Làm mới giao dịch" secondary disabled={busy || loading} onPress={() => setVersion(value => value + 1)} /></View><View style={s.toolbarCell}><Action title="Xem đề nghị trao đổi xe" secondary onPress={onExchanges} /></View></View>
    {loading ? <Loading text="Đang tải giao dịch của bạn..." /> : null}<ErrorNotice text={error} />
    <View style={s.sectionHeading}><View style={s.sectionIcon}><Icon name="pricetags-outline" size={20} /></View><View style={s.sectionTitle}><Text style={s.heading}>Đề nghị mua bán</Text><Text style={s.sectionHint}>Giá đề nghị và phản hồi giữa hai bên</Text></View><Text style={s.count}>{offers.length}</Text></View>
    {offers.map(offer => {
      const seller = offer.sellerId === userId;
      return <View key={offer.publicId} style={s.card}><VehiclePhoto row={offer} onDetail={onDetail} /><View style={s.body}>
        <View style={s.cardTop}><Text style={s.role}>{seller ? "Bạn là người bán" : "Bạn là người mua"}</Text><Badge status={offer.status} label={marketplaceOfferStatusLabel(offer.status)} /></View>
        <Text style={s.vehicleTitle}>{offer.listingTitle}</Text><Text style={s.meta}>{(seller ? "Người mua: " : "Người bán: ") + ((seller ? offer.buyerName : offer.sellerName) || "Chưa cập nhật")}</Text>{offer.listingProvince ? <Text style={s.meta}>{offer.listingProvince}</Text> : null}
        <Amounts amount={offer.amount} deposit={offer.depositAmount} offer />
        {offer.message ? <Text style={s.message}>{offer.message}</Text> : null}
        {seller ? <View style={s.contact}><Text style={s.contactTitle}>Liên hệ người mua</Text><Text style={s.contactText}>{offer.buyerName || "Chưa cập nhật họ tên"}</Text><Text style={s.contactText}>{offer.buyerPhone || "Chưa cập nhật điện thoại"}</Text>{offer.buyerEmail ? <Text style={s.contactText}>{offer.buyerEmail}</Text> : null}{offer.buyerAddress ? <Text style={s.contactText}>{offer.buyerAddress}</Text> : null}</View> : null}
        {offer.status === "PENDING" && seller ? <Action title="Chấp nhận đề nghị mua" disabled={busy} onPress={() => Alert.alert("Chấp nhận giá đề nghị?", "Giao dịch sẽ được tạo và xe được giữ cho người mua.", [{ text: "Quay lại", style: "cancel" }, { text: "Chấp nhận", onPress: () => void act("/marketplace/offers/" + offer.publicId + "/accept") }])} /> : null}
      </View></View>;
    })}
    {!offers.length && !loading ? <View style={s.empty}><Icon name="pricetags-outline" size={32} color="#b19cc0" /><Text style={s.emptyTitle}>Chưa có đề nghị mua bán.</Text><Text style={s.emptyText}>Các đề nghị bạn gửi hoặc nhận sẽ xuất hiện ở đây.</Text></View> : null}
    <View style={s.sectionHeading}><View style={[s.sectionIcon, { backgroundColor: "#e4f3eb" }]}><Icon name="wallet-outline" size={20} color="#218454" /></View><View style={s.sectionTitle}><Text style={s.heading}>Thanh toán và bàn giao</Text><Text style={s.sectionHint}>Theo dõi từng bước đến khi nhận xe</Text></View><Text style={s.count}>{transactions.length}</Text></View>
    {transactions.map(tx => {
      const buyer = tx.buyerId === userId; const seller = tx.sellerId === userId; const pending = ["PENDING", "PROCESSING"].includes(tx.paymentStatus || "");
      return <View key={tx.publicId} style={s.card}><VehiclePhoto row={tx} onDetail={onDetail} /><View style={s.body}>
        <View style={s.cardTop}><Text selectable style={s.reference}>{tx.transactionNumber}</Text><Badge status={tx.status} label={marketplaceTransactionStatusLabel(tx.status)} /></View><Text style={s.vehicleTitle}>{tx.listingTitle}</Text><Text style={s.role}>{seller ? "Bạn là người bán" : "Bạn là người mua"}</Text><Text style={s.meta}>{(seller ? "Người mua: " : "Người bán: ") + ((seller ? tx.buyerName : tx.sellerName) || "Chưa cập nhật")}</Text>
        <Amounts amount={tx.agreedPrice} deposit={tx.depositAmount} /><Progress status={tx.status} />
        {tx.paymentReference ? <View style={s.payment}><View style={s.paymentTitle}><Icon name="card-outline" size={17} color="#735985" /><Text style={s.paymentMethod}>{tx.paymentProvider === "CASH_ON_DELIVERY" ? "Tiền mặt khi nhận xe" : tx.paymentStage === "DEPOSIT" ? "Chuyển khoản cọc" : "Chuyển khoản còn lại"}</Text></View><Text style={s.paymentAmount}>{priceText(tx.paymentAmount || 0)}</Text><Text selectable style={s.paymentReference}>{"Mã thanh toán: " + tx.paymentReference}</Text><Badge status={tx.paymentStatus || ""} label={marketplacePaymentStatusLabel(tx.paymentStatus)} /></View> : null}
        {seller && pending && tx.paymentPublicId ? <Action tone="success" title={tx.paymentProvider === "CASH_ON_DELIVERY" ? "Xác nhận nhận tiền mặt và bàn giao" : "Xác nhận đã nhận chuyển khoản"} disabled={busy} onPress={() => Alert.alert("Xác nhận đã nhận tiền?", "Chỉ xác nhận sau khi đã đối chiếu khoản tiền thực nhận.", [{ text: "Quay lại", style: "cancel" }, { text: "Đã nhận tiền", onPress: () => void act("/marketplace/payments/" + tx.paymentPublicId + "/confirm") }])} /> : null}
        {buyer && tx.status === "DEPOSIT_PENDING" && !tx.paymentPublicId ? <><Action title="Chọn chuyển khoản tiền cọc" disabled={busy} onPress={() => payment(tx, "DEPOSIT", "BANK_TRANSFER")} /><Action title="Chọn tiền mặt khi nhận xe" secondary disabled={busy} onPress={() => payment(tx, "FINAL", "CASH_ON_DELIVERY")} /></> : null}
        {buyer && ["DEPOSIT_PAID", "INSPECTION_PENDING"].includes(tx.status) && tx.paymentStage === "DEPOSIT" && tx.paymentStatus === "PAID" ? <Action title="Thanh toán phần còn lại" disabled={busy} onPress={() => payment(tx, "FINAL", "BANK_TRANSFER")} /> : null}
        {buyer && tx.status === "FULLY_PAID" ? <Action tone="success" title="Xác nhận đã nhận xe" disabled={busy} onPress={() => Alert.alert("Bạn đã nhận xe?", "Xác nhận sẽ hoàn tất giao dịch.", [{ text: "Quay lại", style: "cancel" }, { text: "Đã nhận xe", onPress: () => void act("/marketplace/transactions/" + tx.publicId + "/handover/confirm") }])} /> : null}
      </View></View>;
    })}
    {!transactions.length && !loading ? <View style={s.empty}><Icon name="wallet-outline" size={32} color="#b19cc0" /><Text style={s.emptyTitle}>Chưa có giao dịch đang xử lý.</Text><Text style={s.emptyText}>Khi đề nghị được chấp nhận, thanh toán và bàn giao sẽ hiển thị tại đây.</Text></View> : null}
    {busy ? <Loading text="Đang cập nhật giao dịch..." /> : null}
  </Screen>;
}
const s = StyleSheet.create({
  hero: { backgroundColor: "#f4edfc", borderColor: "#e4d7f1", borderWidth: 1, borderRadius: 20, padding: 17, marginTop: 10, marginBottom: 8 },
  heroHeading: { flexDirection: "row", alignItems: "center", gap: 7 }, eyebrow: { fontSize: 10, fontWeight: "800", color: "#7c3aed", flexShrink: 1, letterSpacing: .5 }, heroText: { color: "#765a89", fontSize: 14, fontWeight: "700", marginTop: 12, lineHeight: 21 },
  stats: { flexDirection: "row", gap: 7, marginTop: 16 }, stat: { flex: 1, backgroundColor: "#ffffffcf", borderRadius: 12, paddingVertical: 12, paddingHorizontal: 7, alignItems: "center" }, statNumber: { color: "#674188", fontSize: 25, fontWeight: "900" }, statLabel: { color: "#8c779b", fontSize: 10, marginTop: 4, textAlign: "center" },
  toolbar: { flexDirection: "row", gap: 9, alignItems: "stretch", marginBottom: 8 }, toolbarCell: { flex: 1, justifyContent: "center" },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: 9, marginTop: 20, marginBottom: 13 }, sectionIcon: { width: 39, height: 39, backgroundColor: "#eee5fb", borderRadius: 12, justifyContent: "center", alignItems: "center" }, sectionTitle: { flex: 1 }, heading: { fontSize: 17, fontWeight: "800", color: "#372346" }, sectionHint: { color: "#9782a3", fontSize: 10, marginTop: 4 }, count: { borderRadius: 7, backgroundColor: "#ede6f3", paddingHorizontal: 8, paddingVertical: 4, color: "#80618e", fontSize: 12, fontWeight: "700" },
  card: { backgroundColor: "white", borderRadius: 20, borderColor: "#e8dfef", borderWidth: 1, marginBottom: 16, overflow: "hidden" }, photoArea: { height: 184, margin: 11, marginBottom: 0, borderRadius: 14, backgroundColor: "#f5f1f9", overflow: "hidden" }, photo: { width: "100%", height: "100%" }, placeholder: { flex: 1, alignItems: "center", justifyContent: "center", gap: 9 }, placeholderText: { color: "#ac9ab8", fontSize: 11 }, photoLink: { position: "absolute", bottom: 9, right: 9, flexDirection: "row", alignItems: "center", gap: 4, padding: 7, borderRadius: 8, backgroundColor: "#fffffff0" }, photoLinkText: { color: "#78538f", fontSize: 10, fontWeight: "700" },
  body: { padding: 16 }, cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 7 }, role: { color: "#8b779c", fontSize: 11, fontWeight: "600" }, badge: { alignSelf: "flex-start", maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8 }, badgeText: { fontSize: 10, lineHeight: 15, fontWeight: "700", flexShrink: 1 }, dot: { width: 5, height: 5, borderRadius: 3 },
  vehicleTitle: { color: "#372346", fontSize: 20, lineHeight: 28, fontWeight: "800", marginTop: 12, marginBottom: 7 }, meta: { color: "#93809f", fontSize: 12, lineHeight: 19, marginTop: 4 }, amounts: { flexDirection: "row", gap: 10, paddingTop: 15, paddingBottom: 14, borderTopWidth: 1, borderColor: "#f0eaf4", marginTop: 15 }, amountCell: { flex: 1, minWidth: 0 }, caption: { color: "#93809f", fontSize: 10, marginBottom: 6 }, price: { fontSize: 20, fontWeight: "900", color: "#7c3aed" }, deposit: { color: "#604571", fontSize: 16, fontWeight: "800", marginTop: 2 }, message: { color: "#8d739e", fontSize: 12, lineHeight: 19, padding: 11, borderRadius: 10, backgroundColor: "#faf7fd", marginBottom: 10 },
  contact: { borderRadius: 12, backgroundColor: "#faf7fd", padding: 12, marginBottom: 9 }, contactTitle: { color: "#826095", fontWeight: "700", fontSize: 11, marginBottom: 6 }, contactText: { color: "#94829e", fontSize: 12, lineHeight: 20 }, reference: { color: "#a08baa", fontSize: 10, fontWeight: "700", flexShrink: 1 },
  progress: { flexDirection: "row", backgroundColor: "#faf8fc", borderRadius: 12, paddingHorizontal: 8, paddingVertical: 11, gap: 5, marginBottom: 13 }, step: { flex: 1, flexDirection: "row", alignItems: "center", gap: 4 }, stepCircle: { width: 21, height: 21, borderRadius: 11, backgroundColor: "white", borderColor: "#e6ddec", borderWidth: 1, alignItems: "center", justifyContent: "center" }, stepDone: { backgroundColor: "#e0f1e8", borderColor: "#c6e4d3" }, stepCurrent: { backgroundColor: "#7c3aed", borderColor: "#7c3aed" }, stepNumber: { color: "#b5a6bf", fontSize: 9, fontWeight: "700" }, stepText: { color: "#b5a6bf", fontSize: 10, flexShrink: 1, fontWeight: "600" },
  payment: { borderRadius: 13, backgroundColor: "#fdfbff", borderWidth: 1, borderColor: "#ece5f3", padding: 13, marginBottom: 12 }, paymentTitle: { flexDirection: "row", alignItems: "center", gap: 7 }, paymentMethod: { fontSize: 12, color: "#735985", fontWeight: "600", flex: 1 }, paymentAmount: { color: "#513568", fontSize: 17, fontWeight: "800", marginVertical: 8 }, paymentReference: { fontSize: 10, lineHeight: 17, color: "#a08aaf", marginBottom: 10 },
  empty: { borderWidth: 1, borderStyle: "dashed", borderColor: "#dfd1e9", borderRadius: 17, padding: 25, alignItems: "center", gap: 10 }, emptyTitle: { fontSize: 14, color: "#725a83", fontWeight: "700", textAlign: "center" }, emptyText: { color: "#a18bab", fontSize: 12, lineHeight: 20, textAlign: "center" },
});
