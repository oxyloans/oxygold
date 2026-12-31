import type { CampaignDetail, CampaignFilter, CampaignSummary, DrawScheduleItem, PublicLuckyDrawResults, PublishedWinner } from "./physicalGoldService";

export type CustomerStage = "ACTIVE" | "UPCOMING" | "AWAITING_RESULTS" | "COMPLETED";

export const CAMPAIGN_FILTERS: ReadonlyArray<{ value: CampaignFilter; label: string; stage: CustomerStage }> = [
  { value: "upcoming", label: "Upcoming", stage: "UPCOMING" },
  { value: "active", label: "Active", stage: "ACTIVE" },
  { value: "awaiting_results", label: "Awaiting Results", stage: "AWAITING_RESULTS" },
  { value: "completed", label: "Completed", stage: "COMPLETED" },
];

export const STAGE_PRESENTATION: Record<CustomerStage, { label: string; action: string; tone: string }> = {
  ACTIVE: { label: "Purchase Open", action: "Shop & Participate", tone: "active" },
  UPCOMING: { label: "Upcoming", action: "View Details", tone: "upcoming" },
  AWAITING_RESULTS: { label: "Awaiting Lucky Draw", action: "View Draw Details", tone: "awaiting" },
  COMPLETED: { label: "Completed", action: "View Winners", tone: "completed" },
};

// customerStage is the current customer-facing contract; legacy fields are only a fallback.
export function campaignCustomerStage(campaign: CampaignSummary): CustomerStage {
  const stage = campaign.customerStage?.toUpperCase();
  if (stage === "ACTIVE" || stage === "UPCOMING" || stage === "AWAITING_RESULTS" || stage === "COMPLETED") return stage;
  const display = campaign.displayStatus?.toUpperCase();
  if (display === "COMPLETED" || display === "CANCELLED") return "COMPLETED";
  if (display === "UPCOMING") return "UPCOMING";
  if (display === "CLOSED" || display === "AWAITING_RESULTS" || campaign.participationAvailability === "CLOSED") return "AWAITING_RESULTS";
  if (display === "ACTIVE" || campaign.participationAvailability === "OPEN") return "ACTIVE";
  return "AWAITING_RESULTS";
}

export function selectedDrawStage(campaign: CampaignDetail, row: DrawScheduleItem | undefined, now: number): CustomerStage {
  const base = campaignCustomerStage(campaign);
  if (!row) return base;
  const drawStatus = row.drawStatus?.toUpperCase();
  const phase = row.drawPhase?.toUpperCase();
  if (drawStatus === "COMPLETED" || drawStatus === "CANCELLED" || phase === "COMPLETED" || phase === "RESULTS_PUBLISHED") return "COMPLETED";
  if (drawStatus === "DRAWING" || drawStatus === "DRAW_PENDING" || phase === "DRAW_PENDING" || phase === "DRAWING" || phase === "AWAITING_RESULTS") return "AWAITING_RESULTS";
  const starts = Date.parse(row.purchaseOpensAt);
  const closes = Date.parse(row.purchaseClosesAt);
  if (Number.isFinite(closes) && now > closes) return base === "COMPLETED" ? "COMPLETED" : "AWAITING_RESULTS";
  if (Number.isFinite(starts) && now < starts) return "UPCOMING";
  if (base === "COMPLETED") return base;
  if (row.participationAvailable && drawStatus === "PURCHASE_OPEN") return "ACTIVE";
  return base;
}

export function countdownParts(target: string | null | undefined, now: number): { days: number; hours: number; minutes: number; seconds: number; total: number } | null {
  const timestamp = target ? Date.parse(target) : NaN;
  if (!Number.isFinite(timestamp)) return null;
  const total = Math.max(0, Math.ceil((timestamp - now) / 1000));
  return { days: Math.floor(total / 86400), hours: Math.floor((total % 86400) / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60, total };
}

export function winnerDisplayName(
  winner: Pick<PublishedWinner, "winnerName" | "maskedWinnerName"> | null | undefined,
): string {
  return winner?.winnerName?.trim() || winner?.maskedWinnerName?.trim() || "";
}

/** Preserve backend-masked email (containing `*`), or mask local part if unmasked. */
export function formatMaskedEmail(email?: string | null): string | null {
  const trimmed = email?.trim();
  if (!trimmed) return null;
  if (trimmed.includes("*")) return trimmed;
  const atIdx = trimmed.indexOf("@");
  if (atIdx > 0) {
    const local = trimmed.slice(0, atIdx);
    const domain = trimmed.slice(atIdx);
    return `${local.slice(0, 1)}***${domain}`;
  }
  if (trimmed.length <= 2) return "***";
  return `${trimmed.slice(0, 1)}***${trimmed.slice(-1)}`;
}

/** Preserve backend-masked mobile number (containing `*`), or mask middle digits if unmasked. */
export function formatMaskedMobile(mobile?: string | null): string | null {
  const trimmed = mobile?.trim();
  if (!trimmed) return null;
  if (trimmed.includes("*")) return trimmed;
  const prefixLen = trimmed.startsWith("+") ? 3 : 2;
  const suffixLen = 2;
  if (trimmed.length <= prefixLen + suffixLen) {
    if (trimmed.length <= 2) return "*".repeat(trimmed.length);
    return `${trimmed.slice(0, 1)}${"*".repeat(trimmed.length - 2)}${trimmed.slice(-1)}`;
  }
  const middle = trimmed.slice(prefixLen, -suffixLen).replace(/\S/g, "*");
  return `${trimmed.slice(0, prefixLen)}${middle}${trimmed.slice(-suffixLen)}`;
}

export function publishedWinners(result: PublicLuckyDrawResults | null, campaignId: number, drawId: number | null): PublishedWinner[] {
  if (!result || result.campaignId !== campaignId || result.luckyDrawId !== drawId || !Array.isArray(result.winners)) return [];
  return result.winners.filter(w => w.rank > 0 && Boolean(w.publicWinnerId) && Boolean(winnerDisplayName(w)) && Boolean(w.publishedAt)).sort((a, b) => a.rank - b.rank);
}

// Use browser crypto; no additional uuid package required. Supports non-secure local development.
export function createClaimIdempotencyKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}
