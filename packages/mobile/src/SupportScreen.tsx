import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import type { SupportTicket } from "../../shared-code/src/types/support";
import { type Profile, request } from "./api";
import { Action, Choices, ErrorNotice, Input, Loading, Screen, errorMessage, ui } from "./ui";

type Props = {
  token: string | null;
  profile: Profile | null;
  ticketId?: string;
  openListing?: (id: string) => void;
};

const labels: Record<string, string> = { OPEN: "Đã tiếp nhận", IN_PROGRESS: "Đang xử lý", WAITING_CUSTOMER: "Cần bạn bổ sung", RESOLVED: "Đã giải quyết", CLOSED: "Đã đóng" };
const categories = [
  { value: "ORDER", label: "Đơn hàng" },
  { value: "PAYMENT", label: "Thanh toán" },
  { value: "DELIVERY", label: "Giao hàng" },
  { value: "WARRANTY", label: "Bảo hành" },
  { value: "ACCOUNT", label: "Tài khoản" },
  { value: "MARKETPLACE", label: "Mua bán xe" },
  { value: "GENERAL", label: "Khác" },
];

export default function SupportScreen({ token, profile, ticketId, openListing }: Props) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState("ORDER");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [listingId, setListingId] = useState("");
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [replies, setReplies] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [reload, setReload] = useState(0);
  const locked = useRef(false);
  const version = useRef(0);

  useEffect(() => {
    if (profile) {
      setName(current => current || [profile.firstName, profile.lastName].filter(Boolean).join(" ") || profile.username);
      setEmail(current => current || profile.email);
    }
  }, [profile]);
  useEffect(() => {
    if (!token) { setTickets([]); setReplies({}); return; }
    const controller = new AbortController();
    const snapshot = version.current;
    setLoading(true);
    void request<SupportTicket[]>("/support/tickets/mine", token, { signal: controller.signal })
      .then(items => { if (!controller.signal.aborted && version.current === snapshot) setTickets(items); })
      .catch(cause => { if (!controller.signal.aborted) setError(errorMessage(cause)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token, reload]);

  const run = async (action: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true); setError("");
    try { await action(); }
    catch (cause) { setError(errorMessage(cause)); }
    finally { locked.current = false; setBusy(false); }
  };
  const create = () => void run(async () => {
    if (!name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !subject.trim() || message.trim().length < 10) {
      throw new Error("Nhập họ tên, email hợp lệ, tiêu đề và nội dung ít nhất 10 ký tự.");
    }
    const ticket = await request<SupportTicket>("/support/tickets", token, { body: {
      requesterName: name.trim(), requesterEmail: email.trim(), category,
      subject: subject.trim(), message: message.trim(),
      listingPublicId: category === "MARKETPLACE" ? listingId.trim() || undefined : undefined,
    } });
    setNotice("Đã gửi yêu cầu " + ticket.ticketCode);
    setSubject(""); setMessage(""); setListingId("");
    if (token) {
      version.current++;
      setTickets(current => [ticket, ...current.filter(item => item.id !== ticket.id)]);
    }
  });
  const sendReply = (ticket: SupportTicket) => void run(async () => {
    const reply = replies[ticket.id]?.trim() || "";
    if (reply.length < 10) throw new Error("Thông tin bổ sung cần ít nhất 10 ký tự.");
    const updated = await request<SupportTicket>("/support/tickets/mine/" + ticket.id + "/reply", token, { body: { message: reply } });
    version.current++;
    setTickets(current => current.map(item => item.id === updated.id ? updated : item));
    setReplies(current => ({ ...current, [ticket.id]: "" }));
  });

  const selected = tickets.find(ticket => String(ticket.id) === ticketId);
  const ordered = selected ? [selected, ...tickets.filter(ticket => ticket !== selected)] : tickets;

  return <Screen title="Trung tâm hỗ trợ">
    <Input label="Họ tên" value={name} onChangeText={setName} maxLength={160} />
    <Input label="Email nhận phản hồi" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" maxLength={255} />
    <Choices label="Nhóm yêu cầu" value={category} onChange={setCategory} options={categories} />
    {category === "MARKETPLACE" && <Input label="Mã tin xe liên quan" value={listingId} onChangeText={setListingId} maxLength={36} autoCapitalize="none" />}
    <Input label="Tiêu đề yêu cầu" value={subject} onChangeText={setSubject} maxLength={220} />
    <Input label="Nội dung cần hỗ trợ" value={message} onChangeText={setMessage} multiline maxLength={10000} />
    <ErrorNotice text={error} />
    {notice && <Text accessibilityLiveRegion="polite" style={ui.text}>{notice}</Text>}
    <Action title="Gửi yêu cầu hỗ trợ" disabled={busy} onPress={create} />
    {token ? <>
      <Text style={ui.heading}>Yêu cầu của bạn</Text>
      <Action title="Làm mới yêu cầu" secondary disabled={loading || busy} onPress={() => setReload(value => value + 1)} />
    </> : <Text style={ui.muted}>Đăng nhập để theo dõi lịch sử hỗ trợ trong tài khoản.</Text>}
    {loading && <Loading />}
    {token && ticketId && !selected && !loading && !error && <Text style={ui.muted}>Không tìm thấy yêu cầu trong tài khoản này.</Text>}
    {token && ordered.map(ticket => <View key={ticket.id} style={ui.card}>
      {ticket === selected && <Text style={ui.label}>Yêu cầu đang xem</Text>}
      <Text style={ui.label}>{ticket.ticketCode} · {labels[ticket.status] || ticket.status}</Text>
      <Text style={ui.heading}>{ticket.subject}</Text>
      <Text style={ui.text}>{ticket.message}</Text>
      {ticket.listingPublicId && ticket.listingStatus === "PUBLISHED" && openListing &&
        <Action title="Xem tin xe liên quan" secondary onPress={() => openListing(ticket.listingPublicId!)} />}
      {ticket.customerReply && <Text style={ui.text}>Phản hồi của nhân viên — {ticket.customerReply}</Text>}
      {ticket.resolutionNote && <Text style={ui.text}>Kết quả xử lý — {ticket.resolutionNote}</Text>}
      {ticket.history?.filter(item => item.note).map((item, index) => <Text key={index} style={ui.muted}>{item.actor} · {item.note}</Text>)}
      {ticket.status === "WAITING_CUSTOMER" && <>
        <Input label={"Thông tin bổ sung cho " + ticket.ticketCode} value={replies[ticket.id] || ""} multiline maxLength={5000}
          onChangeText={value => setReplies(current => ({ ...current, [ticket.id]: value }))} />
        <Action title="Gửi thông tin bổ sung" disabled={busy} onPress={() => sendReply(ticket)} />
      </>}
    </View>)}
  </Screen>;
}
