import type { CampaignDetail } from "./physicalGoldService";

const REFRESH_MS = 30_000;
const within = (now: number, opens: string, closes: string) =>
  Number.isFinite(now) && now >= Date.parse(opens) && now <= Date.parse(closes);

// Server values grant availability. Local time can only invalidate a stale grant.
export function campaignPurchaseOpen(detail: CampaignDetail, now: number): boolean {
  const draw = detail.luckyDrawSchedule?.find(row => row.drawId === detail.currentDrawId);
  return detail.displayStatus === "ACTIVE" && detail.participationAvailability === "OPEN"
    && detail.currentDrawStatus === "PURCHASE_OPEN" && !!draw
    && within(now, detail.purchaseStartsAt, detail.purchaseEndsAt)
    && within(now, draw.purchaseOpensAt, draw.purchaseClosesAt);
}

export function currentCampaignDetail(detail: CampaignDetail, now: number): CampaignDetail {
  const envelopeOpen = within(now, detail.purchaseStartsAt, detail.purchaseEndsAt);
  const schedule = (detail.luckyDrawSchedule ?? []).map(row => {
    const open = envelopeOpen && within(now, row.purchaseOpensAt, row.purchaseClosesAt);
    return { ...row, participationAvailable: row.participationAvailable && open,
      drawStatus: row.drawStatus === "PURCHASE_OPEN" && !open ? "UNAVAILABLE" : row.drawStatus };
  });
  const current = schedule.find(row => row.drawId === detail.currentDrawId);
  return { ...detail, luckyDrawSchedule: schedule,
    currentDrawStatus: detail.currentDrawStatus === "PURCHASE_OPEN"
      ? current?.drawStatus ?? "UNAVAILABLE" : detail.currentDrawStatus,
    participationAvailability: detail.participationAvailability === "OPEN" && !campaignPurchaseOpen(detail, now)
      ? "CLOSED" : detail.participationAvailability };
}

export function nextCampaignRefresh(detail: CampaignDetail, now: number): number {
  const boundaries = [Date.parse(detail.purchaseStartsAt), Date.parse(detail.purchaseEndsAt) + 1,
    ...(detail.luckyDrawSchedule ?? []).flatMap(row =>
      [Date.parse(row.purchaseOpensAt), Date.parse(row.purchaseClosesAt) + 1])];
  return Math.max(1, Math.min(REFRESH_MS, ...boundaries.filter(t => t > now).map(t => t - now)));
}

type FetchDetail = (campaignId: number) => Promise<CampaignDetail>;

export async function confirmCampaignAvailability(campaignId: number, fetchDetail: FetchDetail,
  now: () => number = Date.now): Promise<CampaignDetail> {
  const started = now();
  const detail = await fetchDetail(campaignId);
  // Include request duration conservatively so a response crossing closing time fails closed.
  const serverNow = Date.parse(detail.serverTime) + Math.max(0, now() - started);
  if (detail.campaignId !== campaignId || !campaignPurchaseOpen(detail, serverNow)) {
    throw new Error("The campaign purchase window is closed or availability could not be confirmed. Please refresh the campaign.");
  }
  return detail;
}

// Refresh at opening and immediately after the inclusive closing instant; retry failures.
export function watchCampaignAvailability(campaignId: number, fetchDetail: FetchDetail,
  changed: (detail: CampaignDetail | null, confirmed: boolean) => void,
  runtime = { now: Date.now, schedule: (fn: () => void, delay: number) => setTimeout(fn, delay),
    cancel: (timer: ReturnType<typeof setTimeout>) => clearTimeout(timer) }) {
  let stopped = false;
  let pending = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = async () => {
    if (stopped || pending) return;
    pending = true;
    if (timer !== undefined) runtime.cancel(timer);
    changed(null, false);
    let delay = REFRESH_MS;
    const started = runtime.now();
    try {
      const detail = await fetchDetail(campaignId);
      if (stopped) return;
      if (detail.campaignId !== campaignId) throw new Error("Campaign mismatch");
      const serverNow = Date.parse(detail.serverTime) + Math.max(0, runtime.now() - started);
      changed(currentCampaignDetail(detail, serverNow), Number.isFinite(serverNow));
      delay = nextCampaignRefresh(detail, serverNow);
    } catch {
      if (!stopped) changed(null, false);
    } finally {
      pending = false;
      if (!stopped) timer = runtime.schedule(() => { void refresh(); }, delay);
    }
  };
  void refresh();
  return { refresh, stop: () => { stopped = true; if (timer !== undefined) runtime.cancel(timer); } };
}
