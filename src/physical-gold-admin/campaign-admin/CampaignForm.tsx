import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Button } from './ui/button';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from './ui/card';
import { Badge } from './ui/badge';
import { Input, Select, Textarea } from './ui/input';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gift,
  MapPin,
  Monitor,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Smartphone,
  Sparkles,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import { BannerManager, type QueuedBanner } from './BannerUpload';

import {
  CampaignRequestError,
  cancelCampaign,
  createCampaign,
  getCampaignDetails,
  listCampaignGifts,
  notifyToast,
  updateCampaign,
  updateCampaignStatus,
  uploadCampaignBanner,
} from './campaignApi';
import { resolveS3ImageUrl } from '../../PhysicalGold/physicalGoldData';
import { CatalogueThumbnail, CatalogueVariantPicker } from './EligibleProducts';
import {
  fromCampaignVariantViews,
  isCampaignEditable,
  type CatalogueVariantChoice,
} from './eligibility';
import type {
  CampaignDetails,
  CampaignGift,
  CampaignType,
  CampaignVisibility,
  CreateCampaignRequest,
  DeliveryCoverage,
  DeliveryLocationView,
  EligibilityMode,
  GiftPolicy,
  PaymentCutoffPolicy,
  PickupLocationView,
  RewardWrite,
  UpdateCampaignRequest,
} from './operations';

import { v4 as uuidv4 } from "uuid";

interface PrizeDraft {
  id: string;
  rank: number;
  productId: number | null;
  variantId: number | null;
  productName: string;
  sku: string;
  weight: string;
  image: string;
  quantity: number;
  expectedDeliveryDate: string;
}

interface GiftDraft {
  id: string;
  giftId: number;
  pickupLocationId?: number | null;
  quantityPerWinner: number;
  configuredStockLimit?: number | null;
  giftPolicy: GiftPolicy;
  active: boolean;
  giftName: string;
  giftCode: string;
  image: string;
}

interface FormState {
  code: string;
  name: string;
  description: string;
  sponsorName: string;
  sponsorDetails: string;
  campaignType: CampaignType;
  visibility: CampaignVisibility;
  campaignMode: 'test' | 'live';
  timezone: string;
  purchaseStartsAt: string;
  purchaseEndsAt: string;
  dailyPurchaseOpensAt: string;
  dailyPurchaseClosesAt: string;
  dailyDrawAt: string;
  rollingDrawAt: string;
  dailyDrawDayOffset: number;
  scheduleMode: 'DAILY_FIXED' | 'ROLLING_DAILY' | 'INTERVAL';
  drawIntervalMinutes: number;
  includePreviousWinners: boolean;
  singleDrawAt: string;
  winnerCount: number;
  eligibilityMode: EligibilityMode;
  minimumWeightGrams: string;
  paymentCutoffPolicy: PaymentCutoffPolicy;
  paymentGraceSeconds: number;
  drawExecutionMode: '' | 'AUTOMATIC' | 'MANUAL';
  announcementIntervalSeconds: string;
  termsAndConditions: string;
  homeDeliveryEnabled: boolean;
  deliveryCoverage: DeliveryCoverage;
  nomineeCollectionEnabled: boolean;
  selfPickupEnabled: boolean;
  freeDeliveryEnabled: boolean;
  paidDeliveryEnabled: boolean;
  defaultDeliveryCharge: number;
  currency: string;
  claimDeadlineAt: string;
  prizeDeliveryInstructions: string;
  deliveryLocations: DeliveryLocationView[];
  pickupLocations: PickupLocationView[];
  pickupGifts: GiftDraft[];
  eligibleVariants: CatalogueVariantChoice[];
  prizes: PrizeDraft[];
}

function toDatetimeLocal(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toOffsetIso(localValue: string): string | undefined {
  if (!localValue) return undefined;
  const date = new Date(localValue);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

function toTimeInput(value?: string | null): string {
  if (!value) return '';
  return value.slice(0, 5);
}

function toBackendTime(value: string): string | null {
  if (!value) return null;
  return value.length === 5 ? `${value}:00` : value;
}

const TIMEZONE_OPTIONS = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'Australia/Sydney',
];

function suggestedDays(form: FormState) {
  const days = (Date.parse(form.purchaseEndsAt) - Date.parse(form.purchaseStartsAt)) / 86_400_000;
  return days >= 1 ? Math.min(365, Math.floor(days)) : 2;
}

const DAY_MS = 86_400_000;
function previewSchedule(form: FormState, isWeekly: boolean, dailyWindows: boolean):
  { windows?: string[]; error?: string } | null {
  const drawTime = isWeekly ? form.dailyDrawAt : form.rollingDrawAt;
  if ((!dailyWindows && !drawTime) || !form.purchaseStartsAt || !form.purchaseEndsAt) return null;
  const start = Date.parse(form.purchaseStartsAt);
  const end = Date.parse(form.purchaseEndsAt);
  const day = DAY_MS;
  if (!(end > start)) return null;
  if (end - start > 365 * day) return { error: 'Campaigns can run for up to 365 days.' };
  // Match the backend calendar in the campaign zone, even if the browser uses another zone.
  const zone = new Intl.DateTimeFormat('sv-SE', {
    timeZone: form.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const wallTime = (ms: number) => Date.parse(zone.format(ms).replace(' ', 'T') + ':00Z');
  const label = new Intl.DateTimeFormat('en-IN', {
    timeZone: form.timezone, dateStyle: 'medium', timeStyle: 'short',
  });
  const [hour, minute] = drawTime.split(':').map(Number);
  const timeOfDay = (hour * 60 + minute) * 60000;
  const resolveTime = (target: number) => {
    const draw = target + (target - wallTime(target));
    const corrected = draw + (target - wallTime(draw));
    if (wallTime(corrected) !== target || wallTime(corrected - 3600000) === target ||
        wallTime(corrected + 3600000) === target) return null;
    return corrected;
  };
  const invalidTime = { error: 'Choose a draw time outside the daylight saving transition.' };
  if (dailyWindows) {
    if ((end - start) % day !== 0) return { error: 'Each purchase window must cover exactly 24 hours.' };
    const windows: string[] = [];
    let error: string | undefined;
    for (let open = start; open < end; open += day) {
      const close = open + day;
      const period = label.format(open) + ' to ' + label.format(close);
      const draw = drawTime ? resolveTime(Math.floor(wallTime(close) / day) * day + timeOfDay) : null;
      if (drawTime && draw === null) error = invalidTime.error;
      if (draw !== null && draw < close) error = 'Choose a draw time at or after the purchase cutoff on the same day.';
      windows.push(draw !== null && draw >= close ? period + ' | Draw at ' + label.format(draw) : period);
    }
    return { windows, error };
  }
  const first = Math.floor(wallTime(start) / day) * day + timeOfDay;
  const windows: string[] = [];
  const last = wallTime(end);
  for (let target = first; target <= last; target += (isWeekly ? 7 : 1) * day) {
    const corrected = resolveTime(target);
    if (corrected === null) return invalidTime;
    if (corrected < start + day || corrected > end) continue;
    windows.push(label.format(windows.length === 0 ? start : corrected - day) + ' to ' + label.format(corrected));
  }
  return windows.length ? { windows } : { error: 'No scheduled draw falls at least 24 hours after the start and within the campaign. Extend the end date or change the draw time.' };
}

function alignDailySchedule(form: FormState, days: string): FormState {
  const start = Date.parse(form.purchaseStartsAt);
  const count = Number(days);
  if (!Number.isFinite(start)) return { ...form, purchaseEndsAt: '' };
  const purchaseEndsAt = Number.isInteger(count) && count >= 1 && count <= 365
    ? toDatetimeLocal(new Date(start + count * DAY_MS).toISOString()) : '';
  return { ...form, purchaseEndsAt };
}

function emptyForm(): FormState {
  return {
    code: '',
    name: '',
    description: '',
    sponsorName: '',
    sponsorDetails: '',
    campaignType: 'WEEKLY',
    visibility: 'PUBLIC',
    campaignMode: 'live',
    timezone: 'Asia/Kolkata',
    purchaseStartsAt: '',
    purchaseEndsAt: '',
    dailyPurchaseOpensAt: '09:00',
    dailyPurchaseClosesAt: '18:00',
    dailyDrawAt: '19:00',
    rollingDrawAt: '',
    dailyDrawDayOffset: 0,
    scheduleMode: 'DAILY_FIXED',
    drawIntervalMinutes: 30,
    includePreviousWinners: false,
    singleDrawAt: '',
    winnerCount: 1,
    eligibilityMode: 'SINGLE_ORDER',
    minimumWeightGrams: '',
    paymentCutoffPolicy: 'STRICT',
    paymentGraceSeconds: 0,
    drawExecutionMode: '',
    announcementIntervalSeconds: '10',
    termsAndConditions: '',
    homeDeliveryEnabled: true,
    deliveryCoverage: 'SPECIFIC_LOCATIONS',
    nomineeCollectionEnabled: false,
    selfPickupEnabled: false,
    freeDeliveryEnabled: true,
    paidDeliveryEnabled: false,
    defaultDeliveryCharge: 0,
    currency: 'INR',
    claimDeadlineAt: '',
    prizeDeliveryInstructions: '',
    deliveryLocations: [],
    pickupLocations: [],
    pickupGifts: [],
    eligibleVariants: [],
    prizes: [
      {
        id: uuidv4(),
        rank: 1,
        productId: null,
        variantId: null,
        productName: '',
        sku: '',
        weight: '',
        image: '',
        quantity: 1,
        expectedDeliveryDate: '',
      },
    ],
  };
}

function formFromDetails(details: CampaignDetails): FormState {
  const c = details.configuration;
  const firstDraw = details.draws?.[0];
  const firstCfg = firstDraw?.configuration;
  const dc = details.deliveryConfiguration;
  const existingPrizes: PrizeDraft[] = (firstDraw?.catalogueRewards ?? []).map(p => ({
    id: uuidv4(),
    rank: p.rank,
    productId: p.productId,
    variantId: p.variantId,
    productName: p.productName || p.productNameSnapshot || `Variant #${p.variantId}`,
    sku: p.sku || p.skuSnapshot || '',
    weight: p.weightGrams != null ? String(p.weightGrams) : '',
    image: p.productImages?.[0]?.url ?? '',
    quantity: p.quantity || 1,
    expectedDeliveryDate: p.expectedDeliveryDate ?? '',
  }));

  const winnerCount = firstCfg?.winnerCount ?? Math.max(1, existingPrizes.length || 1);

  const hasAnyCollection = Boolean(
    dc?.homeDeliveryEnabled ||
      dc?.nomineeCollectionEnabled ||
      dc?.selfPickupEnabled,
  );
  const hasAnyFeeMode = Boolean(
    dc?.freeDeliveryEnabled || dc?.paidDeliveryEnabled,
  );

  return {
    code: c.code ?? '',
    name: c.name ?? '',
    description: c.description ?? '',
    sponsorName: c.sponsorName ?? '',
    sponsorDetails: c.sponsorDetails ?? '',
    campaignType: c.campaignType ?? 'WEEKLY',
    visibility: c.visibility ?? 'PUBLIC',
    campaignMode: String(c.campaignMode ?? '').trim().toUpperCase() === 'TEST' ? 'test' : 'live',
    timezone: c.timezone || 'Asia/Kolkata',
    purchaseStartsAt: toDatetimeLocal(c.purchaseStartsAt),
    purchaseEndsAt: toDatetimeLocal(c.purchaseEndsAt),
    dailyPurchaseOpensAt: toTimeInput(c.dailyPurchaseOpensAt) || '09:00',
    dailyPurchaseClosesAt: toTimeInput(c.dailyPurchaseClosesAt) || '18:00',
    dailyDrawAt: toTimeInput(c.dailyDrawAt) || '19:00',
    rollingDrawAt: c.campaignType === 'DAILY' && c.scheduleMode === 'ROLLING_DAILY' ? toTimeInput(c.dailyDrawAt) : '',
    dailyDrawDayOffset: c.dailyDrawDayOffset ?? 0,
    scheduleMode: c.scheduleMode ?? 'DAILY_FIXED',
    drawIntervalMinutes: c.drawIntervalMinutes ?? 30,
    includePreviousWinners: Boolean(c.includePreviousWinners),
    singleDrawAt: toDatetimeLocal(firstCfg?.scheduledDrawAt),
    winnerCount,
    eligibilityMode: c.eligibilityMode ?? 'SINGLE_ORDER',
    minimumWeightGrams: c.minimumWeightGrams != null ? String(c.minimumWeightGrams) : '',
    paymentCutoffPolicy: c.paymentCutoffPolicy ?? 'STRICT',
    paymentGraceSeconds: c.paymentGraceSeconds ?? 0,
    drawExecutionMode:
      c.drawExecutionMode === 'AUTOMATIC' || c.drawExecutionMode === 'MANUAL'
        ? c.drawExecutionMode
        : '',
    announcementIntervalSeconds:
      c.announcementIntervalSeconds != null ? String(c.announcementIntervalSeconds) : '10',
    termsAndConditions: c.termsAndConditions ?? '',
    homeDeliveryEnabled: hasAnyCollection ? Boolean(dc?.homeDeliveryEnabled) : true,
    deliveryCoverage:
      dc?.deliveryCoverage === 'ALL_INDIA' ? 'ALL_INDIA' : 'SPECIFIC_LOCATIONS',
    nomineeCollectionEnabled: Boolean(dc?.nomineeCollectionEnabled),
    selfPickupEnabled: Boolean(dc?.selfPickupEnabled),
    freeDeliveryEnabled: hasAnyFeeMode ? Boolean(dc?.freeDeliveryEnabled) : true,
    paidDeliveryEnabled: Boolean(dc?.paidDeliveryEnabled),
    defaultDeliveryCharge: dc?.defaultDeliveryCharge ?? 0,
    currency: dc?.currency || 'INR',
    claimDeadlineAt: toDatetimeLocal(dc?.claimDeadlineAt),
    prizeDeliveryInstructions: dc?.prizeDeliveryInstructions ?? '',
    deliveryLocations: (dc?.deliveryLocations ?? []).map(loc => ({
      ...loc,
      country: loc.country || 'India',
      state: loc.state || '',
      city: loc.city || '',
      postalCode: loc.postalCode || '',
      deliveryType: loc.deliveryType || 'FREE',
      deliveryCharge: loc.deliveryCharge ?? 0,
      nomineeAllowed: loc.nomineeAllowed ?? true,
      active: loc.active ?? true,
    })),
    pickupLocations: (dc?.pickupLocations ?? []).map((loc, idx) => ({
      ...loc,
      locationName: loc.locationName || '',
      addressLine: loc.addressLine || '',
      city: loc.city || '',
      state: loc.state || '',
      postalCode: loc.postalCode || '',
      contactNumber: loc.contactNumber || '',
      operatingHours: loc.operatingHours || '',
      pickupInstructions: loc.pickupInstructions || '',
      active: loc.active ?? true,
      displayOrder: loc.displayOrder ?? idx,
    })),
    pickupGifts: (dc?.pickupGifts ?? []).map(g => ({
      id: uuidv4(),
      giftId: g.giftId,
      pickupLocationId: g.pickupLocationId,
      quantityPerWinner: g.quantityPerWinner || 1,
      configuredStockLimit: g.configuredStockLimit,
      giftPolicy: g.giftPolicy ?? 'WHILE_STOCK_LASTS',
      active: g.active ?? true,
      giftName: g.giftName || g.giftNameSnapshot || g.productName || `Gift #${g.giftId}`,
      giftCode: g.giftCode || g.giftSkuSnapshot || g.sku || '',
      image:
        (g.images?.front ? resolveS3ImageUrl(g.images.front) : '') ||
        (g.productImages?.[0]?.url ? resolveS3ImageUrl(g.productImages[0].url) : '') ||
        '',
    })),
    eligibleVariants: fromCampaignVariantViews(details.eligibleVariants ?? []),
    prizes: existingPrizes,
  };
}

export function CampaignForm({
  initialDetails,
  onSaved,
  onCancel,
}: {
  initialDetails?: CampaignDetails;
  onSaved: (details: CampaignDetails) => void;
  onCancel?: () => void;
}) {
  const [details, setDetails] = useState<CampaignDetails | undefined>(initialDetails);
  const [form, setForm] = useState<FormState>(() =>
    initialDetails ? formFromDetails(initialDetails) : emptyForm(),
  );
  const [queuedBanners, setQueuedBanners] = useState<QueuedBanner[]>([]);
  const [removedBannerIds, setRemovedBannerIds] = useState<number[]>([]);
  const [pickingPrizeRank, setPickingPrizeRank] = useState<number | null>(null);
  const [pickingGift, setPickingGift] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveStep, setSaveStep] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [wizardStep, setWizardStep] = useState<number>(1);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const activateAfterSaveRef = useRef(false);

  const WIZARD_STEPS = [
    { id: 1, label: 'Basics' },
    { id: 2, label: 'Schedule' },
    { id: 3, label: 'Products & Prizes' },
    { id: 4, label: 'Delivery & Gifts' },
    { id: 5, label: 'Preview & Publish' },
  ] as const;

  function applySchedulePreset(preset: 'evening' | 'weekly') {
    if (!editable) return;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

    if (preset === 'evening') {
      const start = new Date(now.getTime() + 5 * 60_000);
      const end = new Date(now);
      end.setHours(20, 0, 0, 0);
      if (end <= start) end.setDate(end.getDate() + 1);
      const draw = new Date(end.getTime() + 30 * 60_000);
      setForm(prev => ({
        ...prev,
        campaignType: 'CUSTOM',
        purchaseStartsAt: fmt(start),
        purchaseEndsAt: fmt(end),
        singleDrawAt: fmt(draw),
      }));
      notifyToast('Applied Today Evening draw schedule.', 'success');
    } else {
      const start = new Date(now.getTime() + 5 * 60_000);
      const end = new Date(start.getTime() + 7 * 24 * 60 * 60_000);
      const drawTime = new Intl.DateTimeFormat('en-GB', {
        timeZone: form.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).format(start);
      setForm(prev => ({
        ...prev,
        campaignType: 'WEEKLY',
        purchaseStartsAt: fmt(start),
        purchaseEndsAt: fmt(end),
        dailyDrawAt: drawTime,
      }));
      notifyToast('Applied 7-day weekly campaign schedule.', 'success');
    }
  }

  function copyEligibleToRankOne() {
    const first = form.eligibleVariants[0];
    if (!first) return;
    const defaultDate = form.singleDrawAt
      ? form.singleDrawAt.slice(0, 10)
      : new Date(Date.now() + 3 * 24 * 60 * 60_000).toISOString().slice(0, 10);
    setForm(prev => ({
      ...prev,
      prizes: prev.prizes.map(p =>
        p.rank === 1
          ? {
              ...p,
              productId: first.productId,
              variantId: first.variantId,
              productName: first.productName,
              sku: first.sku,
              weight: first.weight,
              image: first.image,
              expectedDeliveryDate: p.expectedDeliveryDate || defaultDate,
            }
          : p,
      ),
    }));
    notifyToast(`Copied "${first.productName}" as Rank #1 Prize.`, 'success');
  }

  useEffect(() => {
    if (initialDetails) {
      setDetails(initialDetails);
      setDayInput(null);
      setForm(formFromDetails(initialDetails));
      setRemovedBannerIds([]);
      setQueuedBanners([]);
    }
  }, [initialDetails]);

  const isEdit = Boolean(details?.configuration?.id);
  const editable = !details || isCampaignEditable(details.configuration);
  const isDaily = form.campaignType === 'DAILY';
  const isWeekly = form.campaignType === 'WEEKLY';
  const recurring = isDaily || isWeekly;
  const rolling = isWeekly || (isDaily && form.scheduleMode === 'ROLLING_DAILY');
  const dailyRolling = rolling && isDaily;
  const [dayInput, setDayInput] = useState<string | null>(null);
  // Leave existing saved schedules intact until the admin edits their timing.
  const dailyWindows = dailyRolling && (dayInput !== null || !details ||
    (Date.parse(form.purchaseEndsAt) - Date.parse(form.purchaseStartsAt)) % DAY_MS === 0);
  const rollingPreview = useMemo(() => rolling ? previewSchedule(form, isWeekly, dailyWindows) : null,
    [rolling, isWeekly, dailyWindows, form.rollingDrawAt, form.dailyDrawAt, form.purchaseStartsAt, form.purchaseEndsAt, form.timezone]);
  const dayCount = dayInput ?? String(rollingPreview?.windows?.length ?? suggestedDays(form));
  const isInterval = isDaily && form.scheduleMode === 'INTERVAL';
  const intervalPreview = useMemo(() => {
    if (!isInterval || !form.purchaseStartsAt || !form.purchaseEndsAt) return null;
    const start = Date.parse(form.purchaseStartsAt);
    const end = Date.parse(form.purchaseEndsAt);
    if (!(end > start)) return null;
    const formatter = new Intl.DateTimeFormat('en-GB', { timeZone: form.timezone, dateStyle: 'short' });
    if (formatter.format(start) !== formatter.format(end))
      return { error: 'Interval draws must start and finish on the same day in the campaign time zone.' };
    const step = form.drawIntervalMinutes * 60000;
    if ((end - start) % step !== 0)
      return { error: 'Choose a duration that divides evenly into the draw interval.' };
    const time = new Intl.DateTimeFormat('en-IN', { timeZone: form.timezone, hour: 'numeric', minute: '2-digit' });
    return { times: Array.from({ length: (end - start) / step }, (_, i) => {
      const open = start + i * step;
      const close = time.format(open + step);
      return time.format(open) + ' to ' + close + ' | Draw at ' + close;
    }) };
  }, [isInterval, form.purchaseStartsAt, form.purchaseEndsAt, form.drawIntervalMinutes, form.timezone]);

  const firstIntervalDraw = useMemo(() => {
    if (!isInterval || !form.purchaseStartsAt) return '';
    const first = Date.parse(form.purchaseStartsAt) + form.drawIntervalMinutes * 60_000;
    return Number.isFinite(first) ? new Intl.DateTimeFormat('en-GB', {
      timeZone: form.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).format(first) : '';
  }, [isInterval, form.purchaseStartsAt, form.drawIntervalMinutes, form.timezone]);

  function moveIntervalSchedule(time: string) {
    if (!time || !firstIntervalDraw) return;
    const minutes = (value: string) => {
      const [hours, mins] = value.split(':').map(Number);
      return hours * 60 + mins;
    };
    // Interval draws are anchored to purchase start. Move both ends by the same amount.
    const shift = (minutes(time) - minutes(firstIntervalDraw)) * 60_000;
    const move = (value: string) => value ? toDatetimeLocal(new Date(Date.parse(value) + shift).toISOString()) : '';
    setForm(prev => ({
      ...prev, purchaseStartsAt: move(prev.purchaseStartsAt), purchaseEndsAt: move(prev.purchaseEndsAt),
    }));
  }

  const validPrizes = useMemo(
    () => form.prizes.filter(p => p.variantId != null && p.expectedDeliveryDate),
    [form.prizes],
  );

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    const next = { ...form, [key]: value };
    if (next.campaignType === 'DAILY' && next.scheduleMode === 'ROLLING_DAILY' &&
        ['scheduleMode', 'campaignType', 'purchaseStartsAt', 'timezone'].includes(key)) {
      const days = dailyRolling ? dayCount : String(suggestedDays(next));
      if (!dailyRolling && !next.purchaseStartsAt) {
        next.purchaseStartsAt = toDatetimeLocal(new Date(Date.now() + 5 * 60_000).toISOString());
      }
      setDayInput(days);
      setForm(alignDailySchedule(next, days));
      return;
    }
    setForm(prev => ({ ...prev, [key]: value }));
  }

  function syncWinnerCount(nextCount: number) {
    const count = Math.max(1, Math.min(100, nextCount || 1));
    setForm(prev => {
      const nextPrizes = [...prev.prizes];
      while (nextPrizes.length < count) {
        const rank = nextPrizes.length + 1;
        nextPrizes.push({
          id: uuidv4(),
          rank,
          productId: null,
          variantId: null,
          productName: '',
          sku: '',
          weight: '',
          image: '',
          quantity: 1,
          expectedDeliveryDate: '',
        });
      }
      return {
        ...prev,
        winnerCount: count,
        prizes: nextPrizes.slice(0, count),
      };
    });
  }

  const liveValidationErrors = useMemo(() => {
    const errors: string[] = [];
    if (form.purchaseStartsAt && form.purchaseEndsAt) {
      const start = new Date(form.purchaseStartsAt).getTime();
      const end = new Date(form.purchaseEndsAt).getTime();
      if (!Number.isNaN(start) && !Number.isNaN(end) && end <= start) {
        errors.push('Purchase end date/time must be greater than purchase start date/time.');
      }
    }
    if (rolling) {
      if (dailyRolling && !form.purchaseEndsAt && form.purchaseStartsAt) {
        errors.push('Enter between 1 and 365 whole days.');
      }
      if (rollingPreview?.error) errors.push(rollingPreview.error);
    } else if (isInterval) {
      if (intervalPreview?.error) errors.push(intervalPreview.error);
    } else if (isDaily) {
      if (
        form.dailyPurchaseOpensAt &&
        form.dailyPurchaseClosesAt &&
        form.dailyPurchaseClosesAt <= form.dailyPurchaseOpensAt
      ) {
        errors.push('Daily purchase close time must be greater than daily purchase open time.');
      }
      if (
        Number(form.dailyDrawDayOffset) === 0 &&
        form.dailyPurchaseClosesAt &&
        form.dailyDrawAt &&
        form.dailyDrawAt <= form.dailyPurchaseClosesAt
      ) {
        errors.push('Daily lucky draw time must be greater than daily purchase close time when day offset is 0.');
      }
    } else if (form.purchaseStartsAt && form.singleDrawAt) {
      const start = new Date(form.purchaseStartsAt).getTime();
      const draw = new Date(form.singleDrawAt).getTime();
      if (!Number.isNaN(start) && !Number.isNaN(draw) && draw <= start) {
        errors.push('Scheduled lucky draw date/time must be greater than purchase start date/time.');
      }
    }
    if (form.minimumWeightGrams !== '') {
      const minW = Number(form.minimumWeightGrams);
      if (!Number.isFinite(minW) || minW <= 0) {
        errors.push('Minimum qualifying weight (grams) must be greater than 0.');
      }
    }
    if (
      form.drawExecutionMode === 'AUTOMATIC' &&
      form.announcementIntervalSeconds !== ''
    ) {
      const iv = Number(form.announcementIntervalSeconds);
      if (!Number.isInteger(iv) || iv < 1) {
        errors.push('Announcement interval (seconds) must be at least 1 for automatic draws.');
      }
    }
    return errors;
  }, [
    form.purchaseStartsAt,
    form.purchaseEndsAt,
    form.dailyPurchaseOpensAt,
    form.dailyPurchaseClosesAt,
    form.dailyDrawAt,
    form.dailyDrawDayOffset,
    form.singleDrawAt,
    form.minimumWeightGrams,
    form.drawExecutionMode,
    form.announcementIntervalSeconds,
    isDaily, isInterval, intervalPreview, rolling, rollingPreview, dailyRolling, dayCount,
  ]);

  const deliveryLocations = form.deliveryLocations.filter(l => l.city || l.state || l.postalCode);
  const missingHomeDelivery =
    form.homeDeliveryEnabled &&
    form.deliveryCoverage === 'SPECIFIC_LOCATIONS' &&
    !deliveryLocations.some(l => l.active !== false && /^[1-9][0-9]{5}$/.test(l.postalCode ?? ''));
  const deliveryHint = 'Home delivery requires at least one active location with a valid 6-digit PIN code.';

  const readinessItems = [
    { label: 'Name & description', ok: Boolean(form.name.trim()), step: 1 },
    {
      label: 'Valid schedule, mode & min weight',
      ok:
        Boolean(form.purchaseStartsAt && form.purchaseEndsAt && form.minimumWeightGrams) &&
        Boolean(form.drawExecutionMode) &&
        liveValidationErrors.length === 0 &&
        (rolling ? Boolean(rollingPreview?.windows && (!dailyRolling || form.rollingDrawAt)) : isDaily || Boolean(form.singleDrawAt)) &&
        (form.drawExecutionMode !== 'AUTOMATIC' ||
          (Number.isInteger(Number(form.announcementIntervalSeconds)) &&
            Number(form.announcementIntervalSeconds) >= 1)),
      step: 2,
    },
    { label: `${form.eligibleVariants.length} eligible product(s)`, ok: form.eligibleVariants.length > 0, step: 3 },
    { label: `${validPrizes.length} rank prize(s) ready`, ok: validPrizes.length > 0, step: 3 },
    {
      label: missingHomeDelivery ? deliveryHint : 'Delivery / pickup configured',
      ok:
        (form.homeDeliveryEnabled || form.nomineeCollectionEnabled || form.selfPickupEnabled) &&
        !missingHomeDelivery &&
        (!form.selfPickupEnabled || form.pickupLocations.length > 0),
      step: 4,
    },
    {
      label: 'Terms & Conditions added',
      ok: Boolean(form.termsAndConditions.trim()),
      step: 5,
    },
  ];
  const allReady = readinessItems.every(item => item.ok);
  const previewBannerUrl = queuedBanners[0]?.previewUrl || '';

  function toggleCollectionMethod(
    key: 'homeDeliveryEnabled' | 'nomineeCollectionEnabled' | 'selfPickupEnabled',
    checked: boolean,
  ) {
    if (!checked) {
      const nextHome = key === 'homeDeliveryEnabled' ? false : form.homeDeliveryEnabled;
      const nextNominee =
        key === 'nomineeCollectionEnabled' ? false : form.nomineeCollectionEnabled;
      const nextSelf = key === 'selfPickupEnabled' ? false : form.selfPickupEnabled;
      if (!nextHome && !nextNominee && !nextSelf) {
        notifyToast('At least one prize collection method must remain selected.', 'warning');
        return;
      }
    }
    updateField(key, checked);
  }

  function toggleDeliveryFeeMode(
    key: 'freeDeliveryEnabled' | 'paidDeliveryEnabled',
    checked: boolean,
  ) {
    if (!checked && (form.homeDeliveryEnabled || form.nomineeCollectionEnabled)) {
      const nextFree = key === 'freeDeliveryEnabled' ? false : form.freeDeliveryEnabled;
      const nextPaid = key === 'paidDeliveryEnabled' ? false : form.paidDeliveryEnabled;
      if (!nextFree && !nextPaid) {
        notifyToast('At least one delivery fee option (Free or Paid) must remain selected.', 'warning');
        return;
      }
    }
    updateField(key, checked);
  }

  function validate(): string | null {
    if (!form.name.trim()) return 'Campaign name is required.';
    if (!form.termsAndConditions.trim()) return 'Terms and conditions are required.';
    if (!form.purchaseStartsAt || !form.purchaseEndsAt) {
      return 'Purchase start and end date/time are required.';
    }
    const start = new Date(form.purchaseStartsAt).getTime();
    const end = new Date(form.purchaseEndsAt).getTime();
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
      return 'Purchase end date/time must be greater than purchase start date/time.';
    }
    const minW = Number(form.minimumWeightGrams);
    if (!Number.isFinite(minW) || minW <= 0) {
      return 'Minimum qualifying weight (grams) must be greater than 0.';
    }
    if (rolling) {
      if (rollingPreview?.error) return rollingPreview.error;
      if (!rollingPreview?.windows || (dailyRolling && !form.rollingDrawAt)) return 'Enter the rolling draw time.';
    } else if (isInterval) {
      if (!intervalPreview?.times) return intervalPreview?.error ?? 'Check the interval schedule.';
    } else if (isDaily) {
      if (!form.dailyPurchaseOpensAt || !form.dailyPurchaseClosesAt || !form.dailyDrawAt) {
        return 'Daily campaigns require daily purchase open, close, and draw times.';
      }
      if (form.dailyPurchaseClosesAt <= form.dailyPurchaseOpensAt) {
        return 'Daily purchase close time must be greater than daily purchase open time.';
      }
      if (Number(form.dailyDrawDayOffset) === 0 && form.dailyDrawAt <= form.dailyPurchaseClosesAt) {
        return 'Daily lucky draw time must be greater than daily purchase close time when day offset is 0.';
      }
    } else {
      if (!form.singleDrawAt) {
        return 'Scheduled lucky draw date/time is required for single-draw campaigns.';
      }
      const draw = new Date(form.singleDrawAt).getTime();
      if (Number.isNaN(draw) || draw <= start) {
        return 'Scheduled lucky draw date/time must be greater than purchase start date/time.';
      }
    }
    if (form.winnerCount < 1) return 'Winner count must be at least 1.';
    if (!form.drawExecutionMode) {
      return 'Draw execution mode is required — please select Automatic or Manual.';
    }
    if (form.drawExecutionMode === 'AUTOMATIC') {
      const interval = Number(form.announcementIntervalSeconds);
      if (!Number.isInteger(interval) || interval < 1) {
        return 'Announcement interval (seconds) must be a whole number of at least 1 for automatic draws.';
      }
    }
    if (
      !form.homeDeliveryEnabled &&
      !form.nomineeCollectionEnabled &&
      !form.selfPickupEnabled
    ) {
      return 'Enable at least one prize collection method (Home Delivery, Nominee, or Self-Pickup).';
    }
    if (form.selfPickupEnabled && form.pickupLocations.length === 0) {
      return 'Self-pickup is enabled — add at least one pickup location.';
    }
    return null;
  }

  function buildConfigWrite() {
    return {
      code: form.code.trim() || undefined,
      name: form.name.trim(),
      description: form.description.trim() || null,
      sponsorName: form.sponsorName.trim() || null,
      sponsorDetails: form.sponsorDetails.trim() || null,
      termsAndConditions: form.termsAndConditions.trim(),
      campaignType: form.campaignType,
      purchaseStartsAt: toOffsetIso(form.purchaseStartsAt)!,
      purchaseEndsAt: toOffsetIso(form.purchaseEndsAt)!,
      minimumWeightGrams: Number(form.minimumWeightGrams),
      eligibilityMode: isInterval ? ('SINGLE_ORDER' as const) : form.eligibilityMode,
      scheduleMode: (rolling ? 'ROLLING_DAILY' : isDaily ? form.scheduleMode : 'DAILY_FIXED') as FormState['scheduleMode'],
      windowLengthMinutes: rolling ? 1440 : undefined,
      drawIntervalMinutes: isInterval ? form.drawIntervalMinutes : null,
      paymentCutoffPolicy: rolling || isInterval ? 'STRICT' as const : form.paymentCutoffPolicy,
      paymentGraceSeconds:
        !rolling && !isInterval && form.paymentCutoffPolicy === 'GRACE'
          ? Math.max(0, Number(form.paymentGraceSeconds) || 0)
          : 0,
      timezone: form.timezone.trim() || 'Asia/Kolkata',
      visibility: form.visibility,
      campaignMode: form.campaignMode,
      dailyPurchaseOpensAt: isDaily && !rolling && !isInterval ? toBackendTime(form.dailyPurchaseOpensAt) : null,
      dailyPurchaseClosesAt: isDaily && !rolling && !isInterval ? toBackendTime(form.dailyPurchaseClosesAt) : null,
      dailyDrawAt: recurring && !isInterval ? toBackendTime(dailyRolling ? form.rollingDrawAt : form.dailyDrawAt) : null,
      dailyDrawDayOffset: isDaily && !rolling && !isInterval ? Math.max(0, Number(form.dailyDrawDayOffset) || 0) : 0,
      includePreviousWinners: Boolean(form.includePreviousWinners),
      drawExecutionMode: form.drawExecutionMode as 'AUTOMATIC' | 'MANUAL',
      announcementIntervalSeconds:
        form.drawExecutionMode === 'AUTOMATIC'
          ? Math.max(1, Math.round(Number(form.announcementIntervalSeconds) || 10))
          : null,
    };
  }

  function buildPrizePayloads(): RewardWrite[] {
    return validPrizes.map(p => ({
      rank: p.rank,
      variantId: p.variantId!,
      quantity: Math.max(1, p.quantity || 1),
      expectedDeliveryDate: p.expectedDeliveryDate,
    }));
  }

  function buildDeliveryPayload() {
    return {
      config: {
        homeDeliveryEnabled: form.homeDeliveryEnabled,
        ...(form.homeDeliveryEnabled ? { deliveryCoverage: form.deliveryCoverage } : {}),
        nomineeCollectionEnabled: form.nomineeCollectionEnabled,
        selfPickupEnabled: form.selfPickupEnabled,
        freeDeliveryEnabled: form.freeDeliveryEnabled,
        paidDeliveryEnabled: form.paidDeliveryEnabled,
        defaultDeliveryCharge: Math.max(0, Number(form.defaultDeliveryCharge) || 0),
        currency: form.currency.trim() || 'INR',
        claimDeadlineAt: form.claimDeadlineAt ? toOffsetIso(form.claimDeadlineAt) ?? null : null,
        prizeDeliveryInstructions: form.prizeDeliveryInstructions.trim() || null,
      },
      deliveryLocations:
        form.homeDeliveryEnabled && form.deliveryCoverage === 'ALL_INDIA'
          ? []
          : deliveryLocations,
      pickupLocations: form.pickupLocations.filter(
        l => l.locationName.trim() && l.addressLine.trim(),
      ),
      pickupGifts: form.pickupGifts.map(g => ({
        giftId: g.giftId,
        pickupLocationId: g.pickupLocationId ?? null,
        quantityPerWinner: Math.max(1, g.quantityPerWinner || 1),
        configuredStockLimit: g.configuredStockLimit ?? null,
        giftPolicy: g.giftPolicy,
        active: g.active,
      })),
    };
  }

  async function uploadQueuedBanners(campaignId: number, startingVersion: number): Promise<number> {
    let version = startingVersion;
    for (let i = 0; i < queuedBanners.length; i++) {
      const item = queuedBanners[i];
      setSaveStep(`Uploading banner ${i + 1} of ${queuedBanners.length}…`);
      try {
        await uploadCampaignBanner(campaignId, {
          file: item.file,
          version,
          displayOrder: item.displayOrder,
          altText: item.altText || undefined,
          active: item.active,
        });
        version += 1;
        URL.revokeObjectURL(item.previewUrl);
      } catch (err) {
        setQueuedBanners(queuedBanners.slice(i));
        throw err;
      }
    }
    setQueuedBanners([]);
    return version;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      if (validationError.includes('name')) setWizardStep(1);
      else if (
        validationError.includes('Purchase') ||
        validationError.includes('weight') ||
        validationError.includes('draw') ||
        validationError.includes('Daily') ||
        validationError.includes('Winner') ||
        validationError.includes('execution mode') ||
        validationError.includes('Announcement interval')
      ) setWizardStep(2);
      else if (validationError.includes('pickup') || validationError.includes('collection')) setWizardStep(4);
      else if (validationError.includes('Terms')) setWizardStep(5);
      notifyToast(validationError, 'error');
      activateAfterSaveRef.current = false;
      return;
    }

    const shouldActivate = activateAfterSaveRef.current;
    activateAfterSaveRef.current = false;

    setSaving(true);
    let activeCampaignId = details?.configuration?.id;
    try {
      const configWrite = buildConfigWrite();
      const eligiblePayload = form.eligibleVariants.map(v => ({
        productId: v.productId,
        variantId: v.variantId,
      }));
      const prizePayloads = buildPrizePayloads();
      const deliveryPayload = buildDeliveryPayload();

      let currentDetails = details;

      if (!currentDetails) {
        // STEP 1: Create INACTIVE campaign with schedule, eligible variants, delivery configuration
        setSaveStep('Creating campaign configuration…');
        const scheduleVersion = eligiblePayload.length > 0 ? 1 : 0;
        const createPayload: CreateCampaignRequest = {
          configuration: configWrite,
          eligibleVariants: eligiblePayload.length > 0 ? eligiblePayload : undefined,
          schedule: {
            version: scheduleVersion,
            winnerCount: form.winnerCount,
            singleDrawAt: recurring ? null : toOffsetIso(form.singleDrawAt) ?? null,
          },
          deliveryConfiguration: deliveryPayload,
        };

        currentDetails = await createCampaign(createPayload);
        activeCampaignId = currentDetails.configuration.id;
        // Pin created INACTIVE campaign immediately so partial failures resume editing
        setDetails(currentDetails);

        // STEP 2: Attach rank-wise prizes to generated lucky draw(s) using authoritative version
        const drawIds = (currentDetails.draws ?? []).map(d => d.configuration.id);
        if (prizePayloads.length > 0 && drawIds.length > 0) {
          setSaveStep('Saving rank-wise winner prizes…');
          const v = currentDetails.configuration.version;
          const prizeUpdate: UpdateCampaignRequest = recurring
            ? {
                version: v,
                configuration: configWrite,
                bulkWinnerPrizes: {
                  version: v + 1,
                  drawIds,
                  winnerCount: form.winnerCount,
                  rewards: prizePayloads,
                },
              }
            : {
                version: v,
                configuration: configWrite,
                luckyDrawId: drawIds[0],
                luckyDrawRewards: {
                  version: v + 1,
                  winnerCount: form.winnerCount,
                  rewards: prizePayloads,
                },
              };
          currentDetails = await updateCampaign(currentDetails.configuration.id, prizeUpdate);
          setDetails(currentDetails);
        }

        // STEP 3: Upload queued banners
        if (queuedBanners.length > 0) {
          await uploadQueuedBanners(
            currentDetails.configuration.id,
            currentDetails.configuration.version,
          );
        }

        // STEP 4: Refresh authoritative campaign details
        setSaveStep('Refreshing saved campaign…');
        let refreshed = await getCampaignDetails(currentDetails.configuration.id);
        if (shouldActivate && refreshed.configuration.status === 'INACTIVE') {
          setSaveStep('Activating campaign…');
          await updateCampaignStatus(
            refreshed.configuration.id,
            refreshed.configuration.version,
            'ACTIVE',
          );
          refreshed = await getCampaignDetails(refreshed.configuration.id);
        }
        setDetails(refreshed);
        setForm(formFromDetails(refreshed));
        onSaved(refreshed);
      } else {
        // UPDATE existing campaign: Step 1 updates config, eligible variants, schedule, delivery & banner removals
        setSaveStep('Updating campaign configuration…');
        const v = currentDetails.configuration.version;
        const scheduleVersion = v + 1 + (eligiblePayload.length > 0 ? 1 : 0);

        const updatePayload: UpdateCampaignRequest = {
          version: v,
          configuration: configWrite,
          deliveryConfiguration: deliveryPayload,
          banners:
            removedBannerIds.length > 0 ? { removeBannerIds: removedBannerIds } : undefined,
        };

        if (editable) {
          if (eligiblePayload.length > 0) {
            updatePayload.eligibleVariants = eligiblePayload;
          }
          updatePayload.schedule = {
            version: scheduleVersion,
            winnerCount: form.winnerCount,
            singleDrawAt: recurring ? null : toOffsetIso(form.singleDrawAt) ?? null,
          };
        }

        currentDetails = await updateCampaign(currentDetails.configuration.id, updatePayload);
        setDetails(currentDetails);
        setRemovedBannerIds([]);

        // Step 2: Update rank-wise prizes using authoritative post-schedule version & draw IDs
        const drawIds = (currentDetails.draws ?? []).map(d => d.configuration.id);
        if (editable && prizePayloads.length > 0 && drawIds.length > 0) {
          setSaveStep('Updating rank-wise winner prizes…');
          const pv = currentDetails.configuration.version;
          const prizeUpdate: UpdateCampaignRequest = recurring
            ? {
                version: pv,
                configuration: configWrite,
                bulkWinnerPrizes: {
                  version: pv + 1,
                  drawIds,
                  winnerCount: form.winnerCount,
                  rewards: prizePayloads,
                },
              }
            : {
                version: pv,
                configuration: configWrite,
                luckyDrawId: drawIds[0],
                luckyDrawRewards: {
                  version: pv + 1,
                  winnerCount: form.winnerCount,
                  rewards: prizePayloads,
                },
              };
          currentDetails = await updateCampaign(currentDetails.configuration.id, prizeUpdate);
          setDetails(currentDetails);
        }

        if (queuedBanners.length > 0) {
          await uploadQueuedBanners(
            currentDetails.configuration.id,
            currentDetails.configuration.version,
          );
        }

        setSaveStep('Refreshing campaign details…');
        let refreshed = await getCampaignDetails(currentDetails.configuration.id);
        if (shouldActivate && refreshed.configuration.status === 'INACTIVE') {
          setSaveStep('Activating campaign…');
          await updateCampaignStatus(
            refreshed.configuration.id,
            refreshed.configuration.version,
            'ACTIVE',
          );
          refreshed = await getCampaignDetails(refreshed.configuration.id);
        }
        setDetails(refreshed);
        setForm(formFromDetails(refreshed));
        onSaved(refreshed);
      }
    } catch (err) {
      const recoveryId = activeCampaignId ?? details?.configuration?.id;
      if (recoveryId) {
        try {
          const latest = await getCampaignDetails(recoveryId);
          setDetails(latest);
          if (err instanceof CampaignRequestError && err.status === 409) {
            setForm(formFromDetails(latest));
          }
        } catch {
          // ignore refresh failure
        }
      }
      if (!(err instanceof CampaignRequestError) && err instanceof Error && err.message) {
        notifyToast(err.message, 'error');
      }
    } finally {
      setSaving(false);
      setSaveStep('');
    }
  }

  async function handleStatusTransition(target: 'ACTIVE' | 'INACTIVE') {
    if (!details) return;
    if (target === 'ACTIVE' && missingHomeDelivery) {
      setWizardStep(4);
      notifyToast(deliveryHint, 'error');
      return;
    }
    setStatusBusy(true);
    try {
      await updateCampaignStatus(
        details.configuration.id,
        details.configuration.version,
        target,
      );
      const refreshed = await getCampaignDetails(details.configuration.id);
      setDetails(refreshed);
      setForm(formFromDetails(refreshed));
      onSaved(refreshed);
    } catch (err) {
      if (err instanceof CampaignRequestError && err.status === 409) {
        try {
          const latest = await getCampaignDetails(details.configuration.id);
          setDetails(latest);
          setForm(formFromDetails(latest));
        } catch {
          // ignore
        }
      } else if (err instanceof Error && err.message) {
        notifyToast(err.message, 'error');
      }
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleCancelCampaign() {
    if (!details) return;
    if (!cancelReason.trim()) {
      notifyToast('Please enter a cancellation reason.', 'error');
      return;
    }
    setStatusBusy(true);
    try {
      await cancelCampaign(
        details.configuration.id,
        details.configuration.version,
        cancelReason.trim(),
      );
      const refreshed = await getCampaignDetails(details.configuration.id);
      setDetails(refreshed);
      setForm(formFromDetails(refreshed));
      setShowCancelBox(false);
      setCancelReason('');
      onSaved(refreshed);
    } catch (err) {
      if (!(err instanceof CampaignRequestError) && err instanceof Error && err.message) {
        notifyToast(err.message, 'error');
      }
    } finally {
      setStatusBusy(false);
    }
  }

  return (
    <form className="ca-stack" noValidate onSubmit={e => void handleSubmit(e)}>
      {/* 5-Step Guided Wizard Stepper */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          {WIZARD_STEPS.map((step, idx) => {
            const active = wizardStep === step.id;
            const completed =
              step.id === 1
                ? Boolean(form.name.trim())
                : step.id === 2
                  ? readinessItems[1].ok
                  : step.id === 3
                    ? readinessItems[2].ok && readinessItems[3].ok
                    : step.id === 4
                      ? readinessItems[4].ok
                      : readinessItems[5].ok;
            return (
              <div key={step.id} className="flex items-center gap-2 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setWizardStep(step.id)}
                  className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors w-full text-left cursor-pointer ${
                    active
                      ? 'bg-[#6339b4] text-white shadow-sm'
                      : completed
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                        : 'bg-[#faf8fd] text-[#635a73] border border-[#e4ddef] hover:border-[#cbb8ef]'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : completed
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#e4ddef] text-[#3a2b56]'
                    }`}
                  >
                    {completed && !active ? '✓' : step.id}
                  </span>
                  <span className="truncate">{step.label}</span>
                </button>
                {idx < WIZARD_STEPS.length - 1 && (
                  <ChevronRight size={14} className="hidden md:block shrink-0 text-slate-300" aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {details && (
        <Card>
          <CardHeader>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>{details.configuration.name}</CardTitle>
                <Badge
                  variant={
                    details.configuration.status === 'ACTIVE'
                      ? 'success'
                      : details.configuration.status === 'CANCELLED'
                        ? 'destructive'
                        : 'secondary'
                  }
                >
                  {details.configuration.status}
                </Badge>
              </div>
              <CardDescription className="mt-1">
                Code: <strong>{details.configuration.code}</strong> · ID #
                {details.configuration.id} · Version {details.configuration.version} ·{' '}
                {details.draws.length} lucky draw(s)
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {details.configuration.status === 'INACTIVE' && (
                <Button
                  size="sm"
                  disabled={statusBusy || saving}
                  onClick={() => void handleStatusTransition('ACTIVE')}
                >
                  <CheckCircle2 size={15} aria-hidden="true" /> Activate
                </Button>
              )}
              {details.configuration.status === 'ACTIVE' && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={statusBusy || saving}
                  onClick={() => void handleStatusTransition('INACTIVE')}
                >
                  <RefreshCw size={15} aria-hidden="true" /> Deactivate
                </Button>
              )}
              {(details.configuration.status === 'INACTIVE' ||
                details.configuration.status === 'ACTIVE') && (
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={statusBusy || saving}
                  onClick={() => setShowCancelBox(v => !v)}
                >
                  <XCircle size={15} aria-hidden="true" /> Cancel campaign
                </Button>
              )}
            </div>
          </CardHeader>

          {showCancelBox && (
            <div className="ca-inline-panel">
              <label className="ca-wide">
                Cancellation Reason (Required)
                <Input
                  type="text"
                  value={cancelReason}
                  onChange={e => setCancelReason(e.target.value)}
                  placeholder="Explain why this campaign is being cancelled…"
                />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={statusBusy}
                  onClick={() => void handleCancelCampaign()}
                >
                  Confirm cancel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowCancelBox(false)}
                >
                  Close
                </Button>
              </div>
            </div>
          )}

        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_330px] items-start">
        <div className="ca-stack min-w-0">
      {/* 1. Core details */}
      <div className={wizardStep === 1 ? 'ca-stack' : 'hidden'}>
      <Card>
        <CardHeader>
          <CardTitle>1. Campaign Details</CardTitle>
          {!editable && (
            <Badge>Active/Closed — schedule &amp; eligibility locked</Badge>
          )}
        </CardHeader>
        <div className="ca-form-grid">
          <label className="ca-wide">
            Campaign Name *
            <Input
              type="text"
              required
              maxLength={200}
              value={form.name}
              onChange={e => updateField('name', e.target.value)}
              placeholder="e.g. Akshaya Tritiya Gold Lucky Draw"
            />
          </label>
          <label>
            Campaign Code (Optional)
            <Input
              type="text"
              maxLength={64}
              disabled={!editable}
              value={form.code}
              onChange={e => updateField('code', e.target.value)}
              placeholder="Auto-generated if blank"
            />
          </label>
          <label>
            Sponsor Name
            <Input
              type="text"
              maxLength={200}
              value={form.sponsorName}
              onChange={e => updateField('sponsorName', e.target.value)}
              placeholder="e.g. OxyGold Jewellers"
            />
          </label>
          <label>
            Sponsor Details
            <Input
              type="text"
              maxLength={300}
              value={form.sponsorDetails}
              onChange={e => updateField('sponsorDetails', e.target.value)}
              placeholder="Sponsor tagline or partner info"
            />
          </label>
          <label>
            Campaign Type *
            <Select
              value={form.campaignType}
              disabled={!editable}
              onChange={e => updateField('campaignType', e.target.value as CampaignType)}
            >
              <option value="DAILY">DAILY</option>
              <option value="WEEKLY">WEEKLY</option>
              <option value="MONTHLY">MONTHLY</option>
              <option value="CUSTOM">CUSTOM</option>
            </Select>
          </label>
          <label>
            Visibility *
            <Select
              value={form.visibility}
              onChange={e => updateField('visibility', e.target.value as CampaignVisibility)}
            >
              <option value="PUBLIC">PUBLIC</option>
              <option value="HIDDEN">HIDDEN</option>
            </Select>
          </label>
          <label>
            Campaign Mode *
            <Select
              value={form.campaignMode}
              onChange={e => updateField('campaignMode', e.target.value as 'test' | 'live')}
              required
            >
              <option value="live">Live</option>
              <option value="test">Test</option>
            </Select>
          </label>
          <label>
            Timezone
            <Select
              value={form.timezone || 'Asia/Kolkata'}
              disabled={!editable}
              onChange={e => updateField('timezone', e.target.value)}
            >
              {(TIMEZONE_OPTIONS.includes(form.timezone)
                ? TIMEZONE_OPTIONS
                : [form.timezone, ...TIMEZONE_OPTIONS].filter(Boolean)
              ).map(tz => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
          </label>
          <label className="ca-wide">
            Description
            <Textarea
              rows={3}
              value={form.description}
              onChange={e => updateField('description', e.target.value)}
              placeholder="Describe campaign rules, prizes, and eligibility for customers…"
            />
          </label>
        </div>
      </Card>
      </div>

      {/* 2. Schedule & Eligibility */}
      <div className={wizardStep === 2 ? 'ca-stack' : 'hidden'}>
      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle>2. Schedule, Eligibility &amp; Payment Cutoff</CardTitle>
            {editable && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-medium text-[#635a73]">Quick presets:</span>
                <Button type="button" variant="outline" size="sm" onClick={() => applySchedulePreset('evening')}>
                  Today Evening
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => applySchedulePreset('weekly')}>
                  7-Day Weekly
                </Button>
              </div>
            )}
          </div>
        </CardHeader>
        {liveValidationErrors.length > 0 && (
          <div
            className="mx-5 mt-4 rounded-xl border border-[#f3c4c4] bg-[#fff5f5] px-4 py-3 text-xs text-[#b42318]"
            role="alert"
          >
            <strong className="font-semibold">Please fix the following schedule/weight inputs:</strong>
            <ul className="mt-1 list-disc pl-4 space-y-0.5">
              {liveValidationErrors.map((msg, idx) => (
                <li key={idx}>{msg}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="ca-form-grid">
          <label>
            Purchase Starts At *
            <Input
              type="datetime-local"
              required
              disabled={!editable}
              value={form.purchaseStartsAt}
              onChange={e => updateField('purchaseStartsAt', e.target.value)}
            />
          </label>
          {dailyRolling && (
            <label>
              Campaign days (one draw per day) *
              <Input type="number" required min={1} max={365} step={1} disabled={!editable}
                value={dayCount} onChange={e => {
                  const days = e.target.value;
                  setDayInput(days);
                  setForm(prev => alignDailySchedule(prev, days));
                }} />
            </label>
          )}
          <label>
            {dailyRolling ? 'Purchase Ends At (final cutoff)' : 'Purchase Ends At *'}
            <Input
              type="datetime-local"
              required
              disabled={!editable}
              min={form.purchaseStartsAt || undefined}
              readOnly={dailyRolling}
              value={form.purchaseEndsAt}
              onChange={e => updateField('purchaseEndsAt', e.target.value)}
            />
          </label>

          {isDaily && (
            <label>
              Draw schedule
              <Select value={form.scheduleMode} disabled={!editable}
                onChange={e => updateField('scheduleMode', e.target.value as typeof form.scheduleMode)}>
                <option value="DAILY_FIXED">Daily fixed</option>
                <option value="ROLLING_DAILY">Rolling daily (24-hour buying window)</option>
                <option value="INTERVAL">Interval (multiple draws per day)</option>
              </Select>
            </label>
          )}
          {rolling ? (
            <>
              <label>
                {isWeekly ? 'Weekly' : 'Daily'} draw time ({form.timezone}) *
                <Input type="time" required disabled={!editable}
                  value={dailyRolling ? form.rollingDrawAt : form.dailyDrawAt}
                  onChange={e => updateField(dailyRolling ? 'rollingDrawAt' : 'dailyDrawAt', e.target.value)} />
              </label>
              <div className="col-span-full rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-stone-800" aria-live="polite">
                <strong>24-hour buying window &middot; {isWeekly ? 'Every 7 days on the campaign start weekday' : 'Every day'}</strong>
                {dailyWindows ? (
                  <p>Choose the daily draw time at or after the purchase cutoff. Each buying window stays open for 24 hours.</p>
                ) : (
                  <p>The first buying window opens when the campaign starts. The first draw runs at the scheduled time after at least 24 hours. Payment must be verified before the draw.</p>
                )}
                {isWeekly && <p>Purchases outside these windows do not qualify for this campaign.</p>}
                {rollingPreview?.windows && <>
                  <p className="mt-2 font-semibold">{rollingPreview.windows.length} scheduled {rollingPreview.windows.length === 1 ? 'draw' : 'draws'} ({form.timezone})</p>
                  <ol className="mt-1 max-h-40 overflow-auto">
                    {rollingPreview.windows.map((window, index) => <li key={window}>#{index + 1} {window}</li>)}
                  </ol>
                </>}
              </div>
            </>
          ) : isInterval ? (
            <>
              <label>
                Draw every
                <Select value={String(form.drawIntervalMinutes)} disabled={!editable}
                  onChange={e => updateField('drawIntervalMinutes', Number(e.target.value))}>
                  {[5, 10, 15, 30, 60].map(minutes =>
                    <option key={minutes} value={minutes}>{minutes} minutes</option>)}
                </Select>
              </label>
              <label>
                First draw time ({form.timezone})
                <Input type="time" disabled={!editable || !firstIntervalDraw} value={firstIntervalDraw}
                  onChange={e => moveIntervalSchedule(e.target.value)} />
                <span className="text-xs font-normal">Changing this time moves both purchase dates and keeps the same duration.</span>
              </label>
              <div className="col-span-full rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-stone-800" aria-live="polite">
                <strong>{intervalPreview?.times ? intervalPreview.times.length + (intervalPreview.times.length === 1 ? ' scheduled draw' : ' scheduled draws') : 'Interval schedule'} &middot; {form.timezone}</strong>
                <p className="mt-1 text-xs">Each draw counts only purchases verified within its window. At draw time the next window begins. The last draw is at the campaign end.</p>
                {intervalPreview?.times && (
                  <ol className="mt-2 max-h-40 space-y-1 overflow-auto">
                    {intervalPreview.times.map((time, i) => <li key={i} className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs">
                      <span className="mr-2 text-stone-500">#{i + 1}</span>{time}
                    </li>)}
                  </ol>
                )}
              </div>
            </>
          ) : isDaily ? (
            <>
              <label>
                Daily Purchase Opens At *
                <Input
                  type="time"
                  required
                  disabled={!editable}
                  value={form.dailyPurchaseOpensAt}
                  onChange={e => updateField('dailyPurchaseOpensAt', e.target.value)}
                />
              </label>
              <label>
                Daily Purchase Closes At *
                <Input
                  type="time"
                  required
                  disabled={!editable}
                  value={form.dailyPurchaseClosesAt}
                  onChange={e => updateField('dailyPurchaseClosesAt', e.target.value)}
                />
              </label>
              <label>
                Daily Lucky Draw Time *
                <Input
                  type="time"
                  required
                  disabled={!editable}
                  value={form.dailyDrawAt}
                  onChange={e => updateField('dailyDrawAt', e.target.value)}
                />
              </label>
              <label>
                Daily Draw Day Offset
                <Input
                  type="number"
                  min={0}
                  max={7}
                  disabled={!editable}
                  value={form.dailyDrawDayOffset}
                  onChange={e => updateField('dailyDrawDayOffset', Number(e.target.value) || 0)}
                />
              </label>
            </>
          ) : (
            <label>
              Scheduled Lucky Draw Date &amp; Time *
              <Input
                type="datetime-local"
                required
                disabled={!editable}
                value={form.singleDrawAt}
                onChange={e => updateField('singleDrawAt', e.target.value)}
              />
            </label>
          )}

          <div className="col-span-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <label
              htmlFor="includePreviousWinners"
              style={{ display: 'grid', gridTemplateColumns: '16px minmax(0, 1fr)', alignItems: 'start', gap: '10px', cursor: editable ? 'pointer' : 'default' }}
            >
              <input
                id="includePreviousWinners"
                type="checkbox"
                disabled={!editable}
                checked={form.includePreviousWinners}
                onChange={e => updateField('includePreviousWinners', e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#6339b4]"
                style={{ width: '16px', height: '16px', minHeight: '16px' }}
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900">
                  Include previous winners in daily draws
                </span>
                <span className="mt-0.5 block text-xs font-normal leading-relaxed text-slate-600">
                  Unchecked: once a customer wins they are excluded from later draws. Checked: past winners can participate again if they make a qualifying purchase.
                </span>
              </span>
            </label>
          </div>

          <label>
            Winner Count per Draw *
            <Input
              type="number"
              min={1}
              max={100}
              disabled={!editable}
              value={form.winnerCount}
              onChange={e => syncWinnerCount(Number(e.target.value))}
            />
          </label>

          <label>
            Eligibility Mode *
            <Select
              value={isInterval ? 'SINGLE_ORDER' : form.eligibilityMode}
              disabled={!editable || isInterval}
              onChange={e => updateField('eligibilityMode', e.target.value as EligibilityMode)}
            >
              <option value="SINGLE_ORDER">SINGLE_ORDER</option>
              <option value="CUMULATIVE">CUMULATIVE</option>
            </Select>
          </label>

          <label>
            Minimum Qualifying Weight (Grams) *
            <Input
              type="number"
              step="0.001"
              min="0.001"
              required
              disabled={!editable}
              value={form.minimumWeightGrams}
              onChange={e => updateField('minimumWeightGrams', e.target.value)}
              placeholder="e.g. 2.000"
            />
          </label>

          <label>
            Payment Cutoff Policy *
            <Select
              value={rolling || isInterval ? 'STRICT' : form.paymentCutoffPolicy}
              disabled={!editable || rolling || isInterval}
              onChange={e =>
                updateField('paymentCutoffPolicy', e.target.value as PaymentCutoffPolicy)
              }
            >
              <option value="STRICT">STRICT</option>
              <option value="GRACE">GRACE</option>
            </Select>
          </label>

          {!rolling && !isInterval && form.paymentCutoffPolicy === 'GRACE' && (
            <label>
              Payment Grace Window (Seconds)
              <Input
                type="number"
                min={0}
                disabled={!editable}
                value={form.paymentGraceSeconds}
                onChange={e => updateField('paymentGraceSeconds', Number(e.target.value) || 0)}
              />
            </label>
          )}

          <fieldset
            className="col-span-full rounded-xl border border-amber-200/80 bg-amber-50/40 p-4"
            disabled={!editable}
          >
            <legend className="px-1.5 text-sm font-semibold text-zinc-900">
              Draw Execution Mode <span className="text-rose-600">*</span>
            </legend>
            <p className="mb-3 text-xs text-zinc-600">
              Choose whether winners are drawn on schedule or started manually by an admin.
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              <label
                className={`group relative flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-4 transition-colors ${
                  form.drawExecutionMode === 'AUTOMATIC'
                    ? 'border-amber-500 shadow-sm ring-1 ring-amber-400/50'
                    : 'border-zinc-200 hover:border-amber-300'
                }`}
              >
                <input
                  type="radio"
                  name="drawExecutionMode"
                  value="AUTOMATIC"
                  required
                  checked={form.drawExecutionMode === 'AUTOMATIC'}
                  onChange={() => {
                    updateField('drawExecutionMode', 'AUTOMATIC');
                    if (!form.announcementIntervalSeconds) {
                      updateField('announcementIntervalSeconds', '10');
                    }
                  }}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-amber-500/30 ${
                    form.drawExecutionMode === 'AUTOMATIC'
                      ? 'border-amber-600'
                      : 'border-zinc-300 group-hover:border-amber-400'
                  }`}
                >
                  {form.drawExecutionMode === 'AUTOMATIC' && (
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
                  )}
                </span>
                <span className="min-w-0">
                  <strong className="block text-sm font-semibold text-zinc-900">Automatic</strong>
                  <small className="mt-1 block max-w-prose text-xs leading-5 text-zinc-600">
                    Runs on schedule and announces winners at the configured interval.
                  </small>
                </span>
              </label>

              <label
                className={`group relative flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-4 transition-colors ${
                  form.drawExecutionMode === 'MANUAL'
                    ? 'border-amber-500 shadow-sm ring-1 ring-amber-400/50'
                    : 'border-zinc-200 hover:border-amber-300'
                }`}
              >
                <input
                  type="radio"
                  name="drawExecutionMode"
                  value="MANUAL"
                  required
                  checked={form.drawExecutionMode === 'MANUAL'}
                  onChange={() => updateField('drawExecutionMode', 'MANUAL')}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-amber-500/30 ${
                    form.drawExecutionMode === 'MANUAL'
                      ? 'border-amber-600'
                      : 'border-zinc-300 group-hover:border-amber-400'
                  }`}
                >
                  {form.drawExecutionMode === 'MANUAL' && (
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
                  )}
                </span>
                <span className="min-w-0">
                  <strong className="block text-sm font-semibold text-zinc-900">Manual</strong>
                  <small className="mt-1 block max-w-prose text-xs leading-5 text-zinc-600">
                    Admin starts the draw and announces each winner manually.
                  </small>
                </span>
              </label>
            </div>

            {!form.drawExecutionMode && (
              <p className="mt-2 text-xs font-medium text-rose-600">
                Please select either Automatic or Manual before saving.
              </p>
            )}

            {form.drawExecutionMode === 'AUTOMATIC' && (
              <label className="mt-3 block max-w-xs text-xs font-semibold text-zinc-800">
                Announcement Interval (Seconds) *
                <Input
                  type="number"
                  min={1}
                  step={1}
                  required
                  disabled={!editable}
                  value={form.announcementIntervalSeconds}
                  onChange={e => updateField('announcementIntervalSeconds', e.target.value)}
                  className="mt-1"
                  placeholder="10"
                />
              </label>
            )}
          </fieldset>
        </div>
      </Card>
      </div>

      {/* 3. Eligible Purchase Products */}
      <div className={wizardStep === 3 ? 'ca-stack' : 'hidden'}>
      <CatalogueVariantPicker
        mode="multi"
        title="3. Eligible Purchase Products"
        description="Select products and variants customers must purchase to qualify for this campaign."
        disabled={!editable}
        selected={form.eligibleVariants}
        onChangeSelected={items => updateField('eligibleVariants', items)}
      />

      {/* 4. Rank-wise Winner Prizes */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <Trophy size={17} aria-hidden="true" />
              <span>4. Rank-Wise Winner Prizes</span>
            </CardTitle>
            <CardDescription className="mt-1">
              Assign a catalogue product variant, quantity and expected delivery date for each
              winner rank.
            </CardDescription>
          </div>
          {editable && (
            <div className="flex flex-wrap items-center gap-2">
              {form.eligibleVariants.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={copyEligibleToRankOne}
                >
                  <Sparkles size={14} aria-hidden="true" /> Use Eligible Product as Rank #1
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => syncWinnerCount(form.winnerCount + 1)}
              >
                <Plus size={14} aria-hidden="true" /> Add rank
              </Button>
            </div>
          )}
        </CardHeader>

        <div className="ca-stack" style={{ padding: 16 }}>
          {form.prizes.map(prize => (
            <div key={prize.id} className="ca-subcard">
              <div className="ca-card-head" style={{ padding: '10px 14px' }}>
                <strong>Rank #{prize.rank}</strong>
                {editable && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setPickingPrizeRank(pickingPrizeRank === prize.rank ? null : prize.rank)
                    }
                  >
                    {prize.variantId ? 'Change prize product' : 'Choose prize product'}
                  </Button>
                )}
              </div>
              <div className="ca-form-grid">
                <div className="ca-wide">
                  {prize.variantId ? (
                    <div className="ca-product-name">
                      <CatalogueThumbnail productId={prize.productId} initial={prize.image} />
                      <div>
                        <strong>{prize.productName}</strong>
                        <div className="ca-muted-sm">
                          SKU: {prize.sku || '—'} · Variant #{prize.variantId}
                          {prize.weight ? ` · ${prize.weight} g` : ''}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="ca-muted-sm">No prize variant selected for Rank #{prize.rank}.</p>
                  )}
                </div>
                <label>
                  Quantity
                  <Input
                    type="number"
                    min={1}
                    disabled={!editable}
                    value={prize.quantity}
                    onChange={e =>
                      updateField(
                        'prizes',
                        form.prizes.map(p =>
                          p.id === prize.id
                            ? { ...p, quantity: Math.max(1, Number(e.target.value) || 1) }
                            : p,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  Expected Prize Delivery Date *
                  <Input
                    type="date"
                    disabled={!editable}
                    value={prize.expectedDeliveryDate}
                    onChange={e =>
                      updateField(
                        'prizes',
                        form.prizes.map(p =>
                          p.id === prize.id ? { ...p, expectedDeliveryDate: e.target.value } : p,
                        ),
                      )
                    }
                  />
                </label>
              </div>

              {editable && pickingPrizeRank === prize.rank && (
                <div style={{ padding: '0 14px 14px' }}>
                  <CatalogueVariantPicker
                    mode="single"
                    title={`Select Prize Variant for Rank #${prize.rank}`}
                    onPickSingle={choice => {
                      updateField(
                        'prizes',
                        form.prizes.map(p =>
                          p.id === prize.id
                            ? {
                                ...p,
                                productId: choice.productId,
                                variantId: choice.variantId,
                                productName: choice.productName,
                                sku: choice.sku,
                                weight: choice.weight,
                                image: choice.image,
                              }
                            : p,
                        ),
                      );
                      setPickingPrizeRank(null);
                    }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
      </div>

      {/* 5. Prize Delivery & Pickup Configuration */}
      <div className={wizardStep === 4 ? 'ca-stack' : 'hidden'}>
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <MapPin size={17} aria-hidden="true" />
              <span>5. Prize Delivery &amp; Collection Configuration</span>
            </CardTitle>
            <CardDescription className="mt-1">
              Configure enabled collection methods, serviceable locations, pickup centres and
              optional self-pickup gifts.
            </CardDescription>
          </div>
        </CardHeader>

        <div className="ca-eligibility-body">
          <div className="ca-checkbox-row">
            <label className="ca-checkbox">
              <input
                type="checkbox"
                checked={form.homeDeliveryEnabled}
                onChange={e => toggleCollectionMethod('homeDeliveryEnabled', e.target.checked)}
              />
              Home Delivery
            </label>
            <label className="ca-checkbox">
              <input
                type="checkbox"
                checked={form.nomineeCollectionEnabled}
                onChange={e => toggleCollectionMethod('nomineeCollectionEnabled', e.target.checked)}
              />
              Nominee Collection
            </label>
            <label className="ca-checkbox">
              <input
                type="checkbox"
                checked={form.selfPickupEnabled}
                onChange={e => toggleCollectionMethod('selfPickupEnabled', e.target.checked)}
              />
              Self-Pickup
            </label>
            <label className="ca-checkbox">
              <input
                type="checkbox"
                checked={form.freeDeliveryEnabled}
                onChange={e => toggleDeliveryFeeMode('freeDeliveryEnabled', e.target.checked)}
              />
              Free Delivery Enabled
            </label>
            <label className="ca-checkbox">
              <input
                type="checkbox"
                checked={form.paidDeliveryEnabled}
                onChange={e => toggleDeliveryFeeMode('paidDeliveryEnabled', e.target.checked)}
              />
              Paid Delivery Enabled
            </label>
          </div>

          <div className="ca-form-grid" style={{ padding: 0 }}>
            <label>
              Default Delivery Charge ({form.currency})
              <Input
                type="number"
                min={0}
                step="0.01"
                value={form.defaultDeliveryCharge}
                onChange={e => updateField('defaultDeliveryCharge', Number(e.target.value) || 0)}
              />
            </label>
            <label>
              Claim Deadline (Optional)
              <Input
                type="datetime-local"
                value={form.claimDeadlineAt}
                onChange={e => updateField('claimDeadlineAt', e.target.value)}
              />
            </label>
            <label className="ca-wide">
              Prize Delivery Instructions
              <Input
                type="text"
                value={form.prizeDeliveryInstructions}
                onChange={e => updateField('prizeDeliveryInstructions', e.target.value)}
                placeholder="ID verification or packaging instructions…"
              />
            </label>
          </div>

          {form.homeDeliveryEnabled && (
            <div className="ca-subcard" style={{ padding: '12px 14px', marginBottom: 12 }}>
              <div style={{ marginBottom: 8 }}>
                <strong style={{ fontSize: 13 }}>Delivery Coverage</strong>
              </div>
              <div className="ca-checks" style={{ margin: 0 }}>
                <label className="ca-checkbox">
                  <input
                    type="radio"
                    name="deliveryCoverage"
                    value="ALL_INDIA"
                    checked={form.deliveryCoverage === 'ALL_INDIA'}
                    onChange={() => updateField('deliveryCoverage', 'ALL_INDIA')}
                  />
                  All India (ALL_INDIA)
                </label>
                <label className="ca-checkbox">
                  <input
                    type="radio"
                    name="deliveryCoverage"
                    value="SPECIFIC_LOCATIONS"
                    checked={form.deliveryCoverage === 'SPECIFIC_LOCATIONS'}
                    onChange={() => updateField('deliveryCoverage', 'SPECIFIC_LOCATIONS')}
                  />
                  Specific Locations (SPECIFIC_LOCATIONS)
                </label>
              </div>
            </div>
          )}

          {(form.homeDeliveryEnabled || form.nomineeCollectionEnabled) &&
            (!form.homeDeliveryEnabled || form.deliveryCoverage === 'SPECIFIC_LOCATIONS') && (
            <div className="ca-subcard">
              {missingHomeDelivery && (
                <p role="status" className="px-4 pt-3 text-sm text-amber-800">{deliveryHint}</p>
              )}
              <div className="ca-card-head" style={{ padding: '10px 14px' }}>
                <strong>Delivery Locations</strong>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    updateField('deliveryLocations', [
                      ...form.deliveryLocations,
                      {
                        country: 'India',
                        state: '',
                        city: '',
                        postalCode: '',
                        deliveryType: 'FREE',
                        deliveryCharge: 0,
                        nomineeAllowed: true,
                        active: true,
                      },
                    ])
                  }
                >
                  <Plus size={14} aria-hidden="true" /> Add location
                </Button>
              </div>
              {form.deliveryLocations.map((loc, idx) => (
                <div key={idx} className="ca-form-grid" style={{ padding: '8px 14px' }}>
                  <label>
                    City
                    <Input
                      type="text"
                      value={loc.city}
                      onChange={e =>
                        updateField(
                          'deliveryLocations',
                          form.deliveryLocations.map((l, i) =>
                            i === idx ? { ...l, city: e.target.value } : l,
                          ),
                        )
                      }
                    />
                  </label>
                  <label>
                    State
                    <Input
                      type="text"
                      value={loc.state}
                      onChange={e =>
                        updateField(
                          'deliveryLocations',
                          form.deliveryLocations.map((l, i) =>
                            i === idx ? { ...l, state: e.target.value } : l,
                          ),
                        )
                      }
                    />
                  </label>
                  <label>
                    Postal Code
                    <Input
                      type="text"
                      value={loc.postalCode}
                      onChange={e =>
                        updateField(
                          'deliveryLocations',
                          form.deliveryLocations.map((l, i) =>
                            i === idx ? { ...l, postalCode: e.target.value } : l,
                          ),
                        )
                      }
                    />
                  </label>
                  <label>
                    Type
                    <Select
                      value={loc.deliveryType}
                      onChange={e =>
                        updateField(
                          'deliveryLocations',
                          form.deliveryLocations.map((l, i) =>
                            i === idx
                              ? { ...l, deliveryType: e.target.value as 'FREE' | 'PAID' }
                              : l,
                          ),
                        )
                      }
                    >
                      <option value="FREE">FREE</option>
                      <option value="PAID">PAID</option>
                    </Select>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        updateField(
                          'deliveryLocations',
                          form.deliveryLocations.filter((_, i) => i !== idx),
                        )
                      }
                    >
                      <Trash2 size={14} aria-hidden="true" /> Remove
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {form.selfPickupEnabled && (
            <>
              <div className="ca-subcard">
                <div className="ca-card-head" style={{ padding: '10px 14px' }}>
                  <strong>Pickup Locations</strong>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      updateField('pickupLocations', [
                        ...form.pickupLocations,
                        {
                          locationName: '',
                          addressLine: '',
                          city: '',
                          state: '',
                          postalCode: '',
                          contactNumber: '',
                          operatingHours: '',
                          pickupInstructions: '',
                          active: true,
                          displayOrder: form.pickupLocations.length,
                        },
                      ])
                    }
                  >
                    <Plus size={14} aria-hidden="true" /> Add pickup location
                  </Button>
                </div>
                {form.pickupLocations.map((loc, idx) => (
                  <div
                    key={idx}
                    className="ca-form-grid"
                    style={{ padding: '10px 14px', borderTop: '1px solid var(--ca-border)' }}
                  >
                    <label>
                      Location Name *
                      <Input
                        type="text"
                        required
                        value={loc.locationName}
                        onChange={e =>
                          updateField(
                            'pickupLocations',
                            form.pickupLocations.map((l, i) =>
                              i === idx ? { ...l, locationName: e.target.value } : l,
                            ),
                          )
                        }
                      />
                    </label>
                    <label>
                      Address *
                      <Input
                        type="text"
                        required
                        value={loc.addressLine}
                        onChange={e =>
                          updateField(
                            'pickupLocations',
                            form.pickupLocations.map((l, i) =>
                              i === idx ? { ...l, addressLine: e.target.value } : l,
                            ),
                          )
                        }
                      />
                    </label>
                    <label>
                      City *
                      <Input
                        type="text"
                        required
                        value={loc.city}
                        onChange={e =>
                          updateField(
                            'pickupLocations',
                            form.pickupLocations.map((l, i) =>
                              i === idx ? { ...l, city: e.target.value } : l,
                            ),
                          )
                        }
                      />
                    </label>
                    <label>
                      State *
                      <Input
                        type="text"
                        required
                        value={loc.state}
                        onChange={e =>
                          updateField(
                            'pickupLocations',
                            form.pickupLocations.map((l, i) =>
                              i === idx ? { ...l, state: e.target.value } : l,
                            ),
                          )
                        }
                      />
                    </label>
                    <label>
                      Postal Code *
                      <Input
                        type="text"
                        required
                        value={loc.postalCode}
                        onChange={e =>
                          updateField(
                            'pickupLocations',
                            form.pickupLocations.map((l, i) =>
                              i === idx ? { ...l, postalCode: e.target.value } : l,
                            ),
                          )
                        }
                      />
                    </label>
                    <label>
                      Contact Number
                      <Input
                        type="text"
                        value={loc.contactNumber}
                        onChange={e =>
                          updateField(
                            'pickupLocations',
                            form.pickupLocations.map((l, i) =>
                              i === idx ? { ...l, contactNumber: e.target.value } : l,
                            ),
                          )
                        }
                      />
                    </label>
                    <label>
                      Operating Hours
                      <Input
                        type="text"
                        value={loc.operatingHours}
                        onChange={e =>
                          updateField(
                            'pickupLocations',
                            form.pickupLocations.map((l, i) =>
                              i === idx ? { ...l, operatingHours: e.target.value } : l,
                            ),
                          )
                        }
                        placeholder="Mon-Sat 10:00 AM - 7:00 PM"
                      />
                    </label>
                    <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          updateField(
                            'pickupLocations',
                            form.pickupLocations.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        <Trash2 size={14} aria-hidden="true" /> Remove
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="ca-subcard">
                <div className="ca-card-head" style={{ padding: '10px 14px' }}>
                  <strong className="inline-flex items-center gap-1.5">
                    <Gift size={15} aria-hidden="true" />
                    Self-Pickup Gifts
                  </strong>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPickingGift(v => !v)}
                  >
                    <Plus size={14} aria-hidden="true" /> Add pickup gift
                  </Button>
                </div>

                {form.pickupGifts.length > 0 && (
                  <div className="ca-table-scroll" style={{ padding: '0 14px 12px' }}>
                    <table className="ca-record-table">
                      <thead>
                        <tr>
                          <th>Gift</th>
                          <th>Gift Code</th>
                          <th>Qty / Winner</th>
                          <th>Policy</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {form.pickupGifts.map(g => {
                          const imgUrl = g.image ? resolveS3ImageUrl(g.image) || g.image : '';
                          return (
                            <tr key={g.id}>
                              <td>
                                <div className="flex items-center gap-2.5 min-w-[160px]">
                                  <div className="w-9 h-9 rounded-md border border-zinc-200 bg-zinc-50 flex items-center justify-center overflow-hidden shrink-0">
                                    {imgUrl ? (
                                      <img
                                        src={imgUrl}
                                        alt={g.giftName}
                                        className="w-full h-full object-contain"
                                      />
                                    ) : (
                                      <Gift size={16} className="text-zinc-400" aria-hidden="true" />
                                    )}
                                  </div>
                                  <span className="font-medium text-zinc-900">{g.giftName}</span>
                                </div>
                              </td>
                              <td>{g.giftCode || `Gift #${g.giftId}`}</td>
                            <td>
                              <Input
                                type="number"
                                min={1}
                                className="w-20"
                                value={g.quantityPerWinner}
                                onChange={e =>
                                  updateField(
                                    'pickupGifts',
                                    form.pickupGifts.map(x =>
                                      x.id === g.id
                                        ? {
                                            ...x,
                                            quantityPerWinner: Math.max(
                                              1,
                                              Number(e.target.value) || 1,
                                            ),
                                          }
                                        : x,
                                    ),
                                  )
                                }
                              />
                            </td>
                            <td>
                              <Select
                                value={g.giftPolicy}
                                onChange={e =>
                                  updateField(
                                    'pickupGifts',
                                    form.pickupGifts.map(x =>
                                      x.id === g.id
                                        ? { ...x, giftPolicy: e.target.value as GiftPolicy }
                                        : x,
                                    ),
                                  )
                                }
                              >
                                <option value="WHILE_STOCK_LASTS">WHILE_STOCK_LASTS</option>
                                <option value="GUARANTEED">GUARANTEED</option>
                              </Select>
                            </td>
                            <td>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  updateField(
                                    'pickupGifts',
                                    form.pickupGifts.filter(x => x.id !== g.id),
                                  )
                                }
                              >
                                <Trash2 size={14} aria-hidden="true" /> Remove
                              </Button>
                            </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {pickingGift && (
                  <div style={{ padding: '0 14px 14px' }}>
                    <CampaignGiftPicker
                      existingGiftIds={form.pickupGifts
                        .map(g => g.giftId)
                        .filter((id): id is number => typeof id === 'number')}
                      onPick={gift => {
                        updateField('pickupGifts', [
                          ...form.pickupGifts,
                          {
                            id: uuidv4(),
                            giftId: gift.giftId,
                            quantityPerWinner: 1,
                            giftPolicy: 'WHILE_STOCK_LASTS',
                            active: true,
                            giftName: gift.giftName,
                            giftCode: gift.giftCode,
                            image: gift.images?.front
                              ? resolveS3ImageUrl(gift.images.front) || gift.images.front
                              : '',
                          },
                        ]);
                        setPickingGift(false);
                      }}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </Card>
      </div>

      {/* 6. Banners + 7. Terms (Step 5: Preview & Publish) */}
      <div className={wizardStep === 5 ? 'ca-stack' : 'hidden'}>
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900">
        <strong>Best practice:</strong> Upload a clean <strong>16:9 text-free banner image</strong> (no baked-in buttons or titles). OxyGold renders the campaign name, countdown timer, and CTA button automatically beside it with zero overlap.
      </div>
      <BannerManager
        campaignId={details?.configuration.id}
        existingBanners={details?.banners ?? []}
        queuedBanners={queuedBanners}
        removedBannerIds={removedBannerIds}
        onQueueChange={setQueuedBanners}
        onToggleRemoveExisting={bannerId =>
          setRemovedBannerIds(prev =>
            prev.includes(bannerId) ? prev.filter(id => id !== bannerId) : [...prev, bannerId],
          )
        }
      />

      {/* 7. Terms and Conditions */}
      <Card>
        <CardHeader>
          <CardTitle>7. Terms &amp; Conditions</CardTitle>
        </CardHeader>
        <div className="ca-form-grid">
          <label className="ca-wide">
            Terms and conditions *
            <Textarea
              rows={4}
              required
              value={form.termsAndConditions}
              onChange={e => updateField('termsAndConditions', e.target.value)}
              placeholder="Enter official campaign terms and conditions…"
            />
          </label>
        </div>
      </Card>
      </div>
        </div>

        {/* Sticky Live Preview & Readiness Checklist */}
        <aside className="ca-stack xl:sticky xl:top-20">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Live Customer Preview</CardTitle>
              <div className="flex items-center gap-1 rounded-lg border border-[#e4ddef] bg-[#faf8fd] p-0.5">
                <button
                  type="button"
                  aria-pressed={previewMode === 'desktop'}
                  onClick={() => setPreviewMode('desktop')}
                  className={`rounded-md p-1.5 cursor-pointer ${previewMode === 'desktop' ? 'bg-white text-[#6339b4] shadow-sm' : 'text-[#635a73]'}`}
                  title="Desktop preview"
                >
                  <Monitor size={14} />
                </button>
                <button
                  type="button"
                  aria-pressed={previewMode === 'mobile'}
                  onClick={() => setPreviewMode('mobile')}
                  className={`rounded-md p-1.5 cursor-pointer ${previewMode === 'mobile' ? 'bg-white text-[#6339b4] shadow-sm' : 'text-[#635a73]'}`}
                  title="Mobile preview"
                >
                  <Smartphone size={14} />
                </button>
              </div>
            </CardHeader>
            <div className="p-3.5 pt-0">
              <div
                className={`overflow-hidden rounded-xl border border-[#d4af37]/40 bg-[#fffdf8] shadow-sm mx-auto ${
                  previewMode === 'mobile' ? 'max-w-[230px]' : 'w-full'
                }`}
              >
                <div
                  className={`grid ${previewMode === 'mobile' ? 'grid-cols-1' : 'grid-cols-[1.15fr_1fr]'}`}
                >
                  <div className="relative h-28 bg-[#141117] flex items-center justify-center overflow-hidden">
                    {previewBannerUrl ? (
                      <img src={previewBannerUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="text-center px-2">
                        <Trophy size={20} className="mx-auto text-[#d4af37] mb-1" />
                        <span className="block text-[10px] text-[#f4d89c]/80">
                          {details?.banners.length ? `${details.banners.length} banner(s) saved` : 'Upload 16:9 artwork'}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="p-2.5 flex flex-col items-center justify-center text-center gap-1.5 bg-gradient-to-br from-[#fffdf8] to-[#fdf5e3]">
                    <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[9px] font-semibold text-emerald-700">
                      ● {details?.configuration.status === 'ACTIVE' ? 'Purchase Open' : 'Draft Preview'}
                    </span>
                    <div className="font-serif text-xs font-semibold text-[#1a1a1a] line-clamp-2">
                      {form.name.trim() || 'Your Campaign Name'}
                    </div>
                    <div className="grid grid-cols-4 gap-1 w-full max-w-[140px]">
                      {['00', '12', '45', '08'].map((n, i) => (
                        <div key={i} className="rounded border border-[#d4af37]/30 bg-white py-0.5 text-[9px] font-bold text-[#1a1a1a]">
                          {n}
                        </div>
                      ))}
                    </div>
                    <div className="w-full rounded-md bg-gradient-to-r from-[#c29b27] to-[#8b6914] py-1 text-[9px] font-semibold text-white">
                      Shop Eligible Products →
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Readiness Checklist</CardTitle>
            </CardHeader>
            <div className="p-4 pt-0 space-y-2">
              {readinessItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setWizardStep(item.step)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[#faf8fd] cursor-pointer"
                >
                  <span className={item.ok ? 'text-emerald-800 font-medium' : 'text-[#635a73]'}>
                    {item.ok ? '✓ ' : '○ '}
                    {item.label}
                  </span>
                  <span className="text-[10px] font-semibold text-[#6339b4]">Step {item.step}</span>
                </button>
              ))}
              <div
                className={`mt-2 rounded-lg px-3 py-2 text-xs font-semibold text-center ${
                  allReady
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {allReady ? '● Ready to Publish' : 'Complete remaining items to publish'}
              </div>
            </div>
          </Card>
        </aside>
      </div>

      <div className="ca-sticky-bar">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={wizardStep <= 1 || saving}
            onClick={() => setWizardStep(s => Math.max(1, s - 1))}
          >
            <ChevronLeft size={15} aria-hidden="true" /> Previous
          </Button>
          <span className="ca-muted-sm">
            {saveStep ||
              `Step ${wizardStep} of ${WIZARD_STEPS.length}${
                isEdit ? ` · #${details!.configuration.id} (v${details!.configuration.version})` : ''
              }`}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onCancel && (
            <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>
              Back
            </Button>
          )}
          {wizardStep < WIZARD_STEPS.length ? (
            <Button
              type="button"
              disabled={saving}
              onClick={() => setWizardStep(s => Math.min(WIZARD_STEPS.length, s + 1))}
            >
              Next Step <ChevronRight size={15} aria-hidden="true" />
            </Button>
          ) : (
            <>
              <Button type="submit" variant={allReady && (!details || details.configuration.status === 'INACTIVE') ? 'outline' : 'default'} disabled={saving}>
                <Save size={15} aria-hidden="true" />
                {saving ? saveStep || 'Saving…' : isEdit ? 'Save Draft Changes' : 'Save as Draft'}
              </Button>
              {(!details || details.configuration.status === 'INACTIVE') && (
                <Button
                  type="submit"
                  disabled={saving || !allReady}
                  onClick={() => {
                    activateAfterSaveRef.current = true;
                  }}
                >
                  <Rocket size={15} aria-hidden="true" />
                  {saving ? saveStep || 'Publishing…' : 'Save & Activate'}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </form>
  );
}

function CampaignGiftPicker({
  existingGiftIds,
  onPick,
}: {
  existingGiftIds: number[];
  onPick: (gift: CampaignGift) => void;
}) {
  const [gifts, setGifts] = useState<CampaignGift[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    listCampaignGifts({ status: 'ACTIVE', size: 50, sort: 'id,DESC' }, controller.signal)
      .then(res => setGifts(res.content ?? []))
      .catch(err => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load campaign gifts.');
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  if (loading) {
    return <div className="p-4 text-xs text-zinc-500">Loading Campaign Gifts &amp; Inventory…</div>;
  }
  if (error) {
    return <div className="p-3 rounded bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>;
  }
  if (gifts.length === 0) {
    return (
      <div className="p-4 rounded border border-zinc-200 bg-zinc-50 text-xs text-zinc-600">
        No active gifts found in Campaign Gifts &amp; Inventory.
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 space-y-2">
      <div className="text-xs font-semibold text-zinc-700">Select from Campaign Gifts &amp; Inventory</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-72 overflow-y-auto">
        {gifts.map(gift => {
          const thumb = gift.images?.front ? resolveS3ImageUrl(gift.images.front) || gift.images.front : '';
          const alreadyAdded = existingGiftIds.includes(gift.giftId);
          return (
            <button
              key={gift.giftId}
              type="button"
              disabled={alreadyAdded}
              onClick={() => onPick(gift)}
              className="flex items-center gap-2.5 p-2 rounded-lg border border-zinc-200 bg-white text-left hover:border-amber-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <div className="w-10 h-10 rounded border border-zinc-200 bg-zinc-50 flex items-center justify-center overflow-hidden shrink-0">
                {thumb ? (
                  <img src={thumb} alt={gift.giftName} className="w-full h-full object-contain" />
                ) : (
                  <Gift size={16} className="text-zinc-400" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-zinc-900 truncate">{gift.giftName}</div>
                <div className="text-[11px] text-zinc-500 font-mono truncate">{gift.giftCode}</div>
                <div className="text-[11px] text-zinc-500">
                  Avail: {gift.inventory.availableQuantity} · {gift.category}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
