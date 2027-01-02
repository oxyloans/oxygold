/*
 * Launch copy pass — 24 Dec 2026 (Rama + Claude), commit 58cd3b8.
 * Cart & checkout wording simplified and made friendlier: coupon / wallet /
 * session / checkout / consent error toasts and order-summary prompts.
 * ONLY visible strings changed — no logic, props, API fields, or the approved
 * consent / T&C legal text were touched.
 */
import { confirmedCampaign } from "./campaignEntryNotice";
import { showCampaignEntry } from "./showCampaignEntry";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { readConfirmedPurchase, physicalEvent, physicalItem } from "../analytics/physicalGold";
import { getCashfreeMode, canViewCampaigns } from "../Config";
import { useCampaignVisibility } from "./useCampaignVisibility";
import {
  AlertTriangle,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Loader2,
  MapPin,
  Shield,
  ShoppingBag,
  Sparkles,
  Trash2,
  Trophy,
  Wallet,
  X,
  ArrowLeft,
  Coins,
  Tag,
  CheckCircle2,
  Plus,
  Truck,
  PartyPopper,
  Gem,
  Pencil,
  Clock,
  Calendar,
  Layers,
  Package,
  ShoppingCart,
  Heart,
} from "lucide-react";

import { motion, useReducedMotion } from "framer-motion";
import { NaturalFireworks } from "./NaturalFireworks";
import { load } from "@cashfreepayments/cashfree-js";
import {
  analyzeCampaignCart,
  clearCampaignCheckoutContext,
  getCampaignCheckoutContext,
  setLastCampaignOrder,
  type CampaignCheckoutContext,
} from "./campaignCheckoutContext";
import { campaignCartProgress } from "./campaignCartProgress";
import { confirmCampaignAvailability, watchCampaignAvailability } from "./campaignAvailability";
import { QuantitySelector } from "./components/ui/QuantitySelector";
import { useCart } from "./CartContext";
import { useWishlist } from "./WishlistContext";
import {
    fetchAddresses,
    fetchCampaignDetail,
    fetchMyParticipation,
    type MyParticipation,
    createOrder,
    viewOrder,
    fetchWalletUtrDetails,
    confirmOrder,
    getUserProfile,
    saveUserConsent,
    fetchCampaignConsent,
    saveCampaignConsent,
    fetchGoldSilverRateBreakdown,
    isEntityActive,
    GoldSilverRateBreakdown
} from "./physicalGoldService";

/* ────────────────────────────────────────────────────────── */
/*  Types                                                     */
/* ────────────────────────────────────────────────────────── */
interface Address {
  id: string;
  type: "Home" | "Work" | "Other";
  flatNo: string;
  landMark: string;
  address: string;
  pinCode: string;
  state: string;
  latitude: string;
  longitude: string;
}

// Single OXYGOLD self-pickup centre shown at checkout. The server keeps the
// authoritative copy (oxygold.pickup.*); keep this text in step with it.
const PICKUP_CENTRE = {
  name: "OXYGOLD.AI — Miyapur Metro",
  address:
    "AI Research Center, Entrance D, SE02 Concourse, Miyapur Metro Station, Hyderabad, Telangana 500049",
  timing: "Collect same day or next day. Please carry a valid photo ID.",
};

interface PageState {
  addresses: Address[];
  selectedAddressId: string;
  collectionType: "DELIVERY" | "SELF_PICKUP";
  paymentMode: "WALLET" | "CASHFREE";
  walletBalance: number | null;
  loadingAddresses: boolean;
  loadingCheckout: boolean;
  orderSuccess: {
    orderNumber: string;
    paymentMethod?: string;
    entryCode?: string | null;
    campaignEligibility?: {
      campaignId?: number;
      campaignName?: string;
      drawId?: number | string;
    } | null;
  } | null;
  incrementingId: string | null;
  decrementingId: string | null;
  cartError: string;
  walletConfirmOpen: boolean;
  removeConfirmVariantId: string | null;
  confirmOrderModalOpen: boolean;
  orderId: string | number | null;
  paymentSessionId: string | null;
  txnId: string | null;
  profileReminderOpen: boolean;
  checkoutStep: "cart" | "checkout";
  successModalOpen: boolean;
}

const MISSING_LOCATION_MESSAGE =
  "This address is missing location coordinates. Please edit the address and capture your current location to proceed.";

const hasValidLocationCoordinates = (address?: Address): boolean => {
  if (!address || !address.latitude.trim() || !address.longitude.trim())
    return false;
  const latitude = Number(address.latitude);
  const longitude = Number(address.longitude);
  return (
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  );
};

/* ────────────────────────────────────────────────────────── */
/*  Helper Functions                                          */
/* ────────────────────────────────────────────────────────── */

const formatINR = (v: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(v);

const formatINRPrecise = (v: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(v);

/* ────────────────────────────────────────────────────────── */
/*  Confirmation Modal                                        */
/* ────────────────────────────────────────────────────────── */
interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  confirmClassName?: string;
  loading?: boolean;
}

interface SuccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  onContinueShopping: () => void;
  onViewLuckyDraw?: (campaignId: number, drawId?: number | string | null) => void;
  orderNumber: string;
  paymentMethod?: string;
  entryCode?: string | null;
  campaignEligibility?: {
    campaignId?: number;
    campaignName?: string;
    drawId?: number | string;
  } | null;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  confirmClassName,
  loading,
}) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-sm rounded-xl border border-[#E8E0D5] bg-white shadow-2xl overflow-hidden">
        <div className="px-5 py-5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer absolute right-4 top-4 flex h-7 w-7 items-center justify-center rounded-full border border-[#E8E0D5] bg-[#F5F2EE] text-[#8A8A8A] transition hover:bg-[#EDE9E2]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          <div className="flex items-start gap-3 mb-3">
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <h3 className="text-[14px] font-semibold text-[#1A1A1A] leading-snug pt-1">
              {title}
            </h3>
          </div>
          <div className="mb-5 pl-12 text-[13px] text-[#6B6B6B] leading-relaxed">
            {description}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer flex-1 rounded-lg border border-[#E8E0D5] bg-white px-4 py-2 text-[12px] font-medium text-[#6B6B6B] transition hover:bg-[#F5F2EE]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={onConfirm}
              className={`cursor-pointer flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-[12px] font-medium transition disabled:opacity-60 ${confirmClassName ?? "bg-[#8B6914] text-white hover:bg-[#7A5C10]"}`}
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                confirmLabel
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const SuccessModal: React.FC<SuccessModalProps> = (props) => {
  const reducedMotion = useReducedMotion();
  if (!props.isOpen) return null;
  const campaignName = props.campaignEligibility?.campaignName?.trim();
  const headline = campaignName
    ? /lucky\s*draw/i.test(campaignName)
      ? `You're in the ${campaignName}!`
      : `You're in the ${campaignName} lucky draw!`
    : null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-order-success-title"
    >
      <div className="absolute inset-0 bg-black/45 backdrop-blur-xs" />
      {!reducedMotion && <NaturalFireworks variant="screen" />}
      <div className="relative w-full max-w-md overflow-hidden rounded-[28px] border border-[#E8E0D5] bg-white p-6 sm:p-8 shadow-[0_20px_50px_rgba(139,105,20,0.18)] text-center">
        <div className="pointer-events-none absolute -top-20 -right-20 h-40 w-40 rounded-full bg-[#F5EDD6]/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-20 h-40 w-40 rounded-full bg-[#8B6914]/10 blur-3xl" />

        <div className="relative space-y-5">
          <div className="mx-auto relative h-20 w-20">
            <div className="absolute inset-0 rounded-full bg-emerald-500/15 animate-ping duration-[2000ms]" />
            <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl bg-emerald-50 border border-emerald-500/20 shadow-sm">
              <CheckCircle2 className="h-10 w-10 text-emerald-500" strokeWidth={1.6} />
            </div>
          </div>

          <div className="space-y-2">
            <h3
              id="wallet-order-success-title"
              className="text-2xl font-bold tracking-tight text-[#1A1A1A]"
            >
              Payment Successful
            </h3>
            <p className="text-[14px] text-[#6B6B6B] leading-relaxed">
              Your order{" "}
              {props.orderNumber ? (
                <span className="font-semibold text-[#8B6914]">
                  #{props.orderNumber}
                </span>
              ) : null}{" "}
              has been successfully placed and is being processed.
            </p>
          </div>

          <div className="rounded-2xl border border-[#F5EDD6] bg-[#FDFCFB] p-4 space-y-2 text-left">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.15em] text-[#8A8A8A]">
              Transaction Details
            </p>
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-[#8A8A8A]">Status</span>
              <span className="font-semibold text-emerald-600">Paid</span>
            </div>
            {props.paymentMethod && (
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-[#8A8A8A]">Payment Method</span>
                <span className="font-semibold text-[#1A1A1A]">{props.paymentMethod}</span>
              </div>
            )}
          </div>

          {headline && (
            <div className="relative overflow-hidden rounded-2xl border-2 border-[#D4AF37]/85 bg-gradient-to-br from-[#0F0B03] via-[#1C1507] to-[#08241C] px-4 py-4 text-left text-white shadow-[0_12px_28px_rgba(140,95,12,0.28)]">
              {!reducedMotion && <NaturalFireworks variant="card" />}
              <div className="relative z-10 flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FDE047] via-[#F59E0B] to-[#D97706] text-[#1A1200]">
                  <PartyPopper className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-bold leading-snug text-[#FFFBEB] break-words">
                    {headline}
                  </p>
                  {props.campaignEligibility?.drawId != null && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#86EFAC]">
                      <Sparkles className="h-3 w-3 shrink-0" />
                      Your entry is confirmed for Draw ID {props.campaignEligibility.drawId}
                      {props.entryCode ? ` · Code: ${props.entryCode}` : "."}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="pt-1 space-y-2.5">
            {props.campaignEligibility?.campaignId && props.onViewLuckyDraw && (
              <button
                type="button"
                onClick={() =>
                  props.onViewLuckyDraw!(
                    props.campaignEligibility!.campaignId!,
                    props.campaignEligibility!.drawId,
                  )
                }
                className="cursor-pointer w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#8B6914] to-[#B8860B] px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#8B6914]/25 transition hover:brightness-110 active:scale-[0.98]"
              >
                <Trophy className="h-4 w-4" />
                View Lucky Draw
              </button>
            )}
            <button
              type="button"
              onClick={props.onClose}
              className="cursor-pointer w-full flex items-center justify-center gap-2 rounded-2xl bg-[#1A1200] px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-black/10 transition hover:bg-[#2A1E00] active:scale-[0.98]"
            >
              <Package className="h-4 w-4" />
              Track Your Order
            </button>
            <button
              type="button"
              onClick={props.onContinueShopping}
              className="cursor-pointer w-full flex items-center justify-center gap-2 rounded-2xl border border-[#E8E0D5] bg-white px-5 py-3.5 text-sm font-semibold text-[#1A1A1A] transition hover:bg-[#FDFCFB] hover:border-[#8B6914]/30"
            >
              <ShoppingBag className="h-4 w-4 text-[#8B6914]" />
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ConsentModalProps {
  isOpen: boolean;
  emailConsent: boolean;
  mobileConsent: boolean;
  loading: boolean;
  error: string;
  onEmailChange: (checked: boolean) => void;
  onMobileChange: (checked: boolean) => void;
  onSkip: () => void;
  onConfirm: () => void;
}

const ConsentModal: React.FC<ConsentModalProps> = ({
  isOpen,
  emailConsent,
  mobileConsent,
  loading,
  error,
  onEmailChange,
  onMobileChange,
  onSkip,
  onConfirm,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-4" role="presentation">
      <div className="absolute inset-0 bg-black/45" />
      <div
        className="relative w-full max-w-md rounded-2xl border border-[#E8E0D5] bg-white shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="winner-consent-title"
        aria-describedby="winner-consent-description"
      >
        <div className="border-b border-[#F0EBE1] px-5 py-4">
          <h2 id="winner-consent-title" className="text-[16px] font-semibold text-[#1A1A1A]">
            Lucky draw announcement consent
          </h2>
          <p id="winner-consent-description" className="mt-1.5 text-[12px] leading-5 text-[#6B6258]">
            You can skip this step and continue your order.
          </p>
          <p className="mt-2 rounded-lg border border-[#E8DEC3] bg-[#FDF8EC] px-3 py-2 text-[11.5px] font-medium leading-4.5 text-[#7A5C10]">
            Note: Only if you check mobile number or email address consent are you eligible to participate in the lucky draw.
          </p>
        </div>
        <div className="space-y-3 px-5 py-4">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E8E0D5] bg-[#FAF8F4] p-3 transition hover:border-[#C9B87A]">
            <input
              type="checkbox"
              checked={mobileConsent}
              onChange={(event) => onMobileChange(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#8B6914]"
            />
            <span>
              <span className="block text-[13px] font-semibold text-[#1A1A1A]">Mobile number</span>
              <span className="mt-0.5 block text-[11px] text-[#8A8A8A]">This mobile number will be used for lucky draw notifications and disclosures.</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E8E0D5] bg-[#FAF8F4] p-3 transition hover:border-[#C9B87A]">
            <input
              type="checkbox"
              checked={emailConsent}
              onChange={(event) => onEmailChange(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#8B6914]"
            />
            <span>
              <span className="block text-[13px] font-semibold text-[#1A1A1A]">Email address</span>
              <span className="mt-0.5 block text-[11px] text-[#8A8A8A]">This email will be used for lucky draw notifications and disclosures.</span>
            </span>
          </label>
          {error && (
            <p className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12px] text-rose-700" role="alert">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          )}
        </div>
        <div className="flex gap-2 border-t border-[#F0EBE1] px-5 py-4">
          <button
            type="button"
            onClick={onSkip}
            disabled={loading}
            className="flex-1 rounded-lg border border-[#E8E0D5] bg-white px-4 py-2.5 text-[12px] font-medium text-[#6B6258] transition hover:bg-[#F5F2EE] disabled:cursor-not-allowed disabled:opacity-60"
          >
            Skip & continue
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#8B6914] px-4 py-2.5 text-[12px] font-semibold text-white transition hover:bg-[#76570F] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {loading ? "Saving your consent..." : "Continue"}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ────────────────────────────────────────────────────────── */
/*  Coupon Countdown Timer Component                          */
/* ────────────────────────────────────────────────────────── */
const CouponCountdown: React.FC<{ endDateTime?: string }> = ({
  endDateTime,
}) => {
  const [timeLeft, setTimeLeft] = useState<string>("");

  useEffect(() => {
    if (!endDateTime) return;

    const updateTimer = () => {
      let parseableStr = endDateTime;
      if (
        endDateTime.includes("T") &&
        !endDateTime.endsWith("Z") &&
        !endDateTime.includes("+") &&
        !endDateTime.slice(10).includes("-")
      ) {
        parseableStr = endDateTime + "Z";
      }
      const target = new Date(parseableStr).getTime();
      const now = new Date().getTime();
      const diff = target - now;

      if (isNaN(target) || diff <= 0) {
        setTimeLeft("Expired");
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor(
        (diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60),
      );
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      if (days > 0) {
        setTimeLeft(
          `${days}d ${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m`,
        );
      } else {
        setTimeLeft(
          `${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`,
        );
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [endDateTime]);

  if (!timeLeft || timeLeft === "Expired") return null;

  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-600 border border-rose-200/80 text-[11px] font-extrabold shrink-0">
      <Clock size={11} className="text-rose-500" />
      Ends in {timeLeft}
    </span>
  );
};

/* ────────────────────────────────────────────────────────── */
/*  CartPage                                                  */
/* ────────────────────────────────────────────────────────── */
const detectMetalType = (
  productName?: string,
  purity?: string,
  categoryName?: string,
): "GOLD" | "SILVER" | "OTHER" => {
  const cat = (categoryName ?? "").trim().toLowerCase();
  if (cat === "gold" || /\bgold\b/.test(cat)) return "GOLD";
  if (cat === "silver" || /\bsilver\b/.test(cat)) return "SILVER";

  const name = (productName ?? "").toLowerCase();
  if (/\bsilver\b/.test(name)) return "SILVER";
  if (/\bgold\b/.test(name)) return "GOLD";

  const p = (purity ?? "").toLowerCase();
  if (/22k|24k|18k|916|995/.test(p)) return "GOLD";
  if (/999|925/.test(p)) return "SILVER";

  return "OTHER";
};

const formatCurrency2 = (val: number): string =>
  val.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const CartPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    cartItems,
    isLoading: cartLoading,
    incrementQuantity,
    decrementQuantity,
    removeFromCart,
    clearCart,
    refreshCart,
    totalItems,
    cartSubtotal,
    totalGstCharges,
    totalMakingCharges,
    totalPayableAmount,
    totalHandlingCharges,
    deliveryFee,
    deliveryDistanceKm,
    ratePerKm,
    totalDiscountAmount,
    totalDiscountPercentage,
    cartNotification,
    dismissCartNotification,
    appliedCoupon,
    availableCoupons,
    isCouponsLoading,
    couponDiscountAmount,
    loadAvailableCoupons,
    applyCoupon,
    removeAppliedCoupon,
  } = useCart();

  const { isInWishlist, toggleWishlist } = useWishlist();
  const amountDue = Math.max(0, totalPayableAmount - couponDiscountAmount);

  const cartViewedRef = useRef(false);
  useEffect(() => {
    if (!cartViewedRef.current && !cartLoading && cartItems.length) {
      cartViewedRef.current = physicalEvent('view_cart', cartItems.map(i => physicalItem(i.product, i.variant, i.quantity)));
    }
  }, [cartItems, cartLoading]);

  const [couponInput, setCouponInput] = useState("");
  const [couponError, setCouponError] = useState("");
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [showAvailableList, setShowAvailableList] = useState(true);
  const [expandedCouponId, setExpandedCouponId] = useState<
    number | string | null
  >(null);
  const [showAllCartItems, setShowAllCartItems] = useState(false);
  const [showAllSummaryItems, setShowAllSummaryItems] = useState(false);
  const [showFeeBreakdown, setShowFeeBreakdown] = useState(false);
  const [showAllAddresses, setShowAllAddresses] = useState(false);
  const [isCouponsModalOpen, setIsCouponsModalOpen] = useState(false);
  const [testuser, setTestuser] = useState(false);
  const [consentModalOpen, setConsentModalOpen] = useState(false);
  const [consentEmail, setConsentEmail] = useState(false);
  const [consentMobile, setConsentMobile] = useState(false);
  const [consentLoading, setConsentLoading] = useState(false);
  const [consentError, setConsentError] = useState("");

  useEffect(() => {
    loadAvailableCoupons();
  }, [loadAvailableCoupons]);

  useEffect(() => {
    if (appliedCoupon?.couponCode) {
      setCouponInput(appliedCoupon.couponCode);
    }
  }, [appliedCoupon]);

  const handleApplyCoupon = async (code: string) => {
    if (!code || !code.trim()) return;
    setIsApplyingCoupon(true);
    setCouponError("");
    dismissCartNotification();
    try {
      await applyCoupon(code);
      setCouponInput(code.trim().toUpperCase());
    } catch (err: any) {
      setCouponError(err.message || "Couldn't apply that coupon — please check the code and try again.");
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const handleApplyCouponInModal = async (code: string) => {
    if (!code || !code.trim()) return;
    setIsApplyingCoupon(true);
    setCouponError("");
    dismissCartNotification();
    try {
      await applyCoupon(code);
      setCouponInput(code.trim().toUpperCase());
      setIsCouponsModalOpen(false);
    } catch (err: any) {
      setCouponError(err.message || "Couldn't apply that coupon — please check the code and try again.");
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const priceBreakdownRef = useRef<HTMLDivElement | null>(null);
  const [rateBreakdown, setRateBreakdown] =
    useState<GoldSilverRateBreakdown | null>(null);
  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const discountModalShownRef = useRef(false);

  const hasSilverItems = cartItems.some(
    (item) =>
      /silver/i.test(item.product?.productName || "") ||
      /silver/i.test(item.variant?.purity || ""),
  );
  const isSilverCart = hasSilverItems;
  const metalName = hasSilverItems ? "Silver" : "Gold";

  useEffect(() => {
    if (!cartItems || cartItems.length === 0) {
      setRateBreakdown(null);
      setShowDiscountModal(false);
      return;
    }

    let isMounted = true;
    (async () => {
      try {
        // Fetch rate breakdown for items in the cart
        const breakdowns = await Promise.all(
          cartItems.map(async (item) => {
            try {
              const res = await fetchGoldSilverRateBreakdown(
                item.variant.id,
                item.quantity || 1,
              );
              return ((res as any)?.data ??
                (res as any)?.body ??
                res) as GoldSilverRateBreakdown;
            } catch (err) {
              console.error(
                `[CartSlider] Failed breakdown for variant ${item.variant.id}:`,
                err,
              );
              return null;
            }
          }),
        );

        if (!isMounted) return;

        const valid = breakdowns.filter(
          (b): b is GoldSilverRateBreakdown => b !== null,
        );
        if (valid.length > 0) {
          // Pick the breakdown that contains the discount (or first item) directly without any calculations
          const targetBreakdown =
            valid.find(
              (b) =>
                Number(b.discountPercentage || 0) > 0 ||
                Number(b.discountAmount || 0) > 0,
            ) ?? valid[0];

          console.log(
            "[CartSlider] Direct API breakdown response (no calculation):",
            targetBreakdown,
          );
          setRateBreakdown(targetBreakdown);

          const discPct = Number(targetBreakdown.discountPercentage || 0);
          const discAmt = Number(targetBreakdown.discountAmount || 0);

          // If discount is not zero, open modal
          if (discPct > 0 || discAmt > 0) {
            setShowDiscountModal(true);
          } else {
            setShowDiscountModal(false);
          }
        } else {
          setRateBreakdown(null);
          setShowDiscountModal(false);
        }
      } catch (err) {
        console.error("[CartSlider] Error fetching rate breakdowns:", err);
        if (isMounted) {
          setRateBreakdown(null);
          setShowDiscountModal(false);
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [cartItems]);

  const [s, setS] = useState<PageState>({
    addresses: [],
    selectedAddressId: "",
    collectionType: "DELIVERY",
    paymentMode: "CASHFREE",
    walletBalance: null,
    loadingAddresses: false,
    loadingCheckout: false,
    orderSuccess: null,
    incrementingId: null,
    decrementingId: null,
    cartError: "",
    walletConfirmOpen: false,
    removeConfirmVariantId: null,
    confirmOrderModalOpen: false,
    orderId: null,
    paymentSessionId: null,
    txnId: null,
    profileReminderOpen: false,
    checkoutStep: "cart",
    successModalOpen: false,
  });

  const patch = useCallback(
    (partial: Partial<PageState>) => setS((prev) => ({ ...prev, ...partial })),
    [],
  );

  useEffect(() => {
    if (s.checkoutStep !== "checkout") return;

    const scrollToCheckoutStart = () => {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    };

    scrollToCheckoutStart();
    const frameId = window.requestAnimationFrame(scrollToCheckoutStart);
    return () => window.cancelAnimationFrame(frameId);
  }, [s.checkoutStep]);

  useEffect(() => {
    const stored = localStorage.getItem("user");
    if (!stored) return;
    const uid = JSON.parse(stored).data.userId;
    if (!uid) return;

    (async () => {
      patch({ loadingAddresses: true });
      try {
        const [addrResult, walletResult] = await Promise.allSettled([
          fetchAddresses(uid),
          fetchWalletUtrDetails(uid),
        ]);

        const addrRes =
          addrResult.status === "fulfilled" ? addrResult.value : null;
        const walletRes =
          walletResult.status === "fulfilled" ? walletResult.value : null;

        const mapped: Address[] = (
          addrRes?.data.reverse() ||
          addrRes ||
          []
        ).map((a: any) => ({
          id: String(a.id),
          type: a.type || "Home",
          flatNo: a.flatNo || "",
          landMark: a.landMark || "",
          address: a.address || "",
          pinCode: a.pinCode || "",
          state: a.state || "",
          latitude:
            a.latitude !== null && a.latitude !== undefined
              ? String(a.latitude)
              : "",
          longitude:
            a.longitude !== null && a.longitude !== undefined
              ? String(a.longitude)
              : "",
        }));

        const preferredDefault =
          mapped.find(hasValidLocationCoordinates) ?? mapped[0];

        const rawWalletAmount =
          walletRes?.transactionAmount ?? walletRes?.data?.transactionAmount;
        const parsedWalletAmount = Number(rawWalletAmount);
        const loadedWalletBalance: number | null =
          rawWalletAmount !== undefined &&
          rawWalletAmount !== null &&
          Number.isFinite(parsedWalletAmount)
            ? Math.round(parsedWalletAmount * 100) / 100
            : null;
        patch({
          addresses: mapped,
          selectedAddressId: preferredDefault?.id ?? "",
          walletBalance: loadedWalletBalance,
          ...(loadedWalletBalance === null || loadedWalletBalance <= 0 ? { paymentMode: "CASHFREE" as const } : {}),
          loadingAddresses: false,
        });
      } catch (err) {
        console.error("Cart init error:", err);
        patch({ loadingAddresses: false });
      }
    })();
  }, []);

  useEffect(() => {
    if (!s.selectedAddressId) return;

    const syncAddressCart = async () => {
      const selectedAddress = s.addresses.find(
        (address) => address.id === s.selectedAddressId,
      );
      if (!hasValidLocationCoordinates(selectedAddress)) {
        patch({ cartError: MISSING_LOCATION_MESSAGE });
        return;
      }

      patch({ cartError: "" });
      await refreshCart(s.selectedAddressId);
    };

    syncAddressCart();
  }, [s.addresses, s.selectedAddressId, refreshCart, patch]);

  const handleIncrement = useCallback(
    async (variantId: string) => {
      patch({ incrementingId: variantId });
      try {
        await incrementQuantity(variantId);
      } finally {
        patch({ incrementingId: null });
      }
    },
    [incrementQuantity, patch],
  );

  const handleDecrement = useCallback(
    async (variantId: string, cartId: number | undefined) => {
      patch({ decrementingId: variantId });
      try {
        await decrementQuantity(variantId, cartId);
      } finally {
        patch({ decrementingId: null });
      }
    },
    [decrementQuantity, patch],
  );

  const requestRemove = (variantId: string) =>
    patch({ removeConfirmVariantId: variantId });

  const selectAddress = useCallback(
    (addressId: string) => {
      patch({ selectedAddressId: addressId, cartError: "" });
    },
    [patch],
  );

  const confirmRemove = () => {
    if (s.removeConfirmVariantId) removeFromCart(s.removeConfirmVariantId);
    patch({ removeConfirmVariantId: null });
  };

  const { campaignsVisible } = useCampaignVisibility();
  const [campaignCtx, setCampaignCtx] = useState<CampaignCheckoutContext | null>(() =>
    getCampaignCheckoutContext(),
  );

  useEffect(() => {
    if (!campaignsVisible && campaignCtx) {
      clearCampaignCheckoutContext();
      setCampaignCtx(null);
    }
  }, [campaignsVisible, campaignCtx]);

  const campaignAnalysis = useMemo(() => {
    if (!campaignCtx) return null;
    const items = cartItems.map(({ cartId, product, variant, quantity }) => ({
      cartItemId: cartId,
      productId: product.id,
      variantId: variant.id,
      productName: product.productName,
      metal: (product as any).metal || (product as any).categoryName || "",
      weight: variant.weight,
      quantity,
    }));
    return analyzeCampaignCart(items, campaignCtx);
  }, [campaignCtx, cartItems]);

  const [drawProgress, setDrawProgress] = useState<MyParticipation | null>(null);
  useEffect(() => {
    if (!campaignCtx) return;
    const { campaignId } = campaignCtx;
    let version = 0;
    const watcher = watchCampaignAvailability(campaignId, fetchCampaignDetail, (detail, confirmed) => {
      const request = ++version;
      setDrawProgress(null);
      const drawId = detail?.currentDrawId;
      if (!confirmed || !drawId || detail.participationAvailability !== "OPEN") return;
      void fetchMyParticipation(campaignId, drawId).then(part => {
        if (request === version && part.campaignId === campaignId && part.drawId === drawId) {
          setDrawProgress(part);
        }
      }).catch(() => { /* Availability watcher retries on the next refresh. */ });
    });
    window.addEventListener("focus", watcher.refresh);
    return () => {
      ++version;
      watcher.stop();
      window.removeEventListener("focus", watcher.refresh);
    };
  }, [campaignCtx]);

  const cartGrams = campaignAnalysis?.eligibleItems.reduce(
    (sum, item) => sum + (Number(item.weight) || 0) * (Number(item.quantity) || 1), 0,
  ) ?? 0;
  const progress = drawProgress && campaignCartProgress(drawProgress, cartGrams);

  const isOnlinePayment = s.paymentMode === "CASHFREE";
  const onlinePaymentFee = isOnlinePayment
    ? Math.round(amountDue * 0.02 * 100) / 100
    : 0;
  const checkoutAmountDue = amountDue + onlinePaymentFee;

  useEffect(() => {
    if (campaignCtx && cartItems.length === 0) {
      clearCampaignCheckoutContext();
      setCampaignCtx(null);
    }
  }, [campaignCtx, cartItems.length]);

  const exitCampaignCheckout = useCallback(() => {
    clearCampaignCheckoutContext();
    setCampaignCtx(null);
    patch({ cartError: "" });
  }, [patch]);

  const handleCheckoutClick = () => {
    // Self-pickup needs no delivery address; delivery still requires one.
    if (s.collectionType === "DELIVERY" && !s.selectedAddressId) return;
    if (campaignCtx && campaignAnalysis && !campaignAnalysis.canCheckoutForCampaign) {
      patch({
        cartError:
          campaignAnalysis.blockingReason ||
          "Your cart isn't ready for Lucky Draw checkout yet.",
      });
      return;
    }
    const selectedAddr = s.addresses.find((a) => a.id === s.selectedAddressId);
    const missingLocation =
      !!selectedAddr && !hasValidLocationCoordinates(selectedAddr);

    if (missingLocation) {
      patch({ cartError: MISSING_LOCATION_MESSAGE });
      return;
    }

    physicalEvent('begin_checkout', cartItems.map(i => physicalItem(i.product, i.variant, i.quantity)), {
      coupon: appliedCoupon?.couponCode, campaign_id: campaignCtx?.campaignId, collection_type: s.collectionType
    });
    if (s.paymentMode === "WALLET") {
      if (s.walletBalance === null) {
        patch({ cartError: "We couldn't read your wallet balance — please refresh and try again." });
        return;
      }
      if (s.walletBalance < amountDue) {
        patch({
          cartError: `Insufficient wallet balance. Load ${formatINRPrecise(amountDue - s.walletBalance)} to your wallet to continue.`,
        });
        return;
      }
      patch({ walletConfirmOpen: true });
      return;
    }

    if (s.paymentMode === "CASHFREE" || s.paymentMode === "WALLET") {
      // keep executeCheckout(skipConsentCheck = false) strictly boolean
    }
    executeCheckout();
  };

  const executeCheckout = async (skipConsentCheck = false) => {
    if (s.paymentMode === "WALLET") {
      if (s.walletBalance === null) {
        patch({ cartError: "We couldn't read your wallet balance — please refresh and try again." });
        return;
      }
      if (s.walletBalance < amountDue) {
        patch({
          cartError: `Insufficient wallet balance. Load ${formatINRPrecise(amountDue - s.walletBalance)} to your wallet to continue.`,
        });
        return;
      }
    }

    patch({ walletConfirmOpen: false, loadingCheckout: true });
    const stored = localStorage.getItem("user");
    if (!stored) return;
    try {
      const userId = JSON.parse(stored)?.data?.userId;
      if (!userId) {
        alert("Your session timed out — please sign in again.");
        return;
      }

      let isTestCheckout = false;
      try {
        const profileRes = await getUserProfile(userId);
        const profile =
          profileRes?.data?.body || profileRes?.data || profileRes;
        if (!profile?.firstName) {
          patch({ profileReminderOpen: true, loadingCheckout: false });
          return;
        }
        isTestCheckout = Boolean(profile?.testUser);
        setTestuser(isTestCheckout);
        const allowCampaignsForUser = canViewCampaigns(Boolean(profile?.testUser));

        const hasCampaignEligibleInCart =
          Boolean(campaignCtx) && (campaignAnalysis?.eligibleItems.length ?? 0) > 0;

        // Winner-display consent. For a campaign checkout we require consent for THIS
        // campaign (per-campaign, DPDP); otherwise we fall back to the per-user flag.
        if ((allowCampaignsForUser || hasCampaignEligibleInCart) && skipConsentCheck !== true) {
          let needConsent: boolean;
          if (campaignCtx) {
            let alreadyConsented = false;
            try {
              const cc = await fetchCampaignConsent(campaignCtx.campaignId);
              alreadyConsented = cc?.consented === true;
              setConsentEmail(cc?.emailConsent === true || profile?.emailConsent === true);
              setConsentMobile(cc?.mobileConsent === true || profile?.mobileConsent === true);
            } catch {
              // If the status check fails, ask anyway (pre-ticked from the profile).
              setConsentEmail(profile?.emailConsent === true);
              setConsentMobile(profile?.mobileConsent === true);
            }
            needConsent = !alreadyConsented;
          } else {
            const consentTaken = profile?.consentTaken === true || String(profile?.consentTaken).toLowerCase() === "true";
            setConsentEmail(profile?.emailConsent === true);
            setConsentMobile(profile?.mobileConsent === true);
            needConsent = !consentTaken;
          }
          if (needConsent) {
            setConsentError("");
            setConsentModalOpen(true);
            patch({ loadingCheckout: false });
            return;
          }
        }
      } catch {
        patch({ profileReminderOpen: true, loadingCheckout: false });
        return;
      }

      const effectivePaymentMode = s.paymentMode;
      const redirectionUrl =
        effectivePaymentMode === "CASHFREE"
          ? `${window.location.origin}/physical-gold/payment-status`
          : undefined;

      if (campaignCtx) {
        const freshCheck = analyzeCampaignCart(
          cartItems.map(({ cartId, product, variant, quantity }) => ({
            cartItemId: cartId,
            productId: product.id,
            variantId: variant.id,
            productName: product.productName,
            metal: (product as any).metal || (product as any).categoryName || "",
            weight: variant.weight,
            quantity,
          })),
          campaignCtx,
        );
        if (!freshCheck.canCheckoutForCampaign) {
          patch({
            cartError:
              freshCheck.blockingReason ||
              "Your cart isn't ready for Lucky Draw checkout yet.",
            loadingCheckout: false,
          });
          return;
        }
      }

      if (campaignCtx) {
        await confirmCampaignAvailability(campaignCtx.campaignId, fetchCampaignDetail);
      }

      const gaItems = cartItems.map(ci => physicalItem(ci.product, ci.variant, ci.quantity));
      const checkoutMeta = { coupon: appliedCoupon?.couponCode, campaign_id: campaignCtx?.campaignId, collection_type: s.collectionType };
      physicalEvent('add_shipping_info', gaItems, { ...checkoutMeta, shipping_tier: s.collectionType });
      physicalEvent('add_payment_info', gaItems, { ...checkoutMeta, payment_type: effectivePaymentMode });

      const res = await createOrder({
        userId,
        collectionType: s.collectionType,
        ...(s.collectionType === "DELIVERY"
          ? { addressId: parseInt(s.selectedAddressId) }
          : {}),
        notes: campaignCtx
          ? `Campaign Order (#${campaignCtx.campaignId})`
          : "Physical Gold Order",
        paymentMode: effectivePaymentMode,
        ...(appliedCoupon?.couponCode && {
          couponCode: appliedCoupon.couponCode,
        }),
        ...(redirectionUrl && { returnUrl: redirectionUrl }),
        ...(campaignCtx ? { campaignId: campaignCtx.campaignId } : {}),
      });

      if (res.success) {
        physicalEvent('order_created', [], { payment_type: effectivePaymentMode, campaign_id: campaignCtx?.campaignId });
        if (campaignCtx) {
          setLastCampaignOrder({
            orderId: String(res.data.id ?? res.data.orderId ?? ""),
            userId,
            campaignId: campaignCtx.campaignId,
            campaignName: campaignCtx.campaignName,
            minimumWeightGrams: campaignCtx.minimumWeightGrams,
          });
          clearCampaignCheckoutContext();
          setCampaignCtx(null);
        }
        const orderId = res.data.id || res.data.orderId;
        const orderNumber = res.data.orderNumber;

        if (effectivePaymentMode === "WALLET") {
          // Confirm the payment state and sales breakdown via authenticated order details.
          // Analytics must never block the success UI.
          if (orderId) void readConfirmedPurchase(viewOrder, orderId, {
            paymentType: 'WALLET', campaignId: campaignCtx?.campaignId, testUser: isTestCheckout
          });
          // The order response precedes the wallet post-commit eligibility update.
          let confirmedEntry: Awaited<ReturnType<typeof confirmedCampaign>> | null = null;
          if (campaignsVisible && orderId && res.data.campaignEligibility) {
            confirmedEntry = await confirmedCampaign(orderId, viewOrder);
          }
          const eligibility = res.data.campaignEligibility
            ? {
                ...res.data.campaignEligibility,
                campaignId:
                  res.data.campaignEligibility.campaignId ?? confirmedEntry?.campaignId,
                campaignName:
                  res.data.campaignEligibility.campaignName ?? confirmedEntry?.campaignName,
                drawId: res.data.campaignEligibility.drawId ?? confirmedEntry?.drawId,
              }
            : null;
          if (confirmedEntry?.status === 'ELIGIBLE') physicalEvent('campaign_entry_confirmed', [], { campaign_id: confirmedEntry.campaignId, draw_id: confirmedEntry.drawId });
          clearCart();
          patch({
            loadingCheckout: false,
            successModalOpen: true,
            orderSuccess: {
              orderNumber,
              paymentMethod: "OXYGOLD.AI Wallet",
              entryCode:
                (confirmedEntry as { entryCode?: string | null } | null)?.entryCode ??
                null,
              campaignEligibility: eligibility,
            },
          });
        } else if (s.paymentMode === "CASHFREE") {
          patch({
            orderId,
            orderSuccess: { orderNumber },
            paymentSessionId: res.data.paymentSessionId,
            txnId: res.data.txnId,
            confirmOrderModalOpen: true,
            loadingCheckout: false,
          });
        } else {
          patch({
            loadingCheckout: false,
            successModalOpen: true,
            orderSuccess: {
              orderNumber,
              paymentMethod: "OXYGOLD.AI Wallet",
              campaignEligibility: res.data.campaignEligibility ?? null,
            },
          });
        }
      }
    } catch (err: any) {
      physicalEvent('checkout_error', [], { payment_type: s.paymentMode });
      alert(err.message || "Checkout didn't go through — please try again.");
      patch({ loadingCheckout: false });
    }
  };

  const handleConsentConfirm = async () => {
    if (!consentEmail && !consentMobile) {
      setConsentError("Tick mobile number or email consent to join the Lucky Draw, or choose Skip & continue.");
      return;
    }

    setConsentLoading(true);
    setConsentError("");
    try {
      if (campaignCtx) {
        // Record consent for THIS campaign (keeps the per-user profile in sync too).
        await saveCampaignConsent(campaignCtx.campaignId, {
          mobileConsent: consentMobile,
          emailConsent: consentEmail,
          noticeVersion: "v1",
        });
      } else {
        await saveUserConsent({
          mobileConsent: consentMobile,
          emailConsent: consentEmail,
        });
      }
      setConsentModalOpen(false);
      await executeCheckout();
    } catch (err: any) {
      setConsentError(err?.message || "We couldn't save your consent — please try again.");
    } finally {
      setConsentLoading(false);
    }
  };

  const handleConsentSkip = async () => {
    setConsentLoading(true);
    setConsentError("");
    setConsentModalOpen(false);
    try {
      await executeCheckout(true);
    } finally {
      setConsentLoading(false);
    }
  };

  const handleConfirmOrder = async () => {
    if (!s.orderId) return;
    patch({ loadingCheckout: true });
    try {
      // await confirmOrder(s.orderId);
      if (s.paymentMode === "CASHFREE" && s.paymentSessionId) {
        const modeType = getCashfreeMode(Boolean(testuser));
        const cashfree = await load({ mode: modeType });
        const orderNumber = s.orderSuccess?.orderNumber || "";
        physicalEvent('payment_redirect', [], { payment_type: 'CASHFREE' });
        cashfree.checkout({
          paymentSessionId: s.paymentSessionId,
          redirectTarget: "_self",
          returnUrl: `${window.location.origin}/physical-gold/payment-status?order_id=${s.txnId}&internal_id=${s.orderId}&order_number=${orderNumber}`,
        });
      } else {
        clearCart();
        const orderNumber = s.orderSuccess?.orderNumber || "";
        navigate(
          `/physical-gold/payment-status?order_id=${s.orderId}&internal_id=${s.orderId}&order_number=${orderNumber}`,
        );
      }
    } catch (err: any) {
      alert(err.message || "We couldn't confirm your order — please try again.");
    } finally {
      patch({ loadingCheckout: false, confirmOrderModalOpen: false });
    }
  };

  /* ── Empty State ── */
  if (cartItems.length === 0 && !s.successModalOpen) {
    return (
      <div className="min-h-screen bg-[#F5F2EE]">
        <div className="flex items-center justify-center min-h-[80vh] px-4">
          <div className="text-center max-w-sm mx-auto space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#E8E0D5] bg-white shadow-sm">
              <ShoppingBag
                className="h-7 w-7 text-[#D1C7BB]"
                strokeWidth={1.5}
              />
            </div>
            <div>
              <h2 className="text-[18px] font-semibold text-[#1A1A1A] mb-2">
                Your cart is empty
              </h2>
              <p className="text-[13px] text-[#8A8A8A] leading-relaxed">
                Discover our collection of certified hallmarked gold jewellery.
              </p>
            </div>
            <button
              onClick={() => navigate("/physical-gold")}
              className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-[#8B6914] px-6 py-2.5 text-[12px] font-medium text-white hover:bg-[#7A5C10] transition"
            >
              <Sparkles className="h-3.5 w-3.5" /> Browse Collection
            </button>
          </div>
        </div>
      </div>
    );
  }

  const itemToRemove = cartItems.find(
    (ci) => ci.variant.id === s.removeConfirmVariantId,
  );

  return (
    <div className="min-h-screen bg-[#F5F2EE] text-[#1A1A1A]">
      {/* Cart & Coupon Notification Banner */}
      {cartNotification && (
        <div className="fixed top-24 right-4 z-50 max-w-sm w-full transition-all duration-300">
          <div
            className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border shadow-xl text-xs font-bold ${
              cartNotification.type === "success"
                ? "bg-emerald-900 text-emerald-100 border-emerald-700 shadow-emerald-950/20"
                : "bg-rose-900 text-rose-100 border-rose-700 shadow-rose-950/20"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {cartNotification.type === "success" ? (
                <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle size={16} className="text-rose-400 shrink-0" />
              )}
              <span className="truncate">{cartNotification.message}</span>
            </div>
            <button
              type="button"
              onClick={dismissCartNotification}
              className="text-slate-300 hover:text-white font-bold text-sm px-1 cursor-pointer shrink-0"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      <ConfirmModal
        isOpen={s.walletConfirmOpen}
        onClose={() => patch({ walletConfirmOpen: false })}
        onConfirm={() => void executeCheckout()}
        loading={s.loadingCheckout}
        title="Confirm Wallet Payment"
        confirmLabel="Yes, Pay Now"
        confirmClassName="bg-[#8B6914] text-white hover:bg-[#7A5C10]"
        description={
          <div className="space-y-3">
            <p>
              You're about to pay{" "}
              <span className="font-semibold text-[#8B6914]">
                {formatINR(amountDue)}
              </span>{" "}
              from your OxyGold Wallet.
            </p>
            <div className="rounded-lg border border-[#E8E0D5] bg-[#F5F2EE] px-3 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-[11px] font-medium text-[#8A8A8A] uppercase tracking-wider">
                <Wallet className="h-3.5 w-3.5 text-[#8B6914]" /> Balance
              </div>
              <span
                className={`text-[13px] font-semibold ${s.walletBalance !== null && s.walletBalance >= amountDue ? "text-emerald-600" : "text-rose-500"}`}
              >
                {s.walletBalance !== null ? formatINRPrecise(s.walletBalance) : "—"}
              </span>
            </div>
          </div>
        }
      />
      <ConsentModal
        isOpen={consentModalOpen}
        emailConsent={consentEmail}
        mobileConsent={consentMobile}
        loading={consentLoading}
        error={consentError}
        onEmailChange={(checked) => {
          setConsentEmail(checked);
          setConsentError("");
        }}
        onMobileChange={(checked) => {
          setConsentMobile(checked);
          setConsentError("");
        }}
        onSkip={() => void handleConsentSkip()}
        onConfirm={() => void handleConsentConfirm()}
      />
      <ConfirmModal
        isOpen={!!s.removeConfirmVariantId}
        onClose={() => patch({ removeConfirmVariantId: null })}
        onConfirm={confirmRemove}
        title="Remove Item"
        confirmLabel="Remove"
        confirmClassName="bg-rose-500 text-white hover:bg-rose-600"
        description={
          <p>
            Remove{" "}
            <span className="font-semibold">
              {itemToRemove?.product.productName}
            </span>{" "}
            from your cart?
          </p>
        }
      />
      <ConfirmModal
        isOpen={s.confirmOrderModalOpen}
        onClose={() => patch({ confirmOrderModalOpen: false })}
        onConfirm={handleConfirmOrder}
        loading={s.loadingCheckout}
        title="Confirm Your Order"
        confirmLabel="Confirm & Pay"
        confirmClassName="bg-[#8B6914] text-white hover:bg-[#7A5C10]"
        description={
          <p>Please check your order summary, then continue to payment.</p>
        }
      />
      <SuccessModal
        isOpen={s.successModalOpen}
        orderNumber={s.orderSuccess?.orderNumber ?? ""}
        paymentMethod={s.orderSuccess?.paymentMethod}
        entryCode={s.orderSuccess?.entryCode}
        campaignEligibility={s.orderSuccess?.campaignEligibility}
        onViewLuckyDraw={(cid, drawId) => {
          clearCart();
          patch({ successModalOpen: false });
          navigate(
            `/physical-gold/campaigns/${cid}?view=draw${drawId ? `&drawId=${drawId}` : ""}`,
          );
        }}
        onClose={() => {
          clearCart();
          patch({ successModalOpen: false });
          navigate(`/physical-gold/profile?tab=orders`);
        }}
        onContinueShopping={() => {
          clearCart();
          patch({ successModalOpen: false });
          navigate("/physical-gold");
        }}
      />
      <ConfirmModal
        isOpen={s.profileReminderOpen}
        onClose={() => patch({ profileReminderOpen: false })}
        onConfirm={() => {
          patch({ profileReminderOpen: false });
          navigate(
            `/physical-gold/profile?tab=info&returnTo=${encodeURIComponent(location.pathname + location.search)}`,
          );
        }}
        title="Complete Your Profile"
        confirmLabel="Go to Profile"
        confirmClassName="bg-[#8B6914] text-white hover:bg-[#7A5C10]"
        description={<p>We just need your profile details to place this order.</p>}
      />

      {/* GST Rate & Discount Breakdown Modal */}
      {showDiscountModal && rateBreakdown && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 cursor-pointer"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-discount-title"
          onClick={() => setShowDiscountModal(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-sm overflow-hidden rounded-[32px] bg-white p-6 sm:p-7 text-center shadow-2xl ring-1 ring-black/5 cursor-default"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Corner decorative icons */}
            <span className="pointer-events-none absolute left-6 top-6 text-[#C29B27]">
              <Sparkles size={18} />
            </span>
            <span className="pointer-events-none absolute right-12 top-7 text-amber-400 text-xs">
              ✨
            </span>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowDiscountModal(false);
              }}
              className="absolute right-4 top-4 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-gray-50 text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors"
              aria-label="Close"
            >
              <X size={16} />
            </button>

            <div className="relative z-10 pt-1">
              {/* Party Popper Celebration Icon */}
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#C29B27] to-[#8B6914] text-white shadow-lg shadow-amber-300/50">
                <PartyPopper size={26} />
              </div>

              {/* Header Title */}
              <h2
                id="cart-discount-title"
                className="text-xl font-extrabold text-[#8B6914] flex items-center justify-center gap-1.5"
              >
                GST Waiver on Silver Purchases 🎉
              </h2>

              {/* Mint Green Banner */}
              <div className="mt-3.5 mb-4 rounded-2xl border border-emerald-100 bg-[#E8F8F0] p-3 text-center">
                <p className="text-[13px] font-bold text-emerald-900 flex items-center justify-center gap-1">
                  <span>✨</span> Exclusive for{" "}
                  <span className="underline decoration-emerald-600 underline-offset-2">
                    Silver Purchases
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-emerald-700">
                  Enjoy a GST Waiver on Silver Purchases with OXYGOLD.AI!
                </p>
              </div>

              {/* Price Breakdown Box Matching Image 1 */}
              {(() => {
                const basePriceVal = Number(rateBreakdown?.variantPrice || 0);
                const gstVal = Number(rateBreakdown?.gstAmount || 0);
                const handlingFee = Number(rateBreakdown?.handlingFee || 0);
                const totalVal = Number(
                  rateBreakdown?.totalAmount || basePriceVal + gstVal,
                );
                const makingVal = Number(rateBreakdown?.makingAmount || 0);
                const discountVal = Number(rateBreakdown?.discountAmount || 0);
                const rawFinalVal =
                  Number(
                    rateBreakdown?.finalAmount && rateBreakdown.finalAmount > 0
                      ? rateBreakdown.finalAmount
                      : totalVal - discountVal,
                  ) || basePriceVal;
                const finalVal = rawFinalVal - handlingFee;

                return (
                  <div className="my-4 rounded-2xl border border-dashed border-stone-200 bg-[#FDFAF4] p-3.5 text-left text-[13px] space-y-2 shadow-2xs">
                    <div className="flex justify-between items-center text-stone-700">
                      <span className="font-medium text-stone-600">
                        Base Price:
                      </span>
                      <span className="font-bold text-stone-900">
                        ₹
                        {basePriceVal.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-stone-700">
                      <span className="font-medium text-stone-600">
                        GST ({rateBreakdown?.gstPercentage ?? 3}%):
                      </span>
                      <span className="font-bold text-stone-900">
                        ₹
                        {gstVal.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-stone-700">
                      <span className="font-medium text-stone-600">
                        Making Charges:
                      </span>
                      <span className="font-bold text-stone-900">
                        ₹
                        {makingVal.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    {/* <div className="flex justify-between items-center text-stone-700">
                                            <span className="font-medium text-stone-600">Handling Charges:</span>
                                            <span className="font-bold text-stone-900">
                                                ₹{handlingAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                        </div> */}
                    <div className="flex justify-between items-center text-stone-900 font-bold border-t border-dashed border-stone-200 pt-2">
                      <span>Total Amount:</span>
                      <span>
                        ₹
                        {totalVal.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    {discountVal > 0 && (
                      <div className="flex justify-between items-center rounded-xl bg-[#E8F8F0] border border-emerald-200 px-3 py-2 text-[12px] font-bold text-emerald-700">
                        <span>GST Waiver Discount:</span>
                        <span>
                          -₹
                          {discountVal.toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-center text-[#8B6914] font-extrabold text-[15px] pt-1.5 border-t border-stone-200">
                      <span>Final Amount:</span>
                      <span>
                        ₹
                        {finalVal.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Highlight Badges */}
              <div className="mb-5 flex justify-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-[#8B6914]">
                  <Gem size={13} className="text-[#C29B27]" /> Valid Only on
                  Silver
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-[#E8F8F0] px-3 py-1.5 text-[11px] font-bold text-emerald-700">
                  <CheckCircle2 size={13} className="text-emerald-600" /> 100%
                  GST Covered
                </span>
              </div>

              {/* Main Button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDiscountModal(false);
                }}
                className="w-full cursor-pointer rounded-2xl py-3.5 text-[14px] font-bold text-white bg-gradient-to-r from-[#C29B27] to-[#8B6914] hover:from-[#B08B20] hover:to-[#78590E] shadow-lg shadow-amber-300/40 transition active:scale-[0.99]"
              >
                Awesome, Got It!
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Coupons Listing Screen Modal */}
      {isCouponsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in">
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] border border-[#E8E0D5]"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#F0EBE1] bg-white">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200/90 flex items-center justify-center text-[#8B6914] shadow-2xs">
                  <Tag size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-[#1A1A1A] leading-tight">
                    Available Coupons for you
                  </h2>
                  {/* <p className="text-xs font-medium text-stone-500">
                                        Use a coupon code to get the best offer
                                    </p> */}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCouponsModalOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-stone-100 text-stone-400 hover:text-stone-700 transition cursor-pointer"
                title="Close"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body — Coupon Cards List */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-[#FAF9F6] [scrollbar-width:thin]">
              {couponError && (
                <div className="text-xs font-semibold text-rose-600 flex items-center gap-1.5 px-3 py-2.5 bg-rose-50 rounded-xl border border-rose-200">
                  <AlertTriangle size={14} className="shrink-0" /> {couponError}
                </div>
              )}

              {/* Coupons Cards Container */}
              <div className="space-y-4">
                {availableCoupons.map((coupon, idx) => {
                  const isApplied = appliedCoupon?.couponCode === coupon.code;
                  const isApplicable =
                    cartSubtotal >= (coupon.minimumOrderAmount || 0);

                  const savedAmount = (() => {
                    if (coupon.discountType === "PERCENTAGE") {
                      const val =
                        (cartSubtotal * (coupon.discountValue || 0)) / 100;
                      return coupon.maximumDiscountAmount &&
                        coupon.maximumDiscountAmount > 0
                        ? Math.min(val, coupon.maximumDiscountAmount)
                        : val;
                    }
                    return coupon.discountValue || 0;
                  })();

                  // Color theme per card index or type (emerald, rose, blue, amber)
                  const theme =
                    idx % 3 === 0
                      ? {
                          border: "border-emerald-200/90",
                          bg: "bg-[#F3FBF7]",
                          stubBorder: "border-emerald-400 text-emerald-800",
                          text: "text-emerald-700",
                        }
                      : idx % 3 === 1
                        ? {
                            border: "border-rose-200/90",
                            bg: "bg-[#FFF7F7]",
                            stubBorder: "border-rose-300 text-rose-800",
                            text: "text-rose-700",
                          }
                        : {
                            border: "border-blue-200/90",
                            bg: "bg-[#F4F8FF]",
                            stubBorder: "border-blue-300 text-blue-800",
                            text: "text-blue-700",
                          };

                  const formattedValidTill = coupon.endDateTime
                    ? new Date(
                        coupon.endDateTime.includes("T") &&
                          !coupon.endDateTime.endsWith("Z") &&
                          !coupon.endDateTime.includes("+")
                          ? coupon.endDateTime + "Z"
                          : coupon.endDateTime,
                      ).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : null;

                  const categoryLabel =
                    coupon.categoryName ||
                    (coupon.applyTo === "CATEGORY"
                      ? `Category #${coupon.categoryId}`
                      : "All Products");

                  return (
                    <div
                      key={coupon.id}
                      className={`relative rounded-2xl border ${theme.border} ${theme.bg} p-4 sm:p-4.5 shadow-2xs transition-all hover:shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4`}
                    >
                      {/* Left Side: Dashed Coupon Stub + Details */}
                      <div className="flex items-start gap-3.5 flex-1 min-w-0 w-full sm:w-auto">
                        {/* Ticket Stub Badge */}
                        <div
                          className={`shrink-0 px-3.5 py-3 rounded-xl border-2 border-dashed ${theme.stubBorder} bg-white font-mono font-black text-sm tracking-wide text-center flex items-center justify-center min-w-[95px] shadow-2xs`}
                        >
                          {coupon.code}
                        </div>

                        {/* Middle Coupon Details */}
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-sm sm:text-base font-extrabold text-[#1A1A1A] truncate">
                              {coupon.name || coupon.code}
                            </h4>
                            {/* Countdown timer badge */}
                            {coupon.endDateTime && (
                              <CouponCountdown
                                endDateTime={coupon.endDateTime}
                              />
                            )}
                          </div>

                          {/* Offer description / saved amount line */}
                          <p
                            className={`text-xs sm:text-sm font-extrabold ${theme.text} leading-snug`}
                          >
                            {coupon.description
                              ? coupon.description
                              : coupon.discountType === "PERCENTAGE"
                                ? `Get ${coupon.discountValue}% OFF${coupon.maximumDiscountAmount ? ` up to ₹${coupon.maximumDiscountAmount.toLocaleString("en-IN")}` : ""}`
                                : `Save ₹${(coupon.discountValue || 0).toLocaleString("en-IN")} with this code`}
                          </p>

                          {/* Metadata Icons Grid */}
                          <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-stone-500 font-medium">
                            <div className="flex items-center gap-1.5">
                              <ShoppingCart
                                size={13}
                                className="text-stone-400 shrink-0"
                              />
                              <span>Min. purchase</span>
                              <span className="font-bold text-stone-800">
                                ₹
                                {(
                                  coupon.minimumOrderAmount || 0
                                ).toLocaleString("en-IN")}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <Layers
                                size={13}
                                className="text-stone-400 shrink-0"
                              />
                              <span>Applicable on</span>
                              <span className="font-bold text-stone-800">
                                {categoryLabel}
                              </span>
                            </div>

                            {formattedValidTill && (
                              <div className="flex items-center gap-1.5">
                                <Calendar
                                  size={13}
                                  className="text-stone-400 shrink-0"
                                />
                                <span>Valid till</span>
                                <span className="font-bold text-stone-800">
                                  {formattedValidTill}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Unlock notice if cart amount is below minimum purchase */}
                          {!isApplicable && coupon.minimumOrderAmount && (
                            <p className="text-[11px] font-bold text-rose-600 pt-0.5">
                              Add items worth ₹
                              {(
                                coupon.minimumOrderAmount - cartSubtotal
                              ).toLocaleString("en-IN")}{" "}
                              more to unlock
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Right Side: Apply / Applied Button */}
                      <div className="shrink-0 w-full sm:w-auto flex justify-end">
                        {isApplied ? (
                          <button
                            type="button"
                            onClick={() => {
                              removeAppliedCoupon();
                              setCouponInput("");
                            }}
                            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs tracking-wider uppercase flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer transition"
                          >
                            <CheckCircle2 size={14} /> Applied
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!isApplicable || isApplyingCoupon}
                            onClick={() =>
                              handleApplyCouponInModal(coupon.code)
                            }
                            className={`w-full sm:w-auto px-6 py-2.5 rounded-xl font-extrabold text-xs tracking-wider uppercase transition flex items-center justify-center cursor-pointer shadow-2xs ${
                              !isApplicable
                                ? "bg-stone-100 text-stone-400 border border-stone-200 cursor-not-allowed"
                                : "bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-600"
                            }`}
                          >
                            {isApplyingCoupon ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              "Use Code"
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {availableCoupons.length === 0 && (
                  <div className="text-center py-12 px-4 bg-white rounded-2xl border border-stone-200">
                    <Tag size={36} className="mx-auto text-stone-300 mb-2" />
                    <p className="text-base font-bold text-[#1A1A1A]">
                      No Coupons Available
                    </p>
                    <p className="text-xs text-stone-500 mt-1">
                      Check back later for exciting offers and discount codes!
                    </p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}

      <main className="pt-24 md:pt-36 lg:pt-36 pb-16 max-w-6xl mx-auto px-4 sm:px-6">
        {/* Back to Store */}
        <button
          onClick={() => {
            if (campaignCtx) exitCampaignCheckout();
            navigate("/physical-gold");
          }}
          className="mb-2 mt-2 cursor-pointer inline-flex items-center gap-1.5 text-[14px] font-medium text-[#8A8A8A] hover:text-[#8B6914] transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Store
        </button>

        {/* Page Title + Breadcrumb */}
        <div className="mb-4">
          <h1 className="text-[20px] font-semibold text-[#1A1A1A]">
            {s.checkoutStep === "cart"
              ? `Shopping Cart (${totalItems})`
              : "Checkout"}
          </h1>
          <div className="flex pt-1.5 items-center gap-3 text-[14px] text-[#8A8A8A]">
            <span
              className={`cursor-pointer ${s.checkoutStep === "cart" ? "text-[#8B6914] font-semibold" : ""}`}
              onClick={() => patch({ checkoutStep: "cart" })}
            >
              01 Shopping Cart
            </span>
            <span className="text-[#D1C7BB]">›</span>
            <span
              className={
                s.checkoutStep === "checkout"
                  ? "text-[#8B6914] font-semibold"
                  : ""
              }
            >
              02 Address & Payment
            </span>
          </div>
        </div>

        {campaignCtx && (
          <div
            className={`mb-4 rounded-xl border p-4 text-xs ${
              campaignAnalysis && !campaignAnalysis.canCheckoutForCampaign
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-[#C9B87A] bg-[#FBF7EC] text-[#3A2D0B]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="font-bold text-[13px] text-[#1A1A1A]">
                  {campaignCtx.campaignName} — Lucky Draw Checkout
                </div>
                <p className="text-[12px] text-[#5A544C]">
                  {campaignAnalysis && !campaignAnalysis.canCheckoutForCampaign
                    ? campaignAnalysis.blockingReason
                    : !progress
                      ? "Draw progress isn't ready yet — only verified payments count."
                      : progress.cumulative
                        ? `There is an eligible item for this Lucky Draw. ${progress.verified}g verified in this draw + ${Number(cartGrams.toFixed(6))}g in your cart. You can buy in smaller orders before this draw closes.`
                        : "There is an eligible item for this Lucky Draw. Only this order counts toward the minimum once your payment is verified."}
                </p>
                {progress && campaignAnalysis?.canCheckoutForCampaign && (() => {
                  const pct = Math.min(100, (progress.total / progress.minimum) * 100);
                  const meetsMin = progress.remaining === 0;
                  return (
                    <div className="pt-1.5 max-w-sm">
                      <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
                        <span className={meetsMin ? "text-emerald-700" : "text-[#8B6914]"}>
                          {drawProgress?.eligibilityStatus === "QUALIFIED"
                            ? "Already qualified for this draw"
                            : meetsMin ? "Qualifies after payment verification"
                            : `${progress.remaining}g more to qualify`}
                        </span>
                        <span className="text-[#5A544C] tabular-nums">
                          {progress.total}g / {progress.minimum}g
                        </span>
                      </div>
                      <div
                        className="h-1.5 w-full overflow-hidden rounded-full bg-[#EDE3C4]"
                        role="progressbar"
                        aria-label="Campaign qualifying weight"
                        aria-valuenow={Math.round(pct)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-500 ease-out"
                          style={{
                            width: `${pct}%`,
                            background: meetsMin
                              ? "linear-gradient(90deg, #15803d, #22c55e)"
                              : "linear-gradient(90deg, #8B6914, #D4AF37)",
                          }}
                        />
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
                    {/* LEFT — Cart Items or Checkout */}
                    <div className="space-y-3">
                        {s.checkoutStep === "cart" ? (
                            <>
                                <div className="space-y-3">
                                    {(showAllCartItems ? cartItems : cartItems.slice(0, 3)).map(({ cartId, product, variant, quantity }) => {
                                        const isItemInactive = !isEntityActive(product.status) || !isEntityActive(variant.status);
                                        const lineTotal = variant.price * quantity;
                                        const unitMrp = variant.mrp && variant.mrp > variant.price ? variant.mrp : 0;
                                        const mrpTotal = unitMrp * quantity;
                                        const unitSaved = variant.savedAmount || (unitMrp > variant.price ? unitMrp - variant.price : 0);
                                        const savedTotal = unitSaved * quantity;

                                        return (
                                            <div
                                                key={variant.id}
                                                className={`flex flex-row items-center gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-xl border transition group overflow-hidden shadow-2xs ${
                                                    isItemInactive
                                                        ? "border-rose-200 bg-rose-50/40"
                                                        : "border-[#E8E0D5] bg-white hover:border-[#C9B87A]"
                                                }`}
                                            >
                                                {/* Image */}
                                                <button
                                                    type="button"
                                                    onClick={() => product.id && navigate(`/physical-gold/product/${product.id}`)}
                                                    className="h-20 w-20 flex-shrink-0 rounded-lg overflow-hidden bg-[#F5F2EE] border border-[#E8E0D5] cursor-pointer hover:border-[#8B6914]/60 transition group/img"
                                                    title={`View ${product.productName}`}
                                                >
                                                    <img
                                                        src={product.imageUrl}
                                                        alt={product.productName}
                                                        className="h-full w-full object-cover mix-blend-multiply transition-transform duration-300 group-hover/img:scale-105"
                                                    />
                                                </button>

                                                {/* Info */}
                                                <div className="flex-1 min-w-0 w-full">
                                                    <div className="flex items-start justify-between gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => product.id && navigate(`/physical-gold/product/${product.id}`)}
                                                            className="text-left cursor-pointer group/title min-w-0 flex-1"
                                                        >
                                                            <h3 className="text-[13px] sm:text-[14px] font-semibold text-[#1A1A1A] leading-snug group-hover/title:text-[#8B6914] transition-colors line-clamp-2">
                                                                {product.productName}
                                                            </h3>
                                                        </button>
                                                        <div className="flex items-center gap-1 shrink-0">
                                                            <button
                                                                type="button"
                                                                onClick={async (e) => {
                                                                    e.stopPropagation();
                                                                    await toggleWishlist(product, variant.id);
                                                                }}
                                                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                                                    isInWishlist(product.id)
                                                                        ? "text-[#8B6914] bg-[#F5EDD6]/60 hover:bg-[#F5EDD6]"
                                                                        : "text-[#8A8A8A] hover:text-[#8B6914] hover:bg-[#F5F2EE]"
                                                                }`}
                                                                title={isInWishlist(product.id) ? "Remove from wishlist" : "Add to wishlist"}
                                                                aria-label="Wishlist"
                                                            >
                                                                <Heart
                                                                    size={16}
                                                                    fill={isInWishlist(product.id) ? "currentColor" : "none"}
                                                                    strokeWidth={1.75}
                                                                />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => requestRemove(variant.id)}
                                                                className="p-1.5 text-[#8A8A8A] hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                                                title="Remove item"
                                                                aria-label="Remove item"
                                                            >
                                                                <Trash2 size={16} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                    <p className="text-[11px] text-[#8A8A8A] mt-0.5">
                                                        {variant.purity} {variant.weight}g
                                                    </p>
                                                    {isItemInactive && (
                                                        <p className="mt-1 inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                                                            Currently unavailable — remove to proceed
                                                        </p>
                                                    )}
                                                    <div className="flex flex-wrap items-center justify-between mt-2.5 gap-2 w-full">
                                                        <QuantitySelector
                                                            quantity={quantity}
                                                            onIncrease={() => handleIncrement(variant.id)}
                                                            onDecrease={() => handleDecrement(variant.id, cartId)}
                                                            disabled={isItemInactive || s.incrementingId === variant.id || s.decrementingId === variant.id}
                                                        />
                                                        <div className="text-right shrink-0 min-w-0">
                                                            <div className="flex items-center gap-1.5 justify-end flex-wrap">
                                                                {mrpTotal > lineTotal && (
                                                                    <span className="text-[11px] sm:text-[12px] text-gray-400 line-through font-medium">
                                                                        ₹{mrpTotal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                                                                    </span>
                                                                )}
                                                                <span className="text-[14px] sm:text-[15px] font-bold text-[#8B6914]">
                                                                    ₹{lineTotal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                                                                </span>
                                                            </div>
                                                            {savedTotal > 0 && (
                                                                <p className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 inline-block mt-0.5 whitespace-nowrap">
                                                                    You Save ₹{savedTotal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                </div>

                {cartItems.length > 3 && (
                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => setShowAllCartItems(!showAllCartItems)}
                      className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E8E0D5] bg-white text-xs font-bold text-[#8B6914] hover:bg-[#F5EDD6]/40 hover:border-[#8B6914]/50 transition-all shadow-2xs"
                    >
                      <span>
                        {showAllCartItems
                          ? "Show Less"
                          : `View More (${cartItems.length - 3} more ${cartItems.length - 3 === 1 ? "item" : "items"})`}
                      </span>
                      {showAllCartItems ? (
                        <ChevronUp size={14} />
                      ) : (
                        <ChevronDown size={14} />
                      )}
                    </button>
                  </div>
                )}

                {cartItems.length > 0 && (
                  <div className="pt-3 flex justify-center items-center">
                    <button
                      type="button"
                      onClick={() => navigate("/physical-gold")}
                      className="cursor-pointer inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#E8E0D5] bg-white text-[13px] font-semibold text-[#8B6914] hover:bg-[#F5EDD6]/40 hover:border-[#8B6914]/50 hover:shadow-xs transition-all active:scale-95 shadow-2xs"
                    >
                      <ShoppingBag
                        size={16}
                        className="text-[#8B6914] shrink-0"
                      />
                      <span>Continue Shopping</span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-5">
                {/* How would you like to receive the order? */}
                <div className="bg-white border border-[#E8E0D5] rounded-xl p-4 shadow-2xs">
                  <h3 className="text-[14px] font-semibold text-[#1A1A1A] mb-3">
                    How would you like to receive your order?
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const nextAddressId =
                          s.selectedAddressId ||
                          (s.addresses.find(hasValidLocationCoordinates) ?? s.addresses[0])?.id ||
                          "";
                        patch({
                          collectionType: "DELIVERY",
                          selectedAddressId: nextAddressId,
                          cartError: "",
                        });
                      }}
                      className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-[12px] font-semibold transition cursor-pointer ${s.collectionType === "DELIVERY" ? "border-[#8B6914] bg-[#F5EDD6]/40 text-[#7A5600]" : "border-[#E8E0D5] text-[#1A1A1A] hover:border-[#C9B87A]"}`}
                    >
                      <Truck size={15} /> Home Delivery
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        patch({ collectionType: "SELF_PICKUP", selectedAddressId: "", cartError: "" });
                        void refreshCart("");
                      }}
                      className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-[12px] font-semibold transition cursor-pointer ${s.collectionType === "SELF_PICKUP" ? "border-[#8B6914] bg-[#F5EDD6]/40 text-[#7A5600]" : "border-[#E8E0D5] text-[#1A1A1A] hover:border-[#C9B87A]"}`}
                    >
                      <MapPin size={15} /> Self-Pickup
                    </button>
                  </div>
                </div>

                {s.collectionType === "SELF_PICKUP" ? (
                  <div className="bg-white border border-[#E8E0D5] rounded-xl p-5 shadow-2xs">
                    <h3 className="text-[14px] font-semibold text-[#1A1A1A] mb-3">
                      Pickup Location
                    </h3>
                    <div className="rounded-xl border border-[#C9B87A]/50 bg-[#F5EDD6]/30 p-4">
                      <div className="flex items-start gap-2.5">
                        <MapPin size={17} className="shrink-0 text-[#8B6914] mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-[13px] font-bold text-[#1A1A1A]">
                            {PICKUP_CENTRE.name}
                          </p>
                          <p className="text-[12px] text-[#5A5248] mt-0.5">
                            {PICKUP_CENTRE.address}
                          </p>
                          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#8B6914]/10 px-2.5 py-1 text-[11px] font-semibold text-[#7A5600]">
                            <Clock size={12} /> {PICKUP_CENTRE.timing}
                          </p>
                        </div>
                      </div>
                    </div>
                    <p className="mt-3 text-[11px] text-[#8A8A8A]">
                      No delivery fee for self-pickup. We'll message you when your
                      order is ready to collect. 🪙
                    </p>
                  </div>
                ) : (
                <div className="bg-white border border-[#E8E0D5] rounded-xl p-5 shadow-2xs">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-[14px] font-semibold text-[#1A1A1A]">
                      Delivery Address
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/physical-gold/profile?tab=address&add=true&returnTo=${encodeURIComponent(location.pathname + location.search)}`,
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8B6914] bg-[#F5EDD6]/60 border border-[#C9B87A]/50 px-2.5 py-1 rounded-lg hover:bg-[#F5EDD6] transition cursor-pointer"
                    >
                      <Plus size={13} /> Add New Address
                    </button>
                  </div>
                  <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-[12px] font-semibold text-[#7A5600] shadow-sm">
                    <Clock size={15} className="shrink-0 text-[#B77900]" />
                    <span>Delivery will take</span>
                    <span className="rounded-full bg-[#8B6914] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-white">
                      10–14 DAYS
                    </span>
                  </div>
                  <div className="mb-4 flex items-center gap-1.5 text-[11px] text-[#8A8A8A]">
                    <Truck size={13} className="shrink-0 text-[#8B6914]" />
                    <span>
                      Delivered by our partner{" "}
                      <span className="font-semibold text-[#7A5600]">Sequel</span>{" "}
                      — fully insured from pickup to your door.
                    </span>
                  </div>
                  <div className="space-y-2 max-h-[19rem] overflow-y-auto pr-1.5 overscroll-contain scroll-smooth [scrollbar-width:thin] [scrollbar-color:#D1C7BB_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-[#F5F2EE] [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#D1C7BB] [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-[#8B6914]">
                    {s.addresses.length === 0 ? (
                      <div className="text-center py-6 border border-dashed border-[#E8E0D5] rounded-xl bg-[#FAF8F5] p-4">
                        <MapPin
                          size={24}
                          className="mx-auto text-[#D1C7BB] mb-2"
                        />
                        <p className="text-[13px] font-semibold text-[#1A1A1A]">
                          No Saved Address
                        </p>
                        <p className="text-[11px] text-[#8A8A8A] mt-0.5 mb-3">
                          Please add a delivery address to complete your order.
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/physical-gold/profile?tab=address&add=true&returnTo=${encodeURIComponent(location.pathname + location.search)}`,
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B6914] text-white text-[12px] font-medium hover:bg-[#7A5C10] transition cursor-pointer"
                        >
                          <Plus size={14} /> Add New Address
                        </button>
                      </div>
                    ) : (
                      (showAllAddresses
                        ? s.addresses
                        : s.addresses.slice(0, 3)
                      ).map((addr) => {
                        const missingLocation =
                          !hasValidLocationCoordinates(addr);
                        const isSelected = s.selectedAddressId === addr.id;
                        return (
                          <div
                            key={addr.id}
                            onClick={() => selectAddress(addr.id)}
                            className={`w-full text-left px-4 py-3 rounded-xl border transition-all cursor-pointer ${isSelected ? "border-[#8B6914] bg-[#F5EDD6]/30 shadow-2xs" : "border-[#E8E0D5] hover:border-[#C9B87A] bg-white"}`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3 min-w-0 flex-1">
                                <MapPin
                                  size={14}
                                  className={`mt-0.5 shrink-0 ${isSelected ? "text-[#8B6914]" : "text-[#D1C7BB]"}`}
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-semibold text-[#8A8A8A] uppercase tracking-wider mb-0.5">
                                      {addr.type}
                                    </span>
                                    {isSelected && (
                                      <span className="text-[9px] font-bold uppercase text-[#8B6914] bg-[#F5EDD6] px-1.5 py-0.5 rounded border border-[#C9B87A]/50">
                                        Selected
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[13px] font-medium text-[#1A1A1A]">
                                    {addr.address}
                                  </p>
                                  <p className="text-[11px] text-[#8A8A8A]">
                                    {addr.landMark}, {addr.flatNo}
                                  </p>
                                  {missingLocation && (
                                    <p className="text-[10px] text-amber-600 mt-1 flex items-center gap-1">
                                      <AlertTriangle size={10} /> Location
                                      missing —{" "}
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          navigate(
                                            `/physical-gold/profile?tab=address&editId=${addr.id}&returnTo=${encodeURIComponent(location.pathname + location.search)}`,
                                          );
                                        }}
                                        className="underline font-semibold"
                                      >
                                        edit address
                                      </button>
                                    </p>
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(
                                    `/physical-gold/profile?tab=address&editId=${addr.id}&returnTo=${encodeURIComponent(location.pathname + location.search)}`,
                                  );
                                }}
                                className="shrink-0 p-1.5 text-stone-400 hover:text-[#8B6914] hover:bg-[#F5EDD6]/50 rounded-lg transition cursor-pointer flex items-center gap-1 text-[11px] font-bold border border-transparent hover:border-[#C9B87A]/40"
                                title="Edit this address"
                              >
                                <Pencil size={12} />
                                <span>Edit</span>
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  {s.addresses.length > 3 && (
                    <button
                      type="button"
                      onClick={() => setShowAllAddresses(!showAllAddresses)}
                      className="w-full mt-3 pt-1 text-center text-[11px] font-bold text-[#8B6914] hover:underline flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span>
                        {showAllAddresses
                          ? "Show Less"
                          : `View All ${s.addresses.length} Addresses`}
                      </span>
                      {showAllAddresses ? (
                        <ChevronUp size={12} />
                      ) : (
                        <ChevronDown size={12} />
                      )}
                    </button>
                  )}
                </div>
                )}

                {/* Order Items Review (Placed below Delivery Address during Checkout) */}
                <div className="bg-white border border-[#E8E0D5] rounded-xl p-5 shadow-2xs">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-[14px] font-semibold text-[#1A1A1A]">
                      Order Items ({totalItems})
                    </h3>
                  </div>
                  <div className="space-y-2">
                    {(showAllSummaryItems
                      ? cartItems
                      : cartItems.slice(0, 3)
                    ).map(({ product, variant, quantity }) => (
                      <div
                        key={`checkout-item-${variant.id}`}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#F0EBE1] bg-[#FAF8F5]"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="h-12 w-12 shrink-0 rounded-lg overflow-hidden bg-white border border-[#E8E0D5]">
                            <img
                              src={product.imageUrl}
                              alt={product.productName}
                              className="h-full w-full object-cover mix-blend-multiply"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-semibold text-[#1A1A1A] truncate">
                              {product.productName}
                            </p>
                            <p className="text-[11px] text-[#8A8A8A] mt-0.5">
                              {variant.purity} {variant.weight}g
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="rounded-md bg-[#F5F2EE] px-2 py-1 text-[11px] font-semibold text-[#6B6B6B]">
                            Qty: {quantity}
                          </span>
                          <p className="text-[13px] font-bold text-[#8B6914] mt-1">
                            ₹
                            {(variant.price * quantity).toLocaleString("en-IN")}
                          </p>
                        </div>
                      </div>
                    ))}
                    {appliedCoupon?.couponCode?.trim().toUpperCase() === "LUCKYLENDERS" && (
                      <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-emerald-200 bg-emerald-50/70">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="h-12 w-12 shrink-0 rounded-lg overflow-hidden bg-white border border-emerald-200 flex items-center justify-center text-emerald-700">
                            <Coins className="h-6 w-6" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-semibold text-[#1A1A1A] truncate">
                              1g Silver Coin
                            </p>
                            <p className="text-[11px] text-emerald-700 font-medium mt-0.5">
                              999 Silver 1g · Included with main product delivery
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="rounded-md bg-emerald-100 px-2 py-1 text-[11px] font-semibold text-emerald-800">
                            Qty: 1
                          </span>
                          <p className="text-[13px] font-bold text-emerald-700 mt-1">
                            FREE
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                  {cartItems.length > 3 && (
                    <button
                      type="button"
                      onClick={() =>
                        setShowAllSummaryItems(!showAllSummaryItems)
                      }
                      className="w-full mt-3 pt-1 text-center text-[11px] font-bold text-[#8B6914] hover:underline flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span>
                        {showAllSummaryItems
                          ? "Show Less"
                          : `View All ${cartItems.length} Items`}
                      </span>
                      {showAllSummaryItems ? (
                        <ChevronUp size={12} />
                      ) : (
                        <ChevronDown size={12} />
                      )}
                    </button>
                  )}
                </div>

                {/* Payment Method */}
                <div className="bg-white border border-[#E8E0D5] rounded-xl p-5 shadow-2xs">
                  <h3 className="text-[14px] font-semibold text-[#1A1A1A] mb-4">
                    Payment Method
                  </h3>
                  <div className="grid grid-cols-1 gap-3">
                    {(["WALLET", "CASHFREE"] as const).map((mode) => {
                      const isWallet = mode === "WALLET";
                      const isWalletZero = isWallet && (s.walletBalance === null || s.walletBalance <= 0);
                      const isInsufficientBalance =
                        isWallet &&
                        s.walletBalance !== null &&
                        s.walletBalance > 0 &&
                        s.walletBalance < amountDue;
                      const needsWalletTopUp = isWallet && (isWalletZero || isInsufficientBalance);
                      const shortfall =
                        s.walletBalance !== null && s.walletBalance < amountDue
                          ? Math.max(0, amountDue - s.walletBalance)
                          : 0;
                      const isDisabled = isWallet && isWalletZero;
                      const isSelected = s.paymentMode === mode;
                      const goToWallet = (e: React.MouseEvent) => {
                        e.stopPropagation();
                        navigate(
                          `/physical-gold/profile?tab=wallet&returnTo=${encodeURIComponent(location.pathname + location.search)}`,
                        );
                      };
                      return (
                        <div
                          key={mode}
                          role="button"
                          tabIndex={isDisabled ? -1 : 0}
                          aria-disabled={isDisabled}
                          onClick={() => {
                            if (isDisabled) return;
                            patch({ paymentMode: mode, cartError: "" });
                          }}
                          onKeyDown={(e) => {
                            if (isDisabled) return;
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              patch({ paymentMode: mode, cartError: "" });
                            }
                          }}
                          className={`flex items-center gap-3 px-4 py-3.5 rounded-lg border transition-all text-left w-full ${isSelected ? "border-[#8B6914] bg-[#F5EDD6]/30" : "border-[#E8E0D5] hover:border-[#C9B87A]"} ${isDisabled ? "cursor-not-allowed bg-[#FAF8F5]" : "cursor-pointer"}`}
                        >
                          <div
                            className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${isSelected ? "bg-[#8B6914] text-white" : "bg-[#F5F2EE] text-[#D1C7BB]"}`}
                          >
                            {isWallet ? <Wallet size={16} /> : <CreditCard size={16} />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-[13px] font-semibold leading-tight ${isSelected ? "text-[#8B6914]" : "text-[#1A1A1A]"}`}
                            >
                              {isWallet ? "OxyGold Wallet" : "Online Payment"}
                            </p>
                            <p className="text-[11px] text-[#8A8A8A] mt-0.5">
                              {isWallet
                                ? s.walletBalance === null
                                  ? "Wallet balance unavailable"
                                  : s.walletBalance <= 0
                                    ? "Balance: ₹0 — Load amount to pay with 0% fee"
                                    : isInsufficientBalance
                                      ? `Balance: ${formatINRPrecise(s.walletBalance)} · Load ${formatINRPrecise(shortfall)} more for this order`
                                      : `Balance: ${formatINRPrecise(s.walletBalance)} · No extra fee`
                                : "UPI, Cards, Net Banking"}
                              {!isWallet && (
                                <span className="ml-1 inline-flex items-center rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-[#8B6914]">
                                  +2% fee
                                </span>
                              )}
                            </p>
                          </div>
                          {needsWalletTopUp && (
                            <button
                              type="button"
                              onClick={goToWallet}
                              className="ml-auto shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#8B6914] px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-xs hover:bg-[#7A5C10] transition cursor-pointer"
                            >
                              <Plus size={12} />
                              Load Amount
                            </button>
                          )}
                          {isSelected && !needsWalletTopUp && (
                            <div className="ml-auto shrink-0 h-4 w-4 rounded-full bg-[#8B6914] flex items-center justify-center">
                              <div className="h-1.5 w-1.5 rounded-full bg-white" />
                            </div>
                          )}
                          {isSelected && needsWalletTopUp && (
                            <div className="shrink-0 h-4 w-4 rounded-full bg-[#8B6914] flex items-center justify-center">
                              <div className="h-1.5 w-1.5 rounded-full bg-white" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-[#FAF6EA] px-3.5 py-2.5 text-[11px] text-[#5A4712]">
                    <span>
                      Online payments carry a <strong>2% fee</strong>. Load and pay with your <strong>OxyGold Wallet</strong> to save the 2% fee.
                    </span>
                    {(s.walletBalance === null || s.walletBalance < amountDue) && (
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/physical-gold/profile?tab=wallet&returnTo=${encodeURIComponent(location.pathname + location.search)}`,
                          )
                        }
                        className="font-semibold text-[#8B6914] underline underline-offset-2 hover:no-underline shrink-0 cursor-pointer"
                      >
                        Load Amount
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT — Order Summary */}
          <div className="lg:sticky lg:top-24">
            <div className="bg-white border border-[#E8E0D5] rounded-xl p-5 shadow-sm">
              <h2 className="text-[15px] font-semibold text-[#1A1A1A] mb-4">
                Order Summary
              </h2>

              {s.step !== "CART" && (
                <div className="mb-4 rounded-xl border border-[#E8E0D5] bg-[#FAF8F5] px-3.5 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[#8A8A8A]">
                      Payment Method
                    </span>
                    <span className="inline-flex items-center rounded-full bg-[#F5EDD6] px-2 py-0.5 text-[10px] font-bold text-[#8B6914]">
                      Selected
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <span className="text-[13px] font-semibold text-[#1A1A1A]">
                      {isOnlinePayment ? "Online Payment" : "OxyGold Wallet"}
                    </span>
                    <span className="text-right text-[11px] font-medium text-[#6B6B6B]">
                      {isOnlinePayment ? (
                        <span className="font-bold text-[#8B6914]">+2% fee applies</span>
                      ) : (
                        "No online payment fee"
                      )}
                    </span>
                  </div>
                  {isOnlinePayment && (
                    <div className="mt-2.5 pt-2.5 border-t border-[#E8E0D5] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A4712]">
                      <span>
                        Online payments carry a <strong>2% fee</strong>. Load and pay with your <strong>OxyGold Wallet</strong> to save the 2% fee.
                      </span>
                      {(s.walletBalance === null || s.walletBalance < amountDue) && (
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/physical-gold/profile?tab=wallet&returnTo=${encodeURIComponent(location.pathname + location.search)}`,
                            )
                          }
                          className="font-semibold text-[#8B6914] underline underline-offset-2 hover:no-underline shrink-0 cursor-pointer"
                        >
                          Load Amount
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Coupons & Offers Section — Checkout Screen Only */}
              {s.checkoutStep === "checkout" && (
                <div className="mb-4 rounded-2xl border border-[#E8E0D5] bg-[#FAF8F5] p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="bg-amber-100/70 text-[#8B6914] shrink-0">
                        <Tag size={14} />
                      </div>
                      <h3 className="text-[14px] font-extrabold tracking-wide text-[#1A1A1A]">
                        Apply Coupon
                      </h3>
                    </div>
                    {availableCoupons.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setIsCouponsModalOpen(true)}
                        className="text-[12px] font-bold text-[#8B6914] hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        View All Coupons ({availableCoupons.length}){" "}
                        <ChevronRight size={13} />
                      </button>
                    )}
                  </div>

                  {/* Always Visible Coupon Input Box */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 bg-white rounded-xl border border-[#E8E0D5] p-1 shadow-2xs">
                      <input
                        type="text"
                        placeholder="Enter coupon code"
                        value={couponInput}
                        onChange={(e) => {
                          setCouponInput(e.target.value.toUpperCase());
                          setCouponError("");
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            if (
                              appliedCoupon &&
                              couponInput === appliedCoupon.couponCode
                            ) {
                              removeAppliedCoupon();
                              setCouponInput("");
                            } else if (couponInput.trim()) {
                              handleApplyCoupon(couponInput);
                            }
                          }
                        }}
                        className="w-full bg-transparent px-3 py-1.5 text-xs font-mono font-extrabold uppercase tracking-wider placeholder:font-sans placeholder:capitalize placeholder:text-[#8A8A8A] placeholder:font-normal focus:outline-none"
                      />
                      {appliedCoupon &&
                      couponInput === appliedCoupon.couponCode ? (
                        <button
                          type="button"
                          onClick={() => {
                            removeAppliedCoupon();
                            setCouponInput("");
                            setCouponError("");
                          }}
                          className="shrink-0 rounded-lg bg-rose-600 px-4 py-2 text-xs font-black text-white hover:bg-rose-700 transition cursor-pointer shadow-2xs uppercase tracking-wider min-w-[65px] flex items-center justify-center"
                        >
                          REMOVE
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!couponInput.trim() || isApplyingCoupon}
                          onClick={() => handleApplyCoupon(couponInput)}
                          className="shrink-0 rounded-lg bg-[#8B6914] px-4 py-2 text-xs font-black text-white transition hover:bg-[#7A5C10] disabled:opacity-40 cursor-pointer shadow-2xs uppercase tracking-wider min-w-[65px] flex items-center justify-center"
                        >
                          {isApplyingCoupon ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            "APPLY"
                          )}
                        </button>
                      )}
                    </div>

                    {couponError && (
                      <p className="text-[11px] font-semibold text-rose-600 flex items-center gap-1 pt-0.5">
                        <AlertTriangle size={12} /> {couponError}
                      </p>
                    )}

                    {appliedCoupon && !couponError && (
                      <div className="space-y-1 pt-0.5">
                        <p className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                          <CheckCircle2 size={12} className="shrink-0" />
                          <span>
                            {appliedCoupon.couponCode?.trim().toUpperCase() === "LUCKYLENDERS"
                              ? `Coupon applied successfully! You will receive a 1g silver coin along with your main product delivery.${
                                  couponDiscountAmount > 0
                                    ? ` Saved ₹${couponDiscountAmount.toLocaleString("en-IN")}.`
                                    : ""
                                }`
                              : `Coupon applied successfully! Saved ₹${couponDiscountAmount.toLocaleString("en-IN")}`}
                          </span>
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Price Breakdown Box */}
              <div
                ref={priceBreakdownRef}
                className="rounded-xl border border-[#F0EBE1] bg-[#FAF8F5] p-4 mb-5 space-y-2.5"
              >
                {(() => {
                  let hasGold = false;
                  let hasSilver = false;
                  let rawGoldMaking = 0;
                  let rawSilverMaking = 0;
                  let qtyGoldMaking = 0;
                  let qtySilverMaking = 0;
                  let rawGoldGst = 0;
                  let rawSilverGst = 0;
                  let qtyGoldGst = 0;
                  let qtySilverGst = 0;
                  const goldMakingPcts = new Set<number>();
                  const silverMakingPcts = new Set<number>();

                  cartItems.forEach((item) => {
                    const metal = detectMetalType(
                      item.product.productName,
                      item.variant.purity,
                      item.product.categoryName,
                    );
                    const qty = Number(item.quantity || 1);
                    const mc = Number(item.makingCharge ?? 0);
                    const gst = Number(item.gstPercentageAmount ?? 0);
                    const isPct =
                      item.makingFeeType === "PERCENTAGE" &&
                      item.makingFee !== null &&
                      item.makingFee !== undefined &&
                      item.makingFee > 0;

                    if (metal === "GOLD") {
                      hasGold = true;
                      rawGoldMaking += mc;
                      qtyGoldMaking += mc * qty;
                      rawGoldGst += gst;
                      qtyGoldGst += gst * qty;
                      if (isPct) goldMakingPcts.add(Number(item.makingFee));
                    } else if (metal === "SILVER") {
                      hasSilver = true;
                      rawSilverMaking += mc;
                      qtySilverMaking += mc * qty;
                      rawSilverGst += gst;
                      qtySilverGst += gst * qty;
                      if (isPct) silverMakingPcts.add(Number(item.makingFee));
                    }
                  });

                  const useQtyMaking =
                    Math.abs(rawGoldMaking + rawSilverMaking - totalMakingCharges) > 0.05 &&
                    Math.abs(qtyGoldMaking + qtySilverMaking - totalMakingCharges) <= 0.05;
                  const goldMaking = useQtyMaking ? qtyGoldMaking : rawGoldMaking;
                  const silverMaking = useQtyMaking ? qtySilverMaking : rawSilverMaking;

                  const useQtyGst =
                    Math.abs(rawGoldGst + rawSilverGst - totalGstCharges) > 0.05 &&
                    Math.abs(qtyGoldGst + qtySilverGst - totalGstCharges) <= 0.05;
                  const goldGst = useQtyGst ? qtyGoldGst : rawGoldGst;
                  const silverGst = useQtyGst ? qtySilverGst : rawSilverGst;

                  const formatMakingPctLabel = (
                    prefix: string,
                    pcts: Set<number>,
                  ): string => {
                    if (pcts.size === 0) return prefix;
                    const list = Array.from(pcts)
                      .map((p) => `${Number(p.toFixed(2))}%`)
                      .join(", ");
                    return `${prefix} (${list})`;
                  };

                  const goldMakingLabel = formatMakingPctLabel(
                    "Gold Making Charges",
                    goldMakingPcts,
                  );
                  const silverMakingLabel = formatMakingPctLabel(
                    "Silver Making Charges",
                    silverMakingPcts,
                  );
                  const itemTotalWithGst =
                    cartSubtotal +
                    totalMakingCharges +
                    totalHandlingCharges +
                    totalGstCharges;

                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowFeeBreakdown((prev) => !prev)}
                        aria-expanded={showFeeBreakdown}
                        className="w-full flex justify-between items-center text-[13px] cursor-pointer group"
                      >
                        <span className="inline-flex items-center gap-1.5 text-[#1A1A1A] font-medium">
                          <span className="border-b border-dashed border-[#8A8A8A]/70 pb-0.5 group-hover:border-[#8B6914] group-hover:text-[#8B6914] transition-colors">
                            Item Total &amp; GST
                          </span>
                          {showFeeBreakdown ? (
                            <ChevronUp size={14} className="text-[#8B6914]" />
                          ) : (
                            <ChevronDown size={14} className="text-[#8A8A8A] group-hover:text-[#8B6914]" />
                          )}
                        </span>
                        <span className="font-semibold text-[#1A1A1A]">
                          ₹{formatCurrency2(itemTotalWithGst)}
                        </span>
                      </button>

                      {showFeeBreakdown && (
                        <div className="rounded-xl border border-[#E8E0D5] bg-white p-3 space-y-2">
                          <div className="flex justify-between items-center text-[12px]">
                            <span className="text-[#6B6B6B]">
                              Item Cost ({totalItems}{" "}
                              {totalItems === 1 ? "item" : "items"})
                            </span>
                            <span className="font-medium text-[#1A1A1A]">
                              ₹{formatCurrency2(cartSubtotal)}
                            </span>
                          </div>

                          {hasGold || hasSilver ? (
                            <>
                              {hasGold && (
                                <div className="flex justify-between items-center text-[12px]">
                                  <span className="text-[#6B6B6B]">
                                    {goldMakingLabel}
                                  </span>
                                  <span className="font-medium text-[#1A1A1A]">
                                    ₹{formatCurrency2(goldMaking)}
                                  </span>
                                </div>
                              )}
                              {hasSilver && (
                                <div className="flex justify-between items-center text-[12px]">
                                  <span className="text-[#6B6B6B]">
                                    {silverMakingLabel}
                                  </span>
                                  <span className="font-medium text-[#1A1A1A]">
                                    ₹{formatCurrency2(silverMaking)}
                                  </span>
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="flex justify-between items-center text-[12px]">
                              <span className="text-[#6B6B6B]">
                                Making Charges
                              </span>
                              <span className="font-medium text-[#1A1A1A]">
                                ₹{formatCurrency2(totalMakingCharges)}
                              </span>
                            </div>
                          )}

                          {hasGold || hasSilver ? (
                            <>
                              {hasGold && (
                                <div className="flex justify-between items-center text-[12px]">
                                  <span className="text-[#6B6B6B]">
                                    Gold GST (3%)
                                  </span>
                                  <span className="font-medium text-[#1A1A1A]">
                                    ₹{formatCurrency2(goldGst)}
                                  </span>
                                </div>
                              )}
                              {hasSilver && (
                                <div className="flex justify-between items-center text-[12px]">
                                  <span className="text-[#6B6B6B]">
                                    Silver GST (3%)
                                  </span>
                                  <span className="font-medium text-[#1A1A1A]">
                                    ₹{formatCurrency2(silverGst)}
                                  </span>
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="flex justify-between items-center text-[12px]">
                              <span className="text-[#6B6B6B]">GST (3%)</span>
                              <span className="font-medium text-[#1A1A1A]">
                                ₹{formatCurrency2(totalGstCharges)}
                              </span>
                            </div>
                          )}

                          <div className="flex justify-between items-center text-[12px]">
                            <span className="text-[#6B6B6B]">
                              Handling Charges
                            </span>
                            <span className="font-medium text-[#1A1A1A]">
                              ₹{formatCurrency2(totalHandlingCharges)}
                            </span>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}

                {/* Delivery Fee: Display ONLY if fee > 0 */}
                {/* {deliveryFee > 0 && ( */}
                <div>
                  <div className="flex justify-between items-center text-[12px]">
                    <span className="text-[#8A8A8A]">
                      {s.collectionType === "SELF_PICKUP"
                        ? "Self-Pickup"
                        : `Delivery${deliveryDistanceKm !== null && deliveryDistanceKm > 0 ? ` (${deliveryDistanceKm} km)` : ""}`}
                    </span>
                    <span className="font-medium text-[#1A1A1A]">
                      {s.collectionType === "SELF_PICKUP"
                        ? "FREE"
                        : `₹${deliveryFee.toLocaleString("en-IN")}`}
                    </span>
                  </div>
                  {ratePerKm !== null &&
                    ratePerKm > 0 &&
                    deliveryDistanceKm !== null &&
                    deliveryDistanceKm > 0 && (
                      <p className="text-[10px] text-[#8A8A8A] text-right mt-0.5">
                        ₹{ratePerKm}/km delivery rate
                      </p>
                    )}
                </div>
                {/* )} */}

                {totalDiscountAmount > 0 && (
                  <div className="flex justify-between items-center text-[12px]">
                    <span className="text-emerald-600 flex items-center gap-1 font-medium">
                      Discount
                    </span>
                    <span className="font-semibold text-emerald-600 flex items-center gap-1">
                      -₹{totalDiscountAmount.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}

                {appliedCoupon?.couponCode?.trim().toUpperCase() === "LUCKYLENDERS" ? (
                  <div className="flex justify-between items-center gap-2 text-[12px]">
                    <span className="text-emerald-800 flex items-center gap-1 font-bold">
                      Coupon ({appliedCoupon.couponCode})
                    </span>
                    <span className="font-extrabold text-emerald-700 text-right">
                      {couponDiscountAmount > 0
                        ? `-₹${couponDiscountAmount.toLocaleString("en-IN")} + 1g Silver Coin`
                        : "1g Silver Coin (with delivery)"}
                    </span>
                  </div>
                ) : couponDiscountAmount > 0 ? (
                  <div className="flex justify-between items-center text-[12px]">
                    <span className="text-emerald-800 flex items-center gap-1 font-bold">
                      Coupon ({appliedCoupon?.couponCode})
                    </span>
                    <span className="font-extrabold text-emerald-700">
                      -₹{couponDiscountAmount.toLocaleString("en-IN")}
                    </span>
                  </div>
                ) : null}

                {s.checkoutStep !== "cart" && onlinePaymentFee > 0 && (
                  <div className="flex justify-between items-center rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[12px]">
                    <span className="font-semibold text-[#8B6914]">Online payment fee <span className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold">2%</span></span>
                    <span className="font-bold text-[#8B6914]">
                      {formatINRPrecise(onlinePaymentFee)}
                    </span>
                  </div>
                )}

                <div className="border-t border-[#E8E0D5] pt-3 mt-3 flex justify-between items-center">
                  <span className="text-[14px] font-semibold text-[#1A1A1A]">
                    Total To Pay
                  </span>
                  <span className="text-[18px] font-bold text-[#8B6914]">
                    {formatINRPrecise(s.checkoutStep === "cart" ? amountDue : checkoutAmountDue)}
                  </span>
                </div>
              </div>

                            {(() => {
                                const hasInactiveCartItems = cartItems.some(
                                    ({ product, variant }) => !isEntityActive(product.status) || !isEntityActive(variant.status),
                                );
                                if (s.checkoutStep === "cart") {
                                    return (
                                        <>
                                            {hasInactiveCartItems && (
                                                <div className="mb-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2">
                                                    <AlertTriangle size={13} className="text-rose-600 shrink-0 mt-0.5" />
                                                    <p className="text-[11px] text-rose-700 leading-snug">
                                                        Remove unavailable item(s) from your cart before proceeding to checkout.
                                                    </p>
                                                </div>
                                            )}
                                            <button
                                                disabled={hasInactiveCartItems}
                                                onClick={() => patch({ checkoutStep: "checkout" })}
                                                className="w-full py-2.5 rounded-lg bg-[#8B6914] text-white text-[13px] font-medium hover:bg-[#7A5C10] transition flex items-center justify-center gap-2 group disabled:opacity-50 disabled:cursor-not-allowed"
                                            >
                                                Proceed to Checkout
                                                <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
                                            </button>
                                        </>
                                    );
                                }
                                if (s.addresses.length === 0) {
                                    return (
                                        <button
                                            type="button"
                                            onClick={() => navigate(`/physical-gold/profile?tab=address&add=true&returnTo=${encodeURIComponent(location.pathname + location.search)}`)}
                                            className="w-full py-2.5 rounded-lg bg-[#8B6914] text-white text-[13px] font-medium hover:bg-[#7A5C10] transition flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-98"
                                        >
                                            <Plus size={15} />
                                            Add New Address
                                        </button>
                                    );
                                }
                                const selectedAddr = s.addresses.find(a => a.id === s.selectedAddressId);
                                const missingLocation =
                                    !!selectedAddr && !hasValidLocationCoordinates(selectedAddr);
                                const locationMessage =
                                    s.cartError || (missingLocation ? MISSING_LOCATION_MESSAGE : "");
                                return (
                                    <>
                                        {hasInactiveCartItems && (
                                            <div className="mb-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2">
                                                <AlertTriangle size={13} className="text-rose-600 shrink-0 mt-0.5" />
                                                <p className="text-[11px] text-rose-700 leading-snug">
                                                    Remove unavailable item(s) from your cart before completing payment.
                                                </p>
                                            </div>
                                        )}
                                        {locationMessage && (
                                            <div className="mb-3 flex items-start justify-between gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 shadow-2xs" role="alert">
                                                <div className="flex items-start gap-2 min-w-0">
                                                    <AlertTriangle size={14} className="text-amber-700 shrink-0 mt-0.5" />
                                                    <p className="text-[11.5px] font-medium text-amber-950 leading-snug">
                                                        {locationMessage.includes("edit the address") ? (
                                                            <>
                                                                {locationMessage.split("Please ")[0]}
                                                                <button onClick={() => navigate(`/physical-gold/profile?tab=address&returnTo=${encodeURIComponent(location.pathname + location.search)}`)} className="underline font-semibold">edit the address</button>
                                                                {locationMessage.includes("to proceed") ? " to proceed." : ""}
                                                            </>
                                                        ) : (
                                                            locationMessage
                                                        )}
                                                    </p>
                                                </div>
                                                {locationMessage.toLowerCase().includes("wallet") && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            navigate(
                                                                `/physical-gold/profile?tab=wallet&returnTo=${encodeURIComponent(location.pathname + location.search)}`,
                                                            )
                                                        }
                                                        className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#8B6914] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#7A5C10] transition cursor-pointer"
                                                    >
                                                        <Plus size={11} />
                                                        Load Amount
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                        <button
                                            disabled={(s.collectionType === "DELIVERY" && !s.selectedAddressId) || s.loadingCheckout || !!missingLocation || hasInactiveCartItems}
                                            onClick={handleCheckoutClick}
                                            className="w-full py-2.5 rounded-lg bg-[#8B6914] text-white text-[13px] font-medium hover:bg-[#7A5C10] transition disabled:opacity-50 flex items-center justify-center cursor-pointer"
                                        >
                                            {s.loadingCheckout
                                                ? <Loader2 size={15} className="animate-spin" />
                                                : (
                                                    <span className="flex flex-col items-center leading-tight">
                                                        <span>Place Order</span>
                                                        {isOnlinePayment && (
                                                            <span className="mt-0.5 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold">
                                                                +2% online fee included
                                                            </span>
                                                        )}
                                                    </span>
                                                )}
                                        </button>
                                    </>
                                );
                            })()}

                            <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#8A8A8A]">
                                <Shield size={11} className="text-[#8B6914]" />
                                Secure & Encrypted Checkout
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
};

export default CartPage;
