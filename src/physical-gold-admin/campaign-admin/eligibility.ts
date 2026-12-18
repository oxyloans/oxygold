import { firstProductImageUrl, resolveS3ImageUrl } from '../../PhysicalGold/physicalGoldData';
import type { ProductImageSet } from '../../PhysicalGold/physicalGoldData';
import { fetchProductImageURL } from '../services/adminService';
import type { CampaignConfiguration, CampaignVariantView } from './operations';

export type RecordData = Record<string, unknown>;
export const record = (value: unknown): RecordData =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as RecordData) : {};
export const records = (value: unknown): RecordData[] =>
  Array.isArray(value) ? value.filter(item => item && typeof item === 'object').map(record) : [];
export const string = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';
export const number = (value: unknown) => (string(value).trim() ? Number(value) : NaN);
export const id = (value: unknown) => {
  const parsed = number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};
export const message = (error: unknown) =>
  error instanceof Error ? error.message : 'The request could not be completed.';
export const catalogueRows = (value: unknown) => records(record(value).data ?? value);
export const price = (value: unknown) =>
  Number.isFinite(number(value))
    ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(number(value))
    : '';

export const productImage = (product: RecordData) =>
  firstProductImageUrl(product as unknown as ProductImageSet) ||
  resolveS3ImageUrl(string(product.imageUrl));

const pendingImages = new Map<number, Promise<string>>();
export function refreshImage(productId: number) {
  let request = pendingImages.get(productId);
  if (!request) {
    request = fetchProductImageURL(productId)
      .then(firstProductImageUrl)
      .catch(() => '')
      .finally(() => pendingImages.delete(productId));
    pendingImages.set(productId, request);
  }
  return request;
}

export interface CatalogueVariantChoice {
  productId: number;
  variantId: number;
  categoryName: string;
  subCategoryName: string;
  productName: string;
  variantLabel: string;
  sku: string;
  metal: string;
  purity: string;
  weight: string;
  price: number | null;
  stock: number | null;
  status: string;
  image: string;
}

export const variantKey = (item: { productId: number; variantId: number }) =>
  `${item.productId}/${item.variantId}`;

export function fromCampaignVariantViews(views: CampaignVariantView[]): CatalogueVariantChoice[] {
  return views.map(v => ({
    productId: v.productId,
    variantId: v.variantId,
    categoryName: v.categoryName ?? '',
    subCategoryName: v.subCategoryName ?? '',
    productName: v.productName,
    variantLabel: v.variantLabel ?? (v.weightGrams ? `${v.weightGrams}g` : v.sku),
    sku: v.sku,
    metal: v.metal ?? '',
    purity: v.purity ?? '',
    weight: v.weightGrams != null ? String(v.weightGrams) : '',
    price: null,
    stock: v.availableStock ?? null,
    status: !v.active || v.productStatus === 'INACTIVE' ? 'INACTIVE' : v.variantStatus ?? 'ACTIVE',
    image: v.productImages?.[0]?.url ? resolveS3ImageUrl(v.productImages[0].url) : '',
  }));
}

export function isCampaignEditable(config?: Pick<CampaignConfiguration, 'status' | 'rulesLockedAt' | 'version'> | null) {
  if (!config) return false;
  return (
    config.status === 'INACTIVE' &&
    !config.rulesLockedAt &&
    Number.isSafeInteger(config.version) &&
    config.version >= 0
  );
}
