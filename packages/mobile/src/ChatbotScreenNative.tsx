import { type ComponentRef, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import AdvisorNeedsForm from "./AdvisorNeedsForm";
import Icon from "./Icon";
import BackButton from "./BackButton";
import { mediaUrl, priceText, request } from "./api";
import { cleanChatText } from "./chatDisplayText";
import { errorMessage } from "./ui";

type Recommendation = { name: string; slug: string; price: number; imageUrl?: string; reason?: string; detailUrl?: string };
export type AdvisorMessage = { role: "user" | "assistant"; text: string; displayText?: string; recommendations?: Recommendation[] };
type Conversation = { chatId: string; preview: string; updatedAt: string };
type HistoryMessage = { role: "user" | "assistant"; text: string; recommendations?: Recommendation[] };
type Props = { token: string | null; chatId: string; onChatId: (id: string) => void; messages: AdvisorMessage[]; onMessages: (items: AdvisorMessage[]) => void; onOpen: (path: string, title: string) => void; listingId?: string; onBack?: () => void };

const examples = ["Tư vấn xe đi làm 30 km/ngày, dưới 30 triệu", "Tìm xe có hỗ trợ trao đổi", "Hướng dẫn đăng bán xe"];

export default function ChatbotScreenNative({ token, chatId, onChatId, messages, onMessages, onOpen, listingId, onBack }: Props) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const locked = useRef(false);
  const newChat = useRef(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const loadConversation = async (id: string) => {
    if (!token) return;
    try {
      const history = await request<HistoryMessage[]>(`/chatbot/conversations/${encodeURIComponent(id)}`, token);
      onChatId(id);
      onMessages(history.map(item => ({ role: item.role, text: item.text, recommendations: item.recommendations || [] })));
      setHistoryOpen(false);
      setFormOpen(false);
      setError("");
      newChat.current = false;
    } catch (cause) { setError(errorMessage(cause)); }
  };

  useEffect(() => {
    if (!token) { setConversations([]); setHistoryLoading(false); return; }
    let active = true;
    setHistoryLoading(true);
    void request<Conversation[]>("/chatbot/conversations", token).then(async rows => {
      if (!active) return;
      setConversations(rows);
      if (rows.length) {
        const history = await request<HistoryMessage[]>(`/chatbot/conversations/${encodeURIComponent(rows[0].chatId)}`, token);
        if (active) {
          onChatId(rows[0].chatId);
          onMessages(history.map(item => ({ role: item.role, text: item.text, recommendations: item.recommendations || [] })));
        }
      }
    }).catch(cause => { if (active) setError(errorMessage(cause)); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const sync = async () => {
      if (!active || AppState.currentState !== "active" || locked.current) return;
      try {
        const rows = await request<Conversation[]>("/chatbot/conversations", token);
        if (!active) return;
        setConversations(rows);
        const current = rows.find(item => item.chatId === chatId);
        if (current) {
          const history = await request<HistoryMessage[]>(`/chatbot/conversations/${encodeURIComponent(chatId)}`, token);
          const next = history.map(item => ({ role: item.role, text: item.text, recommendations: item.recommendations || [] }));
          if (active && (next.length !== messages.length || next.at(-1)?.text !== messages.at(-1)?.text)) onMessages(next);
        } else if (!newChat.current && !messages.length && rows.length) {
          await loadConversation(rows[0].chatId);
        }
      } catch { /* Keep the current messages while offline. */ }
    };
    const timer = setInterval(() => { void sync(); }, 15000);
    const appState = AppState.addEventListener("change", state => { if (state === "active") void sync(); });
    return () => { active = false; clearInterval(timer); appState.remove(); };
  }, [token, chatId, messages.length, messages.at(-1)?.text]);

  const send = async (question: string, displayText?: string) => {
    const trimmed = question.trim();
    if (!trimmed || locked.current || historyLoading) return;
    locked.current = true;
    setBusy(true);
    setError("");
    setInput("");
    const next: AdvisorMessage[] = [...messages, { role: "user", text: trimmed, displayText }];
    onMessages(next);
    try {
      const response = await request<{ answer: string; recommendations?: Recommendation[] }>("/chatbot/ask", token, {
        body: { message: trimmed, chatId, page: listingId ? "vehicle-detail" : "/chatbot", currentVehicleId: listingId },
        timeout: 60000
      });
      onMessages([...next, { role: "assistant", text: response.answer || "Mình chưa nhận được câu trả lời. Bạn thử hỏi lại nhé.", recommendations: response.recommendations || [] }]);
      if (token) {
        newChat.current = false;
        void request<Conversation[]>("/chatbot/conversations", token).then(setConversations).catch(() => undefined);
      }
    } catch (cause) {
      setInput(trimmed);
      setError(errorMessage(cause));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };

  return <View style={styles.screen}>
    <LinearGradient colors={["#6d28d9", "#ad27cf", "#ea3e86"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.header}>
      {onBack ? <BackButton light onPress={onBack} /> : null}
      {!onBack ? <View style={styles.botMark}><Icon name="sparkles" size={22} color="white" /></View> : null}
      <View style={styles.headerCopy}><Text style={styles.brand}>MOTIONX AI</Text><View style={styles.statusRow}><View style={styles.onlineDot} /><Text style={styles.statusText}>{token ? "Lịch sử đồng bộ với web" : "Đăng nhập để đồng bộ lịch sử"}</Text></View></View>
      <Pressable accessibilityRole="button" accessibilityLabel={formOpen ? "Đóng form tư vấn" : "Mở form tư vấn"} onPress={() => { setFormOpen(value => !value); setHistoryOpen(false); }} style={styles.headerAction}><Icon name={formOpen ? "chatbubble-outline" : "options-outline"} size={21} color="white" /></Pressable>
    </LinearGradient>
    <View style={styles.toolbar}>
      {token ? <Pressable accessibilityRole="button" accessibilityLabel="Lịch sử AI" onPress={() => { setHistoryOpen(value => !value); setFormOpen(false); }} style={styles.toolbarButton}><Icon name="time-outline" size={17} /><Text style={styles.toolbarText}>Lịch sử AI</Text></Pressable> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Cuộc trò chuyện mới" disabled={historyLoading} onPress={() => { onChatId(`mobile-${Date.now()}-${Math.random().toString(36).slice(2)}`); onMessages([]); newChat.current = true; setHistoryOpen(false); setFormOpen(false); }} style={styles.toolbarButton}><Icon name="add-outline" size={19} /><Text style={styles.toolbarText}>Trò chuyện mới</Text></Pressable>
    </View>

    {historyOpen && token ? <ScrollView contentContainerStyle={styles.formContent}>
      <Text style={styles.examplesTitle}>Cuộc trò chuyện đã lưu</Text>
      {conversations.length ? conversations.map(item => <Pressable key={item.chatId} accessibilityRole="button" onPress={() => void loadConversation(item.chatId)} style={styles.example}><Text numberOfLines={2} style={styles.exampleText}>{item.preview || "Cuộc trò chuyện"}{"\n"}{new Date(item.updatedAt).toLocaleString("vi-VN")}</Text><Icon name="chevron-forward" size={16} /></Pressable>) : <Text style={styles.welcomeCopy}>Chưa có cuộc trò chuyện đã lưu.</Text>}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </ScrollView> : formOpen ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.formContent}>
      <AdvisorNeedsForm disabled={busy} onClose={() => setFormOpen(false)} onSubmit={(question, summary) => { setFormOpen(false); void send(question, summary); }} />
    </ScrollView> : <>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chatContent} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
        {!messages.length ? <View style={styles.welcome}>
          <View style={styles.welcomeIcon}><Icon name="sparkles" size={25} color="#7c3aed" /></View>
          <Text style={styles.welcomeTitle}>Tìm chiếc xe hợp với bạn</Text>
          <Text style={styles.welcomeCopy}>Chia sẻ loại xe, ngân sách và nhu cầu đi lại. MOTIONX AI sẽ gợi ý từ các tin đang bán.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Điền nhu cầu tư vấn" onPress={() => setFormOpen(true)} style={styles.formCta}><Icon name="list-outline" size={18} color="white" /><Text style={styles.formCtaText}>Tư vấn theo nhu cầu</Text><Icon name="arrow-forward" size={17} color="white" /></Pressable>
        </View> : null}
        {!messages.length ? <View style={styles.examples}><Text style={styles.examplesTitle}>Hoặc hỏi nhanh</Text>{examples.map(question => <Pressable key={question} accessibilityRole="button" disabled={busy} onPress={() => void send(question)} style={styles.example}><Text style={styles.exampleText}>{question}</Text><Icon name="arrow-forward" size={15} color="#7c3aed" /></Pressable>)}</View> : null}
        {messages.map((message, index) => <View key={index} style={[styles.messageRow, message.role === "user" && styles.userRow]}>
          {message.role === "assistant" ? <View style={styles.avatar}><Icon name="sparkles" size={16} color="#7c3aed" /></View> : null}
          <View style={[styles.messageColumn, message.role === "user" && styles.userColumn]}>
            <Text style={[styles.sender, message.role === "user" && styles.userSender]}>{message.role === "user" ? "Bạn" : "MOTIONX AI"}</Text>
            <View style={[styles.bubble, message.role === "user" ? styles.userBubble : styles.assistantBubble]}><Text selectable style={[styles.messageText, message.role === "user" && styles.userText]}>{message.displayText || (message.role === "assistant" ? cleanChatText(message.text) : message.text)}</Text></View>
            {message.recommendations?.map((item, position) => <Pressable key={`${item.slug}-${position}`} accessibilityRole="button" accessibilityLabel="Xem chi tiết" onPress={() => onOpen(item.detailUrl || `/product/${encodeURIComponent(item.slug)}`, item.name)} style={styles.recommendation}>
              {item.imageUrl ? <Image source={{ uri: mediaUrl(item.imageUrl) }} style={styles.vehicleImage} resizeMode="contain" /> : <View style={[styles.vehicleImage, styles.vehiclePlaceholder]}><Icon name="bicycle-outline" size={27} color="#a78bfa" /></View>}
              <View style={styles.vehicleCopy}><Text numberOfLines={2} style={styles.vehicleName}>{item.name}</Text><Text style={styles.vehiclePrice}>{priceText(item.price)}</Text>{item.reason ? <Text numberOfLines={2} style={styles.vehicleReason}>{cleanChatText(item.reason)}</Text> : null}<Text style={styles.vehicleLink}>Xem tin  →</Text></View>
            </Pressable>)}
          </View>
        </View>)}
        {historyLoading ? <View style={styles.typing}><ActivityIndicator size="small" color="#7c3aed" /><Text style={styles.typingText}>Đang tải lịch sử trò chuyện...</Text></View> : null}
        {busy ? <View style={styles.typing}><ActivityIndicator size="small" color="#7c3aed" /><Text style={styles.typingText}>MOTIONX AI đang trả lời...</Text></View> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      </ScrollView>
      <View style={styles.composer}>
        <Pressable accessibilityRole="button" accessibilityLabel="Mở form tư vấn" onPress={() => setFormOpen(true)} style={styles.formShortcut}><Icon name="list-outline" size={21} color="#6d28d9" /></Pressable>
        <TextInput accessibilityLabel="Câu hỏi của bạn" value={input} onChangeText={setInput} editable={!historyLoading} maxLength={1200} multiline placeholder="Hỏi MOTIONX AI..." placeholderTextColor="#9a8da8" style={styles.composerInput} />
        <Pressable accessibilityRole="button" accessibilityLabel="Gửi câu hỏi" disabled={busy || historyLoading || !input.trim()} onPress={() => void send(input)} style={[styles.sendButton, (busy || historyLoading || !input.trim()) && styles.sendDisabled]}><Icon name="arrow-up" size={20} color="white" /></Pressable>
      </View>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, minWidth: 0, backgroundColor: "#fbf9ff" },
  header: { minHeight: 76, paddingHorizontal: 14, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 10 }, headerBack: { width: 34, height: 40, alignItems: "center", justifyContent: "center" }, botMark: { width: 43, height: 43, borderRadius: 15, backgroundColor: "#ffffff30", alignItems: "center", justifyContent: "center" }, headerCopy: { flex: 1, minWidth: 0 }, brand: { color: "white", fontSize: 18, fontWeight: "900", letterSpacing: -.3 }, statusRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 }, onlineDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#86efac" }, statusText: { color: "#f6e9ff", fontSize: 11 }, headerAction: { width: 38, height: 38, borderRadius: 12, backgroundColor: "#ffffff25", alignItems: "center", justifyContent: "center" },
  toolbar: { flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: "white", borderBottomWidth: 1, borderBottomColor: "#eee8f5" },
  toolbarButton: { flex: 1, minHeight: 37, borderRadius: 11, backgroundColor: "#f4edff", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingHorizontal: 6 },
  toolbarText: { color: "#6d28d9", fontSize: 12, fontWeight: "700" },
  formContent: { padding: 14, paddingBottom: 28 }, chatContent: { padding: 16, paddingBottom: 20, flexGrow: 1 },
  welcome: { borderRadius: 24, padding: 20, backgroundColor: "white", borderWidth: 1, borderColor: "#ece3f8", marginTop: 8, shadowColor: "#6d28d9", shadowOpacity: .06, shadowRadius: 18, elevation: 2 }, welcomeIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: "#f2eaff", alignItems: "center", justifyContent: "center", marginBottom: 16 }, welcomeTitle: { color: "#24133d", fontSize: 23, lineHeight: 29, fontWeight: "900", letterSpacing: -.4 }, welcomeCopy: { color: "#6d6278", fontSize: 14, lineHeight: 22, marginTop: 8 }, formCta: { marginTop: 20, minHeight: 50, borderRadius: 14, backgroundColor: "#6d28d9", paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 }, formCtaText: { color: "white", fontSize: 14, fontWeight: "700", flex: 1, textAlign: "center" }, examples: { marginTop: 22 }, examplesTitle: { color: "#61556d", fontSize: 12, fontWeight: "800", textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }, example: { minHeight: 49, borderRadius: 13, backgroundColor: "white", borderWidth: 1, borderColor: "#e9e1f3", flexDirection: "row", alignItems: "center", paddingHorizontal: 13, marginBottom: 8, gap: 10 }, exampleText: { flex: 1, color: "#4c3d5e", fontSize: 13, lineHeight: 19 },
  messageRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginVertical: 9 }, userRow: { justifyContent: "flex-end" }, avatar: { width: 30, height: 30, borderRadius: 12, backgroundColor: "#ede5fb", alignItems: "center", justifyContent: "center", marginTop: 19 }, messageColumn: { flex: 1, minWidth: 0, alignItems: "flex-start" }, userColumn: { width: "84%", alignItems: "flex-end" }, sender: { color: "#897a99", fontSize: 11, fontWeight: "700", marginBottom: 5, marginHorizontal: 4 }, userSender: { textAlign: "right" }, bubble: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 11, maxWidth: "100%" }, assistantBubble: { backgroundColor: "white", borderWidth: 1, borderColor: "#eee8f5", borderTopLeftRadius: 5 }, userBubble: { backgroundColor: "#6d28d9", borderTopRightRadius: 5, minWidth: 72 }, messageText: { color: "#33283f", fontSize: 14, lineHeight: 22 }, userText: { color: "white" },
  recommendation: { width: "100%", flexDirection: "row", gap: 10, padding: 9, borderRadius: 15, borderWidth: 1, borderColor: "#e8dff5", backgroundColor: "white", marginTop: 9 }, vehicleImage: { width: 77, height: 83, borderRadius: 10, backgroundColor: "#f8f5fc" }, vehiclePlaceholder: { alignItems: "center", justifyContent: "center" }, vehicleCopy: { flex: 1, minWidth: 0 }, vehicleName: { color: "#24133d", fontSize: 13, lineHeight: 18, fontWeight: "800" }, vehiclePrice: { color: "#6d28d9", fontSize: 14, fontWeight: "900", marginTop: 3 }, vehicleReason: { color: "#766b80", fontSize: 11, lineHeight: 16, marginTop: 3 }, vehicleLink: { color: "#6d28d9", fontSize: 12, fontWeight: "800", marginTop: 5 },
  typing: { flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 40, paddingVertical: 10 }, typingText: { color: "#756b80", fontSize: 12 }, error: { color: "#a61b37", backgroundColor: "#fff0f2", padding: 11, borderRadius: 10, fontSize: 12, lineHeight: 18, marginTop: 8 },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 9, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, borderTopWidth: 1, borderTopColor: "#eee8f5", backgroundColor: "white" }, formShortcut: { width: 42, height: 42, borderRadius: 13, backgroundColor: "#f3ecff", alignItems: "center", justifyContent: "center" }, composerInput: { flex: 1, minWidth: 0, maxHeight: 104, minHeight: 42, borderRadius: 16, backgroundColor: "#f7f4fb", paddingHorizontal: 13, paddingVertical: 10, color: "#24133d", fontSize: 14, lineHeight: 20, textAlignVertical: "center" }, sendButton: { width: 42, height: 42, borderRadius: 13, backgroundColor: "#6d28d9", alignItems: "center", justifyContent: "center" }, sendDisabled: { backgroundColor: "#c6b4e4" }
});
