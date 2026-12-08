import { apiClient } from "@ebike/shared-code/api";
import type { MeetingLocationInput } from "../../../shared-code/src/utils/viewingLocations";

export type ViewingStatus = "PENDING_AVAILABILITY" | "PROPOSED" | "RENEGOTIATING" | "MANUAL_NEGOTIATION" | "CONFIRMED" | "CANCELLED" | "EXPIRED" | "COMPLETED" | "NO_SHOW";
export type ViewingSlot = { userId: number; startsAt: string; endsAt: string; preferred: boolean };
export type ViewingLocation = { id: number; ownerId: number; label: string; address: string; latitude?: number | null; longitude?: number | null; buyerAccepted: boolean; sellerAccepted: boolean };
export type ViewingProposal = { publicId: string; startsAt: string; endsAt: string; round: number; version?: number; expiresAt?: string; status: string; manual: boolean; aiUsed: boolean; explanation: string; locationId: number; locationLabel: string; address: string; latitude?: number | null; longitude?: number | null; buyerAccepted: boolean; sellerAccepted: boolean; rejectionReason?: string; rejectionNote?: string };
export type ViewingAppointment = { publicId: string; startsAt: string; endsAt: string; status: string; locationLabel: string; address: string; latitude?: number | null; longitude?: number | null };
export type ViewingSummary = { publicId: string; listingPublicId: string; listingTitle: string; listingImageUrl?: string | null; listingProvince?: string; listingPrice?: number; myRole: "BUYER" | "SELLER"; status: ViewingStatus; round: number; durationMinutes: number; updatedAt: string; startsAt?: string; endsAt?: string; locationLabel?: string; negotiationReason?: ViewingNegotiation["reason"] | null; lastRejectionReason?: RejectionReason | null; hasMyConfirmation?: boolean };
export type ViewingDetail = ViewingSummary & { buyerId: number; sellerId: number; buyerName: string; sellerName: string; buyerPhone?: string | null; sellerPhone?: string | null; revision: number; outcomeBy?: number; outcomeNote?: string; buyerNote?: string; listingPrice?: number; listingStatus?: string; negotiation?: ViewingNegotiation | null; lastNote: string | null; availability: ViewingSlot[]; locations: ViewingLocation[]; proposals: ViewingProposal[]; appointment: ViewingAppointment | null };
export type ViewingNegotiation = { status: "NEGOTIATION_REQUIRED"; reason: "LOCATION_NOT_AGREED" | "NO_COMMON_TIME" | "WAITING_PARTICIPANT" | "TIME_ADJUSTMENT_REQUIRED"; message: string; aiUsed: boolean; suggestion: { keepTime: boolean; timeOptions: { startsAt: string; endsAt: string; buyerAvailable?: boolean; sellerAvailable?: boolean; buyerShiftMinutes?: number; sellerShiftMinutes?: number; explanation?: string }[]; selectedTime?: { startsAt: string; endsAt: string; requestedBy: number }; strategy?: "BALANCED" | "NEXT_WEEK" | "NEXT_MONTH"; requestNote?: string; requestedBy?: number; location: null; action: string } };
export type AvailabilityInput = { slots: { startsAt: string; endsAt: string; preferred: boolean }[]; locations: { label: string; address: string; latitude?: number; longitude?: number }[]; acceptedLocationIds: number[]; shareLocations: boolean };
export type MeetingSuggestion = { kind: "BUYER_CHOICE" | "SELLER_CHOICE" | "MIDDLE" | "NEAR_BUYER" | "NEAR_SELLER"; locationId: number | null; label: string; address: string; latitude: number | null; longitude: number | null; buyerDistanceKm: number | null; sellerDistanceKm: number | null };
export type MeetingSuggestionsResult = { suggestions: MeetingSuggestion[]; message: string };
export type RejectionReason = "TIME" | "TOO_FAR" | "UNEXPECTED" | "EARLIER" | "LOCATION" | "BOTH" | "STOP" | "OTHER";
const root = "/marketplace/viewing-requests";
export const viewingAPI = {
  list: async () => (await apiClient.get<ViewingSummary[]>(root)).data,
  detail: async (id: string) => (await apiClient.get<ViewingDetail>(root + "/" + id)).data,
  pdf: async (id: string) => (await apiClient.get<Blob>(root + "/" + id + "/pdf", { responseType: "blob", headers: { Accept: "application/pdf" } })).data,
  meetingSuggestions: async (id: string, buyerLocationId: number, sellerLocationId: number) =>
    (await apiClient.post<MeetingSuggestionsResult>(root + "/" + id + "/meeting-suggestions", { buyerLocationId, sellerLocationId }, { timeout: 65000 })).data,
  create: async (payload: { listingId: string; durationMinutes: number; availability: AvailabilityInput; note: string }) => (await apiClient.post<ViewingDetail>(root, payload)).data,
  availability: async (id: string, payload: AvailabilityInput) => (await apiClient.post<ViewingDetail>(root + "/" + id + "/availability", payload, { timeout: 95000 })).data,
  proposeLocation: async (id: string, payload: MeetingLocationInput) => (await apiClient.post<ViewingDetail>(root + "/" + id + "/meeting-location", payload, { timeout: 95000 })).data,
  suggest: async (id: string, input?: { strategy: "BALANCED" | "NEXT_WEEK" | "NEXT_MONTH"; note: string }) => (await apiClient.post<ViewingDetail>(root + "/" + id + "/suggest", input, { timeout: 95000 })).data,
  acceptAdjustment: async (id: string, startsAt: string, endsAt: string, revision: number) => (await apiClient.post<ViewingDetail>(root + "/" + id + "/time-adjustment", { startsAt, endsAt, revision }, { timeout: 95000 })).data,
  respond: async (id: string, payload: { decision: "ACCEPT" | "REJECT"; reason?: RejectionReason; note?: string }) => (await apiClient.post<ViewingDetail>("/marketplace/appointment-proposals/" + id + "/respond", payload, { timeout: 95000 })).data,
  cancel: async (id: string, note: string) => (await apiClient.post<ViewingDetail>(root + "/" + id + "/cancel", { note })).data,
  reschedule: async (id: string, note: string) => (await apiClient.post<ViewingDetail>(root + "/" + id + "/reschedule", { note })).data,
  manual: async (id: string, startsAt: string, locationId: number) => (await apiClient.post<ViewingDetail>(root + "/" + id + "/manual-proposal", { startsAt, locationId })).data,
  outcome: async (id: string, outcome: "COMPLETED" | "NO_SHOW", note: string) => (await apiClient.post<ViewingDetail>(root + "/" + id + "/outcome", { outcome, note })).data,
  conversation: async (id: string) => (await apiClient.post<{ publicId: string }>(root + "/" + id + "/conversation")).data,
};
export const viewingStatus: Record<ViewingStatus, string> = {
  PENDING_AVAILABILITY: "Chờ người bán phản hồi", PROPOSED: "Chờ hai bên xác nhận", RENEGOTIATING: "Cần thống nhất lại",
  MANUAL_NEGOTIATION: "Thương lượng trực tiếp", CONFIRMED: "Đã chốt lịch", CANCELLED: "Đã hủy", EXPIRED: "Đã hết hạn", COMPLETED: "Đã hoàn thành", NO_SHOW: "Không diễn ra",
};
export const rejectionLabels: Record<RejectionReason, string> = { TIME: "Không phù hợp thời gian", TOO_FAR: "Địa điểm quá xa", UNEXPECTED: "Có việc đột xuất", EARLIER: "Muốn xem xe sớm hơn", LOCATION: "Không đồng ý địa điểm", BOTH: "Muốn đổi cả thời gian và địa điểm", STOP: "Không muốn tiếp tục", OTHER: "Lý do khác" };
export function viewingTask(item: ViewingSummary, detail?: ViewingDetail) {
  const current = detail?.publicId === item.publicId ? detail : undefined;
  if (item.status === "PROPOSED") {
    const accepted = current
      ? current.proposals.some(proposal => proposal.status === "PENDING" && (current.myRole === "BUYER" ? proposal.buyerAccepted : proposal.sellerAccepted))
      : item.hasMyConfirmation === true;
    return accepted
      ? { label: "Chờ đối phương xác nhận", hint: "Đợi đối phương đồng ý đúng phương án bạn đã chọn.", actionNeeded: false }
      : { label: "Bạn cần xác nhận lịch", hint: "Mở khung xác nhận và chọn một phương án phù hợp.", actionNeeded: true };
  }
  if (item.status === "RENEGOTIATING" || item.status === "MANUAL_NEGOTIATION") {
    const reason = current?.negotiation?.reason || item.negotiationReason;
    const rejected = item.lastRejectionReason || current?.proposals.find(proposal => proposal.rejectionReason)?.rejectionReason;
    if (reason === "LOCATION_NOT_AGREED")
      return { label: "Cần thống nhất địa điểm", hint: "Chọn điểm gặp hai bên chấp nhận hoặc đề xuất địa điểm khác.", actionNeeded: true };
    if (reason === "NO_COMMON_TIME" || reason === "TIME_ADJUSTMENT_REQUIRED")
      return { label: "Cần thống nhất thời gian", hint: "Xem các giờ gợi ý rồi chọn giờ cả hai có thể sắp xếp.", actionNeeded: true };
    if (reason === "WAITING_PARTICIPANT")
      return { label: "Chờ hai bên nhập lịch rảnh", hint: "Mỗi bên cần nhập giờ rảnh và địa điểm mong muốn.", actionNeeded: false };
    if (rejected === "BOTH")
      return { label: "Cần đổi giờ và địa điểm", hint: "Chọn lại giờ và điểm gặp để tạo phương án mới.", actionNeeded: true };
    if (rejected === "LOCATION" || rejected === "TOO_FAR")
      return { label: "Cần thống nhất địa điểm", hint: "Chọn điểm gặp hai bên chấp nhận hoặc đề xuất địa điểm khác.", actionNeeded: true };
    if (["TIME", "UNEXPECTED", "EARLIER"].includes(rejected || ""))
      return { label: "Cần thống nhất thời gian", hint: "Xem các giờ gợi ý rồi chọn giờ cả hai có thể sắp xếp.", actionNeeded: true };
    return { label: "Cần chọn lại giờ/địa điểm", hint: "Mở yêu cầu để xem phản hồi và cùng chọn phương án mới.", actionNeeded: true };
  }
  return { label: viewingStatus[item.status], hint: "", actionNeeded: false };
}
const zone = "Asia/Ho_Chi_Minh";
export function viewingInputDate(iso: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const get = (key: string) => parts.find(part => part.type === key)?.value || "";
  return get("year") + "-" + get("month") + "-" + get("day") + "T" + get("hour") + ":" + get("minute");
}
export const viewingIsoDate = (input: string) => new Date(input + "+07:00").toISOString();
export function viewingWindow(start: string, end: string) {
  const full = (value: string) => new Intl.DateTimeFormat("vi-VN", { timeZone: zone, weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
  const sameDay = viewingInputDate(start).slice(0, 10) === viewingInputDate(end).slice(0, 10);
  return full(start) + " – " + (sameDay ? new Intl.DateTimeFormat("vi-VN", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(new Date(end)) : full(end));
}
export function downloadViewingCalendar(detail: ViewingDetail) {
  const appointment = detail.appointment;
  if (detail.status !== "CONFIRMED" || appointment?.status !== "CONFIRMED") return;
  const escape = (value: string) => value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
  const date = (value: string) => new Date(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const fold = (line: string) => {
    const lines: string[] = []; let current = "";
    for (const char of line) { if (new TextEncoder().encode(current + char).length > 74) { lines.push(current); current = " "; } current += char; }
    lines.push(current); return lines.join("\r\n");
  };
  const text = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MOTIONX//Vehicle Viewing//VI", "BEGIN:VEVENT",
    "UID:" + appointment.publicId + "@motionx.local", "DTSTAMP:" + date(new Date().toISOString()),
    "DTSTART:" + date(appointment.startsAt), "DTEND:" + date(appointment.endsAt),
    "SUMMARY:" + escape("Xem xe: " + detail.listingTitle), "LOCATION:" + escape(appointment.locationLabel + " - " + appointment.address),
    "DESCRIPTION:" + escape("Lịch đã được người mua và người bán xác nhận trên MOTIONX."), "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = "motionx-lich-xem-xe.ics"; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
