import { useEffect, useRef, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import type { MarketplaceSellerProfile, MarketplaceSellerReviewInput } from "../../shared-code/src/utils/marketplaceSellerProfile";
import { mediaUrl, request } from "./api";
import { Action, ErrorNotice, Loading, Screen, errorMessage, ui } from "./ui";
import SellerProfileListings from "./SellerProfileListings";
import SellerProfileReviews from "./SellerProfileReviews";

type Props = {
  sellerId: string;
  token?: string | null;
  viewerId?: number;
  onSignIn: () => void;
  openListing: (id: string) => void;
};

export default function SellerProfileScreen({ sellerId, token, viewerId, onSignIn, openListing }: Props) {
  const path = "/marketplace/sellers/" + encodeURIComponent(sellerId);
  const [profile, setProfile] = useState<MarketplaceSellerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);
  const [failedAvatar, setFailedAvatar] = useState<string | null>(null);
  const locked = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void request<MarketplaceSellerProfile>(path, token, { signal: controller.signal }).then(response => {
      if (!controller.signal.aborted) setProfile(response);
    }).catch(cause => {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [path, token, reload]);

  const run = async (operation: () => Promise<void>) => {
    if (locked.current) return false;
    locked.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await operation();
      return true;
    } catch (cause) {
      setError(errorMessage(cause));
      return false;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };

  const follow = () => {
    if (!token) { onSignIn(); return; }
    if (!profile || profile.id === viewerId) return;
    const method = profile.following ? "DELETE" : "PUT";
    void run(async () => {
      const value = await request<Pick<MarketplaceSellerProfile, "following" | "followerCount">>(path + "/follow", token, { method });
      setProfile(current => current ? { ...current, ...value } : current);
    });
  };

  const review = (body: MarketplaceSellerReviewInput) => run(async () => {
    await request(path + "/reviews", token, { body });
    setProfile(current => current ? {
      ...current,
      reviewableTransactions: current.reviewableTransactions.filter(item => body.kind !== item.kind || body.transactionPublicId !== item.publicId),
    } : current);
    setNotice("Đã gửi đánh giá của bạn.");
    try {
      setProfile(await request<MarketplaceSellerProfile>(path, token));
    } catch {
      setNotice("Đã gửi đánh giá. Làm mới để xem đánh giá vừa đăng.");
    }
  });

  return <Screen title="Người bán" subtitle={profile?.name}>
    <Action title="Làm mới hồ sơ người bán" secondary disabled={loading || busy} onPress={() => setReload(value => value + 1)} />
    <ErrorNotice text={error} />
    {notice ? <Text accessibilityLiveRegion="polite" style={ui.text}>{notice}</Text> : null}
    {loading && <Loading text="Đang tải hồ sơ người bán..." />}
    {profile && <View style={ui.card}>
      <View style={ui.wrap}>
        {profile.avatarUrl && profile.avatarUrl !== failedAvatar ? <Image source={{ uri: mediaUrl(profile.avatarUrl) }} style={styles.avatar}
          accessibilityLabel={"Ảnh đại diện " + profile.name} onError={() => setFailedAvatar(profile.avatarUrl)} /> : null}
        <View style={styles.identity}>
          <Text style={ui.heading}>{profile.name}</Text>
          {profile.summary.verified && <Text style={ui.label}>Đã xác minh</Text>}
          {profile.listingLocation && <Text style={ui.muted}>{profile.listingLocation}</Text>}
        </View>
      </View>
      <Text style={ui.text}>{profile.followerCount} người theo dõi · {profile.summary.activeCount} tin đang hiển thị · {profile.summary.soldCount} xe đã giao dịch</Text>
      <Text style={ui.muted}>{profile.summary.reviewCount ? (profile.summary.averageRating ?? 0).toFixed(1) + "/5 sao từ " + profile.summary.reviewCount + " đánh giá" : "Chưa có đánh giá"}</Text>
      {profile.id !== viewerId && <Action title={profile.following ? "Bỏ theo dõi" : "Theo dõi người bán"} secondary={profile.following} disabled={loading || busy} onPress={follow} />}
    </View>}
    {profile && <>
      <SellerProfileListings listings={profile.listings} open={openListing} />
      <SellerProfileReviews profile={profile} busy={loading || busy} submit={review} />
    </>}
  </Screen>;
}

const styles = StyleSheet.create({
  avatar: { width: 56, height: 56, borderRadius: 28, marginRight: 10, backgroundColor: "#f5f1fa" },
  identity: { flex: 1 },
});
