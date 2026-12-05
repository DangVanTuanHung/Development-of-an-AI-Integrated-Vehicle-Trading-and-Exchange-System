import { chatbotAPI } from "@ebike/shared-code/api";
import type { ChatbotConversationSummary, ChatbotHistoryMessage, ChatbotRecommendation } from "@ebike/shared-code/types";
import { useAuth } from "@ebike/shared-code/hooks";
import { Bot, ClipboardList, Eye, Loader2, Mic, MicOff, RotateCcw, Send, ShieldCheck, ShoppingCart, UserRound, X } from "lucide-react";
import type { FormEvent, KeyboardEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { resolveMarketplaceMediaUrl } from "../services/marketplace";
import "../styles/chat-advisor.css";
import AdvisorNeedsForm from "../components/AdvisorNeedsForm";
import { attachImageFallback } from "../utils/media";
import { cleanChatText } from "../utils/chatDisplayText";

type ChatMessage = {
  id: string;
  role: "assistant" | "user";
  text: string;
  recommendations?: ChatbotRecommendation[];
  sources?: { sourceName: string; pageNumber: number }[];
  suggestions?: string[];
  createdAt: string;
};

type StoredSession = { chatId: string; messages: ChatMessage[] };

const STORAGE_KEY = "motionx-ai-advisor-guest-v1";
const LEGACY_KEY = "motionx-ai-advisor-v4";
const MAX_MESSAGE_LENGTH = 1200;
const starterQuestions = [
  "Tư vấn xe đi làm 30 km mỗi ngày, ngân sách dưới 30 triệu",
  "Tìm ô tô từ 500 đến 800 triệu",
  "Tìm xe điện dưới 30 triệu",
  "Tìm xe có hỗ trợ trao đổi"
];

const welcomeMessage = (): ChatMessage => ({
  id: crypto.randomUUID(),
  role: "assistant",
  text: "Xin chào! Mình là trợ lý MOTIONX AI. Bạn có thể điền biểu mẫu nhu cầu hoặc trò chuyện trực tiếp. Mình đối chiếu tin đang bán và tài liệu để gợi ý lựa chọn phù hợp. Khi bạn mở một tin đăng, mình có thể trả lời về chính chiếc xe đó. Bạn đang tìm loại xe nào và ngân sách bao nhiêu?",
  createdAt: new Date().toISOString()
});

const newSession = (): StoredSession => ({ chatId: crypto.randomUUID(), messages: [welcomeMessage()] });

const loadSession = (key = STORAGE_KEY): StoredSession => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "null") as StoredSession | null;
    return parsed?.chatId && parsed.messages?.length ? { ...parsed, messages: parsed.messages.slice(-50) } : newSession();
  } catch {
    return newSession();
  }
};

const fromHistory = (rows: ChatbotHistoryMessage[]): ChatMessage[] => rows.map((row) => ({
  id: String(row.id), role: row.role, text: row.text,
  recommendations: row.recommendations || [], sources: row.sources || [],
  suggestions: row.role === "assistant" ? followUpSuggestions(row.text, row.recommendations || []) : [],
  createdAt: row.createdAt
}));

const recommendationUrl = (item: ChatbotRecommendation) => item.detailUrl || `/product/${encodeURIComponent(item.slug)}`;

const formatPrice = (price: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(price);

const followUpSuggestions = (answer: string, recommendations: ChatbotRecommendation[] = []) => {
  const normalized = answer.toLocaleLowerCase("vi-VN");
  if (recommendations.length > 1) return ["Có mẫu nào rẻ hơn không?", "So sánh các xe này", "Cho tôi xem hình ảnh", "Các xe này có hỗ trợ trao đổi không?"];
  if (recommendations.length === 1) return ["Cho tôi xem hình ảnh", "Có mẫu nào rẻ hơn không?", "Các xe này có hỗ trợ trao đổi không?"];
  if (normalized.includes("bảo hành") || normalized.includes("đổi trả")) return ["Điều kiện bảo hành pin?", "Trường hợp nào không được bảo hành?", "Cần giấy tờ gì khi bảo hành?"];
  if (normalized.includes("sạc") || normalized.includes("pin")) return ["Sạc đầy mất bao lâu?", "Pin dùng được bao nhiêu năm?", "Có thể sạc tại nhà không?"];
  if (normalized.includes("ngân sách") || normalized.includes("triệu")) return ["Có mẫu nào rẻ hơn không?", "So sánh giá và quãng đường", "Các xe này có hỗ trợ trao đổi không?"];
  return ["Tư vấn theo ngân sách của tôi", "So sánh 2 mẫu xe", "Chính sách bảo hành thế nào?"];
};

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};
type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

type ChatbotPageProps = { embedded?: boolean };

const ChatbotPage = ({ embedded = false }: ChatbotPageProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isBootstrapping, user } = useAuth();
  const initialRef = useRef<StoredSession | null>(null);
  if (!initialRef.current) initialRef.current = newSession();
  const [chatId, setChatId] = useState(initialRef.current.chatId);
  const [messages, setMessages] = useState<ChatMessage[]>(initialRef.current.messages);
  const [conversations, setConversations] = useState<ChatbotConversationSummary[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [hasLegacyHistory, setHasLegacyHistory] = useState(false);
  const newChatRef = useRef(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [lastFailedQuestion, setLastFailedQuestion] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const [surveyStep, setSurveyStep] = useState<number | null>(null);
  const needsFormRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { if (surveyStep != null) needsFormRef.current?.scrollIntoView({ behavior: "auto", block: "start" }); }, [surveyStep]);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const openConversation = async (id: string) => {
    try {
      const rows = await chatbotAPI.getConversation(id);
      setChatId(id);
      setMessages(fromHistory(rows));
      setHistoryOpen(false);
      setHistoryError("");
      newChatRef.current = false;
    } catch (error) { setHistoryError(error instanceof Error ? error.message : "Không tải được lịch sử trò chuyện."); }
  };

  useEffect(() => {
    if (isBootstrapping) return;
    let active = true;
    if (!isAuthenticated) {
      const session = loadSession();
      setChatId(session.chatId); setMessages(session.messages); setConversations([]);
      setHistoryLoading(false);
      return;
    }
    setHistoryLoading(true);
    setHasLegacyHistory(loadSession(LEGACY_KEY).messages.length > 1);
    void chatbotAPI.listConversations().then(async (rows) => {
      if (!active) return;
      setConversations(rows);
      if (rows.length) {
        const history = await chatbotAPI.getConversation(rows[0].chatId);
        if (active) { setChatId(rows[0].chatId); setMessages(fromHistory(history)); newChatRef.current = false; }
      } else {
        const session = newSession();
        setChatId(session.chatId); setMessages(session.messages);
      }
    }).catch((error) => { if (active) setHistoryError(error instanceof Error ? error.message : "Không tải được lịch sử trò chuyện."); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [isAuthenticated, isBootstrapping, user?.id]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    const sync = async () => {
      if (!active || document.visibilityState !== "visible" || loading) return;
      try {
        const rows = await chatbotAPI.listConversations();
        if (!active) return;
        setConversations(rows);
        const current = rows.find((row) => row.chatId === chatId);
        if (current) {
          const history = fromHistory(await chatbotAPI.getConversation(chatId));
          if (active) setMessages((existing) => existing.length === history.length && existing.at(-1)?.text === history.at(-1)?.text ? existing : history);
        } else if (!newChatRef.current && messages.length <= 1 && rows.length) {
          const history = await chatbotAPI.getConversation(rows[0].chatId);
          if (active) { setChatId(rows[0].chatId); setMessages(fromHistory(history)); }
        }
      } catch { /* Keep the current conversation available while offline. */ }
    };
    const timer = window.setInterval(() => { void sync(); }, 15000);
    window.addEventListener("focus", sync);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("focus", sync); };
  }, [isAuthenticated, chatId, loading, messages.length]);

  useEffect(() => {
    if (!isBootstrapping && !isAuthenticated) localStorage.setItem(STORAGE_KEY, JSON.stringify({ chatId, messages: messages.slice(-50) }));
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatId, messages, loading, isAuthenticated, isBootstrapping]);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || loading || historyLoading) return;
    setMessages((current) => [...current, { id: crypto.randomUUID(), role: "user", text: question, createdAt: new Date().toISOString() }]);
    setInput("");
    setLoading(true);
    setLastFailedQuestion("");
    try {
      const listingMatch = location.pathname.match(/^\/listing\/([^/]+)/);
      const response = await chatbotAPI.askAdvisor(question, chatId, { page: listingMatch ? "vehicle-detail" : location.pathname, currentVehicleId: listingMatch?.[1] });
      setMessages((current) => [...current, {
        id: crypto.randomUUID(),
        role: "assistant",
        text: response.answer?.trim() || "Mình chưa nhận được nội dung trả lời. Bạn hãy thử hỏi lại theo cách khác nhé.",
        recommendations: response.recommendations,
        sources: response.sources,
        suggestions: response.recommendations?.length ? followUpSuggestions(response.answer || "", response.recommendations)
          : response.matchedIntent === "general_unavailable" ? ["Hướng dẫn đăng bán xe", "Tìm xe điện dưới 30 triệu", "Liên hệ hỗ trợ"] : [],
        createdAt: new Date().toISOString()
      }]);
      if (isAuthenticated) {
        newChatRef.current = false;
        void chatbotAPI.listConversations().then(setConversations).catch(() => undefined);
      }
    } catch (error) {
      setLastFailedQuestion(question);
      const technicalMessage = error instanceof Error ? error.message : "";
      const friendlyMessage = /timeout|timed out|exceeded/i.test(technicalMessage)
        ? "Dịch vụ trả lời đang mất nhiều thời gian hơn dự kiến. Bạn có thể thử gửi lại câu hỏi hoặc hỏi về một tin xe cụ thể."
        : "Dịch vụ tư vấn đang tạm bận. Bạn vui lòng thử gửi lại câu hỏi sau ít phút.";
      setMessages((current) => [...current, {
        id: crypto.randomUUID(),
        role: "assistant",
        text: friendlyMessage,
        createdAt: new Date().toISOString()
      }]);
    } finally {
      setLoading(false);
      textareaRef.current?.focus();
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send(input);
    }
  };

  const startVoiceInput = () => {
    const speechWindow = window as typeof window & { SpeechRecognition?: BrowserSpeechRecognitionConstructor; webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor };
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Recognition) { setVoiceError("Trình duyệt này chưa hỗ trợ nhập bằng giọng nói."); return; }
    const recognition = new Recognition();
    recognition.lang = "vi-VN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => { const transcript = event.results[0]?.[0]?.transcript?.trim(); if (transcript) setInput((current) => current ? `${current} ${transcript}` : transcript); };
    recognition.onerror = () => { setVoiceError("Không nghe rõ. Hãy kiểm tra quyền micro và thử lại."); setListening(false); };
    recognition.onend = () => setListening(false);
    setVoiceError("");
    setListening(true);
    recognition.start();
  };

  const reset = () => {
    const session = newSession();
    newChatRef.current = true;
    setChatId(session.chatId);
    setMessages(session.messages);
    setInput("");
    setSurveyStep(null);
    setLastFailedQuestion("");
    localStorage.removeItem(STORAGE_KEY);
  };

  const importLegacy = async () => {
    const session = loadSession(LEGACY_KEY);
    try {
      await chatbotAPI.importConversation(session.chatId, session.messages.map(({ role, text, recommendations, sources }) => ({ role, text, recommendations: recommendations || [], sources: sources || [] })));
      localStorage.removeItem(LEGACY_KEY);
      setHasLegacyHistory(false);
      setConversations(await chatbotAPI.listConversations());
      await openConversation(session.chatId);
    } catch (error) { setHistoryError(error instanceof Error ? error.message : "Không chuyển được lịch sử trò chuyện."); }
  };

  const startSurvey = () => {
    setSurveyStep(0);
  };

  const buyProduct = (product: ChatbotRecommendation) => {
    if (product.stockQuantity <= 0) return;
    navigate(recommendationUrl(product));
  };

  return (
    <main className={`${embedded ? "h-full min-h-0" : "min-h-screen pt-[88px]"} ai-chat-surface text-slate-800`}>
      <div className={`mx-auto flex ${embedded ? "h-full" : "h-[calc(100dvh-88px)] max-w-6xl"} flex-col`}>
        <header className={`${embedded ? "hidden" : "flex"} items-center justify-between border-b border-violet-100 px-4 py-4 sm:px-6`}>
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-violet-600 text-white shadow-lg shadow-violet-600/20"><Bot className="h-6 w-6" /></div>
            <div><h1 className="font-bold">MOTIONX AI</h1><p className="text-xs text-slate-500">{isAuthenticated ? "Lịch sử đồng bộ với tài khoản của bạn" : "Đăng nhập để đồng bộ lịch sử với mobile"}</p></div>
          </div>
          <div className="flex items-center gap-2">
            {isAuthenticated && <button type="button" onClick={() => setHistoryOpen((value) => !value)} className="rounded-xl border border-violet-100 px-3 py-2 text-sm text-slate-600 hover:bg-violet-50">Lịch sử</button>}
            <button type="button" onClick={reset} disabled={historyLoading} className="flex items-center gap-2 rounded-xl border border-violet-100 px-3 py-2 text-sm text-slate-600 hover:bg-violet-50 disabled:opacity-50"><RotateCcw className="h-4 w-4" /><span className="hidden sm:inline">Cuộc trò chuyện mới</span></button>
          </div>
        </header>
        {historyOpen && isAuthenticated && <div className="max-h-52 overflow-y-auto border-b border-violet-100 bg-white px-4 py-3 sm:px-6">
          {historyError && <p role="alert" className="mb-2 text-sm text-rose-600">{historyError}</p>}
          {hasLegacyHistory && <button type="button" onClick={() => void importLegacy()} className="mb-2 block text-sm font-semibold text-violet-700">Chuyển lịch sử đang lưu trên trình duyệt này</button>}
          {conversations.length ? conversations.map((item) => <button key={item.chatId} type="button" onClick={() => void openConversation(item.chatId)} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-violet-50"><span className="block truncate font-semibold">{item.preview || "Cuộc trò chuyện"}</span><span className="text-xs text-slate-500">{new Date(item.updatedAt).toLocaleString("vi-VN")}</span></button>) : <p className="text-sm text-slate-500">Chưa có cuộc trò chuyện đã lưu.</p>}
        </div>}

        <section className={`min-h-0 flex-1 overflow-y-auto ${embedded ? "px-3 py-4" : "px-4 py-6 sm:px-6"}`}>
          <div className={`mx-auto max-w-3xl ${embedded ? "space-y-4" : "space-y-6"}`}>
            {messages.length === 1 && surveyStep == null ? (
              <button type="button" onClick={startSurvey} className={`mx-auto flex w-full max-w-xl items-center ${embedded ? "gap-3 p-3" : "gap-4 p-4"} rounded-2xl border border-violet-500/30 bg-gradient-to-r from-violet-600/15 to-fuchsia-500/10 text-left transition hover:border-violet-400 hover:bg-violet-600/20`}>
                <div className={`${embedded ? "h-9 w-9" : "h-11 w-11"} grid shrink-0 place-items-center rounded-xl bg-violet-600 text-white`}><ClipboardList className="h-5 w-5" /></div>
                <div className="flex-1"><p className="font-semibold text-slate-900">Điền nhu cầu để tìm xe phù hợp</p><p className="mt-1 text-xs text-slate-500">Chọn loại xe, ngân sách và mong muốn của bạn</p></div>
                <span className="text-sm font-semibold text-violet-700">Bắt đầu</span>
              </button>
            ) : null}

            {surveyStep != null ? <div ref={needsFormRef}><AdvisorNeedsForm onClose={() => setSurveyStep(null)} onSubmit={(message) => { setSurveyStep(null); void send(message); }} /></div> : null}
            {messages.map((message) => (
              <article key={message.id} className={`flex gap-3 ${message.role === "user" ? "flex-row-reverse" : ""}`}>
                <div className={`mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full ${message.role === "user" ? "bg-violet-600 text-white" : "bg-violet-100 text-violet-700"}`}>
                  {message.role === "user" ? <UserRound className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                </div>
                <div className={`max-w-[88%] ${message.role === "user" ? "text-right" : ""}`}>
                  <div className={`inline-block whitespace-pre-wrap rounded-2xl px-4 py-3 text-left text-sm leading-6 ${message.role === "user" ? "rounded-tr-sm bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white shadow-sm" : "rounded-tl-sm border border-violet-100 bg-white text-slate-800 shadow-sm"}`}>{cleanChatText(message.text)}</div>
                  {message.role === "assistant" && message.suggestions?.length ? <div className="mt-2 flex flex-wrap gap-2 text-left">{message.suggestions.map((suggestion) => <button key={suggestion} type="button" disabled={loading} onClick={() => void send(suggestion)} className="rounded-full border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-xs font-semibold text-violet-800 transition hover:border-violet-300 hover:bg-violet-500/20 disabled:opacity-50">{suggestion}</button>)}</div> : null}
                  {message.recommendations?.length ? (
                    <div className={`mt-3 grid text-left ${embedded ? "grid-cols-2 gap-2" : "gap-4 sm:grid-cols-2"}`}>
                      {message.recommendations.slice(0, 4).map((product) => (
                        <div key={product.id} className="group overflow-hidden rounded-2xl border border-violet-100 bg-white transition hover:border-violet-500/60">
                          <Link to={recommendationUrl(product)} className={`block ${embedded ? "h-16" : "h-40"} overflow-hidden bg-violet-50`}>
                            {product.imageUrl ? (
                              <img src={resolveMarketplaceMediaUrl(product.imageUrl)} alt={product.name} onError={(event) => attachImageFallback(event, "MOTIONX")} className="h-full w-full bg-white object-contain transition duration-500 group-hover:scale-[1.02]" loading="lazy" />
                            ) : (
                              <div className="grid h-full place-items-center text-xl font-black tracking-[0.2em] text-slate-600">MOTIONX</div>
                            )}
                          </Link>
                          <div className={embedded ? "p-2" : "p-4"}>
                            {!embedded ? <p className="text-[10px] font-bold uppercase tracking-wider text-violet-600">{product.categoryName || "Xe điện MOTIONX"}</p> : null}
                            <Link to={recommendationUrl(product)} className={`${embedded ? "line-clamp-2 min-h-8 text-[10px] leading-4" : "mt-1"} block font-semibold text-slate-900 hover:text-violet-700`}>{product.name}</Link>
                            <div className="mt-2 flex items-baseline gap-2">
                              <p className={`${embedded ? "truncate text-[10px]" : ""} font-bold text-violet-700`}>{formatPrice(product.discountPrice ?? product.price)}</p>
                              {!embedded && product.discountPrice != null && product.discountPrice < product.price ? <p className="text-xs text-slate-500 line-through">{formatPrice(product.price)}</p> : null}
                            </div>
                            {!embedded ? <p className="mt-2 line-clamp-3 text-xs leading-5 text-slate-500">{product.reason}</p> : null}
                            {!embedded ? <p className={`mt-2 text-xs font-medium ${product.stockQuantity > 0 ? "text-emerald-700" : "text-amber-700"}`}>{product.detailUrl?.startsWith("/listing/") ? "Tin đang bán • cần xác nhận với người đăng" : product.stockQuantity > 0 ? `Còn ${product.stockQuantity} xe` : "Tạm hết hàng"}</p> : null}
                            <div className={`${embedded ? "mt-2" : "mt-4"} grid grid-cols-2 gap-2`}>
                              {embedded ? <Link to={recommendationUrl(product)} className="col-span-2 block rounded-lg border border-violet-100 px-1 py-1.5 text-center text-[10px] font-bold leading-none text-slate-700 hover:bg-violet-50">Mở tin</Link> : <Link to={recommendationUrl(product)} className="inline-flex items-center justify-center gap-1 rounded-lg border border-violet-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-violet-50"><Eye className="h-3.5 w-3.5" />Chi tiết</Link>}
                              {!embedded ? <button type="button" onClick={() => buyProduct(product)} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-700"><ShoppingCart className="h-3.5 w-3.5" />Xem tin</button> : null}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
            {loading ? <div className="flex items-center gap-3 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin text-violet-600" />Đang tìm tin đăng phù hợp với nhu cầu...</div> : null}
            {!loading && lastFailedQuestion ? <button type="button" onClick={() => void send(lastFailedQuestion)} className="mx-auto flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-400/20"><RotateCcw className="h-4 w-4" />Thử gửi lại câu hỏi</button> : null}
            <div ref={bottomRef} />
          </div>
        </section>

        <footer className={`border-t border-violet-100 bg-white/95 ${embedded ? "px-3 py-3" : "px-4 py-4 sm:px-6"}`}>
          <div className="mx-auto max-w-3xl">
            <button type="button" disabled={loading} onClick={startSurvey} className="mb-2 inline-flex items-center gap-2 rounded-full border border-violet-400/40 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-500/15 disabled:opacity-50"><ClipboardList size={14} />Điền nhu cầu tư vấn</button>
            {historyLoading && <p className="mb-2 text-xs text-violet-700">Đang tải lịch sử trò chuyện...</p>}
            {messages.length === 1 ? <div className="mb-3 flex gap-2 overflow-x-auto pb-1">{starterQuestions.map((question) => <button key={question} type="button" disabled={historyLoading} onClick={() => void send(question)} className="shrink-0 rounded-full border border-violet-100 bg-white px-3 py-2 text-xs text-slate-600 hover:border-violet-500 disabled:opacity-50">{question}</button>)}</div> : null}
            <form onSubmit={submit} className="flex items-end gap-2 rounded-2xl border border-violet-100 bg-white p-2 focus-within:border-violet-500/70">
              <textarea ref={textareaRef} value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={handleKeyDown} maxLength={MAX_MESSAGE_LENGTH} rows={1} disabled={loading || historyLoading} placeholder="Mô tả nhu cầu, ngân sách, quãng đường mỗi ngày..." className="max-h-32 min-h-11 flex-1 resize-none bg-transparent px-3 py-3 text-sm outline-none placeholder:text-slate-500" />
              <button type="button" onClick={startVoiceInput} disabled={loading || listening} aria-label="Nhập câu hỏi bằng giọng nói" title="Nhập bằng giọng nói" className={`grid h-11 w-11 place-items-center rounded-xl transition disabled:opacity-50 ${listening ? "bg-rose-500 text-white" : "text-slate-500 hover:bg-violet-50 hover:text-violet-800"}`}>{listening ? <MicOff className="h-5 w-5 animate-pulse" /> : <Mic className="h-5 w-5" />}</button>
              <button type="submit" disabled={loading || historyLoading || !input.trim()} aria-label="Gửi câu hỏi" className="grid h-11 w-11 place-items-center rounded-xl bg-violet-600 text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"><Send className="h-5 w-5" /></button>
            </form>
            {voiceError ? <p className="mt-2 text-center text-xs text-amber-800">{voiceError}</p> : null}
            {!embedded ? <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-500"><ShieldCheck className="h-3.5 w-3.5" />Không gửi mật khẩu, OTP hoặc thông tin thẻ. AI có thể sai; hãy kiểm tra lại thông tin quan trọng.</div> : null}
          </div>
        </footer>
      </div>
    </main>
  );
};

export default ChatbotPage;
