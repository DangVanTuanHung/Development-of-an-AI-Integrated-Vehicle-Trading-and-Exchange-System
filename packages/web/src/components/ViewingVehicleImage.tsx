import { useEffect, useState } from "react";
import { Bike } from "lucide-react";
import { resolveMarketplaceMediaUrl } from "../services/marketplace";

export default function ViewingVehicleImage({ image, title, compact = false }: { image?: string | null; title: string; compact?: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [image]);
  return <span className={"viewing-vehicle-photo" + (compact ? " viewing-vehicle-photo--compact" : "")}>
    {image && !failed ? <img src={resolveMarketplaceMediaUrl(image)} alt={compact ? "" : "Ảnh xe " + title} loading="lazy" onError={() => setFailed(true)} /> : <span className="viewing-vehicle-photo__empty"><Bike size={compact ? 27 : 42} strokeWidth={1.5} />{!compact && <span>Chưa có ảnh xe</span>}</span>}
  </span>;
}
