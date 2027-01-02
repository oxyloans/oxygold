/*
 * Launch copy pass — 24 Dec 2026 (Rama + Claude), commit dbffc80.
 * User-facing wording on the Lucky Draw / campaign screen was simplified and
 * made warm + festive for the gold/silver brand: draw hero states, section
 * subtitles, loading/empty states, and friendly error toasts (no raw codes).
 * ONLY visible strings changed — no logic, props, API fields, routes, or the
 * approved Terms & Conditions / winner-display consent wording were touched.
 */
﻿import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type Dispatch, type SetStateAction } from "react";
import { physicalEvent } from "../analytics/physicalGold";
import { motion, useReducedMotion } from "framer-motion";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Lock,
  Crown,
  Hourglass,
  RefreshCw,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  ExternalLink,
  Gift,
  Info,
  Loader2,
  Mail,
  MapPin,
  Package,
  Phone,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Ticket,
  Trophy,
  Truck,
  Users,
  X,
} from "lucide-react";

import {
  AddItemToCart,
  claimPrize,
  fetchAddresses,
  fetchCampaignDetail,
  fetchCampaignEligibleProducts,
  fetchCampaigns,
  fetchLuckyDrawResults,
  fetchMyEntries,
  fetchMyParticipation,
  fetchMyPurchases,
  fetchMyPrizes,
  fetchPrizeDetail,
  fetchProductImageURLs,
  fetchPublicParticipants,
  type CampaignDetail,
  type CampaignFilter,
  type CampaignSummary,
  type CustomerPrizeDetail,
  type DrawScheduleItem,
  type EligibleProduct,
  type MyEntry,
  type MyParticipation,
  type MyPurchase,
  type MyPrize,
  type PublicLuckyDrawResults,
  type PublicParticipant,
  type RankReward,
  type PublishedWinner,
} from "./physicalGoldService";
import { watchCampaignAvailability, confirmCampaignAvailability } from "./campaignAvailability";
import { useCampaignVisibility } from "./useCampaignVisibility";
import { useCart, isPhysicalGoldUserLoggedIn } from "./CartContext";
import { shouldIncludeTestCampaigns } from "../Config";
import { isTestSessionEnabled } from "../utils/testSession";
import { setCampaignCheckoutContext } from "./campaignCheckoutContext";
import { firstProductImageUrl, resolveS3ImageUrl } from "./physicalGoldData";
import Toast, { type ToastType } from "./components/Toast";
import CampaignTermsAndFaq from "./CampaignTermsAndFaq";
import { CAMPAIGN_FILTERS, STAGE_PRESENTATION, campaignCustomerStage, selectedDrawStage, countdownParts, publishedWinners, winnerDisplayName, formatMaskedEmail, formatMaskedMobile, createClaimIdempotencyKey, type CustomerStage } from "./campaignCustomerUi";
import { formatEligibilityMode, formatEligibilityStatus, isQualificationComplete } from "../campaignQualification";
import { CampaignArtwork, CampaignHeroCard, Countdown, SafeImage, StagePill, useServerClock } from "./CampaignHeroCard";
import { LuckyDrawWheel } from "./LuckyDrawWheel";
import { NaturalFireworks } from "./NaturalFireworks";
import { buildIdentifiedWinner, WinnerIdentifiedModal, type IdentifiedWinnerInfo } from "./WinnerIdentifiedModal";
import "./campaignCustomer.css";

const GET_USER_ID = (): number | null => {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const id = parsed?.data?.userId ?? parsed?.userId ?? null;
    return typeof id === "number" ? id : id ? Number(id) : null;
  } catch {
    return null;
  }
};

const fmtDate = (d?: string | null) => {
  if (!d) return "-";
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return d;
  return parsed.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const fmtDateTime = (d?: string | null) => {
  if (!d) return "-";
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return d;
  return parsed.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
};

const fmtMoney = (amount?: number | null, currency = "INR") => {
  if (amount == null || !Number.isFinite(amount)) return "-";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
};

const stripMarkdown = (text?: string | null) =>
  (text || "").replace(/\*\*/g, "").replace(/__/g, "").trim();

const resolveProductImageList = (urls?: string[] | null): string[] => {
  if (!Array.isArray(urls)) return [];
  return urls
    .map(u => resolveS3ImageUrl(u))
    .filter((u): u is string => Boolean(u && u.trim()));
};

function StatusBadge({ status }: { status?: string | null }) {
  const s = (status || "UNKNOWN").toUpperCase();
  const map: Record<string, string> = {
    UPCOMING: "bg-amber-50 text-amber-700 border-amber-200",
    ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
    COMPLETED: "bg-zinc-100 text-zinc-700 border-zinc-200",
    OPEN: "bg-emerald-50 text-emerald-700 border-emerald-200",
    CLOSED: "bg-rose-50 text-rose-700 border-rose-200",
    QUALIFIED: "bg-emerald-50 text-emerald-700 border-emerald-200",
    IN_PROGRESS: "bg-amber-50 text-amber-700 border-amber-200",
    PENDING_PAYMENT: "bg-blue-50 text-blue-700 border-blue-200",
    NOT_STARTED: "bg-zinc-100 text-zinc-600 border-zinc-200",
    INELIGIBLE: "bg-rose-50 text-rose-700 border-rose-200",
    CLAIMED: "bg-emerald-50 text-emerald-700 border-emerald-200",
    DISPATCHED: "bg-purple-50 text-purple-700 border-purple-200",
    DELIVERED: "bg-emerald-50 text-emerald-700 border-emerald-200",
    PICKED_UP: "bg-emerald-50 text-emerald-700 border-emerald-200",
    READY_FOR_PICKUP: "bg-amber-50 text-amber-700 border-amber-200",
    PURCHASE_OPEN: "bg-emerald-50 text-emerald-700 border-emerald-200",
    DRAW_PENDING: "bg-amber-50 text-amber-700 border-amber-200",
    DRAWING: "bg-purple-50 text-purple-700 border-purple-200",
    REWARD_WON: "bg-amber-50 text-amber-800 border-amber-300",
    WINNER: "bg-gradient-to-r from-amber-100 to-yellow-200 text-amber-950 border-amber-400 shadow-sm font-bold",
    CLAIM_PENDING: "bg-amber-50 text-amber-700 border-amber-200",
    PURCHASE_CLOSED: "bg-zinc-100 text-zinc-700 border-zinc-200",
    CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
    QUALIFYING: "bg-emerald-50 text-emerald-700 border-emerald-200",
    ALREADY_QUALIFIED: "bg-emerald-50 text-emerald-700 border-emerald-200",
    MINIMUM_WEIGHT_PENDING: "bg-amber-50 text-amber-700 border-amber-200",
    COUNTED_TOWARDS_QUALIFICATION: "bg-amber-50 text-amber-700 border-amber-200",
    NON_QUALIFYING: "bg-rose-50 text-rose-700 border-rose-200",
    WEIGHT_VERIFIED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  };
  return (
    <span
      data-status={s}
      className={`og-status-badge px-2 py-0.5 rounded-full text-[10px] font-semibold border uppercase tracking-wide ${
        map[s] ?? "bg-zinc-100 text-zinc-600 border-zinc-200"
      }`}
    >
      {formatEligibilityStatus(s)}
    </span>
  );
}

/* Exported Prize Claim Modal (used in CampaignPage and ProfileSlider) */
export interface PrizeClaimModalProps {
  prize: MyPrize;
  onClose: () => void;
  onClaimed: () => void;
  setToast: (t: { message: string; type: ToastType }) => void;
}

export function PrizeClaimModal({
  prize,
  onClose,
  onClaimed,
  setToast,
}: PrizeClaimModalProps) {
  const userId = GET_USER_ID();
  const [detail, setDetail] = useState<CustomerPrizeDetail | null>(null);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [quoting, setQuoting] = useState(false);
  const [claiming, setClaiming] = useState(false);

  const [method, setMethod] = useState<
    "HOME_DELIVERY" | "NOMINEE_COLLECTION" | "SELF_PICKUP"
  >("HOME_DELIVERY");
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [selectedPickupId, setSelectedPickupId] = useState<number | null>(null);
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [nomineeName, setNomineeName] = useState("");
  const [nomineePhone, setNomineePhone] = useState("");
  const [winnerName, setWinnerName] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem("user") || "{}");
      return u.fullName || u.name || [u.firstName, u.lastName].filter(Boolean).join(" ") || "";
    } catch {
      return "";
    }
  });
  const [winnerCity, setWinnerCity] = useState("");
  const [winnerMobile, setWinnerMobile] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem("user") || "{}");
      return u.mobileNumber || u.phoneNumber || u.mobile || "";
    } catch {
      return "";
    }
  });
  const [winnerEmail, setWinnerEmail] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem("user") || "{}");
      return u.email || "";
    } catch {
      return "";
    }
  });
  const [winnerConsent, setWinnerConsent] = useState(false);
  const [error, setError] = useState("");

  // Stable idempotency key per (winnerId, method) to prevent duplicate claims
  const idempotencyRef = useRef<{ key: string; token: string } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetchPrizeDetail(prize.winnerId).catch(() => null),
      userId
        ? fetchAddresses(userId)
            .then(r => r?.data || r || [])
            .catch(() => [])
        : Promise.resolve([]),
    ])
      .then(([d, addrs]) => {
        if (!active) return;
        setDetail(d);
        const list = Array.isArray(addrs) ? addrs : [];
        setAddresses(list);
        if (list.length > 0) {
          setSelectedAddressId(Number(list[0].id));
          if (!winnerCity && list[0]?.city) {
            setWinnerCity(String(list[0].city));
          }
        }
        const opts = d?.collectionOptions;
        if (opts?.homeDeliveryEnabled) setMethod("HOME_DELIVERY");
        else if (opts?.nomineeCollectionEnabled) setMethod("NOMINEE_COLLECTION");
        else if (opts?.selfPickupEnabled) setMethod("SELF_PICKUP");
        if (opts?.pickupLocations?.length) {
          setSelectedPickupId(opts.pickupLocations[0].id);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [prize.winnerId, userId]);

  const delivery = detail?.prizeDelivery;
  const isClaimed = Boolean(
    delivery &&
      (delivery.claimedAt ||
        (delivery.prizeDeliveryStatus &&
          delivery.prizeDeliveryStatus !== "CLAIM_PENDING")),
  );

  // Read-only delivery quote refresh whenever address changes for home/nominee delivery
  useEffect(() => {
    if (
      loading ||
      isClaimed ||
      !selectedAddressId ||
      (method !== "HOME_DELIVERY" && method !== "NOMINEE_COLLECTION")
    ) {
      return;
    }
    let active = true;
    setQuoting(true);
    fetchPrizeDetail(prize.winnerId, selectedAddressId)
      .then(updated => {
        if (active) setDetail(updated);
      })
      .catch(() => {
        // keep previous detail
      })
      .finally(() => {
        if (active) setQuoting(false);
      });
    return () => {
      active = false;
    };
  }, [prize.winnerId, selectedAddressId, method, loading, isClaimed]);

  const opts = detail?.collectionOptions;
  const quote = detail?.deliveryQuote;
  const gifts = detail?.pickupGifts ?? [];
  const filteredGifts = useMemo(() => {
    if (!selectedPickupId) return gifts;
    return gifts.filter(
      g => g.pickupLocationId == null || g.pickupLocationId === selectedPickupId,
    );
  }, [gifts, selectedPickupId]);

  async function handleClaim() {
    setError("");
    if (!prize.claimAvailable || !detail || claiming) { setError("Prize claims aren't open right now."); return; }
    if (!winnerName.trim() || !winnerCity.trim() || !winnerMobile.trim()) {
      setError("Add your name, city, and mobile number to claim your prize. 🎁");
      return;
    }
    if (!winnerConsent) {
      setError("Please agree to the winner display consent to claim your prize.");
      return;
    }
    if (method === "HOME_DELIVERY" || method === "NOMINEE_COLLECTION") {
      if (!selectedAddressId) {
        setError("Please choose a delivery address.");
        return;
      }
      if (quote && !quote.serviceable) {
        setError(
          "Home delivery is currently not available for this address. Please choose another address or switch to Self-Pickup.",
        );
        return;
      }
    }
    if (method === "NOMINEE_COLLECTION" && (!nomineeName.trim() || !nomineePhone.trim())) {
      setError("Please add the nominee's name and phone number.");
      return;
    }
    if (method === "SELF_PICKUP" && !selectedPickupId) {
      setError("Please choose a self-pickup centre.");
      return;
    }

    const opKey = `${prize.winnerId}:${method}`;
    if (!idempotencyRef.current || idempotencyRef.current.key !== opKey) {
      idempotencyRef.current = { key: opKey, token: createClaimIdempotencyKey() };
    }

    setClaiming(true);
    try {
      const deliveryRes = await claimPrize(prize.winnerId, {
        prizeCollectionType: method,
        idempotencyKey: idempotencyRef.current.token,
        addressId:
          method === "HOME_DELIVERY" || method === "NOMINEE_COLLECTION"
            ? selectedAddressId
            : null,
        pickupLocationId: method === "SELF_PICKUP" ? selectedPickupId : null,
        recipientName:
          method === "HOME_DELIVERY"
            ? (recipientName.trim() || winnerName.trim() || undefined)
            : undefined,
        recipientPhone:
          method === "HOME_DELIVERY"
            ? (recipientPhone.trim() || winnerMobile.trim() || undefined)
            : undefined,
        nomineeName: method === "NOMINEE_COLLECTION" ? nomineeName.trim() : undefined,
        nomineePhone: method === "NOMINEE_COLLECTION" ? nomineePhone.trim() : undefined,
      });
      idempotencyRef.current = null;
      const codeMsg = deliveryRes?.prizeDeliveryCode
        ? ` (Ref: ${deliveryRes.prizeDeliveryCode})`
        : "";
      setToast({ message: `Prize claim submitted successfully!${codeMsg}`, type: "success" });
      onClaimed();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "We couldn't submit your prize claim — please try again.";
      setError(
        msg.includes("LOCATION_NOT_SERVICEABLE")
          ? "Home delivery is not available for this address. Please choose another address or switch to Self-Pickup."
          : msg,
      );
    } finally {
      setClaiming(false);
    }
  }

  return (
    <div className="og-claim-mask fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="og-claim-card min-w-0 bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto overflow-x-hidden shadow-xl border border-[#E8E0D5]">
        <div className="flex min-w-0 items-center justify-between gap-3 px-5 py-4 border-b border-[#EFEAE2]">
          <div className="min-w-0 pr-1">
            <h3 className="text-base font-bold text-[#1A1A1A]">
              {isClaimed || !prize.claimAvailable ? "Prize Delivery Status" : "Claim Your Prize"}
            </h3>
            <p className="break-words text-xs text-[#6B655D]">
              Rank #{prize.winningRank} - {prize.rewardProductName} ({prize.rewardWeightGrams}g x{" "}
              {prize.rewardQuantity})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-500"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-w-0 overflow-x-hidden p-5 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-zinc-500 gap-2 text-sm">
              <Loader2 size={18} className="animate-spin" /> Loading prize details...
            </div>
          ) : isClaimed && delivery ? (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between bg-[#FAF8F4] p-3.5 rounded-xl border border-[#EFEAE2]">
                <div>
                  <div className="text-xs text-[#6B655D]">Delivery Code</div>
                  <div className="font-bold text-[#1A1A1A]">{delivery.prizeDeliveryCode}</div>
                </div>
                <StatusBadge status={delivery.prizeDeliveryStatus} />
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200">
                  <div className="text-zinc-500">Collection Method</div>
                  <div className="font-semibold mt-0.5">
                    {(delivery.prizeCollectionType || "PENDING").replace(/_/g, " ")}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200">
                  <div className="text-zinc-500">Expected Delivery</div>
                  <div className="font-semibold mt-0.5">
                    {fmtDate(delivery.expectedDeliveryDate)}
                  </div>
                </div>
                {delivery.claimedAt && (
                  <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200">
                    <div className="text-zinc-500">Claimed On</div>
                    <div className="font-semibold mt-0.5">
                      {fmtDateTime(delivery.claimedAt)}
                    </div>
                  </div>
                )}
                {delivery.deliveryCharge != null && delivery.deliveryCharge > 0 && (
                  <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200">
                    <div className="text-zinc-500">Delivery Charge</div>
                    <div className="font-semibold mt-0.5">
                      {fmtMoney(delivery.deliveryCharge, delivery.currency || "INR")} (
                      {delivery.deliveryPaymentStatus})
                    </div>
                  </div>
                )}
                {delivery.trackingNumber && (
                  <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200 col-span-2">
                    <div className="text-zinc-500">Tracking Number</div>
                    <div className="font-semibold mt-0.5 flex items-center justify-between gap-2">
                      <span>{delivery.trackingNumber}</span>
                      {delivery.trackingUrl && (
                        <a
                          href={delivery.trackingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#8B6914] underline"
                        >
                          Track shipment
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Collection Method Selector */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#1A1A1A]">
                  Select collection method
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {opts?.homeDeliveryEnabled && (
                    <button
                      type="button"
                      onClick={() => setMethod("HOME_DELIVERY")}
                      className={`p-3 rounded-xl border text-left text-xs font-semibold transition ${
                        method === "HOME_DELIVERY"
                          ? "border-[#8B6914] bg-[#F5EDD6]/40 text-[#8B6914]"
                          : "border-zinc-200 hover:border-zinc-300"
                      }`}
                    >
                      <Truck size={15} className="mb-1" />
                      Home Delivery
                    </button>
                  )}
                  {opts?.nomineeCollectionEnabled && (
                    <button
                      type="button"
                      onClick={() => setMethod("NOMINEE_COLLECTION")}
                      className={`p-3 rounded-xl border text-left text-xs font-semibold transition ${
                        method === "NOMINEE_COLLECTION"
                          ? "border-[#8B6914] bg-[#F5EDD6]/40 text-[#8B6914]"
                          : "border-zinc-200 hover:border-zinc-300"
                      }`}
                    >
                      <Users size={15} className="mb-1" />
                      Nominee Collection
                    </button>
                  )}
                  {opts?.selfPickupEnabled && (
                    <button
                      type="button"
                      onClick={() => setMethod("SELF_PICKUP")}
                      className={`p-3 rounded-xl border text-left text-xs font-semibold transition ${
                        method === "SELF_PICKUP"
                          ? "border-[#8B6914] bg-[#F5EDD6]/40 text-[#8B6914]"
                          : "border-zinc-200 hover:border-zinc-300"
                      }`}
                    >
                      <MapPin size={15} className="mb-1" />
                      Self-Pickup
                    </button>
                  )}
                </div>
              </div>

              {/* Address Selection & Live Delivery Quote */}
              {(method === "HOME_DELIVERY" || method === "NOMINEE_COLLECTION") && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#1A1A1A] mb-1">
                      Delivery address
                    </label>
                    {addresses.length === 0 ? (
                      <p className="text-xs text-rose-600">
                        No saved addresses found. Add an address in your Profile first.
                      </p>
                    ) : (
                      <select
                        value={selectedAddressId ?? ""}
                        onChange={e => setSelectedAddressId(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-xs bg-white"
                      >
                        {addresses.map(a => (
                          <option key={a.id} value={a.id}>
                            {[a.addressLine1, a.city, a.state, a.pincode]
                              .filter(Boolean)
                              .join(", ")}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {quoting ? (
                    <div className="text-xs text-zinc-500 flex items-center gap-1.5">
                      <Loader2 size={13} className="animate-spin" /> Checking delivery serviceability & charges...
                    </div>
                  ) : quote ? (
                    <div
                      className={`p-3 rounded-xl border text-xs ${
                        quote.serviceable
                          ? "bg-emerald-50/60 border-emerald-200 text-emerald-900"
                          : "bg-rose-50 border-rose-200 text-rose-800"
                      }`}
                    >
                      <div className="font-semibold">
                        {quote.serviceable
                          ? quote.deliveryCharge != null && quote.deliveryCharge > 0
                            ? `Serviceable - Delivery charge: ${fmtMoney(
                                quote.deliveryCharge,
                                quote.currency || "INR",
                              )}`
                            : "Serviceable - No delivery fee quoted"
                          : "We can't deliver to this address yet — try Self-Pickup instead."}
                      </div>
                      {!quote.serviceable && opts?.selfPickupEnabled && (
                        <button
                          type="button"
                          onClick={() => {
                            setMethod("SELF_PICKUP");
                            setError("");
                          }}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#8B6914] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#705410]"
                        >
                          <MapPin size={12} /> Switch to Self-Pickup
                        </button>
                      )}
                      {quote.blockingReasons?.length > 0 && (
                        <ul className="list-disc pl-4 mt-1">
                          {quote.blockingReasons
                            .filter(r => !r.includes("LOCATION_NOT_SERVICEABLE"))
                            .map((r, i) => (
                              <li key={i}>{r}</li>
                            ))}
                        </ul>
                      )}
                    </div>
                  ) : null}

                  {method === "HOME_DELIVERY" && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="Recipient name (optional)"
                        value={recipientName}
                        onChange={e => setRecipientName(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-zinc-300 text-xs"
                      />
                      <input
                        type="tel"
                        placeholder="Recipient phone (optional)"
                        value={recipientPhone}
                        onChange={e => setRecipientPhone(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-zinc-300 text-xs"
                      />
                    </div>
                  )}

                  {method === "NOMINEE_COLLECTION" && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        placeholder="Nominee full name *"
                        value={nomineeName}
                        onChange={e => setNomineeName(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-zinc-300 text-xs"
                      />
                      <input
                        type="tel"
                        required
                        placeholder="Nominee phone *"
                        value={nomineePhone}
                        onChange={e => setNomineePhone(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-zinc-300 text-xs"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Self-Pickup Locations & Pickup Gifts */}
              {method === "SELF_PICKUP" && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#1A1A1A] mb-1">
                      Pickup location
                    </label>
                    <select
                      value={selectedPickupId ?? ""}
                      onChange={e => setSelectedPickupId(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-xs bg-white"
                    >
                      {(opts?.pickupLocations ?? []).map(loc => (
                        <option key={loc.id} value={loc.id}>
                          {loc.locationName} - {loc.city}, {loc.state} ({loc.postalCode})
                          {loc.operatingHours ? ` - ${loc.operatingHours}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Selected Pickup Location Details */}
                  {(() => {
                    const selectedLoc = (opts?.pickupLocations ?? []).find(
                      loc => loc.id === selectedPickupId,
                    );
                    if (!selectedLoc) return null;
                    return (
                      <div className="p-3 rounded-xl border border-[#EFEAE2] bg-[#FAF8F4] text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#1A1A1A]">{selectedLoc.locationName}</span>
                          {selectedLoc.active === false && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold">
                              Inactive
                            </span>
                          )}
                        </div>
                        <div className="text-[#5A544C]">
                          {[selectedLoc.addressLine, selectedLoc.city, selectedLoc.state, selectedLoc.postalCode]
                            .filter(Boolean)
                            .join(", ")}
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#6B655D]">
                          {selectedLoc.operatingHours && (
                            <span className="inline-flex items-center gap-1">
                              <Clock size={12} /> {selectedLoc.operatingHours}
                            </span>
                          )}
                          {selectedLoc.contactNumber && (
                            <span className="inline-flex items-center gap-1">
                              <Phone size={12} /> {selectedLoc.contactNumber}
                            </span>
                          )}
                        </div>
                        {selectedLoc.pickupInstructions && (
                          <div className="text-[11px] text-[#8B6914] bg-[#F5EDD6]/50 px-2.5 py-1.5 rounded-lg mt-1">
                            <strong>Instructions:</strong> {selectedLoc.pickupInstructions}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {filteredGifts.length > 0 && (
                    <div className="space-y-2 rounded-xl border border-[#EFEAE2] bg-[#FAF8F4] p-3">
                      <div className="text-xs font-semibold text-[#166534] flex items-center gap-1.5">
                        <Gift size={14} className="text-[#16A34A]" /> Complimentary gift
                      </div>
                      {filteredGifts.map(g => {
                        const rawImg = g.images?.front || g.productImages?.[0]?.url || "";
                        const giftImg = rawImg ? resolveS3ImageUrl(rawImg) || rawImg : "";
                        const giftTitle = g.giftName || g.productName || `Gift #${g.giftId}`;
                        return (
                          <div
                            key={g.pickupGiftId ?? g.giftId}
                            className="flex items-center gap-3 pt-1"
                          >
                            {giftImg ? (
                              <img
                                src={giftImg}
                                alt={giftTitle}
                                className="og-claim-gift-image w-14 h-14 rounded-lg object-contain bg-white border border-[#EFEAE2] p-1 shrink-0"
                              />
                            ) : (
                              <div className="w-14 h-14 rounded-lg bg-amber-50 border border-amber-200/70 flex items-center justify-center text-[#8B6914] shrink-0">
                                <Gift size={20} />
                              </div>
                            )}
                            <div className="min-w-0 flex-1 text-xs space-y-0.5">
                              <div className="font-semibold text-[#1A1A1A] truncate">
                                {giftTitle}
                              </div>
                              {g.description && (
                                <div className="text-[#5A544C] line-clamp-2">{g.description}</div>
                              )}
                              <div className="text-[#16A34A] font-semibold">
                                FREE · Qty: {g.quantityPerWinner}
                              </div>
                              <div
                                className={`text-[11px] font-medium ${
                                  g.available ? "text-[#5A544C]" : "text-amber-700"
                                }`}
                              >
                                {g.availabilityMessage ||
                                  (g.available ? "Guaranteed on self-pickup" : "Currently unavailable")}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Winner Details & Consent (BUG-018) */}
              <div className="space-y-2.5 rounded-xl border border-[#EFEAE2] bg-[#FAF8F4] p-3.5">
                <div className="text-xs font-semibold text-[#1A1A1A]">
                  Winner Details &amp; Consent
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    placeholder="Full name *"
                    value={winnerName}
                    onChange={e => setWinnerName(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-zinc-300 text-xs bg-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="City *"
                    value={winnerCity}
                    onChange={e => setWinnerCity(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-zinc-300 text-xs bg-white"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Mobile number *"
                    value={winnerMobile}
                    onChange={e => setWinnerMobile(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-zinc-300 text-xs bg-white"
                  />
                  <input
                    type="email"
                    placeholder="Email (optional)"
                    value={winnerEmail}
                    onChange={e => setWinnerEmail(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-zinc-300 text-xs bg-white"
                  />
                </div>
                <label className="flex items-start gap-2 text-[11px] text-[#5A544C] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={winnerConsent}
                    onChange={e => setWinnerConsent(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-zinc-300 accent-[#8B6914]"
                  />
                  <span>
                    I consent to claim this prize. We&apos;ll show your name and city on the winners list; your mobile/email are used only to deliver your prize.
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#EFEAE2]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-zinc-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    claiming ||
                    quoting ||
                    !winnerConsent ||
                    !winnerName.trim() ||
                    !winnerCity.trim() ||
                    !winnerMobile.trim() ||
                    !prize.claimAvailable ||
                    !detail ||
                    !(method === "HOME_DELIVERY" ? opts?.homeDeliveryEnabled : method === "NOMINEE_COLLECTION" ? opts?.nomineeCollectionEnabled : opts?.selfPickupEnabled) ||
                    ((method === "HOME_DELIVERY" || method === "NOMINEE_COLLECTION") &&
                      Boolean(quote && !quote.serviceable))
                  }
                  onClick={() => void handleClaim()}
                  className="px-4 py-2 rounded-lg bg-[#8B6914] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {claiming ? "Submitting..." : "Confirm Prize Claim"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* Main Customer Campaign Page */
export default function CampaignPage() {
  const { campaignId: routeCampaignId } = useParams<{ campaignId?: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { refreshCart } = useCart();
  const { isTestUser, loading: visibilityLoading } = useCampaignVisibility();

  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const requestedTab = searchParams.get("tab");
  const parseTab = (t: string | null): "campaigns" | "entries" | "prizes" =>
    t === "entries" || t === "prizes" ? t : "campaigns";
  const [activeTab, setActiveTab] = useState<"campaigns" | "entries" | "prizes">(() => parseTab(requestedTab));

  useEffect(() => {
    setActiveTab(parseTab(searchParams.get("tab")));
  }, [searchParams]);

  const redirectToLogin = useCallback(
    (fromPath: string) => {
      navigate("/login", { state: { from: fromPath } });
    },
    [navigate],
  );

  const selectTab = (tab: "campaigns" | "entries" | "prizes") => {
    if ((tab === "entries" || tab === "prizes") && !isPhysicalGoldUserLoggedIn()) {
      redirectToLogin(`/physical-gold/campaigns?tab=${tab}`);
      return;
    }
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    if (tab === "campaigns") next.delete("tab");
    else next.set("tab", tab);
    setSearchParams(next, { replace: true });
  };
  const [filter, setFilter] = useState<CampaignFilter>("active");


  // List state
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [loadingMoreCampaigns, setLoadingMoreCampaigns] = useState(false);
  const [campaignPage, setCampaignPage] = useState(0);
  const [campaignsTotal, setCampaignsTotal] = useState(0);
  const [campaignsLast, setCampaignsLast] = useState(true);
  const [listError, setListError] = useState("");
  const listRequest = useRef(0);
  const [detailError, setDetailError] = useState("");
  const [detailRetry, setDetailRetry] = useState(0);

  // Detail state
  const [detail, setDetail] = useState<CampaignDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  useEffect(() => {
    if (detail) physicalEvent('view_promotion', [], { promotion_id: 'campaign_' + detail.campaignId, promotion_name: detail.name, creative_slot: 'campaign_detail' });
  }, [detail?.campaignId]);
  const [availabilityConfirmed, setAvailabilityConfirmed] = useState(false);
  const [selectedDrawId, setSelectedDrawId] = useState<number | null>(null);
  const [eligibleProducts, setEligibleProducts] = useState<EligibleProduct[]>([]);
  const [productsError, setProductsError] = useState(false);
  const [eligibleProductsPage, setEligibleProductsPage] = useState(0);
  const [eligibleProductsTotal, setEligibleProductsTotal] = useState(0);
  const [eligibleProductsLast, setEligibleProductsLast] = useState(true);
  const [loadingMoreProducts, setLoadingMoreProducts] = useState(false);
  const [productImageMap, setProductImageMap] = useState<Record<number, string>>({});
  const [failedProductImages, setFailedProductImages] = useState<Record<number, string>>({});
  const [participation, setParticipation] = useState<MyParticipation | null>(null);
  const [myPurchases, setMyPurchases] = useState<MyPurchase[]>([]);
  const [myPurchasesLoading, setMyPurchasesLoading] = useState(false);
  const [myPurchasesError, setMyPurchasesError] = useState("");
  const [drawResults, setDrawResults] = useState<PublicLuckyDrawResults | null>(null);
  const [publicParticipants, setPublicParticipants] = useState<PublicParticipant[]>([]);
  const [participantsTotal, setParticipantsTotal] = useState(0);
  const [participantsPage, setParticipantsPage] = useState(0);
  const [participantsError, setParticipantsError] = useState(false);
  const [resultsError, setResultsError] = useState(false);
  const [drawLoading, setDrawLoading] = useState(false);
  const [drawRefresh, setDrawRefresh] = useState(0);
  const [participantsLast, setParticipantsLast] = useState(true);
  const [loadingMoreParticipants, setLoadingMoreParticipants] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [buyingVariantId, setBuyingVariantId] = useState<number | null>(null);

  // My Entries & My Prizes
  const [entries, setEntries] = useState<MyEntry[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [entriesError, setEntriesError] = useState("");
  const [entriesPage, setEntriesPage] = useState(0);
  const [entriesTotal, setEntriesTotal] = useState(0);
  const [entriesLast, setEntriesLast] = useState(true);
  const [loadingMoreEntries, setLoadingMoreEntries] = useState(false);
  const [prizes, setPrizes] = useState<MyPrize[]>([]);
  const [prizesLoading, setPrizesLoading] = useState(false);
  const [prizesError, setPrizesError] = useState("");
  const [prizesPage, setPrizesPage] = useState(0);
  const [prizesTotal, setPrizesTotal] = useState(0);
  const [prizesLast, setPrizesLast] = useState(true);
  const [loadingMorePrizes, setLoadingMorePrizes] = useState(false);
  const [claimingPrize, setClaimingPrize] = useState<MyPrize | null>(null);
  const [previewProductImage, setPreviewProductImage] = useState<{ src: string; alt: string } | null>(null);
  const [identifiedWinner, setIdentifiedWinner] = useState<IdentifiedWinnerInfo | null>(null);
  const [winnerRevealed, setWinnerRevealed] = useState(false);

  const parsedCampaignId = routeCampaignId ? Number(routeCampaignId) : null;
  const requestedView = searchParams.get("view");
  const campaignRef = useRef(parsedCampaignId);
  const drawRef = useRef(selectedDrawId);
  const detailRef = useRef(detail);
  campaignRef.current = parsedCampaignId;
  drawRef.current = selectedDrawId;
  detailRef.current = detail;

  // The server owns the four customer filters and pageable ordering.
  const loadCampaignList = useCallback(async (pageToLoad = 0, append = false) => {
    const request = ++listRequest.current;
    if (append) setLoadingMoreCampaigns(true);
    else { setListLoading(true); setCampaigns([]); }
    setListError("");
    try {
      const includeTestCampaigns = shouldIncludeTestCampaigns(isTestUser);
      const requestedMode = isTestUser ? "test" : includeTestCampaigns ? undefined : "live";
      const sort = filter === "upcoming" ? ["purchaseStartsAt,asc"] : ["purchaseEndsAt,desc"];
      const res = await fetchCampaigns(
        pageToLoad,
        12,
        filter,
        sort,
        requestedMode,
      );
      if (request !== listRequest.current) return;
      const rawItems = res?.content ?? [];
      const items = isTestUser
        ? rawItems.filter(
            (item) => String(item.campaignMode ?? "").trim().toUpperCase() === "TEST",
          )
        : includeTestCampaigns
          ? rawItems
          : rawItems.filter(
              (item) => !item.campaignMode || String(item.campaignMode).trim().toUpperCase() === "LIVE",
            );
      setCampaigns(prev => append ? [...prev, ...items.filter(item => !prev.some(old => old.campaignId === item.campaignId))] : items);
      setCampaignPage(res?.number ?? pageToLoad);
      setCampaignsTotal(res?.totalElements ?? items.length);
      setCampaignsLast(res?.last ?? true);
    } catch (err) {
      if (request === listRequest.current) setListError(err instanceof Error ? err.message : "We couldn't load the draws right now — please try again.");
    } finally {
      if (request === listRequest.current) { setListLoading(false); setLoadingMoreCampaigns(false); }
    }
  }, [filter, isTestUser]);

  useEffect(() => {
    if (!isPhysicalGoldUserLoggedIn() && (parsedCampaignId || activeTab === "entries" || activeTab === "prizes")) {
      redirectToLogin(`${window.location.pathname}${window.location.search}`);
      return;
    }
    if (!parsedCampaignId && activeTab === "campaigns" && !visibilityLoading) {
      void loadCampaignList(0, false);
    }
    return () => { listRequest.current += 1; };
  }, [parsedCampaignId, activeTab, visibilityLoading, loadCampaignList, redirectToLogin]);

  useEffect(() => {
    const handleAuthChange = () => {
      listRequest.current += 1;
      setCampaigns([]);
      setEntries([]);
      setPrizes([]);
      setDetail(null);
      setParticipation(null);
      if (!isPhysicalGoldUserLoggedIn() && (activeTab === "entries" || activeTab === "prizes")) {
        setActiveTab("campaigns");
      }
    };
    window.addEventListener("userLoggedOut", handleAuthChange);
    window.addEventListener("userLoggedIn", handleAuthChange);
    return () => {
      window.removeEventListener("userLoggedOut", handleAuthChange);
      window.removeEventListener("userLoggedIn", handleAuthChange);
    };
  }, [activeTab]);

  // Load My Entries / My Prizes
  const loadMyEntries = useCallback(async (pageToLoad = 0, append = false) => {
    setEntriesError("");
    if (append) setLoadingMoreEntries(true);
    else setEntriesLoading(true);
    try {
      const eRes = await fetchMyEntries(pageToLoad, 20);
      const items = eRes?.content ?? [];
      setEntries(prev => (append ? [...prev, ...items] : items));
      setEntriesPage(eRes?.number ?? pageToLoad);
      setEntriesTotal(eRes?.totalElements ?? items.length);
      setEntriesLast(eRes?.last ?? true);
    } catch (err) {
      setEntriesError(err instanceof Error ? err.message : "We couldn't load your entries — please try again.");
    } finally {
      setEntriesLoading(false);
      setLoadingMoreEntries(false);
    }
  }, []);

  const loadMyPrizes = useCallback(async (pageToLoad = 0, append = false) => {
    setPrizesError("");
    if (append) setLoadingMorePrizes(true);
    else setPrizesLoading(true);
    try {
      const pRes = await fetchMyPrizes(pageToLoad, 20);
      const items = pRes?.content ?? [];
      setPrizes(prev => (append ? [...prev, ...items] : items));
      setPrizesPage(pRes?.number ?? pageToLoad);
      setPrizesTotal(pRes?.totalElements ?? items.length);
      setPrizesLast(pRes?.last ?? true);
    } catch (err) {
      setPrizesError(err instanceof Error ? err.message : "We couldn't load your prizes — please try again.");
    } finally {
      setPrizesLoading(false);
      setLoadingMorePrizes(false);
    }
  }, []);

  const loadMyEntriesAndPrizes = useCallback(async () => {
    await Promise.all([loadMyEntries(0, false), loadMyPrizes(0, false)]);
  }, [loadMyEntries, loadMyPrizes]);

  useEffect(() => {
    if (!isPhysicalGoldUserLoggedIn()) return;
    if (activeTab === "entries") {
      void loadMyEntries(0, false);
    } else if (activeTab === "prizes") {
      void loadMyPrizes(0, false);
    }
  }, [activeTab, loadMyEntries, loadMyPrizes]);

  // Keep server availability fresh at purchase boundaries and on returning to the page.
  useEffect(() => {
    setAvailabilityConfirmed(false);
    setDetail(null);
    setDetailError("");
    setSelectedDrawId(null);
    setEligibleProducts([]);
    setProductsError(false);
    setEligibleProductsPage(0);
    setEligibleProductsLast(true);
    setEligibleProductsTotal(0);
    setFailedProductImages({});
    setShowTerms(false);
    if (!parsedCampaignId || !Number.isFinite(parsedCampaignId)) return;
    let active = true;
    let productsInitialized = false;
    let lastCurrentDrawId: number | null = null;
    setDetailLoading(true);
    const requestedDraw = Number(searchParams.get("drawId")) || null;
    const watcher = watchCampaignAvailability(parsedCampaignId, async id => {
      try {
        const [d, ep] = await Promise.all([
          fetchCampaignDetail(id),
          fetchCampaignEligibleProducts(id, 0, 50).catch(() => null),
        ]);
        if (active) {
          if (ep) {
            const isInitial = !productsInitialized;
            setProductsError(false);
            setEligibleProducts(prev => {
              const latest = ep.content ?? [];
              return isInitial ? latest : [...latest, ...prev.filter(item => !latest.some(row => row.variantId === item.variantId))];
            });
            if (isInitial) {
              setEligibleProductsPage(ep.number ?? 0);
              setEligibleProductsLast(ep.last ?? true);
            }
            setEligibleProductsTotal(ep.totalElements ?? ep.content?.length ?? 0);
            productsInitialized = true;
          } else setProductsError(true);
          setDetailError("");
        }
        return d;
      } catch (err) {
        if (active) setDetailError(err instanceof Error ? err.message : "We couldn't refresh this draw — please try again.");
        throw err;
      } finally {
        if (active) setDetailLoading(false);
      }
    }, (d, confirmed) => {
      if (!active) return;
      setAvailabilityConfirmed(confirmed);
      if (d) {
        setDetail(d);
        const prior = lastCurrentDrawId;
        const current = d.currentDrawId ?? null;
        const schedule = d.luckyDrawSchedule ?? [];
        const isDrawTerminal = (row?: DrawScheduleItem) => {
          if (!row) return true;
          const st = String(row.drawStatus ?? "").toUpperCase();
          const ph = String(row.drawPhase ?? "").toUpperCase();
          return (
            st === "COMPLETED" ||
            st === "CANCELLED" ||
            st === "BLOCKED" ||
            ph === "COMPLETED" ||
            ph === "RESULTS_PUBLISHED"
          );
        };
        const priorRow = schedule.find(row => row.drawId === prior);
        const priorDate = priorRow?.businessDate;
        const query = new URLSearchParams(window.location.search);
        // A delayed draw does not extend the buying window. PostgreSQL's
        // inclusive cutoff can parse as one millisecond short of a full day.
        const isDailyWindow = (opens: string, closes: string) => {
          const duration = Date.parse(closes) - Date.parse(opens);
          return duration === 86_400_000 || duration === 86_399_999;
        };
        const followInterval = priorDate && current && current !== prior &&
          isDrawTerminal(priorRow) &&
          schedule.some(row => row.drawId === current && (row.businessDate === priorDate ||
            isDailyWindow(row.purchaseOpensAt, row.purchaseClosesAt))) &&
          !query.has("drawId") && query.get("view") !== "draw";
        const nowRefMs = d.serverTime ? Date.parse(d.serverTime) : Date.now();
        const currentRow = schedule.find(row => row.drawId === current);
        const pendingPrior = currentRow
          ? schedule
              .filter(row => {
                if (row.drawId === currentRow.drawId) return false;
                const closesMs = Date.parse(row.purchaseClosesAt);
                const isBefore =
                  row.sequenceNumber < currentRow.sequenceNumber ||
                  (Number.isFinite(closesMs) && closesMs <= Date.parse(currentRow.purchaseOpensAt));
                return isBefore && Number.isFinite(closesMs) && closesMs <= nowRefMs && !isDrawTerminal(row);
              })
              .sort((a, b) => a.sequenceNumber - b.sequenceNumber)[0]
          : undefined;
        if (current) lastCurrentDrawId = current;
        setSelectedDrawId(previous => followInterval && previous === prior ? current
          : d.luckyDrawSchedule?.some(row => row.drawId === previous)
          ? previous : d.luckyDrawSchedule?.some(row => row.drawId === requestedDraw)
            ? requestedDraw : pendingPrior?.drawId ?? d.currentDrawId ?? d.luckyDrawSchedule?.[0]?.drawId ?? null);
      }
    });
    const refresh = () => { void watcher.refresh(); };
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      watcher.stop();
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", visible);
    };
  // Route query view changes must not restart the availability watcher.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsedCampaignId, detailRetry]);

  useEffect(() => {
    if (!parsedCampaignId || !Number.isFinite(parsedCampaignId) || !selectedDrawId) return;
    let active = true;
    fetchCampaignEligibleProducts(parsedCampaignId, 0, 50)
      .then(ep => {
        if (!active || !ep) return;
        setProductsError(false);
        setEligibleProducts(ep.content ?? []);
        setEligibleProductsPage(ep.number ?? 0);
        setEligibleProductsLast(ep.last ?? true);
        setEligibleProductsTotal(ep.totalElements ?? ep.content?.length ?? 0);
      })
      .catch(() => {
        // existing eligibleProducts remain usable if refresh fails
      });
    return () => {
      active = false;
    };
  }, [parsedCampaignId, selectedDrawId]);

  useEffect(() => {
    setMyPurchases([]);
    setMyPurchasesError("");
    if (!parsedCampaignId || !Number.isFinite(parsedCampaignId) || !selectedDrawId) {
      setMyPurchasesLoading(false);
      return;
    }
    let active = true;
    setMyPurchasesLoading(true);
    fetchMyPurchases(parsedCampaignId, selectedDrawId, 0, 20)
      .then(items => {
        if (!active) return;
        setMyPurchases(items);
        setMyPurchasesError("");
      })
      .catch(() => {
        if (active) setMyPurchasesError("We couldn't load your purchases — please try again.");
      })
      .finally(() => {
        if (active) setMyPurchasesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [parsedCampaignId, selectedDrawId, detailRetry]);

  const loadMoreEligibleProducts = async () => {
    if (!parsedCampaignId || loadingMoreProducts || eligibleProductsLast) return;
    setLoadingMoreProducts(true);
    try {
      const nextPage = eligibleProductsPage + 1;
      const ep = await fetchCampaignEligibleProducts(parsedCampaignId, nextPage, 50);
      if (campaignRef.current !== parsedCampaignId) return;
      const items = ep?.content ?? [];
      setEligibleProducts(prev => [...prev, ...items.filter(item => !prev.some(row => row.variantId === item.variantId))]);
      setEligibleProductsPage(ep?.number ?? nextPage);
      setEligibleProductsTotal(ep?.totalElements ?? eligibleProductsTotal);
      setEligibleProductsLast(ep?.last ?? true);
    } catch {
      // ignore
    } finally {
      setLoadingMoreProducts(false);
    }
  };

  // Resolve S3/API images for eligible products (fallback to fetchProductImageURLs if missing/broken)
  useEffect(() => {
    if (!eligibleProducts.length) return;
    let active = true;
    const missingIds = Array.from(
      new Set(
        eligibleProducts
          .filter(p => !productImageMap[p.productId] && resolveProductImageList(p.imageUrls).length === 0)
          .map(p => p.productId),
      ),
    );
    const immediate: Record<number, string> = {};
    for (const p of eligibleProducts) {
      const resolved = resolveProductImageList(p.imageUrls);
      if (resolved.length > 0 && !productImageMap[p.productId]) {
        immediate[p.productId] = resolved[0];
      }
    }
    if (Object.keys(immediate).length > 0) {
      setProductImageMap(prev => ({ ...prev, ...immediate }));
    }
    if (missingIds.length === 0) return;

    Promise.all(
      missingIds.map(async pid => {
        try {
          const imgSet = await fetchProductImageURLs(String(pid));
          const url = firstProductImageUrl(imgSet);
          return [pid, url || ""] as const;
        } catch {
          return [pid, ""] as const;
        }
      }),
    ).then(results => {
      if (!active) return;
      const next: Record<number, string> = {};
      for (const [pid, url] of results) {
        if (url) next[pid] = url;
      }
      if (Object.keys(next).length > 0) {
        setProductImageMap(prev => ({ ...prev, ...next }));
      }
    });
    return () => {
      active = false;
    };
  }, [eligibleProducts, productImageMap]);

  // Refresh draw results every 5 seconds, never choose or infer a winning participant client-side.
  useEffect(() => {
    setParticipation(null);
    setDrawResults(null);
    setPublicParticipants([]);
    setParticipantsTotal(0);
    setParticipantsPage(0);
    setParticipantsLast(true);
    setParticipantsError(false);
    setResultsError(false);
    if (!parsedCampaignId || !selectedDrawId) {
      setDrawLoading(false);
      return;
    }
    let active = true;
    let timer: number | undefined;
    let controller: AbortController | null = null;
    setDrawLoading(true);
    async function fetchAllPublicParticipants(
      id: number,
      drawId: number,
      signal: AbortSignal,
    ) {
      const first = await fetchPublicParticipants(id, drawId, 0, 100).catch(() => null);
      if (!first || signal.aborted) return first;
      const all: PublicParticipant[] = [...(first.content ?? [])];
      let pageIdx = first.number ?? 0;
      let isLast = Boolean(first.last);
      const seenIds = new Set(all.map(p => p.publicParticipantId));
      while (!isLast && pageIdx < 19 && !signal.aborted) {
        pageIdx += 1;
        const nextPage = await fetchPublicParticipants(id, drawId, pageIdx, 100).catch(() => null);
        if (!nextPage || signal.aborted) break;
        const items = nextPage.content ?? [];
        for (const item of items) {
          if (!seenIds.has(item.publicParticipantId)) {
            seenIds.add(item.publicParticipantId);
            all.push(item);
          }
        }
        isLast = Boolean(nextPage.last) || items.length === 0;
      }
      return {
        ...first,
        content: all,
        last: true,
        totalElements: first.totalElements ?? all.length,
      };
    }
    async function refresh() {
      const id = parsedCampaignId!;
      const drawId = selectedDrawId!;
      controller?.abort();
      controller = new AbortController();
      const signal = controller.signal;
      const [part, res, pub] = await Promise.all([
        fetchMyParticipation(id, drawId).catch(() => null),
        fetchLuckyDrawResults(id, drawId, signal).catch(() => null),
        fetchAllPublicParticipants(id, drawId, signal),
      ]);
      if (!active || signal.aborted) return;
      if (part && part.campaignId === id && part.drawId === drawId) setParticipation(part);
      if (res && res.campaignId === id && res.luckyDrawId === drawId) {
        setDrawResults(res);
        setResultsError(false);
      } else setResultsError(true);
      if (pub) {
        const next = pub.content ?? [];
        setPublicParticipants(next);
        setParticipantsPage(pub.number ?? 0);
        setParticipantsLast(Boolean(pub.last));
        setParticipantsTotal(pub.totalElements ?? next.length);
        setParticipantsError(false);
      } else setParticipantsError(true);
      setDrawLoading(false);
      const statusUpper = (res?.luckyDrawStatus ?? "").toUpperCase();
      const terminal =
        Boolean(res) &&
        (statusUpper === "BLOCKED" ||
          statusUpper === "CANCELLED" ||
          (statusUpper === "COMPLETED" && res!.winnersRemaining === 0));
      if (!terminal) {
        const phaseUpper = (res?.luckyDrawStatus ?? part?.drawPhase ?? "").toUpperCase();
        const latestDetail = detailRef.current;
        const scheduledAt =
          latestDetail?.luckyDrawSchedule?.find(d => d.drawId === selectedDrawId)?.scheduledDrawAt ||
          latestDetail?.currentScheduledDrawAt;
        const drawAtMs = scheduledAt ? Date.parse(scheduledAt) : NaN;
        const isDrawDue = Number.isFinite(drawAtMs) && Date.now() >= drawAtMs;
        const awaiting =
          requestedView === "draw" ||
          isDrawDue ||
          ["DRAWING", "DRAW_PENDING", "FINALIZING", "FROZEN", "AWAITING_RESULTS"].includes(phaseUpper);
        const delayMs = awaiting
          ? 1500
          : Number.isFinite(drawAtMs) && drawAtMs > Date.now()
            ? Math.min(Math.max(250, drawAtMs - Date.now()), 15000)
            : 15000;
        timer = window.setTimeout(() => void refresh(), delayMs);
      }
    }
    void refresh();
    return () => { active = false; if (timer !== undefined) window.clearTimeout(timer); controller?.abort(); };
  }, [parsedCampaignId, selectedDrawId, drawRefresh, requestedView]);

  const loadMoreParticipants = async () => {
    if (!parsedCampaignId || !selectedDrawId || loadingMoreParticipants || participantsLast) return;
    setLoadingMoreParticipants(true);
    try {
      const nextPage = participantsPage + 1;
      const pub = await fetchPublicParticipants(parsedCampaignId, selectedDrawId, nextPage, 20);
      if (campaignRef.current !== parsedCampaignId || drawRef.current !== selectedDrawId) return;
      const items = pub?.content ?? [];
      setPublicParticipants(prev => [...prev, ...items.filter(item => !prev.some(row => row.publicParticipantId === item.publicParticipantId))]);
      setParticipantsPage(pub?.number ?? nextPage);
      setParticipantsTotal(pub?.totalElements ?? participantsTotal);
      setParticipantsLast(pub?.last ?? true);
    } catch {
      // ignore
    } finally {
      setLoadingMoreParticipants(false);
    }
  };

  // Fixed Campaign Buy Flow: validate -> AddItemToCart -> refreshCart -> set explicit campaign checkout context -> open cart
  async function handleCampaignBuy(product: EligibleProduct) {
    if (!detail) return;
    if (pendingPriorDraw) {
      setToast({
        message: `Draw #${pendingPriorDraw.sequenceNumber} has not completed yet — purchases open once its winner is announced.`,
        type: "error",
      });
      return;
    }
    if (!availabilityConfirmed || !product.purchasable || product.campaignEligible === false || detail.participationAvailability !== "OPEN" || selectedDrawId !== detail.currentDrawId) {
      setToast({
        message: "This item isn't part of this draw right now.",
        type: "error",
      });
      return;
    }
    const userId = GET_USER_ID();
    if (!userId) {
      setToast({ message: "Please sign in to join the draw. ✨", type: "error" });
      return;
    }

    setBuyingVariantId(product.variantId);
    try {
      const fresh = await confirmCampaignAvailability(detail.campaignId, fetchCampaignDetail);
      if (fresh.currentDrawId !== selectedDrawId) throw new Error("Today's draw just updated — please refresh to see the latest. ✨");
      await AddItemToCart({
        userId,
        productId: product.productId,
        productVariantId: product.variantId,
        quantity: 1,
      });
      await refreshCart();
      physicalEvent('add_to_cart', [{
        item_id: String(product.productId), item_name: product.productName, item_category: 'physical_gold',
        item_category2: product.metalCode, item_variant: product.purityCode + ' ' + product.weightGrams + 'g',
        variant_id: String(product.variantId), metal: product.metalCode.toLowerCase(),
        weight_grams: product.weightGrams, purity: product.purityCode, price: product.price, quantity: 1
      }], { campaign_id: detail.campaignId });
      physicalEvent('campaign_checkout_started', [], { campaign_id: detail.campaignId });

      const eligibleMetalsByVariant: Record<number, string> = {};
      for (const ep of eligibleProducts) {
        eligibleMetalsByVariant[ep.variantId] = ep.metalCode;
      }

      setCampaignCheckoutContext({
        userId,
        campaignId: detail.campaignId,
        campaignName: detail.name,
        eligibleVariantIds: eligibleProducts.map(ep => ep.variantId),
        eligibleMetalsByVariant,
        minimumWeightGrams: detail.minimumWeightGrams,
      });

      navigate("/physical-gold/cart");
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : "Couldn't add this to your cart — please try again.",
        type: "error",
      });
    } finally {
      setBuyingVariantId(null);
    }
  }

  const selectedScheduleRow: DrawScheduleItem | undefined = useMemo(
    () => detail?.luckyDrawSchedule?.find(d => d.drawId === selectedDrawId),
    [detail, selectedDrawId],
  );

  const now = useServerClock(
    detail?.serverTime ?? (campaigns.length === 1 ? campaigns[0].serverTime : undefined),
  );
  const pendingPriorDraw = useMemo(() => {
    const schedule = detail?.luckyDrawSchedule ?? [];
    if (!selectedScheduleRow || schedule.length === 0) return null;
    return (
      schedule
        .filter((row) => {
          if (row.drawId === selectedScheduleRow.drawId) return false;
          const st = String(row.drawStatus ?? "").toUpperCase();
          const ph = String(row.drawPhase ?? "").toUpperCase();
          const terminal =
            st === "COMPLETED" ||
            st === "CANCELLED" ||
            st === "BLOCKED" ||
            ph === "COMPLETED" ||
            ph === "RESULTS_PUBLISHED";
          if (terminal) return false;
          const closesMs = Date.parse(row.purchaseClosesAt);
          const isBefore =
            row.sequenceNumber < selectedScheduleRow.sequenceNumber ||
            (Number.isFinite(closesMs) && closesMs <= Date.parse(selectedScheduleRow.purchaseOpensAt));
          return isBefore && Number.isFinite(closesMs) && closesMs <= now;
        })
        .sort((a, b) => a.sequenceNumber - b.sequenceNumber)[0] ?? null
    );
  }, [detail?.luckyDrawSchedule, selectedScheduleRow, now]);
  const stage = detail ? selectedDrawStage(detail, selectedScheduleRow, now) : "UPCOMING";
  const isOpen = !!detail && availabilityConfirmed && !pendingPriorDraw && stage === "ACTIVE"
    && detail.participationAvailability === "OPEN" && selectedDrawId === detail.currentDrawId;
  const routeView = requestedView;
  const isDrawView = routeView === "draw" || (routeView !== "details" && (stage === "AWAITING_RESULTS" || stage === "COMPLETED"));
  const participationForDraw = participation?.drawId === selectedDrawId && participation?.campaignId === parsedCampaignId ? participation : null;
  const purchaseCloseAt = selectedScheduleRow?.purchaseClosesAt || detail?.purchaseEndsAt;
  const purchaseWindowClosed = Boolean(purchaseCloseAt && Number.isFinite(Date.parse(purchaseCloseAt)) && now >= Date.parse(purchaseCloseAt));
  const safeResults = drawResults?.luckyDrawId === selectedDrawId && drawResults?.campaignId === parsedCampaignId ? drawResults : null;
  const rewards = detail && (detail.rewardDrawId == null || detail.rewardDrawId === selectedDrawId) ? detail.rankRewards ?? [] : [];
  const banners = useMemo(() => detail?.banners?.length ? [...detail.banners].sort((a, b) => a.displayOrder - b.displayOrder) : detail?.primaryBanner ? [detail.primaryBanner] : [], [detail]);
  useEffect(() => {
    if (window.location.hash !== "#qualifying-products" || !detail || isDrawView) return;
    const timer = window.setTimeout(() => {
      document.getElementById("qualifying-products")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [detail, isDrawView, eligibleProducts.length]);

  const prevStageRef = useRef<CustomerStage | null>(null);
  useEffect(() => {
    const prev = prevStageRef.current;
    prevStageRef.current = stage;
    if (
      !isDrawView &&
      (prev === "ACTIVE" || prev === "UPCOMING") &&
      (stage === "AWAITING_RESULTS" || stage === "COMPLETED")
    ) {
      window.setTimeout(() => {
        document.getElementById("inline-draw-experience")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    }
  }, [stage, isDrawView]);

  const changeView = (view: "details" | "draw") => {
    const next = new URLSearchParams(searchParams);
    next.set("view", view);
    if (selectedDrawId) next.set("drawId", String(selectedDrawId));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const openCampaign = (c: CampaignSummary) => {
    physicalEvent('select_promotion', [], { promotion_id: 'campaign_' + c.campaignId, promotion_name: c.name, creative_slot: 'campaign_list' });
    const customerStage = campaignCustomerStage(c);
    const targetUrl = `/physical-gold/campaigns/${c.campaignId}?view=${customerStage === "ACTIVE" || customerStage === "UPCOMING" ? "details" : "draw"}`;
    if (!isPhysicalGoldUserLoggedIn()) {
      redirectToLogin(targetUrl);
      return;
    }
    navigate(targetUrl);
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  const selectDraw = (drawId: number, view?: "details" | "draw") => {
    setWinnerRevealed(false);
    setParticipation(null);
    setDrawResults(null);
    setPublicParticipants([]);
    setParticipantsTotal(0);
    setResultsError(false);
    setParticipantsError(false);
    setDrawLoading(true);
    setSelectedDrawId(drawId);
    const params = new URLSearchParams(searchParams);
    params.set("drawId", String(drawId));
    if (view) params.set("view", view);
    setSearchParams(params, { replace: true });
  };
  const loadMore = (fn: () => void, loading: boolean, text: string) => (
    <div className="og-loadmore"><button type="button" className="og-button og-outline" onClick={fn} disabled={loading}>{loading && <Loader2 size={16} className="animate-spin" />}{text}</button></div>
  );
  const backToRewards = () => { setActiveTab("campaigns"); navigate("/physical-gold/campaigns"); };
  const drawAt = selectedScheduleRow?.scheduledDrawAt || detail?.currentScheduledDrawAt;
  const opensAt = selectedScheduleRow?.purchaseOpensAt || detail?.purchaseStartsAt;
  const closesAt = selectedScheduleRow?.purchaseClosesAt || detail?.purchaseEndsAt;
  const rollingDay = Boolean(drawAt && opensAt && Date.parse(drawAt) - Date.parse(opensAt) === 86_400_000);
  const effectiveOpen = rollingDay && detail?.purchaseStartsAt && opensAt &&
    Date.parse(detail.purchaseStartsAt) > Date.parse(opensAt) ? detail.purchaseStartsAt : opensAt;
  const shopProducts = () => document.getElementById("qualifying-products")?.scrollIntoView({ behavior: "smooth", block: "start" });

  const openWinnerFromParticipant = (p: PublicParticipant) => {
    const published = detail && selectedDrawId
      ? publishedWinners(safeResults, detail.campaignId, selectedDrawId)
      : [];
    const matched =
      published.find((w) => w.maskedWinnerName === p.maskedName) ??
      published.find((w) => String(w.publicWinnerId).includes(String(p.publicParticipantId))) ??
      (published.length === 1 ? published[0] : undefined);
    setIdentifiedWinner(buildIdentifiedWinner(matched, p, rewards));
  };

  const renderParticipantCard = (p: PublicParticipant, key: string, extraClass = "") => {
    const isWinner = winnerRevealed && (p.participationStatus || "").toUpperCase() === "WINNER";
    if (isWinner) {
      return (
        <button
          type="button"
          key={key}
          className={`og-person og-person-winner ${extraClass}`}
          onClick={() => openWinnerFromParticipant(p)}
          aria-label={`View winner details for ${p.maskedName}`}
        >
          <span className="og-winner-avatar-wrap" aria-hidden="true">
            <span className="og-winner-crown-badge"><Crown size={11} strokeWidth={2.4} /></span>
            <Avatar name={p.maskedName} />
          </span>
          <div className="og-person-text">
            <strong>{p.maskedName}</strong>
            <small>Entry #{p.publicParticipantId} · Tap to view</small>
          </div>
          <span className="og-winner-pill-inline">
            <Crown size={11} /> WINNER
          </span>
        </button>
      );
    }
    return (
      <div className={`og-person ${extraClass}`} key={key}>
        <Avatar name={p.maskedName} />
        <div className="og-person-text">
          <strong>{p.maskedName}</strong>
          <small>Entry #{p.publicParticipantId}</small>
        </div>
        <StatusBadge status={!winnerRevealed && (p.participationStatus || "").toUpperCase() === "WINNER" ? "QUALIFIED" : p.participationStatus} />
      </div>
    );
  };

  const participantsPanel = <section id="verified-participants-panel" className="og-panel og-participant-panel" aria-label="Public verified participants">
    <div className="og-section-head">
      <h2><Users size={20} /> Verified Participants{!participantsError && !drawLoading ? ` (${participantsTotal})` : ""}</h2>
    </div>
    {drawLoading ? <LoadingState text="Loading participants…" /> : participantsError && publicParticipants.length === 0 ?
      <EmptyState text="We couldn't load the verified players — please try again." onRetry={() => setDrawRefresh(v => v + 1)} /> : publicParticipants.length === 0 ?
      <div className="og-empty-inline">No public participants are available for this draw yet.</div> :
      <>
        <div className="og-participants">
          {publicParticipants.map(p => renderParticipantCard(p, String(p.publicParticipantId)))}
        </div>
        {!participantsLast && loadMore(() => void loadMoreParticipants(), loadingMoreParticipants, "Load More Participants")}
      </>}
  </section>;

  const drawSelector = detail && detail.luckyDrawSchedule?.length > 1 && (
    <div className="og-panel og-draw-selector">
      <div className="og-section-head"><h2><Calendar size={18}/> Draw Schedule</h2><span className="og-muted">Select a draw</span></div>
      <div className="og-draw-tabs">{detail.luckyDrawSchedule.map(row => {
        const rowStage = selectedDrawStage(detail, row, now);
        return (
          <button type="button" key={row.drawId} aria-pressed={row.drawId === selectedDrawId} className={`og-draw-tab ${row.drawId === selectedDrawId ? "selected" : ""}`} onClick={() => selectDraw(row.drawId, rowStage === "ACTIVE" || rowStage === "UPCOMING" ? "details" : "draw")}>
            <span>Draw {row.sequenceNumber} - {fmtDateTime(row.scheduledDrawAt)}</span><StagePill stage={rowStage} />
          </button>
        );
      })}</div>
    </div>
  );

  return (
    <div className="og-rewards">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <main className="og-container">
        {!(isDrawView && detail) && (
          <div className="og-page-title">
            <div className="og-heading-block">
              <button type="button" className="og-back" onClick={parsedCampaignId ? backToRewards : () => navigate("/physical-gold")} aria-label={parsedCampaignId ? "Back to campaigns" : "Back to shop"}><ArrowLeft size={20} /></button>
              <div><h1>{parsedCampaignId ? (detail?.name || (isDrawView ? "Lucky Draw" : "Campaign Details")) : activeTab === "entries" ? "My Participations" : activeTab === "prizes" ? "My Prizes" : "OxyGold Rewards"}</h1>
              <p>{parsedCampaignId ? (isDrawView ? "Lucky Draw" : "Campaign Details") : activeTab === "entries" ? "See every draw you've entered and how it went. 🎟️" : activeTab === "prizes" ? "Claim your winnings and follow your prize all the way home. 🎁" : "Shop, join the draw, and discover what you've won! 🪙"}</p></div>
            </div>
            {!parsedCampaignId && <nav className="og-account-nav" aria-label="Rewards navigation">
              {([{ id:"campaigns", label:"Campaigns", icon:Trophy }, { id:"entries", label:"My Participations", icon:Ticket }, { id:"prizes", label:"My Prizes", icon:Gift }] as const).map(tab => <button type="button" key={tab.id} aria-pressed={activeTab === tab.id} className={activeTab === tab.id ? "selected" : ""} onClick={() => selectTab(tab.id)}><tab.icon size={17}/>{tab.label}</button>)}
            </nav>}
          </div>
        )}

        {parsedCampaignId ? detailLoading && !detail ? <LoadingState text="Loading your lucky draw..." /> : !detail ? <EmptyState text={detailError || "This lucky draw isn't available right now — try another one! ✨"} onRetry={() => setDetailRetry(v => v + 1)} /> : (
          <div className="og-detail-flow">
            {detailError && <div className="og-notice"><AlertCircle size={17}/>{detailError} <button type="button" className="og-text-action" onClick={() => setDetailRetry(v => v + 1)}>Retry</button></div>}
            {isTestUser && String(detail.campaignMode ?? "").trim().toUpperCase() === "LIVE" && (
              <div
                className="og-notice"
                role="alert"
                style={{ background: "#fef3c7", borderColor: "#f59e0b", color: "#92400e" }}
              >
                <AlertCircle size={18} />
                <span>
                  <strong>Live Campaign Alert:</strong> You are viewing a <strong>LIVE</strong> campaign as a test user. Purchases and entries here apply to the live campaign.
                </span>
              </div>
            )}
            {drawSelector}
            {isDrawView ? (
              <>
                <section className="og-draw-prize-header" aria-label="Lucky draw prize overview">
                  <div className="og-draw-prize-showcase">
                    <button
                      type="button"
                      className="og-back og-draw-header-back"
                      onClick={backToRewards}
                      aria-label="Back to campaigns"
                    >
                      <ArrowLeft size={19} />
                    </button>
                    <div className="og-draw-prize-thumb">
                      <SafeImage
                        src={rewards[0] ? rewardImage(rewards[0]) : undefined}
                        alt={rewards[0]?.productName || detail.name}
                        fallback={<Trophy size={24} />}
                      />
                    </div>
                    <div className="og-draw-prize-copy">
                      <span className="og-draw-prize-eyebrow">
                        <Crown size={12} /> {detail.name} · {rewards[0] ? `Rank #${rewards[0].rank} Grand Prize` : "Lucky Draw"}
                      </span>
                      <h1>{rewards[0]?.productName || detail.name}</h1>
                      <p>{rewards[0] ? rewardInfo(rewards[0]) : "Lucky Draw"}</p>
                    </div>
                  </div>
                  <div className="og-draw-header-status">
                    <StagePill stage={stage} label={stage === campaignCustomerStage(detail) ? detail.customerStageLabel : undefined}/>
                  </div>
                  <div className="og-draw-hero-meta">
                    <div>
                      <span><Users size={13}/> Verified Participants</span>
                      <strong>{drawLoading ? "—" : (safeResults?.totalEligibleEntries ?? participantsTotal)}</strong>
                    </div>
                    <div>
                      <span><Trophy size={13}/> Draw Time (IST)</span>
                      <strong>{fmtDateTime(drawAt)}</strong>
                    </div>
                  </div>
                </section>
                {selectedScheduleRow || selectedDrawId ? <DrawExperience key={`${detail.campaignId}:${selectedDrawId}`} campaign={detail} row={selectedScheduleRow} drawId={selectedDrawId} stage={stage} now={now} rewards={rewards} results={safeResults} participants={publicParticipants} participantsTotal={participantsTotal} resultsError={resultsError} loading={drawLoading} onRefresh={() => setDrawRefresh(v => v + 1)} onIdentifyWinner={(info) => setIdentifiedWinner(info)} onSelectDraw={selectDraw} onExploreCampaigns={backToRewards} onRevealChange={setWinnerRevealed} /> :
                  <section className="og-panel og-empty"><div className="og-empty-icon"><Trophy size={28}/></div><h2>{stage === "COMPLETED" ? "Campaign Completed" : "Lucky Draw Schedule"}</h2><p>{detail.availabilityMessage || "No draw scheduled just yet — check back soon! 🎁"}</p></section>}
                {participantsPanel}
                {rewards.length > 0 && (
                  <RewardPanel
                    rewards={rewards}
                    onPreviewImage={(src, alt) => setPreviewProductImage({ src, alt })}
                  />
                )}
                <div className="og-footer-actions">
                  <button type="button" className="og-button og-outline" onClick={() => changeView("details")}>View Campaign Details <ArrowRight size={16}/></button>
                  {stage === "COMPLETED" && <button type="button" className="og-button og-gold" onClick={() => {setActiveTab("prizes"); navigate("/physical-gold/campaigns");}}>My Prizes <Gift size={16}/></button>}
                </div>
              </>
            ) : (
              <>
                <CampaignHeroCard
                  campaign={detail}
                  banners={banners}
                  stage={stage}
                  opensAt={effectiveOpen}
                  closesAt={closesAt}
                  drawAt={drawAt}
                  drawLabel={
                    selectedScheduleRow?.sequenceNumber
                      ? `Draw #${selectedScheduleRow.sequenceNumber} Starts In`
                      : "Draw Starts In"
                  }
                  now={now}
                  chips={[
                    ...(String(detail.campaignMode ?? "").trim().toUpperCase() === "LIVE"
                      ? ["Live"]
                      : isTestUser && String(detail.campaignMode ?? "").trim().toUpperCase() === "TEST"
                        ? ["Test"]
                        : []),
                    ...(detail.minimumWeightGrams ? [`Min ${detail.minimumWeightGrams}g`] : []),
                    ...((selectedScheduleRow?.configuredWinnerCount ?? detail.configuredWinnerCount)
                      ? [`${selectedScheduleRow?.configuredWinnerCount ?? detail.configuredWinnerCount} ${(selectedScheduleRow?.configuredWinnerCount ?? detail.configuredWinnerCount) === 1 ? "Winner" : "Winners"}`]
                      : []),
                    ...(detail.prizeCollectionMethods?.selfPickup ? ["Bonus Pickup Gift"] : []),
                    ...(participantsTotal > 0
                      ? [`${participantsTotal} ${participantsTotal === 1 ? "Participant" : "Participants"}`]
                      : []),
                  ]}
                  onChipClick={() =>
                    document.getElementById("verified-participants-panel")?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    })
                  }
                  ctaLabel={
                    pendingPriorDraw
                      ? `View Draw #${pendingPriorDraw.sequenceNumber} & Winner`
                      : stage === "UPCOMING"
                        ? "Purchases Not Open"
                        : stage === "ACTIVE"
                          ? isOpen
                            ? "Shop Eligible Products"
                            : "Verifying Purchase Availability"
                          : stage === "COMPLETED"
                            ? "View Winners"
                            : "View Draw Details"
                  }
                  ctaDisabled={!pendingPriorDraw && (stage === "ACTIVE" || stage === "UPCOMING") && !isOpen}
                  showCtaArrow={pendingPriorDraw ? true : stage === "ACTIVE" ? isOpen : stage !== "UPCOMING"}
                  onCtaClick={
                    pendingPriorDraw
                      ? () => selectDraw(pendingPriorDraw.drawId, "draw")
                      : stage === "ACTIVE" || stage === "UPCOMING"
                        ? shopProducts
                        : () => {
                            const el = document.getElementById("inline-draw-experience");
                            if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                            else changeView("draw");
                          }
                  }
                />
                {pendingPriorDraw && (
                  <div className="og-notice flex flex-wrap items-center justify-between gap-3 border-amber-400 bg-amber-50 text-amber-950" role="alert">
                    <div className="flex items-center gap-2">
                      <Clock size={18} className="shrink-0 text-amber-700" />
                      <span>
                        <strong>Draw #{pendingPriorDraw.sequenceNumber} is still in progress:</strong>{" "}
                        Purchases for Draw #{selectedScheduleRow?.sequenceNumber ?? ""} are paused until Draw #{pendingPriorDraw.sequenceNumber} completes and announces its winner.
                      </span>
                    </div>
                    <button
                      type="button"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#26124A] px-3 py-1.5 text-xs font-bold text-[#FDE047] transition hover:bg-[#341862] cursor-pointer"
                      onClick={() => selectDraw(pendingPriorDraw.drawId, "draw")}
                    >
                      Open Draw #{pendingPriorDraw.sequenceNumber} Wheel <ArrowRight size={13} />
                    </button>
                  </div>
                )}
                {/* Draw Process & Time strip */}
                <section className="og-panel mb-3" aria-label="Draw process and schedule">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#1F1709]">
                      <Clock size={16} className="text-[#8B6914]" />
                      Draw #{selectedScheduleRow?.sequenceNumber ?? 1} Process &amp; Time
                    </h2>
                    {drawAt && Number.isFinite(Date.parse(drawAt)) && Date.parse(drawAt) > now && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37] bg-gradient-to-r from-[#26124A] to-[#3B1B70] px-3 py-1 text-xs font-bold text-[#FDE047]">
                        <Clock size={12} />
                        {(() => {
                          const t = countdownParts(drawAt, now);
                          if (!t) return null;
                          const pad = (n: number) => String(n).padStart(2, "0");
                          return `Draw Starts In ${t.days > 0 ? `${t.days}d ` : ""}${pad(t.hours)}h ${pad(t.minutes)}m ${pad(t.seconds)}s`;
                        })()}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className={`rounded-xl border p-3 ${stage === "ACTIVE" && isOpen ? "border-emerald-300 bg-emerald-50/70" : "border-[#E6D4A1] bg-[#FFFDF7]"}`}>
                      <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#7A6538]">
                        <span>1. Purchase Window</span>
                        <span>{stage === "UPCOMING" ? "Upcoming" : stage === "ACTIVE" ? (isOpen ? "Open" : "Paused") : "Closed"}</span>
                      </div>
                      <p className="mt-1 text-xs font-bold text-[#1F1709]">
                        {fmtDateTime(effectiveOpen)} → {fmtDateTime(closesAt)}
                      </p>
                    </div>
                    <div className={`rounded-xl border p-3 ${stage === "AWAITING_RESULTS" ? "border-[#D4AF37] bg-[#FEF8E6]" : "border-[#E6D4A1] bg-[#FFFDF7]"}`}>
                      <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#7A6538]">
                        <span>2. Lucky Draw Time</span>
                        <span>{stage === "AWAITING_RESULTS" ? "Drawing Now" : stage === "COMPLETED" ? "Done" : "Scheduled"}</span>
                      </div>
                      <p className="mt-1 text-xs font-bold text-[#1F1709]">
                        {fmtDateTime(drawAt)} (IST)
                      </p>
                    </div>
                    <div className={`rounded-xl border p-3 ${stage === "COMPLETED" ? "border-emerald-300 bg-emerald-50/70" : "border-[#E6D4A1] bg-[#FFFDF7]"}`}>
                      <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#7A6538]">
                        <span>3. Wheel &amp; Winner</span>
                        <span>{stage === "COMPLETED" ? "Announced" : stage === "AWAITING_RESULTS" ? "Awaiting" : "Pending"}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => changeView("draw")}
                        className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#6B4C00] underline-offset-2 hover:underline cursor-pointer"
                      >
                        View Draw &amp; Wheel <ArrowRight size={12} />
                      </button>
                    </div>
                  </div>
                </section>
                {(stage === "AWAITING_RESULTS" || stage === "COMPLETED") && (selectedScheduleRow || selectedDrawId) && (
                  <div id="inline-draw-experience">
                    <DrawExperience
                      key={`inline-${detail.campaignId}:${selectedDrawId}`}
                      campaign={detail}
                      row={selectedScheduleRow}
                      drawId={selectedDrawId}
                      stage={stage}
                      now={now}
                      rewards={rewards}
                      results={safeResults}
                      participants={publicParticipants}
                      participantsTotal={participantsTotal}
                      resultsError={resultsError}
                      loading={drawLoading}
                      onRefresh={() => setDrawRefresh(v => v + 1)}
                      onIdentifyWinner={(info) => setIdentifiedWinner(info)}
                      onSelectDraw={selectDraw}
                      onExploreCampaigns={backToRewards}
                      onRevealChange={setWinnerRevealed}
                    />
                  </div>
                )}
                <div className="og-facts">
                  <Fact icon={<Calendar size={21}/>} label={rollingDay && effectiveOpen === opensAt ? "24-hour buying window" : "Purchase Period"}><strong>{fmtDateTime(effectiveOpen)}</strong><small>{rollingDay ? 'until draw at ' : 'to '}{fmtDateTime(rollingDay ? drawAt : closesAt)}</small></Fact>
                  <Fact icon={<ShoppingBag size={21}/>} label="Minimum Purchase"><strong>{detail.minimumWeightGrams} grams</strong><small>{detail.eligibilityMode === "CUMULATIVE" ? "Cumulative" : detail.eligibilityMode === "SINGLE_ORDER" ? "Single order" : detail.eligibilityMode}</small></Fact>
                  <Fact icon={<Trophy size={21}/>} label="Lucky Winners"><strong>{selectedScheduleRow?.configuredWinnerCount ?? detail.configuredWinnerCount} {(selectedScheduleRow?.configuredWinnerCount ?? detail.configuredWinnerCount) === 1 ? "Winner" : "Winners"}</strong></Fact>
                  <Fact icon={<Clock size={21}/>} label="Scheduled Draw"><strong>{fmtDateTime(drawAt)}</strong><small>Indian Standard Time</small></Fact>
                </div>
                {(detail.description || detail.sponsorName || detail.sponsorDetails) && <div className="og-campaign-description">{detail.description && <p>{stripMarkdown(detail.description)}</p>}{detail.sponsorName && <span>Sponsored by <strong>{detail.sponsorName}</strong></span>}{detail.sponsorDetails && <p>{stripMarkdown(detail.sponsorDetails)}</p>}</div>}
                {detail.availabilityMessage && <div className={`og-notice ${isOpen ? "positive" : ""}`}><Info size={18}/><span>{detail.availabilityMessage}</span></div>}
                {/* Rules & how-it-works surfaced at the top so buyers read them before purchasing. */}
                <HowToParticipatePanel minimumWeightGrams={detail.minimumWeightGrams} />
                {detail.termsAndConditions && <section className="og-panel og-terms"><button className="og-terms-toggle" type="button" aria-expanded={showTerms} onClick={() => setShowTerms(v => !v)}><span><ShieldCheck size={20}/> Terms &amp; Conditions</span>{showTerms ? <ChevronUp size={18}/> : <ChevronDown size={18}/>}</button>{showTerms && <p>{stripMarkdown(detail.termsAndConditions)}</p>}</section>}
                <EligibleProductsSection
                  eligibleProducts={eligibleProducts}
                  eligibleProductsTotal={eligibleProductsTotal}
                  eligibleProductsLast={eligibleProductsLast}
                  productsError={productsError}
                  loadingMoreProducts={loadingMoreProducts}
                  isOpen={isOpen}
                  allowTestProducts={isTestSessionEnabled() || isTestUser}
                  buyingVariantId={buyingVariantId}
                  productImageMap={productImageMap}
                  failedProductImages={failedProductImages}
                  setFailedProductImages={setFailedProductImages}
                  setProductImageMap={setProductImageMap}
                  onBuy={handleCampaignBuy}
                  onNavigate={id => navigate(`/physical-gold/product/${id}`)}
                  onLoadMore={() => void loadMoreEligibleProducts()}
                  onRetry={() => setDetailRetry(v => v + 1)}
                />
                {stage === "COMPLETED" || stage === "AWAITING_RESULTS" ? (
                  <>
                    <RewardPanel
                      rewards={rewards}
                      onPreviewImage={(src, alt) => setPreviewProductImage({ src, alt })}
                    />
                    <MyPurchasesPanel purchases={myPurchases} loading={myPurchasesLoading} error={myPurchasesError} />
                  </>
                ) : (
                  <>
                    <div className="og-detail-two-col">
                      <ProgressPanel participation={participationForDraw} minimum={detail.minimumWeightGrams} drawLoading={drawLoading} purchaseWindowClosed={purchaseWindowClosed}/>
                      <RewardPanel
                        rewards={rewards}
                        onPreviewImage={(src, alt) => setPreviewProductImage({ src, alt })}
                      />
                    </div>
                    <MyPurchasesPanel purchases={myPurchases} loading={myPurchasesLoading} error={myPurchasesError} />
                  </>
                )}
                {participantsPanel}
              </>
            )}
          </div>
        ) : activeTab === "campaigns" ? (
          <>
            <CampaignTermsAndFaq
              leftSlot={
                <div className="og-filters" role="group" aria-label="Campaign filters">
                  {CAMPAIGN_FILTERS.map(item => (
                    <button
                      type="button"
                      key={item.value}
                      aria-pressed={filter === item.value}
                      className={filter === item.value ? "selected" : ""}
                      onClick={() => setFilter(item.value)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              }
            >
            {listLoading ? <div className="og-card-grid" aria-label="Loading campaigns">{[1,2,3].map(i => <div key={i} className="og-skeleton"><div/><div/><div/></div>)}</div> :
              listError && campaigns.length === 0 ? <EmptyState text={listError} onRetry={() => void loadCampaignList(0, false)} /> :
              campaigns.length === 0 ? <section className="og-panel og-empty"><div className="og-empty-icon"><Trophy size={27}/></div><h2>No {CAMPAIGN_FILTERS.find(f => f.value === filter)?.label.toLowerCase()} campaigns</h2><p>Check another campaign status for available rewards.</p><button type="button" className="og-button og-outline" onClick={() => void loadCampaignList(0, false)}><RefreshCw size={16}/> Refresh</button></section> : <>
              <div className="og-list-caption"><span>{campaigns.length} of {campaignsTotal} campaigns</span><span>All times in IST</span></div>
              {campaigns.length === 1 ? (() => {
                const c = campaigns[0];
                const cstage = campaignCustomerStage(c);
                const pres = STAGE_PRESENTATION[cstage];
                return (
                  <CampaignHeroCard
                    campaign={c}
                    banners={c.primaryBanner ? [c.primaryBanner] : []}
                    stage={cstage}
                    opensAt={c.purchaseStartsAt}
                    closesAt={c.purchaseEndsAt}
                    now={now}
                    ctaLabel={pres.action}
                    onCtaClick={() => openCampaign(c)}
                    onBannerClick={() => openCampaign(c)}
                  />
                );
              })() : (
              <div className="og-card-grid">{campaigns.map(c => {
                const cstage = campaignCustomerStage(c);
                const pres = STAGE_PRESENTATION[cstage];
                return <article className="og-campaign-card" key={c.campaignId} onClick={() => openCampaign(c)} role="button" tabIndex={0} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openCampaign(c); } }}>
                  <CampaignArtwork src={c.primaryBanner?.url} alt={c.primaryBanner?.altText || c.name} title={c.name} sponsor={c.sponsorName} type={c.campaignType} />
                  <div className="og-card-body"><div className="og-card-status"><StagePill stage={cstage} label={c.customerStageLabel}/><span className="og-type">{c.campaignType}</span>{String(c.campaignMode ?? "").trim().toUpperCase() === "LIVE" ? <span className="og-type" style={{ background: "#e6f6ec", color: "#166534", borderColor: "#c1dfd3" }}>Live</span> : isTestUser && String(c.campaignMode ?? "").trim().toUpperCase() === "TEST" ? <span className="og-type" style={{ background: "#fef3c7", color: "#92400e", borderColor: "#fde68a" }}>Test</span> : null}</div><h2>{c.name}</h2>
                    {c.description && <p className="og-card-description">{stripMarkdown(c.description)}</p>}
                    {c.availabilityMessage && <p className="og-card-availability">{c.availabilityMessage}</p>}
                    <div className="og-card-date"><Calendar size={16}/><span>{cstage === "UPCOMING" ? "Opens" : cstage === "ACTIVE" ? "Closes" : "Purchase closed"}: {fmtDateTime(cstage === "UPCOMING" ? c.purchaseStartsAt : c.purchaseEndsAt)}</span></div>
                    <div className={`og-button ${cstage === "ACTIVE" ? "og-gold" : "og-outline"}`}>{pres.action}<ArrowRight size={17}/></div>
                  </div>
                </article>;
              })}</div>
              )}
              {listError && <div className="og-notice"><AlertCircle size={17}/>{listError}</div>}
              {!campaignsLast && loadMore(() => void loadCampaignList(campaignPage + 1, true), loadingMoreCampaigns, "Load More Campaigns")}
            </>}
            </CampaignTermsAndFaq>
          </>
        ) : activeTab === "entries" ? (
          entriesLoading ? <LoadingState text="Loading your draw entries..."/> : entriesError && entries.length === 0 ? <EmptyState text={entriesError} onRetry={() => void loadMyEntries(0, false)}/> : entries.length === 0 ? <section className="og-panel og-empty"><div className="og-empty-icon"><Ticket size={27}/></div><h2>No campaign entries yet</h2><p>Qualifying purchases and their verified entry codes will appear here.</p><button type="button" className="og-button og-gold" onClick={() => setActiveTab("campaigns")}>Explore Campaigns <ArrowRight size={16}/></button></section> : <>
            <div className="og-list-caption">Showing {entries.length} of {entriesTotal} entries</div><div className="og-history-grid">{entries.map(e => (
              <article className="og-panel og-history-card" key={`${e.campaignId}-${e.drawId}-${e.entryCode}`}>
                <div className="og-history-head"><div className="og-history-image"><SafeImage src={e.banner?.url} alt={e.campaignName} fallback={<Ticket size={24}/>}/></div><div><h2>{e.campaignName}</h2><p>Draw: {fmtDate(e.drawDate)}</p></div><StatusBadge status={e.participationResult || e.drawStatus}/></div>
                <div className="og-entry-code"><span>Entry Code</span><strong>{e.entryCode || "-"}</strong><small>{fmtDateTime(e.entryCreatedAt)}</small></div>
                {e.winningRank != null && <div className="og-notice positive"><Trophy size={16}/> Won Rank #{e.winningRank}</div>}
                {e.publishedReward && <div className="og-reward-inline"><SafeImage src={rewardImage(e.publishedReward)} alt={e.publishedReward.productName} fallback={<Gift size={22}/>}/><div><strong>{e.publishedReward.productName}</strong><small>{rewardInfo(e.publishedReward)}</small></div></div>}
                <button type="button" className="og-button og-outline" onClick={() => navigate(`/physical-gold/campaigns/${e.campaignId}?drawId=${e.drawId}&view=draw`)}>View Draw Details <ArrowRight size={16}/></button>
              </article>
            ))}</div>{entriesError && <div className="og-notice"><AlertCircle size={16}/>{entriesError}</div>}{!entriesLast && loadMore(() => void loadMyEntries(entriesPage + 1, true), loadingMoreEntries, "Load More Entries")}
          </>
        ) : (
          prizesLoading ? <LoadingState text="Loading your winnings..."/> : prizesError && prizes.length === 0 ? <EmptyState text={prizesError} onRetry={() => void loadMyPrizes(0, false)}/> : prizes.length === 0 ? <section className="og-panel og-empty"><div className="og-empty-icon"><Gift size={28}/></div><h2>No prizes won yet</h2><p>Published prizes and collection options will appear here.</p><button type="button" className="og-button og-gold" onClick={() => setActiveTab("campaigns")}>Explore Campaigns <ArrowRight size={16}/></button></section> : <>
            <div className="og-list-caption">Showing {prizes.length} of {prizesTotal} prizes</div><div className="og-history-grid">{prizes.map(p => <article className="og-panel og-history-card" key={p.winnerId}>
              <div className="og-history-head"><div className="og-history-image"><SafeImage src={p.banner?.url} alt={p.campaignName} fallback={<Gift size={26}/>}/></div><div><h2>{p.campaignName}</h2><p>Rank #{p.winningRank} - Draw {fmtDate(p.drawDate)}</p></div><StatusBadge status={p.customerStatus}/></div>
              <div className="og-prize-copy">
                <strong>{p.rewardProductName}</strong>
                <small>
                  {p.rewardWeightGrams}g x {p.rewardQuantity}
                  {p.expectedDeliveryDate && new Date(p.expectedDeliveryDate).getTime() >= new Date().setHours(0, 0, 0, 0)
                    ? ` - Expected delivery: ${fmtDate(p.expectedDeliveryDate)}`
                    : " - Delivery / pickup scheduled upon claim"}
                </small>
              </div>
              <p className="og-muted">
                <MapPin size={13} className="inline mr-1" />
                Pickup Address: CC-02, Indu Fortune Fields, KPHB, Hyderabad, Telangana – 500085
              </p>
              {p.claimAvailable && p.claimDeadline && <div className="og-notice"><Clock size={16}/> Claim before {fmtDateTime(p.claimDeadline)}</div>}
              {p.prizeCollectionType && <p className="og-muted">Collection: {p.prizeCollectionType.replace(/_/g, " ")}</p>}
              {p.deliveryPaymentStatus && <p className="og-muted">Payment: {p.deliveryPaymentStatus.replace(/_/g, " ")}</p>}
              {p.nextAction && <p className="og-muted">Next: {p.nextAction}</p>}
              {p.trackingNumber && <div className="og-notice"><Truck size={16}/> Tracking: {p.trackingNumber}{p.trackingUrl && <a href={p.trackingUrl} target="_blank" rel="noreferrer" className="og-text-action">Track <ExternalLink size={14}/></a>}</div>}
              <button type="button" className="og-button og-gold" onClick={() => setClaimingPrize(p)}>{p.claimAvailable ? "Claim Prize" : "View Delivery Status"} <ArrowRight size={17}/></button>
            </article>)}</div>{prizesError && <div className="og-notice"><AlertCircle size={16}/>{prizesError}</div>}{!prizesLast && loadMore(() => void loadMyPrizes(prizesPage + 1, true), loadingMorePrizes, "Load More Prizes")}
          </>
        )}
      </main>
      {claimingPrize && <PrizeClaimModal prize={claimingPrize} onClose={() => setClaimingPrize(null)} onClaimed={() => void loadMyEntriesAndPrizes()} setToast={setToast}/>}
      {identifiedWinner && (
        <WinnerIdentifiedModal
          winner={identifiedWinner}
          onClose={() => setIdentifiedWinner(null)}
        />
      )}
      {previewProductImage && (
        <div
          className="og-img-modal-mask"
          onClick={() => setPreviewProductImage(null)}
          role="dialog"
          aria-modal="true"
          aria-label={previewProductImage.alt}
        >
          <div className="og-img-modal-box" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              className="og-img-modal-close"
              aria-label="Close product image"
              onClick={() => setPreviewProductImage(null)}
            >
              <X size={18} />
            </button>
            <img src={previewProductImage.src} alt={previewProductImage.alt} />
          </div>
        </div>
      )}
    </div>
  );
}

// Customer UI components (no backend calls)
function LoadingState({ text }: { text: string }) {
  return (
    <div className="og-loading" role="status" aria-live="polite">
      <Loader2 size={18} className="animate-spin" />
      <span>{text}</span>
    </div>
  );
}

function EmptyState({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <section className="og-panel og-empty">
      <div className="og-empty-icon"><AlertCircle size={26} /></div>
      <p>{text}</p>
      {onRetry && (
        <button type="button" className="og-button og-outline" onClick={onRetry}>
          <RefreshCw size={15} /> Try Again
        </button>
      )}
    </section>
  );
}

function Avatar({ name }: { name?: string | null }) {
  const initials =
    (name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part[0]?.toUpperCase() || "")
      .join("") || "?";
  return <div className="og-avatar" aria-hidden="true">{initials}</div>;
}

function rewardImage(r: RankReward): string | null {
  const fromUrls = resolveProductImageList(r.imageUrls)[0];
  if (fromUrls) return fromUrls;
  const firstProductImg = r.productImages?.find(img => Boolean(img?.url))?.url;
  return firstProductImg ? resolveS3ImageUrl(firstProductImg) : null;
}

function Fact({icon, label, children}: {icon: ReactNode; label: string; children: ReactNode}) {
  return <div className="og-fact"><span className="og-fact-icon">{icon}</span><div><span>{label}</span>{children}</div></div>;
}
function EligibleProductsSection({
  eligibleProducts, eligibleProductsTotal, eligibleProductsLast, productsError,
  loadingMoreProducts, isOpen, allowTestProducts = false, buyingVariantId, productImageMap, failedProductImages,
  setFailedProductImages, setProductImageMap, onBuy, onNavigate, onLoadMore, onRetry
}: {
  eligibleProducts: EligibleProduct[]; eligibleProductsTotal: number; eligibleProductsLast: boolean;
  productsError: boolean; loadingMoreProducts: boolean; isOpen: boolean; allowTestProducts?: boolean;
  buyingVariantId: number | null; productImageMap: Record<number, string>;
  failedProductImages: Record<number, string>;
  setFailedProductImages: Dispatch<SetStateAction<Record<number, string>>>;
  setProductImageMap: Dispatch<SetStateAction<Record<number, string>>>;
  onBuy: (p: EligibleProduct) => void; onNavigate: (id: number) => void;
  onLoadMore: () => void; onRetry: () => void;
}) {
  const visibleProducts = allowTestProducts
    ? eligibleProducts
    : eligibleProducts.filter(
        (prod) => !(prod.productName ?? "").toLowerCase().includes("test"),
      );
  const hiddenCount = eligibleProducts.length - visibleProducts.length;
  const displayTotal = Math.max(0, eligibleProductsTotal - hiddenCount);

  return (
    <section className="og-panel og-product-panel" id="qualifying-products">
      <div className="og-section-head">
        <h2><ShoppingBag size={18}/> Eligible Products</h2>
        <span className="og-muted">{displayTotal} products</span>
      </div>
      {visibleProducts.length === 0 ? (
        productsError
          ? <EmptyState text="We couldn't load the eligible items — please try again." onRetry={onRetry} />
          : <div className="og-empty-inline">No eligible products available for this campaign.</div>
      ) : (
        <>
          <div className="og-ep-grid">
            {visibleProducts.map(prod => {
              const canBuy = isOpen && prod.purchasable && prod.campaignEligible !== false && prod.stockQuantity > 0;
              const image = resolveProductImageList(prod.imageUrls)[0] || productImageMap[prod.productId] || "";
              const failed = failedProductImages[prod.variantId] === image;
              const resolvedImg = failed ? productImageMap[prod.productId] || "" : image;
              return (
                <article key={prod.variantId} className="og-ep-card" onClick={() => onNavigate(prod.productId)}>
                  <div className="og-ep-img">
                    <SafeImage src={resolvedImg} alt={prod.productName} fallback={<Package size={28}/>}
                      onError={() => {
                        if (failed) return;
                        setFailedProductImages(prev => ({ ...prev, [prod.variantId]: image }));
                        void fetchProductImageURLs(String(prod.productId)).then(imgSet => {
                          const url = firstProductImageUrl(imgSet);
                          if (url) setProductImageMap(prev => ({ ...prev, [prod.productId]: url }));
                        }).catch(() => {});
                      }}
                    />
                    {prod.campaignEligible && <span className="og-ep-badge"><ShieldCheck size={10}/> Eligible</span>}
                  </div>
                  <div className="og-ep-body">
                    <h3>{prod.productName}</h3>
                    <div className="og-ep-chips">
                      <span className="og-ep-chip">{prod.purityCode}</span>
                      <span className="og-ep-chip">{prod.weightGrams}g</span>
                    </div>
                    <strong className="og-ep-price">&#8377;{prod.price?.toLocaleString("en-IN")}</strong>
                    <small className={prod.stockQuantity > 0 ? "og-ep-stock" : "og-muted"}>
                      {prod.stockQuantity > 0 ? `${prod.stockQuantity} in stock` : "Out of stock"}
                    </small>
                    <div className="og-ep-actions" onClick={e => e.stopPropagation()}>
                      <button className="og-ep-btn og-ep-btn-outline" disabled={!canBuy || buyingVariantId !== null} type="button"
                        onClick={e => { e.stopPropagation(); onBuy(prod); }}>
                        {buyingVariantId === prod.variantId ? <Loader2 size={12} className="animate-spin"/> : <ShoppingCart size={12}/>}
                        <span>{buyingVariantId === prod.variantId ? "Adding..." : "Add to Cart"}</span>
                      </button>
                      <button className="og-ep-btn og-ep-btn-gold" disabled={!canBuy || buyingVariantId !== null} type="button"
                        onClick={e => { e.stopPropagation(); onBuy(prod); }}>
                        <span>Buy Now</span>
                      </button>
                    </div>
                    <button className="og-ep-view" type="button"
                      onClick={e => { e.stopPropagation(); onNavigate(prod.productId); }}>
                      View Details <ChevronRight size={12}/>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          {!eligibleProductsLast && (
            <div className="og-loadmore"><button type="button" className="og-button og-outline" onClick={onLoadMore} disabled={loadingMoreProducts}>{loadingMoreProducts && <Loader2 size={15} className="animate-spin"/>} Load More Products</button></div>
          )}
        </>
      )}
    </section>
  );
}
function rewardInfo(r: RankReward) {return [r.metal ?? r.metalCode, r.purity ?? r.purityCode, (r.weightGrams ?? r.unitWeightGrams) != null ? `${r.weightGrams ?? r.unitWeightGrams}g` : null, `Qty ${r.quantity}`].filter(Boolean).join(" · ");}
function RewardPanel({rewards, onPreviewImage}: {rewards: RankReward[]; onPreviewImage: (src: string, alt: string) => void}) {
  return (
    <section className="og-reward-panel">
      <div className="og-section-head"><h2><Gift size={22}/> Lucky Draw Prize</h2></div>
      {!rewards.length ? <p className="og-muted-light">No prize information is available for this draw yet.</p> : rewards.map(r => {
        const imgSrc = rewardImage(r);
        const title = r.productName || r.productNameSnapshot || "Reward";
        return (
          <div className="og-reward-row" key={r.rewardId ?? r.rank}>
            <div>
              <span className="og-rank">Rank #{r.rank}</span>
              <h3>{title}</h3>
              <p>{rewardInfo(r)}</p>
              {r.expectedDeliveryDate && <small>Expected delivery: {fmtDate(r.expectedDeliveryDate)}</small>}
              {imgSrc && (
                <button type="button" className="og-reward-link" onClick={() => onPreviewImage(imgSrc, title)}>
                  View Product <ChevronRight size={14}/>
                </button>
              )}
            </div>
            <div className="og-reward-image">
              <SafeImage src={imgSrc} alt={title} fallback={<Gift size={42} strokeWidth={1.3}/>}/>
            </div>
          </div>
        );
      })}
    </section>
  );
}
function HowToParticipatePanel({ minimumWeightGrams }: { minimumWeightGrams?: number }) {
  const steps = [
    { icon: ShoppingBag, text: "Choose from the eligible gold or silver products below" },
    { icon: ShoppingCart, text: minimumWeightGrams != null ? `Purchase at least ${minimumWeightGrams}g within the campaign window` : "Complete a qualifying purchase within the window" },
    { icon: ShieldCheck, text: "Complete checkout and payment verification" },
    { icon: Ticket, text: "Receive your verified lucky draw entry code" },
    { icon: Trophy, text: "Watch the draw results and claim your prize" },
  ];
  return (
    <section className="og-panel">
      <div className="og-section-head">
        <h2><Sparkles size={19}/> How to Participate</h2>
      </div>
      <div className="og-how">
        {steps.map((s, idx) => (
          <div key={idx}>
            <div className="og-how-icon">
              <s.icon size={19} />
              <span>{idx + 1}</span>
            </div>
            <p>{s.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function MyPurchasesPanel({ purchases, loading, error }: { purchases: MyPurchase[]; loading: boolean; error: string }) {
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const toggleDetails = (key: string) =>
    setExpandedKeys(prev => ({ ...prev, [key]: !prev[key] }));

  return <section className="og-panel">
    <div className="og-section-head">
      <h2><ShoppingBag size={20}/> My Purchases</h2>
      <span className="og-muted">{purchases.length ? `${purchases.length} record${purchases.length === 1 ? "" : "s"}` : "Campaign history"}</span>
    </div>
    {loading && purchases.length === 0 ? <div className="og-empty-inline">Loading your purchases...</div> :
      error && purchases.length === 0 ? <div className="og-empty-inline">{error}</div> :
      purchases.length === 0 ? <div className="og-empty-inline">No campaign purchases recorded yet.</div> :
      <div className="grid gap-3 md:grid-cols-2">
        {purchases.map((purchase, index) => {
          const recordKey = String(purchase.campaignPurchaseId ?? purchase.purchaseId ?? `${purchase.orderId ?? "purchase"}-${purchase.purchaseTimestamp ?? index}`);
          const isExpanded = Boolean(expandedKeys[recordKey]);
          const snapshots = Array.isArray(purchase.productSnapshots) ? purchase.productSnapshots.filter(Boolean) : [];
          const weightDisplay =
            purchase.eligibleWeightGrams != null
              ? `${Number(purchase.eligibleWeightGrams)}g`
              : purchase.eligibleQuantity != null
                ? `${purchase.eligibleQuantity}g`
                : "—";
          return <article key={`${recordKey}-${index}`} className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <strong className="block text-sm text-zinc-900">Purchase {index + 1}</strong>
                {purchase.orderId != null && <span className="text-xs text-zinc-500">Order #{purchase.orderId}{purchase.drawId != null ? ` · Draw #${purchase.drawId}` : ""}</span>}
              </div>
              <StatusBadge status={purchase.eligibilityContribution} />
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
              <div>
                <dt className="text-zinc-500">Eligibility mode</dt>
                <dd className="mt-0.5 font-semibold text-zinc-900">{formatEligibilityMode(purchase.eligibilityMode)}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Eligible Weight</dt>
                <dd className="mt-0.5 font-semibold text-zinc-900">{weightDisplay}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Qualification</dt>
                <dd className="mt-0.5 font-semibold text-zinc-900">{formatEligibilityStatus(purchase.eligibilityContribution)}</dd>
              </div>
              {purchase.orderAmount != null && <div>
                <dt className="text-zinc-500">Order Amount</dt>
                <dd className="mt-0.5 font-semibold text-zinc-900">₹{Number(purchase.orderAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</dd>
              </div>}
              {purchase.purchaseTimestamp && <div className="col-span-2">
                <dt className="text-zinc-500">Purchased</dt>
                <dd className="mt-0.5 font-semibold text-zinc-900">{fmtDateTime(purchase.purchaseTimestamp)}</dd>
              </div>}
            </dl>
            {purchase.statusMessage && <p className="mt-3 rounded-lg bg-zinc-50 px-3 py-2 text-xs leading-5 text-zinc-600">{purchase.statusMessage}</p>}
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                className="og-button og-outline og-small-btn"
                aria-expanded={isExpanded}
                onClick={() => toggleDetails(recordKey)}
              >
                {isExpanded ? "Hide Product Details" : "View Product Details"}
                {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
            {isExpanded && (
              <div className="mt-3 space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs">
                <div>
                  <span className="font-semibold text-zinc-700">Products</span>
                  {snapshots.length > 0 ? (
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-zinc-800">
                      {snapshots.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-zinc-500">No product snapshot available.</p>
                  )}
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-zinc-200 pt-2">
                  {purchase.eligibleQuantity != null && (
                    <div>
                      <dt className="text-zinc-500">Eligible Qty / Weight</dt>
                      <dd className="font-semibold text-zinc-900">
                        {purchase.eligibleQuantity}
                        {purchase.eligibleWeightGrams != null ? ` · ${Number(purchase.eligibleWeightGrams)}g` : ""}
                      </dd>
                    </div>
                  )}
                  {purchase.totalQuantity != null && (
                    <div>
                      <dt className="text-zinc-500">Total Qty / Weight</dt>
                      <dd className="font-semibold text-zinc-900">
                        {purchase.totalQuantity}
                        {purchase.totalWeightGrams != null ? ` · ${Number(purchase.totalWeightGrams)}g` : ""}
                      </dd>
                    </div>
                  )}
                  {purchase.ineligibleQuantity != null && (
                    <div>
                      <dt className="text-zinc-500">Ineligible Qty / Weight</dt>
                      <dd className="font-semibold text-zinc-900">
                        {purchase.ineligibleQuantity}
                        {purchase.ineligibleWeightGrams != null ? ` · ${Number(purchase.ineligibleWeightGrams)}g` : ""}
                      </dd>
                    </div>
                  )}
                  {purchase.purchaseStatus && (
                    <div>
                      <dt className="text-zinc-500">Purchase Status</dt>
                      <dd className="font-semibold text-zinc-900">{purchase.purchaseStatus.replace(/_/g, " ")}</dd>
                    </div>
                  )}
                  {purchase.verifiedPaymentAt && (
                    <div className="col-span-2">
                      <dt className="text-zinc-500">Payment Verified</dt>
                      <dd className="font-semibold text-zinc-900">{fmtDateTime(purchase.verifiedPaymentAt)}</dd>
                    </div>
                  )}
                  {purchase.reviewReason && (
                    <div className="col-span-2">
                      <dt className="text-zinc-500">Review Reason</dt>
                      <dd className="font-semibold text-zinc-900">{purchase.reviewReason}</dd>
                    </div>
                  )}
                </dl>
              </div>
            )}
          </article>;
        })}
      </div>}
  </section>;
}

function ProgressPanel({participation:p,minimum,drawLoading,purchaseWindowClosed}: {participation:MyParticipation|null;minimum?:number;drawLoading?:boolean;purchaseWindowClosed:boolean}) {
  const total = p?.minimumWeightGrams ?? minimum;
  const verified = p?.verifiedQualifyingWeight;
  const percent = p && p.minimumWeightGrams > 0 ? Math.max(0,Math.min(100,(p.verifiedQualifyingWeight / p.minimumWeightGrams)*100)) : 0;
  const qualificationMessage = p?.eligibilityMessage?.trim() || p?.statusMessage?.trim() || "";
  const showQualificationMessage = Boolean(qualificationMessage) && (!purchaseWindowClosed || isQualificationComplete(p?.eligibilityStatus, p?.entryCode));
  return <section className="og-panel og-progress"><div className="og-section-head"><h2><Trophy size={20}/> Your Lucky Draw Progress</h2>{p && <StatusBadge status={p.eligibilityStatus}/>}</div>
    {!p ? <div className="og-empty-inline">{drawLoading ? "Checking if you're in today's draw..." : "We couldn't load your entry details for this draw — please refresh."}{total != null && <p>Minimum qualifying purchase: <strong>{total}g</strong></p>}</div> : <>
      <div className="og-progress-label"><span>Purchase Progress</span><strong>{verified}g / {total}g</strong></div><div className="og-progress-track" role="progressbar" aria-label="Qualifying purchase progress" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}><div style={{width:`${percent}%`}}/></div>
      <div className="og-progress-stats"><div><span><CheckCircle2 size={15}/> Verified Weight</span><strong>{p.verifiedQualifyingWeight}g</strong></div><div><span>Remaining Weight</span><strong>{p.remainingWeight}g</strong></div><div><span>Qualifying Orders</span><strong>{p.qualifyingPurchaseCount}</strong></div><div><span>Entry Code</span><strong>{p.entryCode || "Not issued"}</strong></div></div>
      {p.entryCreatedAt && <p className="og-muted">Entry created: {fmtDateTime(p.entryCreatedAt)}</p>}
      {p.paymentVerificationPending && <div className="og-notice"><Clock size={16}/> Payment verification pending</div>}
      {showQualificationMessage && <div className={`og-notice ${isQualificationComplete(p.eligibilityStatus, p.entryCode) ? "positive" : ""}`}><Info size={16}/>{qualificationMessage}</div>}
    </>}
  </section>;
}
function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${hrs}h ${pad(mins)}m ${pad(secs)}s` : `${pad(mins)}:${pad(secs)}`;
}

function DrawStageEmbers({ mode }: { mode: "calm" | "active" | "celebrate" }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let rafId = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const count = mode === "active" ? 36 : mode === "celebrate" ? 42 : 22;
    const palette = mode === "celebrate"
      ? ["#FFF3B0", "#F5D36C", "#F59E0B", "#34D399"]
      : ["#FFF3B0", "#F5D36C", "#D4AF37", "#FDE68A"];

    const embers = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: (mode === "celebrate" ? 1.4 : 1.0) + Math.random() * 2.2,
      vy: -(mode === "active" ? 0.55 + Math.random() * 1.1 : 0.22 + Math.random() * 0.48),
      vx: (Math.random() - 0.5) * 0.35,
      alpha: 0.25 + Math.random() * 0.65,
      phase: Math.random() * Math.PI * 2,
      color: palette[Math.floor(Math.random() * palette.length)],
    }));

    const burstParticles: Array<{
      x: number; y: number; vx: number; vy: number; life: number; maxLife: number; color: string; size: number;
    }> = [];
    if (mode === "celebrate") {
      const centers = [
        [width * 0.14, height * 0.34],
        [width * 0.86, height * 0.3],
      ];
      for (const [cx, cy] of centers) {
        for (let i = 0; i < 24; i++) {
          const angle = (i / 24) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
          const speed = 1.4 + Math.random() * 2.8;
          const maxLife = 52 + Math.floor(Math.random() * 28);
          burstParticles.push({
            x: cx, y: cy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 0.3,
            life: maxLife, maxLife,
            color: palette[Math.floor(Math.random() * palette.length)],
            size: 1.8 + Math.random() * 2.2,
          });
        }
      }
    }

    const tick = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = mode === "celebrate" ? "source-over" : "lighter";

      for (const e of embers) {
        e.x += e.vx + Math.sin(t * 0.001 + e.phase) * 0.18;
        e.y += e.vy;
        if (e.y < -8) {
          e.y = height + 8;
          e.x = Math.random() * width;
        }
        if (e.x < -8) e.x = width + 8;
        if (e.x > width + 8) e.x = -8;
        const pulse = 0.55 + 0.45 * Math.sin(t * 0.0028 + e.phase);
        ctx.globalAlpha = e.alpha * pulse * (mode === "celebrate" ? 0.55 : 0.75);
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = burstParticles.length - 1; i >= 0; i--) {
        const p = burstParticles[i];
        p.life -= 1;
        if (p.life <= 0) { burstParticles.splice(i, 1); continue; }
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.vy += 0.045;
        p.x += p.vx;
        p.y += p.vy;
        const ratio = p.life / p.maxLife;
        ctx.globalAlpha = ratio * 0.9;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.9, p.size * ratio), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(rafId); ro.disconnect(); };
  }, [mode]);

  return <canvas ref={canvasRef} className="og-draw-embers" aria-hidden="true" />;
}

function WinnerPanel({winners, rewards, drawAt, result, celebrate = false, onSelectWinner}: {winners:PublishedWinner[];rewards:RankReward[];drawAt?:string|null;result:PublicLuckyDrawResults|null;celebrate?:boolean;onSelectWinner?:(info:IdentifiedWinnerInfo)=>void}) {
  const reduced = useReducedMotion();
  return (
    <motion.section
      className="og-winner-panel"
      initial={reduced ? false : { opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: reduced ? 0 : 0.48, ease: [0.22, 1, 0.36, 1] }}
      style={{ position: "relative", overflow: "hidden" }}
    >
      {celebrate && !reduced && <DrawStageEmbers mode="celebrate" />}
      <div className="og-winner-head" style={{ position: "relative", zIndex: 1 }}>
        <motion.div
          className="og-trophy-medal"
          initial={reduced ? false : { scale: 0.7, rotate: -12 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ duration: reduced ? 0 : 0.52, ease: [0.22, 1, 0.36, 1] }}
        >
          <Trophy size={26} strokeWidth={1.8}/>
        </motion.div>
        <div>
          <h2>Draw Winners</h2>
          <p>Congratulations to our lucky {winners.length === 1 ? "winner" : "winners"}!</p>
          {drawAt && <span className="og-winner-date"><Calendar size={13}/> {fmtDateTime(drawAt)}</span>}
        </div>
        {result && (
          <span className="og-winners-count">
            {result.winnersAnnounced} {result.winnersAnnounced === 1 ? "Winner" : "Winners"} Announced
          </span>
        )}
      </div>
      <div className="og-winner-list" style={{ position: "relative", zIndex: 1 }}>
        {winners.map((w, idx) => {
          const r = rewards.find(item => item.rank === w.rank);
          const maskedEmail = formatMaskedEmail(w.email);
          const maskedMobile = formatMaskedMobile(w.mobileNumber);
          const prizeSummary = [
            w.rewardProductName,
            w.rewardUnitWeightGrams != null ? `${w.rewardUnitWeightGrams}g × ${w.rewardQuantity}` : null,
          ].filter(Boolean).join(" · ");
          return (
            <motion.article
              className={`og-winner-row ${onSelectWinner ? "is-clickable" : ""}`}
              key={`${w.rank}:${w.publicWinnerId}`}
              initial={reduced ? false : { opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: reduced ? 0 : 0.38, delay: reduced ? 0 : 0.1 + idx * 0.08 }}
              onClick={onSelectWinner ? () => onSelectWinner(buildIdentifiedWinner(w, undefined, rewards)) : undefined}
              role={onSelectWinner ? "button" : undefined}
              tabIndex={onSelectWinner ? 0 : undefined}
              onKeyDown={onSelectWinner ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelectWinner(buildIdentifiedWinner(w, undefined, rewards)); } } : undefined}
            >
              <div className="og-winner-rank-badge" aria-label={`Rank ${w.rank}`}>{w.rank}</div>
              <div className="og-winner-row-info">
                <h3>{winnerDisplayName(w)}</h3>
                <p>Entry #{w.publicWinnerId}</p>
                {w.publishedAt && <p>{fmtDateTime(w.publishedAt)}</p>}
                {w.address && (
                  <p style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <MapPin size={12} /> {w.address}
                  </p>
                )}
                {maskedEmail && (
                  <p style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <Mail size={12} /> {maskedEmail}
                  </p>
                )}
                {maskedMobile && (
                  <p style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <Phone size={12} /> {maskedMobile}
                  </p>
                )}
                {prizeSummary && (
                  <small className="og-winner-prize-line">
                    {r && rewardImage(r) ? <Gift size={12} /> : <Crown size={12} />} {prizeSummary}
                  </small>
                )}
              </div>
              <span className="og-winner-awarded">
                <CheckCircle2 size={14} /> Prize Awarded
              </span>
            </motion.article>
          );
        })}
      </div>
      {result && result.winnersRemaining > 0 && (
        <p className="og-muted" style={{ position: "relative", zIndex: 1 }}>{result.winnersRemaining} winner announcement{result.winnersRemaining === 1 ? "" : "s"} remaining.</p>
      )}
    </motion.section>
  );
}

function parseServerTimestamp(iso?: string | null): number {
  if (!iso) return NaN;
  const normalized = iso.replace(/(\.\d{3})\d+(Z|[+-]\d{2}:\d{2})$/, "$1$2");
  return Date.parse(normalized);
}

function DrawExperience({campaign, row, drawId, stage, now, rewards, results, participants, participantsTotal, loading, resultsError, onRefresh, onIdentifyWinner, onSelectDraw, onExploreCampaigns, onRevealChange}: {
  campaign: CampaignDetail; row?: DrawScheduleItem; drawId: number|null; stage: CustomerStage; now:number; rewards:RankReward[]; results:PublicLuckyDrawResults|null; participants:PublicParticipant[];participantsTotal:number;loading:boolean;resultsError:boolean;onRefresh:()=>void;onIdentifyWinner?:(info:IdentifiedWinnerInfo)=>void;onSelectDraw?:(drawId:number, view?:"details"|"draw")=>void;onExploreCampaigns?:()=>void;onRevealChange?:(revealed:boolean)=>void;
}) {
  const reduced = useReducedMotion();
  const winners = useMemo(() => publishedWinners(results,campaign.campaignId,drawId),[results,campaign.campaignId,drawId]);
  const signature = winners.map(w => `${w.rank}:${w.publicWinnerId}`).join("|");
  const [revealed,setRevealed] = useState("");
  const [rolling,setRolling] = useState(false);
  const [revealPhase, setRevealPhase] = useState<"spin" | "slow" | "lock">("spin");
  const [justRevealed, setJustRevealed] = useState(false);
  const announcedModalSigRef = useRef("");

  // 10s spinning-wheel winner presentation begins ONLY after the results API returns published winners.
  // Plays once per (campaignId, drawId, signature) for live/recent reveals; revisiting or past date/time announcements show the winner immediately.
  useEffect(() => {
    if (!signature || signature === revealed) return;
    const seenKey = `oxygold:wheel-revealed:${campaign.campaignId}:${drawId}:${signature}`;
    let alreadySeen = false;
    try {
      alreadySeen =
        localStorage.getItem(seenKey) === "1" || sessionStorage.getItem(seenKey) === "1";
    } catch {
      // ignore storage errors
    }
    const publishedAtMs = parseServerTimestamp(winners[0]?.publishedAt);
    const serverNowMs = parseServerTimestamp(results?.serverTime);
    const refNowMs = Number.isFinite(serverNowMs) ? serverNowMs : Date.now();
    const scheduledDrawAtMs = parseServerTimestamp(
      row?.scheduledDrawAt || campaign.currentScheduledDrawAt
    );
    const isCompleted = results?.luckyDrawStatus?.toUpperCase() === "COMPLETED";
    const isOldAnnouncement = Number.isFinite(publishedAtMs)
      ? refNowMs - publishedAtMs > 2 * 60 * 1000
      : isCompleted &&
        Number.isFinite(scheduledDrawAtMs) &&
        refNowMs - scheduledDrawAtMs > 5 * 60 * 1000;

    const markSeen = () => {
      try {
        localStorage.setItem(seenKey, "1");
        sessionStorage.setItem(seenKey, "1");
      } catch {
        // ignore storage errors
      }
    };
    if (alreadySeen || isOldAnnouncement) {
      markSeen();
      setRevealed(signature);
      setRolling(false);
      return;
    }
    setRolling(true);
    setRevealPhase("spin");
    if (reduced) {
      const quickTimer = window.setTimeout(() => {
        markSeen();
        setRevealed(signature);
        setRolling(false);
        setJustRevealed(true);
        if (winners[0] && onIdentifyWinner && announcedModalSigRef.current !== signature) {
          announcedModalSigRef.current = signature;
          onIdentifyWinner(buildIdentifiedWinner(winners[0], undefined, rewards));
        }
      }, 600);
      return () => window.clearTimeout(quickTimer);
    }

    const slowTimer = window.setTimeout(() => setRevealPhase("slow"), 10000);
    const lockTimer = window.setTimeout(() => setRevealPhase("lock"), 28500);
    const endTimer = window.setTimeout(() => {
      markSeen();
      setRevealed(signature);
      setRolling(false);
      setJustRevealed(true);
      if (winners[0] && onIdentifyWinner && announcedModalSigRef.current !== signature) {
        announcedModalSigRef.current = signature;
        onIdentifyWinner(buildIdentifiedWinner(winners[0], undefined, rewards));
      }
    }, 30000);

    return () => {
      window.clearTimeout(slowTimer);
      window.clearTimeout(lockTimer);
      window.clearTimeout(endTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, revealed, reduced, campaign.campaignId, drawId]);

  const drawAt = row?.scheduledDrawAt || campaign.currentScheduledDrawAt;
  const drawAtMs = drawAt ? new Date(drawAt).getTime() : NaN;
  const time = countdownParts(drawAt, now);
  const totalParticipantsCount = results?.totalEligibleEntries ?? participantsTotal;
  const waiting = !rolling && winners.length === 0;
  const resultStatusUpper = results?.luckyDrawStatus?.toUpperCase() ?? "";
  const resultTerminal =
    resultStatusUpper === "COMPLETED" ||
    resultStatusUpper === "CANCELLED" ||
    (results != null && results.winnersRemaining === 0 && results.totalWinners > 0);
  const resultComplete = stage === "COMPLETED" || resultTerminal;
  const loadingResults = loading || (results == null && !resultsError);
  const noEligibleParticipants =
    results != null && resultComplete && waiting && !loadingResults && !resultsError && totalParticipantsCount === 0;
  const nextOpenDraw = useMemo(() => {
    const schedule = campaign.luckyDrawSchedule ?? [];
    const active = schedule.find(
      (d) => d.drawId !== drawId && selectedDrawStage(campaign, d, now) === "ACTIVE"
    );
    if (active) return { row: active, stage: "ACTIVE" as CustomerStage };
    const upcoming = schedule.find(
      (d) => d.drawId !== drawId && selectedDrawStage(campaign, d, now) === "UPCOMING"
    );
    if (upcoming) return { row: upcoming, stage: "UPCOMING" as CustomerStage };
    return null;
  }, [campaign, drawId, now]);
  const revealComplete = winners.length > 0 && signature === revealed && !rolling;

  useEffect(() => {
    onRevealChange?.(revealComplete);
    return () => {
      onRevealChange?.(false);
    };
  }, [revealComplete, onRevealChange]);
  const past = !time || time.total === 0;
  const elapsedMs = past && Number.isFinite(drawAtMs) ? Math.max(0, now - drawAtMs) : 0;
  const isFinalMinute = !past && time !== null && time.total > 0 && time.total <= 60_000;

  // No participant is drawn by the frontend. While the draw is pending, simply display the server's state.
  const drawing = rolling || (!revealComplete && past && !resultComplete && (row?.drawStatus === "DRAWING" || results?.luckyDrawStatus === "DRAWING"));
  const drawTitle = rolling
    ? revealPhase === "lock"
      ? "We Have a Winner! 🎉"
      : revealPhase === "slow"
        ? "Closing in on the result…"
        : "Revealing the winner…"
    : loadingResults && waiting && (past || resultComplete)
      ? "Loading draw results…"
      : noEligibleParticipants
        ? "No Eligible Participants"
        : stage === "COMPLETED" && waiting
          ? "Results not published"
          : !past
            ? isFinalMinute
              ? "Your Lucky Draw Opens Soon! 🎁"
              : "Awaiting Lucky Draw"
            : drawing
              ? "Draw in progress"
              : "Awaiting Results";

  const beaconLabel = rolling
    ? revealPhase === "lock" ? "VERIFIED RESULT" : "REVEAL LIVE"
    : loadingResults && waiting && (past || resultComplete)
      ? "LOADING RESULTS"
      : drawing
        ? "LIVE · OFFICIAL DRAW"
        : isFinalMinute
          ? "OPENING SHORTLY"
          : past && !resultComplete
            ? "AWAITING PUBLICATION"
            : noEligibleParticipants
              ? "DRAW DROPPED"
              : resultComplete
                ? "DRAW CLOSED"
                : "SCHEDULED DRAW";

  const visiblePeople = participants.slice(0, Math.min(participants.length, 5));
  const marqueeSource = participants.slice(0, 12);
  const marqueePeople = marqueeSource.length >= 2
    ? marqueeSource.length < 4
      ? [...marqueeSource, ...marqueeSource, ...marqueeSource, ...marqueeSource]
      : [...marqueeSource, ...marqueeSource]
    : [];

  return <div className="og-draw-flow">
    {!reduced && ((rolling && revealPhase === "lock") || (revealComplete && justRevealed)) && (
      <NaturalFireworks variant="screen" className="pointer-events-none fixed inset-0 h-full w-full z-40" />
    )}
    {revealComplete ? <WinnerPanel winners={winners} rewards={rewards} drawAt={drawAt} result={results} celebrate={justRevealed} onSelectWinner={onIdentifyWinner}/> : <motion.section
      className="og-draw-stage"
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.42, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="og-draw-topline"><div className="og-stepper">
        <div className={!drawing ? "current" : "done"}><span>{!drawing ? <Hourglass size={18}/> : <CheckCircle2 size={18}/>}</span><small>Awaiting Draw</small></div>
        <div className={drawing ? "current" : ""}><span><Sparkles size={18}/></span><small>Drawing / Reveal</small></div>
        <div className={revealPhase === "lock" && rolling ? "current" : ""}><span><Trophy size={18}/></span><small>Winner Announced</small></div>
      </div><div className="og-draw-count"><Users size={17}/>{loading ? "Loading participants" : `${results?.totalEligibleEntries ?? participantsTotal} eligible participants`}</div></div>
      <div className="og-draw-layout">
        <div className={`og-draw-center ${drawing || isFinalMinute ? "is-live" : ""} ${rolling ? `is-rolling phase-${revealPhase}` : ""}`}>
          {!reduced && (rolling
            ? <NaturalFireworks variant="card" className="og-draw-embers" />
            : <DrawStageEmbers mode={drawing || isFinalMinute ? "active" : "calm"} />
          )}
          <div className="og-draw-spotlight" aria-hidden="true" />
          <div className="og-draw-stage-inner">
            <span className={`og-live-beacon ${drawing || isFinalMinute || rolling ? "is-pulsing" : ""}`}>
              <i aria-hidden="true" /> {beaconLabel}
            </span>

            <div className="og-draw-emblem-wrap" style={rolling ? { display: "none" } : undefined}>
              {!reduced && (drawing || isFinalMinute) && <span className="og-draw-orbit" aria-hidden="true" />}
              {!reduced && drawing && <span className="og-draw-halo" aria-hidden="true" />}
              <div className="og-draw-emblem">
                {drawing ? <Sparkles size={30}/> : <Gift size={30}/>}
              </div>
            </div>

            <h2>{drawTitle}</h2>

            {rolling ? <>
              <p>{revealPhase === "lock" ? "Server-verified winner locked. Opening results now…" : "Published result received from server. Spinning to the official winner…"}</p>
              <LuckyDrawWheel
                participants={participants}
                winner={winners[0]}
                locked={revealPhase === "lock"}
                reduced={Boolean(reduced)}
                spinDurationSec={30}
              />
              <span className="og-draw-lock"><Lock size={14}/> Official backend-confirmed result</span>
            </> : <>
              {!past ? <>
                <p>{isFinalMinute ? "The draw is about to begin — stay right here! ✨" : "The draw is scheduled to start in"}</p>
                <Countdown target={drawAt} now={now} urgentLabel="Draw starting — Good luck!" />
              </> : noEligibleParticipants ? <>
                <p>
                  {nextOpenDraw
                    ? "There were no eligible participants for this draw, so the draw has been dropped. Another draw is available — participate now for a lucky chance to win!"
                    : "There were no eligible participants for this draw, so the draw has been dropped. Explore our other active campaigns for a lucky chance to win!"}
                </p>
                <div className="og-draw-status-row">
                  <div className="og-wait-status">
                    <AlertCircle size={16}/> Draw dropped · 0 eligible participants
                  </div>
                </div>
                {nextOpenDraw && onSelectDraw ? (
                  <button type="button" className="og-button og-gold" onClick={() => onSelectDraw(nextOpenDraw.row.drawId, "details")}>
                    <Ticket size={15}/> {nextOpenDraw.stage === "ACTIVE" ? `Participate in Draw ${nextOpenDraw.row.sequenceNumber}` : `View Draw ${nextOpenDraw.row.sequenceNumber}`}
                  </button>
                ) : onExploreCampaigns ? (
                  <button type="button" className="og-button og-gold" onClick={onExploreCampaigns}>
                    <Trophy size={15}/> Explore Other Campaigns
                  </button>
                ) : null}
              </> : <>
                <p>{resultComplete ? "Winners appear here the moment the draw is done. ✨" : "The draw is happening now — hang tight while we pick the winner! 🪙"}</p>
                <div className="og-draw-status-row">
                  <div className={`og-wait-status ${drawing ? "is-live" : ""}`}>
                    <Clock size={16}/>{drawing ? "Waiting for winner publication" : resultComplete ? "Check published results" : "Results pending"}
                  </div>
                  {!resultComplete && elapsedMs > 0 && (
                    <span className="og-elapsed-pill" aria-label="Elapsed time since scheduled draw">
                      Elapsed {formatElapsed(elapsedMs)}
                    </span>
                  )}
                </div>

                {!resultComplete && (
                  <div className="og-draw-microsteps" aria-label="Draw progress">
                    <span className="is-done"><CheckCircle2 size={13}/> Participants Locked</span>
                    <span className={drawing ? "is-active" : "is-pending"}><span className="og-micro-dot" aria-hidden="true" /> Official Draw</span>
                    <span className="is-pending"><Trophy size={13}/> Publish Winner</span>
                  </div>
                )}
              </>}

              {marqueePeople.length > 0 ? (
                <div className="og-marquee-wrap" aria-label="Verified participants in this draw">
                  <span className="og-marquee-label">Verified participants in this draw</span>
                  <div className="og-marquee-track">
                    {marqueePeople.map((p, idx) => (
                      <div className="og-marquee-chip" key={`${p.publicParticipantId}-${idx}`}>
                        <Avatar name={p.maskedName}/>
                        <div><strong>{p.maskedName}</strong><small>#{p.publicParticipantId}</small></div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : visiblePeople.length > 0 ? (
                <div className="og-reel">{visiblePeople.map(p => <div className="og-reel-person" key={p.publicParticipantId}><Avatar name={p.maskedName}/><strong>{p.maskedName}</strong><small>#{p.publicParticipantId}</small></div>)}</div>
              ) : null}

              {!noEligibleParticipants && (
                <>
                  <small>{resultsError ? "Couldn't refresh just now — please try again." : "Results update on their own — no need to refresh. ✨"}</small>

                  <button type="button" className="og-button og-draw-refresh" onClick={onRefresh}>
                    <RefreshCw size={15} className={loading ? "animate-spin" : ""}/> Refresh Results
                  </button>
                </>
              )}
            </>}
          </div>
        </div>
        <aside className="og-draw-aside"><div className="og-dark-panel"><h3><Gift size={19}/> Prize Reward</h3>{rewards.length ? rewards.slice(0,3).map(r => <div key={r.rewardId ?? r.rank} className="og-draw-prize"><SafeImage src={rewardImage(r)} alt={r.productName} fallback={<Gift size={28}/>}/><div><span>Rank #{r.rank}</span><strong>{r.productName}</strong><small>{rewardInfo(r)}</small></div></div>) : <p>Reward details not published.</p>}</div>
          <div className="og-dark-panel"><h3><Calendar size={19}/> Draw Details</h3><dl><div><dt>Draw time</dt><dd>{fmtDateTime(drawAt)}</dd></div><div><dt>Verified participants</dt><dd>{loading ? "—" : results?.totalEligibleEntries ?? participantsTotal}</dd></div><div><dt>Configured winners</dt><dd>{row?.configuredWinnerCount ?? campaign.configuredWinnerCount}</dd></div><div><dt>Draw status</dt><dd>{(results?.luckyDrawStatus || row?.drawStatus || stage).replace(/_/g," ")}</dd></div></dl></div>
        </aside>
      </div>
    </motion.section>}
    {revealComplete && results && results.winnersRemaining > 0 && <div className="og-notice"><Clock size={17}/> Waiting for the remaining published winners; this page refreshes automatically.</div>}
  </div>;
}
