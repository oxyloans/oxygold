export interface CampaignCheckoutContext {
  userId: number;
  campaignId: number;
  campaignName: string;
  eligibleVariantIds: number[];
  eligibleMetalsByVariant: Record<number, string>;
  minimumWeightGrams: number;
  createdAt: number;
}

const STORAGE_KEY = "oxygold_campaign_checkout_ctx_v1";
const CONTEXT_TTL_MS = 30 * 60 * 1000; // 30 minutes

function readActiveUserId(): number | null {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const id = parsed?.data?.userId ?? parsed?.userId ?? null;
    const num = typeof id === "number" ? id : id != null ? Number(id) : NaN;
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

export function setCampaignCheckoutContext(
  ctx: Omit<CampaignCheckoutContext, "createdAt">,
): CampaignCheckoutContext {
  const full: CampaignCheckoutContext = { ...ctx, createdAt: Date.now() };
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(full));
  } catch {
    // ignore storage quota errors
  }
  return full;
}

export function getCampaignCheckoutContext(
  expectedUserId?: number | null,
): CampaignCheckoutContext | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CampaignCheckoutContext>;
    const activeUserId =
      expectedUserId !== undefined ? expectedUserId : readActiveUserId();
    if (
      typeof parsed.userId !== "number" ||
      !Number.isFinite(parsed.userId) ||
      activeUserId == null ||
      parsed.userId !== activeUserId ||
      typeof parsed.campaignId !== "number" ||
      !Number.isFinite(parsed.campaignId) ||
      typeof parsed.createdAt !== "number" ||
      Date.now() - parsed.createdAt > CONTEXT_TTL_MS
    ) {
      clearCampaignCheckoutContext();
      return null;
    }
    return {
      userId: parsed.userId,
      campaignId: parsed.campaignId,
      campaignName: parsed.campaignName || `Campaign #${parsed.campaignId}`,
      eligibleVariantIds: Array.isArray(parsed.eligibleVariantIds)
        ? parsed.eligibleVariantIds.filter(n => typeof n === "number")
        : [],
      eligibleMetalsByVariant: parsed.eligibleMetalsByVariant ?? {},
      minimumWeightGrams:
        typeof parsed.minimumWeightGrams === "number" ? parsed.minimumWeightGrams : 0,
      createdAt: parsed.createdAt,
    };
  } catch {
    clearCampaignCheckoutContext();
    return null;
  }
}

export function clearCampaignCheckoutContext(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export interface LastCampaignOrder {
  userId: number;
  campaignId: number;
  campaignName: string;
  minimumWeightGrams: number;
  createdAt: number;
}

const LAST_ORDER_KEY = "oxygold_last_campaign_order_v1";
const LAST_ORDER_TTL_MS = 15 * 60 * 1000; // 15 minutes

export function setLastCampaignOrder(
  order: Omit<LastCampaignOrder, "createdAt">,
): void {
  try {
    sessionStorage.setItem(
      LAST_ORDER_KEY,
      JSON.stringify({ ...order, createdAt: Date.now() }),
    );
  } catch {
    // ignore storage errors
  }
}

export function getLastCampaignOrder(
  expectedUserId?: number | null,
): LastCampaignOrder | null {
  try {
    const raw = sessionStorage.getItem(LAST_ORDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastCampaignOrder>;
    const activeUserId =
      expectedUserId !== undefined ? expectedUserId : readActiveUserId();
    if (
      typeof parsed.userId !== "number" ||
      !Number.isFinite(parsed.userId) ||
      activeUserId == null ||
      parsed.userId !== activeUserId ||
      typeof parsed.campaignId !== "number" ||
      !Number.isFinite(parsed.campaignId) ||
      typeof parsed.createdAt !== "number" ||
      Date.now() - parsed.createdAt > LAST_ORDER_TTL_MS
    ) {
      clearLastCampaignOrder();
      return null;
    }
    return {
      userId: parsed.userId,
      campaignId: parsed.campaignId,
      campaignName: parsed.campaignName || `Campaign #${parsed.campaignId}`,
      minimumWeightGrams:
        typeof parsed.minimumWeightGrams === "number"
          ? parsed.minimumWeightGrams
          : 0,
      createdAt: parsed.createdAt,
    };
  } catch {
    clearLastCampaignOrder();
    return null;
  }
}

export function clearLastCampaignOrder(): void {
  try {
    sessionStorage.removeItem(LAST_ORDER_KEY);
  } catch {
    // ignore
  }
}

export interface CartItemLike {
  cartItemId?: number | string;
  productId?: number | string;
  variantId?: number | string;
  productName?: string;
  metal?: string;
  weight?: number | string;
  quantity?: number;
}

export interface CampaignCartAnalysis {
  eligibleItems: CartItemLike[];
  ineligibleItems: CartItemLike[];
  eligibleMetals: string[];
  hasMixedMetals: boolean;
  hasIneligibleItems: boolean;
  canCheckoutForCampaign: boolean;
  blockingReason: string | null;
}

export function analyzeCampaignCart(
  cartItems: CartItemLike[],
  ctx: CampaignCheckoutContext,
): CampaignCartAnalysis {
  const eligibleSet = new Set(ctx.eligibleVariantIds);
  const eligibleItems: CartItemLike[] = [];
  const ineligibleItems: CartItemLike[] = [];
  const metalSet = new Set<string>();

  for (const item of cartItems) {
    const vid = Number(item.variantId);
    if (Number.isFinite(vid) && eligibleSet.has(vid)) {
      eligibleItems.push(item);
      const metal = (ctx.eligibleMetalsByVariant[vid] || item.metal || "").trim().toUpperCase();
      if (metal) metalSet.add(metal);
    } else {
      ineligibleItems.push(item);
    }
  }

  const eligibleMetals = Array.from(metalSet);
  const hasMixedMetals = eligibleMetals.length > 1;
  const hasIneligibleItems = ineligibleItems.length > 0;

  let blockingReason: string | null = null;
  if (eligibleItems.length === 0) {
    blockingReason =
      "Your cart does not contain any eligible products for this campaign.";
  } else if (hasIneligibleItems) {
    blockingReason =
      "Your cart contains items that are not eligible for this campaign. Remove incompatible items to continue campaign checkout, or switch to normal checkout.";
  } else if (hasMixedMetals) {
    blockingReason = `Campaign orders cannot mix different metals (${eligibleMetals.join(" + ")}). Remove one metal type or switch to normal checkout.`;
  }

  return {
    eligibleItems,
    ineligibleItems,
    eligibleMetals,
    hasMixedMetals,
    hasIneligibleItems,
    canCheckoutForCampaign: blockingReason === null,
    blockingReason,
  };
}
