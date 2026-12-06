import { useCallback, useEffect, useRef, useState } from "react";
import Constants from "expo-constants";
import * as FileSystem from "expo-file-system/legacy";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Keyboard,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View
} from "react-native";
import { WebView } from "react-native-webview";

const FALLBACK_URL = "https://kineticstore.online";
const webUrl = (() => {
  try {
    const configured = process.env.EXPO_PUBLIC_WEB_URL?.trim() || Constants.expoConfig?.extra?.webUrl;
    const metroHost = Constants.expoConfig?.hostUri?.split(":")[0];
    const localUrl = __DEV__ && metroHost && !["localhost", "127.0.0.1"].includes(metroHost)
      ? `http://${metroHost}:5173`
      : FALLBACK_URL;
    const value = new URL(configured || localUrl);
    return value.protocol === "http:" || value.protocol === "https:" ? value.origin : FALLBACK_URL;
  } catch {
    return FALLBACK_URL;
  }
})();

const tabs = [
  { path: "/", label: "Trang chủ", icon: "⌂" },
  { path: "/favorites", label: "Yêu thích", icon: "♡" },
  { path: "/sell", label: "Đăng tin", icon: "+" },
  { path: "/messages", label: "Tin nhắn", icon: "✉" },
  { path: "/profile", label: "Tài khoản", icon: "♙" }
] as const;

// Keep the native tabs in sync with React Router's history changes.
const navigationBridge = `
  (function () {
    if (window.__motionxBridgeReady) return;
    window.__motionxBridgeReady = true;
    var viewport = document.querySelector('meta[name="viewport"]');
    if (!viewport) { viewport = document.createElement("meta"); viewport.name = "viewport"; document.head.appendChild(viewport); }
    viewport.content = "width=device-width, initial-scale=1, viewport-fit=cover";
    function report() {
      var remembered = null;
      try { remembered = localStorage.getItem("motionx.remembered-auth.v1"); } catch (e) {}
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: "navigation", url: location.href, token: sessionStorage.getItem("motionx.tab-auth.v1") || remembered }));
    }
    ["pushState", "replaceState"].forEach(function (method) {
      var original = history[method];
      history[method] = function () {
        var result = original.apply(this, arguments);
        report();
        return result;
      };
    });
    window.addEventListener("popstate", report);
    window.addEventListener("hashchange", report);
    function saveDownload(link) {
      if (!link.download || !/^(blob:|data:)/i.test(link.href)) return false;
      fetch(link.href).then(function (response) { return response.blob(); }).then(function (blob) {
        if (blob.size > 12 * 1024 * 1024) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: "download_error", error: "Tệp lớn hơn 12 MB. Vui lòng tải từ trình duyệt." }));
          return;
        }
        var reader = new FileReader();
        reader.onload = function () {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: "download",
            name: link.download,
            mime: blob.type || "application/octet-stream",
            base64: String(reader.result).split(",")[1]
          }));
        };
        reader.readAsDataURL(blob);
      }).catch(function () {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: "download_error", error: "Không thể tải tệp này." }));
      });
      return true;
    }
    var originalClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (saveDownload(this)) return;
      return originalClick.apply(this, arguments);
    };
    document.addEventListener("click", function (event) {
      var target = event.target;
      var link = target && target.closest ? target.closest("a[download]") : null;
      if (link && saveDownload(link)) event.preventDefault();
    }, true);
    report();
  })();
  true;
`;

const Navigation = ({ initialPath = "/", sessionToken, onTokenChange, onNativeNavigate, onExit, hideTabs = false }: { initialPath?: string; sessionToken?: string | null; onTokenChange?: (token: string | null) => void; onNativeNavigate?: (path: string) => boolean; onExit?: () => void; hideTabs?: boolean }) => {
  const webView = useRef<WebView<{}>>(null);
  const intercepted = useRef("");
  const intercept = (value: string) => { try { const url = new URL(value); const path = url.pathname + url.search; if (url.origin !== webUrl || path === initialPath || !onNativeNavigate) return false; if (intercepted.current === path) return true; if (onNativeNavigate(path)) { intercepted.current = path; return true; } } catch {} return false; };
  // Seed once per embedded session; later page changes must preserve web login/logout.
  const bootstrap = useRef({ token: sessionToken, id: `mobile-${Date.now()}-${Math.random()}` });
  const seedSession = (reload: boolean) => `try {
    if (location.origin === ${JSON.stringify(webUrl)} && sessionStorage.getItem("motionx.mobile.bootstrap") !== ${JSON.stringify(bootstrap.current.id)}) {
      ${bootstrap.current.token ? `sessionStorage.setItem("motionx.tab-auth.v1", ${JSON.stringify(bootstrap.current.token)});` : bootstrap.current.token === null ? `sessionStorage.removeItem("motionx.tab-auth.v1");` : ""}
      ${bootstrap.current.token !== undefined ? `try { localStorage.removeItem("motionx.remembered-auth.v1"); } catch (e) {}` : ""}
      sessionStorage.setItem("motionx.mobile.bootstrap", ${JSON.stringify(bootstrap.current.id)});
      ${reload ? "location.reload();" : ""}
    }
  } catch (e) {} true;`;
  const [currentUrl, setCurrentUrl] = useState(webUrl + initialPath);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const currentPath = (() => {
    try {
      const url = new URL(currentUrl);
      return url.origin === webUrl ? url.pathname : "";
    } catch {
      return "";
    }
  })();

  const navigate = useCallback((path: string) => {
    setFailed(false);
    // A regular navigation preserves sessionStorage within the same WebView.
    webView.current?.injectJavaScript(`window.location.assign(${JSON.stringify(webUrl + path)}); true;`);
  }, []);

  const saveDownload = async (message: { name?: string; mime?: string; base64?: string }) => {
    if (!message.base64) return;
    const name = (message.name || "motionx-download").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 120);
    const mime = message.mime?.split(";")[0] || "application/octet-stream";
    try {
      const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (!permission.granted) return;
      const uri = await FileSystem.StorageAccessFramework.createFileAsync(permission.directoryUri, name, mime);
      await FileSystem.StorageAccessFramework.writeAsStringAsync(uri, message.base64, {
        encoding: FileSystem.EncodingType.Base64
      });
      Alert.alert("Đã lưu tệp", `Đã lưu ${name} vào thư mục bạn chọn.`);
    } catch {
      Alert.alert("Không thể lưu tệp", "Vui lòng chọn thư mục khác và thử lại.");
    }
  };

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canGoBack) {
        webView.current?.goBack();
        return true;
      }
      if (onExit) { onExit(); return true; }
      if (currentPath && currentPath !== "/") {
        navigate("/");
        return true;
      }
      return false;
    });
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false));
    return () => { back.remove(); show.remove(); hide.remove(); };
  }, [canGoBack, currentPath, navigate, onExit]);

  return (
    <View style={styles.screen}>
      <View style={styles.webArea}>
        <WebView<{}>
          key={retryKey}
          ref={webView}
          source={{ uri: webUrl + initialPath }}
          style={styles.webView}
          originWhitelist={["http://*", "https://*"]}
          injectedJavaScript={`${seedSession(true)} if (location.origin === ${JSON.stringify(webUrl)}) { ${navigationBridge} } true;`}
          injectedJavaScriptBeforeContentLoaded={seedSession(false)}
          onMessage={(event) => {
            try {
              const message = JSON.parse(event.nativeEvent.data);
              if (message.type === "navigation" && typeof message.url === "string") {
                setCurrentUrl(message.url);
                if (onTokenChange && new URL(event.nativeEvent.url).origin === webUrl && new URL(message.url).origin === webUrl && typeof message.token !== "undefined") {
                  onTokenChange(typeof message.token === "string" ? message.token : null);
                }
                intercept(message.url);
              } else if (message.type === "download") {
                void saveDownload(message);
              } else if (message.type === "download_error") {
                Alert.alert("Không thể tải tệp", String(message.error));
              }
            } catch {
              // Ignore messages from pages outside MOTIONX.
            }
          }}
          onShouldStartLoadWithRequest={(request) => {
            if (request.isTopFrame !== false && intercept(request.url)) return false;
            if (/^(tel:|mailto:|sms:|geo:|intent:|market:|vnpay:)/i.test(request.url)) {
              void Linking.openURL(request.url).catch(() => undefined);
              return false;
            }
            return /^(https?:|about:|blob:|data:)/i.test(request.url);
          }}
          onNavigationStateChange={(state) => {
            setCurrentUrl(state.url);
            setCanGoBack(state.canGoBack);
            setLoading(state.loading);
          }}
          onError={() => { setLoading(false); setFailed(true); }}
          onLoadEnd={() => setLoading(false)}
          javaScriptEnabled
          domStorageEnabled
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          setSupportMultipleWindows={false}
          mixedContentMode={__DEV__ ? "compatibility" : "never"}
          renderLoading={() => <View style={styles.loader}><ActivityIndicator size="large" color="#7c3aed" /></View>}
          startInLoadingState
        />
        {loading && !failed ? <View pointerEvents="none" style={styles.loadingBar} /> : null}
        {failed ? (
          <View style={styles.errorPane}>
            <Text style={styles.errorIcon}>⌁</Text>
            <Text style={styles.errorTitle}>Không thể kết nối MOTIONX</Text>
            <Text style={styles.errorText}>Kiểm tra mạng và địa chỉ web, rồi thử lại. Nếu chạy web trên máy tính, điện thoại cần dùng cùng mạng Wi-Fi.</Text>
            <Pressable accessibilityRole="button" style={styles.retryButton} onPress={() => { setFailed(false); setRetryKey((value) => value + 1); }}>
              <Text style={styles.retryLabel}>Thử lại</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      {!keyboardVisible && !hideTabs ? (
        <View style={styles.tabBar} accessibilityRole="tablist">
          {tabs.map((tab) => {
            const selected = currentPath === tab.path;
            return (
              <Pressable
                key={tab.path}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={tab.label}
                onPress={() => navigate(tab.path)}
                style={[styles.tab, selected && styles.selectedTab]}
              >
                <Text style={[styles.tabIcon, selected && styles.selectedTabText]}>{tab.icon}</Text>
                <Text style={[styles.tabLabel, selected && styles.selectedTabText]} numberOfLines={1}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff8f5" },
  webArea: { flex: 1 },
  webView: { flex: 1, backgroundColor: "#fff8f5" },
  loader: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#fff8f5" },
  loadingBar: { position: "absolute", top: 0, left: 0, right: 0, height: 3, backgroundColor: "#7c3aed" },
  errorPane: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", padding: 30, backgroundColor: "#fff8f5" },
  errorIcon: { fontSize: 64, color: "#7c3aed", marginBottom: 10 },
  errorTitle: { fontSize: 21, fontWeight: "800", color: "#251047", textAlign: "center" },
  errorText: { fontSize: 14, lineHeight: 22, color: "#665e72", textAlign: "center", marginTop: 10, marginBottom: 22 },
  retryButton: { backgroundColor: "#7c3aed", borderRadius: 22, paddingHorizontal: 28, paddingVertical: 13 },
  retryLabel: { color: "#fff", fontSize: 15, fontWeight: "700" },
  tabBar: { flexDirection: "row", backgroundColor: "#fff", borderTopWidth: 1, borderTopColor: "#ede9f4", paddingTop: 6, paddingBottom: 5, elevation: 8 },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 52, borderRadius: 12, marginHorizontal: 2 },
  selectedTab: { backgroundColor: "#f3e8ff" },
  tabIcon: { fontSize: 22, lineHeight: 27, color: "#827a90" },
  tabLabel: { fontSize: 10, fontWeight: "600", color: "#827a90" },
  selectedTabText: { color: "#6d28d9", fontWeight: "800" }
});

export default Navigation;
