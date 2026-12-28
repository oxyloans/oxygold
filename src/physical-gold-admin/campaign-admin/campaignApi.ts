import type { ToastType } from '../../PhysicalGold/components/Toast';
import { API_BASE_URL } from '../../Config';

export const CAMPAIGN_TOAST_EVENT = 'oxygold:campaign-toast';

export function notifyToast(message: string, type: ToastType = 'info') {
  if (!message.trim()) return;
  window.dispatchEvent(
    new CustomEvent(CAMPAIGN_TOAST_EVENT, { detail: { message, type } }),
  );
}
import {
  clearAdminSession,
  logout as adminLogout,
  refreshAdminAccessToken,
} from '../services/adminService';
import {
  ADMIN_CAMPAIGN_OPERATIONS,
  type AdjustGiftStockRequest,
  type AdminDashboard,
  type AdminPurchaseRow,
  type BannerPreview,
  type CampaignBanner,
  type CampaignConfiguration,
  type CampaignDetails,
  type CampaignGift,
  type CampaignGiftImages,
  type CampaignGiftImageUploadResult,
  type CampaignGiftInventory,
  type CampaignGiftStatus,
  type CampaignPublication,
  type CampaignStatus,
  type CampaignType,
  type CreateCampaignGiftRequest,
  type CreateCampaignRequest,
  type DrawView,
  type ExecuteResult,
  type GiftImageViewType,
  type LuckyDrawResults,
  type Operation,
  type PageResponse,
  type ParticipantView,
  type PrizeDeliveryRecord,
  type PrizeDeliveryStatusUpdateRequest,
  type PrizeDeliveryView,
  type RevealResult,
  type Template,
  type UpdateCampaignGiftRequest,
  type UpdateCampaignGiftStatusRequest,
  type UpdateCampaignRequest,
  type UpdateGiftStockThresholdRequest,
} from './operations';
import { v4 as uuidv4 } from "uuid";


export type Scope = Record<string, string>;

function campaignErrorMessage(message: string, _data: unknown): string {
  return message;
}

export class CampaignRequestError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly data?: unknown,
  ) {
    super(campaignErrorMessage(message, data));
    this.name = 'CampaignRequestError';
  }
}

export function adminSession() {
  try {
    const admin = JSON.parse(localStorage.getItem('admin') ?? 'null');
    const token =
      admin?.data?.accessToken ||
      admin?.accessToken ||
      admin?.token ||
      admin?.result?.accessToken;
    return admin?.isLoggedIn && admin.role === 'CAMPAIGN' && Boolean(token)
      ? admin
      : null;
  } catch {
    return null;
  }
}

export async function signOutCampaignAdmin(
  selectionKey = 'oxygold.campaign-selection',
) {
  try {
    await adminLogout();
  } catch {
    // Proceed with local sign-out even if server logout fails or token already expired.
  } finally {
    localStorage.removeItem('admin');
    try {
      sessionStorage.removeItem(selectionKey);
    } catch {
      // Storage may be unavailable.
    }
  }
}

export const fieldsIn = (value: string) =>
  [...value.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]);

export function fieldLabel(key: string) {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (char) => char.toUpperCase())
    .replace(/\bId\b/g, 'ID');
}

export function prepareBody(template: Template, scope: Scope): Template {
  if (Array.isArray(template))
    return template.map((value) => prepareBody(value, scope));
  if (template && typeof template === 'object') {
    return Object.fromEntries(
      Object.entries(template).map(([key, value]) => [
        key,
        prepareBody(value, scope),
      ]),
    );
  }
  if (template === '{{$guid}}' || template === '{{idempotencyKey}}')
    return uuidv4();
  if (typeof template === 'string' && fieldsIn(template).length) {
    return scope[fieldsIn(template)[0]] ?? '';
  }
  return template;
}

const accessToken = () => {
  const session = adminSession();
  return (
    session?.data?.accessToken ||
    session?.accessToken ||
    session?.token ||
    session?.result?.accessToken
  );
};

export async function campaignRequest<T = unknown>(
  operation: Operation,
  scope: Scope = {},
  query: Record<string, string | number | boolean | undefined | null> = {},
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const token = accessToken();
  if (!token)
    throw new CampaignRequestError(
      401,
      'Sign in again to access campaign data.',
    );

  const [route] = operation.path.split('?');
  const path = route.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const val = scope[key]?.trim();
    if (!val)
      throw new CampaignRequestError(400, `${fieldLabel(key)} is required.`);
    return encodeURIComponent(val);
  });

  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      params.set(k, String(v).trim());
    }
  }

  const multipart = body instanceof FormData;
  const url = `${API_BASE_URL.replace(/\/$/, '')}/oxygold-api/admin/campaigns${path}${
    params.size ? `?${params.toString()}` : ''
  }`;

  const send = (bearer: string) =>
    fetch(url, {
      method: operation.method,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${bearer}`,
        ...(body !== undefined && !multipart
          ? { 'Content-Type': 'application/json' }
          : {}),
      },
      body: multipart
        ? body
        : body === undefined
          ? undefined
          : JSON.stringify(body),
      signal,
    });

  let response = await send(token);
  if (response.status === 401 && !signal?.aborted && adminSession()) {
    try {
      const current = accessToken();
      if (current && current !== token) {
        response = await send(current);
      } else {
        const refreshed = await refreshAdminAccessToken();
        if (!signal?.aborted && adminSession()) {
          response = await send(refreshed);
        }
      }
    } catch {
      clearAdminSession();
      throw new CampaignRequestError(
        401,
        'Your session expired. Sign in again.',
      );
    }
  }

  if (
    response.ok &&
    response.headers.get('content-type')?.startsWith('image/')
  ) {
    return (await response.blob()) as T;
  }

  const text = await response.text();
  let payload: any;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }

  if (!response.ok || payload?.success === false) {
    const data =
      payload && typeof payload === 'object' && 'data' in payload
        ? payload.data
        : undefined;
    const rawApiMessage =
      (typeof payload?.error?.message === 'string' && payload.error.message.trim()) ||
      (typeof payload?.message === 'string' && payload.message.trim()) ||
      (typeof payload?.error === 'string' && payload.error.trim()) ||
      response.statusText ||
      `HTTP ${response.status}`;

    if (response.status === 401) {
      if (!signal?.aborted) {
        notifyToast(rawApiMessage, 'error');
      }
      throw new CampaignRequestError(401, rawApiMessage, data);
    }
    if (!signal?.aborted) {
      notifyToast(rawApiMessage, 'error');
    }
    throw new CampaignRequestError(response.status, rawApiMessage, data);
  }

  if (
    operation.method !== 'GET' &&
    !signal?.aborted &&
    payload &&
    typeof payload === 'object' &&
    typeof payload.message === 'string' &&
    payload.message.trim()
  ) {
    notifyToast(payload.message.trim(), 'success');
  }

  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    if ('data' in payload) return (payload.data ?? null) as T;
    if ('result' in payload) return (payload.result ?? null) as T;
  }
  return (payload ?? null) as T;
}

// Typed helpers for all 19 Admin Campaign APIs
export const listCampaigns = (
  params: {
    status?: CampaignStatus | '';
    query?: string;
    campaignType?: CampaignType | '';
    campaignMode?: 'test' | 'live' | '';
    from?: string;
    to?: string;
    page?: number;
    size?: number;
    sort?: string;
  } = {},
  signal?: AbortSignal,
) =>
  campaignRequest<PageResponse<CampaignConfiguration>>(
    ADMIN_CAMPAIGN_OPERATIONS.listCampaigns,
    {},
    { page: 0, size: 20, ...params },
    undefined,
    signal,
  );

export const getCampaignDetails = (
  campaignId: number | string,
  signal?: AbortSignal,
) =>
  campaignRequest<CampaignDetails>(
    ADMIN_CAMPAIGN_OPERATIONS.getCampaignDetails,
    { campaignId: String(campaignId) },
    {},
    undefined,
    signal,
  );

export const createCampaign = (
  body: CreateCampaignRequest,
  signal?: AbortSignal,
) =>
  campaignRequest<CampaignDetails>(
    ADMIN_CAMPAIGN_OPERATIONS.createCampaign,
    {},
    {},
    body,
    signal,
  );

export const updateCampaign = (
  campaignId: number | string,
  body: UpdateCampaignRequest,
  signal?: AbortSignal,
) =>
  campaignRequest<CampaignDetails>(
    ADMIN_CAMPAIGN_OPERATIONS.updateCampaign,
    { campaignId: String(campaignId) },
    {},
    body,
    signal,
  );

export const updateCampaignStatus = (
  campaignId: number | string,
  version: number,
  status: 'ACTIVE' | 'INACTIVE',
  signal?: AbortSignal,
) =>
  campaignRequest<CampaignPublication>(
    ADMIN_CAMPAIGN_OPERATIONS.updateStatus,
    { campaignId: String(campaignId) },
    {},
    { version, status },
    signal,
  );

export const cancelCampaign = (
  campaignId: number | string,
  version: number,
  reason: string,
  signal?: AbortSignal,
) =>
  campaignRequest<CampaignConfiguration>(
    ADMIN_CAMPAIGN_OPERATIONS.cancelCampaign,
    { campaignId: String(campaignId) },
    {},
    { version, reason },
    signal,
  );

export const listLuckyDraws = (
  campaignId: number | string,
  signal?: AbortSignal,
) =>
  campaignRequest<DrawView[]>(
    ADMIN_CAMPAIGN_OPERATIONS.listLuckyDraws,
    { campaignId: String(campaignId) },
    {},
    undefined,
    signal,
  );

export const getLuckyDraw = (
  campaignId: number | string,
  luckyDrawId: number | string,
  signal?: AbortSignal,
) =>
  campaignRequest<DrawView>(
    ADMIN_CAMPAIGN_OPERATIONS.getLuckyDraw,
    { campaignId: String(campaignId), luckyDrawId: String(luckyDrawId) },
    {},
    undefined,
    signal,
  );

export const getLuckyDrawResults = (
  campaignId: number | string,
  luckyDrawId: number | string,
  page = 0,
  size = 20,
  signal?: AbortSignal,
) =>
  campaignRequest<LuckyDrawResults>(
    ADMIN_CAMPAIGN_OPERATIONS.getLuckyDrawResults,
    { campaignId: String(campaignId), luckyDrawId: String(luckyDrawId) },
    { page, size },
    undefined,
    signal,
  );

export const selectLuckyDrawWinner = (
  campaignId: number | string,
  luckyDrawId: number | string,
  expectedRank: number,
  idempotencyKey: string,
  signal?: AbortSignal,
) =>
  campaignRequest<ExecuteResult>(
    ADMIN_CAMPAIGN_OPERATIONS.selectWinner,
    { campaignId: String(campaignId), luckyDrawId: String(luckyDrawId) },
    {},
    { expectedRank, idempotencyKey },
    signal,
  );

export const announceLuckyDrawWinner = (
  campaignId: number | string,
  luckyDrawId: number | string,
  winnerId?: number,
  signal?: AbortSignal,
) =>
  campaignRequest<RevealResult>(
    ADMIN_CAMPAIGN_OPERATIONS.announceWinner,
    { campaignId: String(campaignId), luckyDrawId: String(luckyDrawId) },
    {},
    winnerId !== undefined ? { winnerId } : {},
    signal,
  );

export const listCampaignParticipants = (
  campaignId: number | string,
  params: { luckyDrawId?: number | string; page?: number; size?: number } = {},
  signal?: AbortSignal,
) =>
  campaignRequest<PageResponse<ParticipantView>>(
    ADMIN_CAMPAIGN_OPERATIONS.listParticipants,
    { campaignId: String(campaignId) },
    { page: 0, size: 50, ...params },
    undefined,
    signal,
  );

export const listCampaignPurchases = (
  campaignId: number | string,
  params: { luckyDrawId?: number | string; page?: number; size?: number } = {},
  signal?: AbortSignal,
) =>
  campaignRequest<PageResponse<AdminPurchaseRow>>(
    ADMIN_CAMPAIGN_OPERATIONS.listPurchases,
    { campaignId: String(campaignId) },
    { page: 0, size: 20, ...params },
    undefined,
    signal,
  );

export const getCampaignSummary = (
  campaignId: number | string,
  signal?: AbortSignal,
) =>
  campaignRequest<AdminDashboard>(
    ADMIN_CAMPAIGN_OPERATIONS.getSummary,
    { campaignId: String(campaignId) },
    {},
    undefined,
    signal,
  );

export const listPrizeDeliveries = (
  campaignId: number | string,
  page = 0,
  size = 20,
  signal?: AbortSignal,
) =>
  campaignRequest<PageResponse<PrizeDeliveryRecord>>(
    ADMIN_CAMPAIGN_OPERATIONS.listPrizeDeliveries,
    { campaignId: String(campaignId) },
    { page, size },
    undefined,
    signal,
  );

export const getPrizeDelivery = (
  campaignId: number | string,
  prizeDeliveryId: number | string,
  signal?: AbortSignal,
) =>
  campaignRequest<PrizeDeliveryView>(
    ADMIN_CAMPAIGN_OPERATIONS.getPrizeDelivery,
    {
      campaignId: String(campaignId),
      prizeDeliveryId: String(prizeDeliveryId),
    },
    {},
    undefined,
    signal,
  );

export const updatePrizeDeliveryStatus = (
  campaignId: number | string,
  prizeDeliveryId: number | string,
  body: PrizeDeliveryStatusUpdateRequest,
  signal?: AbortSignal,
) =>
  campaignRequest<PrizeDeliveryView>(
    ADMIN_CAMPAIGN_OPERATIONS.updatePrizeDeliveryStatus,
    {
      campaignId: String(campaignId),
      prizeDeliveryId: String(prizeDeliveryId),
    },
    {},
    body,
    signal,
  );

export const uploadCampaignBanner = (
  campaignId: number | string,
  params: {
    version: number;
    file: File;
    displayOrder: number;
    altText?: string;
    active?: boolean;
  },
  signal?: AbortSignal,
) => {
  const form = new FormData();
  form.append('file', params.file);
  return campaignRequest<CampaignBanner>(
    ADMIN_CAMPAIGN_OPERATIONS.uploadBanner,
    { campaignId: String(campaignId) },
    {
      version: params.version,
      displayOrder: params.displayOrder,
      altText: params.altText ?? '',
      active: params.active ?? true,
    },
    form,
    signal,
  );
};

export const previewCampaignBanner = (
  campaignId: number | string,
  bannerId: number | string,
  signal?: AbortSignal,
) =>
  campaignRequest<BannerPreview>(
    ADMIN_CAMPAIGN_OPERATIONS.previewBanner,
    { campaignId: String(campaignId), bannerId: String(bannerId) },
    {},
    undefined,
    signal,
  );

// ── Campaign Gifts APIs ──────────────────────────────────────────────────────

export const listCampaignGifts = (
  query: {
    query?: string;
    status?: CampaignGiftStatus | '';
    category?: string;
    page?: number;
    size?: number;
    sort?: string;
  } = {},
  signal?: AbortSignal,
) =>
  campaignRequest<PageResponse<CampaignGift>>(
    ADMIN_CAMPAIGN_OPERATIONS.listGifts,
    {},
    {
      query: query.query,
      status: query.status,
      category: query.category,
      page: query.page ?? 0,
      size: query.size ?? 20,
      sort: query.sort ?? 'id,DESC',
    },
    undefined,
    signal,
  );

export const createCampaignGift = (
  body: CreateCampaignGiftRequest,
  signal?: AbortSignal,
) =>
  campaignRequest<CampaignGift>(
    ADMIN_CAMPAIGN_OPERATIONS.createGift,
    {},
    {},
    body,
    signal,
  );

export const updateCampaignGift = (
  giftId: number | string,
  body: UpdateCampaignGiftRequest,
  signal?: AbortSignal,
) =>
  campaignRequest<CampaignGift>(
    ADMIN_CAMPAIGN_OPERATIONS.updateGift,
    { giftId: String(giftId) },
    {},
    body,
    signal,
  );

export const updateCampaignGiftStatus = (
  giftId: number | string,
  body: UpdateCampaignGiftStatusRequest,
  signal?: AbortSignal,
) =>
  campaignRequest<CampaignGift>(
    ADMIN_CAMPAIGN_OPERATIONS.updateGiftStatus,
    { giftId: String(giftId) },
    {},
    body,
    signal,
  );

export const uploadCampaignGiftImage = (
  giftId: number | string,
  viewType: GiftImageViewType,
  file: File,
  signal?: AbortSignal,
) => {
  const form = new FormData();
  form.append('file', file);
  return campaignRequest<CampaignGiftImageUploadResult>(
    ADMIN_CAMPAIGN_OPERATIONS.uploadGiftImage,
    { giftId: String(giftId) },
    { viewType },
    form,
    signal,
  );
};

export const getCampaignGiftImages = (
  giftId: number | string,
  signal?: AbortSignal,
) =>
  campaignRequest<CampaignGiftImages>(
    ADMIN_CAMPAIGN_OPERATIONS.getGiftImages,
    { giftId: String(giftId) },
    {},
    undefined,
    signal,
  );

export const adjustCampaignGiftStock = (
  giftId: number | string,
  body: AdjustGiftStockRequest,
  signal?: AbortSignal,
) =>
  campaignRequest<CampaignGiftInventory>(
    ADMIN_CAMPAIGN_OPERATIONS.adjustGiftStock,
    { giftId: String(giftId) },
    {},
    body,
    signal,
  );

export const updateCampaignGiftStockThreshold = (
  giftId: number | string,
  body: UpdateGiftStockThresholdRequest,
  signal?: AbortSignal,
) =>
  campaignRequest<CampaignGiftInventory>(
    ADMIN_CAMPAIGN_OPERATIONS.updateGiftStockThreshold,
    { giftId: String(giftId) },
    {},
    body,
    signal,
  );
