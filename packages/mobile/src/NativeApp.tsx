import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { ActivityIndicator, Alert, AppState, BackHandler, Image, Keyboard, KeyboardAvoidingView, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Navigation from "../Navigation";
import useNavigationCounts from "./useNavigationCounts";
import { badgeText } from "../../shared-code/src/utils/navigationCounts";
import { canOpenMarketplaceListing } from "../../shared-code/src/utils/marketplaceListingVisibility";
import { ApiError, Brand, Category, Listing, Profile, mediaUrl, priceText, request } from "./api";
import ComparisonScreen from "./ComparisonScreen";
import ChatbotScreen, { type AdvisorMessage } from "./ChatbotScreen";
import SellScreen from "./SellScreen";
import ViewingsScreen from "./ViewingsScreen";
import HomeScreen from "./HomeScreen";
import { InboxScreen, ConversationScreen } from "./MessagesScreen";
import Icon from "./Icon";
import BackButton from "./BackButton";
import AuthScreen, { type AuthValues } from "./AuthScreen";
import AccountScreen from "./AccountScreen";
import MarketplaceMenu from "./MarketplaceMenu";
import ExchangesScreen from "./ExchangesScreen";
import DealsScreen from "./DealsScreen";
import TradeDetailScreen from "./TradeDetailScreen";
import SellerProfileScreen from "./SellerProfileScreen";
import NotificationsScreen from "./NotificationsScreen";
import SupportScreen from "./SupportScreen";
import ListingReport from "./ListingReport";
import MyReportsScreen from "./MyReportsScreen";
import MediaPreview from "./MediaPreview";
import MyListingsScreen from "./MyListingsScreen";
import StaffHomeScreen from "./StaffHomeScreen";
import StaffOperationsScreen, { type OperationsView } from "./StaffOperationsScreen";
import StaffSupportScreen from "./StaffSupportScreen";
import AdminAccountsScreen from "./AdminAccountsScreen";
import AdminCatalogScreen from "./AdminCatalogScreen";

type Route = { name: "home" | "favorites" | "detail" | "messages" | "thread" | "sell" | "compare" | "viewings" | "exchanges" | "deals" | "notifications" | "reports" | "support" | "chatbot" | "mine" | "profile" | "seller" | "auth" | "menu" | "staff" | "web"; id?: string; path?: string; title?: string };
const root: Route = { name: "home" };
const purple = "#6d28d9";
const screenTitles: Partial<Record<Route["name"], string>> = { detail: "Chi tiết xe", sell: "Đăng tin", compare: "So sánh xe", viewings: "Lịch xem xe", exchanges: "Trao đổi xe", deals: "Giao dịch", messages: "Tin nhắn", thread: "Tin nhắn", notifications: "Thông báo", reports: "Báo cáo của tôi", support: "Hỗ trợ", profile: "Tài khoản của tôi", seller: "Người bán", mine: "Tin của tôi", favorites: "Yêu thích", chatbot: "Trợ lý AI", auth: "Đăng nhập", staff: "Quản trị" };

function Button({ label, onPress, outline = false, disabled = false }: { label: string; onPress: () => void; outline?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, outline && styles.buttonOutline, disabled && { opacity: .5 }]}><Text style={[styles.buttonText, outline && { color: purple }]}>{label}</Text></Pressable>;
}
function Field({ label, value, onChangeText, ...props }: { label: string; value: string; onChangeText: (text: string) => void; placeholder?: string; secureTextEntry?: boolean; keyboardType?: "default" | "email-address" | "numeric"; multiline?: boolean }) {
  return <View style={{ marginBottom: 13 }}><Text style={styles.label}>{label}</Text><TextInput style={[styles.input, props.multiline && { minHeight: 92, textAlignVertical: "top" }]} value={value} onChangeText={onChangeText} placeholder={props.placeholder} placeholderTextColor="#978fa5" secureTextEntry={props.secureTextEntry} keyboardType={props.keyboardType} multiline={props.multiline} autoCapitalize={props.keyboardType === "email-address" ? "none" : undefined} /></View>;
}
function Page({ children, refreshing, onRefresh }: { children: ReactNode; refreshing?: boolean; onRefresh?: () => void }) {
  return <ScrollView style={styles.scroll} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}>{children}</ScrollView>;
}
function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return <View style={{ marginBottom: 18 }}><Text style={styles.title}>{title}</Text>{subtitle ? <Text style={styles.muted}>{subtitle}</Text> : null}</View>;
}
function Notice({ text }: { text: string }) { return text ? <Text style={styles.notice}>{text}</Text> : null; }

export default function NativeApp() {
  const [stack, setStack] = useState<Route[]>([root]);
  const route = stack[stack.length - 1];
  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const counts = useNavigationCounts(token, profile?.userId);
  const [ready, setReady] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listings, setListings] = useState<Listing[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [savedListings, setSavedListings] = useState<Listing[]>([]);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [pendingFavorites, setPendingFavorites] = useState<Set<string>>(new Set());
  const favoriteRequests = useRef(new Map<string, string>());
  const favoriteVersion = useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    void request<Brand[]>("/marketplace/brands", null, { signal: controller.signal }).then(items => {
      if (!controller.signal.aborted && Array.isArray(items)) setBrands(items);
    }).catch(() => { if (!controller.signal.aborted) setBrands([]); });
    return () => controller.abort();
  }, []);
  const [detail, setDetail] = useState<Listing | null>(null);
  const [homeLoading, setHomeLoading] = useState(false);
  const [registerMode, setRegisterMode] = useState(false);
  const [accountNotice, setAccountNotice] = useState("");
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileRefresh, setProfileRefresh] = useState(0);
  const [offerAmount, setOfferAmount] = useState("");
  const [offerMessage, setOfferMessage] = useState("");
  const [comparisonItems, setComparisonItems] = useState<Listing[]>([]);
  const [advisorMessages, setAdvisorMessages] = useState<AdvisorMessage[]>([]);
  const [chatId, setChatId] = useState(() => `mobile-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const pendingRoute = useRef<Route | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const previousToken = useRef<string | null>(null);
  const comparisonLinkRequest = useRef<AbortController | null>(null);
  useEffect(() => () => comparisonLinkRequest.current?.abort(), [token]);

  useEffect(() => {
    if (previousToken.current === token) return;
    previousToken.current = token;
    setProfile(null);
    setAdvisorMessages([]);
    setChatId(`mobile-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    setComparisonItems([]);
    setFavoriteIds(new Set());
    setSavedListings([]);
    setPendingFavorites(new Set());
    favoriteRequests.current.clear();
    favoriteVersion.current++;
  }, [token]);

  const go = useCallback((next: Route) => { comparisonLinkRequest.current?.abort(); setError(""); setStack(current => [...current, next]); }, []);
  const back = useCallback(() => { comparisonLinkRequest.current?.abort(); setError(""); setStack(current => current.length > 1 ? current.slice(0, -1) : current); }, []);
  const reset = useCallback((next: Route) => { comparisonLinkRequest.current?.abort(); setError(""); setStack([next]); }, []);
  useEffect(() => { setReportOpen(false); }, [route.name, route.id]);
  const requireAuth = useCallback((next: Route) => { if (!token) { pendingRoute.current = next; go({ name: "auth" }); } else go(next); }, [token, go]);
  const openPath = useCallback((path: string, title: string) => {
    if (path.startsWith("/messages?")) { const id = new URLSearchParams(path.split("?")[1]).get("conversation"); return requireAuth(id ? { name: "thread", id } : { name: "messages" }); }
    if (path.startsWith("/viewings?")) { const params = new URLSearchParams(path.split("?")[1]); return requireAuth({ name: "viewings", id: params.get("listing") || undefined, path: params.get("request") || undefined }); }
    if (path.startsWith("/exchanges?")) { const params = new URLSearchParams(path.split("?")[1]); return requireAuth({ name: "exchanges", id: params.get("listing") || undefined, path: params.get("request") || undefined }); }
    if (path.startsWith("/compare-listings?")) {
      comparisonLinkRequest.current?.abort();
      const controller = new AbortController(); comparisonLinkRequest.current = controller;
      const raw = (new URLSearchParams(path.split("?")[1]).get("ids") || "").split(",").filter(Boolean);
      const ids = [...new Set(raw)];
      if (ids.length > 3 || ids.some(id => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))) {
        setError("Liên kết so sánh cần từ 1 đến 3 mã xe hợp lệ."); return;
      }
      if (!ids.length) return go({ name: "compare" });
      void Promise.all(ids.map(id => request<Listing>("/marketplace/listings/" + id, token, { signal: controller.signal })))
        .then(items => { if (!controller.signal.aborted) { setComparisonItems(items); go({ name: "compare" }); } })
        .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Không tải được các xe so sánh."); });
      return;
    }
    const editMatch = path.match(/^\/sell\/([^/]+)\/edit$/); if (editMatch) return requireAuth({ name: "sell", id: editMatch[1] });
    const managerEdit = path.match(/^\/manager\/products\/([^/]+)\/edit$/); if (managerEdit) return requireAuth({ name: "sell", id: managerEdit[1] });
    if (path === "/manager/products/new") return requireAuth({ name: "sell" });
    if (path.startsWith("/admin") || path.startsWith("/manager")) {
      const pathname = path.split("?")[0]
        .replace(/^\/admin\/(products)$/, "/admin/listings")
        .replace(/^\/admin\/(users)$/, "/admin/accounts")
        .replace(/^\/manager\/(orders|payments)$/, "/manager/transactions");
      const ticket = pathname.endsWith("/support") ? new URLSearchParams(path.split("?")[1] || "").get("ticket") : null;
      return requireAuth({ name: "staff", path: pathname, id: ticket && /^\d+$/.test(ticket) ? ticket : undefined });
    }
    if (path === "/" || path === "/products" || path === "/models") return reset(root);
    if (path.startsWith("/products?") || path.startsWith("/?")) return reset({ name: "home", path: path.slice(path.indexOf("?")) });
    if (path === "/auth") return go({ name: "auth" });
    if (path === "/store") return reset(root);
    if (path === "/favorites") return requireAuth({ name: "favorites" });
    if (path.split("?")[0] === "/my-listings") {
      const id = new URLSearchParams(path.split("?")[1] || "").get("listing");
      return requireAuth({ name: "mine", id: id && /^[0-9a-f-]{36}$/i.test(id) ? id : undefined });
    }
    const sellerMatch = path.match(/^\/seller\/(\d+)(?:\?.*)?$/);
    if (sellerMatch) return go({ name: "seller", id: sellerMatch[1] });
    if (path === "/profile") return requireAuth({ name: "profile" });
    if (path === "/messages") return requireAuth({ name: "messages" });
    if (path === "/sell") return requireAuth({ name: "sell" });
    if (path.startsWith("/listing/")) return go({ name: "detail", id: path.split("/")[2] });
    if (path === "/compare-listings") return go({ name: "compare" });
    if (path === "/viewings") return requireAuth({ name: "viewings" });
    if (path === "/appointments") return requireAuth({ name: "web", path, title: "Lịch xem xe trước đây" });
    if (path === "/exchanges") return requireAuth({ name: "exchanges" });
    const tradeMatch = path.match(/^\/deals\/([0-9a-f-]{36})(?:\?.*)?$/i);
    if (tradeMatch) return requireAuth({ name: "deals", id: tradeMatch[1] });
    if (path === "/deals") return requireAuth({ name: "deals" });
    if (path.startsWith("/deals?")) {
      const offer = new URLSearchParams(path.split("?")[1]).get("offer");
      return requireAuth({ name: "deals", path: offer && /^[0-9a-f-]{36}$/i.test(offer) ? offer : undefined });
    }
    if (path === "/marketplace-account" || path.split("?")[0] === "/my-reports") {
      const report = new URLSearchParams(path.split("?")[1] || "").get("report");
      return requireAuth({ name: "reports", id: report && /^\d+$/.test(report) ? report : undefined });
    }
    if (path === "/notifications") return requireAuth({ name: "notifications" });
    if (path === "/support") return go({ name: "support" });
    if (path.startsWith("/support?")) {
      const ticket = new URLSearchParams(path.split("?")[1]).get("ticket");
      if (ticket && /^\d+$/.test(ticket)) return requireAuth({ name: "support", id: ticket });
      return go({ name: "support" });
    }
    if (path === "/chatbot") return go({ name: "chatbot" });
    go({ name: "web", path, title });
  }, [go, requireAuth, reset, token]);

  useEffect(() => {
    SecureStore.getItemAsync("motionx.mobile.token").then(value => { setToken(value); setReady(true); }).catch(() => setReady(true));
  }, []);
  useEffect(() => {
    if (!token) { setProfile(null); setProfileLoading(false); return; }
    let active = true;
    setProfileLoading(true);
    request<Profile>("/auth/profile", token).then(value => {
      if (!active) return;
      setProfile(value); setFirstName(value.firstName || ""); setLastName(value.lastName || ""); setPhone(value.phoneNumber || "");
    }).catch(cause => {
      if (!active) return;
      if (cause instanceof ApiError && cause.status === 401) { void SecureStore.deleteItemAsync("motionx.mobile.token"); setToken(null); }
      else setError(cause instanceof Error ? cause.message : "Không tải được hồ sơ.");
    }).finally(() => { if (active) setProfileLoading(false); });
    return () => { active = false; };
  }, [token, profileRefresh]);
  useEffect(() => { const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true)); const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false)); return () => { show.remove(); hide.remove(); }; }, []);
  useEffect(() => {
    const sharedDataScreen = ["home", "favorites", "detail"].includes(route.name);
    if (!sharedDataScreen) return;
    const sync = () => { if (AppState.currentState === "active") setRefresh(value => value + 1); };
    const interval = setInterval(sync, 30000);
    const resume = AppState.addEventListener("change", state => { if (state === "active") sync(); });
    return () => { clearInterval(interval); resume.remove(); };
  }, [route.name]);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    setError("");
    const load = async () => {
      try {
        const snapshot = favoriteVersion.current;
        if (route.name === "home") {
          setHomeLoading(true);
          const [items, kinds] = await Promise.all([request<Listing[]>("/marketplace/listings", token), request<Category[]>("/marketplace/categories", token)]);
          if (active) { setListings(items); setCategories(kinds); }
          if (token) { const favorites = await request<Listing[]>("/marketplace/favorites", token); if (active && snapshot === favoriteVersion.current) setFavoriteIds(new Set(favorites.map(item => item.publicId))); }
        }
        if (route.name === "favorites") {
          setFavoritesLoading(true);
          const items = await request<Listing[]>("/marketplace/favorites", token);
          if (active && snapshot === favoriteVersion.current) { setSavedListings(items); setFavoriteIds(new Set(items.map(item => item.publicId))); }
        }
        if (route.name === "detail" && route.id) {
          const item = await request<Listing>(`/marketplace/listings/${route.id}`, token);
          if (active) setDetail(item);
          if (token) { const result = await request<{ favorite: boolean }>(`/marketplace/listings/${route.id}/favorite`, token); if (active && snapshot === favoriteVersion.current) setFavoriteIds(current => { const next = new Set(current); result.favorite ? next.add(route.id!) : next.delete(route.id!); return next; }); }
        }
        if (route.name === "sell" && !categories.length) { const kinds = await request<Category[]>("/marketplace/categories", token); if (active) setCategories(kinds); }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Không tải được dữ liệu."); }
      finally { if (active) { setHomeLoading(false); setFavoritesLoading(false); } }
    };
    void load();
    return () => { active = false; };
  }, [route.name, route.id, refresh, ready, token]);
  useEffect(() => { const listener = BackHandler.addEventListener("hardwareBackPress", () => { if (route.name === "web") return false; if (stack.length > 1) { back(); return true; } return false; }); return () => listener.remove(); }, [route.name, stack.length, back]);
  useEffect(() => {
    if (token && route.name === "detail" && detail && detail.publicId === route.id && ["PUBLISHED", "RESERVED", "SOLD", "EXCHANGED"].includes(detail.status))
      void request("/marketplace/discovery/recent/" + detail.publicId, token, { method: "POST" }).catch(() => undefined);
  }, [token, route.name, route.id, detail?.publicId, detail?.status]);
  const reload = () => setRefresh(value => value + 1);
  const run = async (action: () => Promise<void>) => { setBusy(true); setError(""); try { await action(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Thao tác không thành công."); } finally { setBusy(false); } };

  const signIn = async (values: AuthValues) => run(async () => {
    const result = values.register
      ? await request<{ token: string }>("/auth/register", null, { body: { username: values.username, email: values.email, password: values.password, firstName: values.firstName, lastName: values.lastName } })
      : await request<{ token: string }>("/auth/login/enhanced", null, { body: { usernameOrEmail: values.username, password: values.password } });
    if (!result?.token) throw new Error("Chưa nhận được phiên đăng nhập. Hãy thử đăng nhập lại.");
    await SecureStore.setItemAsync("motionx.mobile.token", result.token);
    setAccountNotice(values.register ? "Tạo tài khoản thành công. Chào mừng bạn đến với MOTIONX!" : "Đăng nhập thành công. Chào mừng bạn trở lại!");
    setToken(result.token); setRegisterMode(false);
    const destination = pendingRoute.current || { name: "profile" as const };
    pendingRoute.current = null; reset(destination);
  });
  const signOut = () => void run(async () => { setAccountNotice(""); setRegisterMode(false); await SecureStore.deleteItemAsync("motionx.mobile.token"); setToken(null); setProfile(null); setFavoriteIds(new Set()); setComparisonItems([]); setAdvisorMessages([]); setChatId(`mobile-${Date.now()}`); setListings([]); reset(root); });
  const toggleFavorite = (id: string, desired = !favoriteIds.has(id)) => {
    if (!token) return requireAuth(route);
    if (favoriteRequests.current.get(id) === token) return;
    favoriteRequests.current.set(id, token);
    favoriteVersion.current++;
    setPendingFavorites(current => new Set(current).add(id));
    setError("");
    const update = async () => {
      try {
        const result = await request<{ saved: boolean }>(`/marketplace/listings/${id}/favorite`, token, { method: desired ? "PUT" : "DELETE" });
        if (previousToken.current !== token) return;
        favoriteVersion.current++;
        setFavoriteIds(current => {
          const next = new Set(current);
          result.saved ? next.add(id) : next.delete(id);
          return next;
        });
        if (!result.saved) setSavedListings(current => current.filter(item => item.publicId !== id));
      } catch (cause) {
        if (previousToken.current === token) setError(cause instanceof Error ? cause.message : "Không cập nhật được yêu thích.");
      } finally {
        if (favoriteRequests.current.get(id) === token) {
          favoriteRequests.current.delete(id);
          setPendingFavorites(current => { const next = new Set(current); next.delete(id); return next; });
        }
      }
    };
    void update();
  };  const startConversation = () => {
    if (!detail) return;
    if (!token) return go({ name: "auth" });
    void run(async () => { const result = await request<{ publicId: string }>(`/marketplace/listings/${detail.publicId}/conversation`, token, { method: "POST" }); go({ name: "thread", id: result.publicId, title: detail.sellerName }); });
  };
  const sendOffer = () => {
    if (!detail) return;
    if (!token) return go({ name: "auth" });
    const amount = Number(offerAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Nhập giá đề nghị hợp lệ.");
      return;
    }
    Alert.alert("Chính sách hủy giao dịch", "Hoàn lại toàn bộ số tiền đã trả nếu hai bên thống nhất hủy giao dịch.", [
      { text: "Quay lại", style: "cancel" },
      { text: "Đồng ý và gửi", onPress: () => void run(async () => {
        await request(`/marketplace/listings/${detail.publicId}/offers`, token, {
          body: { amount, depositAmount: Math.round(amount * .1), message: offerMessage.trim(), policyAccepted: true },
        });
        setOfferAmount("");
        setOfferMessage("");
        Alert.alert("Đã gửi đề nghị", "Người bán sẽ nhận được đề nghị của bạn.");
      }) },
    ]);
  };
  const addComparison = (item: Listing) => { if (comparisonItems.length >= 3 && !comparisonItems.some(value => value.publicId === item.publicId)) { Alert.alert("Tối đa 3 xe", "Bỏ một xe trong bảng so sánh để thêm xe khác."); return; } setComparisonItems(current => current.some(value => value.publicId === item.publicId) ? current.filter(value => value.publicId !== item.publicId) : [...current, item]); };

  const listingCard = (item: Listing) => {
    const available = canOpenMarketplaceListing(item.status);
    return <View key={item.publicId} style={styles.card}>
      {available ? <Pressable accessibilityRole="button" accessibilityLabel={"Xem " + item.title} onPress={() => go({ name: "detail", id: item.publicId })}>
        {item.imageUrl ? <Image source={{ uri: mediaUrl(item.imageUrl) }} style={styles.cardImage} resizeMode="contain" />
          : <View style={[styles.cardImage, styles.placeholder]}><Text style={styles.muted}>Chưa có ảnh xe</Text></View>}
      </Pressable> : <Text style={[styles.muted, { padding: 16 }]}>Tin hiện không công khai</Text>}
      <View style={styles.cardBody}>
        <Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text>
        <Text style={styles.price}>{priceText(item.price)}</Text>
        <Text style={styles.muted}>{item.province}</Text>
        <Button label="Bỏ khỏi yêu thích" outline disabled={pendingFavorites.has(item.publicId)} onPress={() => toggleFavorite(item.publicId, false)} />
      </View>
    </View>;
  };
  if (!ready) return <View style={styles.center}><ActivityIndicator color={purple} size="large" /></View>;
  if (route.name === "web") return <View style={{ flex: 1 }}><View style={styles.webHeader}><BackButton onPress={back} /><Text style={styles.webTitle} numberOfLines={1}>{route.title}</Text></View><Navigation initialPath={route.path} sessionToken={token} onTokenChange={value => { if (value === token) return; setToken(value); if (value) void SecureStore.setItemAsync("motionx.mobile.token", value); else void SecureStore.deleteItemAsync("motionx.mobile.token"); }} onNativeNavigate={path => { const pathname = path.split("?")[0]; if (["/", "/products", "/models", "/favorites", "/my-listings", "/profile", "/sell", "/messages", "/compare-listings", "/viewings", "/appointments", "/exchanges", "/deals", "/notifications", "/my-reports", "/marketplace-account", "/support", "/chatbot"].includes(pathname) || pathname.startsWith("/listing/") || pathname.startsWith("/seller/") || pathname.startsWith("/deals/") || pathname.startsWith("/sell/") || pathname.startsWith("/admin") || pathname.startsWith("/manager")) { openPath(path, "MOTIONX"); return true; } return false; }} onExit={back} hideTabs /></View>;

  const ownDetail = route.name === "detail" && (["mine", "staff"].includes(route.path || "") || detail?.sellerId === profile?.userId);
  let content: ReactNode;
  if (route.name === "home") {
    content = <HomeScreen token={token} key={route.path || "home"} initialSearch={route.path} brands={brands} profile={profile} listings={listings} categories={categories} favorites={favoriteIds} pendingFavorites={pendingFavorites} comparison={comparisonItems} refreshing={homeLoading} error={error} onRefresh={reload} onFavorite={toggleFavorite} onCompare={addComparison} onDetail={id => go({ name: "detail", id })} onOpen={openPath} onMenu={() => go({ name: "menu" })} />;
  } else if (route.name === "favorites") {
    content = <Page refreshing={favoritesLoading} onRefresh={reload}><SectionTitle title="Yêu thích" subtitle={`${savedListings.length} tin xe đã lưu`} />
      <Notice text={error} />
      {savedListings.map(listingCard)}
      {favoritesLoading && !savedListings.length ? <ActivityIndicator color={purple} /> : null}
      {!favoritesLoading && !savedListings.length && !error ? <Text style={styles.empty}>Bạn chưa lưu tin xe nào.</Text> : null}
    </Page>;
  } else if (route.name === "detail") {
    content = <Page refreshing={false} onRefresh={reload}>{detail && detail.publicId === route.id ? <>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>{(detail.images?.length ? detail.images : detail.imageUrl ? [detail.imageUrl] : []).map((url, index) => <MediaPreview key={`${url}-${index}`} uri={url} style={styles.heroImage} />)}</ScrollView>
      <Text style={styles.detailTitle}>{detail.title}</Text><Text style={styles.detailPrice}>{priceText(detail.price)}</Text><Text style={styles.muted}>{detail.province}{detail.district ? `, ${detail.district}` : ""} · {detail.condition}</Text>
      {ownDetail ? <><Text style={styles.muted}>{route.path === "staff" ? "Bản xem trước để kiểm tra nội dung và hình ảnh tin đăng." : "Đây là bản xem trước tin của bạn. Bạn có thể sửa tin trong mục Tin của tôi."}</Text>{route.path !== "staff" && ["DRAFT", "REJECTED", "PUBLISHED", "PENDING_REVIEW"].includes(detail.status) ? <Button label="Sửa tin này" onPress={() => go({ name: "sell", id: detail.publicId })} /> : null}</> : <View style={styles.actions}><Button label={favoriteIds.has(detail.publicId) ? "♥ Đã lưu" : "♡ Yêu thích"} outline disabled={pendingFavorites.has(detail.publicId)} onPress={() => toggleFavorite(detail.publicId)} /><Button label="Nhắn tin" onPress={startConversation} /></View>}
      <Button label={comparisonItems.some(item => item.publicId === detail.publicId) ? "Bỏ khỏi so sánh" : `Thêm vào so sánh (${comparisonItems.length}/3)`} disabled={!comparisonItems.some(item => item.publicId === detail.publicId) && comparisonItems.length >= 3} outline onPress={() => addComparison(detail)} /><Button label="Mở bảng so sánh xe" outline onPress={() => go({ name: "compare" })} />
      <Text style={styles.section}>Thông tin xe</Text><Text style={styles.body}>{detail.description}</Text>
      <Text style={styles.muted}>Người bán: {detail.sellerName}</Text>{detail.manufactureYear ? <Text style={styles.muted}>Năm sản xuất: {detail.manufactureYear}</Text> : null}{detail.mileageKm != null ? <Text style={styles.muted}>Số km: {detail.mileageKm.toLocaleString("vi-VN")}</Text> : null}
      {!ownDetail ? <>
        {detail.sellerPhone ? <Button label="Gọi người bán" outline onPress={() => void Linking.openURL(`tel:${detail.sellerPhone}`)} /> : null}
        <Text style={styles.section}>Đề nghị mua</Text><Field label="Giá đề nghị (VND)" value={offerAmount} onChangeText={setOfferAmount} keyboardType="numeric" /><Field label="Lời nhắn" value={offerMessage} onChangeText={setOfferMessage} multiline /><Button label="Gửi đề nghị" disabled={busy} onPress={sendOffer} />
        <View style={styles.actions}><Button label="Xem người bán" outline onPress={() => go({ name: "seller", id: String(detail.sellerId) })} /><Button label="Báo cáo tin" outline onPress={() => { if (!token) requireAuth({ name: "detail", id: detail.publicId }); else setReportOpen(true); }} /></View>{token ? <ListingReport key={detail.publicId} id={detail.publicId} token={token} open={reportOpen}
          onClose={() => setReportOpen(false)} onViewReports={id => go({ name: "reports", id: id?.toString() })} /> : null}
        <Button label="Đặt lịch xem xe" outline onPress={() => requireAuth({ name: "viewings", id: detail.publicId })} /><Button label="Hỏi AI về xe này" outline onPress={() => go({ name: "chatbot", id: detail.publicId })} />{detail.exchangeAllowed ? <Button label="Đề nghị trao đổi xe" outline onPress={() => requireAuth({ name: "exchanges", id: detail.publicId })} /> : null}
      </> : null}
    </> : <ActivityIndicator color={purple} />}<Notice text={error} /></Page>;
  } else if (route.name === "auth") {
    content = <AuthScreen registerMode={registerMode} busy={busy} error={error} onModeChange={value => { setRegisterMode(value); setError(""); }} onSubmit={signIn} />;
  } else if (route.name === "messages") {
    content = token ? <InboxScreen token={token} onOpen={(id, title) => go({ name: "thread", id, title })} /> : <Page><Button label="Đăng nhập để nhắn tin" onPress={() => requireAuth(route)} /></Page>;
  } else if (route.name === "thread") {
    content = token && route.id ? <ConversationScreen key={route.id} token={token} userId={profile?.userId} conversationId={route.id} title={route.title} onListing={id => go({ name: "detail", id })} /> : <Page><Button label="Đăng nhập để nhắn tin" onPress={() => requireAuth(route)} /></Page>;
  } else if (route.name === "sell") {
    content = token ? <SellScreen key={route.id || "new"} token={token} editId={route.id} userId={profile?.userId} onDone={() => reset({ name: "mine" })} /> : <Page><Button label="Đăng nhập để đăng tin" onPress={() => requireAuth(route)} /></Page>;
  } else if (route.name === "compare") {
    content = <ComparisonScreen token={token} selected={comparisonItems} onSelect={setComparisonItems} onDetail={id => go({ name: "detail", id })} />;
  } else if (route.name === "chatbot") {
    content = <ChatbotScreen token={token} listingId={route.id} chatId={chatId} onChatId={setChatId} messages={advisorMessages} onMessages={setAdvisorMessages} onOpen={openPath} onBack={() => { if (stack.length > 1) back(); else reset(root); }} />;
  } else if (route.name === "viewings") {
    content = token ? <ViewingsScreen key={(route.path || "") + (route.id || "")} token={token} listingId={route.id} requestId={route.path} userId={profile?.userId} onChat={id => go({ name: "thread", id })} onDetail={id => go({ name: "detail", id })} /> : <Page><Button label="Đăng nhập để xem lịch" onPress={() => requireAuth(route)} /></Page>;
  } else if (route.name === "exchanges") {
    content = token ? <ExchangesScreen key={(route.path || "") + (route.id || "")} token={token} listingId={route.id} requestId={route.path} userId={profile?.userId} onOpen={openPath} /> : <Page><Button label="Đăng nhập để trao đổi xe" onPress={() => requireAuth(route)} /></Page>;
  } else if (route.name === "reports") {
    content = token ? <MyReportsScreen key={route.id ?? "all"} token={token} reportId={route.id} openListing={id => go({ name: "detail", id })} />
      : <Page><Button label="Đăng nhập để xem báo cáo" onPress={() => requireAuth(route)} /></Page>;
  } else if (route.name === "seller" && route.id) {
    content = <SellerProfileScreen key={route.id + ":" + (token ? profile?.userId ?? "signed-in" : "public")}
      sellerId={route.id} token={token} viewerId={profile?.userId} onSignIn={() => requireAuth(route)}
      openListing={id => go({ name: "detail", id })} />;
  } else if (route.name === "deals") {
    content = token && route.id
      ? <TradeDetailScreen key={route.id} id={route.id} token={token} viewerId={profile?.userId} />
      : token
        ? <DealsScreen key={route.path ?? "all-offers"} token={token} userId={profile?.userId} offerId={route.path} onExchanges={() => go({ name: "exchanges" })}
            onDetail={id => go({ name: "detail", id })} onTransaction={id => go({ name: "deals", id })} />
        : <Page><Button label="Đăng nhập để xem giao dịch" onPress={() => requireAuth(route)} /></Page>;
  } else if (route.name === "notifications") {
    content = token ? <NotificationsScreen token={token} onOpen={openPath} /> : <Page><Button label="Đăng nhập để xem thông báo" onPress={() => requireAuth(route)} /></Page>;
  } else if (route.name === "support") {
    content = <SupportScreen key={(route.id || "all") + ":" + (token ? profile?.userId ?? "signed-in" : "public")}
      token={token} profile={profile} ticketId={route.id} openListing={id => go({ name: "detail", id })} />;
  } else if (route.name === "staff") {
    const path = route.path || "/manager";
    const scope = path.startsWith("/admin") ? "admin" : "manager";
    const section = path.split("/")[2] || "overview";
    const allowed = scope === "admin" ? profile?.roles.includes("ADMIN") : profile?.roles.some(role => role === "MANAGER" || role === "ADMIN");
    if (!token) content = <Page><Button label="Đăng nhập để quản lý" onPress={() => requireAuth(route)} /></Page>;
    else if (!profile) content = <View style={styles.center}><ActivityIndicator color={purple} /></View>;
    else if (!allowed) content = <Page><SectionTitle title="Không có quyền truy cập" subtitle="Tài khoản này không có vai trò phù hợp." /></Page>;
    else if (section === "products" && scope === "manager") content = <MyListingsScreen key={route.id || "mine"} token={token} listingId={route.id} onCreate={() => go({ name: "sell" })} onEdit={id => go({ name: "sell", id })} onPreview={id => go({ name: "detail", id, path: "mine" })} />;
    else if (section === "support") content = <StaffSupportScreen key={scope + ":" + (route.id ?? "all")} token={token} scope={scope} ticketId={route.id} />;
    else if (scope === "admin" && section === "accounts") content = <AdminAccountsScreen token={token} ownId={profile.userId} />;
    else if (scope === "admin" && section === "catalog") content = <AdminCatalogScreen token={token} />;
    else if (["listings", "reports", "transactions"].includes(section)) content = <StaffOperationsScreen token={token} view={section as OperationsView} staffId={profile.userId} onNavigate={view => go({ name: "staff", path: `/${scope}/${view}` })} onListing={id => go({ name: "detail", id, path: "staff" })} />;
    else content = <StaffHomeScreen token={token} scope={scope} onOpen={next => openPath(next, "Quản trị")} />;
  } else if (route.name === "mine") {
    content = token ? <MyListingsScreen key={route.id || "mine"} token={token} listingId={route.id} onCreate={() => go({ name: "sell" })} onEdit={id => go({ name: "sell", id })} onPreview={id => go({ name: "detail", id, path: "mine" })} /> : <Page><Button label="Đăng nhập để quản lý tin" onPress={() => requireAuth(route)} /></Page>;
  } else if (route.name === "profile") {
    content = token ? <AccountScreen profile={profile} loading={profileLoading || !profile && !error} busy={busy} error={error} notice={accountNotice} counts={counts}
      firstName={firstName} lastName={lastName} phone={phone} onFirstName={setFirstName} onLastName={setLastName} onPhone={setPhone}
      onDismissNotice={() => setAccountNotice("")} onRetry={() => { setError(""); setProfileRefresh(value => value + 1); }} onOpen={openPath}
      onAdvanced={() => go({ name: "web", path: "/profile", title: "Hồ sơ" })} onSignOut={signOut}
      onSave={async () => {
        let saved = false;
        await run(async () => {
          const updated = await request<Profile>("/auth/profile", token, { method: "PUT", body: { firstName: firstName.trim(), lastName: lastName.trim(), phoneNumber: phone.trim() } });
          setProfile(updated); setFirstName(updated.firstName || ""); setLastName(updated.lastName || ""); setPhone(updated.phoneNumber || "");
          setAccountNotice("Đã lưu thông tin cá nhân của bạn."); saved = true;
        });
        return saved;
      }} /> : <Page><Button label="Đăng nhập" onPress={() => go({ name: "auth" })} /></Page>;
  } else {
    content = <MarketplaceMenu profile={profile} counts={counts} onClose={() => reset(root)} onOpen={openPath} />;
  }

  const tabItems = [
    { name: "home", label: "Trang chủ", icon: "home-outline" },
    { name: "favorites", label: "Yêu thích", icon: "heart-outline" },
    { name: "sell", label: "Đăng tin", icon: "add-circle-outline" },
    { name: "messages", label: "Tin nhắn", icon: "chatbubbles-outline" },
    { name: "menu", label: "Danh mục", icon: "menu-outline" }
  ] as const;
  return <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    {route.name !== "home" && route.name !== "menu" && route.name !== "chatbot" ? <View style={styles.header}><BackButton onPress={() => { if (stack.length > 1) back(); else reset(root); }} /><Text style={styles.headerTitle} numberOfLines={1}>{route.name === "auth" ? registerMode ? "Đăng ký" : "Đăng nhập" : screenTitles[route.name] || "MOTIONX"}</Text></View> : null}
    {content}
    {!keyboardVisible && route.name !== "thread" && route.name !== "auth" ? <View style={styles.tabBar}>{tabItems.map(tab => <Pressable key={tab.name} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected: route.name === tab.name }} style={[styles.tab, route.name === tab.name && styles.activeTab]} onPress={() => { if (["favorites", "sell", "messages"].includes(tab.name) && !token) requireAuth({ name: tab.name }); else reset({ name: tab.name }); }}><View style={{ position: "relative" }}><Icon name={tab.icon} size={23} color={route.name === tab.name ? purple : "#9a8da8"} />{(counts[tab.name === "favorites" ? "/favorites" : tab.name === "messages" ? "/messages" : tab.name === "menu" ? "/notifications" : ""] || 0) > 0 ? <Text accessibilityLiveRegion="polite" style={{ position: "absolute", top: -7, right: -17, minWidth: 18, paddingHorizontal: 4, borderRadius: 10, backgroundColor: "#ef3f7f", color: "#fff", textAlign: "center", fontSize: 10, fontWeight: "800" }}>{badgeText(counts[tab.name === "favorites" ? "/favorites" : tab.name === "messages" ? "/messages" : "/notifications"])}</Text> : null}</View><Text numberOfLines={1} style={[styles.tabText, route.name === tab.name && { color: purple }]}>{tab.label}</Text></Pressable>)}</View> : null}
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff9f6" }, scroll: { flex: 1 }, page: { padding: 18, paddingBottom: 28 }, center: { flex: 1, justifyContent: "center", alignItems: "center" },
  brand: { backgroundColor: "#1b1038", paddingHorizontal: 19, paddingTop: 11, paddingBottom: 12, flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }, brandText: { fontSize: 23, fontWeight: "900", color: "white", letterSpacing: 1 }, brandCaption: { fontSize: 10, fontWeight: "800", color: "#ddd6fe", letterSpacing: 2 },
  header: { backgroundColor: "white", borderBottomColor: "#ede9f4", borderBottomWidth: 1, padding: 14, flexDirection: "row", alignItems: "center" }, headerTitle: { marginLeft: 14, fontWeight: "800", fontSize: 16, color: "#24133d", flex: 1, minWidth: 0 }, webHeader: { padding: 14, backgroundColor: "#fff", flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: "#eee" }, webBack: { color: purple, fontWeight: "800", fontSize: 16 }, webTitle: { marginLeft: 16, fontWeight: "700", flex: 1 },
  title: { fontSize: 27, fontWeight: "900", color: "#24133d", marginBottom: 4 }, detailTitle: { fontSize: 23, fontWeight: "800", color: "#24133d", marginTop: 17 }, detailPrice: { color: purple, fontWeight: "900", fontSize: 25, marginVertical: 8 }, section: { color: "#24133d", fontSize: 18, fontWeight: "800", marginTop: 22, marginBottom: 12 }, body: { color: "#3b3347", lineHeight: 22, fontSize: 15, marginBottom: 12 }, label: { fontSize: 13, fontWeight: "700", color: "#51465e", marginBottom: 6 }, muted: { color: "#777083", fontSize: 13, lineHeight: 19, marginBottom: 5 }, small: { color: "#817b89", fontSize: 12 }, resultCount: { fontSize: 13, fontWeight: "700", color: "#6c6478", marginBottom: 12 }, empty: { color: "#777083", textAlign: "center", padding: 28 }, notice: { padding: 12, backgroundColor: "#fef2f2", color: "#b91c1c", borderRadius: 10, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: "#ded7e7", backgroundColor: "#fff", borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, color: "#24133d", fontSize: 15 }, button: { backgroundColor: purple, borderRadius: 15, paddingHorizontal: 16, paddingVertical: 13, alignItems: "center", marginVertical: 5, flexGrow: 1, flexShrink: 1 }, buttonOutline: { backgroundColor: "#fff", borderColor: "#c4b5fd", borderWidth: 1 }, buttonText: { color: "#fff", fontWeight: "800", fontSize: 14, textAlign: "center" },
  chip: { borderColor: "#ddd6fe", borderWidth: 1, backgroundColor: "white", borderRadius: 25, paddingVertical: 9, paddingHorizontal: 15, marginRight: 8 }, chipActive: { backgroundColor: purple }, chipText: { color: purple, fontSize: 13, fontWeight: "700" }, chipTextActive: { color: "white" },
  card: { borderWidth: 1, borderColor: "#eee7f7", borderRadius: 19, overflow: "hidden", backgroundColor: "white", marginBottom: 16 }, cardImage: { width: "100%", height: 185, backgroundColor: "#f8f5ff" }, placeholder: { alignItems: "center", justifyContent: "center" }, cardBody: { padding: 15 }, cardTitle: { color: "#24133d", fontSize: 16, fontWeight: "800", flex: 1 }, price: { color: purple, fontSize: 18, fontWeight: "900", marginVertical: 6 }, row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 5 }, heart: { fontSize: 27, color: purple }, heroImage: { width: 320, height: 240, backgroundColor: "#fff", borderRadius: 16, marginRight: 8 }, actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  listRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#fff", borderWidth: 1, borderColor: "#eee7f7", borderRadius: 14, padding: 15, marginBottom: 9 }, badge: { backgroundColor: purple, color: "#fff", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, fontWeight: "800" }, message: { backgroundColor: "white", padding: 12, borderRadius: 14, marginBottom: 9, borderWidth: 1, borderColor: "#eee7f7" }, composer: { flexDirection: "row", alignItems: "center", backgroundColor: "white", borderTopWidth: 1, borderColor: "#eee7f7", paddingHorizontal: 9, paddingVertical: 7, gap: 6 }, composerInput: { flex: 1, backgroundColor: "#f5f1fb", borderRadius: 20, paddingHorizontal: 13, paddingVertical: 8, maxHeight: 90 }, composerIcon: { color: purple, fontSize: 24, fontWeight: "800", paddingHorizontal: 4 },
  tabBar: { flexDirection: "row", flexShrink: 0, backgroundColor: "white", borderTopWidth: 1, borderTopColor: "#eee7f7", padding: 5 }, tab: { flex: 1, minWidth: 0, paddingHorizontal: 2, borderRadius: 12, alignItems: "center", justifyContent: "center", minHeight: 56 }, activeTab: { backgroundColor: "#f3ecff" }, tabIcon: { fontSize: 23, lineHeight: 29, color: "#8a8195" }, tabText: { fontSize: 11, lineHeight: 17, color: "#8a8195", fontWeight: "700" },
  shortcuts: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 }, shortcut: { width: "48%", paddingHorizontal: 10, paddingVertical: 16, backgroundColor: "#ede5fc", borderRadius: 14 }, shortcutText: { color: purple, fontWeight: "800", fontSize: 14, textAlign: "center" },
  footer: { backgroundColor: "#24133d", padding: 20, borderRadius: 18, marginTop: 22 }, footerBrand: { color: "white", fontSize: 22, fontWeight: "900", marginBottom: 10 }, footerText: { color: "#e6dcf7", fontSize: 13, lineHeight: 22 }, footerLink: { minHeight: 44, justifyContent: "center" },
});
