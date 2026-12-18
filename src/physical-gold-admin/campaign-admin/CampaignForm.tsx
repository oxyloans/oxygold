import { useEffect, useMemo, useState, type FormEvent } from 'react';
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
  Gift,
  MapPin,
  Plus,
  RefreshCw,
  Save,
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
  notifyToast,
  updateCampaign,
  updateCampaignStatus,
  uploadCampaignBanner,
} from './campaignApi';
import { CatalogueThumbnail, CatalogueVariantPicker } from './EligibleProducts';
import {
  fromCampaignVariantViews,
  isCampaignEditable,
  type CatalogueVariantChoice,
} from './eligibility';
import type {
  CampaignDetails,
  CampaignType,
  CampaignVisibility,
  CreateCampaignRequest,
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
  giftId?: number | null;
  pickupLocationId?: number | null;
  productVariantId: number;
  quantityPerWinner: number;
  configuredStockLimit?: number | null;
  giftPolicy: GiftPolicy;
  active: boolean;
  productName: string;
  sku: string;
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
  timezone: string;
  purchaseStartsAt: string;
  purchaseEndsAt: string;
  dailyPurchaseOpensAt: string;
  dailyPurchaseClosesAt: string;
  dailyDrawAt: string;
  dailyDrawDayOffset: number;
  singleDrawAt: string;
  winnerCount: number;
  eligibilityMode: EligibilityMode;
  minimumWeightGrams: string;
  paymentCutoffPolicy: PaymentCutoffPolicy;
  paymentGraceSeconds: number;
  termsAndConditions: string;
  homeDeliveryEnabled: boolean;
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

function emptyForm(): FormState {
  return {
    code: '',
    name: '',
    description: '',
    sponsorName: '',
    sponsorDetails: '',
    campaignType: 'WEEKLY',
    visibility: 'PUBLIC',
    timezone: 'Asia/Kolkata',
    purchaseStartsAt: '',
    purchaseEndsAt: '',
    dailyPurchaseOpensAt: '09:00',
    dailyPurchaseClosesAt: '18:00',
    dailyDrawAt: '19:00',
    dailyDrawDayOffset: 0,
    singleDrawAt: '',
    winnerCount: 1,
    eligibilityMode: 'SINGLE_ORDER',
    minimumWeightGrams: '',
    paymentCutoffPolicy: 'STRICT',
    paymentGraceSeconds: 0,
    termsAndConditions: '',
    homeDeliveryEnabled: true,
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
    timezone: c.timezone || 'Asia/Kolkata',
    purchaseStartsAt: toDatetimeLocal(c.purchaseStartsAt),
    purchaseEndsAt: toDatetimeLocal(c.purchaseEndsAt),
    dailyPurchaseOpensAt: toTimeInput(c.dailyPurchaseOpensAt) || '09:00',
    dailyPurchaseClosesAt: toTimeInput(c.dailyPurchaseClosesAt) || '18:00',
    dailyDrawAt: toTimeInput(c.dailyDrawAt) || '19:00',
    dailyDrawDayOffset: c.dailyDrawDayOffset ?? 0,
    singleDrawAt: toDatetimeLocal(firstCfg?.scheduledDrawAt),
    winnerCount,
    eligibilityMode: c.eligibilityMode ?? 'SINGLE_ORDER',
    minimumWeightGrams: c.minimumWeightGrams != null ? String(c.minimumWeightGrams) : '',
    paymentCutoffPolicy: c.paymentCutoffPolicy ?? 'STRICT',
    paymentGraceSeconds: c.paymentGraceSeconds ?? 0,
    termsAndConditions: c.termsAndConditions ?? '',
    homeDeliveryEnabled: hasAnyCollection ? Boolean(dc?.homeDeliveryEnabled) : true,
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
      productVariantId: g.variantId,
      quantityPerWinner: g.quantityPerWinner || 1,
      configuredStockLimit: g.configuredStockLimit,
      giftPolicy: g.giftPolicy ?? 'WHILE_STOCK_LASTS',
      active: g.active ?? true,
      productName: g.productName || g.giftNameSnapshot || `Variant #${g.variantId}`,
      sku: g.sku || g.giftSkuSnapshot || '',
      image: g.productImages?.[0]?.url ?? '',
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

  useEffect(() => {
    if (initialDetails) {
      setDetails(initialDetails);
      setForm(formFromDetails(initialDetails));
      setRemovedBannerIds([]);
      setQueuedBanners([]);
    }
  }, [initialDetails]);

  const isEdit = Boolean(details?.configuration?.id);
  const editable = !details || isCampaignEditable(details.configuration);
  const isDaily = form.campaignType === 'DAILY';

  const validPrizes = useMemo(
    () => form.prizes.filter(p => p.variantId != null && p.expectedDeliveryDate),
    [form.prizes],
  );

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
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
    if (isDaily) {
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
    isDaily,
  ]);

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
    if (isDaily) {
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
      eligibilityMode: form.eligibilityMode,
      paymentCutoffPolicy: form.paymentCutoffPolicy,
      paymentGraceSeconds:
        form.paymentCutoffPolicy === 'GRACE'
          ? Math.max(0, Number(form.paymentGraceSeconds) || 0)
          : 0,
      timezone: form.timezone.trim() || 'Asia/Kolkata',
      visibility: form.visibility,
      dailyPurchaseOpensAt: isDaily ? toBackendTime(form.dailyPurchaseOpensAt) : null,
      dailyPurchaseClosesAt: isDaily ? toBackendTime(form.dailyPurchaseClosesAt) : null,
      dailyDrawAt: isDaily ? toBackendTime(form.dailyDrawAt) : null,
      dailyDrawDayOffset: isDaily ? Math.max(0, Number(form.dailyDrawDayOffset) || 0) : 0,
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
        nomineeCollectionEnabled: form.nomineeCollectionEnabled,
        selfPickupEnabled: form.selfPickupEnabled,
        freeDeliveryEnabled: form.freeDeliveryEnabled,
        paidDeliveryEnabled: form.paidDeliveryEnabled,
        defaultDeliveryCharge: Math.max(0, Number(form.defaultDeliveryCharge) || 0),
        currency: form.currency.trim() || 'INR',
        claimDeadlineAt: form.claimDeadlineAt ? toOffsetIso(form.claimDeadlineAt) ?? null : null,
        prizeDeliveryInstructions: form.prizeDeliveryInstructions.trim() || null,
      },
      deliveryLocations: form.deliveryLocations.filter(l => l.city || l.state || l.postalCode),
      pickupLocations: form.pickupLocations.filter(
        l => l.locationName.trim() && l.addressLine.trim(),
      ),
      pickupGifts: form.pickupGifts.map(g => ({
        giftId: g.giftId ?? null,
        pickupLocationId: g.pickupLocationId ?? null,
        productVariantId: g.productVariantId,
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
      notifyToast(validationError, 'error');
      return;
    }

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
            singleDrawAt: isDaily ? null : toOffsetIso(form.singleDrawAt) ?? null,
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
          const prizeUpdate: UpdateCampaignRequest = isDaily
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
        const refreshed = await getCampaignDetails(currentDetails.configuration.id);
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
            singleDrawAt: isDaily ? null : toOffsetIso(form.singleDrawAt) ?? null,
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
          const prizeUpdate: UpdateCampaignRequest = isDaily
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
        const refreshed = await getCampaignDetails(currentDetails.configuration.id);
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
    <form className="ca-stack" onSubmit={e => void handleSubmit(e)}>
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

      {/* 1. Core details */}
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

      {/* 2. Schedule & Eligibility */}
      <Card>
        <CardHeader>
          <CardTitle>2. Schedule, Eligibility &amp; Payment Cutoff</CardTitle>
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
          <label>
            Purchase Ends At *
            <Input
              type="datetime-local"
              required
              disabled={!editable}
              min={form.purchaseStartsAt || undefined}
              value={form.purchaseEndsAt}
              onChange={e => updateField('purchaseEndsAt', e.target.value)}
            />
          </label>

          {isDaily ? (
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
              value={form.eligibilityMode}
              disabled={!editable}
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
              value={form.paymentCutoffPolicy}
              disabled={!editable}
              onChange={e =>
                updateField('paymentCutoffPolicy', e.target.value as PaymentCutoffPolicy)
              }
            >
              <option value="STRICT">STRICT</option>
              <option value="GRACE">GRACE</option>
            </Select>
          </label>

          {form.paymentCutoffPolicy === 'GRACE' && (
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
        </div>
      </Card>

      {/* 3. Eligible Purchase Products */}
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
            <Button
              variant="outline"
              size="sm"
              onClick={() => syncWinnerCount(form.winnerCount + 1)}
            >
              <Plus size={14} aria-hidden="true" /> Add rank
            </Button>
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

      {/* 5. Prize Delivery & Pickup Configuration */}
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

          {(form.homeDeliveryEnabled || form.nomineeCollectionEnabled) && (
            <div className="ca-subcard">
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
                          <th>Gift Product</th>
                          <th>SKU</th>
                          <th>Qty / Winner</th>
                          <th>Policy</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {form.pickupGifts.map(g => (
                          <tr key={g.id}>
                            <td>{g.productName}</td>
                            <td>{g.sku || '—'}</td>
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
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {pickingGift && (
                  <div style={{ padding: '0 14px 14px' }}>
                    <CatalogueVariantPicker
                      mode="single"
                      title="Select Self-Pickup Gift Variant"
                      onPickSingle={choice => {
                        updateField('pickupGifts', [
                          ...form.pickupGifts,
                          {
                            id: uuidv4(),
                            productVariantId: choice.variantId,
                            quantityPerWinner: 1,
                            giftPolicy: 'WHILE_STOCK_LASTS',
                            active: true,
                            productName: choice.productName,
                            sku: choice.sku,
                            image: choice.image,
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

      {/* 6. Banners */}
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

      <div className="ca-sticky-bar">
        <div className="ca-muted-sm">
          {saveStep ||
            (isEdit
              ? `Editing campaign #${details!.configuration.id} (v${details!.configuration.version})`
              : 'New campaigns are created as INACTIVE until you activate them.')}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onCancel && (
            <Button variant="outline" disabled={saving} onClick={onCancel}>
              Back
            </Button>
          )}
          <Button type="submit" disabled={saving}>
            <Save size={15} aria-hidden="true" />
            {saving ? saveStep || 'Saving…' : isEdit ? 'Save changes' : 'Create campaign'}
          </Button>
        </div>
      </div>
    </form>
  );
}
