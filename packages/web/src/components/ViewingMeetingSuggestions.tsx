import { useEffect, useRef, useState } from "react";
import { CheckCircle2, LoaderCircle, MapPin, Send, Sparkles } from "lucide-react";
import { meetingLocationInput, savedMeetingPlace, type MeetingLocationInput } from "../../../shared-code/src/utils/viewingLocations";
import { viewingAPI, type MeetingSuggestion, type MeetingSuggestionsResult, type ViewingDetail } from "../services/viewings";
import ViewingMap from "./ViewingMap";

const kindLabels: Record<MeetingSuggestion["kind"], string> = {
  BUYER_CHOICE: "Điểm người mua chọn",
  SELLER_CHOICE: "Điểm người bán chọn",
  MIDDLE: "Gần điểm giữa hai bên",
  NEAR_BUYER: "Gần người mua",
  NEAR_SELLER: "Gần người bán",
};
const pendingSuggestions = new Map<string, Promise<MeetingSuggestionsResult>>();

export default function ViewingMeetingSuggestions({ detail, myId, busy, onPropose }: {
  detail: ViewingDetail; myId: number; busy: boolean; onPropose: (input: MeetingLocationInput, label: string) => Promise<void>;
}) {
  const buyerPlaces = detail.locations.filter(place => place.ownerId === detail.buyerId && place.buyerAccepted);
  const sellerPlaces = detail.locations.filter(place => place.ownerId === detail.sellerId && place.sellerAccepted);
  const [buyerId, setBuyerId] = useState(buyerPlaces[0]?.id || 0);
  const [sellerId, setSellerId] = useState(sellerPlaces[0]?.id || 0);
  const [result, setResult] = useState<MeetingSuggestionsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const submitting = useRef(false);
  const [sending, setSending] = useState("");

  const accepted = detail.locations.filter(place => detail.myRole === "BUYER" ? place.buyerAccepted : place.sellerAccepted).map(place => place.id);
  const mySlots = detail.availability.filter(slot => slot.userId === myId).map(({ startsAt, endsAt, preferred }) => ({ startsAt, endsAt, preferred }));
  useEffect(() => {
    if (!buyerPlaces.some(place => place.id === buyerId)) setBuyerId(buyerPlaces[0]?.id || 0);
    if (!sellerPlaces.some(place => place.id === sellerId)) setSellerId(sellerPlaces[0]?.id || 0);
  }, [detail.revision, buyerId, sellerId]);
  const find = async () => {
    if (!buyerPlaces.some(place => place.id === buyerId) || !sellerPlaces.some(place => place.id === sellerId)) return;
    const currentRequest = ++requestId.current;
    setLoading(true); setError("");
    try {
      const key = [detail.publicId, detail.revision, buyerId, sellerId].join(":");
      let pending = pendingSuggestions.get(key);
      if (!pending) {
        pending = viewingAPI.meetingSuggestions(detail.publicId, buyerId, sellerId);
        pendingSuggestions.set(key, pending);
        pending.then(() => pendingSuggestions.delete(key), () => pendingSuggestions.delete(key));
      }
      const suggestions = await pending;
      if (currentRequest === requestId.current) setResult(suggestions);
    } catch (err) {
      if (currentRequest === requestId.current) setError(err instanceof Error ? err.message : "Chưa tìm được địa điểm. Hãy thử lại.");
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  };
  useEffect(() => {
    void find();
    return () => { requestId.current += 1; };
  }, [detail.publicId, detail.revision, buyerId, sellerId]);
  const propose = async (suggestion: MeetingSuggestion) => {
    if (busy || submitting.current) return;
    submitting.current = true; setSending(suggestion.label + "|" + suggestion.address); setError("");
    try { await onPropose(meetingLocationInput(detail.locations, suggestion, detail.revision), suggestion.label); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Chưa gửi được địa điểm. Hãy thử lại."); }
    finally { submitting.current = false; setSending(""); }
  };

  if (!buyerPlaces.length || !sellerPlaces.length) return <div className="viewing-meeting-suggestions viewing-meeting-suggestions--embedded" role="region" aria-label="Gợi ý địa điểm">
    <h3>Gợi ý địa điểm gặp</h3><p>Mỗi bên cần nhập ít nhất một địa điểm mong muốn để hệ thống tìm điểm ở giữa và gần mỗi bên.</p>
  </div>;

  return <div className="viewing-meeting-suggestions viewing-meeting-suggestions--embedded" role="region" aria-label="Gợi ý địa điểm cho giờ chung">
    <span className="viewing-eyebrow"><Sparkles size={16} />GỢI Ý ĐỊA ĐIỂM CHO GIỜ CHUNG</span>
    <h3>Địa điểm hai bên có thể cùng chọn</h3>
    <p>Hệ thống tự tìm điểm người mua chọn, điểm người bán chọn, quán cà phê gần điểm giữa và quán gần mỗi bên. Cả hai vẫn cần xác nhận địa điểm trước khi chốt lịch.</p>
    <div className="viewing-form-row">
      <label>Điểm người mua chọn<select value={buyerId} onChange={event => { setBuyerId(Number(event.target.value)); setResult(null); }} disabled={busy || loading}>{buyerPlaces.map(place => <option key={place.id} value={place.id}>{place.label} · {place.address}</option>)}</select></label>
      <label>Điểm người bán chọn<select value={sellerId} onChange={event => { setSellerId(Number(event.target.value)); setResult(null); }} disabled={busy || loading}>{sellerPlaces.map(place => <option key={place.id} value={place.id}>{place.label} · {place.address}</option>)}</select></label>
    </div>
    <p className="viewing-muted">Hai địa chỉ công cộng đã chọn được gửi đến OpenStreetMap để xác định tọa độ và tìm quán gần đó.</p>
    {loading && <p className="viewing-muted" role="status">Đang tự tìm địa điểm phù hợp cho hai bên...</p>}
    <button type="button" className="viewing-secondary" onClick={() => void find()} disabled={busy || loading}>
      <MapPin size={17} />{loading ? "Đang tìm điểm gặp..." : "Tìm lại địa điểm gợi ý"}
    </button>
    {error && <p className="viewing-alert" role="alert">{error}</p>}
    {accepted.length > 0 && <div className="viewing-meeting-selection" role="status"><CheckCircle2 size={20} /><div><strong>Điểm gặp bạn đã chọn</strong>
      {detail.locations.filter(place => accepted.includes(place.id)).map(place => <p key={place.id}><b>{place.label}</b> · {(detail.myRole === "BUYER" ? place.sellerAccepted : place.buyerAccepted) ? "Hai bên đã đồng ý · Cần xác nhận lịch cuối" : "Đã gửi · Chờ đối phương đồng ý"}</p>)}
    </div></div>}
    {result && <><p className="viewing-muted">{result.message}</p>
      <div className="viewing-meeting-suggestions__list">{result.suggestions.map(suggestion => {
        const saved = savedMeetingPlace(detail.locations, suggestion);
        const mine = !!saved && accepted.includes(saved.id);
        const theirs = !!saved && (detail.myRole === "BUYER" ? saved.sellerAccepted : saved.buyerAccepted);
        const isSending = sending === suggestion.label + "|" + suggestion.address;
        return <article key={suggestion.kind + ":" + (suggestion.locationId || suggestion.address)} className={mine ? "is-selected" : ""}>
          <span className="viewing-meeting-suggestions__kind"><MapPin size={13} />{kindLabels[suggestion.kind]}</span>
          <h3>{suggestion.label}</h3><p className="viewing-meeting-suggestions__address">{suggestion.address}</p>
          <div className="viewing-meeting-suggestions__distances">
            {suggestion.buyerDistanceKm != null && <span><small>Người mua</small><strong>~{suggestion.buyerDistanceKm.toFixed(1)} km</strong></span>}
            {suggestion.sellerDistanceKm != null && <span><small>Người bán</small><strong>~{suggestion.sellerDistanceKm.toFixed(1)} km</strong></span>}
            {suggestion.buyerDistanceKm == null && suggestion.sellerDistanceKm == null && <span>Chưa xác định được khoảng cách</span>}
          </div>
          <div className="viewing-meeting-suggestions__footer">
            <p className="viewing-meeting-suggestions__status">{mine ? theirs ? "Hai bên đã đồng ý điểm gặp này" : "Đã gửi · Chờ đối phương đồng ý" : theirs ? "Đối phương đã chọn · Chờ bạn đồng ý" : "Hai bên cần đồng ý cùng một điểm gặp"}</p>
            <ViewingMap address={suggestion.address} label={suggestion.label} latitude={suggestion.latitude} longitude={suggestion.longitude} />
            <button type="button" className={theirs && !mine ? "viewing-primary viewing-meeting-accept" : "viewing-primary"} disabled={busy || !!sending || !mySlots.length || mine || !saved && suggestion.locationId == null && (suggestion.latitude == null || suggestion.longitude == null)} onClick={() => void propose(suggestion)}>
              {isSending ? <LoaderCircle size={17} className="animate-spin" /> : mine || theirs ? <CheckCircle2 size={17} /> : <Send size={16} />}
              {isSending ? theirs ? "Đang đồng ý điểm gặp..." : "Đang gửi đề xuất..." : mine ? theirs ? "Hai bên đã đồng ý" : "Đã gửi · Chờ đối phương" : theirs ? "Đồng ý điểm gặp này" : "Đề xuất điểm này cho đối phương"}
            </button>
          </div>
        </article>;
      })}</div>
      <p className="viewing-muted">Điểm mới chỉ được dùng để chốt lịch sau khi cả hai bên chấp nhận. Dữ liệu địa điểm: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>.</p>
    </>}
  </div>;
}
