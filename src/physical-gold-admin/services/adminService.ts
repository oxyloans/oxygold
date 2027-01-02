import { API_BASE_URL } from "../../Config";
import { resolveProductImageSet } from "../../PhysicalGold/physicalGoldData";

let BASE_URL = API_BASE_URL + "/oxygold-api";

export const ADMIN_SESSION_EXPIRED_EVENT = "oxygold:admin-session-expired";

const readAdminSession = (): any | null => {
  try {
    const stored = localStorage.getItem("admin");
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
};

export const clearAdminSession = () => {
  try {
    localStorage.removeItem("admin");
  } catch {
    // Storage may be unavailable.
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ADMIN_SESSION_EXPIRED_EVENT));
  }
};

/**
 * Get current admin access token from localStorage
 */
export const getAdminAuthToken = (): string => {
  const adminData = readAdminSession();
  if (!adminData) return "";
  return (
    adminData.data?.accessToken ||
    adminData.accessToken ||
    adminData.token ||
    adminData.result?.accessToken ||
    ""
  );
};

/**
 * Get current admin refresh token from localStorage
 */
export const getAdminRefreshToken = (): string => {
  const adminData = readAdminSession();
  if (!adminData) return "";
  return (
    adminData.data?.refreshToken ||
    adminData.refreshToken ||
    adminData.result?.refreshToken ||
    ""
  );
};

/**
 * Update admin tokens in localStorage
 */
const updateAdminStoredTokens = (accessToken: string, refreshToken: string) => {
  const adminData = readAdminSession();
  if (!adminData) return;
  if (adminData.data && typeof adminData.data === "object") {
    adminData.data.accessToken = accessToken;
    if (refreshToken) adminData.data.refreshToken = refreshToken;
  }
  adminData.token = accessToken;
  adminData.accessToken = accessToken;
  if (refreshToken) {
    adminData.refreshToken = refreshToken;
  }
  localStorage.setItem("admin", JSON.stringify(adminData));
};

let adminRefreshInFlight: Promise<string> | null = null;

/**
 * API to refresh admin access token (single-flight to avoid refresh token rotation races)
 */
export const refreshAdminAccessToken = async (): Promise<string> => {
  if (adminRefreshInFlight) {
    return adminRefreshInFlight;
  }

  adminRefreshInFlight = (async () => {
    const rt = getAdminRefreshToken();
    if (!rt) {
      throw new Error("Your admin session has expired. Please sign in again.");
    }

    const response = await fetch(`${BASE_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: rt }),
    });

    const data = await response.json().catch(() => null);
    const nextAccessToken = data?.data?.accessToken || "";
    const nextRefreshToken = data?.data?.refreshToken || "";
    if (response.ok && data?.success && nextAccessToken) {
      updateAdminStoredTokens(nextAccessToken, nextRefreshToken);
      return nextAccessToken;
    }
    throw new Error(
      data?.message || "Your admin session has expired. Please sign in again.",
    );
  })().finally(() => {
    adminRefreshInFlight = null;
  });

  return adminRefreshInFlight;
};

/**
 * Authenticated fetch wrapper for admin
 */
const adminAuthenticatedFetch = async (
  url: string,
  options: RequestInit = {},
): Promise<Response> => {
  let token = getAdminAuthToken();

  if (!token) {
    if (getAdminRefreshToken()) {
      try {
        token = await refreshAdminAccessToken();
      } catch {
        clearAdminSession();
        throw new Error("Your admin session has expired. Please sign in again.");
      }
    } else {
      clearAdminSession();
      throw new Error("Your admin session has expired. Please sign in again.");
    }
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
    Authorization: `Bearer ${token}`,
  };

  let response = await fetch(url, { ...options, headers });

  if (response.status === 401) {
    const latestToken = getAdminAuthToken();
    if (latestToken && latestToken !== token) {
      headers["Authorization"] = `Bearer ${latestToken}`;
      response = await fetch(url, { ...options, headers });
    } else if (getAdminRefreshToken()) {
      try {
        const newToken = await refreshAdminAccessToken();
        headers["Authorization"] = `Bearer ${newToken}`;
        response = await fetch(url, { ...options, headers });
      } catch (error) {
        console.error("Admin token refresh failed:", error);
        clearAdminSession();
        throw new Error("Your admin session has expired. Please sign in again.");
      }
    } else {
      clearAdminSession();
      throw new Error("Your admin session has expired. Please sign in again.");
    }
  }

  return response;
};

/**
 * Helper to process API error response and extract detailed validation messages
 */
const parseApiError = async (
  responseOrError: Response | any,
  defaultMessage: string,
) => {
  let err: any;
  if (typeof Response !== "undefined" && responseOrError instanceof Response) {
    err = await responseOrError.json().catch(() => null);
  } else {
    err = responseOrError;
  }

  const validationErrors =
    err?.data?.validationErrors || err?.validationErrors || undefined;

  let message = err?.message;

  if (validationErrors && typeof validationErrors === "object") {
    const errorList = Object.values(validationErrors).filter(Boolean);
    if (errorList.length > 0) {
      // Instead of generic "Validation failed", show the actual validation error(s)
      message = errorList.join(", ");
    }
  }

  if (!message || message === "Validation failed") {
    message = defaultMessage;
  }

  const error: any = new Error(message);
  error.data = err?.data;
  error.validationErrors = validationErrors;
  throw error;
};

export interface DeliveryPricingConfiguration {
  id: number | null;
  freeDeliveryThreshold: number | null;
  warehouseLatitude: number | null;
  warehouseLongitude: number | null;
  enabled: boolean;
  updatedAt: string | null;
}

export interface DeliveryPricingPayload {
  freeDeliveryThreshold: number;
  warehouseLatitude: number;
  warehouseLongitude: number;
  enabled: boolean;
}

export interface DeliveryPricingSlab {
  id: number;
  minKm: number;
  maxKm: number;
  fee: number;
  active: boolean;
}

export type DeliveryPricingSlabPayload = Omit<DeliveryPricingSlab, "id">;

const normalizeDeliveryPricing = (item: any): DeliveryPricingConfiguration => ({
  id: item?.id !== null && item?.id !== undefined ? Number(item.id) : null,
  freeDeliveryThreshold:
    item?.freeDeliveryThreshold !== null &&
    item?.freeDeliveryThreshold !== undefined
      ? Number(item.freeDeliveryThreshold)
      : null,
  warehouseLatitude:
    item?.warehouseLatitude !== null && item?.warehouseLatitude !== undefined
      ? Number(item.warehouseLatitude)
      : null,
  warehouseLongitude:
    item?.warehouseLongitude !== null && item?.warehouseLongitude !== undefined
      ? Number(item.warehouseLongitude)
      : null,
  enabled: Boolean(item?.enabled),
  updatedAt: item?.updatedAt ?? null,
});

const normalizeDeliveryPricingSlab = (item: any): DeliveryPricingSlab => ({
  id: Number(item?.id),
  minKm: Number(item?.minKm),
  maxKm: Number(item?.maxKm),
  fee: Number(item?.fee),
  active: Boolean(item?.active),
});

const parseDeliveryPricingResponse = async (
  response: Response,
  result: any,
  defaultMessage: string,
) => {
  if (!response.ok || result?.success === false) {
    await parseApiError(result || response, defaultMessage);
  }
  return result?.data ?? result;
};

const parseDeliveryPricingSlabResponse = async (
  response: Response,
  defaultMessage: string,
): Promise<DeliveryPricingSlab> => {
  const result = await response.json().catch(() => null);
  const item = await parseDeliveryPricingResponse(
    response,
    result,
    defaultMessage,
  );
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    throw new Error(defaultMessage);
  }
  return normalizeDeliveryPricingSlab(item);
};

export const fetchDeliveryPricing =
  async (): Promise<DeliveryPricingConfiguration> => {
    const response = await adminAuthenticatedFetch(
      `${BASE_URL}/admin/delivery-pricing`,
      { method: "GET", headers: { Accept: "*/*" } },
    );
    const result = await response.json().catch(() => null);
    const item = await parseDeliveryPricingResponse(
      response,
      result,
      "Unable to load delivery pricing.",
    );
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("Unable to load delivery pricing.");
    }
    return normalizeDeliveryPricing(item);
  };

export const updateDeliveryPricing = async (
  configuration: DeliveryPricingPayload,
): Promise<DeliveryPricingConfiguration> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/delivery-pricing`,
    {
      method: "PUT",
      headers: { Accept: "*/*" },
      body: JSON.stringify(configuration),
    },
  );
  const result = await response.json().catch(() => null);
  const item = await parseDeliveryPricingResponse(
    response,
    result,
    "Unable to update delivery pricing.",
  );
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    throw new Error("Unable to update delivery pricing.");
  }
  return normalizeDeliveryPricing(item);
};

export const fetchDeliveryPricingSlabs = async (): Promise<
  DeliveryPricingSlab[]
> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/delivery-pricing/slabs`,
    { method: "GET", headers: { Accept: "*/*" } },
  );
  const result = await response.json().catch(() => null);
  const list = await parseDeliveryPricingResponse(
    response,
    result,
    "Unable to load delivery pricing slabs.",
  );
  if (!Array.isArray(list)) {
    throw new Error("Unable to load delivery pricing slabs.");
  }
  return list.map(normalizeDeliveryPricingSlab);
};

export const createDeliveryPricingSlab = async (
  payload: DeliveryPricingSlabPayload,
): Promise<DeliveryPricingSlab> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/delivery-pricing/slabs`,
    {
      method: "POST",
      headers: { Accept: "*/*", "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  return parseDeliveryPricingSlabResponse(
    response,
    "Unable to create delivery pricing slab.",
  );
};

export const updateDeliveryPricingSlab = async (
  id: number,
  payload: DeliveryPricingSlabPayload,
): Promise<DeliveryPricingSlab> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/delivery-pricing/slabs/${id}`,
    {
      method: "PUT",
      headers: { Accept: "*/*", "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  return parseDeliveryPricingSlabResponse(
    response,
    "Unable to update delivery pricing slab.",
  );
};

// --- API Functions ---

export const fetchMainCategories = async (status?: "ACTIVE" | "INACTIVE") => {
  const url = status
    ? `${BASE_URL}/admin/categories/category-management/parent-categories?status=${status}`
    : `${BASE_URL}/admin/categories/category-management/parent-categories`;
  const response = await adminAuthenticatedFetch(url);
  if (!response.ok) {
    await parseApiError(response, "Failed to fetch main categories");
  }
  return response.json();
};

export const fetchSubCategories = async (parentId: number | string) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/categories/category-management/sub-categories?parentId=${parentId}`,
  );
  if (!response.ok) {
    await parseApiError(response, "Failed to fetch sub-categories");
  }
  return response.json();
};

export const fetchCategoryImageURL = async (categoryId: number | string) => {
  try {
    const response = await adminAuthenticatedFetch(
      `${BASE_URL}/admin/categories/getImageForProduct?categoryId=${categoryId}`,
    );
    if (!response.ok) return null;
    const data = await response.json();
    return resolveProductImageSet(data.data || null);
  } catch (error) {
    console.error(`Failed to fetch image for category ${categoryId}:`, error);
    return null;
  }
};

export const fetchProductImageURL = async (productId: number | string) => {
  try {
    const response = await adminAuthenticatedFetch(
      `${BASE_URL}/admin/categories/getImageForProduct?productId=${productId}`,
    );
    if (!response.ok) return null;
    const data = await response.json();
    return resolveProductImageSet(data.data || null);
  } catch (error) {
    console.error(`Failed to fetch image for product ${productId}:`, error);
    return null;
  }
};

export const uploadCatalogImage = async (
  file: File,
  params: {
    documentType: string;
    categoryId?: number;
    productId?: number;
    viewType: string;
  },
) => {
  const formData = new FormData();
  formData.append("file", file);

  const token = getAdminAuthToken();

  const queryParams = new URLSearchParams({
    documentType: params.documentType,
    viewType: params.viewType,
  });

  if (params.categoryId)
    queryParams.append("categoryId", params.categoryId.toString());
  if (params.productId)
    queryParams.append("productId", params.productId.toString());

  const response = await fetch(
    `${BASE_URL}/admin/categories/uploadImages?${queryParams.toString()}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`, // ✅ keep this only
      },
      body: formData,
    },
  );

  if (!response.ok) throw new Error("Image upload failed");
  return response.json();
};

export const uploadImage = async (file: File) => {
  const formData = new FormData();
  formData.append("file", file);

  const token = getAdminAuthToken();
  const response = await fetch(
    `${BASE_URL}/auth/upload?documentType=image&userId=9`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    },
  );

  if (!response.ok) throw new Error("Image upload failed");
  return response.json();
};

export const createCategory = async (data: any) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/categories/createCategory`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
  if (!response.ok) {
    await parseApiError(response, "Category name is required");
  }
  return response.json();
};

export const updateCategory = async (data: any) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/categories/updateCategory`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
  if (!response.ok) {
    await parseApiError(response, "Failed to update category");
  }
  return response.json();
};

// --- Products API ---

export interface CreateProductPayload {
  name: string;
  description?: string;
  productType?: string;
  gstPercentage?: number;
  makingPercentage?: number;
  discountPercentage?: number;
  status?: string;
  categoryId?: number | string;
  basePriceDiscountType?: "PERCENTAGE" | "FIXED";
  basePriceDiscountValue?: number;
  basePriceDiscountStart?: string;
  basePriceDiscountEnd?: string;
  [key: string]: any;
}

export const getAllProducts = async (categoryId: number | string) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/products/getAllProduct?categoryId=${categoryId}`,
  );
  if (!response.ok) {
    await parseApiError(response, "Failed to fetch products");
  }
  return response.json();
};

export const createProduct = async (data: CreateProductPayload | any) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/products/createProduct`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
  if (!response.ok) {
    await parseApiError(response, "Failed to create product");
  }
  return response.json();
};

export const updateProduct = async (
  productId: number | string,
  data: CreateProductPayload | any,
) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/products/updateProduct/${productId}`,
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
  );
  if (!response.ok) {
    await parseApiError(response, "Failed to update product");
  }
  return response.json();
};

export const updateProductStatus = async (
  productId: number | string,
  data: any,
) => {
  const payload = {
    status: data,
  };
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/products/updateProduct/${productId}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
  if (!response.ok) {
    await parseApiError(response, "Failed to update product status");
  }
  return response.json();
};

export const updateCategoryStatus = async (
  categoryId: number | string,
  status: string,
) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/categories/status?categoryId=${categoryId}&status=${status}`,
    {
      method: "PATCH",
    },
  );
  if (!response.ok) {
    await parseApiError(response, "Failed to update category status");
  }
  return response.json();
};

// --- Product Variants API ---

export const getAllVariants = async (productId: number | string) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/productvariants/getVariantByProduct?productId=${productId}`,
  );
  if (response.status === 404) {
    return [];
  }
  if (!response.ok) {
    await parseApiError(response, "Failed to fetch variants");
  }
  return response.json();
};

export const addVariant = async (productId: number | string, data: any) => {
  const { sku, size, purity, weight, mrp } = data;
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/productvariants/addVariant/${productId}`,
    {
      method: "POST",
      body: JSON.stringify({ sku, size, purity, weight, mrp }),
    },
  );
  if (!response.ok) {
    await parseApiError(response, "Failed to add variant");
  }
  return response.json();
};

export const updateVariantStatus = async (
  variantId: number | string,
  status: string,
) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/productvariants/${variantId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    },
  );
  if (!response.ok) {
    await parseApiError(response, "Failed to update status");
  }
  return response.json();
};

export const updateVariantQuantity = async (
  variantId: number | string,
  stockQuantity: number,
) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/productvariants/${variantId}/quantity`,
    {
      method: "PATCH",
      body: JSON.stringify({ stockQuantity }),
    },
  );
  if (!response.ok) {
    await parseApiError(response, "Failed to update quantity");
  }
  return response.json();
};

export const updateVariantPrice = async (
  variantId: number | string,
  price: number,
  mrp: number,
) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/productvariants/${variantId}/price`,
    {
      method: "PATCH",
      body: JSON.stringify({ price, mrp }),
    },
  );
  if (!response.ok) {
    await parseApiError(response, "Failed to update price");
  }
  return response.json();
};

export const adminLogin = async (
  email: string,
  password: string,
  loginRole: "ADMIN" | "CAMPAIGN" = "ADMIN",
) => {
  const response = await fetch(`${BASE_URL}/auth/adminLogin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, loginRole }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || data?.error || "Login failed");
  }
  return data;
};

export const loginOrRegister = async (params: any) => {
  const response = await fetch(`${BASE_URL}/auth/userLoginOrRegister`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || data?.error || "Authentication failed");
  }
  return data;
};

export const createRole = async (role: string) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/auth/createRole`,
    {
      method: "POST",
      body: JSON.stringify({ role }),
    },
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || data?.error || "Failed to create role");
  }
  return data;
};

export const isAdminLoggedIn = (): boolean => {
  const adminData = readAdminSession();
  if (!adminData) return false;
  return Boolean(
    adminData.isLoggedIn &&
      adminData.role !== "CAMPAIGN" &&
      getAdminAuthToken(),
  );
};

// -- Logout Api --

export const logout = async () => {
  const refreshToken = getAdminRefreshToken();
  const response = await adminAuthenticatedFetch(`${BASE_URL}/auth/logout`, {
    method: "POST",
    body: JSON.stringify({ refreshToken }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || data?.error || "Failed to logout");
  }
  return data;
};

// -- Orders Api --

export interface OrderItem {
  price: number;
  productId?: number;
  quantity: number;
  subtotal?: number;
  productName?: string;
  category?: string;
  variant?: string;
  rating?: number;
  reviewTitle?: string;
  reviewText?: string;
  reviewed?: boolean;
  canReview?: boolean;
  canEditReview?: boolean;
  orderItemId?: number;
}

export interface OrderDetailsSection {
  orderId: number;
  orderNumber: string;
  createdAt: string;
  orderStatus: string;
  totalItems: number;
}

export interface UserDetailsSection {
  userId: number;
  userName: string;
  userEmail: string;
  phoneNumber: string;
}

export interface DeliveryDetailsSection {
  collectionType?: string | null;
  delivery?: DeliveryTracking | null;
  flatNo?: string | null;
  address?: string | null;
  landMark?: string | null;
  state?: string | null;
  pinCode?: string | null;
  longitude?: string | number | null;
  latitude?: string | number | null;
  deliveryId?: number | null;
  trackingNumber?: string | null;
  deliveryStatus?: string | null;
  deliveryBoyName?: string | null;
  deliveryBoyPhone?: string | null;
  acceptedAt?: string | null;
  assignedAt?: string | null;
  pickedUpAt?: string | null;
  outForDeliveryAt?: string | null;
  deliveredAt?: string | null;
  expectedDeliveryTime?: string | null;
}

export interface PaymentDetailsSection {
  paymentStatus: string;
  paymentMode: string;
  paymentModeDisplay?: string | null;
  paymentMethod?: string | null;
  paymentSessionId?: string | null;
  txnId?: string | null;
  paymentExpiry?: string | null;
  gatewayEnvironment?: string | null;
}

export interface PricingDetailsSection {
  totalAmount: number;
  totalMakingCharges?: number;
  totalHandlingCharges?: number;
  totalAmountWithoutGst?: number;
  totalGstAmount?: number;
  totalDiscountAmount?: number;
  deliveryFee?: number | null;
  deliveryDistanceKm?: number | null;
  couponCode?: string | null;
  couponDiscountAmount?: number;
  couponEligibleAmount?: number;
}

export interface AdminOrder {
  orderDetails?: OrderDetailsSection;
  userDetails?: UserDetailsSection;
  deliveryDetails?: DeliveryDetailsSection;
  paymentDetails?: PaymentDetailsSection;
  pricingDetails?: PricingDetailsSection;
  id?: number;
  orderId?: number;
  orderNumber: string;
  orderStatus: string;
  paymentExpiry?: string;
  paymentMode: string;
  paymentMethod?: string | null;
  paymentModeDisplay?: string | null;
  paymentSessionId?: string | null;
  totalMakingCharges?: number;
  totalHandlingCharges?: number;
  totalAmountWithoutGst?: number;
  totalGstAmount?: number;
  totalDiscountAmount?: number;
  deliveryFee?: number;
  deliveryDistanceKm?: number;
  couponCode?: string | null;
  couponDiscountAmount?: number | null;
  couponEligibleAmount?: number | null;
  gatewayEnvironment?: string | null;
  acceptedAt?: string | null;
  assignedAt?: string | null;
  pickedUpAt?: string | null;
  outForDeliveryAt?: string | null;
  deliveredAt?: string | null;
  paymentStatus: string;
  phoneNumber?: string;
  totalAmount: number;
  totalItems: number;
  txnId?: string | null;
  userEmail?: string | null;
  userId?: number;
  userName?: string | null;
  createdAt?: string;
  flatNo?: string | null;
  address?: string | null;
  landMark?: string | null;
  state?: string | null;
  pinCode?: string | null;
  longitude?: string | number | null;
  latitude?: string | number | null;
  deliveryId?: number | null;
  trackingNumber?: string | null;
  deliveryStatus?: string | null;
  deliveryBoyName?: string | null;
  deliveryBoyPhone?: string | null;
  items: OrderItem[];
  delivery?: DeliveryTracking | null;
}

export interface PaginatedOrders {
  content: AdminOrder[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export interface DayScoreCard {
  date: string;
  totalOrders: number;
  totalRevenue: number;
  averageOrderValue: number;
  successOrders: number;
  pendingOrders: number;
  failedOrders: number;
  deliveredOrders: number | null;
  newOrders: number | null;
  cashfreeRevenue: number | null;
  codRevenue: number | null;
  walletRevenue: number | null;
}

export interface PaymentModeSummaryItem {
  paymentMode: string;
  totalOrders: number;
  totalRevenue: number;
}

export interface PaymentModeSummary {
  cashfreeOrders: number;
  cashfreeRevenue: number;
  codOrders: number;
  codRevenue: number;
  allModes: PaymentModeSummaryItem[];
}

export const normalizeAdminOrder = (raw: any): AdminOrder => {
  if (!raw) return raw;
  const od = raw.orderDetails || {};
  const ud = raw.userDetails || {};
  const dd = raw.deliveryDetails || {};
  const pd = raw.paymentDetails || {};
  const prd = raw.pricingDetails || {};

  const orderId = Number(od.orderId ?? raw.orderId ?? raw.id ?? 0);
  const orderNumber = String(od.orderNumber ?? raw.orderNumber ?? "");
  const createdAt = od.createdAt ?? raw.createdAt ?? "";
  const orderStatus = od.orderStatus ?? raw.orderStatus ?? "CREATED";
  const totalItems = Number(
    od.totalItems ?? raw.totalItems ?? (raw.items ? raw.items.length : 0),
  );

  const userId = ud.userId ?? raw.userId;
  const userName = ud.userName ?? raw.userName ?? "";
  const userEmail = ud.userEmail ?? raw.userEmail ?? "";
  const phoneNumber = ud.phoneNumber ?? raw.phoneNumber ?? "";

  const flatNo = dd.flatNo ?? raw.flatNo ?? null;
  const address = dd.address ?? raw.address ?? null;
  const landMark = dd.landMark ?? raw.landMark ?? null;
  const state = dd.state ?? raw.state ?? null;
  const pinCode = dd.pinCode ?? raw.pinCode ?? null;
  const longitude = dd.longitude ?? raw.longitude ?? null;
  const latitude = dd.latitude ?? raw.latitude ?? null;
  const deliveryId = dd.deliveryId ?? raw.deliveryId ?? null;
  const trackingNumber = dd.trackingNumber ?? raw.trackingNumber ?? null;
  const deliveryStatus = dd.deliveryStatus ?? raw.deliveryStatus ?? null;
  const deliveryBoyName = dd.deliveryBoyName ?? raw.deliveryBoyName ?? null;
  const deliveryBoyPhone = dd.deliveryBoyPhone ?? raw.deliveryBoyPhone ?? null;
  const acceptedAt = dd.acceptedAt ?? raw.acceptedAt ?? null;
  const assignedAt = dd.assignedAt ?? raw.assignedAt ?? null;
  const pickedUpAt = dd.pickedUpAt ?? raw.pickedUpAt ?? null;
  const outForDeliveryAt = dd.outForDeliveryAt ?? raw.outForDeliveryAt ?? null;
  const deliveredAt = dd.deliveredAt ?? raw.deliveredAt ?? null;
  const expectedDeliveryTime =
    dd.expectedDeliveryTime ??
    raw.expectedDeliveryTime ??
    raw.delivery?.expectedDeliveryTime ??
    null;
  const delivery = dd.delivery ?? raw.delivery ?? null;

  const paymentStatus = pd.paymentStatus ?? raw.paymentStatus ?? "PENDING";
  const paymentMode = pd.paymentMode ?? raw.paymentMode ?? "";
  const paymentModeDisplay =
    pd.paymentModeDisplay ?? raw.paymentModeDisplay ?? "";
  const paymentMethod = pd.paymentMethod ?? raw.paymentMethod ?? null;
  const paymentSessionId = pd.paymentSessionId ?? raw.paymentSessionId ?? null;
  const txnId = pd.txnId ?? raw.txnId ?? null;
  const paymentExpiry = pd.paymentExpiry ?? raw.paymentExpiry ?? null;
  const gatewayEnvironment =
    pd.gatewayEnvironment ?? raw.gatewayEnvironment ?? null;

  const totalAmount = Number(prd.totalAmount ?? raw.totalAmount ?? 0);
  const totalMakingCharges = Number(
    prd.totalMakingCharges ?? raw.totalMakingCharges ?? 0,
  );
  const totalHandlingCharges = Number(
    prd.totalHandlingCharges ?? raw.totalHandlingCharges ?? 0,
  );
  const totalAmountWithoutGst = Number(
    prd.totalAmountWithoutGst ?? raw.totalAmountWithoutGst ?? 0,
  );
  const totalGstAmount = Number(
    prd.totalGstAmount ?? raw.totalGstAmount ?? 0,
  );
  const totalDiscountAmount = Number(
    prd.totalDiscountAmount ?? raw.totalDiscountAmount ?? 0,
  );
  const deliveryFee =
    prd.deliveryFee != null
      ? Number(prd.deliveryFee)
      : raw.deliveryFee != null
        ? Number(raw.deliveryFee)
        : null;
  const deliveryDistanceKm =
    prd.deliveryDistanceKm != null
      ? Number(prd.deliveryDistanceKm)
      : raw.deliveryDistanceKm != null
        ? Number(raw.deliveryDistanceKm)
        : null;
  const couponCode = prd.couponCode ?? raw.couponCode ?? null;
  const couponDiscountAmount = Number(
    prd.couponDiscountAmount ?? raw.couponDiscountAmount ?? 0,
  );
  const couponEligibleAmount = Number(
    prd.couponEligibleAmount ?? raw.couponEligibleAmount ?? 0,
  );

  return {
    ...raw,
    orderDetails: {
      orderId,
      orderNumber,
      createdAt,
      orderStatus,
      totalItems,
      ...raw.orderDetails,
    },
    userDetails: {
      userId: userId ?? 0,
      userName,
      userEmail,
      phoneNumber,
      ...raw.userDetails,
    },
    deliveryDetails: {
      delivery,
      flatNo,
      address,
      landMark,
      state,
      pinCode,
      longitude,
      latitude,
      deliveryId,
      trackingNumber,
      deliveryStatus,
      deliveryBoyName,
      deliveryBoyPhone,
      acceptedAt,
      assignedAt,
      pickedUpAt,
      outForDeliveryAt,
      deliveredAt,
      expectedDeliveryTime,
      ...raw.deliveryDetails,
    },
    paymentDetails: {
      paymentStatus,
      paymentMode,
      paymentModeDisplay,
      paymentMethod,
      paymentSessionId,
      txnId,
      paymentExpiry,
      gatewayEnvironment,
      ...raw.paymentDetails,
    },
    pricingDetails: {
      totalAmount,
      totalMakingCharges,
      totalHandlingCharges,
      totalAmountWithoutGst,
      totalGstAmount,
      totalDiscountAmount,
      deliveryFee,
      deliveryDistanceKm,
      couponCode,
      couponDiscountAmount,
      couponEligibleAmount,
      ...raw.pricingDetails,
    },
    id: orderId,
    orderId,
    orderNumber,
    createdAt,
    orderStatus,
    totalItems,
    userId,
    userName,
    userEmail,
    phoneNumber,
    delivery,
    flatNo,
    address,
    landMark,
    state,
    pinCode,
    longitude,
    latitude,
    deliveryId,
    trackingNumber,
    deliveryStatus,
    deliveryBoyName,
    deliveryBoyPhone,
    acceptedAt,
    assignedAt,
    pickedUpAt,
    outForDeliveryAt,
    deliveredAt,
    expectedDeliveryTime,
    paymentStatus,
    paymentMode,
    paymentModeDisplay,
    paymentMethod,
    paymentSessionId,
    txnId,
    paymentExpiry,
    gatewayEnvironment,
    totalAmount,
    totalMakingCharges,
    totalHandlingCharges,
    totalAmountWithoutGst,
    totalGstAmount,
    totalDiscountAmount,
    deliveryFee,
    deliveryDistanceKm,
    couponCode,
    couponDiscountAmount,
    couponEligibleAmount,
    items: raw.items || [],
  };
};

export const normalizePaginatedOrders = (data: any): PaginatedOrders => {
  const pageData = data?.data ?? data ?? {};
  const rawList = Array.isArray(pageData)
    ? pageData
    : Array.isArray(pageData.content)
      ? pageData.content
      : [];
  const normalizedContent = rawList.map(normalizeAdminOrder);

  return {
    content: normalizedContent,
    totalElements: pageData.totalElements ?? normalizedContent.length,
    totalPages: pageData.totalPages ?? (normalizedContent.length > 0 ? 1 : 0),
    number: pageData.number ?? pageData.pageable?.pageNumber ?? 0,
    size:
      pageData.size ?? pageData.pageable?.pageSize ?? normalizedContent.length,
    first: pageData.first ?? true,
    last: pageData.last ?? true,
    empty: pageData.empty ?? normalizedContent.length === 0,
  };
};

export const fetchTodayOrders = async (
  page = 0,
  size = 10,
): Promise<PaginatedOrders> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/order/today?page=${page}&size=${size}`,
    {
      headers: {
        Accept: "*/*",
      },
    },
  );
  if (!response.ok) throw new Error("Failed to fetch today's orders");
  const data = await response.json();
  return normalizePaginatedOrders(data);
};

export const fetchActiveOrders = async (
  page = 0,
  size = 10,
  fromDate?: string,
  toDate?: string,
): Promise<PaginatedOrders> => {
  const params = new URLSearchParams({
    page: String(page),
    size: String(size),
  });
  if (fromDate?.trim()) params.append("fromDate", fromDate.trim());
  if (toDate?.trim()) params.append("toDate", toDate.trim());

  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/order/active-orders?${params.toString()}`,
    {
      headers: {
        Accept: "*/*",
      },
    },
  );
  if (!response.ok) throw new Error("Failed to fetch active orders");
  const activeOrderJson = await response.json();
  return normalizePaginatedOrders(activeOrderJson);
};

export const fetchAssignedOrders = async (
  page = 0,
  size = 10,
): Promise<PaginatedOrders> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/order/orders/by-status?status=ASSIGNED&page=${page}&size=${size}`,
    {
      headers: {
        Accept: "*/*",
      },
    },
  );
  if (!response.ok) {
    throw new Error(`Failed to fetch assigned orders (${response.status})`);
  }
  const assignedJson = await response.json();
  return normalizePaginatedOrders(assignedJson);
  {
  }
  const result = await response.json();
  return result?.data ? result.data : result;
};

export const fetchOrdersByStatus = async (
  status = "ASSIGNED",
  page = 0,
  size = 10,
): Promise<PaginatedOrders> => {
  const statusParam =
    status && status !== "ALL" ? `status=${encodeURIComponent(status)}&` : "";
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/order/orders/by-status?${statusParam}page=${page}&size=${size}`,
    {
      headers: {
        Accept: "*/*",
      },
    },
  );
  if (!response.ok) {
    throw new Error(`Failed to fetch orders by status (${response.status})`);
  }
  const byStatusJson = await response.json();
  return normalizePaginatedOrders(byStatusJson);
  {
  }
  const result = await response.json();
  return result?.data ? result.data : result;
};

const readAdminApiData = async <T>(response: Response): Promise<T> => {
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.success === false)
    throw new Error(result?.message || `Request failed (${response.status})`);
  return result?.data as T;
};

export interface AdminReviewMedia {
  id: number;
  mediaType: "IMAGE" | "VIDEO";
  mediaUrl: string;
  displayOrder: number;
}
export interface AdminReview {
  id: number;
  productId: number;
  productName: string;
  userId: number;
  userFullName: string;
  userEmail?: string;
  orderId?: number;
  orderItemId?: number;
  rating: number;
  title: string;
  reviewText: string;
  verifiedPurchase: boolean;
  moderationStatus: "PENDING" | "APPROVED" | "REJECTED";
  helpfulCount: number;
  notHelpfulCount: number;
  media: AdminReviewMedia[];
  createdAt: string;
  updatedAt: string;
}
export interface AdminReviewPage {
  content: AdminReview[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}
export interface ProductRatingSummary {
  productId: number;
  averageRating: number;
  totalRatings: number;
  oneStarCount: number;
  twoStarCount: number;
  threeStarCount: number;
  fourStarCount: number;
  fiveStarCount: number;
  oneStarPercentage: number;
  twoStarPercentage: number;
  threeStarPercentage: number;
  fourStarPercentage: number;
  fiveStarPercentage: number;
}

export const adminFetchReviews = async (page = 0, size = 20) =>
  readAdminApiData<AdminReviewPage>(
    await adminAuthenticatedFetch(
      `${BASE_URL}/ratings/admin/reviews?page=${Math.max(0, page)}&size=${Math.min(100, Math.max(1, size))}`,
    ),
  );
export const adminApproveReview = async (reviewId: number) =>
  readAdminApiData<AdminReview>(
    await adminAuthenticatedFetch(
      `${BASE_URL}/ratings/admin/reviews/${reviewId}/approve`,
      { method: "POST", body: "" },
    ),
  );
export const adminRejectReview = async (reviewId: number, reason: string) => {
  const cleanReason = reason.trim();
  if (cleanReason.length < 3 || cleanReason.length > 500)
    throw new Error("Rejection reason must be between 3 and 500 characters.");
  return readAdminApiData<AdminReview>(
    await adminAuthenticatedFetch(
      `${BASE_URL}/ratings/admin/reviews/${reviewId}/reject`,
      { method: "POST", body: JSON.stringify({ reason: cleanReason }) },
    ),
  );
};
export const adminDeleteReview = async (reviewId: number) =>
  readAdminApiData<null>(
    await adminAuthenticatedFetch(
      `${BASE_URL}/ratings/admin/reviews/${reviewId}`,
      { method: "DELETE" },
    ),
  );
export const adminFetchProductReviews = async (
  productId: number,
  params: {
    rating?: number;
    verifiedPurchase?: boolean;
    search?: string;
    page?: number;
    size?: number;
  } = {},
) => {
  const query = new URLSearchParams({
    page: String(params.page || 0),
    size: String(params.size || 20),
  });
  if (params.rating) query.set("rating", String(params.rating));
  if (params.verifiedPurchase !== undefined)
    query.set("verifiedPurchase", String(params.verifiedPurchase));
  if (params.search?.trim()) query.set("search", params.search.trim());
  return readAdminApiData<AdminReviewPage>(
    await adminAuthenticatedFetch(
      `${BASE_URL}/ratings/admin/reviews/products/${productId}/reviews?${query}`,
    ),
  );
};
export const adminFetchProductRatingSummary = async (productId: number) =>
  readAdminApiData<ProductRatingSummary>(
    await adminAuthenticatedFetch(
      `${BASE_URL}/ratings/admin/reviews/products/${productId}/rating-summary`,
    ),
  );

export interface AdminWalletUtrDetail {
  id?: number;
  userId?: number;
  userName?: string;
  userEmail?: string;
  mobileNumber?: string;
  utrNumber?: string;
  transactionAmount?: number;
  transactionDate?: string;
  documentId?: number;
  documentPath?: string;
  documentUrl?: string;
  transactionSlipUrl?: string;
  walletStatus?: string;
  status?: string;
  approvedBy?: string;
  comments?: string;
  transactionType?: string | null;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export const adminGetAllWalletUtrDetails = async (): Promise<AdminWalletUtrDetail[]> => {
  const response = await adminAuthenticatedFetch(`${BASE_URL}/wallet/getAllUtrDetails`);
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.success === false) {
    throw new Error(result?.message || `Request failed (${response.status})`);
  }
  const data = result?.data ?? result;
  const rows = data?.content ?? data?.data ?? data;
  return Array.isArray(rows) ? rows : rows ? [rows] : [];
};

export interface AdminWalletUtrStatusPayload {
  walletStatus: "APPROVED" | "REJECTED";
  approvedBy: string;
  comments?: string;
  utrNumber: string;
}

export const adminUpdateWalletUtrStatus = async (
  payload: AdminWalletUtrStatusPayload,
) =>
  readAdminApiData<AdminWalletUtrDetail>(
    await adminAuthenticatedFetch(`${BASE_URL}/wallet/utrApprovedAndRejectedByAdmin`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  );

export const fetchDayScoreCard = async (
  date: string,
): Promise<DayScoreCard> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/order/dashboard/day-score-card?date=${encodeURIComponent(date)}`,
  );
  if (!response.ok) throw new Error("Failed to fetch day score card");
  return response.json();
};

export const fetchPaymentModeSummary = async (
  startDate: string,
  endDate: string,
): Promise<PaymentModeSummary> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/order/orders/payment-mode-summary?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
  );
  if (!response.ok) throw new Error("Failed to fetch payment mode summary");
  const data = await response.json();
  return data.data;
};

export const getAllOrders = async (): Promise<AdminOrder[]> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/order/getAllOrders`,
  );
  if (!response.ok) throw new Error("Failed to fetch all orders");
  const data = await response.json();
  return (data.data || []).map(normalizeAdminOrder);
};

// -- Delivery Management Enums & Types --
export type DeliveryBoyStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED";
export type DeliveryBoyAvailabilityStatus = "AVAILABLE" | "BUSY" | "OFFLINE";

export interface DeliveryBoy {
  id: number;
  status: DeliveryBoyStatus;
  availabilityStatus?: DeliveryBoyAvailabilityStatus;
  firstName: string;
  lastName: string;
  userId?: number;
  email: string;
  phone: string;
  alternateMobileNumber: string | null;
  vehicleNumber?: string;
  vehicleType?: string;
  totalDeliveries?: number;
  rating?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface DeliveryBoyPayload {
  firstName: string;
  lastName: string;
  phone: string;
  alternateMobileNumber?: string;
  email: string;
  vehicleNumber?: string;
  vehicleType?: string;
}

export interface AssignDeliveryPayload {
  orderId: number;
  orderNumber: string;
  deliveryBoyId: number;
  userId?: number;
  customerName?: string;
  customerPhone?: string;
  deliveryBoyName?: string;
  deliveryBoyPhone?: string;
  otp?: string;
  expectedDeliveryTime?: string;
  deliveryAddress?: string;
  customerLatitude?: number;
  customerLongitude?: number;
  notes?: string;
}

export interface ReassignDeliveryPayload {
  deliveryId: number;
  newDeliveryBoyId: number;
  reason: string;
}

export interface DeliveryTracking {
  deliveryId?: number;
  id?: number;
  trackingNumber?: string;
  orderNumber?: string;
  orderId?: number;
  status?: string;
  currentStatus?: string;
  statusLabel?: string;
  statusDescription?: string;
  deliveryBoy?: {
    id: number;
    firstName: string;
    lastName: string;
    phone: string;
    vehicleNumber?: string;
    vehicleType?: string;
  } | null;
  liveLocation?: {
    latitude: number;
    longitude: number;
    updatedAt: string;
  } | null;
  deliveryBoyName?: string;
  deliveryBoyPhone?: string;
  otp?: string;
  expectedDeliveryTime?: string;
  deliveryAddress?: string;
  assignedAt?: string | null;
  acceptedAt?: string | null;
  pickedUpAt?: string | null;
  outForDeliveryAt?: string | null;
  deliveredAt?: string | null;
  timeline?: Array<{
    status?: string;
    label?: string;
    statusLabel?: string;
    description?: string;
    time?: string;
    timestamp?: string;
    completed?: boolean;
  }>;
}

export interface AdminDeliveryAssignment {
  id: number;
  trackingNumber: string;
  orderNumber: string;
  status: string;
  statusLabel: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  customerLatitude: number | null;
  customerLongitude: number | null;
  notes: string | null;
  assignedAt: string | null;
  acceptedAt: string | null;
  pickedUpAt: string | null;
  outForDeliveryAt: string | null;
}

export interface DeliveryBoyOrder {
  deliveryId: number;
  trackingNumber: string;
  status: string;
  statusLabel?: string;
  orderId: number;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  assignedAt: string | null;
  acceptedAt?: string | null;
  pickedUpAt?: string | null;
  outForDeliveryAt?: string | null;
  deliveredAt?: string | null;
}

export interface DeliveryBoyOrdersPageData {
  content: DeliveryBoyOrder[];
  pageable?: {
    pageNumber: number;
    pageSize: number;
    sort?: any;
    offset?: number;
    paged?: boolean;
    unpaged?: boolean;
  };
  last: boolean;
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  sort?: any;
  first: boolean;
  numberOfElements: number;
  empty: boolean;
}

const readDeliveryResponse = async <T>(
  response: Response,
  fallback: string,
): Promise<T> => {
  const result = await response.json();
  if (!response.ok || result.success === false)
    throw new Error(result.message || fallback);
  return result.data;
};

export const fetchAdminDeliveryBoys = async (): Promise<DeliveryBoy[]> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/delivery/viewAllDeliveryBoys`,
    {
      headers: { Accept: "*/*" },
    },
  );
  return readDeliveryResponse<DeliveryBoy[]>(
    response,
    "Failed to fetch delivery boys",
  );
};

export const createAdminDeliveryBoy = async (
  payload: DeliveryBoyPayload,
): Promise<DeliveryBoy> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/delivery/insertDeliveryBoys`,
    {
      method: "POST",
      headers: { Accept: "*/*", "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  return readDeliveryResponse<DeliveryBoy>(
    response,
    "Failed to insert delivery boy",
  );
};

export const updateAdminDeliveryBoy = async (
  id: number,
  payload: DeliveryBoyPayload,
): Promise<DeliveryBoy> => {
  const response = await adminAuthenticatedFetch(`${BASE_URL}/delivery/${id}`, {
    method: "PUT",
    headers: { Accept: "*/*", "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return readDeliveryResponse<DeliveryBoy>(
    response,
    "Failed to update delivery boy",
  );
};

export const updateAdminDeliveryBoyStatus = async (
  id: number,
  status: DeliveryBoyStatus,
): Promise<DeliveryBoy> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/delivery/${id}/status`,
    {
      method: "PATCH",
      headers: { Accept: "*/*", "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    },
  );
  return readDeliveryResponse<DeliveryBoy>(
    response,
    "Failed to update delivery-boy status",
  );
};

export const assignAdminDelivery = async (payload: AssignDeliveryPayload) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/delivery/assign`,
    {
      method: "POST",
      headers: { Accept: "*/*" },
      body: JSON.stringify(payload),
    },
  );
  return readDeliveryResponse<any>(response, "Failed to assign delivery");
};

export const reassignAdminDelivery = async (
  payload: ReassignDeliveryPayload,
) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/delivery/reassign`,
    {
      method: "POST",
      headers: { Accept: "*/*" },
      body: JSON.stringify(payload),
    },
  );
  return readDeliveryResponse<any>(response, "Failed to reassign delivery");
};

export const trackAdminDelivery = async (
  trackingNumber: string,
  userId: number,
): Promise<DeliveryTracking> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/delivery/track?trackingNumber=${encodeURIComponent(trackingNumber)}`,
    { headers: { Accept: "*/*", "X-User-Id": String(userId) } },
  );
  return readDeliveryResponse<DeliveryTracking>(
    response,
    "Failed to track delivery",
  );
};

export const fetchAdminDeliveryByOrder = async (
  orderId: number,
  userId: number,
): Promise<DeliveryTracking> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/delivery/order/${orderId}`,
    {
      headers: { Accept: "*/*", "X-User-Id": String(userId) },
    },
  );
  return readDeliveryResponse<DeliveryTracking>(
    response,
    "Failed to fetch order delivery",
  );
};

export const fetchAdminAssignedDeliveries = async (
  deliveryBoyId: number,
): Promise<AdminDeliveryAssignment[]> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/delivery/assigned`,
    {
      headers: { Accept: "*/*", "X-DeliveryBoy-Id": String(deliveryBoyId) },
    },
  );
  return readDeliveryResponse<AdminDeliveryAssignment[]>(
    response,
    "Failed to fetch assigned deliveries",
  );
};

export const fetchDeliveryBoyOrders = async (
  deliveryBoyId: number | string,
  status: string = "ASSIGNED",
  page: number = 0,
  size: number = 10,
): Promise<DeliveryBoyOrdersPageData> => {
  let url = `${BASE_URL}/delivery/boy/${deliveryBoyId}/orders?page=${page}&size=${size}`;
  if (status && status !== "ALL") {
    url += `&status=${encodeURIComponent(status)}`;
  }
  const response = await adminAuthenticatedFetch(url, {
    headers: { Accept: "*/*" },
  });
  return readDeliveryResponse<DeliveryBoyOrdersPageData>(
    response,
    "Failed to fetch delivery boy orders",
  );
};


export const fetchUtmSources = async (): Promise<string[]> => {
  const response = await adminAuthenticatedFetch(`${BASE_URL}/auth/utm-sources`);
  const result = await response.json();
  if (!response.ok || !result.success || !Array.isArray(result.data)) {
    throw new Error(result.message || "Failed to load UTM sources");
  }
  return result.data;
};

export const fetchUsersByUtmSource = async (source: string) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/auth/users-by-utm-source?utmSource=${encodeURIComponent(source)}`,
  );
  const result = await response.json();
  if (!response.ok || !result.success || !Array.isArray(result.data)) {
    throw new Error(result.message || "Failed to load registrations for this source");
  }
  return result.data;
};

export const viewAllUsers = async (
  page: number,
  size: number,
  name?: string,
  phoneNumber?: string,
) => {
  let url = `${BASE_URL}/auth/viewAllUsers?page=${page}&size=${size}`;
  if (name) url += `&name=${encodeURIComponent(name)}`;
  if (phoneNumber) url += `&phoneNumber=${encodeURIComponent(phoneNumber)}`;
  const response = await adminAuthenticatedFetch(url);
  if (!response.ok) throw new Error("Failed to fetch users");
  return response.json();
};

export const updateTestUserStatus = async (
  userId: number,
  testUser: boolean,
) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/auth/admin/users/${userId}/test-user`,
    {
      method: "PATCH",
      headers: {
        accept: "*/*",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        testUser,
      }),
    },
  );
  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.message || "Failed to update test user status");
  }
  return response.json();
};

export interface UpdateAdminUserDetailsPayload {
  status?: "ACTIVE" | "INACTIVE";
  email?: string;
  pancard?: string;
  phoneNumber?: string;
  whatsAppNumber?: string;
  alternateNumber?: string;
  mobileNumberVerified?: boolean;
}

export const updateAdminUserDetails = async (
  userId: number,
  payload: UpdateAdminUserDetailsPayload,
) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/auth/admin/users/${userId}/details`,
    {
      method: "PATCH",
      headers: {
        accept: "*/*",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success === false) {
    throw new Error(data?.message || data?.error || "Failed to update customer details");
  }
  return data;
};

// -- Helpdesk API --

export interface UserPendingQuery {
  id?: number;
  ticketId?: number;
  pendingComments?: string;
  message?: string;
  createdAt?: string;
  resolvedBy?: string | null;
  resolvedOn?: string | null;
  projectType?: string;
  randomTicketId?: string;
}

export interface UserDocument {
  userDocumentId?: number;
  userId?: number;
  filePath?: string | null;
  fileName?: string | null;
  createdDate?: string | null;
  adminDocumentId?: number | null;
  adminUploadedFileName?: string | null;
  adminUploadedFilePath?: string | null;
  adminUploadCreatedDate?: string | null;
  documentName?: string;
  documentPath?: string;
  uploadedAt?: string;
}

export interface HelpdeskQuery {
  id: number;
  ticketId?: number;
  userId: number;
  name: string;
  query: string;
  randomTicketId: string;
  queryStatus: string;
  email: string;
  number: string;
  comments: string | null;
  resolvedBy: string | null;
  projectType?: string;
  queryCount?: number | null;
  createdAt: string;
  resolvedOn: string | null;
  userDocuments: UserDocument[];
  userPendingQueries?: UserPendingQuery[];
}

export interface HelpdeskQueryParams {
  userId?: number;
  queryStatus?: string;
  page: number;
  size: number;
}

export const adminGetAllQueries = async (
  params: HelpdeskQueryParams,
): Promise<{
  content: HelpdeskQuery[];
  totalElements: number;
  totalPages: number;
  page?: number;
  size?: number;
}> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/helpdesk/getAllQueries`,
    {
      method: "POST",
      body: JSON.stringify(params),
    },
  );
  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.message || "Failed to fetch queries");
  }
  const result = await response.json();
  const data = result.data ?? result;
  return {
    content: data.content ?? (Array.isArray(data) ? data : []),
    totalElements:
      data.totalElements ?? data.total ?? data.content?.length ?? 0,
    totalPages: data.totalPages ?? 1,
    page: data.page ?? params.page,
    size: data.size ?? params.size,
  };
};

export const adminUploadQueryScreenshot = async (
  adminId: number,
  queryId: number,
  file: File,
  fileType = "IMAGE",
) => {
  const formData = new FormData();
  formData.append("file", file);
  const token = getAdminAuthToken();
  const response = await fetch(
    `${BASE_URL}/helpdesk/multiUploadQueryScreenShot?adminId=${adminId}&queryId=${queryId}&fileType=${fileType}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    },
  );
  if (!response.ok) throw new Error("Failed to upload screenshot");
  return response.json();
};

export const adminResolveQuery = async (
  ticketId: number | string,
  payload: { comments: string },
) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/helpdesk/adminResolveQuery/${ticketId}`,
    {
      method: "POST",
      body: JSON.stringify({ comments: payload.comments }),
    },
  );
  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.message || "Failed to resolve query");
  }
  return response.json();
};

export const adminUpdateQuery = async (
  ticketId: number | string,
  payload: { comments: string },
) => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/helpdesk/updateQuery/${ticketId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ comments: payload.comments }),
    },
  );
  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.message || "Failed to update query");
  }
  return response.json();
};

export const exportOrdersPDF = async (filters?: {
  search?: string;
  paymentStatus?: string;
  orderStatus?: string;
  fromDate?: string;
  toDate?: string;
}) => {
  const token = getAdminAuthToken();
  const queryParams = new URLSearchParams();

  if (filters?.search) queryParams.append("search", filters.search);
  if (filters?.paymentStatus)
    queryParams.append("paymentStatus", filters.paymentStatus);
  if (filters?.orderStatus)
    queryParams.append("orderStatus", filters.orderStatus);
  if (filters?.fromDate) queryParams.append("fromDate", filters.fromDate);
  if (filters?.toDate) queryParams.append("toDate", filters.toDate);

  const url = queryParams.toString()
    ? `${BASE_URL}/order/export/pdf?${queryParams.toString()}`
    : `${BASE_URL}/order/export/pdf`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) throw new Error("Failed to export orders");
  return response.blob();
};

// --- Coupon Management API Functions ---

export type ApplyTo = "ALL" | "CATEGORY";
export type DiscountType = "PERCENTAGE" | "FIXED";
export type CouponVisibility = "PUBLIC" | "HIDDEN";

export interface CouponPayload {
  code: string;
  name: string;
  description: string;
  discountType: DiscountType;
  discountValue: number;
  minimumOrderAmount: number;
  maximumDiscountAmount: number;
  applyTo: ApplyTo;
  categoryId?: number;
  startDateTime: string;
  endDateTime: string;
  usageLimit: number;
  usageLimitPerUser: number;
  active: boolean;
  visibility?: CouponVisibility;
}

export interface CouponData extends CouponPayload {
  id: number;
  categoryName?: string;
  usedCount: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface CouponUser {
  userId: number;
  name: string;
  phoneNumber: string;
  orderId: number;
  discountAmount: number;
  usedAt: string;
}

export interface CouponUsersData {
  couponCode: string;
  usageLimit: number;
  usedCount: number;
  remainingCount: number;
  users: CouponUser[];
}

/** Fetch all coupons */
export const fetchCoupons = async (): Promise<CouponData[]> => {
  const response = await adminAuthenticatedFetch(`${BASE_URL}/coupons`, {
    method: "GET",
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    throw new Error(json?.message || "Failed to fetch coupons");
  }
  return Array.isArray(json.data) ? json.data : [];
};

/** Create a new coupon */
export const createCoupon = async (
  payload: CouponPayload,
): Promise<CouponData> => {
  const response = await adminAuthenticatedFetch(`${BASE_URL}/coupons`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    await parseApiError(json || response, "Failed to create coupon");
  }
  return json.data;
};

/** Update an existing coupon */
export const updateCoupon = async (
  id: number | string,
  payload: CouponPayload,
): Promise<CouponData> => {
  const response = await adminAuthenticatedFetch(`${BASE_URL}/coupons/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    await parseApiError(json || response, "Failed to update coupon");
  }
  return json.data;
};

/** Toggle coupon active status */
export const updateCouponStatus = async (
  id: number | string,
  active: boolean,
): Promise<CouponData> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/coupons/${id}/status?active=${active}`,
    {
      method: "PATCH",
    },
  );
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    await parseApiError(json || response, "Failed to update coupon status");
  }
  return json.data;
};

/** Fetch users who applied a coupon */
export const fetchCouponUsers = async (
  id: number | string,
): Promise<CouponUsersData> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/coupons/${id}/users`,
    {
      method: "GET",
    },
  );
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    await parseApiError(json || response, "Failed to fetch coupon users");
  }
  return json.data;
};

// --- Metal Fees Configuration API ---

export type MakingFeeType = "FIXED" | "PERCENTAGE";

export interface MetalFeeWeightItem {
  id: number | null;
  weight: number;
  makingFee: number | null;
  makingFeeType?: MakingFeeType | null;
  configured: boolean;
  updatedAt: string | null;
}

export interface MetalFeeCategoryGroup {
  categoryId: number;
  categoryName: string;
  weights: MetalFeeWeightItem[];
}

export interface MetalFeeUpdatePayload {
  categoryId: number;
  weight: number;
  makingFee: number;
  makingFeeType?: MakingFeeType;
}

/** Fetch metal categories and their weight-wise making fees */
export const fetchMetalFees = async (): Promise<MetalFeeCategoryGroup[]> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/metal-fees`,
    {
      method: "GET",
      headers: { Accept: "*/*" },
    },
  );
  const result = await response.json().catch(() => null);
  if (
    !response.ok ||
    (result &&
      typeof result === "object" &&
      !Array.isArray(result) &&
      result.success === false)
  ) {
    await parseApiError(result || response, "Failed to fetch metal fees");
  }

  const list = Array.isArray(result)
    ? result
    : Array.isArray(result?.data)
      ? result.data
      : [];

  return list.map((group: any) => ({
    categoryId: Number(group.categoryId),
    categoryName: String(group.categoryName || ""),
    weights: Array.isArray(group.weights)
      ? group.weights.map((item: any) => ({
          id:
            item.id !== null && item.id !== undefined ? Number(item.id) : null,
          weight: Number(item.weight ?? 0),
          makingFee:
            item.makingFee !== null && item.makingFee !== undefined
              ? Number(item.makingFee)
              : null,
          makingFeeType:
            item.makingFeeType === "PERCENTAGE" ||
            item.makingFeeType === "FIXED"
              ? item.makingFeeType
              : null,
          configured: Boolean(item.configured),
          updatedAt: item.updatedAt ?? null,
        }))
      : [],
  }));
};

/** Create or update the making fee for a category weight */
export const updateMetalFee = async (
  payload: MetalFeeUpdatePayload,
): Promise<MetalFeeWeightItem> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/metal-fees`,
    {
      method: "PUT",
      headers: { Accept: "*/*", "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.success === false) {
    await parseApiError(result || response, "Failed to update metal fee");
  }
  const item = result?.data ?? result;
  return {
    id: item?.id !== null && item?.id !== undefined ? Number(item.id) : null,
    weight: Number(item?.weight ?? payload.weight),
    makingFee:
      item?.makingFee !== null && item?.makingFee !== undefined
        ? Number(item.makingFee)
        : payload.makingFee,
    makingFeeType:
      item?.makingFeeType === "PERCENTAGE" || item?.makingFeeType === "FIXED"
        ? item.makingFeeType
        : (payload.makingFeeType ?? null),
    configured:
      item?.configured !== undefined ? Boolean(item.configured) : true,
    updatedAt: item?.updatedAt ?? null,
  };
};

export interface HandlingFeeConfiguration {
  id: number | null;
  handlingFee: number | null;
  configured: boolean;
  updatedAt: string | null;
}

export const fetchHandlingFee = async (): Promise<HandlingFeeConfiguration> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/metal-fees/handling-fee`,
    { method: "GET", headers: { Accept: "*/*" } },
  );
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.success === false) {
    await parseApiError(result || response, "Failed to fetch handling fee");
  }

  const item = result?.data ?? result;
  return {
    id: item?.id !== null && item?.id !== undefined ? Number(item.id) : null,
    handlingFee:
      item?.handlingFee !== null && item?.handlingFee !== undefined
        ? Number(item.handlingFee)
        : null,
    configured: Boolean(item?.configured),
    updatedAt: item?.updatedAt ?? null,
  };
};

export const updateHandlingFee = async (
  handlingFee: number,
): Promise<HandlingFeeConfiguration> => {
  const response = await adminAuthenticatedFetch(
    `${BASE_URL}/admin/metal-fees/handling-fee`,
    {
      method: "PUT",
      headers: { Accept: "*/*", "Content-Type": "application/json" },
      body: JSON.stringify({ handlingFee }),
    },
  );
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.success === false) {
    await parseApiError(result || response, "Failed to update handling fee");
  }

  const item = result?.data ?? result;
  return {
    id: item?.id !== null && item?.id !== undefined ? Number(item.id) : null,
    handlingFee:
      item?.handlingFee !== null && item?.handlingFee !== undefined
        ? Number(item.handlingFee)
        : handlingFee,
    configured:
      item?.configured !== undefined ? Boolean(item.configured) : true,
    updatedAt: item?.updatedAt ?? null,
  };
};
