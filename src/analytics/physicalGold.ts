import {
  trackEvent,
  isAnalyticsEnabled,
  getStoredUtmParams,
  type EcommerceItem,
} from "./ga4";
import type {
  PhysicalGoldProduct,
  ProductVariant,
} from "../PhysicalGold/physicalGoldData";

export type PhysicalItem = EcommerceItem & {
  metal?: string;
  weight_grams?: number;
  purity?: string;
  variant_id?: string;
};
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const amount = (n: unknown): number | undefined => {
  if (n === null || n === undefined || n === "") return undefined;
  const x = Number(n);
  return Number.isFinite(x) && x >= 0 ? x : undefined;
};
function metalOf(category: unknown, purity: unknown, productName: unknown) {
  const label = String([category, purity, productName].join(" ")).toLowerCase();
  if (/silver|\b999\b|\b925\b/.test(label) && !/gold/.test(label))
    return "silver";
  if (/gold|\b(18|22|24)\s*k/.test(label)) return "gold";
  return undefined;
}
export function physicalItem(
  product: PhysicalGoldProduct,
  variant?: ProductVariant,
  quantity = 1,
): PhysicalItem {
  return {
    item_id: String(product.id),
    item_name: product.productName,
    item_category: "physical_gold",
    item_category2: product.categoryName,
    item_category3: product.subCategoryName,
    item_variant: variant
      ? [
          variant.purity,
          variant.weight ? variant.weight + "g" : "",
          variant.size,
        ]
          .filter(Boolean)
          .join(" ")
      : undefined,
    variant_id: variant?.id ? String(variant.id) : undefined,
    metal: metalOf(
      product.categoryName,
      variant?.purity ?? product.purity,
      product.productName,
    ),
    weight_grams: amount(variant?.weight ?? product.weight),
    purity: variant?.purity ?? product.purity,
    price: amount(variant?.price ?? product.discountedPrice ?? product.price),
    quantity,
  };
}
export function physicalEvent(
  name: string,
  items: PhysicalItem[] = [],
  extra: Record<string, unknown> = {},
) {
  // GA4 permits up to 200 items. No fabricated prices for unknown catalogue prices.
  const valid = items.slice(0, 200);
  const value =
    valid.length && valid.every((i) => i.price !== undefined)
      ? round(valid.reduce((sum, i) => sum + i.price! * (i.quantity ?? 1), 0))
      : undefined;
  return trackEvent(name, {
    flow_type: "physical_gold",
    currency: "INR",
    value,
    items: valid.length ? valid : undefined,
    ...extra,
  });
}

const sent = new Set<string>();
const paidStatuses = new Set(["SUCCESS", "PAID", "COMPLETED"]);

/** Use the authenticated order-detail API only. Never treat creation/redirect as payment. */
export function confirmedPurchase(
  raw: any,
  options: {
    expectedOrderId?: string | number;
    paymentType?: string;
    campaignId?: string | number;
    testUser?: boolean;
  } = {},
) {
  if (!isAnalyticsEnabled() || options.testUser) return false;
  const order = raw?.data ?? raw;
  if (!order || !paidStatuses.has(String(order.paymentStatus).toUpperCase()))
    return false;
  const id = order.orderId ?? order.id;
  if (
    options.expectedOrderId != null &&
    String(id) !== String(options.expectedOrderId)
  )
    return false;
  if (order.testUser === true || order.testOrder === true) return false;
  const total = amount(
    order.totalAmount ?? order.finalAmount ?? order.payableAmount,
  );
  const tax = amount(
    order.totalGstAmount ?? order.totalGstCharges ?? order.tax,
  );
  const shipping = amount(
    order.deliveryFee ??
      order.shipping ??
      (order.collectionType === "SELF_PICKUP" ? 0 : undefined),
  );
  const rows = order.items ?? order.orderItems;
  // No synthetic item or revenue. Missing components must be resolved by the backend contract.
  if (
    id === undefined ||
    id === null ||
    !String(id) ||
    total === undefined ||
    tax === undefined ||
    shipping === undefined ||
    total < tax + shipping ||
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 200
  ) {
    physicalEvent("purchase_data_missing");
    return false;
  }
  const transactionId = "physical_" + String(id);
  const key = "oxygold_ga4_purchase:" + transactionId;
  if (sent.has(key)) return false;
  try {
    if (localStorage.getItem(key)) return false;
  } catch {
    /* private browsing */
  }
  const items: PhysicalItem[] = [];
  for (const row of rows) {
    const quantity = amount(row.quantity);
    const price = amount(row.price ?? row.unitPrice);
    const subtotal =
      amount(row.subtotal) ??
      (price !== undefined && quantity ? price * quantity : undefined);
    if (
      !row.productId ||
      !quantity ||
      !Number.isInteger(quantity) ||
      subtotal === undefined
    ) {
      physicalEvent("purchase_data_missing");
      return false;
    }
    items.push({
      item_id: String(row.productId),
      item_name: String(row.productName ?? "Product"),
      item_category: "physical_gold",
      item_category2: row.categoryName ?? row.category,
      item_variant: typeof row.variant === "string" ? row.variant : undefined,
      variant_id:
        row.productVariantId == null ? undefined : String(row.productVariantId),
      metal: metalOf(
        row.categoryName ?? row.category,
        row.purity,
        row.productName,
      ),
      purity: row.purity,
      weight_grams: amount(row.weightGrams ?? row.weight),
      price: subtotal / quantity,
      quantity,
    });
  }
  const value = round(total - tax - shipping);
  const base = items.reduce((sum, i) => sum + i.price! * i.quantity!, 0);
  if (base <= 0 && value > 0) {
    physicalEvent("purchase_data_missing");
    return false;
  }
  // Allocate verified net merchandise total proportionally; tax/shipping remain separate.
  // Fractional unit prices retain precision for quantity > 1.
  let remaining = value;
  items.forEach((item, index) => {
    const line =
      index === items.length - 1
        ? remaining
        : Math.min(
            remaining,
            round(base ? (value * item.price! * item.quantity!) / base : 0),
          );
    item.price = line / item.quantity!;
    remaining = round(remaining - line);
  });
  const recorded = physicalEvent("purchase", items, {
    transaction_id: transactionId,
    value,
    tax,
    shipping,
    paid_total: total,
    ...getStoredUtmParams(),
    coupon: order.couponCode,
    discount_amount: amount(order.couponDiscountAmount),
    payment_type: options.paymentType ?? order.paymentMode,
    campaign_id: options.campaignId ?? order.campaignEligibility?.campaignId,
    collection_type: order.collectionType,
  });
  if (recorded) {
    sent.add(key);
    try {
      localStorage.setItem(key, "1");
    } catch {
      /* GA transaction ID still deduplicates */
    }
  }
  return recorded;
}

/** Read-only retry for eventual consistency; this never retries a payment or creates an order. */
export async function readConfirmedPurchase(
  readOrder: (id: string | number) => Promise<unknown>,
  orderId: string | number,
  options: {
    paymentType?: string;
    campaignId?: string | number;
    testUser?: boolean;
  } = {},
) {
  try {
    if (!isAnalyticsEnabled() || options.testUser || !orderId) return false;
    const transactionId = "physical_" + orderId;
    const key = "oxygold_ga4_purchase:" + transactionId;
    if (sent.has(key)) return false;
    try {
      if (localStorage.getItem(key)) return false;
    } catch {
      /* in-memory dedupe */
    }
    for (const delay of [0, 500, 1500]) {
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      if (!isAnalyticsEnabled()) return false;
      try {
        const response: any = await readOrder(orderId);
        if (
          confirmedPurchase(response, { ...options, expectedOrderId: orderId })
        )
          return true;
        if (sent.has("oxygold_ga4_purchase:" + transactionId)) return false;
      } catch {
        /* read only; try again when order details are not available yet */
      }
    }
    physicalEvent("purchase_verification_incomplete");
    return false;
  } catch {
    return false;
  }
}
