import { API_BASE_URL } from "../Config";

export const LOGIN_TYPE_STORAGE_KEY = "oxygold:loginType";

export interface CategoryWithProductsProduct {
  id: number;
  name: string;
  description?: string | null;
  image?: string | null;
  price?: number | null;
  status?: string | null;
  variants?: unknown[];
  listVariantResponse?: unknown[];
  productVariants?: unknown[];
  variantResponses?: unknown[];
  weight?: number | string | null;
  mrp?: number | string | null;
  size?: string | null;
  purity?: string | null;
}

export interface CategoryWithProductsItem {
  id: number;
  name: string;
  status?: string | null;
  products?: CategoryWithProductsProduct[];
}

export function saveTestLoginTypeFromSearch(search: string): boolean {
  try {
    const typeParam = new URLSearchParams(search).get("type")?.trim().toLowerCase();
    if (typeParam === "test") {
      sessionStorage.setItem(LOGIN_TYPE_STORAGE_KEY, "test");
      window.dispatchEvent(new Event("loginTypeChanged"));
      return true;
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

export function isTestSessionEnabled(): boolean {
  try {
    return sessionStorage.getItem(LOGIN_TYPE_STORAGE_KEY)?.trim().toLowerCase() === "test";
  } catch {
    return false;
  }
}

export function isTestingCategoryName(name?: string | null): boolean {
  return (name ?? "").trim().toLowerCase() === "testing";
}

export async function fetchCategoriesWithProducts(): Promise<CategoryWithProductsItem[]> {
  const response = await fetch(
    `${API_BASE_URL}/oxygold-api/admin/categories/categories-with-products`,
    {
      method: "GET",
      headers: { Accept: "application/json" },
    },
  );
  if (!response.ok) {
    throw new Error(`Failed to load categories with products (${response.status})`);
  }
  const data = await response.json();
  return Array.isArray(data) ? (data as CategoryWithProductsItem[]) : [];
}
