import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getCashfreeMode } from "../Config";
import {
    ArrowLeft,
    Check,
    CheckCircle2,
    Loader2,
    LogOut,
    MapPin,
    Map as MapIcon,
    Pencil,
    Plus,
    Package,
    ChevronDown,
    ChevronUp,
    CreditCard,
    FileText,
    ShoppingBag,
    User,
    Wallet,
    Trash2,
    MessageSquare,
    Send,
    Paperclip,
    X,
    AlertTriangle,
    Star,
    ImagePlus,
    Truck,
    Tag,
    Ban,
    Trophy,
    Gift,
    HelpCircle,
    QrCode,
    Upload,
} from "lucide-react";
import {
    addAddress,
    fetchAddresses,
    fetchWalletBalance,
    uploadWalletDocument,
    readBankTransferImage,
    saveWalletUtrDetails,
    fetchWalletUtrDetails,
    getUserProfile,
    logout,
    saveUserProfile,
    updateAddress,
    deleteAddress,
    fetchUserOrders,
    getInvoicePreviewUrl,
    downloadInvoiceFromResponse,
    writeQuery,
    getAllQueries,
    cancelQuery,
    uploadQueryScreenshot,
    createRating,
    updateRating,
    fetchMyRatings,
    fetchRating,
    fetchRatingMedia,
    uploadRatingMedia,
    fetchOrderDeliveryTracking,
    retryOrderPayment,
    fetchMyPrizes,
    type DeliveryTracking,
    type ProductReview,
    type HelpdeskQuery,
    type MyPrize,
} from "./physicalGoldService";
import { PrizeClaimModal } from "./CampaignPage";
import { useCampaignVisibility } from "./useCampaignVisibility";
import { load } from "@cashfreepayments/cashfree-js";
import { type Order, type OrderItem, resolveS3ImageUrl } from "./physicalGoldData";

import PhysicalGoldHeader from "./components/Header";
import Toast, { ToastType } from "./components/Toast";
import Dropdown from "./components/Dropdown";
import type { LocationPickerResult } from "./components/LocationPickerModal";
const LocationPickerModal = React.lazy(() => import("./components/LocationPickerModal"));
import { FaLocationCrosshairs } from "react-icons/fa6";
import TokenManager from "../utils/tokenManager";
import { validateEmail, validateMobileNumber, formatMobileNumber, validatePincode, getPincodeError, formatPincode } from "./utils/validations";

const DISPLAY_INR = (v: number) => {
    const num = Number(v ?? 0);
    const safe = Number.isFinite(num) ? num : 0;
    const hasDecimals = Math.abs(Math.round(safe * 100) % 100) > 0;
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: hasDecimals ? 2 : 0,
        maximumFractionDigits: 2,
    }).format(safe);
};

const toOptionalNum = (v: unknown): number | null => {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
};

const getApiErrorMessage = (error: unknown, fallback: string) =>
    error instanceof Error && error.message ? error.message : fallback;

const normaliseAddress = (address: Pick<Address, "flatNo" | "landMark" | "address" | "pinCode" | "state">) =>
    [address.flatNo, address.landMark, address.address, address.pinCode, address.state]
        .map((value) => value.trim().replace(/\s+/g, " ").toLowerCase())
        .join("|");

const removeErrorKey = (errors: Record<string, string> | undefined, key: string): Record<string, string> => {
    const { [key]: _removed, ...rest } = (errors ?? {}) as Record<string, string>;
    return rest;
};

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
    longitude: string;
    latitude: string;
}

type Tab = "info" | "address" | "wallet" | "orders" | "support" | "rewards";

interface PageState {
    activeTab: Tab;
    isEditingProfile: boolean;
    isSavingProfile: boolean;
    isProfileLoading: boolean;
    isVerifyingPan: boolean;
    profileForm: {
        firstName: string;
        lastName: string;
        email: string;
        alternativeNumber: string;
        whatsappNumber: string;
        mobileNumber: string;
        gender: string;
        panNumber: string;
        panVerified: boolean;
    };
    announcementConsent: {
        consentTaken: boolean;
        mobileConsent: boolean;
        emailConsent: boolean;
        mainConsent: "ACCEPTED" | "PARTIALLY_ACCEPTED" | "REJECTED" | null;
    };
    profileErrors: Record<string, string>;
    addresses: Address[];
    isAddressLoading: boolean;
    isAddingAddress: boolean;
    editingAddress: Address | null;
    addrForm: {
        flatNo: string;
        landMark: string;
        address: string;
        pinCode: string;
        state: string;
        type: Address["type"];
        latitude: string;
        longitude: string;
        typeDropdownOpen: boolean;
    };
    addrErrors: Record<string, string>;
    isFetchingLocation: boolean;
    locationError: string;
    walletBalance: number;
    isWalletLoading: boolean;
    orders: Order[];
    isOrdersLoading: boolean;
    expandedOrderId: number | null;
    deliveryTracking: Record<number, DeliveryTracking>;
    trackingLoadingOrderId: number | null;
    trackingErrorOrderId: number | null;
    toast: { message: string; type: ToastType } | null;
    deleteConfirmation: { show: boolean; addressId: string | null };
    // Support/Helpdesk
    queries: HelpdeskQuery[];
    isQueriesLoading: boolean;
    isSubmittingQuery: boolean;
    queryForm: { query: string; comments: string; file: File | null; };
    queryFormErrors: Record<string, string>;
    queryStatusFilter: string;
    showQueryForm: boolean;
    isUploadingFile: boolean;
    cancellingQueryId: number | null;
    cancelQueryConfirmation: {
        show: boolean;
        queryId: number | null;
        ticketNumber?: string;
    };
    profileIncompleteModal: boolean;
}

/* ────────────────────────────────────────────────────────── */
/*  Helpers                                                   */
/* ────────────────────────────────────────────────────────── */
const parseToDate = (dateString?: string | number | Date | null): Date | null => {
    if (!dateString) return null;
    if (dateString instanceof Date) return isNaN(dateString.getTime()) ? null : dateString;
    if (typeof dateString === "number") {
        const d = new Date(dateString);
        return isNaN(d.getTime()) ? null : d;
    }
    const raw = String(dateString).trim();
    if (!raw) return null;
    if (/^\d+$/.test(raw)) {
        const d = new Date(Number(raw));
        return isNaN(d.getTime()) ? null : d;
    }
    let parseable = raw;
    if (
        raw.includes("T") &&
        !raw.endsWith("Z") &&
        !raw.includes("+") &&
        !raw.slice(10).includes("-")
    ) {
        parseable = raw + "Z";
    } else if (
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw) &&
        !raw.includes("+") &&
        !raw.slice(10).includes("-") &&
        !raw.endsWith("Z")
    ) {
        parseable = raw.replace(" ", "T") + "Z";
    }
    const d = new Date(parseable);
    if (!isNaN(d.getTime())) return d;
    const fallback = new Date(raw);
    return isNaN(fallback.getTime()) ? null : fallback;
};

const formatISTDateTime = (dateString?: string | number | Date | null, includeSuffix = false): string => {
    if (!dateString) return "—";
    const d = parseToDate(dateString);
    if (!d) return String(dateString);

    const formatted = d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
    });

    return includeSuffix ? `${formatted}` : formatted;
};

const formatDate = (dateString: string) => {
    return formatISTDateTime(dateString, false);
};

const formatDateOnly = (dateString?: string | number | Date | null): string => {
    if (!dateString) return "—";
    const d = parseToDate(dateString);
    if (!d) return String(dateString);
    return d.toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const formatTimelineDate = (dateString: string) => {
    return formatISTDateTime(dateString, true);
};

const formatTicketDate = (dateString?: string | number | Date | null): string => {
    if (!dateString) return "—";
    const d = parseToDate(dateString);
    if (!d) return String(dateString);
    return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
};

const formatNumericDate = (dateString?: string | number | Date | null): string => {
    if (!dateString) return "—";
    const d = parseToDate(dateString);
    if (!d) return String(dateString);
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${mm}/${dd}/${yyyy}`;
};

const getStatusColor = (status?: string | null) => {
    switch (status?.toUpperCase()) {
        case "CONFIRMED":
        case "DELIVERED":
        case "COMPLETED":
        case "SUCCESS": return "text-emerald-700 bg-emerald-50";
        case "PENDING":
        case "PAYMENT_PENDING": return "text-amber-700 bg-amber-50";
        case "CANCELLED":
        case "FAILED": return "text-rose-700 bg-rose-50";
        case "ONLINE": return "text-blue-700 bg-blue-50";
        case "COD":
        case "CASH": return "text-purple-700 bg-purple-50";
        default: return "text-zinc-600 bg-zinc-100";
    }
};

const GET_USER_DATA = () => {
    try {
        const s = localStorage.getItem("user");
        return s ? JSON.parse(s) : null;
    } catch { return null; }
};

const GET_STORED_USER_ID = (userData: any): number | null => {
    const rawId =
        userData?.data?.userId ??
        userData?.userId ??
        userData?.data?.body?.userId ??
        userData?.data?.user?.userId ??
        userData?.data?.body?.id ??
        userData?.data?.user?.id;
    const userId = Number(rawId);
    return Number.isInteger(userId) && userId > 0 ? userId : null;
};

const extractUserData = (u: any) => {
    if (!u) return { email: "", mobileNumber: "", firstName: "", lastName: "" };
    const p = u.data?.body || u.data?.user || u.body || u.user || u.data || u;
    const email =
        p.email ||
        u.email ||
        u.data?.email ||
        u.data?.body?.email ||
        "";
    const mobileNumber =
        p.mobileNumber ||
        p.phoneNumber ||
        p.phone ||
        p.mobile ||
        p.contactNumber ||
        p.userPhone ||
        p.userMobile ||
        u.mobileNumber ||
        u.phoneNumber ||
        u.phone ||
        u.mobile ||
        u.data?.mobileNumber ||
        u.data?.phoneNumber ||
        u.data?.phone ||
        u.data?.mobile ||
        u.data?.body?.mobileNumber ||
        u.data?.body?.phoneNumber ||
        u.data?.body?.phone ||
        "";
    const firstName = p.firstName || u.firstName || u.data?.firstName || "";
    const lastName = p.lastName || u.lastName || u.data?.lastName || "";
    return {
        email: String(email || "").trim(),
        mobileNumber: String(mobileNumber || "").trim(),
        firstName: String(firstName || "").trim(),
        lastName: String(lastName || "").trim(),
    };
};

const getAnnouncementConsent = (profile: any) => ({
    consentTaken: profile?.consentTaken === true || String(profile?.consentTaken).toLowerCase() === "true",
    mobileConsent: profile?.mobileConsent === true,
    emailConsent: profile?.emailConsent === true,
    mainConsent: ["ACCEPTED", "PARTIALLY_ACCEPTED", "REJECTED"].includes(String(profile?.mainConsent).toUpperCase())
        ? String(profile.mainConsent).toUpperCase() as "ACCEPTED" | "PARTIALLY_ACCEPTED" | "REJECTED"
        : null,
});

const getAnnouncementConsentLabel = (consent: PageState["announcementConsent"]) => {
    if (consent.mainConsent === "ACCEPTED") return "Accepted";
    if (consent.mainConsent === "PARTIALLY_ACCEPTED") return "Partially accepted";
    if (consent.mainConsent === "REJECTED") return "Rejected";
    return consent.consentTaken ? "Consent recorded" : "Not provided";
};

/* ────────────────────────────────────────────────────────── */
/*  Shared input styles                                       */
/* ────────────────────────────────────────────────────────── */
const inputCls =
    "w-full border border-[#E8E0D5] rounded-lg px-3 py-2 text-[13px] text-[#1A1A1A] bg-white placeholder-[#BEB5AA] outline-none focus:border-[#8B6914] focus:ring-2 focus:ring-[#8B6914]/10 transition";

const labelCls = "block text-[11px] font-semibold text-[#8A8A8A] mb-1";
const REVIEW_TITLE_MIN = 3;
const REVIEW_TEXT_MIN = 10;
const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
const REVIEW_MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"];
const REVIEW_RATING_LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

/* ────────────────────────────────────────────────────────── */
/*  InfoRow — used for read-only profile fields               */
/* ────────────────────────────────────────────────────────── */
const InfoRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
    <div className="flex flex-col sm:flex-row sm:items-center border-b border-[#F0EBE1] py-3.5 last:border-b-0 gap-1 sm:gap-0">
        <span className="w-full sm:w-36 text-[12px] text-[#8A8A8A] shrink-0">{label}</span>
        <span className="text-[13px] font-semibold text-[#1A1A1A] break-all">{value || "—"}</span>
    </div>
);

/* ────────────────────────────────────────────────────────── */
/*  ProfilePage                                               */
/* ────────────────────────────────────────────────────────── */
const ProfilePage: React.FC = () => {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const initialTab = (searchParams.get("tab") as Tab) || "info";
    const returnTo = searchParams.get("returnTo");

    const [user, setUser] = useState<any>(GET_USER_DATA());
    const [reviews, setReviews] = useState<ProductReview[]>([]);
    const [reviewItem, setReviewItem] = useState<OrderItem | null>(null);
    const [editingReview, setEditingReview] = useState<ProductReview | null>(null);
    const [reviewRating, setReviewRating] = useState(0);
    const [reviewTitle, setReviewTitle] = useState("");
    const [reviewText, setReviewText] = useState("");
    const [reviewFile, setReviewFile] = useState<File | null>(null);
    const [reviewError, setReviewError] = useState("");
    const [isSavingReview, setIsSavingReview] = useState(false);
    const [retryingOrderId, setRetryingOrderId] = useState<number | null>(null);
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [showLocationPicker, setShowLocationPicker] = useState(false);
    const [previewAttachment, setPreviewAttachment] = useState<{ src: string; alt: string } | null>(null);
    const { campaignsVisible } = useCampaignVisibility();
    const [utrHistory, setUtrHistory] = useState<any[]>([]);
    const [walletHistoryTab, setWalletHistoryTab] = useState<"PENDING" | "CREDIT" | "DEBIT" | "ALL">("PENDING");
    const [walletHowItWorksOpen, setWalletHowItWorksOpen] = useState(false);
    const [walletQrOpen, setWalletQrOpen] = useState(false);
    const [utrHistoryLoading, setUtrHistoryLoading] = useState(false);
    const [utrHistoryError, setUtrHistoryError] = useState("");
    const [utrSubmitting, setUtrSubmitting] = useState(false);
    const [readingBankImage, setReadingBankImage] = useState(false);
    const [bankImageErrorModal, setBankImageErrorModal] = useState("");
    const utrFileInputRef = useRef<HTMLInputElement | null>(null);
    const [utrError, setUtrError] = useState("");
    const [utrSuccess, setUtrSuccess] = useState("");
    const [walletAlert, setWalletAlert] = useState<{ message: string; type: "success" | "error" } | null>(null);
    const [utrForm, setUtrForm] = useState({
        transactionAmount: "",
        transactionDate: "",
        utrNumber: "",
        comments: "",
        file: null as File | null,
    });

    // Helpdesk Conversational & Modal State
    const [replyTextMap, setReplyTextMap] = useState<Record<number, string>>({});
    const [replyFileMap, setReplyFileMap] = useState<Record<number, File | null>>({});
    const [replyErrorMap, setReplyErrorMap] = useState<Record<number, string>>({});
    const [isReplyingTicketId, setIsReplyingTicketId] = useState<number | null>(null);
    const [selectedHistoryTicket, setSelectedHistoryTicket] = useState<HelpdeskQuery | null>(null);
    const [selectedReplyTicket, setSelectedReplyTicket] = useState<HelpdeskQuery | null>(null);

    const initialUserData = GET_USER_DATA();
    const initialContact = extractUserData(initialUserData);
    const initialProfile = initialUserData?.data?.body || initialUserData?.data?.user || initialUserData?.data || initialUserData || {};

    const [s, setS] = useState<PageState>({
        activeTab: initialTab,
        isEditingProfile: initialTab === "info" && !(initialUserData?.data?.body?.firstName || initialUserData?.firstName || "").trim(),
        isSavingProfile: false,
        isProfileLoading: false,
        isVerifyingPan: false,
        profileForm: {
            firstName: initialContact.firstName || "",
            lastName: initialContact.lastName || "",
            email: initialContact.email || "",
            alternativeNumber: initialUserData?.data?.body?.alternativeNumber || initialUserData?.alternativeNumber || "",
            whatsappNumber: initialUserData?.data?.body?.whatsappNumber || initialUserData?.whatsappNumber || "",
            mobileNumber: initialContact.mobileNumber || "",
            gender: initialUserData?.data?.body?.gender || initialUserData?.gender || "",
            panNumber: initialUserData?.data?.body?.panNumber || initialUserData?.panNumber || "",
            panVerified: initialUserData?.data?.body?.panVerified || initialUserData?.panVerified || false,
        },
        announcementConsent: getAnnouncementConsent(initialProfile),
        profileErrors: {},
        addresses: [],
        isAddressLoading: false,
        isAddingAddress: initialTab === "address" && (
            searchParams.get("add") === "true" ||
            searchParams.get("action") === "add" ||
            searchParams.get("new") === "true" ||
            searchParams.get("open") === "true"
        ),
        editingAddress: null,
        addrForm: {
            flatNo: "", landMark: "", address: "", pinCode: "",
            state: "", type: "Home", latitude: "", longitude: "",
            typeDropdownOpen: false,
        },
        addrErrors: {},
        isFetchingLocation: false,
        locationError: "",
        walletBalance: 0,
        isWalletLoading: false,
        orders: [],
        isOrdersLoading: false,
        expandedOrderId: null,
        deliveryTracking: {},
        trackingLoadingOrderId: null,
        trackingErrorOrderId: null,
        toast: null,
        deleteConfirmation: { show: false, addressId: null },
        queries: [],
        isQueriesLoading: false,
        isSubmittingQuery: false,
        queryForm: { query: '', comments: '', file: null },
        queryFormErrors: {},
        queryStatusFilter: 'PENDING',
        showQueryForm: false,
        isUploadingFile: false,
        cancellingQueryId: null,
        cancelQueryConfirmation: { show: false, queryId: null, ticketNumber: '' },
        profileIncompleteModal: false,
    });

    const patch = useCallback(
        (partial: Partial<PageState>) => setS((prev) => ({ ...prev, ...partial })),
        []
    );

    const patchAddrForm = useCallback(
        (partial: Partial<PageState["addrForm"]>) =>
            setS((prev) => ({ ...prev, addrForm: { ...prev.addrForm, ...partial } })),
        []
    );

    const patchProfile = (partial: Partial<PageState["profileForm"]>) =>
        setS((prev) => ({ ...prev, profileForm: { ...prev.profileForm, ...partial } }));

    const profileFormRef = useRef(s.profileForm);
    profileFormRef.current = s.profileForm;
    const didMountInfoFetchRef = useRef(false);

    useEffect(() => {
        const tab = searchParams.get("tab") as Tab;
        const editId = searchParams.get("editId");
        const shouldAddAddress = (tab === "address" || (!tab && s.activeTab === "address")) && (
            searchParams.get("add") === "true" ||
            searchParams.get("action") === "add" ||
            searchParams.get("new") === "true" ||
            searchParams.get("open") === "true"
        );

        if (editId && s.addresses.length > 0) {
            const target = s.addresses.find(a => String(a.id) === String(editId));
            if (target && s.editingAddress?.id !== target.id) {
                patch({ activeTab: "address", editingAddress: target, isAddingAddress: true, addrErrors: {} });
                patchAddrForm({
                    flatNo: target.flatNo, landMark: target.landMark, address: target.address,
                    pinCode: target.pinCode, state: target.state, type: target.type,
                    latitude: target.latitude, longitude: target.longitude, typeDropdownOpen: false,
                });
            }
        } else if (shouldAddAddress) {
            patch({ activeTab: "address", isAddingAddress: true, editingAddress: null, addrErrors: {} });
        } else if (tab && tab !== s.activeTab) {
            patch({ activeTab: tab, isAddingAddress: false, isEditingProfile: tab === "info" && !s.profileForm.firstName.trim() });
        }
    }, [searchParams, patch, s.activeTab, s.profileForm.firstName, s.addresses, s.editingAddress, patchAddrForm]);

    useEffect(() => {
        if (user) {
            const profile = user.data?.body || user;
            const extracted = extractUserData(user);
            const hasExistingProfile = Boolean(
                (profile.firstName && String(profile.firstName).trim()) ||
                (profile.lastName && String(profile.lastName).trim()) ||
                (extracted.email && String(extracted.email).trim())
            );
            patch({
                ...(hasExistingProfile ? { isEditingProfile: false } : {}),
                profileForm: {
                    firstName: profile.firstName || extracted.firstName || "",
                    lastName: profile.lastName || extracted.lastName || "",
                    email: extracted.email || profile.email || "",
                    alternativeNumber: profile.alternativeNumber || "",
                    whatsappNumber: profile.whatsappNumber || "",
                    mobileNumber: extracted.mobileNumber || profile.mobileNumber || profile.phone || profile.phoneNumber || "",
                    gender: profile.gender || "",
                    panNumber: profile.panNumber || "",
                    panVerified: profile.panVerified || false,
                },
                announcementConsent: getAnnouncementConsent(profile),
            });
        }
    }, [user, patch]);

    /* ── fetch helpers ── */
    const fetchProfile = useCallback(async () => {
        const userData = GET_USER_DATA();
        const uid = userData?.data?.userId || userData?.userId;
        if (!uid) return;
        patch({ isProfileLoading: true });
        try {
            const res = await getUserProfile(uid);
            const profile = res?.data?.body || res?.data?.user || res?.data || res;
            if (profile && typeof profile === "object") {
                const freshUser = {
                    ...userData,
                    data: { ...userData?.data, body: profile },
                };
                const extracted = extractUserData(freshUser);
                const resolvedMobile =
                    extracted.mobileNumber ||
                    profile.mobileNumber ||
                    profile.phone ||
                    profile.phoneNumber ||
                    extractUserData(userData).mobileNumber ||
                    "";
                if (resolvedMobile && !profile.mobileNumber) {
                    profile.mobileNumber = resolvedMobile;
                }
                const hasExistingProfile = Boolean(
                    (profile.firstName && String(profile.firstName).trim()) ||
                    (profile.lastName && String(profile.lastName).trim()) ||
                    (extracted.email && String(extracted.email).trim())
                );
                patch({
                    isEditingProfile: !hasExistingProfile,
                    profileForm: {
                        firstName: profile.firstName || extracted.firstName || "",
                        lastName: profile.lastName || extracted.lastName || "",
                        email: extracted.email || profile.email || "",
                        alternativeNumber: profile.alternativeNumber || "",
                        whatsappNumber: profile.whatsappNumber || "",
                        mobileNumber: resolvedMobile,
                        gender: profile.gender || "",
                        panNumber: profile.panNumber || "",
                        panVerified: profile.panVerified || false,
                    },
                    announcementConsent: getAnnouncementConsent(profile),
                });
                localStorage.setItem("user", JSON.stringify(freshUser));
                setUser(freshUser);
            }
        } catch (err) {
            console.error("Failed to fetch profile:", err);
        } finally {
            patch({ isProfileLoading: false });
        }
    }, [patch]);

    const loadAddresses = useCallback(async () => {
        const userData = GET_USER_DATA();
        const uid = userData?.data?.userId;
        if (!uid) return;
        patch({ isAddressLoading: true });
        try {
            const res = await fetchAddresses(uid);
            const mapped: Address[] = (res.data || res || []).map((a: any) => ({
                id: String(a.id),
                type: a.type || "Home",
                flatNo: a.flatNo || "",
                landMark: a.landMark || "",
                address: a.address || "",
                pinCode: a.pincode || "",
                state: a.state || "",
                longitude: a.longitude || "",
                latitude: a.latitude || "",
            }));
            patch({ addresses: mapped });
        } catch (err) {
            console.error("Failed to fetch addresses:", err);
        } finally {
            patch({ isAddressLoading: false });
        }
    }, [patch]);

    const fetchWalletInfo = useCallback(async () => {
        const userData = GET_USER_DATA();
        const uid = GET_STORED_USER_ID(userData);
        if (uid == null) {
            setUtrHistoryError("Unable to identify your account. Please sign in again.");
            setWalletAlert({ message: "Unable to load wallet history. Please sign in again.", type: "error" });
            return;
        }
        patch({ isWalletLoading: true });
        setUtrHistoryLoading(true);
        setUtrHistoryError("");
        try {
            const [balResult, utrResult] = await Promise.allSettled([
                fetchWalletBalance(uid),
                fetchWalletUtrDetails(uid),
            ]);

            let fallbackBalance = 0;
            if (balResult.status === "fulfilled") {
                const rawBalance = balResult.value?.data?.balance ?? balResult.value?.balance ?? 0;
                const parsedBalance = Number(rawBalance);
                fallbackBalance = Number.isFinite(parsedBalance) ? Math.round(parsedBalance * 100) / 100 : 0;
            } else {
                console.error("Failed to fetch wallet balance:", balResult.reason);
            }

            if (utrResult.status === "fulfilled") {
                const utrRes = utrResult.value;
                const rawTxAmount = utrRes?.transactionAmount ?? utrRes?.data?.transactionAmount;
                const parsedTxAmount = Number(rawTxAmount);
                const mainBalance =
                    rawTxAmount !== undefined &&
                    rawTxAmount !== null &&
                    Number.isFinite(parsedTxAmount)
                        ? Math.round(parsedTxAmount * 100) / 100
                        : fallbackBalance;
                patch({ walletBalance: mainBalance });
                const history =
                    utrRes?.walletApprovalResponseList ??
                    utrRes?.data?.walletApprovalResponseList ??
                    utrRes?.data?.content ??
                    utrRes?.content ??
                    (Array.isArray(utrRes?.data) ? utrRes.data : Array.isArray(utrRes) ? utrRes : []);
                setUtrHistory(Array.isArray(history) ? history : []);
            } else {
                patch({ walletBalance: fallbackBalance });
                console.error("Failed to fetch wallet UTR history:", utrResult.reason);
                const message = getApiErrorMessage(utrResult.reason, "Unable to load verification history.");
                setUtrHistoryError(message);
                setWalletAlert({ message, type: "error" });
                setUtrHistory([]);
            }
        } catch (err) {
            console.error("Failed to fetch wallet:", err);
        } finally {
            patch({ isWalletLoading: false });
            setUtrHistoryLoading(false);
        }
    }, [patch]);

    const normalizeParsedDate = (raw?: unknown): string => {
        if (typeof raw !== "string") return "";
        const trimmed = raw.trim();
        if (!trimmed) return "";
        if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
        const dmy = trimmed.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
        if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
        const parsed = Date.parse(trimmed);
        return Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : "";
    };

    const handleWalletFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = event.target.files?.[0] || null;
        setUtrForm((prev) => ({
            ...prev,
            file: selectedFile,
            transactionAmount: "",
            transactionDate: "",
            utrNumber: "",
        }));
        setUtrError("");
        setUtrSuccess("");
        if (!selectedFile) return;

        setReadingBankImage(true);
        try {
            const res = await readBankTransferImage(selectedFile);
            if (res?.success === false) {
                throw new Error(res?.message || "Unable to read UTR or transaction ID from the image");
            }
            const payload = res?.data ?? res;
            const rawAmount = payload?.transactionAmount ?? payload?.amount;
            const parsedAmount = Number(rawAmount);
            const hasAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
            const parsedDate = normalizeParsedDate(payload?.transactionDate ?? payload?.date);
            const rawUtr = payload?.utrNumber || payload?.transactionId || payload?.utr;
            const parsedUtr = typeof rawUtr === "string" || typeof rawUtr === "number" ? String(rawUtr).trim() : "";
            const hasUtr = Boolean(parsedUtr);

            if (!hasAmount || !hasUtr) {
                throw new Error("Unable to read amount or UTR number from the image");
            }

            setUtrForm((prev) => ({
                ...prev,
                transactionAmount: String(parsedAmount),
                transactionDate: parsedDate || "",
                utrNumber: parsedUtr,
            }));
        } catch (err) {
            const message = getApiErrorMessage(err, "Unable to read UTR or transaction ID from the image");
            setUtrForm((prev) => ({
                ...prev,
                file: null,
                transactionAmount: "",
                transactionDate: "",
                utrNumber: "",
            }));
            if (utrFileInputRef.current) {
                utrFileInputRef.current.value = "";
            }
            setBankImageErrorModal(message);
        } finally {
            setReadingBankImage(false);
        }
    };

    const handleUtrSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const userData = GET_USER_DATA();
        const uid = GET_STORED_USER_ID(userData);
        const amount = Number(utrForm.transactionAmount);

        setUtrError("");
        setUtrSuccess("");
        if (uid == null) {
            const message = "Your session has expired. Please sign in again.";
            setUtrError(message);
            setWalletAlert({ message, type: "error" });
            return;
        }
        if (!utrForm.file) {
            setUtrError("Please upload a valid payment document.");
            return;
        }
        if (!Number.isFinite(amount) || amount <= 0) {
            setUtrError("Transaction amount could not be read from the image. Please upload a clear payment screenshot.");
            return;
        }
        if (!utrForm.utrNumber.trim()) {
            setUtrError("UTR number could not be read from the image. Please upload a clear payment screenshot.");
            return;
        }
        if (!utrForm.transactionDate) {
            setUtrError("Please select the transaction date.");
            return;
        }

        setUtrSubmitting(true);
        try {
            const uploadResponse = await uploadWalletDocument(uid, utrForm.file);
            const responseData = Array.isArray(uploadResponse?.data)
                ? uploadResponse.data[0]
                : uploadResponse?.data;
            const documentId = Number(
                responseData?.documentId ??
                uploadResponse?.documentId ??
                responseData?.id ??
                uploadResponse?.id,
            );
            if (!Number.isInteger(documentId) || documentId <= 0) {
                throw new Error("The document upload did not return a valid document ID.");
            }

            await saveWalletUtrDetails({
                userId: uid,
                transactionAmount: amount,
                transactionDate: new Date(`${utrForm.transactionDate}T00:00:00`).toISOString(),
                documentId,
                utrNumber: utrForm.utrNumber.trim(),
                ...(utrForm.comments.trim() ? { comments: utrForm.comments.trim() } : {}),
            });

            setUtrForm({ transactionAmount: "", transactionDate: "", utrNumber: "", comments: "", file: null });
            if (utrFileInputRef.current) {
                utrFileInputRef.current.value = "";
            }
            const message = "UTR details submitted successfully. Verification status will appear below.";
            setUtrSuccess(message);
            setWalletAlert({ message, type: "success" });
            await fetchWalletInfo();
        } catch (err) {
            const message = getApiErrorMessage(err, "Unable to submit UTR details.");
            setUtrError(message);
            setWalletAlert({ message, type: "error" });
        } finally {
            setUtrSubmitting(false);
        }
    };

    const loadOrders = useCallback(async () => {
        const userData = GET_USER_DATA();
        const uid = userData?.data?.userId;
        if (!uid) return;
        patch({ isOrdersLoading: true });
        try {
            const [data, ratingData] = await Promise.all([
                fetchUserOrders(uid),
                fetchMyRatings().catch(() => ({ content: [] as ProductReview[] })),
            ]);
            patch({ orders: data });
            setReviews(ratingData.content || []);
        } catch (err) {
            console.error("Failed to fetch orders:", err);
        } finally {
            patch({ isOrdersLoading: false });
        }
    }, [patch]);

    const loadQueries = useCallback(async (statusOverride?: string) => {
        const userData = GET_USER_DATA();
        const uid = userData?.data?.userId;
        if (!uid) return;
        patch({ isQueriesLoading: true });
        try {
            const res = await getAllQueries({
                userId: uid,
                queryStatus: statusOverride ?? s.queryStatusFilter,
                page: 0,
                size: 20,
            });
            const queries = Array.isArray(res?.data)
                ? res.data
                : res?.data?.content || res?.content || [];
            patch({ queries });
        } catch (err) {
            console.error('Failed to fetch queries:', err);
        } finally {
            patch({ isQueriesLoading: false });
        }
    }, [patch, s.queryStatusFilter]);

    // Always fetch profile on mount so all tabs have fresh details
    useEffect(() => {
        didMountInfoFetchRef.current = true;
        fetchProfile();
    }, [fetchProfile]);

    const [myPrizes, setMyPrizes] = useState<MyPrize[]>([]);
    const [loadingPrizes, setLoadingPrizes] = useState(false);
    const [claimingPrize, setClaimingPrize] = useState<MyPrize | null>(null);

    const loadMyPrizes = useCallback(async () => {
        setLoadingPrizes(true);
        try {
            const res = await fetchMyPrizes(0, 30);
            setMyPrizes(res?.content ?? []);
        } catch {
            setMyPrizes([]);
        } finally {
            setLoadingPrizes(false);
        }
    }, []);

    useEffect(() => {
        if (s.activeTab === "info") {
            if (didMountInfoFetchRef.current) {
                didMountInfoFetchRef.current = false;
            } else {
                fetchProfile();
            }
        }
        if (s.activeTab === "address") loadAddresses();
        if (s.activeTab === "wallet") fetchWalletInfo();
        if (s.activeTab === "orders") loadOrders();
        if (s.activeTab === "rewards" && campaignsVisible) void loadMyPrizes();
        if (s.activeTab === "support") {
            loadQueries();
            if (!profileFormRef.current.email || !profileFormRef.current.mobileNumber) {
                fetchProfile();
            }
        }
    }, [s.activeTab, fetchProfile, loadAddresses, fetchWalletInfo, loadOrders, loadQueries, loadMyPrizes]);

    /* ── actions ── */
    const validatePan = (pan: string): boolean => {
        const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
        return panRegex.test(pan);
    };

    const handleSaveProfile = async () => {
        const userData = GET_USER_DATA();
        const uid = userData?.data?.userId || userData?.userId;
        if (!uid) return;

        const { profileForm } = s;
        const errors: Record<string, string> = {};

        // Required field validations
        const validatePersonName = (raw: string, label: string): string => {
            const trimmed = raw.trim();
            if (!trimmed) return `${label} is required`;
            if (trimmed.length < 2) return `${label} must be at least 2 characters`;
            if (!/^[A-Za-z][A-Za-z\s.'-]{1,49}$/.test(trimmed)) {
                return `${label} should contain only letters`;
            }
            return "";
        };

        const firstNameError = validatePersonName(profileForm.firstName, "First name");
        if (firstNameError) errors.firstName = firstNameError;

        const lastNameError = validatePersonName(profileForm.lastName, "Last name");
        if (lastNameError) errors.lastName = lastNameError;

        const trimmedEmail = profileForm.email.trim();
        if (!trimmedEmail) {
            errors.email = "Email is required";
        } else if (!validateEmail(trimmedEmail)) {
            errors.email = "Invalid email format";
        }
        if (!profileForm.alternativeNumber.trim()) {
            errors.alternativeNumber = "Alternative number is required";
        } else if (!validateMobileNumber(profileForm.alternativeNumber)) {
            errors.alternativeNumber = "Invalid mobile number (10 digits, starting with 6-9)";
        } else if (
            profileForm.mobileNumber.trim() &&
            profileForm.alternativeNumber.trim() === profileForm.mobileNumber.trim()
        ) {
            errors.alternativeNumber = "Alternative number must be different from mobile number";
        }
        const normalizedGender = profileForm.gender.trim().toLowerCase();
        if (!normalizedGender) {
            errors.gender = "Gender is required";
        } else if (normalizedGender !== "male" && normalizedGender !== "female") {
            errors.gender = "Please select a valid gender";
        }

        // Required PAN validation
        const normalizedPanInput = profileForm.panNumber.trim().toUpperCase();
        if (!normalizedPanInput) {
            errors.panNumber = "PAN number is required";
        } else if (!validatePan(normalizedPanInput)) {
            errors.panNumber = "Invalid PAN format (e.g., ABCDE1234F)";
        }

        // Optional WhatsApp number validation
        if (profileForm.whatsappNumber.trim() && !validateMobileNumber(profileForm.whatsappNumber)) {
            errors.whatsappNumber = "Invalid mobile number (10 digits, starting with 6-9)";
        }

        if (Object.keys(errors).length) {
            patch({ profileErrors: errors, toast: { message: "Please fix the errors in the form", type: "error" } });
            return;
        }

        patch({ isSavingProfile: true, profileErrors: {} });
        try {
            const saveRes = await saveUserProfile({
                userId: uid,
                email: profileForm.email,
                alternativeNumber: profileForm.alternativeNumber,
                whatsappNumber: profileForm.whatsappNumber,
                firstName: profileForm.firstName,
                lastName: profileForm.lastName,
                gender: profileForm.gender,
                panNumber: profileForm.panNumber.trim() ? profileForm.panNumber.trim().toUpperCase() : "",
            });
            const savedBody = saveRes?.data?.body || saveRes?.data || saveRes || {};
            const savedExtracted = extractUserData(savedBody);
            const resolvedMobile =
                savedExtracted.mobileNumber ||
                profileForm.mobileNumber ||
                extractUserData(userData).mobileNumber ||
                "";
            const normalizedPan = profileForm.panNumber.trim() ? profileForm.panNumber.trim().toUpperCase() : "";

            const updatedUser = JSON.parse(JSON.stringify(userData || {}));
            if (updatedUser.data) {
                updatedUser.data.body = {
                    ...(updatedUser.data.body || {}),
                    ...(typeof savedBody === "object" && savedBody ? savedBody : {}),
                    firstName: profileForm.firstName,
                    lastName: profileForm.lastName,
                    email: profileForm.email,
                    alternativeNumber: profileForm.alternativeNumber,
                    whatsappNumber: profileForm.whatsappNumber,
                    gender: profileForm.gender,
                    panNumber: normalizedPan,
                    ...(resolvedMobile ? { mobileNumber: resolvedMobile } : {}),
                };
            } else {
                updatedUser.firstName = profileForm.firstName;
                updatedUser.lastName = profileForm.lastName;
                updatedUser.email = profileForm.email;
                updatedUser.alternativeNumber = profileForm.alternativeNumber;
                updatedUser.whatsappNumber = profileForm.whatsappNumber;
                updatedUser.gender = profileForm.gender;
                updatedUser.panNumber = normalizedPan;
                if (resolvedMobile) updatedUser.mobileNumber = resolvedMobile;
            }
            localStorage.setItem("user", JSON.stringify(updatedUser));
            setUser(updatedUser);
            patch({
                isEditingProfile: false,
                profileForm: {
                    ...profileForm,
                    mobileNumber: resolvedMobile,
                    panNumber: normalizedPan,
                },
                toast: { message: "Profile updated successfully", type: "success" },
            });
            if (returnTo === "cart") { setTimeout(() => navigate("/physical-gold/cart"), 800); }
            else if (returnTo === "support") { setTimeout(() => { setSearchParams({ tab: "support" }); patch({ activeTab: "support" }); }, 800); }
            else if (returnTo && returnTo.startsWith("/")) { setTimeout(() => navigate(returnTo), 800); }
        } catch (err) {
            console.error("Failed to save profile:", err);
            const message = getApiErrorMessage(err, "Unable to save profile. Please try again.");
            const profileErrors: Record<string, string> = /whatsapp/i.test(message)
                ? { whatsappNumber: message }
                : {};
            patch({ profileErrors, toast: { message, type: "error" } });
        } finally {
            patch({ isSavingProfile: false, isVerifyingPan: false });
        }
    };

    const handleSaveAddr = async () => {
        const { addrForm, editingAddress } = s;
        const errors: Record<string, string> = {};

        // Required field validations
        if (!addrForm.flatNo.trim()) {
            errors.flatNo = "Flat No / House No is required";
        } else if (addrForm.flatNo.trim().length < 2) {
            errors.flatNo = "Flat No must be at least 2 characters";
        }
        if (!addrForm.landMark.trim()) {
            errors.landMark = "Landmark is required";
        } else if (addrForm.landMark.trim().length < 3) {
            errors.landMark = "Landmark must be at least 3 characters";
        }
        if (!addrForm.address.trim()) {
            errors.address = "Complete address is required";
        } else if (addrForm.address.trim().length < 10) {
            errors.address = "Address must be at least 10 characters";
        }
        const pinErr = getPincodeError(addrForm.pinCode);
        if (pinErr) errors.pinCode = pinErr;
        if (!addrForm.state.trim()) {
            errors.state = "State is required";
        } else if (!/^[a-zA-Z\s]+$/.test(addrForm.state.trim())) {
            errors.state = "State must contain only letters";
        } else if (addrForm.state.trim().length < 3) {
            errors.state = "Please enter a valid state name";
        }

        const duplicateAddress = s.addresses.some((savedAddress) =>
            savedAddress.id !== editingAddress?.id &&
            normaliseAddress(savedAddress) === normaliseAddress(addrForm),
        );
        if (duplicateAddress) {
            errors.address = "This address is already saved";
        }

        if (Object.keys(errors).length) {
            patch({ addrErrors: errors, toast: { message: "Please fix the errors in the form", type: "error" } });
            return;
        }

        const userData = GET_USER_DATA();
        const uid = userData?.data?.userId;
        if (!uid) return;

        // Always re-geocode on edit; geocode if lat/lng missing on new address
        let lat = addrForm.latitude;
        let lng = addrForm.longitude;
        const shouldGeocode = editingAddress || !lat || !lng;
        if (shouldGeocode) {
            const query = [addrForm.flatNo, addrForm.landMark, addrForm.address, addrForm.pinCode, addrForm.state].filter(Boolean).join(", ");
            try {
                const res = await fetch(
                    `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${GOOGLE_API_KEY}`
                );
                const data = await res.json();
                if (data.status === "OK" && data.results?.[0]?.geometry?.location) {
                    lat = String(data.results[0].geometry.location.lat);
                    lng = String(data.results[0].geometry.location.lng);
                    patchAddrForm({ latitude: lat, longitude: lng });
                }
            } catch (err) {
                console.error("Geocoding failed on save:", err);
            }
        }

        const payload = {
            id: editingAddress?.id,
            userId: uid,
            flatNo: addrForm.flatNo,
            address: addrForm.address,
            state: addrForm.state,
            pinCode: addrForm.pinCode,
            landMark: addrForm.landMark,
            longitude: lng || "",
            latitude: lat || "",
        };

        patch({ isAddressLoading: true, addrErrors: {} });
        try {
            if (editingAddress) await updateAddress(payload);
            else await addAddress(payload);
            await loadAddresses();
            patch({
                isAddingAddress: false, editingAddress: null,
                addrForm: { flatNo: "", landMark: "", address: "", pinCode: "", state: "", type: "Home", latitude: "", longitude: "", typeDropdownOpen: false },
                toast: { message: editingAddress ? "Address updated successfully" : "Address added successfully", type: "success" },
            });
            if (returnTo === "cart") {
                setTimeout(() => navigate("/physical-gold/cart"), 800);
            } else if (returnTo && returnTo.startsWith("/")) {
                setTimeout(() => navigate(returnTo), 800);
            }
        } catch (err) {
            console.error("Failed to save address:", err);
            const message = getApiErrorMessage(err, "Failed to save address. Please try again.");
            patch({
                addrErrors: /pin\s*code|pincode|postal/i.test(message) ? { pinCode: message } : {},
                toast: { message, type: "error" },
            });
        } finally {
            patch({ isAddressLoading: false });
        }
    };

    const handleEditAddress = (addr: Address) => {
        patch({ editingAddress: addr, isAddingAddress: true, addrErrors: {} });
        patchAddrForm({
            flatNo: addr.flatNo, landMark: addr.landMark, address: addr.address,
            pinCode: addr.pinCode, state: addr.state, type: addr.type,
            latitude: addr.latitude, longitude: addr.longitude, typeDropdownOpen: false,
        });
    };

    const GOOGLE_API_KEY = "AIzaSyAM29otTWBIAefQe6mb7f617BbnXTHtN0M";

    const geocodeAddressFields = async () => {
        const { flatNo, landMark, address, pinCode, state } = s.addrForm;
        if (!flatNo.trim() || !address.trim() || !pinCode.trim() || !state.trim()) return;
        const query = [flatNo, landMark, address, pinCode, state].filter(Boolean).join(", ");
        try {
            const res = await fetch(
                `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${GOOGLE_API_KEY}`
            );
            const data = await res.json();
            if (data.status === "OK" && data.results?.[0]?.geometry?.location) {
                const { lat, lng } = data.results[0].geometry.location;
                patchAddrForm({ latitude: String(lat), longitude: String(lng) });
                patch({ addrErrors: removeErrorKey(s.addrErrors, "latitude") });
            }
        } catch (err) {
            console.error("Geocoding failed:", err);
        }
    };

    /* ── Parse Google geocode result into address fields ── */
    const parseGeocodeResult = (result: any) => {
        const components: any[] = result.address_components || [];
        const getAll = (type: string) =>
            components.filter((c) => c.types.includes(type)).map((c) => c.long_name);
        const get = (type: string) => getAll(type)[0] || "";

        const premises = getAll("premise");
        const streetNumber = get("street_number");
        const route = get("route");
        const neighborhood = get("neighborhood");
        const sublocality3 = get("sublocality_level_3");
        const sublocality2 = get("sublocality_level_2");
        const sublocality1 = get("sublocality_level_1");
        const locality = get("locality");
        const district = get("administrative_area_level_3") || get("administrative_area_level_2");
        const state = get("administrative_area_level_1");
        const pinCode = get("postal_code");

        // flatNo: all premise values joined (e.g. "Indu Fortune Fields Villa-251, 251") or street number
        const flatNo = premises.length ? premises.join(", ") : ([streetNumber].filter(Boolean).join(", ") || sublocality2 || "");
        // landmark: route or neighborhood/sublocality
        const landMark = route || neighborhood || sublocality3 || sublocality1 || "";
        // address: strip country + state + pincode from formatted_address for a clean full address
        const formatted = (result.formatted_address || "");
        const address = formatted
            .replace(/,?\s*India$/, "")
            .replace(/,?\s*[A-Z]{2}\s+\d{6}/, "")
            .replace(/,?\s*Telangana/, "")
            .replace(/,?\s*[A-Za-z\s]+\s+\d{6}/, "")
            .trim()
            .replace(/,$/, "")
            .trim();

        return { flatNo, landMark, address, pinCode, state, locality: locality || district };
    };

    const fetchCurrentLocation = () => {
        if (!navigator.geolocation) {
            patch({
                isFetchingLocation: false,
                toast: { message: "Geolocation is not supported by your browser", type: "error" }
            });
            return;
        }

        patch({ isFetchingLocation: true, locationError: "" });
        let completed = false;
        const finish = (updates: Partial<PageState>) => {
            if (completed) return;
            completed = true;
            window.clearTimeout(safetyTimer);
            patch({ ...updates, isFetchingLocation: false });
        };
        const safetyTimer = window.setTimeout(() => {
            finish({
                locationError: "Location request timed out",
                toast: { message: "Location request timed out. Check your device location settings and try again.", type: "error" }
            });
        }, 16000);

        navigator.geolocation.getCurrentPosition(
            async (position) => {
                if (completed) return;
                const lat = position.coords.latitude.toString();
                const lng = position.coords.longitude.toString();
                patchAddrForm({ latitude: lat, longitude: lng });

                // Reverse geocode to fill address fields
                try {
                    const res = await fetch(
                        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${GOOGLE_API_KEY}`
                    );
                    const data = await res.json();
                    if (data.status === "OK" && data.results?.[0]) {
                        const parsed = parseGeocodeResult(data.results[0]);
                        patchAddrForm({
                            latitude: lat,
                            longitude: lng,
                            ...(parsed.flatNo && { flatNo: parsed.flatNo }),
                            ...(parsed.landMark && { landMark: parsed.landMark }),
                            ...(parsed.address && { address: parsed.address }),
                            ...(parsed.pinCode && { pinCode: parsed.pinCode }),
                            ...(parsed.state && { state: parsed.state }),
                        });
                        const nextErrors = { ...s.addrErrors };
                        delete nextErrors.latitude;
                        finish({
                            locationError: "",
                            addrErrors: nextErrors,
                            toast: { message: "Location detected — please review and confirm the filled details", type: "success" }
                        });
                    } else {
                        finish({
                            locationError: "",
                            addrErrors: { ...s.addrErrors },
                            toast: { message: "Location captured. Address details could not be auto-filled — please enter them manually.", type: "success" }
                        });
                    }
                } catch {
                    finish({
                        locationError: "",
                        toast: { message: "Location captured. Could not fetch address details — please fill them manually.", type: "success" }
                    });
                }
            },
            (error) => {
                console.error("Geolocation error:", error);
                const messages: Record<number, string> = {
                    1: "Location permission was denied. Allow location access in your browser settings.",
                    2: "Your current location is unavailable. Check your device location settings.",
                    3: "Location request timed out. Move to an area with a better GPS signal and try again.",
                };
                const message = messages[error.code] || "Failed to get your current location. Please try again.";
                finish({
                    locationError: message,
                    toast: { message, type: "error" }
                });
            },
            {
                enableHighAccuracy: true,
                timeout: 15000,
                maximumAge: 30000,
            }
        );
    };

    /* ── Pincode lookup: auto-fill state only on valid 6-digit pin ── */
    const lookupPincode = async (pin: string) => {
        if (!validatePincode(pin)) return;
        try {
            const res = await fetch(
                `https://maps.googleapis.com/maps/api/geocode/json?address=${pin},India&key=${GOOGLE_API_KEY}`
            );
            const data = await res.json();
            if (data.status === "OK" && data.results?.[0]) {
                const parsed = parseGeocodeResult(data.results[0]);
                if (parsed.state) {
                    patchAddrForm({ state: parsed.state });
                    patch({ addrErrors: removeErrorKey(s.addrErrors, "state") });
                }
            }
        } catch {
            // silent — pincode lookup is best-effort
        }
    };

    const handleLocationPicked = (result: LocationPickerResult) => {
        patchAddrForm({
            latitude: result.latitude,
            longitude: result.longitude,
            ...(result.flatNo ? { flatNo: result.flatNo } : {}),
            ...(result.landMark ? { landMark: result.landMark } : {}),
            ...(result.fullAddress ? { address: result.fullAddress } : {}),
            ...(result.pinCode ? { pinCode: result.pinCode } : {}),
            ...(result.state ? { state: result.state } : {}),
        });
        setS((prev) => ({
            ...prev,
            isAddingAddress: true,
            addrErrors: Object.fromEntries(
                Object.entries(prev.addrErrors).filter(
                    ([k]) => !["flatNo", "landMark", "address", "pinCode", "state", "latitude", "longitude"].includes(k)
                )
            ),
            toast: { message: "Location pinned from map! Please verify house/flat details.", type: "success" },
        }));
        setShowLocationPicker(false);
    };

    const cancelAddrForm = () => {
        setShowLocationPicker(false);
        patch({
            isAddingAddress: false, editingAddress: null, addrErrors: {},
            isFetchingLocation: false, locationError: "",
            addrForm: { flatNo: "", landMark: "", address: "", pinCode: "", state: "", type: "Home", latitude: "", longitude: "", typeDropdownOpen: false },
        });
    };

    const handleDeleteAddress = async (addressId: string) => {
        const userData = GET_USER_DATA();
        const uid = userData?.data?.userId;
        if (!uid) return;

        patch({ isAddressLoading: true, deleteConfirmation: { show: false, addressId: null } });
        try {
            await deleteAddress(uid, addressId);
            await loadAddresses();
            patch({ toast: { message: "Address deleted successfully", type: "success" } });
        } catch (err) {
            console.error("Failed to delete address:", err);
            patch({ toast: { message: getApiErrorMessage(err, "Failed to delete address. Please try again."), type: "error" } });
        } finally {
            patch({ isAddressLoading: false });
        }
    };

    const loadDeliveryTracking = async (orderId: number) => {
        if (s.deliveryTracking[orderId] || s.trackingLoadingOrderId === orderId) return;
        const userData = GET_USER_DATA();
        const userId = userData?.data?.userId || userData?.userId;
        if (!userId) return;

        patch({ trackingLoadingOrderId: orderId, trackingErrorOrderId: null });
        try {
            const tracking = await fetchOrderDeliveryTracking(orderId, userId);
            patch({ deliveryTracking: { ...s.deliveryTracking, [orderId]: tracking } });
        } catch (error) {
            console.error("Failed to fetch delivery tracking:", error);
            patch({ trackingErrorOrderId: orderId });
        } finally {
            patch({ trackingLoadingOrderId: null });
        }
    };

    const toggleOrderExpand = (orderId: number) => {
        const isClosing = s.expandedOrderId === orderId;
        patch({ expandedOrderId: isClosing ? null : orderId });
        const currentOrder = s.orders.find((o) => o.orderId === orderId);
        if (!isClosing && currentOrder?.paymentStatus !== 'PENDING') {
            loadDeliveryTracking(orderId);
        }
    };

    const handleRetryPayment = async (order: Order) => {
        setRetryingOrderId(order.orderId);
        try {
            const res = await retryOrderPayment(order.orderId);
            if (res?.success && res?.data?.paymentSessionId) {
                const cashfree = await load({ mode: getCashfreeMode() });
                const txnId = res.data.transactionId;
                const paymentSessionId = res.data.paymentSessionId;
                cashfree.checkout({
                    paymentSessionId,
                    redirectTarget: "_self",
                    returnUrl: `${window.location.origin}/physical-gold/payment-status?order_id=${txnId}&internal_id=${order.orderId}&order_number=${order.orderNumber}`,
                });
            } else {
                patch({
                    toast: {
                        message: res?.message || "Failed to generate payment session",
                        type: "error",
                    },
                });
            }
        } catch (err: any) {
            console.error("Payment retry failed:", err);
            patch({
                toast: {
                    message: getApiErrorMessage(err, "Payment retry failed. Please try again."),
                    type: "error",
                },
            });
        } finally {
            setRetryingOrderId(null);
        }
    };

    const openProductReview = async (item: OrderItem) => {
        const existing = reviews.find((review) => review.productId === item.productId);
        setReviewItem(item);
        setEditingReview(existing || null);
        setReviewRating(existing?.rating || 0);
        setReviewTitle(existing?.title || "");
        setReviewText(existing?.reviewText || "");
        setReviewFile(null);
        setReviewError("");
        if (existing) {
            try {
                const [freshReview, media] = await Promise.all([
                    fetchRating(existing.id),
                    fetchRatingMedia(existing.id).catch(() => existing.media || []),
                ]);
                const completeReview = { ...freshReview, media };
                setEditingReview(completeReview);
                setReviewRating(completeReview.rating);
                setReviewTitle(completeReview.title || "");
                setReviewText(completeReview.reviewText || "");
            } catch {
                setReviewError("We could not refresh this review, but you can still edit the saved version below.");
            }
        }
    };

    const selectReviewFile = (file: File | null) => {
        setReviewError("");
        if (!file) { setReviewFile(null); return; }
        if (!REVIEW_MEDIA_TYPES.includes(file.type)) {
            setReviewFile(null); setReviewError("Use a JPG, PNG, WebP, MP4, or WebM file."); return;
        }
        const maxBytes = file.type.startsWith("video/") ? VIDEO_MAX_BYTES : IMAGE_MAX_BYTES;
        if (file.size > maxBytes) {
            setReviewFile(null); setReviewError(file.type.startsWith("video/") ? "Video must be 50 MB or smaller." : "Image must be 10 MB or smaller."); return;
        }
        setReviewFile(file);
    };

    const closeProductReview = () => {
        if (isSavingReview) return;
        setReviewItem(null); setEditingReview(null); setReviewError("");
    };

    const saveProductReview = async () => {
        if (!reviewItem || reviewRating < 1) { setReviewError("Please select a star rating."); return; }
        if (reviewTitle.trim().length < REVIEW_TITLE_MIN) { setReviewError(`Review title must be at least ${REVIEW_TITLE_MIN} characters.`); return; }
        if (reviewText.trim().length < REVIEW_TEXT_MIN) { setReviewError(`Review must be at least ${REVIEW_TEXT_MIN} characters.`); return; }
        const orderItemId = reviewItem.orderItemId ?? reviewItem.id;
        if (!editingReview && !orderItemId) { setReviewError("Order item information is unavailable. Refresh My Orders and try again."); return; }
        try {
            setIsSavingReview(true); setReviewError("");
            const saved = editingReview
                ? await updateRating(editingReview.id, { rating: reviewRating, title: reviewTitle.trim(), reviewText: reviewText.trim() })
                : await createRating({ orderItemId: orderItemId!, rating: reviewRating, title: reviewTitle.trim(), reviewText: reviewText.trim() });
            let mediaUploadFailed = false;
            if (reviewFile) {
                try { await uploadRatingMedia(saved.id, reviewFile, saved.media?.length || 0); }
                catch { mediaUploadFailed = true; }
            }
            const refreshed = await fetchMyRatings().catch(() => null);
            setReviews(refreshed?.content || [saved, ...reviews.filter((review) => review.id !== saved.id)]);
            setReviewItem(null); setEditingReview(null);
            patch({ toast: { message: mediaUploadFailed ? "Review saved, but the media upload failed. You can edit the review and try again." : editingReview ? "Review updated successfully" : "Thank you! Your review was submitted for moderation.", type: mediaUploadFailed ? "error" : "success" } });
        } catch (error) {
            const message = error instanceof Error ? error.message : "Unable to save your review.";
            setReviewError(message.includes("has not been delivered") ? "You can review this product after the order has been delivered." : message);
        } finally { setIsSavingReview(false); }
    };

    const handleOpenQueryForm = () => {
        const userData = GET_USER_DATA();
        const extracted = extractUserData(userData);
        const email = s.profileForm.email || extracted.email || "";
        const mobileNumber = s.profileForm.mobileNumber || extracted.mobileNumber || "";

        patch({
            showQueryForm: true,
            queryFormErrors: {},
            profileForm: {
                ...s.profileForm,
                email,
                mobileNumber,
            },
        });

        if (!email || !mobileNumber) {
            fetchProfile();
        }
    };

    const handleSubmitQuery = async () => {
        const userData = GET_USER_DATA();
        const uid = userData?.data?.userId || userData?.userId;
        if (!uid) return;

        const errors: Record<string, string> = {};
        const query = s.queryForm.query.trim();
        const extracted = extractUserData(userData);
        const email = (s.profileForm.email || extracted.email || '').trim();
        const mobileNumber = (s.profileForm.mobileNumber || extracted.mobileNumber || '').trim();

        if (!email) errors.email = 'Email is required.';
        else if (!validateEmail(email)) errors.email = 'Enter a valid email address.';
        if (!mobileNumber) errors.mobileNumber = 'Mobile number is required.';
        else if (!validateMobileNumber(mobileNumber)) errors.mobileNumber = 'Enter a valid 10-digit mobile number.';
        if (!query) errors.query = 'Please describe your issue or question.';
        else if (query.length < 10) errors.query = 'Query must contain at least 10 characters.';

        if (Object.keys(errors).length > 0) {
            patch({ queryFormErrors: errors, toast: { message: 'Please correct the highlighted fields.', type: 'error' } });
            return;
        }

        patch({ isSubmittingQuery: true, queryFormErrors: {} });
        try {
            const result = await writeQuery({
                userId: uid,
                query,
                email: email,
                ticketId: 0,
                issueResolved: false,
            });

            let attachmentUploaded = true;
            if (s.queryForm.file) {
                patch({ isUploadingFile: true });
                try {
                    // The upload API calls this queryId, but it expects writeQuery's ticketId.
                    await uploadQueryScreenshot(uid, result.ticketId, s.queryForm.file);
                } catch (uploadErr) {
                    console.error('File upload failed:', uploadErr);
                    attachmentUploaded = false;
                } finally {
                    patch({ isUploadingFile: false });
                }
            }

            patch({
                queryForm: { query: '', comments: '', file: null },
                queryFormErrors: {},
                showQueryForm: false,
                queryStatusFilter: 'PENDING',
                toast: attachmentUploaded
                    ? { message: s.queryForm.file ? `Query ${result.randomTicketId || `#${result.ticketId}`} and attachment submitted successfully!` : `Query ${result.randomTicketId || `#${result.ticketId}`} submitted successfully!`, type: 'success' }
                    : { message: 'Query submitted, but the attachment could not be uploaded. Please keep your ticket number and try again later.', type: 'error' },
            });
            // Newly raised queries are pending, so refresh that list explicitly.
            await loadQueries('PENDING');
        } catch (err) {
            console.error('Failed to submit query:', err);
            patch({ toast: { message: getApiErrorMessage(err, 'Failed to submit query. Please try again.'), type: 'error' } });
        } finally {
            patch({ isSubmittingQuery: false });
        }
    };

    const handleReplyToQuery = async (ticketId: number, queryItem: HelpdeskQuery) => {
        const userData = GET_USER_DATA();
        const uid = userData?.data?.userId;
        if (!uid) return;

        // Check if ticket is resolved
        if (queryItem.queryStatus === 'COMPLETED' || queryItem.issueResolved === true) {
            patch({ toast: { message: 'This ticket has been marked as resolved and cannot be continued.', type: 'error' } });
            return;
        }

        const replyContent = (replyTextMap[ticketId] || '').trim();
        if (!replyContent) {
            setReplyErrorMap(prev => ({ ...prev, [ticketId]: 'Please enter a reply message.' }));
            return;
        }

        setIsReplyingTicketId(ticketId);
        setReplyErrorMap(prev => ({ ...prev, [ticketId]: '' }));

        try {
            const userEmail = s.profileForm.email || userData?.data?.email || userData?.email || '';
            await writeQuery({
                userId: uid,
                query: replyContent,
                email: userEmail,
                ticketId: ticketId,
                issueResolved: false,
            });

            const replyFile = replyFileMap[ticketId];
            if (replyFile) {
                try {
                    await uploadQueryScreenshot(uid, ticketId, replyFile);
                } catch (uploadErr) {
                    console.error('Reply file upload failed:', uploadErr);
                }
            }

            setReplyTextMap(prev => ({ ...prev, [ticketId]: '' }));
            setReplyFileMap(prev => ({ ...prev, [ticketId]: null }));

            patch({
                toast: { message: 'Your reply has been sent successfully.', type: 'success' },
            });

            // Reload queries to show the updated conversational thread
            await loadQueries(s.queryStatusFilter);
        } catch (err) {
            console.error('Failed to reply to ticket:', err);
            patch({
                toast: { message: getApiErrorMessage(err, 'Failed to send reply. Please try again.'), type: 'error' },
            });
        } finally {
            setIsReplyingTicketId(null);
        }
    };

    const getTicketHistoryRows = (q: HelpdeskQuery) => {
        const rows: Array<{
            sno: number;
            resolvedBy: string;
            date: string;
            comments: string;
            documents?: any[];
        }> = [];

        // 1. Subsequent replies in userPendingQueries (filtered for duplicates)
        const pending = (q.userPendingQueries || []).filter((pq: any) => {
            const text = (pq.pendingComments || pq.message || '')?.trim();
            const isAdmin = String(pq.resolvedBy || '').toUpperCase() === 'ADMIN';
            if (!isAdmin && text === q.query?.trim()) {
                return false;
            }
            return true;
        });

        pending.forEach((pq: any) => {
            const isAdmin = String(pq.resolvedBy || '').toUpperCase() === 'ADMIN';
            rows.push({
                sno: rows.length + 1,
                resolvedBy: isAdmin ? (pq.resolvedBy?.toLowerCase() || 'admin') : 'You',
                date: formatNumericDate(pq.resolvedOn || pq.createdAt),
                comments: pq.pendingComments || pq.message || '',
                documents: pq.documents || [],
            });
        });

        // 2. Final admin resolution comments (if present and not already in pending)
        const adminDocs = (q.userDocuments || []).filter((d: any) => d.adminUploadedFilePath || d.adminDocumentId);
        if (q.comments && !pending.some(pq => (pq.pendingComments || pq.message)?.trim() === q.comments?.trim())) {
            rows.push({
                sno: rows.length + 1,
                resolvedBy: q.resolvedBy?.toLowerCase() || 'admin',
                date: formatNumericDate(q.resolvedOn || q.createdAt),
                comments: q.comments,
                documents: adminDocs,
            });
        }

        return rows;
    };

    const handleCancelQuery = async (queryId: number) => {
        const userData = GET_USER_DATA();
        const uid = userData?.data?.userId;
        if (!uid) return;

        patch({ cancellingQueryId: queryId });
        try {
            await cancelQuery(queryId, uid);
            patch({
                toast: { message: 'Query cancelled successfully.', type: 'success' },
                cancelQueryConfirmation: { show: false, queryId: null, ticketNumber: '' },
            });
            await loadQueries();
        } catch (err) {
            console.error('Failed to cancel query:', err);
            patch({ toast: { message: getApiErrorMessage(err, 'Failed to cancel query. Please try again.'), type: 'error' } });
        } finally {
            patch({ cancellingQueryId: null });
        }
    };

    const handleLogout = async () => {
        setIsLoggingOut(true);
        try {
            const stored = localStorage.getItem("user");
            if (stored) {
                const ud = JSON.parse(stored);
                if (ud.data?.accessToken) {
                    await logout(ud.data.accessToken);
                }
            }
        } catch (e) {
            console.error("Logout failed:", e);
        } finally {
            TokenManager.getInstance().clearTokens();
            setShowLogoutConfirm(false);
            setIsLoggingOut(false);
            navigate("/login", { replace: true });
        }
    };

    const headerContact = extractUserData(user);
    const displayName = user
        ? `${s.profileForm.firstName || headerContact.firstName || ""} ${s.profileForm.lastName || headerContact.lastName || ""}`.trim() || "My Account"
        : "My Account";

    const displayEmail = s.profileForm.email || headerContact.email || "";
    const displayPhone = s.profileForm.mobileNumber || headerContact.mobileNumber || "";
    const isSupportEmailLocked = Boolean(headerContact.email && validateEmail(headerContact.email));
    const isSupportMobileLocked = Boolean(headerContact.mobileNumber && validateMobileNumber(headerContact.mobileNumber));

    const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
        { id: "info", label: "Profile", icon: User },
        { id: "orders", label: "My Orders", icon: Package },
        { id: "address", label: "Address", icon: MapPin },
        ...(campaignsVisible ? [{ id: "rewards" as Tab, label: "My Prizes", icon: Trophy }] : []),
        { id: "wallet", label: "Wallet", icon: Wallet },
        { id: "support", label: "Write to Us", icon: MessageSquare },
    ];

    return (
        <div className="min-h-screen bg-[#F5F2EE] text-[#1A1A1A]">
            <PhysicalGoldHeader />

            {/* Toast */}
            {s.toast && (
                <Toast
                    message={s.toast.message}
                    type={s.toast.type}
                    onClose={() => patch({ toast: null })}
                />
            )}

            {walletAlert && (
                <div
                    className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/55 px-4 backdrop-blur-xs"
                    role="presentation"
                    onMouseDown={() => setWalletAlert(null)}
                >
                    <div
                        className="w-full max-w-sm rounded-2xl border border-[#E8E0D5] bg-white p-5 shadow-2xl animate-in fade-in zoom-in-95 duration-200"
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="wallet-alert-title"
                        aria-describedby="wallet-alert-message"
                        onMouseDown={(event) => event.stopPropagation()}
                    >
                        <div className="flex items-start gap-3">
                            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${walletAlert.type === "success" ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"}`}>
                                {walletAlert.type === "success" ? <CheckCircle2 className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
                            </div>
                            <div className="min-w-0">
                                <h2 id="wallet-alert-title" className="text-[16px] font-semibold text-[#1A1A1A]">
                                    {walletAlert.type === "success" ? "Submission successful" : "Unable to complete request"}
                                </h2>
                                <p id="wallet-alert-message" className="mt-1.5 text-[13px] leading-5 text-[#6B6258]">{walletAlert.message}</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            autoFocus
                            onClick={() => setWalletAlert(null)}
                            className="mt-5 w-full rounded-lg bg-[#8B6914] px-4 py-2.5 text-[12px] font-semibold text-white transition hover:bg-[#76570F]"
                        >
                            OK
                        </button>
                    </div>
                </div>
            )}

            <main className="w-full min-w-0 pt-28 sm:pt-36 pb-12 sm:pb-20 max-w-5xl mx-auto px-3 sm:px-6">

                {/* Back */}
                <button
                    type="button"
                    onClick={() => {
                        if (returnTo === "cart") navigate("/physical-gold/cart");
                        else if (returnTo && returnTo.startsWith("/")) navigate(returnTo);
                        else navigate("/physical-gold");
                    }}
                    className="mb-2 mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#8A8A8A] hover:text-[#8B6914] transition"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {returnTo === "cart" || (returnTo && returnTo.includes("/cart")) ? "Back to Cart" : "Back to Shopping"}
                </button>

                {/* Profile Header Card */}
                <div className="bg-white border border-[#E8E0D5] rounded-xl px-4 sm:px-6 py-4 flex flex-row items-center justify-between gap-3 mb-1 shadow-sm">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <div className="h-11 w-11 rounded-full bg-[#F5EDD6] flex items-center justify-center text-[#8B6914] shrink-0">
                            <User className="h-5 w-5" strokeWidth={1.8} />
                        </div>
                        <div className="min-w-0 flex-1">
                            <h1 className="text-[15px] font-semibold text-[#1A1A1A] leading-tight truncate">{displayName}</h1>
                            <p className="text-[11px] text-[#8A8A8A] mt-0.5 truncate">
                                {displayEmail}{displayPhone ? ` · ${displayPhone}` : ""}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        {s.activeTab === 'info' && !s.isEditingProfile && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearchParams({ tab: "info" });
                                    patch({ activeTab: "info", isEditingProfile: true });
                                }}
                                className="cursor-pointer inline-flex items-center justify-center gap-1.5 border border-[#E8E0D5] bg-white rounded-lg px-3 sm:px-3.5 py-1.5 text-[12px] font-medium text-[#1A1A1A] hover:bg-[#F5F2EE] hover:border-[#D1C7BB] transition shadow-2xs active:scale-95"
                            >
                                <Pencil className="h-3 w-3 text-[#8B6914]" />
                                <span>Edit Profile</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setShowLogoutConfirm(true)}
                            className="cursor-pointer inline-flex items-center justify-center gap-1.5 border border-rose-200 bg-rose-50/70 rounded-lg px-3 sm:px-3.5 py-1.5 text-[12px] font-medium text-rose-600 hover:bg-rose-100 hover:border-rose-300 transition shrink-0 shadow-2xs active:scale-95"
                        >
                            <LogOut className="h-3.5 w-3.5 text-rose-500" />
                            <span>Log Out</span>
                        </button>
                    </div>
                </div>

                {/* Tabs */}
                <div className="bg-white border border-[#E8E0D5] border-t-0 rounded-b-xl shadow-sm mb-6">
                    <div className="grid grid-cols-3 border-b border-[#F0EBE1] sm:flex sm:overflow-x-auto sm:whitespace-nowrap [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                        {tabs.map(({ id, label, icon: Icon }) => {
                            const isActive = s.activeTab === id;
                            return (
                                <button
                                    key={id}
                                    onClick={() => {
                                        if (id === "support") {
                                            const p = s.profileForm;
                                            const isProfileFilled = p.firstName.trim() && p.lastName.trim() && p.email.trim() && p.mobileNumber.trim();
                                            if (!isProfileFilled) {
                                                patch({ profileIncompleteModal: true });
                                                return;
                                            }
                                        }
                                        setSearchParams({ tab: id });
                                        patch({ activeTab: id, isAddingAddress: false, isEditingProfile: id === "info" && !s.profileForm.firstName.trim() });
                                    }}
                                    className={`flex min-w-0 items-center justify-center gap-1 px-2 py-3 text-[11px] font-medium border-b-2 transition-all sm:shrink-0 sm:gap-1.5 sm:px-4 sm:py-3.5 sm:text-[13px] ${isActive ? "border-[#8B6914] text-[#8B6914]" : "border-transparent text-[#8A8A8A] hover:text-[#1A1A1A]"}`}
                                >
                                    <Icon className="h-3.5 w-3.5" strokeWidth={isActive ? 2.5 : 1.8} />
                                    {label}
                                </button>
                            );
                        })}
                    </div>

                    {/* ── PROFILE TAB ── */}
                    {s.activeTab === "info" && (
                        <div className="p-4 sm:p-6">
                            {s.isProfileLoading ? (
                                <div className="flex items-center justify-center py-16 gap-2 text-[#8A8A8A]">
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                    <span className="text-[12px]">Loading...</span>
                                </div>
                            ) : s.isEditingProfile ? (
                                <div className="space-y-5 max-w-2xl">
                                    <h3 className="text-[18px] font-semibold text-[#1A1A1A] mb-4">Personal Information</h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className={labelCls}>First Name<span className="text-rose-500 ml-1">*</span></label>
                                            <input
                                                value={s.profileForm.firstName}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    patchProfile({ firstName: val });
                                                    if (s.profileErrors.firstName && /^[A-Za-z][A-Za-z\s.'-]{1,49}$/.test(val.trim())) {
                                                        patch({ profileErrors: removeErrorKey(s.profileErrors, "firstName") });
                                                    }
                                                }}
                                                onBlur={(e) => {
                                                    const trimmed = e.target.value.trim();
                                                    const err = !trimmed
                                                        ? "First name is required"
                                                        : trimmed.length < 2
                                                            ? "First name must be at least 2 characters"
                                                            : !/^[A-Za-z][A-Za-z\s.'-]{1,49}$/.test(trimmed)
                                                                ? "First name should contain only letters"
                                                                : "";
                                                    if (err) patch({ profileErrors: { ...s.profileErrors, firstName: err } });
                                                }}
                                                className={`${inputCls} ${s.profileErrors.firstName ? "border-rose-400 focus:border-rose-400 focus:ring-rose-400/10" : ""}`}
                                            />
                                            {s.profileErrors.firstName && <p className="text-[11px] text-rose-500 mt-1">{s.profileErrors.firstName}</p>}
                                        </div>
                                        <div>
                                            <label className={labelCls}>Last Name<span className="text-rose-500 ml-1">*</span></label>
                                            <input
                                                value={s.profileForm.lastName}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    patchProfile({ lastName: val });
                                                    if (s.profileErrors.lastName && /^[A-Za-z][A-Za-z\s.'-]{1,49}$/.test(val.trim())) {
                                                        patch({ profileErrors: removeErrorKey(s.profileErrors, "lastName") });
                                                    }
                                                }}
                                                onBlur={(e) => {
                                                    const trimmed = e.target.value.trim();
                                                    const err = !trimmed
                                                        ? "Last name is required"
                                                        : trimmed.length < 2
                                                            ? "Last name must be at least 2 characters"
                                                            : !/^[A-Za-z][A-Za-z\s.'-]{1,49}$/.test(trimmed)
                                                                ? "Last name should contain only letters"
                                                                : "";
                                                    if (err) patch({ profileErrors: { ...s.profileErrors, lastName: err } });
                                                }}
                                                className={`${inputCls} ${s.profileErrors.lastName ? "border-rose-400 focus:border-rose-400 focus:ring-rose-400/10" : ""}`}
                                            />
                                            {s.profileErrors.lastName && <p className="text-[11px] text-rose-500 mt-1">{s.profileErrors.lastName}</p>}
                                        </div>
                                    </div>
                                    <div>
                                        <label className={labelCls}>Email<span className="text-rose-500 ml-1">*</span></label>
                                        <input
                                            type="email"
                                            value={s.profileForm.email}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                patchProfile({ email: val });
                                                if (s.profileErrors.email && val.trim() && validateEmail(val.trim())) {
                                                    patch({ profileErrors: removeErrorKey(s.profileErrors, "email") });
                                                }
                                            }}
                                            onBlur={(e) => {
                                                const trimmed = e.target.value.trim();
                                                const err = !trimmed
                                                    ? "Email is required"
                                                    : !validateEmail(trimmed)
                                                        ? "Invalid email format"
                                                        : "";
                                                if (err) patch({ profileErrors: { ...s.profileErrors, email: err } });
                                            }}
                                            className={`${inputCls} ${s.profileErrors.email ? "border-rose-400 focus:border-rose-400 focus:ring-rose-400/10" : ""}`}
                                        />
                                        {s.profileErrors.email && <p className="text-[11px] text-rose-500 mt-1">{s.profileErrors.email}</p>}
                                    </div>
                                    <Dropdown
                                        label="Gender"
                                        value={s.profileForm.gender}
                                        options={[
                                            { value: "male", label: "Male" },
                                            { value: "female", label: "Female" },
                                        ]}
                                        onChange={(value) => {
                                            patchProfile({ gender: value });
                                            if (s.profileErrors.gender && value) {
                                                patch({ profileErrors: removeErrorKey(s.profileErrors, "gender") });
                                            }
                                        }}
                                        required
                                        error={s.profileErrors.gender}
                                    />
                                    <div>
                                        <label className={labelCls}>Mobile Number</label>
                                        <input
                                            type="tel"
                                            value={s.profileForm.mobileNumber}
                                            disabled
                                            readOnly
                                            aria-readonly="true"
                                            className={`${inputCls} bg-[#F5F2EE] cursor-not-allowed opacity-60`}
                                        />
                                        <p className="text-[11px] text-[#8A8A8A] mt-1">Mobile number cannot be changed. Contact support if needed.</p>
                                    </div>
                                    <div>
                                        <label className={labelCls}>Alternative Number<span className="text-rose-500 ml-1">*</span></label>
                                        <input
                                            type="tel"
                                            value={s.profileForm.alternativeNumber}
                                            onChange={(e) => {
                                                const formatted = formatMobileNumber(e.target.value);
                                                if (formatted.length <= 10) {
                                                    patchProfile({ alternativeNumber: formatted });
                                                    if (s.profileErrors.alternativeNumber) {
                                                        if (formatted.trim() && validateMobileNumber(formatted)) {
                                                            patch({ profileErrors: removeErrorKey(s.profileErrors, "alternativeNumber") });
                                                        }
                                                    }
                                                }
                                            }}
                                            placeholder="10-digit mobile number"
                                            className={`${inputCls} ${s.profileErrors.alternativeNumber ? "border-rose-400 focus:border-rose-400 focus:ring-rose-400/10" : ""}`}
                                        />
                                        {s.profileErrors.alternativeNumber && <p className="text-[11px] text-rose-500 mt-1">{s.profileErrors.alternativeNumber}</p>}
                                    </div>
                                    <div>
                                        <label className={labelCls}>WhatsApp Number<span className="text-rose-500">*</span></label>
                                        <input
                                            type="tel"
                                            value={s.profileForm.whatsappNumber}
                                            onChange={(e) => {
                                                const formatted = formatMobileNumber(e.target.value);
                                                if (formatted.length <= 10) {
                                                    patchProfile({ whatsappNumber: formatted });
                                                    if (s.profileErrors.whatsappNumber) {
                                                        if (!formatted.trim() || validateMobileNumber(formatted)) {
                                                            patch({ profileErrors: removeErrorKey(s.profileErrors, "whatsappNumber") });
                                                        }
                                                    }
                                                }
                                            }}
                                            placeholder="10-digit mobile number"
                                            className={`${inputCls} ${s.profileErrors.whatsappNumber ? "border-rose-400 focus:border-rose-400 focus:ring-rose-400/10" : ""}`}
                                        />
                                        {s.profileErrors.whatsappNumber && <p className="text-[11px] text-rose-500 mt-1">{s.profileErrors.whatsappNumber}</p>}
                                    </div>
                                    <div>
                                        <label className={labelCls}>PAN Number<span className="text-rose-500 ml-1">*</span></label>
                                        <input
                                            type="text"
                                            value={s.profileForm.panNumber}
                                            onChange={(e) => {
                                                const formatted = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                                                if (formatted.length <= 10) {
                                                    patchProfile({ panNumber: formatted });
                                                    if (s.profileErrors.panNumber && formatted.trim() && validatePan(formatted)) {
                                                        patch({ profileErrors: removeErrorKey(s.profileErrors, "panNumber") });
                                                    }
                                                }
                                            }}
                                            onBlur={(e) => {
                                                const formatted = e.target.value.trim().toUpperCase();
                                                const err = !formatted
                                                    ? "PAN number is required"
                                                    : !validatePan(formatted)
                                                        ? "Invalid PAN format (e.g., ABCDE1234F)"
                                                        : "";
                                                if (err) patch({ profileErrors: { ...s.profileErrors, panNumber: err } });
                                            }}
                                            placeholder="ABCDE1234F"
                                            maxLength={10}
                                            className={`${inputCls} ${s.profileErrors.panNumber ? "border-rose-400 focus:border-rose-400 focus:ring-rose-400/10" : ""}`}
                                        />
                                        {s.profileErrors.panNumber && <p className="text-[11px] text-rose-500 mt-1">{s.profileErrors.panNumber}</p>}
                                    </div>

                                    <div className="flex gap-3 pt-2">
                                        <button onClick={() => patch({ isEditingProfile: false, profileErrors: {} })} className="px-5 py-2 rounded-lg border border-[#E8E0D5] text-[12px] font-medium text-[#8A8A8A] hover:bg-[#F5F2EE] transition">Cancel</button>
                                        <button onClick={handleSaveProfile} disabled={s.isSavingProfile} className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#8B6914] text-white text-[12px] font-medium hover:bg-[#7A5C10] transition disabled:opacity-60">
                                            {s.isSavingProfile ? (
                                                <>
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                    Saving...
                                                </>
                                            ) : (
                                                <>
                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                    Save Changes
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="max-w-2xl">
                                    <h3 className="text-[18px] font-semibold text-[#1A1A1A] mb-4">Personal Information</h3>
                                    <div className="divide-y divide-[#F0EBE1]">
                                        <InfoRow label="Full Name" value={`${s.profileForm.firstName} ${s.profileForm.lastName}`.trim()} />
                                        <InfoRow label="Email" value={s.profileForm.email} />
                                        <InfoRow label="Gender" value={s.profileForm.gender ? s.profileForm.gender.charAt(0).toUpperCase() + s.profileForm.gender.slice(1) : "—"} />
                                        <InfoRow label="Mobile Number" value={s.profileForm.mobileNumber} />
                                        <InfoRow label="Alt. Number" value={s.profileForm.alternativeNumber} />
                                        <InfoRow label="WhatsApp" value={s.profileForm.whatsappNumber} />
                                        <InfoRow label="PAN Number" value={s.profileForm.panNumber || "—"} />
                                    </div>
                                    <section className="mt-6 rounded-xl border border-[#E8E0D5] bg-[#FAF8F4] p-4" aria-label="Lucky draw announcement consent">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <h4 className="text-[14px] font-semibold text-[#1A1A1A]">Lucky draw announcement consent</h4>
                                                <p className="mt-1 text-[11px] text-[#8A8A8A]">Details that may be displayed if you win a lucky draw.</p>
                                            </div>
                                            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${s.announcementConsent.mainConsent === "REJECTED"
                                                ? "bg-rose-50 text-rose-700"
                                                : s.announcementConsent.mainConsent === "PARTIALLY_ACCEPTED"
                                                    ? "bg-amber-50 text-amber-700"
                                                    : s.announcementConsent.consentTaken || s.announcementConsent.mainConsent === "ACCEPTED"
                                                        ? "bg-emerald-50 text-emerald-700"
                                                        : "bg-[#F0EBE1] text-[#8A8A8A]"
                                                }`}>
                                                {getAnnouncementConsentLabel(s.announcementConsent)}
                                            </span>
                                        </div>
                                        <div className="mt-3 space-y-2 text-[12px]">
                                            <div className="flex items-center justify-between gap-3 rounded-lg border border-[#E8E0D5] bg-white px-3 py-2.5">
                                                <div>
                                                    <span className="block font-medium text-[#1A1A1A]">Mobile number</span>
                                                    <span className="block text-[11px] text-[#8A8A8A]">Used for lucky draw notifications and disclosures.</span>
                                                </div>
                                                <span className={`shrink-0 font-semibold ${s.announcementConsent.mobileConsent ? "text-emerald-700" : "text-[#8A8A8A]"}`}>
                                                    {s.announcementConsent.mobileConsent ? "Included" : "Not included"}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-3 rounded-lg border border-[#E8E0D5] bg-white px-3 py-2.5">
                                                <div>
                                                    <span className="block font-medium text-[#1A1A1A]">Email address</span>
                                                    <span className="block text-[11px] text-[#8A8A8A]">Used for lucky draw notifications and disclosures.</span>
                                                </div>
                                                <span className={`shrink-0 font-semibold ${s.announcementConsent.emailConsent ? "text-emerald-700" : "text-[#8A8A8A]"}`}>
                                                    {s.announcementConsent.emailConsent ? "Included" : "Not included"}
                                                </span>
                                            </div>
                                        </div>
                                    </section>
                                    <div className="mt-6 flex items-center justify-start border-t border-[#F0EBE1] pt-4">
                                        <button
                                            type="button"
                                            onClick={() => patch({ isEditingProfile: true })}
                                            className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E8E0D5] bg-white text-[12px] font-medium text-[#1A1A1A] hover:bg-[#F5F2EE] hover:border-[#D1C7BB] transition shadow-2xs active:scale-95"
                                        >
                                            <Pencil className="h-3.5 w-3.5 text-[#8B6914]" />
                                            <span>Edit Information</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── ADDRESSES TAB ── */}
                    {s.activeTab === "address" && (
                        <div className="min-w-0 p-3 sm:p-6">
                            <div className="flex items-center justify-between mb-5">
                                <h3 className="text-[18px] font-semibold text-[#1A1A1A]">Saved Address</h3>
                                {!s.isAddingAddress && (
                                    <button
                                        onClick={() => {
                                            patch({ isAddingAddress: true, editingAddress: null, addrErrors: {} });
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#8B6914] text-white text-[14px] font-medium hover:bg-[#7A5C10] transition shadow-xs cursor-pointer"
                                    >
                                        <Plus className="h-3 w-3" strokeWidth={2.5} /> Add New Address
                                    </button>
                                )}
                            </div>

                            {s.isAddingAddress && (
                                <div className="border border-[#E8E0D5] rounded-xl p-4 sm:p-5 mb-5 space-y-4 bg-[#FAFAF8]">
                                    <div className="space-y-1">
                                        <h4 className="text-[14px] font-bold text-[#1A1A1A]">
                                            {s.editingAddress ? "Edit Address" : "Add New Address"}
                                        </h4>
                                    </div>

                                    {/* Location Preview Card if latitude/longitude is set (Project Theme Gold) */}
                                    {s.addrForm.latitude && s.addrForm.longitude && (
                                        <div className="flex items-start justify-between p-3 rounded-xl bg-[#FAF7F0] border border-[#E8E0D5] shadow-2xs">
                                            <div className="flex items-start gap-2.5 min-w-0">
                                                <div className="w-8 h-8 rounded-full bg-[#F5EDD6] border border-[#E8E0D5] flex items-center justify-center text-[#8B6914] shrink-0 mt-0.5">
                                                    <MapPin className="w-3.5 h-3.5 text-[#8B6914]" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-[12px] font-bold text-gray-900 truncate">
                                                        {s.addrForm.landMark || s.addrForm.state || "Location pinned on map"}
                                                    </p>
                                                    <p className="text-[11px] text-gray-500 line-clamp-2 mt-0.5 leading-snug">
                                                        {s.addrForm.address}
                                                    </p>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setShowLocationPicker(true)}
                                                className="text-[11px] font-bold text-[#8B6914] hover:text-[#7A5C10] hover:underline shrink-0 ml-3 cursor-pointer"
                                            >
                                                Adjust Pin
                                            </button>
                                        </div>
                                    )}

                                    {/* Two Action Buttons (Existing Theme Colors with Reduced Font Size) */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                                        {/* Button 1: Use your current location */}
                                        <button
                                            type="button"
                                            onClick={fetchCurrentLocation}
                                            disabled={s.isFetchingLocation}
                                            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-[#E8E0D5] bg-white hover:bg-[#FAF7F0] hover:border-[#8B6914]/40 active:scale-[0.99] text-[#8B6914] text-[12px] sm:text-[13px] font-semibold transition-all shadow-2xs cursor-pointer disabled:opacity-60"
                                        >
                                            {s.isFetchingLocation ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8B6914]" />
                                            ) : (
                                                <FaLocationCrosshairs className="w-3.5 h-3.5 text-[#8B6914]" />
                                            )}
                                            <span>{s.isFetchingLocation ? "Detecting location..." : "Use your current location"}</span>
                                        </button>

                                        {/* Button 2: Select location on Map */}
                                        <button
                                            type="button"
                                            onClick={() => setShowLocationPicker(true)}
                                            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-[#E8E0D5] bg-white hover:bg-[#FAF7F0] hover:border-[#8B6914]/40 active:scale-[0.99] text-[#8B6914] text-[12px] sm:text-[13px] font-semibold transition-all shadow-2xs cursor-pointer"
                                        >
                                            <MapIcon className="w-3.5 h-3.5 text-[#8B6914]" />
                                            <span>Select location on Map</span>
                                        </button>
                                    </div>

                                    {/* OR Divider */}
                                    <div className="flex items-center gap-3 my-1.5">
                                        <div className="flex-1 h-px bg-gray-200" />
                                        <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">OR</span>
                                        <div className="flex-1 h-px bg-gray-200" />
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className={labelCls}>Flat No<span className="text-rose-500 ml-1">*</span></label>
                                            <input
                                                value={s.addrForm.flatNo}
                                                onChange={(e) => {
                                                    patchAddrForm({ flatNo: e.target.value });
                                                    if (s.addrErrors.flatNo && e.target.value.trim()) {
                                                        patch({ addrErrors: removeErrorKey(s.addrErrors, "flatNo") });
                                                    }
                                                }}
                                                className={`${inputCls} ${s.addrErrors.flatNo ? "border-rose-400 focus:border-rose-400 focus:ring-rose-400/10" : ""}`}
                                            />
                                            {s.addrErrors.flatNo && <p className="text-[11px] text-rose-500 mt-1">{s.addrErrors.flatNo}</p>}
                                        </div>
                                        <div>
                                            <label className={labelCls}>Landmark<span className="text-rose-500 ml-1">*</span></label>
                                            <input
                                                value={s.addrForm.landMark}
                                                onChange={(e) => {
                                                    patchAddrForm({ landMark: e.target.value });
                                                    if (s.addrErrors.landMark && e.target.value.trim()) {
                                                        patch({ addrErrors: removeErrorKey(s.addrErrors, "landMark") });
                                                    }
                                                }}
                                                className={`${inputCls} ${s.addrErrors.landMark ? "border-rose-400 focus:border-rose-400 focus:ring-rose-400/10" : ""}`}
                                            />
                                            {s.addrErrors.landMark && <p className="text-[11px] text-rose-500 mt-1">{s.addrErrors.landMark}</p>}
                                        </div>
                                    </div>
                                    <div>
                                        <label className={labelCls}>Complete Address<span className="text-rose-500 ml-1">*</span></label>
                                        <textarea
                                            value={s.addrForm.address}
                                            onChange={(e) => {
                                                patchAddrForm({ address: e.target.value });
                                                if (s.addrErrors.address && e.target.value.trim()) {
                                                    patch({ addrErrors: removeErrorKey(s.addrErrors, "address") });
                                                }
                                            }}
                                            onBlur={geocodeAddressFields}
                                            className={`${inputCls} resize-none ${s.addrErrors.address ? "border-rose-400 focus:border-rose-400 focus:ring-rose-400/10" : ""}`}
                                            rows={2}
                                        />
                                        {s.addrErrors.address && <p className="text-[11px] text-rose-500 mt-1">{s.addrErrors.address}</p>}
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className={labelCls}>Pin Code<span className="text-rose-500 ml-1">*</span></label>
                                            <input
                                                value={s.addrForm.pinCode}
                                                onChange={(e) => {
                                                    const formatted = formatPincode(e.target.value);
                                                    patchAddrForm({ pinCode: formatted });
                                                    if (formatted.length === 6) {
                                                        const pinErr = getPincodeError(formatted);
                                                        patch({ addrErrors: pinErr ? { ...s.addrErrors, pinCode: pinErr } : removeErrorKey(s.addrErrors, "pinCode") });
                                                        if (!pinErr) lookupPincode(formatted);
                                                    } else {
                                                        patch({ addrErrors: removeErrorKey(s.addrErrors, "pinCode") });
                                                        patchAddrForm({ state: "" });
                                                    }
                                                }}
                                                onBlur={() => {
                                                    if (!s.addrForm.pinCode) return;
                                                    const pinErr = getPincodeError(s.addrForm.pinCode);
                                                    if (pinErr) {
                                                        patch({ addrErrors: { ...s.addrErrors, pinCode: pinErr } });
                                                    } else {
                                                        patch({ addrErrors: removeErrorKey(s.addrErrors, "pinCode") });
                                                        geocodeAddressFields();
                                                    }
                                                }}
                                                inputMode="numeric"
                                                maxLength={6}
                                                placeholder="6-digit pin code"
                                                className={`${inputCls} ${s.addrErrors.pinCode ? "border-rose-400 focus:border-rose-400 focus:ring-rose-400/10" : ""}`}
                                            />
                                            {s.addrErrors.pinCode && <p className="text-[11px] text-rose-500 mt-1">{s.addrErrors.pinCode}</p>}
                                        </div>
                                        <div>
                                            <label className={labelCls}>State<span className="text-rose-500 ml-1">*</span></label>
                                            <input
                                                value={s.addrForm.state}
                                                onChange={(e) => {
                                                    patchAddrForm({ state: e.target.value });
                                                    const val = e.target.value.trim();
                                                    if (s.addrErrors.state && val && /^[a-zA-Z\s]+$/.test(val) && val.length >= 3) {
                                                        patch({ addrErrors: removeErrorKey(s.addrErrors, "state") });
                                                    }
                                                }}
                                                onBlur={geocodeAddressFields}
                                                className={`${inputCls} ${s.addrErrors.state ? "border-rose-400 focus:border-rose-400 focus:ring-rose-400/10" : ""}`}
                                            />
                                            {s.addrErrors.state && <p className="text-[11px] text-rose-500 mt-1">{s.addrErrors.state}</p>}
                                        </div>
                                    </div>
                                    {s.addrErrors.latitude && (
                                        <p className="text-[11px] text-amber-600 flex items-center gap-1">
                                            <AlertTriangle className="h-3 w-3" />
                                            {s.addrErrors.latitude}
                                        </p>
                                    )}
                                    <div className="flex flex-col-reverse sm:flex-row gap-3 pt-1">
                                        <button onClick={cancelAddrForm} className="w-full sm:w-auto px-4 py-2 rounded-lg border border-[#E8E0D5] text-[12px] font-medium text-[#8A8A8A] hover:bg-[#F5F2EE] transition">Cancel</button>
                                        <button onClick={handleSaveAddr} disabled={s.isAddressLoading} className="inline-flex w-full sm:w-auto justify-center items-center gap-2 px-4 py-2 rounded-lg bg-[#8B6914] text-white text-[12px] font-medium hover:bg-[#7A5C10] transition disabled:opacity-60">
                                            {s.isAddressLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                                            {s.editingAddress ? "Update" : "Save Address"}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {s.isAddressLoading && !s.isAddingAddress ? (
                                <div className="flex items-center justify-center py-12 gap-2 text-[#8A8A8A]">
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                    <span className="text-[12px]">Loading address...</span>
                                </div>
                            ) : s.addresses.length === 0 && !s.isAddingAddress ? (
                                <div className="text-center py-16">
                                    <MapPin className="h-8 w-8 text-[#D1C7BB] mx-auto mb-3" />
                                    <p className="text-[12px] text-[#8A8A8A]">No address saved yet</p>
                                </div>
                            ) : (
                                <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
                                    {s.addresses.map((addr) => (
                                        <div key={addr.id} className="flex items-start gap-4 border border-[#E8E0D5] rounded-xl px-5 py-4 bg-white hover:border-[#C9B87A] transition">
                                            <div className="h-8 w-8 rounded-lg bg-[#F5EDD6] flex items-center justify-center text-[#8B6914] shrink-0 mt-0.5">
                                                <MapPin className="h-4 w-4" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-[13px] font-semibold text-[#1A1A1A] truncate">{addr.address}</p>
                                                <p className="text-[11px] text-[#8A8A8A] mt-0.5">{[addr.flatNo, addr.landMark, addr.state, addr.pinCode].filter(Boolean).join(" · ")}</p>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <button onClick={() => handleEditAddress(addr)} className="h-7 w-7 flex items-center justify-center rounded-lg border border-[#E8E0D5] text-[#8A8A8A] hover:bg-[#F5EDD6] hover:text-[#8B6914] hover:border-[#C9B87A] transition">
                                                    <Pencil className="h-3 w-3" />
                                                </button>
                                                <button
                                                    onClick={() => patch({ deleteConfirmation: { show: true, addressId: addr.id } })}
                                                    className="h-7 w-7 flex items-center justify-center rounded-lg border border-[#E8E0D5] text-[#8A8A8A] hover:bg-rose-50 hover:text-rose-500 hover:border-rose-300 transition"
                                                >
                                                    <Trash2 className="h-3 w-3" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── WALLET TAB ── */}
                    {s.activeTab === "wallet" && (
                        <div className="p-6">
                            {s.isWalletLoading ? (
                                <div className="flex items-center justify-center py-16 gap-2 text-[#8A8A8A]">
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                    <span className="text-[12px]">Loading wallet...</span>
                                </div>
                            ) : (
                                <>
                                    {/* Balance Card */}
                                    <div className="rounded-xl bg-[#1A1200] text-white px-4 py-4 sm:px-6 sm:py-5 mb-5 flex flex-wrap items-center justify-between gap-4 shadow-md">
                                        <div>
                                            <p className="text-[10px] font-medium text-[#8A7A50] uppercase tracking-widest mb-1">Wallet Balance</p>
                                            <p className="text-[26px] font-semibold tracking-tight">{DISPLAY_INR(s.walletBalance)}</p>
                                        </div>
                                        <div className="flex items-center gap-2.5 ml-auto">
                                            <button
                                                type="button"
                                                onClick={() => setWalletHowItWorksOpen(true)}
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9A84C]/40 bg-[#8B6914]/20 px-3 py-2 text-[12px] font-semibold text-[#F5E6B0] hover:bg-[#8B6914]/40 transition cursor-pointer"
                                            >
                                                <HelpCircle className="h-3.5 w-3.5 text-[#C9A84C]" />
                                                How it works
                                            </button>
                                            <div className="h-11 w-11 rounded-full bg-[#8B6914]/20 flex items-center justify-center shrink-0">
                                                <Wallet className="h-5 w-5 text-[#C9A84C]" />
                                            </div>
                                        </div>
                                    </div>

                                    {walletHowItWorksOpen && (
                                        <div
                                            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                                            role="dialog"
                                            aria-modal="true"
                                            aria-labelledby="wallet-how-it-works-title"
                                            onClick={() => setWalletHowItWorksOpen(false)}
                                        >
                                            <div
                                                className="w-full max-w-lg rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-xl"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <div className="flex items-center justify-between gap-3 border-b border-[#F0EBE1] pb-3">
                                                    <div className="flex items-center gap-2">
                                                        <HelpCircle className="h-5 w-5 text-[#8B6914]" />
                                                        <h3 id="wallet-how-it-works-title" className="text-[16px] font-semibold text-[#1A1A1A]">
                                                            How OxyGold Wallet Works
                                                        </h3>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setWalletHowItWorksOpen(false)}
                                                        aria-label="Close"
                                                        className="rounded-lg p-1 text-[#8A8A8A] hover:bg-[#F5F2EE] hover:text-[#1A1A1A] transition cursor-pointer"
                                                    >
                                                        <X className="h-4 w-4" />
                                                    </button>
                                                </div>
                                                <ol className="mt-4 space-y-3 text-[12px] text-[#4A453E]">
                                                    <li className="flex gap-3">
                                                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F5EDD6] text-[11px] font-bold text-[#8B6914]">1</span>
                                                        <div>
                                                            <p className="font-semibold text-[#1A1A1A]">Transfer money to OxyGold bank account</p>
                                                            <p className="mt-0.5 text-[#6B6258]">Send your desired amount via NEFT, RTGS, IMPS, or UPI to the ICICI Bank account listed under Bank Transfer Details.</p>
                                                        </div>
                                                    </li>
                                                    <li className="flex gap-3">
                                                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F5EDD6] text-[11px] font-bold text-[#8B6914]">2</span>
                                                        <div>
                                                            <p className="font-semibold text-[#1A1A1A]">Submit UTR & payment proof</p>
                                                            <p className="mt-0.5 text-[#6B6258]">Enter the exact transaction amount, transaction date, and UTR number, then upload your payment receipt or screenshot.</p>
                                                        </div>
                                                    </li>
                                                    <li className="flex gap-3">
                                                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F5EDD6] text-[11px] font-bold text-[#8B6914]">3</span>
                                                        <div>
                                                            <p className="font-semibold text-[#1A1A1A]">Verification & approval</p>
                                                            <p className="mt-0.5 text-[#6B6258]">Our verification team reviews your UTR submission. You can track its status (Pending, Approved, or Rejected) in the verification history below.</p>
                                                        </div>
                                                    </li>
                                                    <li className="flex gap-3">
                                                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F5EDD6] text-[11px] font-bold text-[#8B6914]">4</span>
                                                        <div>
                                                            <p className="font-semibold text-[#1A1A1A]">Pay at checkout with 0% extra fee</p>
                                                            <p className="mt-0.5 text-[#6B6258]">Once approved, the amount is credited to your Wallet Balance and can be used at checkout without the 2% online payment fee.</p>
                                                        </div>
                                                    </li>
                                                </ol>
                                                <div className="mt-5 flex justify-end">
                                                    <button
                                                        type="button"
                                                        onClick={() => setWalletHowItWorksOpen(false)}
                                                        className="rounded-lg bg-[#8B6914] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#76570F] transition cursor-pointer"
                                                    >
                                                        Got it
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* 3-Step Wallet Top-Up Stepper */}
                                    {(() => {
                                        const hasPendingReview = utrHistory.some((entry) => {
                                            const st = String(entry.walletStatus ?? entry.status ?? "").trim().toUpperCase();
                                            return st === "UPLOADED" || st === "PENDING";
                                        });
                                        const proofExtracted = Boolean(
                                            utrForm.file && utrForm.utrNumber && utrForm.transactionAmount && !readingBankImage,
                                        );
                                        const activeStep = proofExtracted ? 2 : 1;
                                        return (
                                            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8E0D5] bg-[#FAF8F4] px-3.5 py-2.5 text-[12px]">
                                                <div className="flex items-center gap-2 font-semibold text-[#1A1A1A]">
                                                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#8B6914] text-[11px] font-bold text-white">1</span>
                                                    <span>Transfer to OXYGOLD.AI</span>
                                                </div>
                                                <span className="text-[#B8A98E] hidden sm:inline">→</span>
                                                <div className={`flex items-center gap-2 font-semibold ${activeStep >= 2 ? "text-[#1A1A1A]" : "text-[#8A8A8A]"}`}>
                                                    <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${activeStep >= 2 ? "bg-[#8B6914] text-white" : "bg-[#E8E0D5] text-[#6B6258]"}`}>2</span>
                                                    <span>Upload payment proof</span>
                                                </div>
                                                <span className="text-[#B8A98E] hidden sm:inline">→</span>
                                                <div className={`flex items-center gap-2 font-semibold ${hasPendingReview ? "text-[#8B6914]" : "text-[#8A8A8A]"}`}>
                                                    <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${hasPendingReview ? "bg-amber-100 text-[#8B6914] border border-amber-300" : "bg-[#E8E0D5] text-[#6B6258]"}`}>3</span>
                                                    <span>Verified, wallet credited</span>
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    {/* Step 1: Transfer the amount to given bank details or QR code */}
                                    <section className="mb-5 rounded-xl border border-[#E8E0D5] bg-white p-4 sm:p-5">
                                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2">
                                                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#8B6914] text-[11px] font-bold text-white">1</span>
                                                    <h4 className="text-[15px] font-semibold text-[#1A1A1A]">Transfer the amount to bank details or QR code</h4>
                                                </div>
                                                <p className="mt-1 text-[12px] text-[#8A8A8A]">Send your amount via NEFT, RTGS, IMPS, or scan the UPI QR code.</p>
                                                <dl className="mt-3.5 grid gap-3 text-[12px] sm:grid-cols-2">
                                                    <div className="min-w-0">
                                                        <dt className="text-[#8A8A8A]">Account name</dt>
                                                        <dd className="mt-0.5 break-words font-semibold text-[#1A1A1A]">OXYIDEAS PARTNERS LLP</dd>
                                                    </div>
                                                    <div className="min-w-0">
                                                        <dt className="text-[#8A8A8A]">Account number</dt>
                                                        <dd className="mt-0.5 break-all font-semibold text-[#1A1A1A]">000805025980</dd>
                                                    </div>
                                                    <div className="min-w-0">
                                                        <dt className="text-[#8A8A8A]">Bank</dt>
                                                        <dd className="mt-0.5 break-words font-semibold text-[#1A1A1A]">ICICI BANK LIMITED</dd>
                                                    </div>
                                                    <div className="min-w-0">
                                                        <dt className="text-[#8A8A8A]">IFSC</dt>
                                                        <dd className="mt-0.5 break-all font-semibold text-[#1A1A1A]">ICIC0000183</dd>
                                                    </div>
                                                </dl>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setWalletQrOpen(true)}
                                                className="group flex shrink-0 cursor-pointer flex-col items-center self-start rounded-xl border border-[#E8E0D5] bg-[#FAF8F4] p-2.5 text-center transition hover:border-[#C9A84C] hover:bg-[#F5EFE3] sm:self-center"
                                            >
                                                <img
                                                    src="/icici-wallet-qr.jpg?v=4"
                                                    alt="ICICI Bank UPI QR Code for M/S. OXYIDEAS PARTNERS LLP"
                                                    className="h-28 w-28 rounded-lg border border-[#E8E0D5] bg-white object-contain p-1"
                                                />
                                                <span className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-[#8B6914] px-2.5 py-1 text-[11px] font-semibold text-white transition group-hover:bg-[#76570F]">
                                                    <QrCode className="h-3 w-3" />
                                                    View QR Code
                                                </span>
                                            </button>
                                        </div>
                                    </section>

                                    {walletQrOpen && (
                                        <div
                                            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
                                            role="dialog"
                                            aria-modal="true"
                                            aria-labelledby="wallet-qr-modal-title"
                                            onClick={() => setWalletQrOpen(false)}
                                        >
                                            <div
                                                className="w-full max-w-md rounded-2xl border border-[#E8E0D5] bg-white p-5 shadow-2xl"
                                                onClick={(event) => event.stopPropagation()}
                                            >
                                                <div className="flex items-start justify-between gap-3">
                                                    <div>
                                                        <h3 id="wallet-qr-modal-title" className="text-[16px] font-semibold text-[#1A1A1A]">
                                                            Scan &amp; Pay via UPI
                                                        </h3>
                                                        <p className="mt-0.5 text-[12px] text-[#8A8A8A]">
                                                            OXYIDEAS PARTNERS LLP · ICICI Bank
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setWalletQrOpen(false)}
                                                        className="rounded-lg p-1.5 text-[#8A8A8A] transition hover:bg-[#FAF8F4] hover:text-[#1A1A1A]"
                                                        aria-label="Close QR code modal"
                                                    >
                                                        <X className="h-4 w-4" />
                                                    </button>
                                                </div>

                                                <div className="mt-4 flex flex-col items-center rounded-xl border border-[#E8E0D5] bg-[#FAF8F4] p-4 text-center">
                                                    <p className="text-[13px] font-bold tracking-wide text-[#1A1A1A]">
                                                        M/S. OXYIDEAS PARTNERS LLP
                                                    </p>
                                                    <p className="mt-0.5 text-[11px] font-semibold text-[#8B6914]">
                                                        Scan and Pay
                                                    </p>
                                                    <img
                                                        src="/icici-wallet-qr.jpg?v=4"
                                                        alt="ICICI Bank UPI QR Code for M/S. OXYIDEAS PARTNERS LLP"
                                                        className="mt-3 h-64 w-64 rounded-xl border border-[#E8E0D5] bg-white object-contain p-2 shadow-sm"
                                                    />
                                                    <div className="mt-3 rounded-lg border border-[#E8E0D5] bg-white px-3 py-1.5 text-[12px] font-medium text-[#1A1A1A]">
                                                        UPI ID:{" "}
                                                        <span className="font-semibold">
                                                            MSOXYIDEASPART...@icici
                                                        </span>
                                                    </div>
                                                    <p className="mt-2.5 text-[11px] font-semibold text-[#6B6258]">
                                                        A/C: 000805025980 · IFSC: ICIC0000183
                                                    </p>
                                                    <p className="mt-1 text-[11px] text-[#8A8A8A]">
                                                        Scan with GPay, PhonePe, Paytm, BHIM, or iMobile, then submit your UTR number below.
                                                    </p>
                                                </div>

                                                <div className="mt-4 flex justify-end">
                                                    <button
                                                        type="button"
                                                        onClick={() => setWalletQrOpen(false)}
                                                        className="w-full rounded-lg bg-[#8B6914] px-4 py-2 text-[12px] font-semibold text-white transition hover:bg-[#76570F]"
                                                    >
                                                        Close
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Step 2: Upload proof so we can credit your wallet */}
                                    <section className="mb-6 rounded-xl border border-[#E8E0D5] bg-[#FAF8F4] p-4 sm:p-5">
                                        <div className="mb-4 flex items-start gap-2.5">
                                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#8B6914] text-[11px] font-bold text-white">2</span>
                                            <div>
                                                <h4 className="text-[16px] font-semibold text-[#1A1A1A]">Upload proof so we can credit your wallet</h4>
                                                <p className="mt-0.5 text-[12px] text-[#8A8A8A]">Upload your payment document or slip first — we&apos;ll extract your UTR and amount automatically.</p>
                                            </div>
                                        </div>
                                        <form onSubmit={handleUtrSubmit} className="space-y-4">
                                            <label className="group flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#D8C8A5] bg-white px-4 py-5 text-center transition hover:border-[#8B6914] hover:bg-[#FFFDF8]">
                                                <input
                                                    ref={utrFileInputRef}
                                                    type="file"
                                                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                                                    disabled={readingBankImage || utrSubmitting}
                                                    onChange={(event) => void handleWalletFileChange(event)}
                                                    className="sr-only"
                                                />
                                                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F5EDD6] text-[#8B6914] transition group-hover:scale-105">
                                                    {readingBankImage ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
                                                </div>
                                                <p className="mt-2.5 text-[13px] font-semibold text-[#1A1A1A]">
                                                    {readingBankImage
                                                        ? "Reading UTR, amount, and date from your payment image..."
                                                        : utrForm.file
                                                            ? `Uploaded: ${utrForm.file.name}`
                                                            : "Upload payment screenshot or slip"}
                                                </p>
                                                <p className="mt-0.5 text-[11.5px] text-[#8A8A8A]">
                                                    {utrForm.file
                                                        ? "Click here to replace the payment document"
                                                        : "We read the UTR and amount for you (JPG, PNG, WEBP, PDF)"}
                                                </p>
                                            </label>

                                            {utrForm.file && utrForm.utrNumber && utrForm.transactionAmount && !readingBankImage && (
                                                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                                                    <label className="text-[11px] font-semibold text-[#6B6258]">
                                                        UTR number
                                                        <input
                                                            type="text"
                                                            disabled
                                                            readOnly
                                                            value={utrForm.utrNumber}
                                                            className="mt-1.5 w-full rounded-lg border border-[#E0D7CA] bg-[#F3EFE7] px-3 py-2.5 text-[13px] font-semibold text-[#1A1A1A] outline-none cursor-not-allowed"
                                                        />
                                                    </label>
                                                    <label className="text-[11px] font-semibold text-[#6B6258]">
                                                        Transaction amount
                                                        <input
                                                            type="number"
                                                            min="0.01"
                                                            step="0.01"
                                                            disabled
                                                            readOnly
                                                            value={utrForm.transactionAmount}
                                                            className="mt-1.5 w-full rounded-lg border border-[#E0D7CA] bg-[#F3EFE7] px-3 py-2.5 text-[13px] font-semibold text-[#1A1A1A] outline-none cursor-not-allowed"
                                                        />
                                                    </label>
                                                    <label className="text-[11px] font-semibold text-[#6B6258]">
                                                        Transaction date <span className="text-rose-500">*</span>
                                                        <input
                                                            type="date"
                                                            disabled={readingBankImage || utrSubmitting}
                                                            value={utrForm.transactionDate}
                                                            onChange={(event) => {
                                                                setUtrForm((prev) => ({ ...prev, transactionDate: event.target.value }));
                                                                if (utrError) setUtrError("");
                                                            }}
                                                            className="mt-1.5 w-full rounded-lg border border-[#E0D7CA] bg-white px-3 py-2.5 text-[13px] font-normal text-[#1A1A1A] outline-none focus:border-[#8B6914] disabled:cursor-not-allowed disabled:bg-[#F3EFE7]"
                                                        />
                                                    </label>
                                                    <label className="text-[11px] font-semibold text-[#6B6258]">
                                                        Comments (optional)
                                                        <input
                                                            type="text"
                                                            value={utrForm.comments}
                                                            onChange={(event) => setUtrForm((prev) => ({ ...prev, comments: event.target.value }))}
                                                            placeholder="Add a note for verification"
                                                            className="mt-1.5 w-full rounded-lg border border-[#E0D7CA] bg-white px-3 py-2.5 text-[13px] font-normal text-[#1A1A1A] outline-none focus:border-[#8B6914]"
                                                        />
                                                    </label>
                                                    <div className="sm:col-span-2">
                                                        <button
                                                            type="submit"
                                                            disabled={utrSubmitting || readingBankImage}
                                                            className="inline-flex items-center gap-2 rounded-lg bg-[#8B6914] px-5 py-2.5 text-[12px] font-semibold text-white transition hover:bg-[#76570F] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                                                        >
                                                            {utrSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                                            {utrSubmitting ? "Uploading and submitting..." : "Submit for verification"}
                                                        </button>
                                                    </div>
                                                </div>
                                            )}

                                            {(utrError || utrSuccess) && (
                                                <div
                                                    className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[12px] font-medium ${utrError
                                                        ? "border-rose-200 bg-rose-50 text-rose-700"
                                                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                                                        }`}
                                                    role={utrError ? "alert" : "status"}
                                                >
                                                    {utrError ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                                                    <span>{utrError || utrSuccess}</span>
                                                </div>
                                            )}
                                        </form>
                                    </section>

                                    <section className="mb-6">
                                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                            <h4 className="text-[16px] font-semibold text-[#1A1A1A]">Wallet transaction history</h4>
                                            {utrHistoryLoading && <Loader2 className="h-4 w-4 animate-spin text-[#8A7A50]" />}
                                        </div>
                                        {utrHistoryError ? (
                                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-[12px] text-rose-700" role="alert">
                                                <span className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{utrHistoryError}</span>
                                                <button type="button" onClick={() => void fetchWalletInfo()} className="font-semibold underline underline-offset-2 hover:no-underline">Try again</button>
                                            </div>
                                        ) : utrHistory.length === 0 ? (
                                            <p className="rounded-lg border border-[#E8E0D5] bg-white px-3 py-4 text-[12px] text-[#8A8A8A]">No wallet transactions yet.</p>
                                        ) : (() => {
                                            const normalizeEntryStatus = (entry: any) => {
                                                const raw = String(entry.walletStatus ?? entry.status ?? entry.approvalStatus ?? entry.utrStatus ?? entry.verificationStatus ?? "").trim().toUpperCase();
                                                return raw === "UPLOADED" ? "PENDING" : raw;
                                            };
                                            const normalizeEntryType = (entry: any) =>
                                                String(entry.transactionType ?? "").trim().toLowerCase();

                                            const pendingCount = utrHistory.filter((e) => normalizeEntryStatus(e) === "PENDING").length;
                                            const creditCount = utrHistory.filter((e) => normalizeEntryType(e) === "credit").length;
                                            const debitCount = utrHistory.filter((e) => normalizeEntryType(e) === "debit").length;

                                            const tabOptions: Array<{ id: "PENDING" | "CREDIT" | "DEBIT" | "ALL"; label: string; count: number }> = [
                                                { id: "PENDING", label: "Pending", count: pendingCount },
                                                { id: "CREDIT", label: "Credits", count: creditCount },
                                                { id: "DEBIT", label: "Debits", count: debitCount },
                                                { id: "ALL", label: "All", count: utrHistory.length },
                                            ];

                                            const filteredHistory = utrHistory
                                                .filter((entry) => {
                                                    if (walletHistoryTab === "PENDING") return normalizeEntryStatus(entry) === "PENDING";
                                                    if (walletHistoryTab === "CREDIT") return normalizeEntryType(entry) === "credit";
                                                    if (walletHistoryTab === "DEBIT") return normalizeEntryType(entry) === "debit";
                                                    return true;
                                                })
                                                .sort((a, b) => {
                                                    const ap = normalizeEntryStatus(a) === "PENDING" ? 0 : 1;
                                                    const bp = normalizeEntryStatus(b) === "PENDING" ? 0 : 1;
                                                    return ap - bp;
                                                });

                                            return (
                                                <div className="space-y-3">
                                                    <div className="flex items-center gap-1.5 overflow-x-auto rounded-lg border border-[#E8E0D5] bg-[#FAF7F0] p-1" role="tablist" aria-label="Wallet transaction filters">
                                                        {tabOptions.map((tab) => (
                                                            <button
                                                                key={tab.id}
                                                                type="button"
                                                                role="tab"
                                                                aria-selected={walletHistoryTab === tab.id}
                                                                onClick={() => setWalletHistoryTab(tab.id)}
                                                                className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-[11.5px] font-semibold transition ${
                                                                    walletHistoryTab === tab.id
                                                                        ? "bg-[#8B6914] text-white shadow-xs"
                                                                        : "text-[#6B6258] hover:bg-white/80 hover:text-[#1A1A1A]"
                                                                }`}
                                                            >
                                                                {tab.label} ({tab.count})
                                                            </button>
                                                        ))}
                                                    </div>
                                                    {filteredHistory.length === 0 ? (
                                                        <p className="rounded-lg border border-[#E8E0D5] bg-white px-3 py-4 text-[12px] text-[#8A8A8A]">
                                                            No {walletHistoryTab === "ALL" ? "" : `${walletHistoryTab.toLowerCase()} `}transactions found.
                                                        </p>
                                                    ) : (
                                                        <div className="space-y-2.5">
                                                            {filteredHistory.map((entry, index) => {
                                                                const status = normalizeEntryStatus(entry);
                                                                const statusUpper = status.toUpperCase();
                                                                const statusTone = ["APPROVED", "SUCCESS", "CONFIRMED"].includes(statusUpper)
                                                                    ? "bg-emerald-50 text-emerald-700"
                                                                    : ["REJECTED", "FAILED", "DECLINED"].includes(statusUpper)
                                                                        ? "bg-rose-50 text-rose-700"
                                                                        : "bg-amber-50 text-amber-700";
                                                                const txType = normalizeEntryType(entry);
                                                                const isDebit = txType === "debit";
                                                                const isCredit = txType === "credit";
                                                                const amount = entry.transactionAmount ?? entry.amount;
                                                                const transactionDate = entry.transactionDate ?? entry.createdAt;
                                                                const slipUrl = resolveS3ImageUrl(entry.transactionSlipUrl ?? entry.documentUrl ?? entry.documentPath);
                                                                const utr = entry.utrNumber ?? entry.utr;
                                                                const commentText = typeof (entry.comments ?? entry.comment) === "string"
                                                                    ? String(entry.comments ?? entry.comment).trim()
                                                                    : "";
                                                                const title = isDebit
                                                                    ? "Order Payment"
                                                                    : utr
                                                                        ? `UTR: ${utr}`
                                                                        : "Bank Transfer";
                                                                return (
                                                                    <div key={entry.id ?? entry.utrId ?? entry.documentId ?? index} className="rounded-xl border border-[#E8E0D5] bg-white px-4 py-3">
                                                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                                                            <div className="min-w-0">
                                                                                <div className="flex flex-wrap items-center gap-2">
                                                                                    <p className="text-[13px] font-semibold text-[#1A1A1A]">{title}</p>
                                                                                    {isCredit && (
                                                                                        <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                                                                                            Credit
                                                                                        </span>
                                                                                    )}
                                                                                    {isDebit && (
                                                                                        <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-700">
                                                                                            Debit
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                                <p className="mt-1 text-[11px] text-[#8A8A8A]">{transactionDate ? formatDateOnly(transactionDate) : "—"}</p>
                                                                            </div>
                                                                            <div className="text-right shrink-0">
                                                                                {amount != null && (
                                                                                    <p className={`text-[13.5px] font-bold ${isDebit ? "text-rose-600" : isCredit ? "text-emerald-700" : "text-[#1A1A1A]"}`}>
                                                                                        {isDebit ? `- ${DISPLAY_INR(Number(amount))}` : isCredit ? `+ ${DISPLAY_INR(Number(amount))}` : DISPLAY_INR(Number(amount))}
                                                                                    </p>
                                                                                )}
                                                                                <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${statusTone}`}>
                                                                                    {status || "Status unavailable"}
                                                                                </span>
                                                                            </div>
                                                                        </div>
                                                                        {(commentText || slipUrl) && (
                                                                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#F0EBE1] pt-2 text-[11px] text-[#6B6258]">
                                                                                {commentText && <span>{commentText}</span>}
                                                                                {slipUrl && <a href={slipUrl} target="_blank" rel="noreferrer" className="font-semibold text-[#8B6914] hover:underline">View payment slip</a>}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                    </section>
                                </>
                            )}
                        </div>
                    )}

                    {/* ── ORDERS TAB ── */}
                    {s.activeTab === "orders" && (
                        <div className="p-3.5 sm:p-5 md:p-6">
                            <h3 className="text-[18px] font-semibold text-[#1A1A1A] mb-4 sm:mb-5">Order History</h3>
                            {s.isOrdersLoading ? (
                                <div className="flex items-center justify-center py-16 gap-2 text-[#8A8A8A]">
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                    <span className="text-[12px]">Loading orders...</span>
                                </div>
                            ) : s.orders.length === 0 ? (
                                <div className="text-center py-16">
                                    <ShoppingBag className="h-8 w-8 text-[#D1C7BB] mx-auto mb-3" />
                                    <p className="text-[13px] font-semibold text-[#1A1A1A] mb-1">No orders yet</p>
                                    <p className="text-[12px] text-[#8A8A8A] mb-5">Explore our collection and place your first order</p>
                                    <button onClick={() => navigate("/physical-gold")} className="px-5 py-2 rounded-lg bg-[#8B6914] text-white text-[12px] font-medium hover:bg-[#7A5C10] transition">Explore Collection</button>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {s.orders.map((order) => {
                                        const isExp = s.expandedOrderId === order.orderId;
                                        const tracking = s.deliveryTracking[order.orderId];
                                        const isTrackingLoading = s.trackingLoadingOrderId === order.orderId;
                                        const trackingUnavailable = s.trackingErrorOrderId === order.orderId;
                                        const displayPaymentMode = order.paymentModeDisplay || (order.paymentMode?.toUpperCase() === 'CASHFREE' ? 'ONLINE' : order.paymentMode);
                                        const isPaymentPending = (order.paymentStatus?.toUpperCase() === 'PENDING' || order.paymentStatus?.toUpperCase() === 'PAYMENT_PENDING') &&
                                            order.orderStatus?.toUpperCase() !== 'EXPIRED' &&
                                            order.orderStatus?.toUpperCase() !== 'CANCELLED' &&
                                            order.orderStatus?.toUpperCase() !== 'FAILED';
                                        const isPaymentFailed = order.paymentStatus?.toUpperCase() === 'FAILED' || order.orderStatus?.toUpperCase() === 'FAILED';
                                        const isOrderSuccessful = order.orderStatus?.toUpperCase() === 'CONFIRMED' ||
                                            order.orderStatus?.toUpperCase() === 'DELIVERED' ||
                                            order.orderStatus?.toUpperCase() === 'COMPLETED' ||
                                            order.paymentStatus?.toUpperCase() === 'SUCCESS' ||
                                            order.paymentStatus?.toUpperCase() === 'COMPLETED' ||
                                            order.paymentStatus?.toUpperCase() === 'PAID';
                                        return (
                                            <div key={order.orderId} className="border border-[#E8E0D5] rounded-xl overflow-hidden bg-white shadow-2xs">
                                                {/* Order Header */}
                                                <div
                                                    onClick={() => !isPaymentFailed && toggleOrderExpand(order.orderId)}
                                                    className={`flex items-start gap-2.5 sm:gap-3 p-3.5 sm:p-4 ${!isPaymentFailed ? "cursor-pointer hover:bg-[#FAF8F5]" : ""} transition-colors`}
                                                >
                                                    {/* Order Icon - hidden in mobile responsive, displayed on sm+ */}
                                                    <div className="hidden sm:flex h-10 w-10 rounded-xl bg-[#F5EDD6] items-center justify-center text-[#8B6914] shrink-0 mt-0.5">
                                                        <Package className="h-5 w-5" />
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div className="min-w-0 flex-1">
                                                                <p className="text-[12.5px] sm:text-[13px] font-semibold text-[#1A1A1A] truncate" title={order.orderNumber}>
                                                                    Order #{order.orderNumber}
                                                                </p>
                                                                <p className="text-[11px] text-[#8A8A8A] mt-0.5">
                                                                    {formatDate(order.createdAt || order.paymentExpiry)}
                                                                </p>
                                                            </div>
                                                            <div className="flex flex-col items-end gap-1.5 shrink-0">
                                                                <span className="text-[14px] sm:text-[15px] font-bold text-[#1A1A1A]">{DISPLAY_INR(order.totalAmount)}</span>
                                                                {isPaymentPending && (
                                                                    <button
                                                                        type="button"
                                                                        disabled={retryingOrderId === order.orderId}
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleRetryPayment(order);
                                                                        }}
                                                                        className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg bg-[#8B6914] text-white text-[11px] font-medium hover:bg-[#7A5C10] transition shadow-sm disabled:opacity-60"
                                                                    >
                                                                        {retryingOrderId === order.orderId ? (
                                                                            <>
                                                                                <Loader2 className="h-3 w-3 animate-spin" />
                                                                                <span>Processing...</span>
                                                                            </>
                                                                        ) : (
                                                                            <>
                                                                                <CreditCard className="h-3 w-3" />
                                                                                <span>Make Payment</span>
                                                                            </>
                                                                        )}
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-1.5 mt-2 sm:mt-2.5">
                                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${getStatusColor(order.orderStatus)}`}>
                                                                Order: {order.orderStatus}
                                                            </span>
                                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${getStatusColor(order.paymentStatus)}`}>
                                                                Payment: {order.paymentStatus}
                                                            </span>
                                                            {displayPaymentMode && (
                                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${getStatusColor(displayPaymentMode)}`}>
                                                                    {displayPaymentMode}
                                                                </span>
                                                            )}
                                                            {order.couponCode ? (
                                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold whitespace-nowrap text-amber-900 bg-amber-50 border border-amber-200/90 inline-flex items-center gap-1">
                                                                    <Tag className="h-2.5 w-2.5 text-amber-700" />
                                                                    Coupon: {order.couponCode}
                                                                    {typeof order.couponDiscountAmount === 'number' && order.couponDiscountAmount > 0 && (
                                                                        <span>(-{DISPLAY_INR(order.couponDiscountAmount)})</span>
                                                                    )}
                                                                </span>
                                                            ) : typeof order.couponDiscountAmount === 'number' && order.couponDiscountAmount > 0 ? (
                                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold whitespace-nowrap text-emerald-800 bg-emerald-50 border border-emerald-200 inline-flex items-center gap-1">
                                                                    <Tag className="h-2.5 w-2.5 text-emerald-600" />
                                                                    Coupon Discount: -{DISPLAY_INR(order.couponDiscountAmount)}
                                                                </span>
                                                            ) : null}
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Actions */}
                                                {!isPaymentFailed && (
                                                    <div className="flex items-center gap-2 px-3.5 sm:px-4 pb-3 border-t border-[#F0EBE1] pt-2.5 sm:pt-3">
                                                        {isOrderSuccessful && (
                                                            <button
                                                                type="button"
                                                                onClick={async (e) => {
                                                                    e.stopPropagation();
                                                                    try {
                                                                        const res = await getInvoicePreviewUrl(order.orderNumber);
                                                                        await downloadInvoiceFromResponse(res);
                                                                    } catch (err) { console.error(err); }
                                                                }}
                                                                className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E0D5] text-[11px] font-medium text-[#8A8A8A] hover:bg-[#F5F2EE] hover:text-[#1A1A1A] transition active:scale-95"
                                                            >
                                                                <FileText className="h-3 w-3" /> Invoice
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                toggleOrderExpand(order.orderId);
                                                            }}
                                                            className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E0D5] text-[11px] font-medium text-[#1A1A1A] hover:bg-[#F5F2EE] transition ml-auto active:scale-95"
                                                        >
                                                            {isExp ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                                                            {isExp ? "Hide Details" : (["ASSIGNED", "ACCEPTED", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED", "COMPLETED", "IN_TRANSIT"].includes(order.orderStatus?.toUpperCase() || "") || order.trackingNumber || tracking ? "Track Order" : "View Details")}
                                                        </button>
                                                    </div>
                                                )}

                                                {/* Expanded Details */}
                                                {isExp && !isPaymentFailed && (
                                                    <div className="border-t border-[#F0EBE1] bg-[#FAFAF8] px-3.5 sm:px-5 py-3 sm:py-4 space-y-3 sm:space-y-4">
                                                        {/* Header */}
                                                        <div className="flex items-center justify-between">
                                                            <p className="text-[11px] font-semibold text-[#8A8A8A] uppercase tracking-wider">
                                                                Order Items ({order.totalItems} piece{order.totalItems > 1 ? "s" : ""})
                                                            </p>
                                                            <p className="text-[11px] text-[#8A8A8A]">{formatDate(order.createdAt || order.paymentExpiry)}</p>
                                                        </div>

                                                        {/* Purchased Items List */}
                                                        <div className="space-y-3">
                                                            {order.items?.map((item: any, i: number) => {
                                                                const existingReview = reviews.find((r) => r.productId === item.productId);
                                                                return (
                                                                    <div key={i} className="bg-white border border-[#E8E0D5] rounded-xl p-3 sm:px-4 sm:py-3.5 shadow-sm">
                                                                        <div className="flex items-start gap-2.5 sm:gap-3">
                                                                            {/* Item Icon - hidden in mobile responsive, displayed on sm+ */}
                                                                            <div className="hidden sm:flex h-9 w-9 rounded-lg bg-[#F5EDD6] items-center justify-center text-[#8B6914] shrink-0 mt-0.5">
                                                                                <Package className="h-4 w-4" />
                                                                            </div>
                                                                            <div className="flex-1 min-w-0">
                                                                                <div className="flex items-start justify-between gap-2">
                                                                                    <p className="text-[12.5px] sm:text-[13px] font-semibold text-[#1A1A1A] leading-snug">
                                                                                        {item.productName || `Product #${item.productId}`}
                                                                                    </p>
                                                                                    <p className="text-[13px] font-semibold text-[#1A1A1A] shrink-0">{DISPLAY_INR(item.subtotal)}</p>
                                                                                </div>
                                                                                {item.variant && (
                                                                                    <p className="text-[11px] text-[#8B6914] font-medium mt-0.5">{item.variant}</p>
                                                                                )}
                                                                                <p className="text-[11px] text-[#8A8A8A] mt-0.5">
                                                                                    Qty: {item.quantity} · {DISPLAY_INR(item.price)} per pc
                                                                                </p>
                                                                                <div className="mt-2 space-y-1.5">
                                                                                    {existingReview && (
                                                                                        <div className="flex items-center justify-between gap-2">
                                                                                            <div className="flex items-center gap-0.5">
                                                                                                {[1, 2, 3, 4, 5].map((star) => (
                                                                                                    <Star key={star} className="h-3 w-3"
                                                                                                        fill={star <= existingReview.rating ? "#F5B301" : "none"}
                                                                                                        stroke={star <= existingReview.rating ? "#F5B301" : "#D1C7BB"}
                                                                                                    />
                                                                                                ))}
                                                                                                <span className="ml-1 text-[11px] text-[#8A8A8A] font-medium">{REVIEW_RATING_LABELS[existingReview.rating]}</span>
                                                                                            </div>
                                                                                            {order.orderStatus?.toUpperCase() === "DELIVERED" && (
                                                                                                <button
                                                                                                    type="button"
                                                                                                    onClick={() => openProductReview(item)}
                                                                                                    className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-[#8B6914] hover:text-[#5f470d] shrink-0 cursor-pointer"
                                                                                                >
                                                                                                    <Star className="h-3 w-3 shrink-0" fill="#F5B301" stroke="#8B6914" />
                                                                                                    Edit rating
                                                                                                </button>
                                                                                            )}
                                                                                        </div>
                                                                                    )}
                                                                                    {order.orderStatus?.toUpperCase() === "DELIVERED" && (
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => openProductReview(item)}
                                                                                            className={`inline-flex items-center gap-1 text-[11px] font-semibold text-[#8B6914] hover:text-[#5f470d] cursor-pointer ${existingReview ? "sm:hidden" : ""}`}
                                                                                        >
                                                                                            <Star className="h-3 w-3 shrink-0" fill={existingReview ? "#F5B301" : "none"} stroke="#8B6914" />
                                                                                            {existingReview ? "Edit rating" : "Rate product"}
                                                                                        </button>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>

                                                        {/* Delivery Address & Order Summary */}
                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                            {/* Delivery Address */}
                                                            {(order.address || order.flatNo || tracking?.deliveryAddress) && (
                                                                <div className="bg-white border border-[#E8E0D5] rounded-xl p-3.5 flex items-start gap-2.5 shadow-sm">
                                                                    <MapPin className="h-4 w-4 text-[#8B6914] shrink-0 mt-0.5" />
                                                                    <div className="min-w-0 text-[11px]">
                                                                        <p className="font-semibold text-[#1A1A1A] text-[12px] mb-0.5">Delivery Address</p>
                                                                        <p className="text-[#555] leading-relaxed">
                                                                            {tracking?.deliveryAddress || [order.flatNo, order.address, order.landMark, order.state, order.pinCode].filter(Boolean).join(", ")}
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                            )}

                                                            {/* Payment Summary */}
                                                            <div className={`bg-white border border-[#E8E0D5] rounded-xl p-3.5 space-y-2 shadow-sm text-[11px] ${(order.address || order.flatNo || tracking?.deliveryAddress) ? "" : "md:col-span-2"}`}>
                                                                <p className="font-semibold text-[#1A1A1A] text-[12px] mb-1">Payment Summary</p>
                                                                {(() => {
                                                                    const subtotalAmount =
                                                                        toOptionalNum(order.subtotal) ??
                                                                        (order.items?.reduce(
                                                                            (sum, item) => sum + (Number(item.subtotal) || Number(item.price) * Number(item.quantity)),
                                                                            0
                                                                        ) || order.totalAmount);
                                                                    const makingCharges = toOptionalNum(order.totalMakingCharges);
                                                                    const handlingCharges = toOptionalNum(order.totalHandlingCharges);
                                                                    const gstAmount = toOptionalNum(order.totalGstAmount);
                                                                    const discountAmount = toOptionalNum(order.totalDiscountAmount);
                                                                    const couponDiscount = toOptionalNum(order.couponDiscountAmount);
                                                                    const deliveryFee = toOptionalNum(order.deliveryFee);

                                                                    return (
                                                                        <>
                                                                            <div className="flex justify-between text-[#8A8A8A]">
                                                                                <span>Subtotal ({order.totalItems} item{order.totalItems > 1 ? "s" : ""})</span>
                                                                                <span className="font-medium text-[#1A1A1A]">{DISPLAY_INR(subtotalAmount)}</span>
                                                                            </div>
                                                                            {makingCharges !== null && (
                                                                                <div className="flex justify-between text-[#8A8A8A]">
                                                                                    <span>Making Charges</span>
                                                                                    <span className="font-medium text-[#1A1A1A]">{DISPLAY_INR(makingCharges)}</span>
                                                                                </div>
                                                                            )}
                                                                            {handlingCharges !== null && (
                                                                                <div className="flex justify-between text-[#8A8A8A]">
                                                                                    <span>Handling Charges</span>
                                                                                    <span className="font-medium text-[#1A1A1A]">{DISPLAY_INR(handlingCharges)}</span>
                                                                                </div>
                                                                            )}
                                                                            {gstAmount !== null && (
                                                                                <div className="flex justify-between text-[#8A8A8A]">
                                                                                    <span>GST</span>
                                                                                    <span className="font-medium text-[#1A1A1A]">{DISPLAY_INR(gstAmount)}</span>
                                                                                </div>
                                                                            )}
                                                                            {discountAmount !== null && discountAmount > 0 && (
                                                                                <div className="flex justify-between text-emerald-600 font-medium">
                                                                                    <span>Discount</span>
                                                                                    <span>-{DISPLAY_INR(discountAmount)}</span>
                                                                                </div>
                                                                            )}
                                                                            {order.couponCode ? (
                                                                                <div className="flex justify-between text-emerald-800 font-bold">
                                                                                    <span className="flex items-center gap-1">
                                                                                        <Tag className="h-3 w-3 text-emerald-600" /> Coupon ({order.couponCode})
                                                                                    </span>
                                                                                    <span className="text-emerald-700">-{DISPLAY_INR(couponDiscount ?? 0)}</span>
                                                                                </div>
                                                                            ) : couponDiscount !== null && couponDiscount > 0 ? (
                                                                                <div className="flex justify-between text-emerald-800 font-bold">
                                                                                    <span className="flex items-center gap-1">
                                                                                        <Tag className="h-3 w-3 text-emerald-600" /> Coupon Discount
                                                                                    </span>
                                                                                    <span className="text-emerald-700">-{DISPLAY_INR(couponDiscount)}</span>
                                                                                </div>
                                                                            ) : null}
                                                                            {deliveryFee !== null && (
                                                                                <div className="flex justify-between text-[#8A8A8A]">
                                                                                    <span>Delivery Fee</span>
                                                                                    <span className="font-medium text-[#1A1A1A]">{deliveryFee > 0 ? DISPLAY_INR(deliveryFee) : "FREE"}</span>
                                                                                </div>
                                                                            )}
                                                                            <div className="flex justify-between text-[#1A1A1A] font-bold pt-2 border-t border-[#F0EBE1] text-[12px]">
                                                                                <span>Total Paid</span>
                                                                                <span className="text-[#8B6914] text-[13px]">{DISPLAY_INR(order.totalAmount)}</span>
                                                                            </div>
                                                                        </>
                                                                    );
                                                                })()}
                                                                <div className="pt-1 flex items-center justify-between text-[11px] text-[#6D6D6D]">
                                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                                        <CreditCard className="h-3.5 w-3.5 text-[#8B6914] shrink-0" />
                                                                        <span className="truncate">{displayPaymentMode}{order.txnId ? ` (${order.txnId})` : ""}</span>
                                                                    </div>
                                                                    <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${getStatusColor(order.paymentStatus)}`}>
                                                                        {order.paymentStatus}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Delivery Tracking Section */}
                                                        <div className="pt-2 border-t border-[#E8E0D5]">
                                                            <p className="text-[11px] font-semibold text-[#8A8A8A] uppercase tracking-wider mb-2">
                                                                Order Delivery & Tracking
                                                            </p>

                                                            {isTrackingLoading ? (
                                                                <div className="flex items-center gap-2 rounded-xl border border-[#E8E0D5] bg-white px-4 py-3 text-[12px] text-[#8A8A8A]">
                                                                    <Loader2 className="h-4 w-4 animate-spin text-[#8B6914]" /> Loading delivery updates...
                                                                </div>
                                                            ) : tracking ? (
                                                                <section className="rounded-xl border border-[#E8E0D5] bg-white overflow-hidden shadow-sm" aria-label="Delivery tracking">
                                                                    {/* Status Banner */}
                                                                    <div className="bg-gradient-to-r from-[#1A1200] to-[#2C2000] px-4 py-3 flex items-center justify-between gap-3">
                                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                                            <div className="h-8 w-8 rounded-lg bg-[#8B6914]/30 flex items-center justify-center shrink-0">
                                                                                <Truck className="h-4 w-4 text-[#C9A84C]" />
                                                                            </div>
                                                                            <div className="min-w-0">
                                                                                <p className="text-[12px] font-semibold text-white truncate">{tracking.statusLabel || "In Transit"}</p>
                                                                                <p className="text-[10px] text-[#8A7A50] mt-0.5 truncate">{tracking.statusDescription || "Your order is on its way"}</p>
                                                                            </div>
                                                                        </div>
                                                                        <span className="shrink-0 rounded-full bg-emerald-500/20 border border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-400 whitespace-nowrap">
                                                                            {tracking.statusLabel || tracking.status || "Active"}
                                                                        </span>
                                                                    </div>

                                                                    <div className="p-4 space-y-3">
                                                                        {/* Meta info */}
                                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                                            {tracking.trackingNumber && (
                                                                                <div className="flex items-center gap-2 bg-[#F5F2EE] rounded-lg px-3 py-2">
                                                                                    <span className="text-[10px] text-[#8A8A8A] shrink-0">Tracking ID</span>
                                                                                    <span className="text-[11px] font-semibold text-[#1A1A1A] truncate ml-auto">{tracking.trackingNumber}</span>
                                                                                </div>
                                                                            )}
                                                                            {tracking.deliveryBoy && (
                                                                                <div className="flex items-center gap-2 bg-[#F5F2EE] rounded-lg px-3 py-2">
                                                                                    <span className="text-[10px] text-[#8A8A8A] shrink-0">Partner</span>
                                                                                    <span className="text-[11px] font-semibold text-[#1A1A1A] truncate ml-auto">
                                                                                        {`${tracking.deliveryBoy.firstName || ""} ${tracking.deliveryBoy.lastName || ""}`.trim() || "Assigned"}
                                                                                        {tracking.deliveryBoy.vehicleNumber ? ` · ${tracking.deliveryBoy.vehicleNumber}` : ""}
                                                                                    </span>
                                                                                </div>
                                                                            )}
                                                                        </div>

                                                                        {/* Timeline */}
                                                                        {/* Timeline - Display strictly the actual events returned from the API */}
                                                                        {(() => {
                                                                            const timelineEvents = tracking.timeline || [];
                                                                            if (!timelineEvents.length) return null;

                                                                            const currentStatus = (tracking.status || order.orderStatus || "").toUpperCase();
                                                                            const isOrderDelivered = currentStatus === "DELIVERED" || currentStatus === "COMPLETED";

                                                                            const stepsToRender = timelineEvents.map((ev: any, idx: number) => {
                                                                                const isLastEvent = idx === timelineEvents.length - 1;
                                                                                return {
                                                                                    status: ev.status || `STEP_${idx}`,
                                                                                    statusLabel: ev.statusLabel || ev.status || "Status Update",
                                                                                    description: ev.description || "",
                                                                                    timestamp: ev.timestamp,
                                                                                    isCompleted: true,
                                                                                    isCurrent: isLastEvent && !isOrderDelivered,
                                                                                };
                                                                            });

                                                                            if (!stepsToRender.length) return null;

                                                                            return (
                                                                                <div>
                                                                                    <p className="text-[10px] font-semibold text-[#8A8A8A] uppercase tracking-wider mb-2.5 mt-1">
                                                                                        Delivery Timeline
                                                                                    </p>
                                                                                    <ol className="space-y-0">
                                                                                        {stepsToRender.map((step, index) => {
                                                                                            const isLast = index === stepsToRender.length - 1;
                                                                                            const isFailed = step.status?.toUpperCase() === "CANCELLED" || step.status?.toUpperCase() === "FAILED";

                                                                                            return (
                                                                                                <li key={`${step.status}-${index}`} className="relative flex gap-3">
                                                                                                    <div className="flex flex-col items-center">
                                                                                                        {isFailed ? (
                                                                                                            <div className="h-5 w-5 rounded-full flex items-center justify-center shrink-0 z-10 mt-0.5 bg-rose-500 text-white shadow-2xs">
                                                                                                                <X className="h-3 w-3 stroke-[2.5]" />
                                                                                                            </div>
                                                                                                        ) : (
                                                                                                            <div className="h-5 w-5 rounded-full flex items-center justify-center shrink-0 z-10 mt-0.5 bg-emerald-500 text-white shadow-2xs">
                                                                                                                <Check className="h-3 w-3 stroke-[2.5]" />
                                                                                                            </div>
                                                                                                        )}
                                                                                                        {!isLast && (
                                                                                                            <span className="w-0.5 flex-1 my-1 bg-emerald-500" />
                                                                                                        )}
                                                                                                    </div>
                                                                                                    <div className={`pb-3.5 min-w-0 ${isLast ? "pb-0" : ""}`}>
                                                                                                        <div className="flex items-center gap-2">
                                                                                                            <p className="text-[12px] font-semibold text-[#1A1A1A]">
                                                                                                                {step.statusLabel}
                                                                                                            </p>
                                                                                                            {step.isCurrent && (
                                                                                                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300/60 uppercase">
                                                                                                                    Current
                                                                                                                </span>
                                                                                                            )}
                                                                                                        </div>
                                                                                                        {step.description && (
                                                                                                            <p className="text-[11px] mt-0.5 leading-4 text-[#555]">
                                                                                                                {step.description}
                                                                                                            </p>
                                                                                                        )}
                                                                                                        {step.timestamp && (
                                                                                                            <p className="text-[10px] text-[#8A8A8A] font-medium mt-0.5">
                                                                                                                {formatTimelineDate(step.timestamp)}
                                                                                                            </p>
                                                                                                        )}
                                                                                                    </div>
                                                                                                </li>
                                                                                            );
                                                                                        })}
                                                                                    </ol>
                                                                                </div>
                                                                            );
                                                                        })()}
                                                                    </div>
                                                                </section>
                                                            ) : trackingUnavailable ? (
                                                                <div className="rounded-xl border border-[#E8E0D5] bg-[#FAFAF8] px-4 py-4 flex items-center gap-3">
                                                                    <div className="h-8 w-8 rounded-lg bg-[#F5EDD6] flex items-center justify-center shrink-0">
                                                                        <Truck className="h-4 w-4 text-[#8B6914]" />
                                                                    </div>
                                                                    <p className="text-[12px] text-[#6D6D6D] leading-4">Tracking will appear here once your order is assigned and out for delivery.</p>
                                                                </div>
                                                            ) : null}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                    {/* ── MY PRIZES TAB ── */}
                    {campaignsVisible && s.activeTab === "rewards" && (
                        <div className="p-6 space-y-4">
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <h3 className="text-[18px] font-semibold text-[#1A1A1A]">My Campaign Prizes</h3>
                                    <p className="text-[12px] text-[#6B655D]">
                                        Claim won campaign prizes and track delivery status.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => navigate("/physical-gold/campaigns")}
                                    className="px-3 py-1.5 rounded-lg border border-[#D4AF37] text-[#8B6914] text-[12px] font-semibold hover:bg-[#FAF6EA]"
                                >
                                    Browse Campaigns
                                </button>
                            </div>

                            {loadingPrizes ? (
                                <div className="py-10 text-center text-[13px] text-[#6B655D]">
                                    Loading prizes…
                                </div>
                            ) : myPrizes.length === 0 ? (
                                <div className="py-10 text-center rounded-xl border border-[#EFEAE2] bg-[#FAF8F4] text-[13px] text-[#6B655D]">
                                    You haven't won any campaign prizes yet.
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {myPrizes.map((prize) => (
                                        <div
                                            key={prize.winnerId}
                                            className="p-4 rounded-xl border border-[#E8E0D5] bg-[#FAF8F4] flex flex-wrap items-center justify-between gap-3"
                                        >
                                            <div>
                                                <div className="text-[11px] font-bold text-[#8B6914] uppercase">
                                                    Rank #{prize.winningRank} · {prize.customerStatus?.replace(/_/g, " ")}
                                                </div>
                                                <div className="text-[14px] font-semibold text-[#1A1A1A] mt-0.5">
                                                    {prize.rewardProductName} ({prize.rewardWeightGrams}g × {prize.rewardQuantity})
                                                </div>
                                                <div className="text-[12px] text-[#6B655D]">
                                                    {prize.campaignName} · Draw {prize.drawDate}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setClaimingPrize(prize)}
                                                className="px-4 py-2 rounded-lg bg-[#8B6914] text-white text-[12px] font-semibold hover:bg-[#745610]"
                                            >
                                                {prize.claimAvailable ? "Claim Prize" : "View Delivery"}
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {claimingPrize && (
                                <PrizeClaimModal
                                    prize={claimingPrize}
                                    onClose={() => setClaimingPrize(null)}
                                    onClaimed={() => void loadMyPrizes()}
                                    setToast={(t) => patch({ toast: t })}
                                />
                            )}
                        </div>
                    )}

                    {/* ── SUPPORT TAB ── */}
                    {s.activeTab === "support" && (
                        <div className="p-6">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-[18px] font-semibold text-[#1A1A1A]">Help & Support</h3>
                                {!s.showQueryForm && (
                                    <button
                                        onClick={handleOpenQueryForm}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#8B6914] text-white text-[14px] font-medium hover:bg-[#7A5C10] transition"
                                    >
                                        <Plus className="h-3 w-3" strokeWidth={2.5} /> New Query
                                    </button>
                                )}
                            </div>

                            {/* Status Filter */}
                            {!s.showQueryForm && (
                                <div className="mb-5 max-w-xs">
                                    <label htmlFor="query-status" className={labelCls}>Query status</label>
                                    <div className="relative">
                                        <select
                                            id="query-status"
                                            value={s.queryStatusFilter}
                                            onChange={(event) => {
                                                const status = event.target.value;
                                                patch({ queryStatusFilter: status, queries: [] });
                                                loadQueries(status);
                                            }}
                                            className={`${inputCls} appearance-none pr-9 font-medium cursor-pointer`}
                                        >
                                            <option value="PENDING">Pending</option>
                                            <option value="COMPLETED">Completed</option>
                                            <option value="CANCELLED">Cancelled</option>
                                        </select>
                                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A8A8A]" />
                                    </div>
                                </div>
                            )}

                            {/* New Query Form */}
                            {s.showQueryForm && (
                                <div className="border border-[#E8E0D5] rounded-xl p-5 mb-5 space-y-4 bg-[#FAFAF8]">
                                    <h4 className="text-[13px] font-semibold text-[#1A1A1A]">Submit a New Query</h4>

                                    {/* Auto-filled contact info */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label className={labelCls}>Email <span className="text-rose-500">*</span></label>
                                            <input
                                                type="email"
                                                value={s.profileForm.email || ''}
                                                disabled={isSupportEmailLocked}
                                                onChange={(e) => {
                                                    patchProfile({ email: e.target.value });
                                                    patch({ queryFormErrors: { ...s.queryFormErrors, email: '' } });
                                                }}
                                                placeholder="Enter your email"
                                                className={`${inputCls} ${isSupportEmailLocked ? 'bg-[#F5F2EE] cursor-not-allowed opacity-70' : !s.profileForm.email ? 'border-amber-300 focus:border-amber-500' : ''}`}
                                            />
                                            {s.queryFormErrors.email && <p className="text-[11px] text-rose-500 mt-1">{s.queryFormErrors.email}</p>}
                                        </div>
                                        <div>
                                            <label className={labelCls}>Mobile Number <span className="text-rose-500">*</span></label>
                                            <input
                                                type="tel"
                                                value={s.profileForm.mobileNumber || ''}
                                                disabled={isSupportMobileLocked}
                                                onChange={(e) => {
                                                    const val = formatMobileNumber(e.target.value);
                                                    if (val.length <= 10) {
                                                        patchProfile({ mobileNumber: val });
                                                        patch({ queryFormErrors: { ...s.queryFormErrors, mobileNumber: '' } });
                                                    }
                                                }}
                                                placeholder="Enter 10-digit mobile number"
                                                maxLength={10}
                                                className={`${inputCls} ${isSupportMobileLocked ? 'bg-[#F5F2EE] cursor-not-allowed opacity-70' : !s.profileForm.mobileNumber ? 'border-amber-300 focus:border-amber-500' : ''}`}
                                            />
                                            {s.queryFormErrors.mobileNumber && <p className="text-[11px] text-rose-500 mt-1">{s.queryFormErrors.mobileNumber}</p>}
                                        </div>
                                    </div>

                                    <div>
                                        <label className={labelCls}>Your Query <span className="text-rose-500">*</span></label>
                                        <textarea
                                            value={s.queryForm.query}
                                            onChange={(e) => patch({
                                                queryForm: { ...s.queryForm, query: e.target.value },
                                                queryFormErrors: { ...s.queryFormErrors, query: '' },
                                            })}
                                            placeholder="Describe your issue or question..."
                                            className={`${inputCls} resize-none`}
                                            rows={3}
                                        />
                                        {s.queryFormErrors.query && <p className="text-[11px] text-rose-500 mt-1">{s.queryFormErrors.query}</p>}
                                    </div>

                                    {/* File Upload (optional) */}
                                    <div>
                                        <label className={labelCls}>Attach Screenshot <span className="text-[#BEB5AA]">(optional)</span></label>
                                        {s.queryForm.file ? (
                                            <div className="flex items-center gap-2 px-3 py-2 border border-[#E8E0D5] rounded-lg bg-white">
                                                <Paperclip className="h-3.5 w-3.5 text-[#8B6914] shrink-0" />
                                                <span className="text-[12px] text-[#1A1A1A] flex-1 truncate">{s.queryForm.file.name}</span>
                                                <button
                                                    onClick={() => patch({ queryForm: { ...s.queryForm, file: null } })}
                                                    className="text-[#8A8A8A] hover:text-rose-500 transition"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        ) : (
                                            <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-[#E8E0D5] rounded-lg bg-white cursor-pointer hover:border-[#8B6914] transition">
                                                <Paperclip className="h-3.5 w-3.5 text-[#8A8A8A]" />
                                                <span className="text-[12px] text-[#8A8A8A]">Click to attach a file</span>
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    className="hidden"
                                                    onChange={(e) => {
                                                        const file = e.target.files?.[0] || null;
                                                        if (!file) return;
                                                        const allowed = file.type.startsWith('image/');
                                                        if (!allowed) {
                                                            patch({ queryFormErrors: { ...s.queryFormErrors, file: 'Only image files are allowed.' } });
                                                            e.target.value = '';
                                                            return;
                                                        }
                                                        if (file.size > 5 * 1024 * 1024) {
                                                            patch({ queryFormErrors: { ...s.queryFormErrors, file: 'Attachment must be 5 MB or smaller.' } });
                                                            e.target.value = '';
                                                            return;
                                                        }
                                                        patch({
                                                            queryForm: { ...s.queryForm, file },
                                                            queryFormErrors: { ...s.queryFormErrors, file: '' },
                                                        });
                                                    }}
                                                />
                                            </label>
                                        )}
                                        {s.queryFormErrors.file && <p className="text-[11px] text-rose-500 mt-1">{s.queryFormErrors.file}</p>}
                                    </div>

                                    <div className="flex gap-3 pt-1">
                                        <button
                                            onClick={() => patch({ showQueryForm: false, queryForm: { query: '', comments: '', file: null }, queryFormErrors: {} })}
                                            className="px-4 py-2 rounded-lg border border-[#E8E0D5] text-[12px] font-medium text-[#8A8A8A] hover:bg-[#F5F2EE] transition"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            onClick={handleSubmitQuery}
                                            disabled={s.isSubmittingQuery || s.isUploadingFile}
                                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#8B6914] text-white text-[12px] font-medium hover:bg-[#7A5C10] transition disabled:opacity-60"
                                        >
                                            {s.isUploadingFile ? (
                                                <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading...</>
                                            ) : s.isSubmittingQuery ? (
                                                <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Submitting...</>
                                            ) : (
                                                <><Send className="h-3.5 w-3.5" /> Submit Query</>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Queries List */}
                            {!s.showQueryForm && (s.isQueriesLoading ? (
                                <div className="flex items-center justify-center py-16 gap-2 text-[#8A8A8A]">
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                    <span className="text-[12px]">Loading queries...</span>
                                </div>
                            ) : s.queries.length === 0 ? (
                                <div className="text-center py-16">
                                    <MessageSquare className="h-8 w-8 text-[#D1C7BB] mx-auto mb-3" />
                                    <p className="text-[13px] font-semibold text-[#1A1A1A] mb-1">No queries yet</p>
                                    <p className="text-[12px] text-[#8A8A8A]">Submit a query and our team will get back to you</p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto rounded-xl border border-[#E8E0D5] bg-white shadow-xs">
                                    <table className="w-full text-left border-collapse">
                                        <thead>
                                            <tr className="border-b border-[#E8E0D5] bg-[#FAFAF8] text-[#1A1A1A] text-xs sm:text-sm">
                                                <th className="py-3.5 px-4 font-semibold text-center w-16">SNO</th>
                                                <th className="py-3.5 px-4 font-semibold w-48 sm:w-56">Ticket Id</th>
                                                <th className="py-3.5 px-4 font-semibold">Query</th>
                                                <th className="py-3.5 px-4 font-semibold text-center w-64 sm:w-80">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#E8E0D5]/70 text-xs sm:text-sm">
                                            {s.queries.map((q, idx) => {
                                                const ticketId = q.ticketId || q.id;
                                                const isResolved = q.queryStatus === 'COMPLETED' || q.issueResolved === true;
                                                const isCancelled = q.queryStatus === 'CANCELLED';
                                                const canReplyOrCancel = q.queryStatus === 'PENDING' && !isResolved && !isCancelled;

                                                return (
                                                    <tr key={q.id} className="hover:bg-[#FAF8F5]/60 transition">
                                                        {/* SNO */}
                                                        <td className="py-4 px-4 text-center font-medium text-[#1A1A1A] align-top">
                                                            {idx + 1}
                                                        </td>

                                                        {/* Ticket Id & Status */}
                                                        <td className="py-4 px-4 align-top">
                                                            <div className="font-bold text-[#1A1A1A] text-[13px] sm:text-sm">
                                                                #{q.randomTicketId || ticketId}
                                                            </div>
                                                            <div className="text-[11px] text-[#8A8A8A] mt-0.5">
                                                                Received On: {formatTicketDate(q.createdAt)}
                                                            </div>
                                                            <div className="mt-1.5">
                                                                {isResolved ? (
                                                                    <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-300">
                                                                        Resolved
                                                                    </span>
                                                                ) : q.queryStatus === 'PENDING' ? (
                                                                    <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-600 border border-amber-300">
                                                                        Pending
                                                                    </span>
                                                                ) : isCancelled ? (
                                                                    <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-medium bg-rose-50 text-rose-600 border border-rose-300">
                                                                        Cancelled
                                                                    </span>
                                                                ) : (
                                                                    <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-300">
                                                                        {q.queryStatus}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {(isResolved || isCancelled) && (q.resolvedOn || q.createdAt) && (
                                                                <div className="text-[11px] text-[#8A8A8A] mt-1">
                                                                    Resolved On: {formatTicketDate(q.resolvedOn || q.createdAt)}
                                                                </div>
                                                            )}
                                                        </td>

                                                        {/* Query */}
                                                        <td className="py-4 px-4 align-top">
                                                            <p className="font-bold text-[#1A1A1A] text-[13px] sm:text-sm m-0 leading-snug">
                                                                {q.query}
                                                            </p>
                                                            {q.userDocuments && q.userDocuments.length > 0 && (
                                                                <div className="mt-2 flex flex-wrap gap-2">
                                                                    {q.userDocuments.map((doc: any, docIdx: number) => {
                                                                        const filePath = doc.filePath || doc.adminUploadedFilePath || "";
                                                                        const resolvedUrl = resolveS3ImageUrl(filePath);
                                                                        const fileName = doc.fileName || doc.adminUploadedFileName || "Attachment";
                                                                        const cleanPath = filePath.split("?")[0];
                                                                        const isImg =
                                                                            /\.(jpg|jpeg|png|gif|webp|svg|bmp|jfif|avif)/i.test(fileName) ||
                                                                            /\.(jpg|jpeg|png|gif|webp|svg|bmp|jfif|avif)/i.test(cleanPath) ||
                                                                            /^data:image\//i.test(resolvedUrl) ||
                                                                            (!fileName.includes(".") && !!filePath);

                                                                        return isImg ? (
                                                                            <button
                                                                                type="button"
                                                                                key={doc.userDocumentId || docIdx}
                                                                                onClick={() => setPreviewAttachment({ src: resolvedUrl, alt: fileName })}
                                                                                aria-label={`Preview ${fileName}`}
                                                                                className="inline-block rounded-lg overflow-hidden border border-[#E8E0D5] bg-white hover:border-[#8B6914] shadow-xs transition p-0 cursor-pointer"
                                                                            >
                                                                                <img
                                                                                    src={resolvedUrl}
                                                                                    alt={fileName}
                                                                                    width={52}
                                                                                    height={52}
                                                                                    loading="lazy"
                                                                                    decoding="async"
                                                                                    className="block h-[52px] w-[52px] object-cover"
                                                                                />
                                                                            </button>
                                                                        ) : (
                                                                            <a
                                                                                key={doc.userDocumentId || docIdx}
                                                                                href={resolvedUrl}
                                                                                target="_blank"
                                                                                rel="noopener noreferrer"
                                                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#FAF8F5] border border-[#E8E0D5] text-[11px] text-[#8B6914] hover:border-[#8B6914] transition"
                                                                                title={`View ${fileName}`}
                                                                            >
                                                                                <Paperclip className="h-3 w-3" />
                                                                                <span className="max-w-[140px] truncate">{fileName}</span>
                                                                            </a>
                                                                        );
                                                                    })}
                                                                </div>
                                                            )}
                                                        </td>

                                                        {/* Actions */}
                                                        <td className="py-4 px-4 align-top text-center">
                                                            <div className="flex flex-wrap items-center justify-center gap-2">
                                                                {/* View Comments Button */}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setSelectedHistoryTicket(q)}
                                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0284C7] hover:bg-[#0369A1] text-white text-[12px] font-medium shadow-xs transition cursor-pointer"
                                                                    title="View comments history"
                                                                >
                                                                    <MessageSquare className="h-3.5 w-3.5 fill-current" />
                                                                    View Comments
                                                                </button>

                                                                {/* Reply & Cancel Buttons (Only for PENDING status) */}
                                                                {canReplyOrCancel && (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setSelectedReplyTicket(q);
                                                                                setReplyTextMap(prev => ({ ...prev, [ticketId]: '' }));
                                                                                setReplyFileMap(prev => ({ ...prev, [ticketId]: null }));
                                                                                setReplyErrorMap(prev => ({ ...prev, [ticketId]: '' }));
                                                                            }}
                                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#10B981] hover:bg-[#059669] text-white text-[12px] font-medium shadow-xs transition cursor-pointer"
                                                                            title="Reply to this ticket"
                                                                        >
                                                                            <Pencil className="h-3.5 w-3.5" />
                                                                            Reply
                                                                        </button>

                                                                        <button
                                                                            type="button"
                                                                            onClick={() => patch({
                                                                                cancelQueryConfirmation: {
                                                                                    show: true,
                                                                                    queryId: q.id,
                                                                                    ticketNumber: q.randomTicketId || String(ticketId),
                                                                                },
                                                                            })}
                                                                            disabled={s.cancellingQueryId === q.id}
                                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-rose-300 hover:bg-rose-50 text-rose-500 text-[12px] font-medium shadow-xs transition cursor-pointer disabled:opacity-60"
                                                                            title="Cancel this ticket"
                                                                        >
                                                                            <Ban className="h-3.5 w-3.5" />
                                                                            Cancel
                                                                        </button>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            ))}

                            {/* Ticket Comments History Modal */}
                            {selectedHistoryTicket && (
                                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
                                    <div className="relative w-full max-w-2xl bg-white rounded-xl shadow-2xl border border-[#E8E0D5] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                                        {/* Modal Header */}
                                        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E8E0D5]">
                                            <h3 className="text-base sm:text-lg font-bold text-[#1A1A1A]">
                                                Ticket Comments History
                                            </h3>
                                            <button
                                                type="button"
                                                onClick={() => setSelectedHistoryTicket(null)}
                                                className="text-[#8A8A8A] hover:text-[#1A1A1A] p-1 rounded-lg hover:bg-gray-100 transition cursor-pointer"
                                            >
                                                <X className="h-5 w-5" />
                                            </button>
                                        </div>

                                        {/* Modal Table Content */}
                                        <div className="p-6 overflow-y-auto max-h-[70vh]">
                                            <div className="overflow-x-auto rounded-lg border border-[#E8E0D5]">
                                                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                                                    <thead>
                                                        <tr className="border-b border-[#E8E0D5] bg-[#FAFAF8] text-[#1A1A1A]">
                                                            <th className="py-3 px-4 font-semibold text-center w-16">S.No</th>
                                                            <th className="py-3 px-4 font-semibold w-32">Resolved By</th>
                                                            <th className="py-3 px-4 font-semibold w-28">Date</th>
                                                            <th className="py-3 px-4 font-semibold">Comments / Attachments</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-[#E8E0D5]/70">
                                                        {(() => {
                                                            const historyRows = getTicketHistoryRows(selectedHistoryTicket);
                                                            if (historyRows.length === 0) {
                                                                return (
                                                                    <tr>
                                                                        <td colSpan={4} className="py-8 text-center text-[#8A8A8A] text-xs sm:text-sm">
                                                                            No comments available yet for this ticket.
                                                                        </td>
                                                                    </tr>
                                                                );
                                                            }
                                                            return historyRows.map((row) => (
                                                            <tr key={row.sno} className="hover:bg-[#FAF8F5]/60 transition">
                                                                <td className="py-3.5 px-4 text-center font-medium text-[#1A1A1A] align-top">{row.sno}</td>
                                                                <td className="py-3.5 px-4 font-medium text-[#1A1A1A] align-top">{row.resolvedBy}</td>
                                                                <td className="py-3.5 px-4 text-[#4A4A4A] align-top whitespace-nowrap">{row.date}</td>
                                                                <td className="py-3.5 px-4 align-top">
                                                                    <p className="text-[#1A1A1A] whitespace-pre-wrap leading-relaxed m-0">{row.comments}</p>
                                                                    {row.documents && row.documents.length > 0 && (
                                                                        <div className="mt-2 flex flex-wrap gap-2">
                                                                            {row.documents.map((doc: any, dIdx: number) => {
                                                                                const fPath = doc.filePath || doc.adminUploadedFilePath || "";
                                                                                const rUrl = resolveS3ImageUrl(fPath);
                                                                                const fName = doc.fileName || doc.adminUploadedFileName || "Attachment";
                                                                                const cleanFPath = fPath.split("?")[0];
                                                                                const isImg =
                                                                                    /\.(jpg|jpeg|png|gif|webp|svg|bmp|jfif|avif)/i.test(fName) ||
                                                                                    /\.(jpg|jpeg|png|gif|webp|svg|bmp|jfif|avif)/i.test(cleanFPath) ||
                                                                                    /^data:image\//i.test(rUrl) ||
                                                                                    (!fName.includes(".") && !!fPath);

                                                                                return isImg ? (
                                                                                    <button
                                                                                        type="button"
                                                                                        key={doc.userDocumentId || dIdx}
                                                                                        onClick={() => setPreviewAttachment({ src: rUrl, alt: fName })}
                                                                                        aria-label={`Preview ${fName}`}
                                                                                        className="inline-block rounded-lg overflow-hidden border border-[#E8E0D5] bg-white hover:border-[#8B6914] shadow-xs transition p-0 cursor-pointer"
                                                                                    >
                                                                                        <img
                                                                                            src={rUrl}
                                                                                            alt={fName}
                                                                                            width={56}
                                                                                            height={56}
                                                                                            loading="lazy"
                                                                                            decoding="async"
                                                                                            className="block h-[56px] w-[56px] object-cover"
                                                                                        />
                                                                                    </button>
                                                                                ) : (
                                                                                    <a
                                                                                        key={doc.userDocumentId || dIdx}
                                                                                        href={rUrl}
                                                                                        target="_blank"
                                                                                        rel="noopener noreferrer"
                                                                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#E8E0D5] bg-[#FAF8F5] text-xs text-[#8B6914] hover:border-[#8B6914] transition"
                                                                                        title={fName}
                                                                                    >
                                                                                        <Paperclip className="h-3 w-3" />
                                                                                        <span className="max-w-[120px] truncate">{fName}</span>
                                                                                    </a>
                                                                                );
                                                                            })}
                                                                        </div>
                                                                    )}
                                </td>
                            </tr>
                        ));
                    })()}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Reply to Ticket Modal */}
                            {selectedReplyTicket && (
                                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
                                    <div className="relative w-full max-w-lg bg-white rounded-xl shadow-2xl border border-[#E8E0D5] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                                        {/* Modal Header */}
                                        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E8E0D5]">
                                            <div>
                                                <h3 className="text-base sm:text-lg font-bold text-[#1A1A1A]">
                                                    Reply to Ticket #{selectedReplyTicket.randomTicketId || selectedReplyTicket.ticketId || selectedReplyTicket.id}
                                                </h3>
                                                <p className="text-xs text-[#8A8A8A] mt-0.5">
                                                    Send a follow-up or additional details to our support team
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setSelectedReplyTicket(null)}
                                                className="text-[#8A8A8A] hover:text-[#1A1A1A] p-1 rounded-lg hover:bg-gray-100 transition cursor-pointer"
                                            >
                                                <X className="h-5 w-5" />
                                            </button>
                                        </div>

                                        {/* Modal Content */}
                                        <div className="p-6 space-y-4">
                                            {/* Original Query Preview */}
                                            <div className="p-3 bg-[#FAF8F5] rounded-lg border border-[#E8E0D5] text-xs">
                                                <span className="font-semibold text-[#8B6914] block mb-1">Original Query:</span>
                                                <p className="text-[#1A1A1A] m-0 line-clamp-3">{selectedReplyTicket.query}</p>
                                            </div>

                                            {/* Reply Textarea */}
                                            <div>
                                                <label className={labelCls}>Your Reply <span className="text-rose-500">*</span></label>
                                                <textarea
                                                    rows={4}
                                                    value={replyTextMap[selectedReplyTicket.id] || ''}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        setReplyTextMap(prev => ({ ...prev, [selectedReplyTicket.id]: val }));
                                                        if (val.trim()) setReplyErrorMap(prev => ({ ...prev, [selectedReplyTicket.id]: '' }));
                                                    }}
                                                    placeholder="Type your reply or additional information here..."
                                                    className="w-full px-3.5 py-2.5 border border-[#E8E0D5] rounded-lg text-sm text-[#1A1A1A] placeholder-[#BEB5AA] bg-white focus:outline-none focus:border-[#8B6914] resize-none"
                                                />
                                                {replyErrorMap[selectedReplyTicket.id] && (
                                                    <p className="text-xs text-rose-500 font-medium mt-1">{replyErrorMap[selectedReplyTicket.id]}</p>
                                                )}
                                            </div>

                                            {/* Attachment */}
                                            <div>
                                                <label className={labelCls}>Attach Screenshot <span className="text-[#8A8A8A] font-normal">(optional)</span></label>
                                                {replyFileMap[selectedReplyTicket.id] ? (
                                                    <div className="flex items-center gap-2 px-3 py-2 border border-[#E8E0D5] rounded-lg bg-white text-xs">
                                                        <Paperclip className="h-3.5 w-3.5 text-[#8B6914] shrink-0" />
                                                        <span className="text-[#1A1A1A] flex-1 truncate">{replyFileMap[selectedReplyTicket.id]?.name}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => setReplyFileMap(prev => ({ ...prev, [selectedReplyTicket.id]: null }))}
                                                            className="text-[#8A8A8A] hover:text-rose-500 transition cursor-pointer"
                                                        >
                                                            <X className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-[#E8E0D5] rounded-lg bg-[#FAFAF8] text-xs text-[#8A8A8A] hover:border-[#8B6914] hover:text-[#8B6914] transition cursor-pointer">
                                                        <Paperclip className="h-3.5 w-3.5" />
                                                        <span>Click to attach screenshot (JPEG, PNG up to 5MB)</span>
                                                        <input
                                                            type="file"
                                                            accept="image/*"
                                                            className="hidden"
                                                            onChange={(e) => {
                                                                const file = e.target.files?.[0] || null;
                                                                if (!file) return;
                                                                if (!file.type.startsWith('image/')) {
                                                                    setReplyErrorMap(prev => ({ ...prev, [selectedReplyTicket.id]: 'Only image files are allowed.' }));
                                                                    e.target.value = '';
                                                                    return;
                                                                }
                                                                if (file.size > 5 * 1024 * 1024) {
                                                                    setReplyErrorMap(prev => ({ ...prev, [selectedReplyTicket.id]: 'Attachment must be 5 MB or smaller.' }));
                                                                    e.target.value = '';
                                                                    return;
                                                                }
                                                                setReplyFileMap(prev => ({ ...prev, [selectedReplyTicket.id]: file }));
                                                                setReplyErrorMap(prev => ({ ...prev, [selectedReplyTicket.id]: '' }));
                                                            }}
                                                        />
                                                    </label>
                                                )}
                                            </div>

                                            {/* Modal Actions */}
                                            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E8E0D5]">
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedReplyTicket(null)}
                                                    className="px-4 py-2 border border-[#E8E0D5] text-[#8A8A8A] text-xs font-semibold rounded-lg hover:bg-gray-50 transition cursor-pointer"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={isReplyingTicketId === selectedReplyTicket.id}
                                                    onClick={async () => {
                                                        const ticketId = selectedReplyTicket.id;
                                                        await handleReplyToQuery(ticketId, selectedReplyTicket);
                                                        setSelectedReplyTicket(null);
                                                    }}
                                                    className="inline-flex items-center gap-2 px-5 py-2 bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold rounded-lg transition disabled:opacity-60 cursor-pointer shadow-xs"
                                                >
                                                    {isReplyingTicketId === selectedReplyTicket.id ? (
                                                        <>
                                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                            Sending...
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Send className="h-3.5 w-3.5" />
                                                            Submit Reply
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </main>

            {reviewItem && (
                <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 sm:items-center sm:p-4" onMouseDown={closeProductReview}>
                    <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl sm:max-w-md sm:rounded-2xl sm:p-5" onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="review-title">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h3 id="review-title" className="text-[18px] font-semibold text-[#1A1A1A]">{editingReview ? "Edit your review" : "Write a product review"}</h3>
                                <p className="mt-1 text-[12px] text-[#8A8A8A]">Help other customers make a confident choice.</p>
                            </div>
                            <button type="button" onClick={closeProductReview} aria-label="Close review form" className="rounded-lg p-1 text-[#8A8A8A] hover:bg-[#F5F2EE]"><X className="h-4 w-4" /></button>
                        </div>
                        <div className="mt-3 rounded-lg border border-[#EFE7DC] bg-[#FCFAF7] px-3 py-2">
                            <p className="truncate text-[13px] font-semibold text-[#1A1A1A]">{reviewItem.productName || `Product #${reviewItem.productId}`}</p>
                            <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Verified purchase</p>
                        </div>
                        <div className="my-3 text-center" aria-label="Choose rating">
                            <p className="mb-1 text-[11px] font-semibold text-[#4A443E]">How would you rate this product?</p>
                            <div className="flex justify-center gap-2">{[1, 2, 3, 4, 5].map((value) => (
                                <button type="button" key={value} onClick={() => { setReviewRating(value); setReviewError(""); }} aria-label={`${value} star${value > 1 ? "s" : ""}`} className="rounded-lg p-1 focus:outline-none focus:ring-2 focus:ring-[#C9A84C]/30">
                                    <Star className="h-7 w-7 transition-transform hover:scale-110" fill={value <= reviewRating ? "#F5B301" : "none"} stroke={value <= reviewRating ? "#F5B301" : "#D1C7BB"} />
                                </button>
                            ))}</div>
                            <p className={`mt-1 min-h-4 text-[11px] font-semibold ${reviewRating ? "text-[#8B6914]" : "text-[#A59B90]"}`}>{reviewRating ? REVIEW_RATING_LABELS[reviewRating] : "Tap a star to rate"}</p>
                        </div>
                        <label className={labelCls}>Add a headline <span className="text-rose-500">*</span></label>
                        <input value={reviewTitle} onChange={(event) => { setReviewTitle(event.target.value); setReviewError(""); }} minLength={REVIEW_TITLE_MIN} maxLength={80} placeholder="What stood out most?" className={inputCls} />
                        <p className="mb-2 mt-0.5 flex justify-between text-[9px] text-[#8A8A8A]"><span>Minimum {REVIEW_TITLE_MIN} characters</span><span>{reviewTitle.length}/80</span></p>
                        <label className={labelCls}>Share your experience <span className="text-rose-500">*</span></label>
                        <textarea value={reviewText} onChange={(event) => { setReviewText(event.target.value); setReviewError(""); }} minLength={REVIEW_TEXT_MIN} maxLength={1000} rows={3} placeholder="Share your experience with quality, fit and packaging" className={`${inputCls} resize-none`} />
                        <p className="mt-0.5 flex justify-between text-[9px] text-[#8A8A8A]"><span>Minimum {REVIEW_TEXT_MIN} characters</span><span>{reviewText.length}/1000</span></p>
                        <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#D1C7BB] px-3 py-3 text-[12px] font-medium text-[#6B6B6B] hover:bg-[#FAFAF8]">
                            <ImagePlus className="h-4 w-4 text-[#8B6914]" />
                            <span className="min-w-0 truncate">{reviewFile ? reviewFile.name : "Add photo or video (optional)"}</span>
                            <input type="file" accept=".jpg,.jpeg,.png,.webp,.mp4,.webm" className="hidden" onChange={(event) => selectReviewFile(event.target.files?.[0] || null)} />
                        </label>
                        {reviewFile && <button type="button" onClick={() => setReviewFile(null)} className="mt-2 text-[11px] font-semibold text-rose-600 hover:underline">Remove selected file</button>}
                        <p className="mt-1 text-[10px] text-[#8A8A8A]">Images up to 10 MB · Videos up to 50 MB</p>
                        {reviewError && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-600">{reviewError}</p>}
                        <button type="button" onClick={saveProductReview} disabled={isSavingReview} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8B6914] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#7A5C10] disabled:opacity-60">
                            {isSavingReview && <Loader2 className="h-4 w-4 animate-spin" />}
                            {isSavingReview ? "Saving..." : editingReview ? "Update review" : "Submit review"}
                        </button>
                        <p className="mt-1 text-center text-[9px] text-[#8A8A8A]">Your review will be visible after moderation.</p>
                    </div>
                </div>
            )}

            {/* Profile Incomplete Modal */}
            {s.profileIncompleteModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4">
                    <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-6">
                        <div className="flex items-center gap-3 mb-3">
                            <div className="h-10 w-10 rounded-full bg-amber-50 flex items-center justify-center shrink-0">
                                <AlertTriangle className="h-5 w-5 text-amber-600" />
                            </div>
                            <h3 className="text-[15px] font-semibold text-[#1A1A1A]">Complete Your Profile</h3>
                        </div>
                        <p className="text-[13px] text-[#6B6B6B] mb-5 leading-relaxed">
                            Please complete your profile (name, email, mobile) to continue.
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => patch({ profileIncompleteModal: false })}
                                className="flex-1 px-4 py-2.5 rounded-lg border border-[#E8E0D5] text-[12px] font-medium text-[#6B6B6B] hover:bg-[#F5F2EE] transition"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => {
                                    patch({ profileIncompleteModal: false, activeTab: "info", isEditingProfile: true });
                                    const currentReturnTo = returnTo || searchParams.get("returnTo") || "";
                                    setSearchParams({ tab: "info", ...(currentReturnTo ? { returnTo: currentReturnTo } : { returnTo: "support" }) });
                                }}
                                className="flex-1 px-4 py-2.5 rounded-lg bg-[#8B6914] text-white text-[12px] font-medium hover:bg-[#7A5C10] transition"
                            >
                                Complete Profile
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {s.deleteConfirmation.show && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4">
                    <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 animate-in fade-in zoom-in duration-200">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="h-10 w-10 rounded-full bg-rose-50 flex items-center justify-center">
                                <Trash2 className="h-5 w-5 text-rose-500" />
                            </div>
                            <h3 className="text-[16px] font-semibold text-[#1A1A1A]">Delete Address</h3>
                        </div>
                        <p className="text-[13px] text-[#8A8A8A] mb-6">
                            Are you sure you want to delete this address? This action cannot be undone.
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => patch({ deleteConfirmation: { show: false, addressId: null } })}
                                className="flex-1 px-4 py-2.5 rounded-lg border border-[#E8E0D5] text-[13px] font-medium text-[#1A1A1A] hover:bg-[#F5F2EE] transition"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => s.deleteConfirmation.addressId && handleDeleteAddress(s.deleteConfirmation.addressId)}
                                disabled={s.isAddressLoading}
                                className="flex-1 px-4 py-2.5 rounded-lg bg-rose-500 text-white text-[13px] font-medium hover:bg-rose-600 transition disabled:opacity-60 inline-flex items-center justify-center gap-2"
                            >
                                {s.isAddressLoading ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Deleting...
                                    </>
                                ) : (
                                    <>
                                        <Trash2 className="h-4 w-4" />
                                        Delete
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Cancel Query Confirmation Modal */}
            {s.cancelQueryConfirmation.show && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4">
                    <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 animate-in fade-in zoom-in duration-200">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="h-10 w-10 rounded-full bg-rose-50 flex items-center justify-center">
                                <AlertTriangle className="h-5 w-5 text-rose-500" />
                            </div>
                            <h3 className="text-[16px] font-semibold text-[#1A1A1A]">Cancel Query</h3>
                        </div>
                        <p className="text-[13px] text-[#6B6B6B] mb-6 leading-relaxed">
                            Are you sure you want to cancel query <strong className="text-[#1A1A1A]">#{s.cancelQueryConfirmation.ticketNumber}</strong>? This action cannot be undone.
                        </p>
                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={() => patch({ cancelQueryConfirmation: { show: false, queryId: null, ticketNumber: '' } })}
                                className="flex-1 px-4 py-2.5 rounded-lg border border-[#E8E0D5] text-[13px] font-medium text-[#1A1A1A] hover:bg-[#F5F2EE] transition"
                            >
                                No, Keep Query
                            </button>
                            <button
                                type="button"
                                onClick={() => s.cancelQueryConfirmation.queryId && handleCancelQuery(s.cancelQueryConfirmation.queryId)}
                                disabled={s.cancellingQueryId === s.cancelQueryConfirmation.queryId}
                                className="flex-1 px-4 py-2.5 rounded-lg bg-rose-600 text-white text-[13px] font-medium hover:bg-rose-700 transition disabled:opacity-60 inline-flex items-center justify-center gap-2"
                            >
                                {s.cancellingQueryId === s.cancelQueryConfirmation.queryId ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Cancelling...
                                    </>
                                ) : (
                                    "Yes, Cancel Query"
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Bank Transfer Image Read Error Modal */}
            {bankImageErrorModal && (
                <div
                    className="fixed inset-0 z-[9999] flex items-center justify-center px-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="bank-image-error-title"
                    onClick={() => setBankImageErrorModal("")}
                >
                    <div
                        className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 animate-in fade-in zoom-in duration-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center gap-3 mb-3">
                            <div className="h-10 w-10 rounded-full bg-rose-50 flex items-center justify-center shrink-0">
                                <AlertTriangle className="h-5 w-5 text-rose-500" />
                            </div>
                            <h3 id="bank-image-error-title" className="text-[16px] font-semibold text-[#1A1A1A]">
                                Unable to Read Payment Image
                            </h3>
                        </div>
                        <p className="text-[13px] text-[#6B6B6B] mb-5 leading-relaxed">
                            {bankImageErrorModal}
                        </p>
                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={() => setBankImageErrorModal("")}
                                className="px-4 py-2 rounded-lg bg-[#8B6914] text-white text-[13px] font-semibold hover:bg-[#76570F] transition"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Logout Confirmation Modal */}
            {showLogoutConfirm && (
                <div
                    className="fixed inset-0 z-[9999] flex items-center justify-center px-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
                    onClick={() => !isLoggingOut && setShowLogoutConfirm(false)}
                >
                    <div
                        className="bg-white border border-[#E8E0D5] rounded-2xl shadow-2xl w-full max-w-sm p-6 relative overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            type="button"
                            disabled={isLoggingOut}
                            onClick={() => setShowLogoutConfirm(false)}
                            className="absolute right-4 top-4 h-7 w-7 flex items-center justify-center rounded-full text-[#8A8A8A] hover:bg-[#F5F2EE] hover:text-[#1A1A1A] transition cursor-pointer"
                        >
                            <X className="h-4 w-4" />
                        </button>
                        <div className="flex items-center gap-3 mb-3">
                            <div className="h-11 w-11 rounded-full bg-rose-50 border border-rose-100 flex items-center justify-center shrink-0">
                                <LogOut className="h-5 w-5 text-rose-500" />
                            </div>
                            <div>
                                <h3 className="text-[16px] font-bold text-[#1A1A1A]">Confirm Log Out</h3>
                                <p className="text-[12px] text-[#8A8A8A]">You will need to sign in again</p>
                            </div>
                        </div>
                        <p className="text-[13px] text-[#5A5A5A] mb-6 leading-relaxed">
                            Are you sure you want to log out of your OxyGold account?
                        </p>
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                disabled={isLoggingOut}
                                onClick={() => setShowLogoutConfirm(false)}
                                className="flex-1 px-4 py-2.5 rounded-xl border border-[#E8E0D5] text-[13px] font-medium text-[#5A5A5A] hover:bg-[#F5F2EE] transition cursor-pointer disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={isLoggingOut}
                                onClick={handleLogout}
                                className="flex-1 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-semibold transition cursor-pointer shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-60"
                            >
                                {isLoggingOut ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        <span>Logging out...</span>
                                    </>
                                ) : (
                                    <>
                                        <LogOut className="h-3.5 w-3.5" />
                                        <span>Log Out</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {previewAttachment && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={previewAttachment.alt}
                    onClick={() => setPreviewAttachment(null)}
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-xl bg-white p-2 shadow-2xl"
                    >
                        <button
                            type="button"
                            onClick={() => setPreviewAttachment(null)}
                            aria-label="Close image preview"
                            className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 transition cursor-pointer"
                        >
                            <X className="h-4 w-4" />
                        </button>
                        <img
                            src={previewAttachment.src}
                            alt={previewAttachment.alt}
                            className="max-h-[82vh] w-auto max-w-full rounded-lg object-contain"
                        />
                    </div>
                </div>
            )}

            {/* ── MYNTRA / FLIPKART STYLE LOCATION PICKER MODAL ── */}
            {showLocationPicker && (
                <Suspense fallback={null}>
                    <LocationPickerModal
                        isOpen={showLocationPicker}
                        onClose={() => setShowLocationPicker(false)}
                        onConfirm={handleLocationPicked}
                        initialLat={s.addrForm.latitude}
                        initialLng={s.addrForm.longitude}
                        initialAddress={s.addrForm.address}
                        googleApiKey={GOOGLE_API_KEY}
                    />
                </Suspense>
            )}
        </div>
    );
};

export default ProfilePage;
