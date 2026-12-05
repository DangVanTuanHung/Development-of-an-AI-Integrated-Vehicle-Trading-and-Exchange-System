import { useEffect, useState } from "react";
import { CarFront } from "lucide-react";
import { resolveMarketplaceMediaUrl } from "../services/marketplace";

type Props = { url?: string | null; alt: string; className?: string };

export default function VehicleThumbnail({ url, alt, className = "h-24 w-32" }: Props) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  const media = url && !failed ? resolveMarketplaceMediaUrl(url) : null;
  return <div className={`${className} shrink-0 overflow-hidden rounded-xl bg-violet-50`}>
    {media ? /\.(mp4|webm)(?:\?|$)/i.test(url!)
      ? <video src={media} aria-label={alt} muted playsInline preload="metadata" onError={() => setFailed(true)} className="h-full w-full object-contain" />
      : <img src={media} alt={alt} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-contain" />
      : <span className="flex h-full flex-col items-center justify-center gap-1 text-xs text-slate-500"><CarFront size={22} />Chưa có ảnh xe</span>}
  </div>;
}
