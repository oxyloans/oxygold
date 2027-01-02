import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { physicalEvent, physicalItem } from "../analytics/physicalGold";
import {
  Heart,
  ShoppingCart,
  Star,
  Shield,
  Truck,
  RefreshCw,
  Minus,
  Plus,
  Share2,
  ChevronLeft,
  ChevronRight,
  Camera,
  Package,
  X,
  Tag,
  Sparkles,
  CheckCircle2,
  Gem,
  PartyPopper,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import LoadingSpinner from "./components/LoadingSpinner";
import Toast from "./components/Toast";

import AIModelPreviewModal from "./components/AIModelPreviewModal";
import VirtualTryOnModal from "./components/VirtualTryOnModal";

import { PhysicalGoldProduct, ProductVariant, resolveS3ImageUrl, isDiscountTimeActive } from "./physicalGoldData";
import { fetchProductVariants, fetchProducts, generateModelImage, generateVirtualTryOn, fetchProductRecommendations, fetchProductRatings, fetchGoldSilverRateBreakdown, GoldSilverRateBreakdown } from "./physicalGoldService";
import { useCart, ProfileIncompleteError } from "./CartContext";
import { useWishlist } from "./WishlistContext";
import TokenManager from "../utils/tokenManager";
import "./styles.css";

/** Compact cards live here so no changes to the shared ProductCard are required. */

/** Format duplicate price endpoints once, retaining meaningful ranges. */
const isStatusActive = (status?: string | null): boolean =>
  !status || status.trim().toUpperCase() === "ACTIVE";

function displayPrice(value: unknown): string {
  if (value == null || value === "") return "Price on request";
  const text = String(value).trim();
  const match = text.replace(/,/g, "").match(/^(?:₹|INR)?\s*(\d+(?:\.\d+)?)\s*(?:[-–]\s*(?:₹|INR)?\s*(\d+(?:\.\d+)?))?$/i);
  if (!match) return text;
  const format = (n: number) => new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 2
  }).format(n);
  const low = Number(match[1]);
  const high = match[2] ? Number(match[2]) : low;
  return low === high ? format(low) : `${format(low)} – ${format(high)}`;
}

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

const formatTimeAgo = (dateStr?: string | number | Date | null): string => {
  if (!dateStr) return "Recently";
  const date = parseToDate(dateStr);
  if (!date) return "Recently";
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 0) return "Just now";
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);
  const diffMonths = Math.floor(diffDays / 30);
  const diffYears = Math.floor(diffDays / 365);

  if (diffYears > 0) return `${diffYears} year${diffYears > 1 ? "s" : ""} ago`;
  if (diffMonths > 0) return `${diffMonths} month${diffMonths > 1 ? "s" : ""} ago`;
  if (diffDays > 0) return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`;
  if (diffHours > 0) return `${diffHours} hour${diffHours > 1 ? "s" : ""} ago`;
  if (diffMins > 0) return `${diffMins} min${diffMins > 1 ? "s" : ""} ago`;
  return "Just now";
};



const CompactProductCard: React.FC<{
  product: PhysicalGoldProduct;
  onClick: () => void;
}> = ({ product, onClick }) => {
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [product.imageUrl]);

  const baseDiscountType = product?.basePriceDiscountType;
  const baseDiscountValue = Number(product?.basePriceDiscountValue || 0);
  const baseDiscountStart = product?.basePriceDiscountStart;
  const baseDiscountEnd = product?.basePriceDiscountEnd;
  const isPromoActive = isDiscountTimeActive(baseDiscountStart, baseDiscountEnd);

  const originalPriceNum = product.price ?? null;
  let calculatedDiscountedPrice = product.discountedPrice ?? null;

  const hasBaseDiscount = Boolean(
    isPromoActive &&
    baseDiscountType &&
    (baseDiscountType === "FIXED" || baseDiscountType === "PERCENTAGE") &&
    baseDiscountValue > 0 &&
    originalPriceNum != null
  );

  if (hasBaseDiscount && originalPriceNum != null) {
    if (baseDiscountType === "FIXED") {
      calculatedDiscountedPrice = originalPriceNum - baseDiscountValue;
    } else if (baseDiscountType === "PERCENTAGE") {
      calculatedDiscountedPrice = originalPriceNum - (originalPriceNum * baseDiscountValue) / 100;
    }
  }

  let discountTagLabel = "";
  if (hasBaseDiscount) {
    if (baseDiscountType === "PERCENTAGE") {
      discountTagLabel = `${baseDiscountValue}% EXTRA OFF`;
    } else if (baseDiscountType === "FIXED") {
      discountTagLabel = `₹${baseDiscountValue} EXTRA OFF`;
    }
  }

  const mainPrice = hasBaseDiscount && calculatedDiscountedPrice != null
    ? calculatedDiscountedPrice
    : (product.discountedPrice != null && product.discountedPrice > 0
        ? product.discountedPrice
        : originalPriceNum);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-stone-200 bg-white text-left transition duration-200 hover:border-amber-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2"
      aria-label={`View ${product.productName}`}
    >
      <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden border-b border-stone-100 bg-stone-50 p-2.5 sm:aspect-square sm:p-3">
        {hasBaseDiscount && discountTagLabel && (
          <span className="absolute left-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm">
            <Tag size={9} />
            {discountTagLabel}
          </span>
        )}
        {product.imageUrl && !imageFailed ? (
          <img
            src={product.imageUrl}
            alt={product.productName}
            loading="lazy"
            decoding="async"
            onError={() => setImageFailed(true)}
            className="h-full w-full object-contain transition-transform duration-300 motion-safe:group-hover:scale-105"
          />
        ) : (
          <Package className="h-12 w-12 text-stone-300" aria-hidden="true" />
        )}
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-3.5">
        <span className="mb-1 truncate text-xs font-medium uppercase tracking-wider text-amber-800 sm:text-xs">
          {product.categoryName || "Collection"}
        </span>
        <h4 className="mb-2 line-clamp-2 min-h-[2.5rem] break-words text-sm font-semibold leading-5 text-stone-900">
          {product.productName}
        </h4>
        <div className="mt-auto flex flex-wrap items-baseline gap-1.5">
          <span className="text-sm font-bold text-stone-900 sm:text-base">
            {mainPrice != null ? `₹${mainPrice.toLocaleString("en-IN")}` : displayPrice(product.priceRange)}
          </span>
          {hasBaseDiscount && originalPriceNum != null && (
            <>
              <span className="text-xs text-stone-400 line-through">₹{originalPriceNum.toLocaleString("en-IN")}</span>
              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">{discountTagLabel}</span>
            </>
          )}
        </div>
        <span className="mt-3 flex min-h-10 items-center justify-center rounded-lg border-t border-stone-100 px-2 py-2 text-xs font-medium text-stone-600 transition group-hover:text-amber-800">
          View details <span aria-hidden="true" className="ml-2">→</span>
        </span>
      </div>
    </button>
  );
};

const ProductDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { addToCart, cartItems, incrementQuantity, decrementQuantity } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();

  const { categoryId, categoryName, subCategoryId, subCategoryName, fromWishlist } = (location.state as any) || {};

  const [toast, setToast] = useState<{ message: string; type: "success" | "info" | "warning" | "error" } | null>(null);
  const [buyNowBusy, setBuyNowBusy] = useState(false);

  const [product, setProduct] = useState<PhysicalGoldProduct | null>(null);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [selectedPurity, setSelectedPurity] = useState("");
  const [selectedWeight, setSelectedWeight] = useState("");
  const [selectedSize, setSelectedSize] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState("product");
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [isImageZoomHovered, setIsImageZoomHovered] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [isImageLightboxOpen, setIsImageLightboxOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [relatedProducts, setRelatedProducts] = useState<PhysicalGoldProduct[]>([]);
  const [similarProducts, setSimilarProducts] = useState<PhysicalGoldProduct[]>([]);
  const [exploreMoreProducts, setExploreMoreProducts] = useState<PhysicalGoldProduct[]>([]);
  const [inCart, setInCart] = useState(false);
  const [reviews, setReviews] = useState<any[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsTotalElements, setReviewsTotalElements] = useState(0);
  const [reviewsPage, setReviewsPage] = useState(0);
  const [reviewsLast, setReviewsLast] = useState(true);
  const [reviewsRatingFilter, setReviewsRatingFilter] = useState<number | undefined>(undefined);
  const [isTryOnOpen, setIsTryOnOpen] = useState(false);
  const [shareSuccess, setShareSuccess] = useState(false);
  const [isShareMenuOpen, setIsShareMenuOpen] = useState(false);
  const [tryOnMode, setTryOnMode] = useState<"select" | "ai" | "upload">("select");
  const [aiGeneratedImage, setAiGeneratedImage] = useState<string | null>(null);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showAIModal, setShowAIModal] = useState(false);
  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [priceBreakdown, setPriceBreakdown] = useState<GoldSilverRateBreakdown | null>(null);
  const [priceBreakdownLoading, setPriceBreakdownLoading] = useState(false);
  const [priceBreakdownError, setPriceBreakdownError] = useState<string | null>(null);
  const priceBreakdownRef = React.useRef<HTMLDivElement>(null);
  const [isPriceBreakupOpen, setIsPriceBreakupOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (isPriceBreakupOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isPriceBreakupOpen]);

  // Virtual Try-On states
  const [userPhoto, setUserPhoto] = useState<string | null>(null);
  const [userPhotoFile, setUserPhotoFile] = useState<File | null>(null);
  const [tryOnGeneratedImage, setTryOnGeneratedImage] = useState<string | null>(null);
  const [isGeneratingTryOn, setIsGeneratingTryOn] = useState(false);
  const [tryOnError, setTryOnError] = useState<string | null>(null);
  const [showTryOnModal, setShowTryOnModal] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const streamRef = React.useRef<MediaStream | null>(null);

  const selectedVariant = useMemo(
    () =>
      variants.find(
        (v) =>
          v.purity === selectedPurity &&
          v.weight.toString() === selectedWeight &&
          (v.size || "") === selectedSize
      ) ||
      variants.find(
        (v) =>
          v.purity === selectedPurity && v.weight.toString() === selectedWeight
      ) ||
      variants[0],
    [variants, selectedPurity, selectedWeight, selectedSize]
  );

  // Sync inCart state with actual cart content
  useEffect(() => {
    if (selectedVariant && cartItems) {
      const item = cartItems.find((i) => i.variant.id === selectedVariant.id);
      setInCart(!!item);
      setQuantity(item ? item.quantity : 1);
    }
  }, [selectedVariant, cartItems]);

  const liked = product ? isInWishlist(product.id) : false;
  const rating = reviews.length > 0
    ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10
    : 0;
  const reviewCount = reviewsTotalElements;
  const [showAllReviews, setShowAllReviews] = useState(false);

  const displayRating = reviews.length > 0 && rating > 0 ? rating.toFixed(1) : "—";
  const numericRating = reviews.length > 0 && rating > 0 ? rating : 0;

  const displayedReviews = useMemo(() => {
    if (reviews && reviews.length > 0) {
      return reviews.map((r) => ({
        id: r.id?.toString() || Math.random().toString(),
        userFullName: r.userFullName || "Customer",
        location: (r as any).location || (r as any).city || "",
        rating: r.rating || 5,
        timeAgo: formatTimeAgo(r.createdAt),
        verifiedPurchase: r.verifiedPurchase !== false,
        reviewText: r.reviewText || r.title || "",
        media: r.media || [],
      }));
    }
    return [];
  }, [reviews]);

  const visibleReviews = useMemo(() => {
    if (showAllReviews) {
      return displayedReviews;
    }
    return displayedReviews.slice(0, 2);
  }, [showAllReviews, displayedReviews]);

  const loadReviews = useCallback(async (page = 0, ratingFilter?: number, append = false) => {
    if (!id) return;
    setReviewsLoading(true);
    try {
      const res = await fetchProductRatings(id, {
        page,
        size: 10,
        ...(ratingFilter !== undefined && { rating: ratingFilter }),
      });
      setReviews((prev) => append ? [...prev, ...(res.content || [])] : (res.content || []));
      setReviewsTotalElements(res.totalElements || 0);
      setReviewsPage(page);
      setReviewsLast(res.last ?? true);
    } catch (e) {
      console.error("Failed to load reviews:", e);
    } finally {
      setReviewsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });

    const loadProduct = async () => {
      try {
        setLoading(true);
        setProduct(null);
        setVariants([]);
        setPriceBreakdown(null);
        setSimilarProducts([]);
        setExploreMoreProducts([]);
        setRelatedProducts([]);
        setReviews([]);
        setReviewsTotalElements(0);

        const { product: p, variants: v } = await fetchProductVariants(id);
        if (cancelled) return;

        const activeVariants = (v || []).filter((variant) => isStatusActive(variant.status));

        if (!p || !isStatusActive(p.status) || activeVariants.length === 0) {
          setProduct(null);
          setVariants([]);
          setShowDiscountModal(false);
          return;
        }

        setSelectedImageIndex(0);
        setIsImageZoomHovered(false);
        setIsImageLightboxOpen(false);
        setQuantity(1);
        setProduct(p);
        setVariants(activeVariants);
        setShowDiscountModal(false);
        setSelectedPurity(activeVariants[0].purity);
        setSelectedWeight(activeVariants[0].weight.toString());
        setSelectedSize(activeVariants[0].size || "");
        physicalEvent('view_item', [physicalItem(p, activeVariants[0])]);

        loadReviews(0);

        // Fetch recommendations
        try {
          const recommendations = await fetchProductRecommendations(id);
          if (cancelled) return;
          const mapRecommendationProducts = (items: any[]): PhysicalGoldProduct[] =>
            items
              .filter((item) => isStatusActive(item.status))
              .map((item) => ({
                id: item.id.toString(),
                productName: item.name,
                imageUrl: resolveS3ImageUrl(item.frontViewurl) || "",
                priceRange: item.priceRange || `₹${item.price?.toLocaleString('en-IN')}`,
                discountedPriceRange: item.discountedPriceRange,
                description: item.description,
                subCategoryId: item.categoryId?.toString(),
                categoryName: item.categoryName,
                status: item.status,
                basePriceDiscountType: item.basePriceDiscountType,
                basePriceDiscountValue: item.basePriceDiscountValue,
                basePriceDiscountStart: item.basePriceDiscountStart,
                basePriceDiscountEnd: item.basePriceDiscountEnd,
                discountedPrice: item.discountedPrice,
                price: item.price,
              }));
          if (recommendations.similarProducts) {
            setSimilarProducts(mapRecommendationProducts(recommendations.similarProducts));
          }
          if (recommendations.exploreMoreProducts) {
            setExploreMoreProducts(mapRecommendationProducts(recommendations.exploreMoreProducts));
          }
        } catch (error) {
          console.error("Failed to load recommendations:", error);
        }

        if (!cancelled && p?.subCategoryId) {
          const related = await fetchProducts(p.subCategoryId);
          if (!cancelled) {
            setRelatedProducts(
              related.filter((rp) => rp.id !== id && isStatusActive(rp.status)).slice(0, 4)
            );
          }
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load product:", error);
          setProduct(null);
          setVariants([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    loadProduct();

    return () => {
      cancelled = true;
    };
  }, [id, loadReviews]);

  useEffect(() => {
    if (!selectedVariant?.id) return;
    let cancelled = false;
    setPriceBreakdownLoading(true);
    setPriceBreakdownError(null);
    fetchGoldSilverRateBreakdown(selectedVariant.id, quantity || 1)
      .then((breakdown) => {
        if (!cancelled) setPriceBreakdown(breakdown);
      })
      .catch((error) => {
        if (!cancelled) {
          setPriceBreakdown(null);
          setPriceBreakdownError(error instanceof Error ? error.message : "Unable to load price breakdown.");
        }
      })
      .finally(() => {
        if (!cancelled) setPriceBreakdownLoading(false);
      });
    return () => { cancelled = true; };
  }, [selectedVariant?.id, quantity]);

  useEffect(() => {
    if (!product || !priceBreakdown || !selectedVariant) return;

    const currentMrp = Number(selectedVariant.mrp) || 0;
    const currentPrice = Number(selectedVariant.price) || 0;
    const hasValidMrpForDiscount = currentMrp > 0 && currentMrp > currentPrice;

    if (!hasValidMrpForDiscount || (priceBreakdown.discountAmount ?? 0) <= 0) {
      setShowDiscountModal(false);
      return;
    }

    const timer = window.setTimeout(() => setShowDiscountModal(true), 600);
    return () => window.clearTimeout(timer);
  }, [product?.id, priceBreakdown, selectedVariant?.id, selectedVariant?.mrp, selectedVariant?.price]);

  const purities = useMemo(
    () => Array.from(new Set(variants.map((v) => v.purity))),
    [variants]
  );

  const weights = useMemo(() => {
    const filtered = variants.filter((v) => v.purity === selectedPurity);
    return Array.from(new Set(filtered.map((v) => v.weight.toString())));
  }, [variants, selectedPurity]);

  const sizes = useMemo(() => {
    return Array.from(
      new Set(
        variants
          .filter(
            (v) =>
              v.purity === selectedPurity &&
              v.weight.toString() === selectedWeight &&
              v.size
          )
          .map((v) => v.size || "")
      )
    );
  }, [variants, selectedPurity, selectedWeight]);


  const productImages = useMemo(() => {
    const images: string[] = [];
    if (product?.imageSet) {
      const views = [
        product.imageSet.frontViewurl,
        product.imageSet.backViewUrl,
        product.imageSet.leftViewUrl,
        product.imageSet.rightViewUrl,
        product.imageSet.topViewUrl,
        product.imageSet.bottomViewUrl,
      ];
      views.forEach((url) => { if (url) images.push(url); });
    }
    if (images.length === 0 && product?.imageUrl) {
      images.push(product.imageUrl);
    }
    return images;
  }, [product]);

  const getNormalizedCursorPos = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 50, y: 50 };
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    return { x, y };
  }, []);

  const canFineHover = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  const openImageLightbox = useCallback(() => {
    if (!productImages[selectedImageIndex]) return;
    setIsImageZoomHovered(false);
    setIsImageLightboxOpen(true);
  }, [productImages, selectedImageIndex]);

  useEffect(() => {
    if (!isImageLightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsImageLightboxOpen(false);
      } else if (e.key === "ArrowLeft" && productImages.length > 1) {
        setSelectedImageIndex((prev) => (prev - 1 + productImages.length) % productImages.length);
      } else if (e.key === "ArrowRight" && productImages.length > 1) {
        setSelectedImageIndex((prev) => (prev + 1) % productImages.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isImageLightboxOpen, productImages.length]);

  const handleAddToCart = useCallback(async () => {
    if (!TokenManager.getInstance().isLoggedIn()) {

      navigate("/login", {
       state: { from: `${location.pathname}${location.search}` },
      });
      return;
    }

    if (product && selectedVariant) {
      try {
        await addToCart(product, selectedVariant);
        setInCart(true);
      } catch (err) {
        if (err instanceof ProfileIncompleteError) {
          navigate(`/physical-gold/profile?tab=info&returnTo=${encodeURIComponent(location.pathname + location.search)}`);
        }
      }
    }
  }, [addToCart, product, selectedVariant, navigate, location]);

  const handleBuyNow = useCallback(async () => {
    if (buyNowBusy) return;
    if (!TokenManager.getInstance().isLoggedIn()) {

      navigate("/login", {
        state: { from: `${location.pathname}${location.search}` },
      });
      return;
    }

    if (product && selectedVariant) {
      setBuyNowBusy(true);
      try {
        await addToCart(product, selectedVariant);
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
        navigate("/physical-gold/cart");
      } catch (err) {
        if (err instanceof ProfileIncompleteError) {
          navigate(`/physical-gold/profile?tab=info&returnTo=${encodeURIComponent(location.pathname + location.search)}`);
        } else {
          setToast({
            message: err instanceof Error ? err.message : "Could not proceed to checkout.",
            type: "error",
          });
        }
      } finally {
        setBuyNowBusy(false);
      }
    }
  }, [addToCart, buyNowBusy, product, selectedVariant, navigate, location]);

  const handleIncrement = useCallback(async () => {
    if (selectedVariant) {
      await incrementQuantity(selectedVariant.id);
    }
  }, [incrementQuantity, selectedVariant]);

  const handleDecrement = useCallback(async () => {
    if (selectedVariant) {
      const item = cartItems.find((i) => i.variant.id === selectedVariant.id);
      if (item) {
        if (item.quantity === 1) {
          setInCart(false);
          setQuantity(1);
        }
        await decrementQuantity(selectedVariant.id, item.cartId);
      }
    }
  }, [decrementQuantity, selectedVariant, cartItems]);

  const handleShare = useCallback(async () => {
    setIsShareMenuOpen(!isShareMenuOpen);
  }, [isShareMenuOpen]);

  const handleShareOption = useCallback(async (platform: string) => {
    if (product && ['whatsapp','twitter','copy'].includes(platform)) physicalEvent('share', [physicalItem(product, selectedVariant ?? undefined)], { method: platform });
    const shareUrl = window.location.href;
    const shareText = `Check out this ${product?.productName} - ₹${selectedVariant?.price.toLocaleString("en-IN")}`;

    if (platform === 'whatsapp') {
      window.open(`https://wa.me/?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`, '_blank');
    } else if (platform === 'twitter') {
      window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`, '_blank');
    } else if (platform === 'copy') {
      await navigator.clipboard.writeText(shareUrl);
      setShareSuccess(true);
      setTimeout(() => {
        setShareSuccess(false);
        setIsShareMenuOpen(false);
      }, 2000);
    }
    if (platform !== 'copy') {
      setIsShareMenuOpen(false);
    }
  }, [product, selectedVariant]);

  const handleGenerateAIImage = useCallback(async () => {
    if (!productImages[0]) return;
    physicalEvent('ai_model_preview_started');

    // Open modal immediately
    setShowAIModal(true);
    setIsGeneratingAI(true);
    setAiError(null);
    setAiGeneratedImage(null);

    try {
      const imageUrl = productImages[selectedImageIndex] || productImages[0];
      const generatedUrl = await generateModelImage(imageUrl);
      setAiGeneratedImage(generatedUrl);
      physicalEvent('ai_model_preview_success');
    } catch (err) {
      setAiError(err instanceof Error && err.message ? err.message : "Unable to generate image. Please try again.");
    } finally {
      setIsGeneratingAI(false);
    }
  }, [productImages, selectedImageIndex]);

  const handleCloseAIModal = useCallback(() => {
    setShowAIModal(false);
    setTryOnMode("select");
    setIsTryOnOpen(false);
  }, []);

  const handleRegenerateAI = useCallback(() => {
    handleGenerateAIImage();
  }, [handleGenerateAIImage]);

  const handleUserPhotoSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      setTryOnError("Please select a valid image file");
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      setTryOnError("Image size must be less than 10MB");
      return;
    }

    setUserPhotoFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setUserPhoto(reader.result as string);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleOpenCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false
      });
      streamRef.current = stream;
      setIsCameraOpen(true);

      // Wait for video element to be ready
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch (err) {
      console.error('Camera access error:', err);
      setTryOnError('Unable to access camera. Please check permissions.');
    }
  }, []);

  const handleCapturePhoto = useCallback(() => {
    if (!videoRef.current) return;

    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0);
      canvas.toBlob((blob) => {
        if (blob) {
          const file = new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' });
          setUserPhotoFile(file);
          setUserPhoto(canvas.toDataURL('image/jpeg'));
          handleCloseCamera();
        }
      }, 'image/jpeg', 0.9);
    }
  }, []);

  const handleCloseCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  }, []);

  // Cleanup camera on unmount
  React.useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const handleGenerateVirtualTryOn = useCallback(async () => {
    if (!userPhotoFile || !productImages[0]) return;
    physicalEvent('virtual_try_on_started');

    setShowTryOnModal(true);
    setIsGeneratingTryOn(true);
    setTryOnError(null);
    setTryOnGeneratedImage(null);

    try {
      // Get product image URL
      const productImageUrl = productImages[selectedImageIndex] || productImages[0];

      // Generate virtual try-on with FormData (file + imageUrl)
      const generatedUrl = await generateVirtualTryOn(userPhotoFile, productImageUrl);
      setTryOnGeneratedImage(generatedUrl);
      physicalEvent('virtual_try_on_success');
    } catch (err: any) {
      setTryOnError(err.message || "Unable to generate virtual try-on. Please try again.");
    } finally {
      setIsGeneratingTryOn(false);
    }
  }, [userPhotoFile, productImages, selectedImageIndex]);

  const handleCloseTryOnModal = useCallback(() => {
    setShowTryOnModal(false);
    setTryOnMode("select");
    setIsTryOnOpen(false);
  }, []);

  const handleRegenerateTryOn = useCallback(() => {
    handleGenerateVirtualTryOn();
  }, [handleGenerateVirtualTryOn]);

  if (loading) {
    return (
      <div className="flex flex-col bg-white min-h-screen">
        <div className="flex-1 flex items-center justify-center pt-8">
          <LoadingSpinner message="Loading Product..." />
        </div>
      </div>
    );
  }

  if (!product || !selectedVariant) {
    return (
      <div className="flex flex-col bg-white min-h-screen">
        <div className="flex-1 flex items-center justify-center pt-32 px-4">
          <div className="text-center p-8 bg-white rounded-xl shadow-sm border border-[#F0EBE1] max-w-md w-full">
            <Package className="h-10 w-10 text-[#C29B27] mx-auto mb-3" aria-hidden="true" />
            <h1 className="text-[#1A1A1A] text-base font-bold mb-1.5">Product Unavailable</h1>
            <p className="text-[#8A8A8A] text-sm font-medium mb-5">
              This product is currently inactive or not found.
            </p>
            <button
              type="button"
              onClick={() => navigate("/physical-gold")}
              className="px-6 py-2.5 rounded-lg bg-[#C29B27] hover:bg-[#B08A1E] text-white font-bold text-xs transition-all active:scale-95 cursor-pointer"
            >
              Back to Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  const finalCategoryName = categoryName || product.categoryName || "Collection";
  const finalSubCategoryName =
    subCategoryName && subCategoryName !== "Products"
      ? subCategoryName
      : product.subCategoryName;
  const breadcrumbCategoryId = categoryId ? String(categoryId) : "";
  const breadcrumbSubCategoryId = subCategoryId
    ? String(subCategoryId)
    : product.subCategoryId
      ? String(product.subCategoryId)
      : "";
  // Category is passed from the listing page. Use it for all metal-specific copy so
  // Silver products never inherit the Gold defaults used by older products.
  const isSilverProduct = [categoryName, product.categoryName, finalCategoryName]
    .filter(Boolean)
    .some((name) => /silver/i.test(String(name)));
  const metalName = isSilverProduct ? "Silver" : "Gold";
  const baseDiscountType = selectedVariant.basePriceDiscountType || product.basePriceDiscountType;
  const baseDiscountValue = Number(selectedVariant.basePriceDiscountValue ?? product.basePriceDiscountValue ?? 0);
  const baseDiscountStart = selectedVariant.basePriceDiscountStart ?? product.basePriceDiscountStart;
  const baseDiscountEnd = selectedVariant.basePriceDiscountEnd ?? product.basePriceDiscountEnd;

  const isPromoActive = isDiscountTimeActive(baseDiscountStart, baseDiscountEnd);

  const itemPrice = Number(selectedVariant.price) || 0;

  const hasBaseDiscount = Boolean(
    isPromoActive &&
    baseDiscountType &&
    (baseDiscountType === "FIXED" || baseDiscountType === "PERCENTAGE") &&
    baseDiscountValue > 0 &&
    itemPrice > 0
  );

  let rawDiscountedPrice: number | null = selectedVariant.discountedPrice != null
    ? Number(selectedVariant.discountedPrice)
    : product.discountedPrice != null
    ? Number(product.discountedPrice)
    : null;

  if (hasBaseDiscount) {
    if (baseDiscountType === "FIXED") {
      rawDiscountedPrice = itemPrice - baseDiscountValue;
    } else if (baseDiscountType === "PERCENTAGE") {
      rawDiscountedPrice = itemPrice - (itemPrice * baseDiscountValue) / 100;
    }
  }

  const discountedItemPrice = isPromoActive && (hasBaseDiscount || (rawDiscountedPrice != null && rawDiscountedPrice > 0 && rawDiscountedPrice < itemPrice))
    ? (rawDiscountedPrice ?? itemPrice)
    : itemPrice;

  let discountTagLabel = "";
  if (hasBaseDiscount) {
    if (baseDiscountType === "PERCENTAGE") {
      discountTagLabel = `${baseDiscountValue}% EXTRA OFF`;
    } else if (baseDiscountType === "FIXED") {
      discountTagLabel = `₹${baseDiscountValue} EXTRA OFF`;
    }
  }

  const effectiveMainPrice = hasBaseDiscount ? discountedItemPrice : itemPrice;
  const mrp = Number(selectedVariant.mrp) || 0;
  const hasValidMrp = mrp > 0 && mrp > effectiveMainPrice;
  const mrpDiscount = hasValidMrp ? mrp - effectiveMainPrice : 0;
  const totalSavings = hasValidMrp
    ? mrp - effectiveMainPrice
    : (hasBaseDiscount ? itemPrice - effectiveMainPrice : 0);
  const apiDiscountAmount = priceBreakdown?.discountAmount ?? 0;
  const apiDiscountPercentage = priceBreakdown?.discountPercentage ?? 0;
  const formatMetalOption = (purity: string) =>
    new RegExp(metalName, "i").test(purity) ? purity : `${purity} ${isSilverProduct ? "Silver" : "Yellow Gold"}`;

  return (
    <div className="flex flex-col bg-white min-h-screen">
      <div className="flex-1 pb-8 pt-26 md:pt-32 lg:pt-36">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">

          {/* ── Breadcrumb — route-aware and responsive ── */}
          <nav
            aria-label="Breadcrumb"
            className="mb-3 flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1.5 bg-white text-[12px] font-semibold text-[#8A8A8A] sm:text-[13px] md:text-[14px]"
          >
            <button
              type="button"
              onClick={() => navigate("/physical-gold")}
              className="min-h-8 shrink-0 rounded-md px-1 transition-colors hover:text-[#C29B27] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C29B27]/30"
            >
              Home
            </button>

            <ChevronRight size={11} className="shrink-0 text-[#D1C7BB]" aria-hidden="true" />

            <button
              type="button"
              onClick={() =>
                navigate(
                  breadcrumbCategoryId
                    ? `/physical-gold/category/${encodeURIComponent(breadcrumbCategoryId)}`
                    : "/physical-gold"
                )
              }
              className="min-h-8 max-w-[150px] truncate rounded-md px-1 transition-colors hover:text-[#C29B27] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C29B27]/30 sm:max-w-[220px]"
              title={finalCategoryName}
            >
              {finalCategoryName}
            </button>

            {finalSubCategoryName && (
              <>
                <ChevronRight size={11} className="shrink-0 text-[#D1C7BB]" aria-hidden="true" />
                {breadcrumbCategoryId && breadcrumbSubCategoryId ? (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/physical-gold/category/${encodeURIComponent(
                          breadcrumbCategoryId
                        )}/subcategory/${encodeURIComponent(breadcrumbSubCategoryId)}`
                      )
                    }
                    className="min-h-8 max-w-[150px] truncate rounded-md px-1 transition-colors hover:text-[#C29B27] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C29B27]/30 sm:max-w-[220px]"
                    title={finalSubCategoryName}
                  >
                    {finalSubCategoryName}
                  </button>
                ) : (
                  <span
                    className="max-w-[150px] truncate px-1 text-[#6B6B6B] sm:max-w-[220px]"
                    title={finalSubCategoryName}
                  >
                    {finalSubCategoryName}
                  </span>
                )}
              </>
            )}

            <ChevronRight size={11} className="shrink-0 text-[#D1C7BB]" aria-hidden="true" />
            <span
              className="min-w-0 max-w-full truncate px-1 font-bold text-[#1A1A1A] sm:max-w-[280px] md:max-w-[380px]"
              aria-current="page"
              title={product.productName}
            >
              {product.productName}
            </span>
          </nav>

          {/* ── Main Grid ── */}
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] gap-5 lg:gap-7 items-start">

            {/* Left: Image Gallery */}
            <div className="relative min-w-0 space-y-3 md:sticky md:top-24">
              <div
                onMouseEnter={(e) => {
                  if (!canFineHover() || !productImages[selectedImageIndex]) return;
                  setZoomOrigin(getNormalizedCursorPos(e));
                  setIsImageZoomHovered(true);
                }}
                onMouseMove={(e) => {
                  if (!canFineHover() || !productImages[selectedImageIndex]) return;
                  setZoomOrigin(getNormalizedCursorPos(e));
                  if (!isImageZoomHovered) setIsImageZoomHovered(true);
                }}
                onMouseLeave={() => setIsImageZoomHovered(false)}
                className="group/imgbox relative mr-auto aspect-square w-full max-w-[460px] rounded-2xl overflow-hidden bg-stone-50 border border-stone-200 p-3 sm:p-4 select-none"
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Inspect or zoom product image"
                  onClick={openImageLightbox}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openImageLightbox();
                    }
                  }}
                  className="h-full w-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C29B27] rounded-xl"
                >
                  <img
                    src={productImages[selectedImageIndex] || ""}
                    alt={product.productName}
                    className={`w-full h-full object-contain transition-transform duration-150 ease-out ${
                      isImageZoomHovered ? "scale-[2.2]" : "scale-100"
                    }`}
                    style={
                      isImageZoomHovered
                        ? { transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%` }
                        : undefined
                    }
                  />
                </div>

                {hasBaseDiscount && discountTagLabel ? (
                  <span className="pointer-events-none absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white shadow-sm">
                    <Tag size={11} />
                    {discountTagLabel}
                  </span>
                ) : null}

                {/* Wishlist button — semi-rounded, white bg */}
                <button
                  type="button"
                  aria-label={liked ? "Remove from wishlist" : "Add to wishlist"}
                  onMouseEnter={(e) => {
                    e.stopPropagation();
                    setIsImageZoomHovered(false);
                  }}
                  onMouseMove={(e) => e.stopPropagation()}
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (product) {
                      const res = await toggleWishlist(product, selectedVariant?.id);
                      if (res && res.message) {
                        setToast({
                          message: res.message,
                          type: res.success ? "success" : "info",
                        });
                      }
                    }
                  }}
                  className={`absolute top-3 right-3 z-20 w-8 h-8 rounded-lg flex items-center justify-center bg-white border border-[#E8E2D8] shadow-sm transition-colors cursor-pointer ${liked ? "text-[#C29B27]" : "text-[#8A8A8A] hover:text-[#C29B27]"
                    }`}
                >
                  <Heart size={14} fill={liked ? "currentColor" : "none"} strokeWidth={1.5} />
                </button>

              </div>

              {/* Thumbnails */}
              {productImages.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1 justify-start scrollbar-hide no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden touch-pan-x">
                  {productImages.map((img, i) => (
                    <button
                      key={i}
                      aria-label={`View product image ${i + 1}`}
                      aria-pressed={selectedImageIndex === i}
                      onClick={() => setSelectedImageIndex(i)}
                      className={`shrink-0 w-16 h-16 p-1 rounded-lg overflow-hidden border-2 transition-all ${selectedImageIndex === i
                        ? "border-[#C29B27]"
                        : "border-[#E8E2D8] bg-white"
                        }`}
                    >
                      <img src={img} alt="" className="w-full h-full object-contain" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Product Info */}
            <div className="min-w-0 flex flex-col gap-3">

              {/* Category · Subcategory */}
              <p className="text-xs font-semibold uppercase tracking-wide text-[#8A8A8A]">
                {finalCategoryName} · {finalSubCategoryName || "COLLECTION"}
              </p>

              {/* Title + Stars */}
              <div>
                <h1 className="text-2xl md:text-[28px] font-bold text-[#1A1A1A] leading-snug mb-1.5">
                  {product.productName}
                </h1>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("reviews");
                    const el = document.getElementById("product-tabs-section");
                    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                  className="flex items-center gap-2 group text-left cursor-pointer focus:outline-none"
                  title="View reviews and ratings"
                >
                  {reviewCount > 0 && (
                    <>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            size={13}
                            className="text-[#16a34a]"
                            fill={s <= Math.round(numericRating) ? "#16a34a" : "none"}
                            stroke="#16a34a"
                            strokeWidth={1.5}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-bold text-[#16a34a]">
                        {displayRating}
                      </span>
                    </>
                  )}
                  <span className="text-xs text-[#8A8A8A] group-hover:text-[#C29B27] group-hover:underline transition-colors">
                    ({reviewCount > 0 ? `${reviewCount} ${reviewCount === 1 ? "review" : "reviews"}` : "No reviews yet"})
                  </span>
                </button>
              </div>

              {/* Price */}
              <div className="flex flex-wrap items-end gap-3">
                <span className="text-[26px] font-bold text-[#C29B27] leading-none">
                  ₹{effectiveMainPrice.toLocaleString("en-IN")}
                </span>
                {hasBaseDiscount && (
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-[14px] text-[#8A8A8A] line-through">
                      ₹{itemPrice.toLocaleString("en-IN")}
                    </span>
                    <span className="text-xs font-bold tracking-wide text-emerald-700 px-2 py-0.5 bg-emerald-50 border border-emerald-200 rounded inline-flex items-center gap-1">
                      <Tag size={11} className="text-emerald-600" />
                      {discountTagLabel}
                    </span>
                  </div>
                )}
                {hasBaseDiscount && (hasValidMrp || totalSavings > 0) ? (
                  <div className="w-full flex flex-wrap items-center gap-3 mt-1">
                    {hasValidMrp && (
                      <span className="text-[13px] text-[#8A8A8A]">
                        MRP <span className="line-through">₹{mrp.toLocaleString("en-IN")}</span>
                      </span>
                    )}
                    {totalSavings > 0 && (
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        You Save ₹{totalSavings.toLocaleString("en-IN")}
                      </span>
                    )}
                  </div>
                ) : (
                  <>
                    {hasValidMrp && (
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[13px] text-[#8A8A8A]">
                          MRP <span className="line-through">₹{mrp.toLocaleString("en-IN")}</span>
                        </span>
                      </div>
                    )}
                    {totalSavings > 0 && (
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 mb-0.5">
                        You Save ₹{totalSavings.toLocaleString("en-IN")}
                      </span>
                    )}
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsPriceBreakupOpen(true)}
                className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#C29B27]/35 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-[#9B7416] transition-colors hover:bg-amber-100 cursor-pointer"
              >
                View Price Breakup <ChevronRight size={13} className="text-[#9B7416]" />
              </button>

              {/* Inline badges */}
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C29B27] bg-amber-50 border border-[#C29B27]/25 px-2.5 py-1 rounded-md">
                  <span className="w-2.5 h-2.5 rounded-full border border-[#C29B27] inline-flex items-center justify-center flex-shrink-0">
                    <span className="w-1 h-1 bg-[#C29B27] rounded-full block" />
                  </span>
                  {selectedVariant.purity}
                  {/* {metalName} */}
                  {" "} Hallmarked
                </span>
                <span className="text-xs font-semibold text-[#6B6B6B] bg-[#F5F0E8] px-2.5 py-1 rounded-md border border-[#E8E2D8]">
                  Weight: {selectedVariant.weight}g
                </span>
                {Number(selectedVariant.stockQuantity) > 0 ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                    In Stock
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 px-2.5 py-1 rounded-md border border-rose-200">
                    <span className="w-1.5 h-1.5 bg-rose-500 rounded-full" />
                    Out of Stock
                  </span>
                )}
              </div>

              {/* Variant selectors — compact spacing, matching the badges above */}
              <div className="flex flex-wrap items-end gap-x-2 gap-y-5 sm:gap-x-2.5">
                {/* Metal Type */}
                <div className="min-w-0 max-w-full flex-none">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#1A1A1A]">
                    Metal Type
                  </p>
                  <div className="flex min-w-0 flex-wrap gap-2">
                    {purities.length > 0
                      ? purities.map((p) => (
                        <button
                          key={p}
                          onClick={() => {
                            setSelectedPurity(p);
                            const fw = variants.find((vn) => vn.purity === p)?.weight.toString() || "";
                            setSelectedWeight(fw);
                            setSelectedSize(variants.find(vn => vn.purity === p)?.size || "");
                          }}
                          className={`min-h-11 max-w-full rounded-lg border px-3 py-2 text-xs font-semibold leading-tight transition-all ${selectedPurity === p
                            ? "border-[#C29B27] bg-amber-50 text-[#C29B27]"
                            : "border-[#E8E2D8] bg-white text-[#6B6B6B] hover:border-[#C29B27]/50 hover:text-[#C29B27]"
                            }`}
                        >
                          <span className="break-words">{formatMetalOption(p)}</span>
                        </button>
                      ))
                      : (isSilverProduct ? ["925 Silver"] : ["22K Yellow Gold", "22K Rose Gold", "18K White Gold"]).map((label, idx) => (
                        <button
                          key={label}
                          className={`min-h-11 max-w-full rounded-lg border px-3 py-2 text-xs font-semibold leading-tight transition-all ${idx === 0
                            ? "border-[#C29B27] bg-amber-50 text-[#C29B27]"
                            : "border-[#E8E2D8] bg-white text-[#6B6B6B] hover:border-[#C29B27]/50 hover:text-[#C29B27]"
                            }`}
                        >
                          <span className="break-words">{label}</span>
                        </button>
                      ))}
                  </div>
                </div>

                {/* Weight */}
                {/* <div className="min-w-0 max-w-full flex-none">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#1A1A1A]">
                    Weight
                  </p>
                  <div className="flex min-w-0 flex-wrap gap-2">
                    {weights.length > 0
                      ? weights.map((w) => (
                        <button
                          key={w}
                          onClick={() => {
                            setSelectedWeight(w);
                            setSelectedSize(variants.find(v => v.purity === selectedPurity && v.weight.toString() === w)?.size || "");
                          }}
                          className={`min-h-11 rounded-lg border px-4 py-2 text-xs font-semibold transition-all ${selectedWeight === w
                            ? "border-[#C29B27] bg-amber-50 text-[#C29B27]"
                            : "border-[#E8E2D8] bg-white text-[#6B6B6B] hover:border-[#C29B27]/50 hover:text-[#C29B27]"
                            }`}
                        >
                          {w} g
                        </button>
                      ))
                      : ["Light", "Medium", "Heavy"].map((label, idx) => (
                        <button
                          key={label}
                          className={`min-h-11 rounded-lg border px-4 py-2 text-xs font-semibold transition-all ${idx === 1
                            ? "border-[#C29B27] bg-amber-50 text-[#C29B27]"
                            : "border-[#E8E2D8] bg-white text-[#6B6B6B] hover:border-[#C29B27]/50 hover:text-[#C29B27]"
                            }`}
                        >
                          {label}
                        </button>
                      ))}
                  </div>
                </div> */}

                {/* Size */}
               {sizes.length > 0 && (
  <div className="min-w-0 w-[150px] max-w-full flex-none sm:w-[170px]">
    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#1A1A1A]">
      Size
    </p>

    <div className="mt-2 flex h-11 w-full items-center rounded-lg border border-[#E8E2D8] bg-white px-3 text-sm font-medium text-[#1A1A1A]">
      {selectedSize || sizes[0] || "Standard"}
    </div>
  </div>
)}
              </div>

              {/* Purchase actions */}
              <div className="flex flex-col gap-3 mt-2">
                {!inCart ? (
                  <div className="flex gap-2.5">
                    <button
                      onClick={handleAddToCart}
                      disabled={Number(selectedVariant.stockQuantity) <= 0}
                      className="flex-1 h-[46px] flex items-center justify-center gap-2 rounded-lg text-[13px] font-semibold uppercase tracking-[0.08em] bg-[#C29B27] hover:bg-[#A88820] disabled:opacity-50 disabled:cursor-not-allowed text-white transition-all transform active:scale-[0.98]"
                    >
                      <ShoppingCart size={15} />
                      {Number(selectedVariant.stockQuantity) <= 0 ? "Out of Stock" : "Add to Cart"}
                    </button>
                    <button
                      onClick={handleBuyNow}
                      disabled={buyNowBusy || Number(selectedVariant.stockQuantity) <= 0}
                      className="flex-1 h-[46px] flex items-center justify-center rounded-lg text-[13px] font-semibold uppercase tracking-[0.08em] border border-[#C29B27] text-[#C29B27] bg-white hover:bg-amber-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all transform active:scale-[0.98]"
                    >
                      {buyNowBusy ? "Redirecting..." : "Buy Now"}
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2.5">
                    <div className="flex-1 inline-flex items-center justify-between rounded-lg border border-[#C29B27] bg-amber-50/30 overflow-hidden h-[46px]">
                      <button
                        aria-label="Decrease quantity"
                        onClick={handleDecrement}
                        className="w-12 h-full flex items-center justify-center text-[#C29B27] hover:bg-[#C29B27] hover:text-white transition-colors"
                      >
                        <Minus size={16} />
                      </button>
                      <span className="text-[14px] font-semibold text-[#1A1A1A]">
                        {quantity}
                      </span>
                      <button
                        aria-label="Increase quantity"
                        onClick={handleIncrement}
                        className="w-12 h-full flex items-center justify-center text-[#C29B27] hover:bg-[#C29B27] hover:text-white transition-colors"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                    <button
                      onClick={() => navigate("/physical-gold/cart")}
                      className="flex-[1.5] h-[46px] flex items-center justify-center gap-2 rounded-lg text-[13px] font-semibold uppercase tracking-[0.08em] bg-[#1A1A1A] text-white hover:bg-black transition-all transform active:scale-[0.98]"
                    >
                      Go to Cart
                      <ChevronRight size={14} />
                    </button>
                  </div>
                )}
              </div>

           
              {/* <div className={`relative mt-2 rounded-xl border border-[#E8E2D8] bg-white overflow-hidden transition-all duration-300`}>

               
                <div className="flex items-center justify-between px-4 py-3 border-b border-[#F0EBE1]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center border border-[#C29B27]/20">
                      <Camera size={15} className="text-[#C29B27]" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#1A1A1A]">Virtual Try-On</p>
                      <p className="text-xs text-[#8A8A8A] font-medium">See how it looks before you buy</p>
                    </div>
                  </div>
                  {isTryOnOpen ? (
                    <button
                      onClick={() => { setIsTryOnOpen(false); setTryOnMode("select"); setAiGeneratedImage(null); setAiError(null); }}
                      className="text-xs font-bold text-[#8A8A8A] bg-[#F5F0E8] px-3 py-1 rounded-full hover:bg-rose-50 hover:text-rose-500 transition-colors uppercase tracking-wide"
                    >
                      Close
                    </button>
                  ) : (
                    <button
                      onClick={() => setIsTryOnOpen(true)}
                      className="text-xs font-bold text-[#C29B27] bg-amber-50 px-3 py-1.5 rounded-full border border-[#C29B27]/25 uppercase tracking-widest hover:bg-[#C29B27] hover:text-white transition-all"
                    >
                      Try Now
                    </button>
                  )}
                </div>

               
                {isTryOnOpen && (
                  <div className="p-4">

                   
                    {tryOnMode === "select" && (
                      <div className="grid grid-cols-2 gap-3">
                       
                        <button
                          onClick={() => setTryOnMode("ai")}
                          className="flex flex-col items-center text-center gap-2.5 p-4 rounded-xl border-2 border-dashed border-[#C29B27]/30 bg-amber-50/30 hover:border-[#C29B27] hover:bg-amber-50/60 transition-all group"
                        >
                          <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center border border-[#E8E2D8] shadow-sm group-hover:scale-110 transition-transform">
                            <Star size={18} className="text-[#C29B27]" />
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-[#1A1A1A] uppercase tracking-wide mb-0.5">AI Model Preview</p>
                            <p className="text-xs text-[#8A8A8A] leading-snug">See this jewellery on an AI-generated model instantly</p>
                          </div>
                        </button>

                       
                        <button
                          onClick={() => setTryOnMode("upload")}
                          className="flex flex-col items-center text-center gap-2.5 p-4 rounded-xl border-2 border-dashed border-[#8A8A8A]/20 bg-[#F9F7F4] hover:border-[#C29B27]/60 hover:bg-amber-50/30 transition-all group"
                        >
                          <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center border border-[#E8E2D8] shadow-sm group-hover:scale-110 transition-transform">
                            <Camera size={18} className="text-[#8A8A8A] group-hover:text-[#C29B27] transition-colors" />
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-[#1A1A1A] uppercase tracking-wide mb-0.5">Try on Your Photo</p>
                            <p className="text-xs text-[#8A8A8A] leading-snug">Upload a photo or use your camera to try it on yourself</p>
                          </div>
                        </button>
                      </div>
                    )}

                
                    {tryOnMode === "ai" && (
                      <div className="flex flex-col items-center gap-4">
                        <button
                          onClick={() => setTryOnMode("select")}
                          className="self-start flex items-center gap-1 text-xs font-bold text-[#8A8A8A] hover:text-[#C29B27] transition-colors uppercase tracking-wide"
                        >
                          ← Back
                        </button>

                        <div className="w-full flex flex-col items-center gap-4 py-4">
                        
                          <div className="w-24 h-24 rounded-xl overflow-hidden border-2 border-[#C29B27]/30 bg-[#F5F0E8]">
                            <img src={productImages[selectedImageIndex] || productImages[0]} alt="Product" className="w-full h-full object-contain" />
                          </div>
                          <div className="text-center">
                            <p className="text-[12px] font-bold text-[#1A1A1A] mb-1">Generate AI Model Preview</p>
                            <p className="text-xs text-[#8A8A8A] max-w-[240px] leading-relaxed">
                              Our AI will create a realistic preview of this jewellery on a model. This takes just a few seconds.
                            </p>
                          </div>
                          <button
                            onClick={handleGenerateAIImage}
                            className="px-8 py-3 rounded-full bg-[#C29B27] text-white font-semibold text-xs uppercase tracking-widest shadow-lg shadow-[#C29B27]/20 hover:scale-105 active:scale-95 transition-transform flex items-center gap-2"
                          >
                            Generate Preview
                          </button>
                        </div>
                      </div>
                    )}

                  
                    {tryOnMode === "upload" && (
                      <div className="flex flex-col items-center gap-4">
                        <button
                          onClick={() => {
                            setTryOnMode("select");
                            handleCloseCamera();
                          }}
                          className="self-start flex items-center gap-1 text-xs font-bold text-[#8A8A8A] hover:text-[#C29B27] transition-colors uppercase tracking-wide"
                        >
                          ← Back
                        </button>

                        {isCameraOpen ? (
                          <div className="w-full flex flex-col items-center gap-3 py-3">
                            <div className="relative w-full max-w-[320px] aspect-[3/4] rounded-xl overflow-hidden bg-black border-2 border-[#C29B27]">
                              <video
                                ref={videoRef}
                                autoPlay
                                playsInline
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <div className="flex gap-3">
                              <button
                                onClick={handleCloseCamera}
                                className="px-6 py-2.5 rounded-full border-2 border-[#E8E2D8] text-[#8A8A8A] text-xs font-bold hover:bg-[#F5F2EE] transition-all"
                              >
                                Cancel
                              </button>
                              <button
                                onClick={handleCapturePhoto}
                                className="px-8 py-2.5 rounded-full bg-[#C29B27] text-white font-semibold text-xs uppercase tracking-widest shadow-lg shadow-[#C29B27]/20 hover:scale-105 active:scale-95 transition-transform flex items-center gap-2"
                              >
                                <Camera size={16} />
                                Capture Photo
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="w-full flex flex-col items-center gap-3 py-3">
                            <div className="w-14 h-14 rounded-full bg-[#F5F0E8] flex items-center justify-center border border-[#E8E2D8]">
                              <Camera size={22} className="text-[#C29B27]" />
                            </div>
                            <div className="text-center">
                              <p className="text-[12px] font-bold text-[#1A1A1A] mb-1">Try It On Yourself</p>
                              <p className="text-xs text-[#8A8A8A] max-w-[240px] leading-relaxed">
                                Upload a clear front-facing photo of yourself, or use your device camera to see how this jewellery looks on you.
                              </p>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5 w-full max-w-[280px]">
                              <label className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border border-[#E8E2D8] bg-white hover:border-[#C29B27]/50 hover:bg-amber-50/30 transition-all group cursor-pointer">
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={handleUserPhotoSelect}
                                  className="hidden"
                                />
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#C29B27" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />
                                </svg>
                                <span className="text-xs font-bold text-[#1A1A1A] uppercase tracking-wide">Upload Photo</span>
                                <span className="text-xs text-[#8A8A8A]">From your device</span>
                              </label>
                              <button
                                onClick={handleOpenCamera}
                                className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border border-[#E8E2D8] bg-white hover:border-[#C29B27]/50 hover:bg-amber-50/30 transition-all group"
                              >
                                <Camera size={20} className="text-[#C29B27]" />
                                <span className="text-xs font-bold text-[#1A1A1A] uppercase tracking-wide">Open Camera</span>
                                <span className="text-xs text-[#8A8A8A]">Take a photo now</span>
                              </button>
                            </div>

                            {userPhoto && (
                              <div className="w-full max-w-[280px] space-y-3">
                                <div className="relative w-32 h-32 mx-auto rounded-xl overflow-hidden border-2 border-[#C29B27] shadow-sm">
                                  <img src={userPhoto} alt="Your photo" className="w-full h-full object-contain" />
                                </div>
                                <button
                                  onClick={handleGenerateVirtualTryOn}
                                  className="w-full px-6 py-3 rounded-full bg-[#C29B27] text-white font-semibold text-xs uppercase tracking-widest shadow-lg shadow-[#C29B27]/20 hover:scale-105 active:scale-95 transition-transform"
                                >
                                  Generate Try-On
                                </button>
                              </div>
                            )}

                            <p className="text-xs text-[#8A8A8A] text-center max-w-[220px] leading-relaxed mt-1">
                              🔒 Your photos are processed securely and are never stored on our servers.
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                  </div>
                )}
              </div> */}

              {/* Share */}
              <div className="relative">
                <button
                  onClick={handleShare}
                  className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#8A8A8A] hover:text-[#C29B27] transition-colors w-fit"
                >
                  <Share2 size={11} />
                  Share this product
                </button>

                {isShareMenuOpen && (
                  <div className="absolute left-0 top-full mt-2 bg-white rounded-lg shadow-lg border border-[#E8E2D8] p-2 z-10 min-w-[160px]">
                    <button
                      onClick={() => handleShareOption('whatsapp')}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#1A1A1A] hover:bg-[#F5F0E8] rounded-md transition-colors"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="#25D366">
                        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
                      </svg>
                      WhatsApp
                    </button>
                    <button
                      onClick={() => handleShareOption('twitter')}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#1A1A1A] hover:bg-[#F5F0E8] rounded-md transition-colors"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="#1DA1F2">
                        <path d="M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723c-.951.555-2.005.959-3.127 1.184a4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.936 4.936 0 004.604 3.417 9.867 9.867 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.935 9.935 0 0024 4.59z" />
                      </svg>
                      Twitter
                    </button>
                    <button
                      onClick={() => handleShareOption('copy')}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#1A1A1A] hover:bg-[#F5F0E8] rounded-md transition-colors"
                    >
                      {shareSuccess ? (
                        <>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="#2e7d32">
                            <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                          </svg>
                          <span className="text-green-700">Copied!</span>
                        </>
                      ) : (
                        <>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A8A8A" strokeWidth="2">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                          </svg>
                          Copy Link
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* Trust Badges */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { icon: Shield, title: "BIS Hallmarked" },
                  { icon: Truck, title: "Free Insured Delivery" },
                  // { icon: RefreshCw, title: "15-Day Returns" },
                ].map(({ icon: Icon, title }) => (
                  <div
                    key={title}
                    className="flex flex-col items-center text-center gap-1.5 py-2.5 px-1.5 rounded-lg bg-[#FDFAF4] border border-[#E8E2D8]"
                  >
                    <div className="w-6 h-6 rounded-md bg-white border border-[#E8E2D8] flex items-center justify-center">
                      <Icon size={12} className="text-[#C29B27]" />
                    </div>
                    <span className="text-xs font-bold text-[#4A4A4A] uppercase tracking-wide leading-tight">
                      {title}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ── Tabs ── */}
          <div id="product-tabs-section" className="mt-8 pt-2 max-w-full">
            <div className="flex border-b border-[#E8E2D8] gap-4 sm:gap-6 overflow-x-auto scrollbar-hide no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden touch-pan-x">
              {[
                { id: "product", label: "Product Details" },
                { id: "reviews", label: "Review & Rating" },
                { id: "shipping", label: "Shipping & Returns" },
              ].map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`pb-2.5 pt-3 text-xs sm:text-[13px] font-semibold uppercase tracking-wider relative whitespace-nowrap transition-colors ${
                      isActive ? "text-[#1A1A1A]" : "text-[#8A8A8A] hover:text-[#1A1A1A]"
                    }`}
                  >
                    {tab.label}
                    {isActive && (
                      <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-[#C29B27] rounded-t" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-4">
              {activeTab === "product" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div>
                    {[
                      { label: "Metal", value: metalName },
                      { label: "Purity", value: selectedVariant.purity },
                      { label: "Weight", value: `${selectedVariant.weight}g` },
                      { label: "Finish", value: "High Polish" },
                      { label: "Occasion", value: "Wedding, Party, Daily" },
                      { label: "Collection", value: "Heritage 2026" },
                    ].map(({ label, value }) => (
                      <div key={label} className="grid grid-cols-2 py-2.5 border-b border-[#F0EBE1]">
                        <span className="text-xs font-semibold uppercase tracking-widest text-[#8A8A8A]">
                          {label}
                        </span>
                        <span className="text-[12px] font-bold text-[#1A1A1A]">{value}</span>
                      </div>
                    ))}
                  </div>
                  <div>
                    <h4 className="text-[15px] font-bold text-[#1A1A1A] mb-2">Description</h4>
                    <p className="text-[12px] text-[#6B6B6B] leading-relaxed">
                      {product.description ||
                        `This exquisite ${product.productName} is handcrafted by skilled artisans using ${selectedVariant.purity} hallmarked ${metalName.toLowerCase()}. Weighing ${selectedVariant.weight}g, this piece combines traditional craftsmanship with contemporary design, making it perfect for both festive occasions and everyday elegance.`}
                    </p>
                  </div>
                </div>
              )}

              {activeTab === "reviews" && (
                <div className="w-full max-w-2xl py-2 sm:py-3">
                  {/* Loading State */}
                  {reviewsLoading && reviews.length === 0 ? (
                    <div className="flex items-center gap-2 py-8 text-[#8A8A8A]">
                      <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                      </svg>
                      <span className="text-xs">Loading reviews...</span>
                    </div>
                  ) : displayedReviews.length === 0 ? (
                    <div className="py-6 text-left">
                      <p className="text-sm font-medium text-[#6B6B6B]">No reviews yet for this product.</p>
                      <p className="text-xs text-[#8A8A8A] mt-1">Be the first to share your experience!</p>
                    </div>
                  ) : (
                    <>
                      {/* Rating score & stars */}
                      <div className="flex items-center gap-2.5 sm:gap-3 mb-4 sm:mb-5">
                        <span className="text-2xl sm:text-[28px] font-bold text-[#111827] tracking-tight leading-none">
                          {displayRating}
                        </span>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((s) => {
                            const isFilled = s <= Math.round(numericRating);
                            return (
                              <Star
                                key={s}
                                size={18}
                                className="text-[#16a34a]"
                                fill={isFilled ? "#16a34a" : "none"}
                                stroke="#16a34a"
                                strokeWidth={1.75}
                              />
                            );
                          })}
                        </div>
                      </div>

                      {/* Subtitle: Top Reviews */}
                      <h4 className="text-[16px] sm:text-[17px] font-bold text-[#111827] mb-3 sm:mb-4">
                        Top Reviews
                      </h4>

                      {/* Reviews List */}
                      <div className="divide-y divide-[#EBE6DE]">
                        {visibleReviews.map((rev) => (
                          <div key={rev.id} className="py-3.5 sm:py-4.5 first:pt-0 last:pb-1">
                            {/* Header: Name + Location (left), Verified buyer (right) */}
                            <div className="flex items-start justify-between gap-3 mb-1">
                              <div className="min-w-0 pr-2">
                                <span className="font-semibold text-[14px] sm:text-[15px] text-[#1F2937] break-words">
                                  {rev.userFullName}
                                  {rev.location ? `, ${rev.location}` : ""}
                                </span>
                              </div>
                              {rev.verifiedPurchase && (
                                <div className="inline-flex items-center gap-1.5 text-[#64748B] shrink-0 text-xs sm:text-[13px]">
                                  <CheckCircle2 size={14} className="text-[#64748B] shrink-0" strokeWidth={1.75} />
                                  <span className="font-medium">Verified buyer</span>
                                </div>
                              )}
                            </div>

                            {/* Stars + Time Ago */}
                            <div className="flex items-center gap-2 mb-1.5 text-xs sm:text-[13px] text-[#64748B] font-normal">
                              <div className="flex items-center gap-0.5 shrink-0">
                                {[1, 2, 3, 4, 5].map((s) => {
                                  const isFilled = s <= Math.round(rev.rating);
                                  return (
                                    <Star
                                      key={s}
                                      size={15}
                                      className="text-[#16a34a]"
                                      fill={isFilled ? "#16a34a" : "none"}
                                      stroke="#16a34a"
                                      strokeWidth={1.75}
                                    />
                                  );
                                })}
                              </div>
                              <span className="text-[#64748B] select-none">•</span>
                              <span>{rev.timeAgo}</span>
                            </div>

                            {/* Review text */}
                            <p className="text-[14px] sm:text-[15px] text-[#374151] font-normal leading-relaxed">
                              {rev.reviewText}
                            </p>

                            {/* Review media if any */}
                            {rev.media && rev.media.length > 0 && (
                              <div className="flex gap-2 mt-2.5 flex-wrap">
                                {rev.media.map((m: any) =>
                                  m.mediaType === "IMAGE" ? (
                                    <img
                                      key={m.id}
                                      src={m.mediaUrl}
                                      alt="Customer photo"
                                      className="h-16 w-16 sm:h-20 sm:w-20 rounded-lg object-cover border border-[#E8E2D8]"
                                    />
                                  ) : null
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* View All Reviews Button */}
                      {displayedReviews.length > 2 && (
                        <div className="mt-4 pt-1">
                          <button
                            type="button"
                            onClick={() => setShowAllReviews((prev) => !prev)}
                            className="group inline-flex items-center gap-1 text-[14px] sm:text-[15px] font-bold text-[#EA580C] hover:text-[#C2410C] transition-colors cursor-pointer"
                          >
                            <span>{showAllReviews ? "Show Top Reviews" : "View All Reviews"}</span>
                            <ChevronRight
                              size={17}
                              strokeWidth={2.5}
                              className={`transition-transform duration-200 ${
                                showAllReviews ? "-rotate-90 text-[#EA580C]" : "group-hover:translate-x-0.5"
                              }`}
                            />
                          </button>
                        </div>
                      )}

                      {/* Expanded Filter & Pagination if showAllReviews is active */}
                      {showAllReviews && (
                        <div className="mt-5 pt-4 border-t border-[#F0ECE6]">
                          <div className="flex flex-wrap items-center gap-2 mb-4">
                            <span className="text-xs font-semibold text-[#8A8A8A] uppercase tracking-wider mr-1">
                              Filter by rating:
                            </span>
                            {[undefined, 5, 4, 3, 2, 1].map((r) => (
                              <button
                                key={r ?? "all"}
                                onClick={() => {
                                  setReviewsRatingFilter(r);
                                  loadReviews(0, r);
                                }}
                                className={`px-3 py-1 rounded-full text-xs font-bold border transition-all ${
                                  reviewsRatingFilter === r
                                    ? "bg-[#EA580C] text-white border-[#EA580C]"
                                    : "bg-white text-[#6B6B6B] border-[#E8E2D8] hover:border-[#EA580C]/50"
                                }`}
                              >
                                {r === undefined ? "All" : `${r} ★`}
                              </button>
                            ))}
                          </div>

                          {reviewsLoading && (
                            <div className="flex items-center gap-2 py-4 text-[#8A8A8A]">
                              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                              </svg>
                              <span className="text-xs">Loading reviews...</span>
                            </div>
                          )}

                          {!reviewsLast && (
                            <button
                              onClick={() => loadReviews(reviewsPage + 1, reviewsRatingFilter, true)}
                              disabled={reviewsLoading}
                              className="mt-2 px-5 py-2 rounded-lg border border-[#E8E2D8] text-xs font-bold text-[#EA580C] hover:bg-orange-50 transition disabled:opacity-50"
                            >
                              {reviewsLoading ? "Loading..." : "Load more reviews"}
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {activeTab === "shipping" && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {[
                    { icon: Truck, title: "Free Shipping", desc: "Complimentary insured shipping on all orders above ₹50,000 across India." },
                    { icon: RefreshCw, title: "No Exchange", desc: "Gold and silver products are not eligible for exchange once delivered." },
                    { icon: Package, title: "Not Returnable", desc: "Precious metal orders are final sale and cannot be returned after delivery." },
                  ].map((item, i) => (
                    <div key={i} className="p-4 rounded-xl border border-[#E8E2D8] bg-white space-y-2">
                      <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center">
                        <item.icon size={15} className="text-[#C29B27]" />
                      </div>
                      <h5 className="text-[13px] font-bold text-[#1A1A1A]">{item.title}</h5>
                      <p className="text-xs text-[#6B6B6B] leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

      {/* ── Price Breakup Drawer (Right Drawer on Desktop/Tablet, Bottom Sheet on Mobile) ── */}
      <AnimatePresence>
        {isPriceBreakupOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end md:items-stretch justify-end"
            role="dialog"
            aria-modal="true"
            aria-labelledby="price-breakdown-title"
          >
            {/* Backdrop overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={() => setIsPriceBreakupOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs cursor-pointer"
            />

            {/* Drawer Container */}
            <motion.div
              initial={isMobile ? { y: "100%" } : { x: "100%" }}
              animate={isMobile ? { y: 0 } : { x: 0 }}
              exit={isMobile ? { y: "100%" } : { x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className="relative z-10 flex flex-col bg-white shadow-2xl w-full max-md:max-h-[88vh] max-md:rounded-t-3xl max-md:bottom-0 md:w-[540px] md:h-full md:max-h-screen md:rounded-l-2xl md:rounded-r-none overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Mobile Drag Indicator */}
              <div className="mx-auto w-12 h-1.5 bg-gray-300 rounded-full mt-2.5 mb-1 md:hidden" />

              {/* Header */}
              <div
                className={`flex items-center justify-between border-b px-5 py-4 shrink-0 ${
                  isSilverProduct ? "border-slate-200 bg-slate-50" : "border-amber-200 bg-amber-50"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      isSilverProduct ? "bg-slate-200 text-slate-700" : "bg-amber-100 text-[#9B7416]"
                    }`}
                  >
                    <Gem size={20} />
                  </span>
                  <div>
                    <h2 id="price-breakdown-title" className="text-base font-bold text-[#1A1A1A]">
                      Price Breakup
                    </h2>
                    <p className="text-xs text-[#6B6B6B]">
                      {metalName} · {selectedVariant.purity} · {selectedVariant.weight}g
                    </p>
                  </div>
                </div>

                {/* Close Button */}
                <button
                  type="button"
                  onClick={() => setIsPriceBreakupOpen(false)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/80 hover:bg-white text-gray-500 hover:text-gray-800 transition-colors border border-[#E8E2D8] shadow-2xs"
                  aria-label="Close Price Breakup"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Scrollable Content */}
              <div className="p-4 sm:p-5 overflow-y-auto flex-1">
                {priceBreakdownLoading ? (
                  <p className="py-8 text-center text-sm text-[#6B6B6B]">Loading price breakdown…</p>
                ) : priceBreakdown ? (
                  <div>
                    <div className="flex items-center justify-end gap-1 pb-1.5 text-[11px] text-[#8A8A8A] sm:hidden">
                      <span>Swipe horizontally to view full table</span>
                      <span className="font-semibold text-[#8B6914]">→</span>
                    </div>
                    <div className="overflow-x-auto rounded-xl border border-[#E8E2D8] [scrollbar-width:thin] [scrollbar-color:#D1C7BB_transparent] [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-track]:bg-[#F5F2EE] [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#D1C7BB] [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-[#8B6914]">
                      <table className="w-full min-w-[480px] text-sm">
                        <thead className="bg-[#F9F7F4] text-left text-[11px] font-bold uppercase tracking-wide text-[#4A4A4A]">
                          <tr>
                            <th className="whitespace-nowrap px-3 py-3">Component</th>
                            <th className="whitespace-nowrap px-3 py-3 text-center">Rate / Gram</th>
                            <th className="whitespace-nowrap px-3 py-3 text-center">Weight</th>
                            <th className="whitespace-nowrap px-3 py-3 text-center">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="text-[#4A4A4A]">
                          <tr className="border-t border-[#F0EBE1]">
                            <td className="whitespace-nowrap px-3 py-3 font-semibold">
                              {metalName} ({selectedVariant.purity})
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-center">
                              {selectedVariant.weight > 0
                                ? `₹${(priceBreakdown.variantPrice / selectedVariant.weight).toLocaleString("en-IN", {
                                    maximumFractionDigits: 2,
                                  })}`
                                : "—"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-center">{selectedVariant.weight}g</td>
                            <td className="whitespace-nowrap px-3 py-3 text-center font-semibold">
                              ₹{priceBreakdown.variantPrice.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                            </td>
                          </tr>

                          <tr className="border-t border-[#F0EBE1]">
                            <td className="whitespace-nowrap px-3 py-3">
                              Making charges
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-center">−</td>
                            <td className="whitespace-nowrap px-3 py-3 text-center">−</td>
                            <td className="whitespace-nowrap px-3 py-3 text-center">
                              ₹{priceBreakdown.makingAmount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                            </td>
                          </tr>
                           {/* <tr className="border-t border-[#F0EBE1]">
                            <td className="whitespace-nowrap px-3 py-3">
                              Handling charges
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-center">−</td>
                            <td className="whitespace-nowrap px-3 py-3 text-center">−</td>
                            <td className="whitespace-nowrap px-3 py-3 text-center">
                              ₹{priceBreakdown.handlingAmount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                            </td>
                          </tr> */}
                          
                          <tr className="border-t border-[#F0EBE1]">
                            <td className="whitespace-nowrap px-3 py-3">
                              GST ({priceBreakdown.gstPercentage}%)
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-center">−</td>
                            <td className="whitespace-nowrap px-3 py-3 text-center">−</td>
                            <td className="whitespace-nowrap px-3 py-3 text-center">
                              ₹{priceBreakdown.gstAmount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                            </td>
                          </tr>
                          {priceBreakdown.discountAmount > 0 && (
                            <tr className="border-t border-[#F0EBE1] bg-emerald-50/60 text-emerald-700">
                              <td className="whitespace-nowrap px-3 py-3 font-semibold flex items-center gap-1.5">
                                <Tag size={13} className="inline-block" />
                                Discount
                              </td>
                              <td className="whitespace-nowrap px-3 py-3 text-center">−</td>
                              <td className="whitespace-nowrap px-3 py-3 text-center">−</td>
                              <td className="whitespace-nowrap px-3 py-3 text-center font-semibold text-emerald-700">
                                −₹{priceBreakdown.discountAmount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                              </td>
                            </tr>
                          )}
                        </tbody>
                        <tfoot className={isSilverProduct ? "bg-slate-50" : "bg-amber-50"}>
                          <tr>
                            <td className="whitespace-nowrap px-3 py-3 text-base font-bold text-[#1A1A1A]" colSpan={3}>
                              Grand Total
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-center text-base font-bold text-[#1A1A1A]">
                              ₹
                              {(Number(
                                priceBreakdown?.finalAmount && priceBreakdown.finalAmount > 0
                                  ? priceBreakdown.finalAmount
                                  : (priceBreakdown?.totalAmount || 0) - (priceBreakdown?.discountAmount || 0)
                              ) - Number(priceBreakdown?.handlingFee || 0)).toLocaleString("en-IN", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                ) : (
                  <p className="py-8 text-center text-sm text-rose-600">
                    {priceBreakdownError || "Unable to load price breakdown."}
                  </p>
                )}
                <p className="mt-3 text-xs leading-relaxed text-[#4A4A4A]">
                  Price breakup is loaded from the Gold and Silver live rates.
                </p>
                <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#8B6914]">
                  Note: Handling charges &amp; online payment fee (if applicable) are added at checkout.
                </p>
              </div>

              {/* Drawer Footer */}
              <div className="border-t border-[#E8E2D8] p-4 bg-[#FDFAF4] shrink-0 flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-[#8A8A8A]">Grand Total</p>
                  <p className="text-lg font-bold text-[#C29B27]">
                    ₹
                    {(Number(
                      priceBreakdown?.finalAmount && priceBreakdown.finalAmount > 0
                        ? priceBreakdown.finalAmount
                        : (priceBreakdown?.totalAmount || 0) - (priceBreakdown?.discountAmount || 0)
                    ) - Number(priceBreakdown?.handlingFee || 0)).toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPriceBreakupOpen(false)}
                  className="px-5 py-2.5 rounded-lg bg-[#C29B27] hover:bg-[#A88820] text-white text-xs font-semibold uppercase tracking-wider transition-colors shadow-sm"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

          {/* ── Similar Products ── */}
          {similarProducts.length > 0 && (
            <div className="mt-6">
              <h3 className="text-[17px] font-bold text-[#1A1A1A] mb-4">Similar Products</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 auto-rows-fr gap-3 sm:gap-3">
                {similarProducts.map((p) => (
                  <CompactProductCard
                    key={p.id}
                    product={p}
                    onClick={() => {
                      navigate(`/physical-gold/product/${p.id}`, {
                        state: { categoryId, categoryName, subCategoryId, subCategoryName: finalSubCategoryName }
                      });
                      window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* ── Explore More ── */}
          {/* {exploreMoreProducts.length > 0 && (
            <div className="mt-6">
              <h3 className="text-[17px] font-bold text-[#1A1A1A] mb-4">Explore More</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 auto-rows-fr gap-3 sm:gap-3">
                {exploreMoreProducts.slice(0, 8).map((p) => (
                  <CompactProductCard
                    key={p.id}
                    product={p}
                    onClick={() => {
                      navigate(`/physical-gold/product/${p.id}`, {
                        state: { categoryId, categoryName, subCategoryId, subCategoryName: finalSubCategoryName }
                      });
                      window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
                    }}
                  />
                ))}
              </div>
            </div>
          )} */}

          {/* ── Related Products (fallback) ── */}
          { /* {relatedProducts.length > 0 && (
            <div className="mt-8">
              <h3 className="text-[17px] font-bold text-[#1A1A1A] mb-4">You May Also Like</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 auto-rows-fr gap-3 sm:gap-3">
                {relatedProducts.map((p) => (
                  <CompactProductCard
                    key={p.id}
                    product={p}
                    onClick={() => {
                      navigate(`/physical-gold/product/${p.id}`, {
                        state: { categoryId, categoryName, subCategoryId, subCategoryName: finalSubCategoryName }
                      });
                      window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
                    }}
                  />
                ))}
              </div>
            </div>
          )} */ }

        </div>

      </div>

      {showDiscountModal && hasValidMrp && apiDiscountAmount > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 cursor-pointer"
          role="dialog"
          aria-modal="true"
          aria-labelledby="discount-title"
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
                id="discount-title"
                className="text-xl font-extrabold text-[#8B6914] flex items-center justify-center gap-1.5"
              >
           GST Waiver on Silver Purchases 🎉


              </h2>

              {/* Mint Green Banner */}
              <div className="mt-3.5 mb-4 rounded-2xl border border-emerald-100 bg-[#E8F8F0] p-3 text-center">
                <p className="text-[13px] font-bold text-emerald-900 flex items-center justify-center gap-1">
                  <span>✨</span> Exclusive for <span className="underline decoration-emerald-600 underline-offset-2">{isSilverProduct ? "Silver Purchases" : `${metalName} Purchases`}</span>
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-emerald-700">
                  Enjoy a GST Waiver on Silver Purchases with OXYGOLD.AI!
                </p>
              </div>

              {/* Price Breakdown Box Matching Image 1 */}
              {(() => {
                const basePriceVal = Number(priceBreakdown?.variantPrice || 0);
                const gstVal = Number(priceBreakdown?.gstAmount || 0);
                const totalVal = Number(priceBreakdown?.totalAmount || (basePriceVal + gstVal));
                const makingAmount = Number(priceBreakdown?.makingAmount || 0);
                const handlingFee = Number(priceBreakdown?.handlingFee || 0);
                const discountVal = Number(priceBreakdown?.discountAmount || apiDiscountAmount || 0);
                const rawFinalAmount = Number(
                  (priceBreakdown?.finalAmount && priceBreakdown.finalAmount > 0)
                    ? priceBreakdown.finalAmount
                    : (totalVal - discountVal)
                ) || basePriceVal;
                const finalVal = rawFinalAmount - handlingFee;

                return (
                  <div className="my-4 rounded-2xl border border-dashed border-stone-200 bg-[#FDFAF4] p-3.5 text-left text-[13px] space-y-2 shadow-2xs">
                    <div className="flex justify-between items-center text-stone-700">
                      <span className="font-medium text-stone-600">Base Price:</span>
                      <span className="font-bold text-stone-900">
                        ₹{basePriceVal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-stone-700">
                      <span className="font-medium text-stone-600">GST ({priceBreakdown?.gstPercentage ?? 3}%):</span>
                      <span className="font-bold text-stone-900">
                        ₹{gstVal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-stone-700">
                      <span className="font-medium text-stone-600">Making Charges:</span>
                      <span className="font-bold text-stone-900">
                        ₹{makingAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-stone-900 font-bold border-t border-dashed border-stone-200 pt-2">
                      <span>Total Amount:</span>
                      <span>
                        ₹{totalVal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    {discountVal > 0 && (
                      <div className="flex justify-between items-center rounded-xl bg-[#E8F8F0] border border-emerald-200 px-3 py-2 text-[12px] font-bold text-emerald-700">
                        <span>GST Waiver Discount:</span>
                        <span>
                          -₹{discountVal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-center text-[#8B6914] font-extrabold text-[15px] pt-1.5 border-t border-stone-200">
                      <span>Final Amount:</span>
                      <span>
                        ₹{finalVal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Highlight Badges */}
              <div className="mb-5 flex justify-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-[#8B6914]">
                  <Gem size={13} className="text-[#C29B27]" /> Valid Only on {metalName}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-[#E8F8F0] px-3 py-1.5 text-[11px] font-bold text-emerald-700">
                  <CheckCircle2 size={13} className="text-emerald-600" /> 100% GST Covered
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

      {/* AI Model Preview Modal */}
      <AIModelPreviewModal
        isOpen={showAIModal}
        onClose={handleCloseAIModal}
        isGenerating={isGeneratingAI}
        generatedImage={aiGeneratedImage}
        error={aiError}
        onRegenerate={handleRegenerateAI}
        productImage={productImages[selectedImageIndex] || productImages[0]}
      />


      <VirtualTryOnModal
        isOpen={showTryOnModal}
        onClose={handleCloseTryOnModal}
        isGenerating={isGeneratingTryOn}
        generatedImage={tryOnGeneratedImage}
        error={tryOnError}
        onRegenerate={handleRegenerateTryOn}
        productImage={productImages[selectedImageIndex] || productImages[0]}
        userImage={userPhoto}
      />

      {/* Product Image Modal */}
      {isImageLightboxOpen && productImages[selectedImageIndex] && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-3 sm:p-6 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`${product.productName} enlarged image view`}
          onClick={() => setIsImageLightboxOpen(false)}
        >
          <div
            className="flex w-full max-w-2xl lg:max-w-3xl max-h-[92vh] flex-col overflow-hidden rounded-2xl border border-[#E8E2D8] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header: Product Name + Close */}
            <div className="flex items-center justify-between gap-3 border-b border-[#E8E2D8] bg-[#FAF8F5] px-4 py-3 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-[#1A1A1A] sm:text-base">
                  {product.productName}
                </h2>
                {productImages.length > 1 && (
                  <p className="mt-0.5 text-[11px] text-[#6B6B6B] sm:text-xs">
                    Image {selectedImageIndex + 1} of {productImages.length}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close enlarged view"
                onClick={() => setIsImageLightboxOpen(false)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1A1A1A] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#8B6914] cursor-pointer"
              >
                <X size={14} />
                <span>Close</span>
              </button>
            </div>

            {/* Image Stage */}
            <div className="relative flex min-h-0 flex-1 aspect-square sm:aspect-[4/3] max-h-[64vh] w-full items-center justify-center overflow-hidden bg-white p-4 sm:p-8">
              <img
                src={productImages[selectedImageIndex]}
                alt={product.productName}
                className="h-full w-full object-contain select-none"
              />

              {productImages.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={() =>
                      setSelectedImageIndex((prev) => (prev - 1 + productImages.length) % productImages.length)
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border border-[#E8E2D8] bg-white/95 text-[#1A1A1A] shadow-md transition hover:border-[#C29B27] hover:text-[#8B6914] cursor-pointer"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={() => setSelectedImageIndex((prev) => (prev + 1) % productImages.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border border-[#E8E2D8] bg-white/95 text-[#1A1A1A] shadow-md transition hover:border-[#C29B27] hover:text-[#8B6914] cursor-pointer"
                  >
                    <ChevronRight size={18} />
                  </button>
                </>
              )}
            </div>

            {/* Thumbnail Switcher */}
            {productImages.length > 1 && (
              <div className="flex items-center justify-center gap-2 overflow-x-auto border-t border-[#E8E2D8] bg-[#FAF8F5] px-4 py-3">
                {productImages.map((img, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Select image ${i + 1}`}
                    onClick={() => setSelectedImageIndex(i)}
                    className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 bg-white p-1 transition cursor-pointer ${
                      selectedImageIndex === i
                        ? "border-[#C29B27]"
                        : "border-[#E8E2D8] opacity-75 hover:opacity-100"
                    }`}
                  >
                    <img src={img} alt="" className="h-full w-full object-contain" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
};

export default ProductDetailsPage;
