import { Car, MapPin, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { canOpenMarketplaceListing } from "../../../shared-code/src/utils/marketplaceListingVisibility";
import { formatMarketplacePrice, resolveMarketplaceMediaUrl, type MarketplaceListing } from "../services/marketplace";

type Props = { listing: MarketplaceListing; removing: boolean; remove: () => void };

export default function SavedMarketplaceListing({ listing, removing, remove }: Props) {
  const available = canOpenMarketplaceListing(listing.status);
  const path = "/listing/" + listing.publicId;
  return <article className="overflow-hidden rounded-3xl border border-violet-100 bg-white shadow-sm">
    {available ? <Link to={path} className="block h-48 overflow-hidden bg-violet-50" aria-label={"Xem " + listing.title}>
      {listing.imageUrl ? <img src={resolveMarketplaceMediaUrl(listing.imageUrl)} alt="" className="h-full w-full object-cover" />
        : <div className="grid h-full place-items-center"><Car className="text-violet-300" /></div>}
    </Link> : <p className="grid h-28 place-items-center bg-slate-50 text-sm text-slate-600">Tin hiện không công khai</p>}
    <div className="p-5">
      <p className="flex items-center gap-1 text-xs text-slate-500"><MapPin size={13} />{listing.province}</p>
      <h3 className="mt-2 min-h-12 font-bold">{available ? <Link to={path}>{listing.title}</Link> : listing.title}</h3>
      <p className="mt-3 text-lg font-bold text-violet-700">{formatMarketplacePrice(listing.price)}</p>
      <button type="button" disabled={removing} onClick={remove} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-red-600 disabled:opacity-50">
        <Trash2 size={16} /> Bỏ khỏi yêu thích
      </button>
    </div>
  </article>;
}
