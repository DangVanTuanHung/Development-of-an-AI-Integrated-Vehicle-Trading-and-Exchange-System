import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import { webDestination, webOrigin } from "./src/config";
import { Action, ErrorNotice, Loading } from "./src/ui";

export default function Navigation({ initialPath = "/" }: { initialPath?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <View><ErrorNotice text="Không thể mở trang web MOTIONX." />
      <Action title="Thử lại" onPress={() => setFailed(false)} />
    </View>;
  }
  return <WebView
    accessibilityLabel="Trang web MOTIONX"
    source={{ uri: webDestination(initialPath) }}
    originWhitelist={["http://*", "https://*"]}
    startInLoadingState
    renderLoading={() => <Loading />}
    onError={() => setFailed(true)}
    onShouldStartLoadWithRequest={({ url }) => {
      try {
        const destination = new URL(url);
        if (destination.origin === webOrigin) return true;
        if (["http:", "https:", "tel:", "mailto:"].includes(destination.protocol)) {
          void Linking.openURL(url).catch(() => undefined);
        }
      } catch { /* Ignore unsupported external destinations. */ }
      return false;
    }}
    renderError={() => <Text>Không thể mở trang web MOTIONX.</Text>}
  />;
}
