import { useState } from "react";
import { MapPin } from "lucide-react";

type Props = { address: string; label?: string; latitude?: number | null; longitude?: number | null };

export default function ViewingMap({ address, label = "điểm gặp", latitude, longitude }: Props) {
  const place = address.trim();
  const [shownAddress, setShownAddress] = useState("");
  const queryPlace = latitude != null && longitude != null ? `${latitude},${longitude}` : place;
  if (!queryPlace) return null;

  const open = shownAddress === queryPlace;
  const query = encodeURIComponent(queryPlace);
  const searchUrl = `https://www.google.com/maps/search/?api=1&query=${query}`;
  const embedUrl = `https://maps.google.com/maps?q=${query}&output=embed`;

  return <div className="viewing-map">
    <div className="viewing-map__actions">
      <button type="button" className="viewing-map__toggle" aria-expanded={open} onClick={() => setShownAddress(open ? "" : queryPlace)}>
        <MapPin size={15} />{open ? "Ẩn bản đồ" : "Xem trên bản đồ"}
      </button>
      <a href={searchUrl} target="_blank" rel="noopener noreferrer">Mở Google Maps ↗</a>
    </div>
    {open && <><iframe title={`Bản đồ ${label}`} src={embedUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
      <p>Bản đồ hiển thị {latitude != null && longitude != null ? "tọa độ điểm gặp" : "kết quả tìm theo địa chỉ"}. Hãy kiểm tra đúng điểm hẹn trước khi xác nhận.</p></>}
  </div>;
}
