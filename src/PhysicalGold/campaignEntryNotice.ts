import type { CampaignEligibility } from "./physicalGoldService";

type ReadOrder = (orderId: string | number) => Promise<any>;

// Payment confirmation and campaign attribution finish in separate transactions.
export async function confirmedCampaign(
  orderId: string | number, read: ReadOrder,
  wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)),
  cancelled = () => false,
): Promise<CampaignEligibility | null> {
  let latest: CampaignEligibility | null = null;
  for (const delay of [0, 400, 800, 1600, 3200]) {
    if (delay) await wait(delay);
    if (cancelled()) return null;
    try {
      const response = await read(orderId);
      const order = response?.data ?? response;
      if (cancelled() || String(order?.orderId ?? order?.id) !== String(orderId)) return null;
      const entry = order.campaignEligibility;
      if (!entry || typeof entry.status !== "string") return null;
      latest = entry;
      if (entry.status !== "PENDING_PAYMENT") return entry;
    } catch {
      // A failed status read must never cause another checkout or payment.
    }
  }
  return latest;
}

const shown = new Set<string>();

export function claimEntryNotice(orderId: string | number, entry: CampaignEligibility | null) {
  if (entry?.status !== "ELIGIBLE" || !entry.campaignId || !entry.drawId) return false;
  // Only the qualifying order can return ELIGIBLE. Later orders return ALREADY_ELIGIBLE.
  const key = `oxygold:entry:${entry.campaignId}:${entry.drawId}:${orderId}`;
  if (shown.has(key)) return false;
  try {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, "1");
  } catch {
    // Private browsing can disable storage.
  }
  shown.add(key);
  return true;
}
