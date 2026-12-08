import { useState } from "react";
import { marketplaceCounterOffer, marketplaceOfferActions, type MarketplaceOffer } from "../../../shared-code/src/utils/marketplaceOfferNegotiation";
import { formatMarketplacePrice, marketplaceAPI } from "../services/marketplace";

type Props = {
  offer: MarketplaceOffer;
  viewerId?: number;
  busy: boolean;
  act: (task: () => Promise<unknown>) => Promise<void>;
};

const button = "rounded-xl border border-violet-200 px-3 py-2 text-sm font-bold text-violet-700 disabled:opacity-50";

export default function MarketplaceOfferActions({ offer, viewerId, busy, act }: Props) {
  const [countering, setCountering] = useState(false);
  const [amount, setAmount] = useState(String(offer.amount));
  const [deposit, setDeposit] = useState(String(offer.depositAmount));
  const [message, setMessage] = useState("");
  const [accepted, setAccepted] = useState(false);
  const actions = marketplaceOfferActions(offer, viewerId);
  if (!actions.respond && !actions.withdraw) return null;

  const confirm = (prompt: string, task: () => Promise<unknown>) => {
    if (window.confirm(prompt)) void act(task);
  };
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2">
      {actions.respond && <>
        <button type="button" disabled={busy} className={button} onClick={() => confirm(
          "Chấp nhận đề nghị và chính sách hoàn toàn bộ số tiền đã trả nếu hai bên thống nhất hủy?",
          () => marketplaceAPI.acceptOffer(offer.publicId),
        )}>Chấp nhận đề nghị</button>
        <button type="button" disabled={busy} className={button} onClick={() => setCountering(value => !value)}>
          {countering ? "Đóng đề nghị lại" : "Đề nghị giá khác"}
        </button>
        <button type="button" disabled={busy} className={button} onClick={() => confirm(
          "Từ chối đề nghị đang chờ?", () => marketplaceAPI.closeOffer(offer.publicId, "reject"),
        )}>Từ chối đề nghị</button>
      </>}
      {actions.withdraw && <button type="button" disabled={busy} className={button} onClick={() => confirm(
        "Rút lại đề nghị đang chờ?", () => marketplaceAPI.closeOffer(offer.publicId, "withdraw"),
      )}>Rút đề nghị</button>}
    </div>
    {countering && actions.respond && <form className="grid gap-2 rounded-xl bg-violet-50 p-3" onSubmit={event => {
      event.preventDefault();
      if (!accepted) return;
      void act(async () => {
        await marketplaceAPI.counterOffer(offer.publicId, marketplaceCounterOffer(offer, amount, deposit, message));
        setCountering(false);
      });
    }}>
      <label className="text-sm">Giá đề nghị (₫)<input value={amount} onChange={event => setAmount(event.target.value)}
        maxLength={15} inputMode="numeric" required className="block w-full rounded-lg border border-violet-200 p-2" /></label>
      <label className="text-sm">Tiền cọc (₫)<input value={deposit} onChange={event => setDeposit(event.target.value)}
        maxLength={15} inputMode="numeric" className="block w-full rounded-lg border border-violet-200 p-2" /></label>
      {!!offer.exchangeListingPublicId && <p className="text-sm">Giữ nguyên định giá xe trao đổi {formatMarketplacePrice(offer.exchangeValue || 0)}.</p>}
      <label className="text-sm">Lời nhắn<textarea value={message} onChange={event => setMessage(event.target.value)}
        maxLength={2000} className="block w-full rounded-lg border border-violet-200 p-2" /></label>
      <label className="text-sm"><input type="checkbox" required checked={accepted} onChange={event => setAccepted(event.target.checked)} />
        {" "}Tôi đồng ý hoàn lại toàn bộ số tiền đã trả nếu hai bên thống nhất hủy.
      </label>
      <button type="submit" className={button} disabled={busy || !accepted}>Gửi đề nghị lại</button>
    </form>}
  </div>;
}
