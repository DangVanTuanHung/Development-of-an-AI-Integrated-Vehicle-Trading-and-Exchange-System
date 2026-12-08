import { useEffect, useRef, useState } from "react";
import { Linking, Text, View } from "react-native";
import { request } from "./api";
import { Action, Choices, ErrorNotice, Loading, errorMessage, ui } from "./ui";
import type { Detail } from "./ViewingsScreen";
import { meetingLocationInput, savedMeetingPlace, type MeetingLocationInput } from "../../shared-code/src/utils/viewingLocations";

type Suggestion = {
  kind: string; locationId: number | null; label: string; address: string;
  latitude: number | null; longitude: number | null;
  buyerDistanceKm: number | null; sellerDistanceKm: number | null;
};
type Result = { suggestions: Suggestion[]; message: string };
const labels: Record<string, string> = {
  BUYER_CHOICE: "Điểm người mua chọn", SELLER_CHOICE: "Điểm người bán chọn",
  MIDDLE: "Gần điểm giữa hai bên", NEAR_BUYER: "Gần người mua", NEAR_SELLER: "Gần người bán",
};

export default function ViewingMeetingSuggestions({ token, detail, busy, onPropose }: {
  token: string; detail: Detail; busy: boolean; onPropose: (value: MeetingLocationInput, label: string) => Promise<void>;
}) {
  const buyerPlaces = detail.locations.filter(place => place.ownerId === detail.buyerId && place.buyerAccepted);
  const sellerPlaces = detail.locations.filter(place => place.ownerId === detail.sellerId && place.sellerAccepted);
  const [buyerId, setBuyerId] = useState(String(buyerPlaces[0]?.id || ""));
  const [sellerId, setSellerId] = useState(String(sellerPlaces[0]?.id || ""));
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [sending, setSending] = useState("");
  const submitting = useRef(false);
  const accepted = detail.locations.filter(place => detail.myRole === "BUYER" ? place.buyerAccepted : place.sellerAccepted).map(place => place.id);
  const incoming = detail.locations.filter(place => detail.myRole === "BUYER" ? place.sellerAccepted && !place.buyerAccepted : place.buyerAccepted && !place.sellerAccepted);
  useEffect(() => {
    if (!buyerPlaces.some(place => String(place.id) === buyerId)) setBuyerId(String(buyerPlaces[0]?.id || ""));
    if (!sellerPlaces.some(place => String(place.id) === sellerId)) setSellerId(String(sellerPlaces[0]?.id || ""));
  }, [detail.revision, buyerId, sellerId]);

  useEffect(() => {
    if (!buyerPlaces.some(place => String(place.id) === buyerId) || !sellerPlaces.some(place => String(place.id) === sellerId)) return;
    let active = true;
    const controller = new AbortController();
    setLoading(true); setError("");
    void request<Result>(`/marketplace/viewing-requests/${detail.publicId}/meeting-suggestions`, token, {
      body: { buyerLocationId: Number(buyerId), sellerLocationId: Number(sellerId) },
      timeout: 65000, signal: controller.signal,
    }).then(value => { if (active) setResult(value); })
      .catch(cause => { if (active) setError(errorMessage(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [token, detail.publicId, detail.revision, buyerId, sellerId, retry]);

  const choose = async (item: Suggestion) => {
    if (busy || submitting.current) return;
    submitting.current = true; setSending(item.label + "|" + item.address); setError("");
    try { await onPropose(meetingLocationInput(detail.locations, item, detail.revision), item.label); }
    catch (cause) { setError(errorMessage(cause)); }
    finally { submitting.current = false; setSending(""); }
  };

  return <View style={ui.card}>
    {incoming.map(place => <View key={place.id} style={[ui.card, { backgroundColor: "#f4eeff", borderColor: "#bfa2ec", borderWidth: 2, padding: 18 }]}>
      <Text style={[ui.label, { color: "#6d28d9" }]}>ĐỐI PHƯƠNG ĐỀ XUẤT ĐIỂM GẶP</Text>
      <Text style={ui.heading}>{place.label}</Text><Text style={ui.text}>{place.address}</Text>
      <Text style={[ui.muted, { marginTop: 10 }]}>Đang chờ bạn đồng ý. Sau đó hai bên cần xác nhận phương án cuối để chốt lịch xem xe.</Text>
      <Action tone="success" title={sending === place.label + "|" + place.address ? "Đang đồng ý điểm gặp..." : "Đồng ý điểm gặp này"} disabled={busy || !!sending}
        onPress={() => void choose({ kind: "RECEIVED", locationId: place.id, label: place.label, address: place.address, latitude: place.latitude ?? null, longitude: place.longitude ?? null, buyerDistanceKm: null, sellerDistanceKm: null })} />
    </View>)}
    <Text style={ui.heading}>Gợi ý địa điểm gặp</Text>
    <Text style={ui.muted}>Tìm điểm của mỗi bên, quán cà phê ở giữa hoặc gần mỗi người. Hai bên cần đồng ý cùng địa điểm và xác nhận phương án cuối để chốt lịch.</Text>
    {!buyerPlaces.length || !sellerPlaces.length ? <Text style={ui.muted}>Mỗi bên cần nhập ít nhất một địa điểm mong muốn để tìm điểm gặp phù hợp.</Text> : <>
      <Choices label="Điểm người mua chọn" value={buyerId} onChange={setBuyerId} options={buyerPlaces.map(place => ({ value: String(place.id), label: `${place.label} · ${place.address}` }))} />
      <Choices label="Điểm người bán chọn" value={sellerId} onChange={setSellerId} options={sellerPlaces.map(place => ({ value: String(place.id), label: `${place.label} · ${place.address}` }))} />
      <Action title="Tìm lại địa điểm gặp" secondary disabled={busy || loading} onPress={() => setRetry(value => value + 1)} />
      {loading ? <Loading text="Đang tìm địa điểm gặp phù hợp..." /> : null}
      <ErrorNotice text={error} />
      {result ? <Text style={ui.muted}>{result.message}</Text> : null}
      {detail.locations.filter(place => accepted.includes(place.id)).map(place => <View key={place.id} style={[ui.card, { backgroundColor: "#effaf4", borderColor: "#bee0ce" }]}>
        <Text style={[ui.label, { color: "#24694d" }]}>Điểm gặp bạn đã chọn</Text><Text style={ui.text}>{place.label}</Text>
        <Text style={ui.muted}>{(detail.myRole === "BUYER" ? place.sellerAccepted : place.buyerAccepted) ? "Hai bên đã đồng ý · Cần xác nhận lịch cuối" : "Đã gửi · Chờ đối phương đồng ý"}</Text>
      </View>)}
      {result?.suggestions.map(item => {
        const saved = savedMeetingPlace(detail.locations, item);
        const mine = !!saved && accepted.includes(saved.id);
        const theirs = !!saved && (detail.myRole === "BUYER" ? saved.sellerAccepted : saved.buyerAccepted);
        const missingCoordinates = !saved && item.locationId == null && (item.latitude == null || item.longitude == null);
        const isSending = sending === item.label + "|" + item.address;
        const query = item.latitude != null && item.longitude != null ? `${item.latitude},${item.longitude}` : item.address;
        return <View key={`${item.kind}:${item.locationId ?? item.address}`} style={[ui.card, { borderRadius: 20, padding: 18 }, mine && { backgroundColor: "#f2fcf7", borderColor: "#8ec9af" }]}>
          <Text style={ui.label}>{labels[item.kind] || "Điểm gặp gợi ý"}</Text>
          <Text style={ui.heading}>{item.label}</Text><Text style={ui.text}>{item.address}</Text>
          <View style={[ui.wrap, { marginTop: 12, marginBottom: 8 }]}>
            {item.buyerDistanceKm != null ? <View style={{ flex: 1, padding: 12, backgroundColor: "#f6f0fb", borderRadius: 12 }}><Text style={ui.label}>Người mua</Text><Text style={ui.text}>~{item.buyerDistanceKm.toFixed(1)} km</Text></View> : null}
            {item.sellerDistanceKm != null ? <View style={{ flex: 1, padding: 12, backgroundColor: "#f6f0fb", borderRadius: 12 }}><Text style={ui.label}>Người bán</Text><Text style={ui.text}>~{item.sellerDistanceKm.toFixed(1)} km</Text></View> : null}
          </View>
          <Text style={ui.muted}>{mine ? theirs ? "Hai bên đã đồng ý điểm gặp này" : "Đã gửi · Chờ đối phương đồng ý" : theirs ? "Đối phương đã chọn · Chờ bạn đồng ý" : "Hai bên cần đồng ý cùng một điểm gặp"}</Text>
          <Action title={`Mở bản đồ: ${item.label}`} secondary onPress={() => { void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`).catch(() => setError("Không mở được bản đồ. Hãy thử lại.")); }} />
          <Action tone={theirs && !mine ? "success" : undefined} title={isSending ? theirs ? "Đang đồng ý điểm gặp..." : "Đang gửi đề xuất..." : mine ? "Đã chấp nhận điểm này" : theirs ? "Đồng ý điểm gặp này" : `Chọn địa điểm: ${item.label}`} disabled={busy || !!sending || mine || missingCoordinates} onPress={() => void choose(item)} />
        </View>;
      })}
    </>}
  </View>;
}
