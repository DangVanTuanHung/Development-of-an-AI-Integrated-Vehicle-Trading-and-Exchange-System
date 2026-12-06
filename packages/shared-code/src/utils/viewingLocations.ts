type SavedPlace = { id: number; label: string; address: string; buyerAccepted: boolean; sellerAccepted: boolean };
type SuggestedPlace = { locationId: number | null; label: string; address: string; latitude: number | null; longitude: number | null };
export type MeetingLocationInput = {
  revision: number;
  locationId?: number;
  location?: { label: string; address: string; latitude: number; longitude: number };
};
const canonical = (place: { label: string; address: string }) => `${place.label.trim()}|${place.address.trim()}`.toLowerCase().replace(/\s+/g, " ");

export function savedMeetingPlace(places: SavedPlace[], suggestion: SuggestedPlace) {
  return places.find(place => suggestion.locationId != null ? place.id === suggestion.locationId : canonical(place) === canonical(suggestion));
}

export function meetingLocationInput(places: SavedPlace[], suggestion: SuggestedPlace, revision: number): MeetingLocationInput {
  const existing = savedMeetingPlace(places, suggestion);
  if (existing) return { locationId: existing.id, revision };
  if (suggestion.locationId != null) return { locationId: suggestion.locationId, revision };
  if (suggestion.latitude == null || suggestion.longitude == null) throw new Error("Điểm gặp chưa có tọa độ. Hãy chọn điểm khác hoặc tìm lại.");
  return { revision, location: { label: suggestion.label, address: suggestion.address, latitude: suggestion.latitude, longitude: suggestion.longitude } };
}
