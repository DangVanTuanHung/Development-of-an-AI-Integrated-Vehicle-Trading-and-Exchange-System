import { useEffect, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Icon from "./Icon";
import { mediaUrl, priceText } from "./api";
import { Action } from "./ui";

type Vehicle = { listingTitle: string; listingImageUrl?: string | null; listingPrice?: number; listingProvince?: string };
type Summary = Vehicle & { status: string; myRole: "BUYER" | "SELLER"; durationMinutes: number; startsAt?: string; endsAt?: string; locationLabel?: string };
export function ViewingVehiclePhoto({ image, title, compact = false }: { image?: string | null; title: string; compact?: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [image]);
  return <View style={[s.photo, compact && s.compact]}>{image && !failed
    ? <Image accessibilityLabel={"Ảnh xe " + title} source={{ uri: mediaUrl(image) }} resizeMode="contain" style={s.image} onError={() => setFailed(true)} />
    : <View style={s.placeholder}><Icon name="bicycle-outline" size={compact ? 30 : 43} color="#b2a0c2" />{!compact ? <Text style={s.placeholderText}>Chưa có ảnh xe</Text> : null}</View>}</View>;
}
export function ViewingVehicleHero({ vehicle }: { vehicle: Vehicle }) {
  return <View style={s.card}><ViewingVehiclePhoto image={vehicle.listingImageUrl} title={vehicle.listingTitle} /><View style={s.heroBody}><Text style={s.eyebrow}>XE TRONG LỊCH HẸN</Text><Text style={s.title}>{vehicle.listingTitle}</Text>{vehicle.listingPrice != null ? <Text style={s.price}>{priceText(vehicle.listingPrice)}</Text> : null}{vehicle.listingProvince ? <View style={s.metaRow}><Icon name="location-outline" size={14} color="#947da3" /><Text style={s.meta}>{vehicle.listingProvince}</Text></View> : null}</View></View>;
}
export default function ViewingVehicleCard({ item, statusLabel, busy, onOpen }: { item: Summary; statusLabel: string; busy?: boolean; onOpen: () => void }) {
  const green = ["CONFIRMED", "COMPLETED"].includes(item.status);
  const ended = ["CANCELLED", "EXPIRED", "NO_SHOW"].includes(item.status);
  const color = green ? "#24704a" : ended ? "#927486" : "#94641d";
  const bg = green ? "#e4f5eb" : ended ? "#f1edf3" : "#fff3de";
  return <View style={s.card}><View style={s.cardBody}><View style={s.vehicleRow}><ViewingVehiclePhoto image={item.listingImageUrl} title={item.listingTitle} compact /><View style={s.copy}><Text style={s.role}>{item.myRole === "BUYER" ? "Bạn là người mua" : "Bạn là người bán"}</Text><Text style={s.listTitle} numberOfLines={3}>{item.listingTitle}</Text><Text style={s.meta}>{item.durationMinutes} phút · Giờ Việt Nam</Text></View></View>
    <View style={[s.badge, { backgroundColor: bg }]}><View style={[s.dot, { backgroundColor: color }]} /><Text style={[s.badgeText, { color }]}>{statusLabel}</Text></View>
    {item.startsAt && item.endsAt ? <View style={s.appointment}><Icon name="calendar-outline" size={18} color="#35815b" /><View style={s.copy}><Text style={s.appointmentDate}>{new Date(item.startsAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })}</Text>{item.locationLabel ? <Text style={s.meta}>{item.locationLabel}</Text> : null}</View></View> : null}
    <Action title="Xem lịch" secondary disabled={busy} onPress={onOpen} />
  </View></View>;
}
const s = StyleSheet.create({
  card: { borderWidth: 1, borderColor: "#e6ddef", backgroundColor: "white", borderRadius: 20, marginVertical: 8, overflow: "hidden" }, cardBody: { padding: 15 }, vehicleRow: { flexDirection: "row", alignItems: "center", gap: 13 }, copy: { flex: 1, minWidth: 0 }, photo: { width: "100%", height: 195, backgroundColor: "#f5f0fa", overflow: "hidden" }, compact: { width: 94, height: 96, borderRadius: 13 }, image: { width: "100%", height: "100%" }, placeholder: { flex: 1, justifyContent: "center", alignItems: "center", gap: 9 }, placeholderText: { color: "#ac98ba", fontSize: 12 }, heroBody: { padding: 17 }, eyebrow: { color: "#a383b9", fontSize: 10, fontWeight: "800", letterSpacing: .9 }, title: { color: "#382347", fontSize: 22, fontWeight: "800", lineHeight: 30, marginTop: 8 }, price: { color: "#7c3aed", fontSize: 21, fontWeight: "900", marginTop: 9 }, role: { color: "#9c83ad", fontSize: 10, fontWeight: "700", marginBottom: 5 }, listTitle: { fontSize: 17, lineHeight: 24, fontWeight: "800", color: "#382347" }, meta: { color: "#9783a4", fontSize: 11, lineHeight: 18, marginTop: 4 }, metaRow: { flexDirection: "row", gap: 5, alignItems: "center", marginTop: 6 }, badge: { alignSelf: "flex-start", flexDirection: "row", gap: 6, alignItems: "center", paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, marginTop: 13, marginBottom: 9 }, dot: { width: 5, height: 5, borderRadius: 3 }, badgeText: { fontSize: 11, fontWeight: "700", flexShrink: 1 }, appointment: { flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: "#f4faf6", borderRadius: 11, padding: 11, marginBottom: 8 }, appointmentDate: { color: "#35815b", fontWeight: "700", fontSize: 12 },
});
