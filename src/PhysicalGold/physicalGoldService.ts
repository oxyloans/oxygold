import {
  Category,
  SubCategory,
  PhysicalGoldProduct,
  ProductVariant,
  Order,
  ProductImageSet,
  firstProductImageUrl,
  resolveProductImageSet,
  resolveS3ImageUrl,
} from "./physicalGoldData";
import { API_BASE_URL } from "../Config";
const BASE_URL = `${API_BASE_URL}/oxygold-api`;

export const hiddenLogin = async (mobileNumber: string, password: string) => {
  const response = await fetch(`${BASE_URL}/auth/admin/hiddenlogin`, {
    method: "POST",
    headers: {
      Accept: "*/*",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ mobileNumber, password }),
  });

  const result = await response.json().catch(() => null);
  if (!response.ok || result?.success === false) {
    throw new Error(result?.message || "Unable to sign in. Please try again.");
  }
  if (!result?.data?.accessToken) {
    throw new Error("The login service did not return an access token.");
  }
  return result;
};

const sanitizeToken = (value: unknown): string => {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") return "";
  return trimmed;
};

/**
 * Get current access token from localStorage
 */
const getAuthToken = (): string => {
  try {
    const stored = localStorage.getItem("user");
    if (!stored) return "";
    const userData = JSON.parse(stored);
    return sanitizeToken(userData?.data?.accessToken ?? userData?.accessToken);
  } catch {
    return "";
  }
};

/**
 * Get current refresh token from localStorage
 */
const getRefreshToken = (): string => {
  try {
    const stored = localStorage.getItem("user");
    if (!stored) return "";
    const userData = JSON.parse(stored);
    return sanitizeToken(userData?.data?.refreshToken ?? userData?.refreshToken);
  } catch {
    return "";
  }
};

/**
 * Update tokens in localStorage (preserves existing refreshToken if omitted)
 */
const updateStoredTokens = (accessToken: string, refreshToken?: string) => {
  try {
    const stored = localStorage.getItem("user");
    if (!stored) return;
    const userData = JSON.parse(stored);
    if (!userData.data || typeof userData.data !== "object") {
      userData.data = {};
    }
    userData.data.accessToken = accessToken;
    if (refreshToken) {
      userData.data.refreshToken = refreshToken;
    }
    localStorage.setItem("user", JSON.stringify(userData));
  } catch {
    // ignore storage errors
  }
};

const clearStoredUser = () => {
  localStorage.removeItem("user");
};

let refreshPromise: Promise<string> | null = null;

/**
 * Clear stale auth session from localStorage so invalid tokens don't loop
 */
const clearStoredAuth = () => {
  try {
    clearCampaignListCache();
    localStorage.removeItem("user");
    sessionStorage.removeItem("paymentSuccessData");
    window.dispatchEvent(new Event("storage"));
  } catch {
    // ignore storage errors
  }
};

let refreshInFlight: Promise<string> | null = null;

/**
 * API to refresh access token using refresh token (single-flight locked)
 */
export const refreshAccessToken = async (failedToken?: string): Promise<string> => {
  // If another concurrent request already refreshed the token, reuse it immediately
  const currentToken = getAuthToken();
  if (failedToken && currentToken && currentToken !== failedToken) {
    return currentToken;
  }

  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    const rt = getRefreshToken();
    if (!rt) {
      clearStoredAuth();
      throw new Error("No refresh token available");
    }

    try {
      const response = await fetch(`${BASE_URL}/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ refreshToken: rt }),
      });

      const data = await response.json().catch(() => null);
      const payload = data?.data ?? data;
      const newAccessToken = payload?.accessToken;
      const newRefreshToken = payload?.refreshToken;

      if (response.ok && data?.success !== false && newAccessToken) {
        updateStoredTokens(newAccessToken, newRefreshToken);
        return newAccessToken as string;
      }

      clearStoredAuth();
      throw new Error(data?.message || "Failed to refresh token");
    } catch (err) {
      clearStoredAuth();
      throw err;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
};

/**
 * Wrapper around fetch that handles auth headers and token refresh
 */
const authenticatedFetch = async (
  url: string,
  options: RequestInit = {},
): Promise<Response> => {
  // 1. Initialize using the browser's Headers class
  const headers = new Headers(options.headers);

  // Only signed-in requests carry credentials.
  const authToken = getAuthToken();
  if (authToken) {
    headers.set("Authorization", `Bearer ${authToken}`);
  } else {
    headers.delete("Authorization");
  }

  // 3. Only set JSON if we aren't sending a File/FormData
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  // 4. Use the headers in the fetch call
  let response = await fetch(url, { ...options, headers });

  if (response.status === 401 && authToken) {
    try {
      const newToken = await refreshAccessToken(authToken);
      headers.set("Authorization", `Bearer ${newToken}`);
      headers.delete("X-API-KEY");
      // Retry with fresh access token
      response = await fetch(url, { ...options, headers });
    } catch (error) {
      console.error("Token refresh failed:", error);
      // Session was cleared; retry with public API key so storefront endpoints can still load
      headers.delete("Authorization");
      headers.set("X-API-KEY", PUBLIC_API_KEY);
      response = await fetch(url, { ...options, headers });
    }
  }

  // Some APIs return HTTP 200 even when the request failed. Convert that
  // response to an error response so every caller follows the same error path.
  if (response.ok) {
    const result = await response
      .clone()
      .json()
      .catch(() => null);
    if (result?.success === false) {
      return new Response(await response.blob(), {
        status: 400,
        statusText: response.statusText || "API request failed",
        headers: response.headers,
      });
    }
  }

  return response;
};

const getResponseErrorMessage = async (
  response: Response,
  fallback: string,
): Promise<string> => {
  const result = await response
    .clone()
    .json()
    .catch(() => null);
  return result?.message || result?.error || fallback;
};

const readApiResponse = async <T>(response: Response): Promise<T> => {
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.success === false)
    throw new Error(result?.message || `Request failed (${response.status})`);
  return result?.data as T;
};

export interface ReviewMedia {
  id: number;
  mediaType: "IMAGE" | "VIDEO";
  mediaUrl: string;
  displayOrder: number;
}
export interface ProductReview {
  id: number;
  productId: number;
  productName: string;
  userId: number;
  userFullName: string;
  rating: number;
  title: string;
  reviewText: string;
  verifiedPurchase: boolean;
  moderationStatus: string;
  helpfulCount: number;
  notHelpfulCount: number;
  currentUserVote?: "HELPFUL" | "NOT_HELPFUL" | null;
  media: ReviewMedia[];
  createdAt: string;
  updatedAt: string;
}

const validateReviewPayload = (payload: {
  rating: number;
  title: string;
  reviewText: string;
}) => {
  if (
    !Number.isInteger(payload.rating) ||
    payload.rating < 1 ||
    payload.rating > 5
  )
    throw new Error("Rating must be between 1 and 5 stars.");
  if (payload.title.trim().length < 3 || payload.title.trim().length > 80)
    throw new Error("Review title must be between 3 and 80 characters.");
  if (
    payload.reviewText.trim().length < 10 ||
    payload.reviewText.trim().length > 1000
  )
    throw new Error("Review must be between 10 and 1000 characters.");
};

export const createRating = async (payload: {
  orderItemId: number;
  rating: number;
  title: string;
  reviewText: string;
}) => {
  validateReviewPayload(payload);
  if (!Number.isInteger(payload.orderItemId) || payload.orderItemId <= 0)
    throw new Error("A valid order item is required.");
  return readApiResponse<ProductReview>(
    await authenticatedFetch(`${BASE_URL}/ratings`, {
      method: "POST",
      body: JSON.stringify({
        ...payload,
        title: payload.title.trim(),
        reviewText: payload.reviewText.trim(),
      }),
    }),
  );
};
export const updateRating = async (
  ratingId: number,
  payload: { rating: number; title: string; reviewText: string },
) => {
  validateReviewPayload(payload);
  if (!Number.isInteger(ratingId) || ratingId <= 0)
    throw new Error("A valid rating is required.");
  return readApiResponse<ProductReview>(
    await authenticatedFetch(`${BASE_URL}/ratings/${ratingId}`, {
      method: "PUT",
      body: JSON.stringify({
        ...payload,
        title: payload.title.trim(),
        reviewText: payload.reviewText.trim(),
      }),
    }),
  );
};
export const fetchRating = async (ratingId: number) =>
  readApiResponse<ProductReview>(
    await authenticatedFetch(`${BASE_URL}/ratings/${ratingId}`),
  );
export const fetchMyRatings = async (page = 0, size = 20) =>
  readApiResponse<{
    content: ProductReview[];
    page: number;
    totalElements: number;
    totalPages: number;
    last: boolean;
  }>(
    await authenticatedFetch(
      `${BASE_URL}/ratings/my?page=${page}&size=${size}&sortBy=createdAt&direction=DESC`,
    ),
  );
export const uploadRatingMedia = async (
  ratingId: number,
  file: File,
  displayOrder = 0,
) => {
  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "video/mp4",
    "video/webm",
  ];
  if (!allowedTypes.includes(file.type))
    throw new Error("Unsupported review media format.");
  if (file.size > (file.type.startsWith("video/") ? 50 : 10) * 1024 * 1024)
    throw new Error(
      file.type.startsWith("video/")
        ? "Video must be 50 MB or smaller."
        : "Image must be 10 MB or smaller.",
    );
  const form = new FormData();
  form.append("file", file);
  return readApiResponse<ReviewMedia>(
    await authenticatedFetch(
      `${BASE_URL}/ratings/${ratingId}/media?mediaType=${file.type.startsWith("video/") ? "VIDEO" : "IMAGE"}&displayOrder=${displayOrder}`,
      { method: "POST", body: form },
    ),
  );
};
export const fetchProductRatings = async (
  productId: number | string,
  params: {
    rating?: number;
    verifiedPurchase?: boolean;
    search?: string;
    page?: number;
    size?: number;
    sortBy?: string;
    direction?: "ASC" | "DESC";
  } = {},
) =>
  readApiResponse<{
    content: ProductReview[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
    first: boolean;
    last: boolean;
  }>(
    await fetch(
      `${BASE_URL}/ratings/product/${productId}?` +
        new URLSearchParams({
          ...(params.rating !== undefined && { rating: String(params.rating) }),
          ...(params.verifiedPurchase !== undefined && {
            verifiedPurchase: String(params.verifiedPurchase),
          }),
          ...(params.search && { search: params.search }),
          page: String(params.page ?? 0),
          size: String(params.size ?? 10),
          sortBy: params.sortBy ?? "createdAt",
          direction: params.direction ?? "DESC",
        }).toString(),
      {
        headers: {
          accept: "*/*",
        },
      },
    ),
  );

export const fetchRatingMedia = async (ratingId: number) =>
  readApiResponse<ReviewMedia[]>(
    await authenticatedFetch(`${BASE_URL}/ratings/${ratingId}/media`),
  );
export const voteRating = async (
  ratingId: number,
  voteType: "HELPFUL" | "NOT_HELPFUL",
) =>
  readApiResponse<{
    reviewId: number;
    helpfulCount: number;
    notHelpfulCount: number;
    currentUserVote: string;
  }>(
    await authenticatedFetch(`${BASE_URL}/ratings/${ratingId}/helpful`, {
      method: "POST",
      body: JSON.stringify({ voteType }),
    }),
  );
export const removeRatingVote = async (ratingId: number) =>
  readApiResponse<null>(
    await authenticatedFetch(`${BASE_URL}/ratings/${ratingId}/helpful`, {
      method: "DELETE",
    }),
  );

export const fetchCategoryImageURL = async (
  categoryId: string,
): Promise<string> => {
  try {
    const response = await authenticatedFetch(
      `${BASE_URL}/admin/categories/getImageForProduct?categoryId=${categoryId}`,
    );
    if (!response.ok) return "";
    const data = await response.json();
    const imgObj = data.data;
    if (!imgObj) return "";
    return firstProductImageUrl(resolveProductImageSet(imgObj));
  } catch (error) {
    console.error(`Failed to fetch image for category ${categoryId}:`, error);
    return "";
  }
};

export const fetchProductImageURLs = async (
  productId: string,
): Promise<ProductImageSet | null> => {
  try {
    const response = await authenticatedFetch(
      `${BASE_URL}/admin/categories/getImageForProduct?productId=${productId}`,
    );
    if (!response.ok) return null;
    const data = await response.json();
    return resolveProductImageSet(data.data || null);
  } catch (error) {
    console.error(`Failed to fetch images for product ${productId}:`, error);
    return null;
  }
};

export const isEntityActive = (status?: string | null): boolean => {
  const normalized = status?.trim().toUpperCase();
  return !normalized || normalized === "ACTIVE";
};

export const getActiveAvailableVariants = (
  response: { variants: ProductVariant[]; product?: PhysicalGoldProduct | null },
  fallbackProduct?: PhysicalGoldProduct | null,
): ProductVariant[] => {
  const targetProduct = response.product || fallbackProduct;
  if (targetProduct && !isEntityActive(targetProduct.status)) {
    return [];
  }
  return (response.variants || []).filter(
    (v) => isEntityActive(v.status) && Number(v.stockQuantity) > 0,
  );
};

export const fetchMainCategories = async (): Promise<Category[]> => {
  const response = await authenticatedFetch(
    `${BASE_URL}/admin/categories/parents`,
  );
  if (!response.ok)
    throw new Error(
      await getResponseErrorMessage(
        response,
        "Failed to fetch main categories",
      ),
    );
  const data = await response.json();

  return (Array.isArray(data) ? data : [])
    .filter((item: any) => item && item.id && isEntityActive(item.status))
    .map((item: any) => ({
      id: item.id.toString(),
      name: item.name || "",
      emoji: getEmojiForCategory(item.name || ""),
      description: item.description || "",
      imageUrl: firstProductImageUrl(item) || resolveS3ImageUrl(item.imageUrl),
    }));
};

export const fetchSubCategories = async (
  parentId: string,
): Promise<SubCategory[]> => {
  const response = await authenticatedFetch(
    `${BASE_URL}/admin/categories/${parentId}/subcategories`,
  );
  if (!response.ok)
    throw new Error(
      await getResponseErrorMessage(response, "Failed to fetch sub-categories"),
    );
  const data = await response.json();

  return (Array.isArray(data) ? data : [])
    .filter((item: any) => item && item.id && isEntityActive(item.status))
    .map((item: any) => ({
      id: item.id.toString(),
      categoryId: item.parentId ? item.parentId.toString() : parentId,
      name: item.name || "",
      description: item.description || "",
      imageUrl: firstProductImageUrl(item) || resolveS3ImageUrl(item.imageUrl),
    }));
};

export const fetchProducts = async (
  subCategoryId: string,
): Promise<PhysicalGoldProduct[]> => {
  const response = await authenticatedFetch(
    `${BASE_URL}/products/getAllProduct?categoryId=${subCategoryId}`,
  );
  if (!response.ok)
    throw new Error(
      await getResponseErrorMessage(response, "Failed to fetch products"),
    );
  const data = await response.json();
  const mappedData = (Array.isArray(data) ? data : [])
    .filter((item: any) => item && item.id && isEntityActive(item.status))
    .map((item: any) => ({
      id: item.id.toString(),
      productName: item.productName || item.name || "",
      imageUrl:
        resolveS3ImageUrl(item.imageUrl) || firstProductImageUrl(item) || "",
      priceRange: item.priceRange || "Price on request",
      discountedPriceRange: item.discountedPriceRange,
      description: item.description || "",
      subCategoryId: item.categoryId
        ? item.categoryId.toString()
        : subCategoryId,
      status: item.status || "ACTIVE",
      basePriceDiscountType: item.basePriceDiscountType,
      basePriceDiscountValue: item.basePriceDiscountValue,
      basePriceDiscountStart: item.basePriceDiscountStart,
      basePriceDiscountEnd: item.basePriceDiscountEnd,
      discountedPrice: item.discountedPrice,
      price: item.price,
    }));
  return mappedData;
};
export const fetchProductVariants = async (
  productId: string,
  options?: { includeImages?: boolean },
): Promise<{ variants: ProductVariant[]; product: PhysicalGoldProduct }> => {
  if (!productId || productId === "undefined" || productId === "null") {
    return { variants: [], product: null as any };
  }

  const response = await authenticatedFetch(
    `${BASE_URL}/productvariants/getVariantByProduct?productId=${encodeURIComponent(productId)}`,
    {
      method: "GET",
    },
  );

  if (response.status === 404 || response.status === 400) {
    return { variants: [], product: null as any };
  }

  if (!response.ok)
    throw new Error(
      await getResponseErrorMessage(response, "Failed to fetch variants"),
    );

  const result = await response.json();
  const variantsData = result.data;

  const includeImages = options?.includeImages !== false;
  const productImages = includeImages
    ? await fetchProductImageURLs(productId)
    : null;
  const variants = (Array.isArray(variantsData?.listVariantResponse) ? variantsData.listVariantResponse : [])
    .filter((item: any) => item && isEntityActive(item.status))
    .map((item: any) => ({
    id: item.id.toString(),
    price: item.price,
    discountedPrice: item.discountedPrice,
    mrp: item.mrp,
    imageUrl:
      resolveS3ImageUrl(item.imageUrl) ||
      firstProductImageUrl(productImages) ||
      "",
    purity: item.purity,
    size: item.size,
    sku: item.sku,
    status: item.status,
    stockQuantity: item.stockQuantity,
    weight: item.weight,
    discountActive: item.discountActive,
    basePriceDiscountType: item.basePriceDiscountType,
    basePriceDiscountValue: item.basePriceDiscountValue,
    basePriceDiscountStart: item.basePriceDiscountStart,
    basePriceDiscountEnd: item.basePriceDiscountEnd,
  }));  

  const productData = result.data.productResponse;
  return {
    variants,
    product: productData
      ? {
          id: productData.id.toString(),
          productName: productData.name,
          imageUrl:
            resolveS3ImageUrl(productData.imageUrl) ||
            firstProductImageUrl(productImages),
          imageSet: productImages || undefined,
          priceRange: productData.priceRange || "Price on request",
          discountedPriceRange: productData.discountedPriceRange,
          description: productData.description,
          subCategoryId: productData.categoryId ? productData.categoryId.toString() : "",
          categoryName: productData.categoryName,
          subCategoryName: productData.subCategoryName,
          status: productData.status,
          gstPercentage: productData.gstPercentage,
          makingPercentage: productData.makingPercentage,
          basePriceDiscountType: productData.basePriceDiscountType,
          basePriceDiscountValue: productData.basePriceDiscountValue,
          basePriceDiscountStart: productData.basePriceDiscountStart,
          basePriceDiscountEnd: productData.basePriceDiscountEnd,
          discountedPrice: productData.discountedPrice,
          price: productData.price,
        }
      : (null as any),
  };
};

export const generateModelImage = async (imageUrl: string): Promise<string> => {
  const encodedImageUrl = encodeURIComponent(imageUrl);
  const response = await authenticatedFetch(
    `${BASE_URL}/auth/generate-modelImage?imageUrl=${encodedImageUrl}`,
    {
      method: "POST",
    },
  );
  console.log(response);
  console.log(response.ok);

  if (!response.ok)
    throw new Error(
      await getResponseErrorMessage(response, "Failed to generate model image"),
    );

  const data = await response.text();
  console.log(data);

  // API returns a direct image URL string
  return data;
};

export const generateVirtualTryOn = async (
  userImageFile: File,
  productImageUrl: string,
): Promise<string> => {
  const formData = new FormData();

  // Maps to @RequestParam("image2") MultipartFile image2
  formData.append("image2", userImageFile);

  // Maps to @RequestParam String imageUrl1
  const url = `${BASE_URL}/auth/edit-imageByPerson?imageUrl1=${encodeURIComponent(productImageUrl)}`;

  const response = await authenticatedFetch(url, {
    method: "POST",
    body: formData,
    // Note: Do NOT set 'Content-Type' header; let the browser set it with the boundary
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Virtual try-on failed (${response.status}): ${errorText || response.statusText}`,
    );
  }

  const data = await response.json();
  console.log(data);
  // Returns the string result from aiService.editImagewithperson
  return data.data;
};

export const uploadUserImage = async (file: File): Promise<string> => {
  const formData = new FormData();
  formData.append("file", file);

  const response = await authenticatedFetch(`${BASE_URL}/auth/upload-image`, {
    method: "POST",
    body: formData,
    headers: {}, // Let browser set Content-Type with boundary
  });

  if (!response.ok)
    throw new Error(
      await getResponseErrorMessage(response, "Failed to upload image"),
    );

  const data = await response.json();
  return data.url || data.data?.url || data;
};

import { registrationSource, clearRegistrationSource } from "../utils/registrationSource";

export const loginOrRegister = async (params: {
  phoneNumber: string;
  registrationType: string;
  userType: string;
  userRole: string;
  whatsappNumber: string;
  mobileOtpSessionId?: string;
  mobileOtpValue?: string;
}) => {
  const response = await fetch(`${BASE_URL}/auth/userLoginOrRegister`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...params,
      utmSource: params.userType === "Register" && params.mobileOtpValue ? registrationSource() : undefined,
    }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || data?.error || "Authentication failed");
  }
  if (params.mobileOtpValue && data?.success !== false) clearRegistrationSource();
  return data;
};

export const createRole = async (role: string) => {
  const response = await authenticatedFetch(`${BASE_URL}/auth/createRole`, {
    method: "POST",
    body: JSON.stringify({ role }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || data?.error || "Failed to create role");
  }
  return data;
};

export const logout = async (refreshToken: string) => {
  const response = await fetch(`${BASE_URL}/auth/logout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  if (!response.ok) {
    const data = await response.json();
    throw new Error(data?.message || "Logout failed");
  }
  return true;
};

export const fetchWalletBalance = async (userId: number) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/wallet/getWallet/${userId}`,
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to fetch wallet balance");
  }
  return data;
};

export const uploadWalletDocument = async (userId: number, file: File) => {
  const formData = new FormData();
  formData.append("file", file);
  const response = await authenticatedFetch(
    `${BASE_URL}/wallet/uploadDocument?userId=${encodeURIComponent(userId)}`,
    { method: "POST", body: formData },
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.message || data?.error || "Failed to upload document");
  }
  return data;
};

export const readBankTransferImage = async (file: File) => {
  const formData = new FormData();
  formData.append("file", file);
  const response = await authenticatedFetch(
    `${BASE_URL}/wallet/readBankTransferImage`,
    { method: "POST", body: formData },
  );
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success === false) {
    throw new Error(data?.message || data?.error || "Failed to read bank transfer image");
  }
  return data;
};

export interface SaveWalletUtrDetailsPayload {
  userId: number;
  transactionAmount: number;
  transactionDate: string;
  documentId: number;
  utrNumber: string;
  comments?: string;
  approvedBy?: string;
}

export const saveWalletUtrDetails = async (payload: SaveWalletUtrDetailsPayload) => {
  const response = await authenticatedFetch(`${BASE_URL}/wallet/saveUtrDetails`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.message || data?.error || "Failed to save UTR details");
  }
  return data;
};

export const fetchWalletUtrDetails = async (userId: number) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/wallet/getUerUtrDetail?userId=${encodeURIComponent(userId)}`,
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.message || data?.error || "Failed to fetch UTR details");
  }
  return data;
};

export const AddItemToCart = async (cartData: any) => {
  const response = await authenticatedFetch(`${BASE_URL}/cart/AddItemToCart`, {
    method: "POST",
    body: JSON.stringify(cartData),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to add item to cart");
  }
  return data;
};

export const decrementCartItems = async (cartData: any) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/cart/decrementCartItems`,
    {
      method: "POST",
      body: JSON.stringify(cartData),
    },
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to decrement cart items");
  }
  return data;
};

export const fetchCustomerCartInfo = async (
  customerId: number,
  addressId?: string | number,
) => {
  const query = new URLSearchParams({ customerId: String(customerId) });
  if (addressId !== undefined && addressId !== "")
    query.set("addressId", String(addressId));
  const response = await authenticatedFetch(
    `${BASE_URL}/cart/customer-cart-info?${query.toString()}`,
  );
  const data = await response.json();
  if (!response.ok || data?.success === false) {
    throw new Error(data?.message || "Failed to fetch cart info");
  }
  return data;
};

export const removeCartItem = async (cartId: number, userId: number) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/cart/${cartId}?userId=${userId}`,
    {
      method: "DELETE",
    },
  );
  if (!response.ok)
    throw new Error(
      await getResponseErrorMessage(response, "Failed to remove cart item"),
    );
  return response.json();
};

export const fetchAddresses = async (userId: number) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/auth/addresses/${userId}`,
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to fetch addresses");
  }
  return data;
};

export const addAddress = async (addressData: any) => {
  const response = await authenticatedFetch(`${BASE_URL}/auth/addAddress`, {
    method: "PATCH",
    body: JSON.stringify(addressData),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to add address");
  }
  return data;
};

export const updateAddress = async (addressData: any) => {
  const response = await authenticatedFetch(`${BASE_URL}/auth/addAddress`, {
    method: "PATCH",
    body: JSON.stringify(addressData),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to update address");
  }
  return data;
};

export const deleteAddress = async (userId: number, addressId: string) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/order/${userId}/${addressId}`,
    {
      method: "DELETE",
    },
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to delete address");
  }
  return data;
};

export const saveUserProfile = async (profileData: any) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/auth/saveUserProfile`,
    {
      method: "POST",
      body: JSON.stringify(profileData),
    },
  );
  const data = await response.json();
  if (!response.ok || data?.success === false) {
    throw new Error(data?.message || "Failed to save profile");
  }
  return data;
};

export const getUserProfile = async (userId: number) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/auth/getUserBasedOnUserId?userId=${userId}`,
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to fetch user profile");
  }
  return data;
};

export const saveUserConsent = async (consent: {
  mobileConsent: boolean;
  emailConsent: boolean;
}) => {
  const response = await authenticatedFetch(`${BASE_URL}/auth/saveUserConsent`, {
    method: "POST",
    body: JSON.stringify(consent),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success === false) {
    throw new Error(data?.message || "Unable to save consent. Please try again.");
  }
  return data;
};

export interface VerifyPanPayload {
  pan: string;
  firstName: string;
  lastName: string;
}

export const verifyPan = async (payload: VerifyPanPayload) => {
  const response = await authenticatedFetch(`${BASE_URL}/auth/verifyPan`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "PAN verification failed");
  }
  return data;
};

export const createOrder = async (orderData: {
  userId: number;
  // Required for home delivery; omitted for self-pickup.
  addressId?: number | null;
  // DELIVERY (default on the server if omitted) or SELF_PICKUP.
  collectionType?: "DELIVERY" | "SELF_PICKUP";
  notes: string;
  paymentMode: "WALLET" | "CASHFREE" | "COD";
  returnUrl?: string;
  campaignId?: number | null;
  couponCode?: string | null;
}) => {
  const response = await authenticatedFetch(`${BASE_URL}/order/createOrder`, {
    method: "POST",
    body: JSON.stringify(orderData),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to create order");
  }
  return data;
};

export const fetchUserOrders = async (userId: number): Promise<Order[]> => {
  const response = await authenticatedFetch(`${BASE_URL}/order/user/${userId}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to fetch user orders");
  }
  return data.data;
};

export interface CampaignEligibility {
  campaignId?: number;
  drawId?: number;
  campaignName: string;
  status: string;
}

export const viewOrder = async (orderId: string | number) => {
  const response = await authenticatedFetch(`${BASE_URL}/order/viewOrder/${orderId}`, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to fetch order details");
  }
  return data;
};

export interface DeliveryTrackingEvent {
  status: string;
  statusLabel: string;
  description: string;
  timestamp: string;
}

export interface DeliveryTracking {
  trackingNumber: string;
  orderNumber: string;
  orderId: number;
  status: string;
  statusLabel: string;
  statusDescription: string;
  deliveryBoy?: {
    id: number;
    firstName: string;
    lastName?: string;
    phone?: string;
    vehicleNumber?: string;
    vehicleType?: string;
  } | null;
  deliveryAddress?: string;
  timeline?: DeliveryTrackingEvent[];
}

/** Get the shipment progress for a customer's order. */
export const fetchOrderDeliveryTracking = async (
  orderId: number,
  userId: number,
): Promise<DeliveryTracking> => {
  const response = await authenticatedFetch(
    `${BASE_URL}/admin/delivery/order/${orderId}`,
    {
      headers: { "X-User-Id": String(userId) },
    },
  );
  const data = await response.json();
  if (!response.ok || !data?.success)
    throw new Error(data?.message || "Delivery tracking is not available yet");
  return data.data;
};

export const fetchOrdersByStatus = async (
  userId: number,
  status: string,
  page: number = 0,
  size: number = 10,
) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/order/user/${userId}/order-by-status?status=${status}&page=${page}&size=${size}`,
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to fetch orders by status");
  }
  return data.data;
};

export const confirmOrder = async (orderId: string | number) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/order/${orderId}/confirmOrders`,
    {
      method: "POST",
    },
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to confirm order");
  }
  return data;
};

export const retryOrderPayment = async (orderId: string | number) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/order/${orderId}/retry-payment`,
    {
      method: "POST",
      body: "",
    },
  );
  const data = await response.json();
  if (!response.ok || data?.success === false) {
    throw new Error(data?.message || "Failed to retry payment");
  }
  return data;
};

export const paymentWebhook = async (order_id: string | number) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/digital-gold/payments/webhook?order_id=${order_id}`,
    {
      method: "POST",
    },
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Webhook call failed");
  }
  return data;
};

/**
 * Generate invoice for an order
 */
export const generateInvoice = async (orderId: string | number) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/invoices/generate-from-order/${orderId}`,
    {
      method: "POST",
    },
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Failed to generate invoice");
  }
  return data;
};

/**
 * Get PDF download URL for an invoice
 */
export const getInvoicePdfUrl = async (orderNumber: string) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/invoices/${orderNumber}/pdf`,
  );
  if (!response.ok)
    throw new Error(
      await getResponseErrorMessage(response, "Failed to get invoice PDF"),
    );
  return response; // or response.blob() if you need to download it
};

/**
 * Get PDF preview URL for an invoice
 */
export const getInvoicePreviewUrl = async (orderNumber: string) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/invoices/${orderNumber}/pdf/preview`,
  );
  if (!response.ok)
    throw new Error(
      await getResponseErrorMessage(response, "Failed to get invoice preview"),
    );
  return response;
};

export const DEFAULT_INVOICE_FILENAME = "OXYGOLD.AI.pdf";

export const extractInvoiceFilename = (
  response: Response,
  fallback = DEFAULT_INVOICE_FILENAME,
): string => {
  const disposition = response.headers.get("Content-Disposition") || "";
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;\n]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(
        utf8Match[1].trim().replace(/^["']|["']$/g, ""),
      );
    } catch {
      return utf8Match[1].trim().replace(/^["']|["']$/g, "");
    }
  }
  const match = disposition.match(/filename="?([^";\n]+)"?/i);
  return match?.[1]?.trim() || fallback;
};

export const downloadInvoiceFromResponse = async (
  response: Response,
  fallbackFilename = DEFAULT_INVOICE_FILENAME,
) => {
  const filename = extractInvoiceFilename(response, fallbackFilename);
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
};

export const addToWishlistService = async (payload: any) => {
  const response = await authenticatedFetch(`${BASE_URL}/cart/addToWishlist`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success === false) {
    return {
      success: false,
      message: data?.message || "Product Already Added to Wishlist",
      data: data?.data || null,
    };
  }
  return data;
};

export const removeFromWishlistService = async (wishlistId: number) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/cart/removeToWishlist/${wishlistId}`,
    {
      method: "POST",
    },
  );
  const data = await response.json();
  if (!response.ok)
    throw new Error(data?.message || "Failed to remove from wishlist");
  return data;
};

export const fetchWishlistService = async (userId: number) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/cart/wishlistByUserId/${userId}`,
  );
  const data = await response.json();
  if (!response.ok)
    throw new Error(data?.message || "Failed to fetch wishlist");
  return data;
};

export const searchProducts = async (params: {
  q?: string;
  categoryId?: number;
  purity?: string;
  size?: string;
  minPrice?: number;
  maxPrice?: number;
  minWeight?: number;
  maxWeight?: number;
  inStock?: boolean;
  productType?: "PHYSICAL" | "DIGITAL";
  sortBy?: "PRICE_ASC" | "PRICE_DESC" | "NEWEST" | "NAME_ASC";
  page?: number;
  pageSize?: number;
}) => {
  const queryParams = new URLSearchParams();
  if (params.q) queryParams.append("q", params.q);
  if (params.categoryId)
    queryParams.append("categoryId", params.categoryId.toString());
  if (params.purity) queryParams.append("purity", params.purity);
  if (params.size) queryParams.append("size", params.size);
  if (params.minPrice !== undefined)
    queryParams.append("minPrice", params.minPrice.toString());
  if (params.maxPrice !== undefined)
    queryParams.append("maxPrice", params.maxPrice.toString());
  if (params.minWeight !== undefined)
    queryParams.append("minWeight", params.minWeight.toString());
  if (params.maxWeight !== undefined)
    queryParams.append("maxWeight", params.maxWeight.toString());
  if (params.inStock !== undefined)
    queryParams.append("inStock", params.inStock.toString());
  if (params.productType) queryParams.append("productType", params.productType);
  if (params.sortBy) queryParams.append("sortBy", params.sortBy);
  if (params.page !== undefined)
    queryParams.append("page", params.page.toString());
  if (params.pageSize !== undefined)
    queryParams.append("pageSize", params.pageSize.toString());

  const response = await authenticatedFetch(
    `${BASE_URL}/search/products?${queryParams.toString()}`,
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data?.message || "Search failed");
  const filterActiveResults = (container: any) => {
    if (!container || !Array.isArray(container.results)) return;
    const filtered = container.results.filter((row: any) => isEntityActive(row?.status));
    if (filtered.length !== container.results.length) {
      const removed = container.results.length - filtered.length;
      container.results = filtered;
      if (typeof container.total === "number") container.total = Math.max(0, container.total - removed);
      if (typeof container.totalElements === "number") container.totalElements = Math.max(0, container.totalElements - removed);
    }
  };
  filterActiveResults(data);
  filterActiveResults(data?.data);
  return data;
};

const getEmojiForCategory = (name: string): string => {
  const lowerName = name.toLowerCase();
  if (lowerName.includes("gold")) return "💍";
  if (lowerName.includes("silver")) return "🔘";
  if (lowerName.includes("diamond")) return "💎";
  if (lowerName.includes("digital")) return "📱";
  return "✨";
};

export const fetchProductRecommendations = async (productId: string) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/products/${productId}/recommendations`,
  );
  const data = await response.json();
  if (!response.ok)
    throw new Error(data?.message || "Failed to fetch recommendations");
  return data;
};

export interface GoldSilverRateBreakdown {
  variantPrice: number;
  gstAmount: number;
  totalAmount: number;
  handlingFee: number;
  handlingAmount: number;
  gstPercentage: number;
  makingAmount: number;
  makingPercentage: number;
  discountPercentage: number;
  discountAmount: number;
  finalAmount: number;
}


export const fetchGoldSilverRateBreakdown = async (
  variantId: string | number,
  quantity?: number
): Promise<GoldSilverRateBreakdown> => {
  const url = quantity && quantity > 0
    ? `${API_BASE_URL}/oxygold-api/admin/categories/variants/${encodeURIComponent(variantId)}/price-breakup?quantity=${quantity}`
    : `${API_BASE_URL}/oxygold-api/admin/categories/variants/${encodeURIComponent(variantId)}/price-breakup`;
  const response = await fetch(url);
  const payload = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(payload?.message || "Failed to fetch price breakdown");
  return (payload?.data ?? payload) as GoldSilverRateBreakdown;
};

// -- Helpdesk API --

export interface WriteQueryPayload {
  userId: number;
  query: string;
  email: string;
  ticketId?: number;
  issueResolved?: boolean;
}

export interface WriteQueryResponse {
  ticketId: number;
  email: string;
  randomTicketId: string;
}

export interface GetAllQueriesPayload {
  userId: number;
  queryStatus: string;
  page: number;
  size: number;
}

export interface UserPendingQuery {
  id?: number;
  userId?: number;
  queryStatus?: string;
  pendingComments?: string;
  resolvedBy?: string | null;
  resolvedOn?: string | null;
  ticketId?: number;
  createdAt?: string;
  message?: string;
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
  projectType?: string;
  fileId?: number;
  adminId?: number;
}

export interface HelpdeskQuery {
  id: number;
  ticketId?: number;
  userId: number;
  name?: string;
  fullName?: string;
  query: string;
  randomTicketId: string;
  queryStatus: string;
  email: string;
  number?: string;
  comments?: string | null;
  resolvedBy?: string | null;
  projectType?: string;
  queryCount?: number | null;
  createdAt: string;
  resolvedOn?: string | null;
  issueResolved?: boolean;
  userDocuments: UserDocument[];
  userPendingQueries?: UserPendingQuery[];
}

export const writeQuery = async (
  payload: WriteQueryPayload,
): Promise<WriteQueryResponse> => {
  const body = {
    userId: payload.userId,
    query: payload.query,
    email: payload.email,
    ticketId: payload.ticketId ?? 0,
    issueResolved: payload.issueResolved ?? false,
  };
  const response = await authenticatedFetch(`${BASE_URL}/helpdesk/writeQuery`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.message || "Failed to submit query");
  const result = data?.data || data;
  const returnedTicketId = Number(result?.ticketId ?? payload.ticketId);
  const finalTicketId =
    Number.isInteger(returnedTicketId) && returnedTicketId > 0
      ? returnedTicketId
      : payload.ticketId ?? 0;

  return {
    ticketId: finalTicketId,
    email: String(result?.email || payload.email),
    randomTicketId: String(result?.randomTicketId || ""),
  };
};

export const getAllQueries = async (params: GetAllQueriesPayload) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/helpdesk/getAllQueries`,
    {
      method: "POST",
      body: JSON.stringify(params),
    },
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data?.message || "Failed to fetch queries");
  return data;
};

export const cancelQuery = async (queryId: number, userId: number) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/helpdesk/cancelQuery/${queryId}`,
    {
      method: "POST",
      body: JSON.stringify({ userId }),
    },
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data?.message || "Failed to cancel query");
  return data;
};

export interface UpdateHelpdeskQueryPayload {
  userId: number;
  queryStatus: "PENDING" | "COMPLETED" | "CANCELLED";
  resolvedBy: "USER" | "ADMIN";
  comments: string;
}

export const updateHelpdeskQuery = async (
  ticketId: number,
  payload: UpdateHelpdeskQueryPayload,
) => {
  const response = await authenticatedFetch(
    `${BASE_URL}/helpdesk/updateQuery/${ticketId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data?.message || "Failed to update query");
  return data;
};

export interface UploadedDocument {
  documentName: string;
  id: number;
  documentPath: string;
  uploadStatus: string;
  userId: number;
  uploadedAt: string;
  message: string;
  queryId: number;
  adminId: number;
}

export const uploadQueryScreenshot = async (
  userId: number,
  queryId: number,
  file: File,
): Promise<UploadedDocument[]> => {
  const formData = new FormData();
  formData.append("file", file);
  const response = await authenticatedFetch(
    `${BASE_URL}/helpdesk/multiUploadQueryScreenShot?userId=${userId}&queryId=${queryId}&fileType=IMAGE`,
    { method: "POST", body: formData },
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data?.message || "Failed to upload file");
  return data;
};

// --- Available & Apply Coupons User APIs ---

export interface AvailableCoupon {
  id: number;
  code: string;
  name: string;
  description: string;
  discountType: "PERCENTAGE" | "FIXED" | string;
  discountValue: number;
  minimumOrderAmount: number;
  maximumDiscountAmount: number;
  applyTo: string;
  categoryId?: number;
  categoryName?: string;
  startDateTime?: string;
  endDateTime?: string;
  usageLimit?: number;
  usedCount?: number;
  usageLimitPerUser?: number;
  active: boolean;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const fetchAvailableCoupons = async (): Promise<AvailableCoupon[]> => {
  try {
    const response = await authenticatedFetch(`${BASE_URL}/coupons/available`, {
      method: "GET",
    });
    const data = await response.json();
    if (!response.ok || data?.success === false) {
      console.warn("fetchAvailableCoupons response not OK:", data?.message);
      return [];
    }
    const list = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
    // Only return active coupons
    return list.filter((c: any) => c && (c.active === undefined || c.active === true));
  } catch (err) {
    console.error("fetchAvailableCoupons error:", err);
    return [];
  }
};

export interface ApplyCouponResult {
  couponCode: string;
  discountType: "PERCENTAGE" | "FIXED" | string;
  discountValue: number;
  eligibleAmount: number;
  discountAmount: number;
  finalAmount: number;
  message?: string;
}

export const applyCouponApi = async (couponCode: string): Promise<ApplyCouponResult> => {
  const response = await authenticatedFetch(`${BASE_URL}/coupons/apply`, {
    method: "POST",
    body: JSON.stringify({ couponCode: couponCode.trim().toUpperCase() }),
  });
  const data = await response.json();
  if (!response.ok || data?.success === false) {
    throw new Error(data?.message || "Invalid or ineligible coupon code.");
  }
  return data?.data || data;
};

// ── Campaign APIs (final customer contract) ──

export interface CampaignBanner {
  bannerId: number;
  url: string;
  urlExpiresAt: string;
  altText: string;
  displayOrder: number;
}

export type CampaignFilter = "active" | "upcoming" | "awaiting_results" | "completed";

export interface CampaignSummary {
  campaignId: number;
  code: string;
  name: string;
  description: string;
  sponsorName: string;
  displayStatus: "UPCOMING" | "ACTIVE" | "COMPLETED" | string;
  campaignType: "DAILY" | "WEEKLY" | "MONTHLY" | "CUSTOM" | string;
  campaignMode?: "TEST" | "LIVE" | string;
  purchaseStartsAt: string;
  purchaseEndsAt: string;
  primaryBanner: CampaignBanner | null;
  customerStage?: "ACTIVE" | "UPCOMING" | "AWAITING_RESULTS" | "COMPLETED" | string;
  customerStageLabel?: string;
  participationAvailability: "OPEN" | "CLOSED" | string;
  availabilityMessage: string;
  serverTime: string;
}

export interface RankReward {
  rewardId?: number;
  rank: number;
  productId?: number;
  productName: string;
  productImages?: { imageViewId?: number; url: string; expiresInSeconds?: number }[];
  imageUrls?: string[] | null;
  variantId?: number;
  sku: string;
  variantLabel?: string;
  metal?: string;
  purity?: string;
  weightGrams?: number;
  // Optional legacy/fallback aliases
  metalCode?: string;
  purityCode?: string;
  unitWeightGrams?: number;
  totalWeightGrams?: number;
  quantity: number;
  expectedDeliveryDate: string;
  availableStock?: number;
  productNameSnapshot?: string;
  skuSnapshot?: string;
}

export interface DrawScheduleItem {
  drawId: number;
  sequenceNumber: number;
  businessDate: string;
  purchaseOpensAt: string;
  purchaseClosesAt: string;
  paymentDeadlineAt: string;
  scheduledDrawAt: string;
  drawStatus: string;
  configuredWinnerCount: number;
  participationAvailable: boolean;
  drawPhase: string;
  serverTime: string;
}

export interface CampaignDetail extends CampaignSummary {
  sponsorDetails: string;
  banners: CampaignBanner[];
  currentDrawId: number | null;
  currentDrawBusinessDate: string | null;
  currentScheduledDrawAt: string | null;
  currentDrawStatus: string | null;
  luckyDrawSchedule: DrawScheduleItem[];
  minimumWeightGrams: number;
  eligibilityMode: "SINGLE_ORDER" | "CUMULATIVE" | string;
  configuredWinnerCount: number;
  rewardDrawId?: number | null;
  rankRewards: RankReward[];
  prizeCollectionMethods: { homeDelivery: boolean; nomineeCollection: boolean; selfPickup: boolean };
  termsAndConditions: string;
}

export interface MyParticipation {
  campaignId: number;
  drawId: number;
  drawBusinessDate: string;
  minimumWeightGrams: number;
  verifiedQualifyingWeight: number;
  remainingWeight: number;
  eligibilityMode: string;
  qualifyingPurchaseCount: number;
  eligibilityStatus: "NOT_STARTED" | "IN_PROGRESS" | "QUALIFIED" | "INELIGIBLE" | "PENDING_PAYMENT" | string;
  participationStatus: string;
  entryCode: string;
  entryCreatedAt: string;
  paymentVerificationPending: boolean;
  drawPhase: string;
  eligibilityMessage?: string | null;
  statusMessage?: string | null;
  serverTime: string;
}

export interface MyPurchase {
  campaignPurchaseId?: number;
  purchaseId?: number;
  orderId?: number;
  drawId?: number | null;
  purchaseTimestamp?: string | null;
  verifiedPaymentAt?: string | null;
  purchaseStatus?: string | null;
  productSnapshots?: string[] | null;
  eligibilityMode: "SINGLE_ORDER" | "CUMULATIVE" | string;
  eligibilityContribution: string;
  participantQualificationStatus?: string | null;
  statusMessage?: string | null;
  reviewReason?: string | null;
  eligibleQuantity?: number;
  eligibleWeightGrams?: number | null;
  orderAmount?: number | null;
  totalQuantity?: number | null;
  ineligibleQuantity?: number | null;
  totalWeightGrams?: number | null;
  ineligibleWeightGrams?: number | null;
}

export interface EligibleProduct {
  productId: number;
  productName: string;
  imageUrls: string[];
  variantId: number;
  sku: string;
  weightGrams: number;
  metalCode: string;
  purityCode: string;
  price: number;
  stockQuantity: number;
  purchasable: boolean;
  campaignEligible: boolean;
}

export type CampaignPageResult<T> = { content: T[]; totalElements: number; totalPages: number; number: number; last: boolean };

const CAMPAIGN_CACHE_TTL_MS = 30_000;
const campaignListCache = new Map<
  string,
  { expiresAt: number; data: CampaignPageResult<CampaignSummary> }
>();

export const clearCampaignListCache = () => {
  campaignListCache.clear();
};

if (typeof window !== "undefined") {
  window.addEventListener("userLoggedIn", clearCampaignListCache);
  window.addEventListener("userLoggedOut", clearCampaignListCache);
  window.addEventListener("storage", clearCampaignListCache);
}

const getCampaignCacheUserScope = (normalizedMode?: "test" | "live"): string => {
  const token = getAuthToken();
  if (!token) return "guest";
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return "guest";
    const parsed = JSON.parse(raw);
    const data = parsed?.data ?? parsed;
    const uid = data?.userId ?? data?.id ?? parsed?.userId ?? parsed?.id ?? "auth";
    const userType = normalizedMode === "live" ? "normal" : "test_or_all";
    return `user:${uid}:${userType}`;
  } catch {
    return "auth";
  }
};

/**
 * Public-capable fetch for /campaigns:
 * - Guest users: no Authorization header and no X-API-KEY.
 * - Logged-in users: sends Bearer JWT; on 401 refresh failure retries as guest without headers.
 */
const fetchPublicCampaignsEndpoint = async (url: string, init?: RequestInit): Promise<Response> => {
  const headers = new Headers({ "Content-Type": "application/json" });
  const authToken = getAuthToken();
  if (authToken) {
    headers.set("Authorization", `Bearer ${authToken}`);
  }

  let response = await fetch(url, { ...init, headers });
  if (response.status === 401 && authToken) {
    try {
      const newToken = await refreshAccessToken(authToken);
      const validNewToken = sanitizeToken(newToken);
      if (validNewToken) {
        headers.set("Authorization", `Bearer ${validNewToken}`);
        response = await fetch(url, { ...init, headers });
      } else {
        headers.delete("Authorization");
        response = await fetch(url, { ...init, headers });
      }
    } catch {
      headers.delete("Authorization");
      headers.delete("X-API-KEY");
      response = await fetch(url, { ...init, headers });
    }
  }
  return response;
};

export const fetchCampaigns = async (
  page = 0,
  size = 20,
  filter?: CampaignFilter,
  sort?: string[],
  campaignMode?: string,
) => {
  const modeLower = campaignMode?.trim().toLowerCase();
  const normalizedMode: "test" | "live" | undefined =
    modeLower === "live" ? "live" : modeLower === "test" ? "test" : undefined;

  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (filter) params.set("filter", filter);
  if (normalizedMode) params.set("campaignMode", normalizedMode);
  // Spring pageable sort parameters: sort=field,direction (repeat for multiple fields).
  sort?.forEach(value => params.append("sort", value));

  const userScope = getCampaignCacheUserScope(normalizedMode);
  const cacheKey = `${userScope}:${normalizedMode ?? "all"}:${params.toString()}`;
  const cached = campaignListCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const data = await readApiResponse<CampaignPageResult<CampaignSummary>>(
    await fetchPublicCampaignsEndpoint(`${BASE_URL}/campaigns?${params.toString()}`),
  );
  campaignListCache.set(cacheKey, {
    expiresAt: Date.now() + CAMPAIGN_CACHE_TTL_MS,
    data,
  });
  return data;
};

export const fetchCampaignDetail = async (campaignId: number) =>
  readApiResponse<CampaignDetail>(await fetchPublicCampaignsEndpoint(`${BASE_URL}/campaigns/${campaignId}`, { cache: "no-store" }));

export const fetchMyParticipation = async (campaignId: number, luckyDrawId?: number) =>
  readApiResponse<MyParticipation>(
    await authenticatedFetch(`${BASE_URL}/campaigns/${campaignId}/my-participation${luckyDrawId ? `?luckyDrawId=${luckyDrawId}` : ""}`, { cache: "no-store" }),
  );

export const fetchMyPurchases = async (
  campaignId: number,
  luckyDrawId?: number | null,
  page = 0,
  size = 20,
): Promise<MyPurchase[]> => {
  const params = new URLSearchParams();
  if (luckyDrawId != null) params.set("luckyDrawId", String(luckyDrawId));
  params.set("page", String(page));
  params.set("size", String(size));
  const response = await readApiResponse<MyPurchase[] | CampaignPageResult<MyPurchase>>(
    await authenticatedFetch(`${BASE_URL}/campaigns/${campaignId}/my-purchases?${params.toString()}`),
  );
  return Array.isArray(response) ? response : response?.content ?? [];
};

export const fetchMyEntries = async (page = 0, size = 20) =>
  readApiResponse<CampaignPageResult<MyEntry>>(
    await authenticatedFetch(`${BASE_URL}/campaigns/my-entries?page=${page}&size=${size}`),
  );

export const fetchMyPrizes = async (page = 0, size = 20) =>
  readApiResponse<CampaignPageResult<MyPrize>>(
    await authenticatedFetch(`${BASE_URL}/campaigns/my-prizes?page=${page}&size=${size}`),
  );

export const fetchCampaignEligibleProducts = async (campaignId: number, page = 0, size = 20) =>
  readApiResponse<CampaignPageResult<EligibleProduct>>(
    await authenticatedFetch(`${BASE_URL}/campaigns/${campaignId}/eligible-products?page=${page}&size=${size}`),
  );

export const fetchLuckyDrawResults = async (
  campaignId: number,
  luckyDrawId: number,
  signal?: AbortSignal,
) =>
  readApiResponse<PublicLuckyDrawResults>(
    await fetchPublicCampaignsEndpoint(
      `${BASE_URL}/campaigns/${campaignId}/lucky-draws/${luckyDrawId}/results`,
      { cache: "no-store", signal },
    ),
  );

export const fetchPublicParticipants = async (campaignId: number, luckyDrawId: number, page = 0, size = 20) =>
  readApiResponse<CampaignPageResult<PublicParticipant>>(
    await authenticatedFetch(`${BASE_URL}/campaigns/${campaignId}/lucky-draws/${luckyDrawId}/participants?page=${page}&size=${size}`),
  );

export const fetchPrizeDetail = async (winnerId: number, addressId?: number) =>
  readApiResponse<CustomerPrizeDetail>(
    await authenticatedFetch(`${BASE_URL}/campaigns/my-prizes/${winnerId}${addressId ? `?addressId=${addressId}` : ""}`),
  );


export const claimPrize = async (winnerId: number, payload: {
  prizeCollectionType: "HOME_DELIVERY" | "NOMINEE_COLLECTION" | "SELF_PICKUP";
  idempotencyKey: string;
  addressId?: number | null;
  pickupLocationId?: number | null;
  nomineeName?: string;
  nomineePhone?: string;
  recipientName?: string;
  recipientPhone?: string;
}) =>
  readApiResponse<PrizeDeliveryView>(
    await authenticatedFetch(`${BASE_URL}/campaigns/my-prizes/${winnerId}/claim`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  );

// Per-campaign winner-display consent (DPDP).
export interface CampaignConsentStatus {
  campaignId: number;
  consented: boolean;
  mobileConsent: boolean | null;
  emailConsent: boolean | null;
  noticeVersion: string | null;
}

export const fetchCampaignConsent = async (campaignId: number) =>
  readApiResponse<CampaignConsentStatus>(
    await authenticatedFetch(`${BASE_URL}/campaigns/${campaignId}/consent`, { cache: "no-store" }),
  );

export const saveCampaignConsent = async (
  campaignId: number,
  consent: { mobileConsent: boolean; emailConsent: boolean; noticeVersion?: string },
) =>
  readApiResponse<CampaignConsentStatus>(
    await authenticatedFetch(`${BASE_URL}/campaigns/${campaignId}/consent`, {
      method: "POST",
      body: JSON.stringify(consent),
    }),
  );

export interface MyEntry {
  campaignId: number;
  campaignName: string;
  banner: CampaignBanner | null;
  drawId: number;
  drawDate: string;
  entryCode: string;
  entryCreatedAt: string;
  drawStatus: string;
  participationResult: string;
  winningRank: number | null;
  publishedReward?: RankReward | null;
}

export interface MyPrize {
  winnerId: number;
  campaignId: number;
  campaignName: string;
  banner: CampaignBanner | null;
  drawId: number;
  drawDate: string;
  winningRank: number;
  rewardProductName: string;
  rewardWeightGrams: number;
  rewardQuantity: number;
  publishedAt: string;
  expectedDeliveryDate: string;
  claimAvailable: boolean;
  claimDeadline: string;
  customerStatus: string;
  prizeCollectionType: string;
  deliveryPaymentStatus: string;
  trackingNumber: string;
  trackingUrl: string;
  nextAction: string;
}

export interface PublicParticipant {
  publicParticipantId: number;
  maskedName: string;
  participationStatus: string;
}

export interface PublishedWinner {
  rank: number;
  publicWinnerId: string;
  winnerName?: string | null;
  maskedWinnerName: string;
  address?: string | null;
  mobileNumber?: string | null;
  email?: string | null;
  rewardProductName: string;
  rewardMetal: string;
  rewardPurity: string;
  rewardUnitWeightGrams: number;
  rewardQuantity: number;
  totalRewardWeightGrams: number;
  expectedDeliveryDate: string;
  publishedAt: string;
}

export interface PublicLuckyDrawResults {
  campaignId: number;
  luckyDrawId: number;
  campaignName: string;
  totalParticipants: number;
  totalEligibleEntries: number;
  totalWinners: number;
  winnersAnnounced: number;
  winnersRemaining: number;
  luckyDrawStatus: string;
  winners: PublishedWinner[];
  serverTime: string;
}

export interface DeliveryQuote {
  serviceable: boolean;
  deliveryCharge: number | null;
  currency: string | null;
  deliveryType: string | null;
  matchedLocationId?: number | null;
  blockingReasons: string[];
}

export interface PickupGiftView {
  pickupGiftId?: number;
  giftId: number;
  pickupLocationId: number | null;
  giftName?: string;
  giftCode?: string;
  description?: string | null;
  images?: {
    front?: string | null;
    left?: string | null;
    right?: string | null;
    back?: string | null;
    top?: string | null;
    bottom?: string | null;
    expiresIn?: number;
  } | null;
  productId?: number;
  productName?: string;
  productImages?: { imageViewId?: number; url: string; expiresInSeconds?: number }[];
  variantId?: number;
  sku?: string;
  variantLabel?: string;
  metal?: string;
  purity?: string;
  weightGrams?: number;
  quantityPerWinner: number;
  giftPolicy: string;
  available: boolean;
  availabilityMessage: string;
}

export interface PrizeDeliveryView {
  prizeDeliveryId: number;
  prizeDeliveryCode: string;
  campaignId?: number;
  luckyDrawId?: number;
  winnerId?: number;
  prizeCollectionType: string;
  prizeDeliveryStatus: string;
  deliveryCharge: number | null;
  currency: string | null;
  deliveryPaymentStatus: string;
  claimedAt: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  expectedDeliveryDate: string | null;
}

export interface PickupLocationOption {
  id: number;
  locationName: string;
  addressLine?: string;
  city: string;
  state: string;
  postalCode: string;
  contactNumber?: string;
  operatingHours: string;
  pickupInstructions?: string;
  active?: boolean;
  displayOrder?: number;
}

export interface CustomerPrizeDetail {
  prizeDelivery: PrizeDeliveryView | null;
  collectionOptions: {
    winnerId?: number;
    prizeDeliveryId?: number;
    prizeDeliveryCode?: string;
    prizeDeliveryStatus?: string;
    homeDeliveryEnabled: boolean;
    nomineeCollectionEnabled: boolean;
    selfPickupEnabled: boolean;
    pickupLocations: PickupLocationOption[];
  } | null;
  deliveryQuote: DeliveryQuote | null;
  pickupGifts: PickupGiftView[];
}

