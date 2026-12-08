import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { MarketplaceSellerProfile } from "../../shared-code/src/utils/marketplaceSellerProfile";
import { mediaUrl, priceText } from "./api";
import { Action, Choices, ui } from "./ui";

type Listing = MarketplaceSellerProfile["listings"][number];

function SellerListingCard({ listing, open }: { listing: Listing; open: (id: string) => void }) {
  const [failed, setFailed] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={"Xem " + listing.title} onPress={() => open(listing.publicId)} style={ui.card}>
    {listing.imageUrl && !failed
      ? <Image source={{ uri: mediaUrl(listing.imageUrl) }} style={styles.photo} accessibilityLabel={"Ảnh xe " + listing.title} onError={() => setFailed(true)} />
      : <Text style={ui.muted}>Chưa có ảnh xe</Text>}
    <Text style={ui.label}>{listing.title}</Text>
    <Text style={ui.text}>{priceText(listing.price)} · {[listing.district, listing.province].filter(Boolean).join(", ")}</Text>
    {listing.status === "RESERVED" && <Text style={ui.muted}>Đang giữ xe</Text>}
    {listing.status === "SOLD" && <Text style={ui.muted}>Đã bán</Text>}
    {listing.status === "EXCHANGED" && <Text style={ui.muted}>Đã trao đổi</Text>}
  </Pressable>;
}

export default function SellerProfileListings({ listings, open }: { listings: Listing[]; open: (id: string) => void }) {
  const [tab, setTab] = useState("active");
  const [limit, setLimit] = useState(8);
  const visible = listings.filter(item => tab === "active" ? ["PUBLISHED", "RESERVED"].includes(item.status) : ["SOLD", "EXCHANGED"].includes(item.status));
  return <>
    <Choices label="Tin của người bán" value={tab} onChange={value => { setTab(value); setLimit(8); }}
      options={[{ value: "active", label: "Đang hiển thị" }, { value: "completed", label: "Đã bán hoặc đổi" }]} />
    {visible.slice(0, limit).map(item => <SellerListingCard key={item.publicId} listing={item} open={open} />)}
    {!visible.length && <Text style={ui.muted}>Chưa có tin trong mục này.</Text>}
    {visible.length > limit && <Action title="Xem thêm tin" secondary onPress={() => setLimit(value => value + 8)} />}
  </>;
}

const styles = StyleSheet.create({
  photo: { width: "100%", height: 145, borderRadius: 10, backgroundColor: "#f5f1fa", marginBottom: 9 },
});
