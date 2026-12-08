// Development entry used only by native-layout-check.cjs with intercepted fixtures.
import { registerRootComponent } from "expo";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { ConversationScreen } from "../src/MessagesScreen";
function Preview() { return <SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: "#f8f5fc" }}><ConversationScreen token="preview-only" userId={1} conversationId="preview" onListing={() => undefined} /></SafeAreaView></SafeAreaProvider>; }
registerRootComponent(Preview);
