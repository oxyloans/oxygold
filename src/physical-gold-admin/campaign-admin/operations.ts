export type Template =
  | null
  | boolean
  | number
  | string
  | Template[]
  | { [key: string]: Template };

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface Operation {
  id: string;
  name: string;
  method: HttpMethod;
  path: string;
  multipart?: boolean;
}

export type CampaignStatus = 'INACTIVE' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
export type CampaignType = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM';
export type CampaignVisibility = 'HIDDEN' | 'PUBLIC';
export type CampaignMode = 'TEST' | 'LIVE';
export type EligibilityMode = 'SINGLE_ORDER' | 'CUMULATIVE';
export type PaymentCutoffPolicy = 'STRICT' | 'GRACE';
export type LuckyDrawStatus =
  | 'SCHEDULED'
  | 'OPEN'
  | 'FINALIZING'
  | 'FROZEN'
  | 'DRAWING'
  | 'COMPLETED'
  | 'BLOCKED'
  | 'CANCELLED';
export type PrizeCollectionType = 'HOME_DELIVERY' | 'NOMINEE_COLLECTION' | 'SELF_PICKUP';
export type PrizeDeliveryStatus =
  | 'CLAIM_PENDING'
  | 'CLAIM_CONFIRMED'
  | 'DELIVERY_PAYMENT_PENDING'
  | 'READY_FOR_PROCESSING'
  | 'PACKED'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'READY_FOR_PICKUP'
  | 'COLLECTED'
  | 'COMPLETED'
  | 'REVIEW_REQUIRED';
export type PrizeDeliveryAction =
  | 'PACK'
  | 'DISPATCH'
  | 'READY_FOR_PICKUP'
  | 'CONFIRM_PICKUP'
  | 'CONFIRM_DELIVERY'
  | 'COMPLETE';
export type GiftPolicy = 'GUARANTEED' | 'WHILE_STOCK_LASTS';
export type DeliveryLocationType = 'FREE' | 'PAID';

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first?: boolean;
  last?: boolean;
}

export interface CampaignConfiguration {
  id: number;
  createdAt?: string;
  updatedAt?: string;
  version: number;
  createdByUserId?: number;
  updatedByUserId?: number;
  code: string;
  name: string;
  description: string | null;
  sponsorName: string | null;
  sponsorDetails: string | null;
  termsAndConditions: string;
  status: CampaignStatus;
  visibility: CampaignVisibility;
  campaignType: CampaignType;
  campaignMode?: CampaignMode | string;
  timezone: string;
  purchaseStartsAt: string;
  purchaseEndsAt: string;
  dailyPurchaseOpensAt: string | null;
  dailyPurchaseClosesAt: string | null;
  dailyDrawAt: string | null;
  dailyDrawDayOffset: number;
  scheduleMode?: 'DAILY_FIXED' | 'ROLLING_DAILY' | 'INTERVAL';
  drawIntervalMinutes?: number | null;
  windowLengthMinutes?: number | null;
  includePreviousWinners?: boolean;
  eligibilityMode: EligibilityMode;
  minimumWeightGrams: number;
  paymentCutoffPolicy: PaymentCutoffPolicy;
  paymentGraceSeconds: number;
  drawExecutionMode?: 'AUTOMATIC' | 'MANUAL' | null;
  announcementIntervalSeconds?: number | null;
  ruleVersion?: number;
  rulesLockedAt?: string | null;
  rulesHash?: string | null;
  publishedAt?: string | null;
  closedAt?: string | null;
  cancellationReason?: string | null;
}

export interface CampaignBanner {
  id: number;
  version?: number;
  campaignId: number;
  bucketName?: string;
  objectKey?: string;
  originalFilename?: string;
  contentType?: string;
  altText?: string | null;
  displayOrder: number;
  active: boolean;
}

export interface BannerPreview {
  bannerId: number;
  url: string;
  expiresAt: string;
}

export interface ProductImageView {
  imageViewId: number;
  url: string;
  expiresInSeconds: number;
}

export interface CampaignVariantView {
  mappingId: number;
  categoryId: number | null;
  categoryName: string | null;
  subCategoryId: number | null;
  subCategoryName: string | null;
  productId: number;
  productName: string;
  productImages: ProductImageView[];
  variantId: number;
  sku: string;
  variantLabel: string | null;
  metal: string | null;
  purity: string | null;
  weightGrams: number | null;
  productStatus: string | null;
  variantStatus: string | null;
  availableStock: number | null;
  active: boolean;
  catalogueSnapshot: boolean;
}

export interface CampaignDraw {
  id: number;
  version?: number;
  campaignId: number;
  ruleVersion?: number;
  sequenceNumber: number;
  businessDate: string;
  purchaseOpensAt: string;
  purchaseClosesAt: string;
  paymentDeadlineAt: string;
  scheduledDrawAt: string;
  winnerCount: number;
  status: LuckyDrawStatus;
  nextRank: number;
  eligibilityFrozenAt?: string | null;
  frozenEntryCount?: number | null;
  startedAt?: string | null;
  completedAt?: string | null;
  publishedAt?: string | null;
  blockedReason?: string | null;
}

export interface RankReward {
  id: number;
  drawId: number;
  rank: number;
  productVariantId: number;
  productNameSnapshot: string;
  skuSnapshot: string;
  metalCode: string;
  purityCode: string;
  unitWeightGrams: number;
  quantity: number;
  expectedDeliveryDate: string;
}

export interface RankRewardView {
  rewardId: number;
  rank: number;
  productId: number | null;
  productName: string;
  productImages: ProductImageView[];
  variantId: number;
  sku: string;
  variantLabel: string | null;
  metal: string | null;
  purity: string | null;
  weightGrams: number | null;
  quantity: number;
  expectedDeliveryDate: string;
  availableStock: number | null;
  productNameSnapshot?: string;
  skuSnapshot?: string;
}

export interface DrawView {
  configuration: CampaignDraw;
  rewards: RankReward[];
  catalogueRewards: RankRewardView[];
}

export interface DeliveryLocationView {
  id?: number;
  country: string;
  state: string;
  city: string;
  postalCode: string;
  deliveryType: DeliveryLocationType;
  deliveryCharge: number;
  nomineeAllowed: boolean;
  active: boolean;
}

export interface PickupLocationView {
  id?: number;
  locationName: string;
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  contactNumber: string;
  operatingHours: string;
  pickupInstructions: string;
  active: boolean;
  displayOrder: number;
}

export interface PickupGiftView {
  pickupGiftId?: number;
  giftId: number;
  pickupLocationId: number | null;
  giftName?: string;
  giftCode?: string;
  description?: string | null;
  images?: CampaignGiftImages | null;
  productId?: number | null;
  productName?: string;
  productImages?: ProductImageView[];
  variantId?: number;
  sku?: string;
  variantLabel?: string | null;
  metal?: string | null;
  purity?: string | null;
  weightGrams?: number | null;
  quantityPerWinner: number;
  configuredStockLimit: number | null;
  giftPolicy: GiftPolicy;
  active: boolean;
  giftNameSnapshot?: string;
  giftSkuSnapshot?: string;
}

export type DeliveryCoverage = "ALL_INDIA" | "SPECIFIC_LOCATIONS";

export interface DeliveryConfigurationView {
  configId: number;
  homeDeliveryEnabled: boolean;
  deliveryCoverage?: DeliveryCoverage | null;
  nomineeCollectionEnabled: boolean;
  selfPickupEnabled: boolean;
  freeDeliveryEnabled: boolean;
  paidDeliveryEnabled: boolean;
  defaultDeliveryCharge: number;
  currency: string;
  claimDeadlineAt: string | null;
  prizeDeliveryInstructions: string | null;
  deliveryLocations: DeliveryLocationView[];
  pickupLocations: PickupLocationView[];
  pickupGifts: PickupGiftView[];
}

export interface ReadinessIssue {
  code: string;
  message: string;
}

export interface CampaignReadiness {
  configurationReady: boolean;
  productionReady: boolean;
  errors: ReadinessIssue[];
  productionBlockers: ReadinessIssue[];
}

export interface CampaignDetails {
  configuration: CampaignConfiguration;
  banners: CampaignBanner[];
  eligibleVariants: CampaignVariantView[];
  draws: DrawView[];
  readiness: CampaignReadiness;
  deliveryConfiguration: DeliveryConfigurationView | null;
}

export interface CampaignPublication {
  outcome: string;
  campaign: CampaignConfiguration;
  readiness: CampaignReadiness;
}

export interface RewardSnapshot {
  winnerPrizeId: number;
  rank: number;
  productVariantId: number;
  productName: string;
  sku: string;
  metalCode: string;
  purityCode: string;
  unitWeightGrams: number;
  quantity: number;
  totalWeightGrams: number;
  expectedDeliveryDate: string;
}

export interface AdminWinnerSummary {
  winnerId: number;
  rank: number;
  userId: number;
  userName?: string | null;
  entryCode: string;
  winnerCode: string;
  status: 'SELECTED' | 'PUBLISHED' | string;
  selectedAt: string;
  publishedAt: string | null;
  reward: RewardSnapshot | null;
}

export interface ExecutionStatus {
  drawStatus: LuckyDrawStatus;
  frozenParticipantCount: number | null;
  configuredWinnerCount: number;
  selectedWinnerCount: number;
  publishedWinnerCount: number;
  unallocatedRankCount: number;
  nextExecutableRank: number | null;
  remainingRanks: number;
  selectedButUnrevealedRank: number | null;
  executionPermitted: boolean;
  blockingReasons: string[];
}

export interface LuckyDrawResults {
  execution: ExecutionStatus;
  winners: PageResponse<AdminWinnerSummary>;
}

export interface ExecuteResult {
  drawOperationId: number;
  winnerId: number | null;
  winnerRank: number;
  participantEntryCode: string | null;
  userId: number | null;
  reward: RewardSnapshot | null;
  selectedAt: string | null;
  operationOutcome: string;
  remainingConfiguredRanks: number;
  drawStatus: LuckyDrawStatus;
  reasonCode: string | null;
}

export interface RevealResult {
  winnerId: number;
  rank: number;
  status: string;
  publishedAt: string;
}

export interface ParticipantView {
  participantId: number;
  userId: number;
  name?: string | null;
  phoneNumber?: string | null;
  entryCode: string;
  qualifiedAt: string;
  qualifiedWeightGrams: number;
  qualifyingPurchaseId: number;
}

export interface AdminPurchaseRow {
  campaignPurchaseId: number;
  customerId: number;
  customerName: string;
  phoneNumber?: string | null;
  orderId: number;
  drawId: number | null;
  eligibilityMode: EligibilityMode;
  purchaseTimestamp: string;
  verifiedPaymentAt: string | null;
  purchaseStatus: string;
  productSnapshots: string[];
  eligibleQuantity: number;
  eligibleWeightGrams: number;
  orderAmount: number;
  eligibilityContribution: string;
  statusMessage?: string | null;
  participantQualificationStatus?: string;
  reviewReason: string | null;
  totalQuantity?: number | null;
  ineligibleQuantity?: number | null;
  totalWeightGrams?: number | null;
  ineligibleWeightGrams?: number | null;
}

export interface MetalWeightStat {
  metalCode: string;
  purityCode: string;
  totalWeightGrams: number;
}

export interface AdminDashboard {
  campaignId: number;
  campaignName: string;
  campaignStatus: CampaignStatus;
  published: boolean;
  configuredDrawCount: number;
  upcomingDrawCount: number;
  activeDrawCount: number;
  completedDrawCount: number;
  uniqueEligibleCustomers: number;
  totalDrawEntries: number;
  attributedOrders: number;
  verifiedQualifyingOrders: number;
  pendingPaymentCount: number;
  failedOrExpiredCount: number;
  reviewRequiredCount: number;
  weightByMetal: MetalWeightStat[];
  verifiedAttributedRevenue: number;
  configuredRewardSlots: number;
  selectedWinnerCount: number;
  publishedWinnerCount: number;
  unallocatedRankCount: number;
  physicalInventoryBlockers: string[];
  claimedRewards: number;
  pendingClaims: number;
  deliveryFulfillments: number;
  pickupFulfillments: number;
  completedFulfillments: number;
  lastUpdatedAt: string;
}

export interface PrizeDeliveryRecord {
  id: number;
  prizeDeliveryId?: number;
  prizeDeliveryCode: string;
  campaignId: number;
  drawId?: number;
  luckyDrawId?: number;
  winnerId: number;
  winnerUserId?: number;
  prizeCollectionType: PrizeCollectionType | null;
  prizeDeliveryStatus: PrizeDeliveryStatus;
  deliveryCharge: number;
  currency: string;
  deliveryPaymentStatus: 'NOT_REQUIRED' | 'PAYMENT_REQUIRED' | 'PAYMENT_PENDING_VERIFICATION' | string;
  recipientName?: string | null;
  recipientPhone?: string | null;
  nomineeName?: string | null;
  nomineePhone?: string | null;
  courierName?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  claimedAt?: string | null;
  expectedDeliveryDate?: string | null;
}

export interface PrizeDeliveryView {
  prizeDeliveryId: number;
  prizeDeliveryCode: string;
  campaignId: number;
  luckyDrawId: number;
  winnerId: number;
  prizeCollectionType: PrizeCollectionType | null;
  prizeDeliveryStatus: PrizeDeliveryStatus;
  deliveryCharge: number;
  currency: string;
  deliveryPaymentStatus: string;
  claimedAt: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  expectedDeliveryDate: string | null;
}

// Write DTOs matching CampaignRequests.java & CampaignPrizeDeliveryRequests.java
export interface CampaignConfigWrite {
  code?: string;
  name: string;
  description?: string | null;
  sponsorName?: string | null;
  sponsorDetails?: string | null;
  termsAndConditions: string;
  campaignType: CampaignType;
  purchaseStartsAt: string;
  purchaseEndsAt: string;
  minimumWeightGrams: number;
  eligibilityMode: EligibilityMode;
  paymentCutoffPolicy: PaymentCutoffPolicy;
  paymentGraceSeconds: number;
  timezone: string;
  visibility: CampaignVisibility;
  campaignMode: CampaignMode | 'test' | 'live';
  dailyPurchaseOpensAt?: string | null;
  dailyPurchaseClosesAt?: string | null;
  dailyDrawAt?: string | null;
  dailyDrawDayOffset: number;
  scheduleMode?: 'DAILY_FIXED' | 'ROLLING_DAILY' | 'INTERVAL';
  drawIntervalMinutes?: number | null;
  windowLengthMinutes?: number | null;
  includePreviousWinners: boolean;
  drawExecutionMode: 'AUTOMATIC' | 'MANUAL';
  announcementIntervalSeconds: number | null;
}

export interface EligibleVariantWrite {
  productId: number;
  variantId: number;
}

export interface ScheduleWrite {
  version: number;
  singleDrawAt?: string | null;
  winnerCount: number;
}

export interface RewardWrite {
  rank: number;
  variantId: number;
  quantity: number;
  expectedDeliveryDate: string;
}

export interface RewardsWrite {
  version: number;
  winnerCount: number;
  rewards: RewardWrite[];
}

export interface BulkRewardsWrite {
  version: number;
  drawIds: number[];
  winnerCount: number;
  rewards: RewardWrite[];
}

export interface BannerSelectionWrite {
  attachBannerIds?: number[];
  removeBannerIds?: number[];
  activeBannerIds?: number[];
}

export interface DeliveryConfigUpsert {
  homeDeliveryEnabled: boolean;
  deliveryCoverage?: DeliveryCoverage;
  nomineeCollectionEnabled: boolean;
  selfPickupEnabled: boolean;
  freeDeliveryEnabled: boolean;
  paidDeliveryEnabled: boolean;
  defaultDeliveryCharge: number;
  currency: string;
  claimDeadlineAt: string | null;
  prizeDeliveryInstructions: string | null;
}

export interface PickupGiftWrite {
  giftId: number;
  pickupLocationId?: number | null;
  quantityPerWinner: number;
  configuredStockLimit?: number | null;
  giftPolicy: GiftPolicy;
  active: boolean;
}

export interface DeliveryConfigurationWrite {
  config: DeliveryConfigUpsert;
  deliveryLocations: DeliveryLocationView[];
  pickupLocations: PickupLocationView[];
  pickupGifts: PickupGiftWrite[];
}

export interface CreateCampaignRequest {
  configuration: CampaignConfigWrite;
  eligibleVariants?: EligibleVariantWrite[];
  schedule?: ScheduleWrite;
  luckyDrawId?: number;
  luckyDrawRewards?: RewardsWrite;
  bulkWinnerPrizes?: BulkRewardsWrite;
  banners?: BannerSelectionWrite;
  deliveryConfiguration?: DeliveryConfigurationWrite;
}

export interface UpdateCampaignRequest extends CreateCampaignRequest {
  version: number;
}

export interface PrizeDeliveryStatusUpdateRequest {
  action: PrizeDeliveryAction;
  courierName?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  verificationCode?: string;
  idempotencyKey?: string;
}

export type CampaignGiftStatus = 'ACTIVE' | 'INACTIVE';
export type GiftImageViewType = 'FRONT' | 'LEFT' | 'RIGHT' | 'BACK' | 'TOP' | 'BOTTOM';
export type GiftStockAdjustmentType = 'ADD' | 'REMOVE';

export interface CampaignGiftInventory {
  giftId: number;
  availableQuantity: number;
  reservedQuantity: number;
  distributedQuantity: number;
  physicalStockQuantity: number;
  lowStockThreshold: number;
  lowStock: boolean;
  updatedAt?: string | null;
  version: number;
}

export interface CampaignGiftImages {
  front?: string | null;
  left?: string | null;
  right?: string | null;
  back?: string | null;
  top?: string | null;
  bottom?: string | null;
  expiresIn?: number;
}

export interface CampaignGift {
  giftId: number;
  giftCode: string;
  giftName: string;
  description?: string | null;
  category: string;
  status: CampaignGiftStatus;
  inventory: CampaignGiftInventory;
  images?: CampaignGiftImages | null;
  createdBy?: number;
  createdAt?: string;
  updatedAt?: string;
  version: number;
}

export interface CampaignGiftImageUploadResult {
  imageId: number;
  giftId: number;
  documentName: string;
  viewType: GiftImageViewType;
  downloadUrl: string;
  expiresIn: number;
}

export interface CreateCampaignGiftRequest {
  giftCode: string;
  giftName: string;
  description: string;
  category: string;
  initialStockQuantity: number;
  lowStockThreshold: number;
}

export interface UpdateCampaignGiftRequest {
  version: number;
  giftName: string;
  description: string;
  category: string;
}

export interface UpdateCampaignGiftStatusRequest {
  version: number;
  status: CampaignGiftStatus;
}

export interface AdjustGiftStockRequest {
  adjustmentType: GiftStockAdjustmentType;
  quantity: number;
  reason: string;
  idempotencyKey: string;
}

export interface UpdateGiftStockThresholdRequest {
  lowStockThreshold: number;
}

// Exact Admin Campaign API definitions (AdminCampaignController + AdminCampaignGiftController)
export const ADMIN_CAMPAIGN_OPERATIONS = {
  createCampaign: { id: 'create-campaign', name: 'Create campaign', method: 'POST', path: '' },
  updateCampaign: { id: 'update-campaign', name: 'Update campaign', method: 'PUT', path: '/{{campaignId}}' },
  getCampaignDetails: { id: 'get-campaign-details', name: 'Get campaign details', method: 'GET', path: '/{{campaignId}}' },
  listCampaigns: { id: 'list-campaigns', name: 'List campaigns', method: 'GET', path: '' },
  updateStatus: { id: 'update-status', name: 'Update campaign status', method: 'PATCH', path: '/{{campaignId}}/status' },
  cancelCampaign: { id: 'cancel-campaign', name: 'Cancel campaign', method: 'POST', path: '/{{campaignId}}/cancel' },
  listLuckyDraws: { id: 'list-lucky-draws', name: 'List lucky draws', method: 'GET', path: '/{{campaignId}}/lucky-draws' },
  getLuckyDraw: { id: 'get-lucky-draw', name: 'Get lucky draw', method: 'GET', path: '/{{campaignId}}/lucky-draws/{{luckyDrawId}}' },
  getLuckyDrawResults: { id: 'get-lucky-draw-results', name: 'Get lucky draw results', method: 'GET', path: '/{{campaignId}}/lucky-draws/{{luckyDrawId}}/results' },
  selectWinner: { id: 'select-winner', name: 'Select winner', method: 'POST', path: '/{{campaignId}}/lucky-draws/{{luckyDrawId}}/select-winner' },
  announceWinner: { id: 'announce-winner', name: 'Announce winner', method: 'POST', path: '/{{campaignId}}/lucky-draws/{{luckyDrawId}}/announce-winner' },
  listParticipants: { id: 'list-participants', name: 'List participants', method: 'GET', path: '/{{campaignId}}/participants' },
  listPurchases: { id: 'list-purchases', name: 'List purchases', method: 'GET', path: '/{{campaignId}}/purchases' },
  getSummary: { id: 'get-summary', name: 'Get campaign summary', method: 'GET', path: '/{{campaignId}}/summary' },
  listPrizeDeliveries: { id: 'list-prize-deliveries', name: 'List prize deliveries', method: 'GET', path: '/{{campaignId}}/prize-deliveries' },
  getPrizeDelivery: { id: 'get-prize-delivery', name: 'Get prize delivery', method: 'GET', path: '/{{campaignId}}/prize-deliveries/{{prizeDeliveryId}}' },
  updatePrizeDeliveryStatus: { id: 'update-prize-delivery-status', name: 'Update prize delivery status', method: 'PATCH', path: '/{{campaignId}}/prize-deliveries/{{prizeDeliveryId}}/status' },
  uploadBanner: { id: 'upload-banner', name: 'Upload banner', method: 'POST', path: '/{{campaignId}}/banners', multipart: true },
  previewBanner: { id: 'preview-banner', name: 'Preview banner', method: 'GET', path: '/{{campaignId}}/banners/{{bannerId}}/preview' },
  // Campaign Gifts APIs
  listGifts: { id: 'list-gifts', name: 'List gifts', method: 'GET', path: '/gifts' },
  createGift: { id: 'create-gift', name: 'Create gift', method: 'POST', path: '/gifts' },
  updateGift: { id: 'update-gift', name: 'Update gift', method: 'PUT', path: '/gifts/{{giftId}}' },
  updateGiftStatus: { id: 'update-gift-status', name: 'Update gift status', method: 'PATCH', path: '/gifts/{{giftId}}/status' },
  uploadGiftImage: { id: 'upload-gift-image', name: 'Upload gift image', method: 'POST', path: '/gifts/{{giftId}}/images', multipart: true },
  getGiftImages: { id: 'get-gift-images', name: 'Get gift images', method: 'GET', path: '/gifts/{{giftId}}/images' },
  adjustGiftStock: { id: 'adjust-gift-stock', name: 'Adjust gift stock', method: 'POST', path: '/gifts/{{giftId}}/stock-adjustments' },
  updateGiftStockThreshold: { id: 'update-gift-stock-threshold', name: 'Update gift stock threshold', method: 'PATCH', path: '/gifts/{{giftId}}/stock-threshold' },
} as const satisfies Record<string, Operation>;

export const ALL_ADMIN_OPERATIONS: Operation[] = Object.values(ADMIN_CAMPAIGN_OPERATIONS);
