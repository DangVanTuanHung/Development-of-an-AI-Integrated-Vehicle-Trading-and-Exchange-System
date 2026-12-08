import { useState, type FormEvent } from "react";
import { handoverActions, type HandoverFields } from "../../../shared-code/src/utils/marketplaceHandover";
import { marketplaceAPI } from "../services/marketplace";

type Props = {
  transaction: HandoverFields;
  transactionId: string;
  status: string;
  buyer: boolean;
  busy: boolean;
  act: (task: () => Promise<unknown>) => Promise<void>;
};

const button = "rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-700 disabled:opacity-50";
const field = "block w-full rounded-lg border border-violet-200 p-2";

export default function MarketplaceHandoverPanel({ transaction, transactionId, status, buyer, busy, act }: Props) {
  const [editing, setEditing] = useState(false);
  const [scheduledAt, setScheduledAt] = useState("");
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");
  const [confirmation, setConfirmation] = useState(false);
  const actions = handoverActions(transaction, status, buyer);
  const revision = transaction.handoverRevision;
  if (revision === undefined || (!actions.available && !transaction.handoverAt)) return null;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void act(async () => {
      const date = new Date(scheduledAt);
      if (!(date.getTime() > Date.now()) || !location.trim()) {
        throw new Error("Nhập thời điểm trong tương lai và địa điểm bàn giao.");
      }
      await marketplaceAPI.proposeHandover(transactionId, {
        scheduledAt: date.toISOString(), location: location.trim(), note: note.trim() || undefined, revision,
      });
      setEditing(false);
    });
  };
  return <section className="mt-4 space-y-3 rounded-xl border border-violet-100 p-4">
    <h4 className="font-bold">Bàn giao xe</h4>
    {transaction.handoverAt ? <div className="space-y-1 text-sm">
      <p>{new Date(transaction.handoverAt).toLocaleString("vi-VN")} · {transaction.handoverLocation}</p>
      {transaction.handoverNote && <p className="whitespace-pre-wrap">{transaction.handoverNote}</p>}
      <p>{actions.bothAgreed ? "Hai bên đã đồng ý lịch" : "Đang chờ hai bên đồng ý lịch"}</p>
      <p>{transaction.handoverEvidenceCount ?? 0} tệp bằng chứng</p>
    </div> : <p className="text-sm">Chưa có lịch bàn giao.</p>}
    {actions.confirmed && <p className="text-sm text-emerald-700">Bạn đã xác nhận bàn giao.</p>}
    <div className="flex flex-wrap gap-2">
      {actions.canPropose && <button type="button" className={button} disabled={busy} onClick={() => setEditing(value => !value)}>
        {editing ? "Đóng đề xuất" : transaction.handoverAt ? "Đề xuất lịch khác" : "Đề xuất lịch bàn giao"}
      </button>}
      {actions.canAgree && <button type="button" className={button} disabled={busy} onClick={() => void act(() => marketplaceAPI.agreeHandover(transactionId, revision))}>Đồng ý lịch</button>}
      {actions.canConfirm && <button type="button" className={button} disabled={busy} onClick={() => setConfirmation(true)}>{buyer ? "Xác nhận đã nhận xe" : "Xác nhận đã giao xe"}</button>}
    </div>
    {editing && actions.canPropose && <form className="space-y-2" onSubmit={submit}>
      <label className="block text-sm">Ngày giờ bàn giao<input className={field} type="datetime-local" required value={scheduledAt} onChange={event => setScheduledAt(event.target.value)} /></label>
      <label className="block text-sm">Địa điểm<input className={field} required maxLength={500} value={location} onChange={event => setLocation(event.target.value)} /></label>
      <label className="block text-sm">Ghi chú<textarea className={field} maxLength={2000} value={note} onChange={event => setNote(event.target.value)} /></label>
      <button type="submit" className={button} disabled={busy}>Gửi đề xuất lịch</button>
    </form>}
    {actions.available && (transaction.handoverEvidenceCount ?? 0) < 8 && <label className="block text-sm">
      Bằng chứng bàn giao
      <input className="block w-full pt-1" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) void act(() => marketplaceAPI.uploadHandoverEvidence(transactionId, file));
      }} />
    </label>}
    {confirmation && actions.canConfirm && <div className="space-y-2 rounded-lg bg-violet-50 p-3">
      <p className="text-sm">{buyer ? "Bạn đã nhận xe và kiểm tra giấy tờ?" : "Bạn đã giao xe và giấy tờ cho người mua?"}</p>
      <button type="button" className={button} disabled={busy} onClick={() => void act(async () => {
        await marketplaceAPI.confirmHandover(transactionId, revision);
        setConfirmation(false);
      })}>Xác nhận bàn giao</button>
      <button type="button" className={button} disabled={busy} onClick={() => setConfirmation(false)}>Quay lại</button>
    </div>}
  </section>;
}
