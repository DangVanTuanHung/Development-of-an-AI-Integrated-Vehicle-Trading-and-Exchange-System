// These badges describe unread events or current work, never client-side increments.
export type NavigationCounts = Record<string, number>;
type Row = { status: string; proposedBy?: number | string; expiresAt?: string };
export const badgeText = (count: number) => count > 99 ? "99+" : String(count);

export async function loadNavigationCounts(
  get: <T>(path: string) => Promise<T>, userId: number | string,
): Promise<NavigationCounts> {
  const counts: NavigationCounts = {};
  const jobs = [
    async () => { const items = await get<Array<{ unreadCount: number }>>("/marketplace/conversations"); counts["/messages"] = items.reduce((sum, item) => sum + Math.max(0, Number(item.unreadCount) || 0), 0); },
    async () => { const items = await get<unknown[]>("/marketplace/favorites"); counts["/favorites"] = items.length; },
    async () => { const items = await get<Row[]>("/marketplace/seller/listings"); counts["/my-listings"] = items.filter(item => ["DRAFT", "PENDING_REVIEW", "REJECTED", "SUSPENDED"].includes(item.status)).length; },
    async () => {
      const [offers, transactions] = await Promise.all([get<Row[]>("/marketplace/offers/mine"), get<Row[]>("/marketplace/transactions/mine")]);
      counts["/deals"] = offers.filter(item => String(item.proposedBy) !== String(userId)
        && ["PENDING", "COUNTERED"].includes(item.status)
        && (!item.expiresAt || Date.parse(item.expiresAt) > Date.now())).length
        + transactions.filter(item => !["COMPLETED", "CANCELLED", "REFUNDED"].includes(item.status)).length;
    },
    async () => {
      const items = await get<Array<{ read: boolean; type: string }>>("/notifications");
      const unread = items.filter(item => !item.read);
      counts["/notifications"] = unread.length;
      counts["/viewings"] = unread.filter(item => item.type === "APPOINTMENT").length;
      counts["/exchanges"] = unread.filter(item => item.type === "EXCHANGE").length;
    },
  ];
  // A temporary failure in one source must not erase unrelated, valid badges.
  await Promise.allSettled(jobs.map(job => job()));
  return counts;
}

// Serialize refreshes and discard snapshots started before a completed mutation.
export function navigationRefresher<T>(load: () => Promise<T>, publish: (snapshot: T) => void) {
  let active = true;
  let pending = false;
  let dirty = false;
  const refresh = async (invalidate = false) => {
    if (!active) return;
    if (pending) { if (invalidate) dirty = true; return; }
    pending = true;
    try {
      do {
        dirty = false;
        try {
          const result = await load();
          if (active && !dirty) publish(result);
        } catch { /* Retain the last successful snapshot and retry on the next refresh. */ }
      } while (active && dirty);
    } finally { pending = false; }
  };
  return { refresh, dispose: () => { active = false; } };
}
