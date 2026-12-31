import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  RefreshCw,
  Search,
  ShoppingBag,
  Tag,
  X,
} from 'lucide-react';
import {
  ProductVariant,
  resolveS3ImageUrl,
} from '../PhysicalGold/physicalGoldData';
import {
  fetchGoldSilverRateBreakdown,
  fetchProductVariants,
  GoldSilverRateBreakdown,
  isEntityActive,
} from '../PhysicalGold/physicalGoldService';
import { API_BASE_URL, SHOW_NEW_YEAR_WISHES } from '../Config';
import { CampaignDashboardHero } from '../PhysicalGold/CampaignDashboardHero';
import NewYearWishesModal from './NewYearWishesModal';
import { useCampaignVisibility } from '../PhysicalGold/useCampaignVisibility';
import {
  isTestingCategoryName,
  isTestSessionEnabled,
} from '../utils/testSession';

const INITIAL_VISIBLE_PRODUCTS =
  typeof window !== 'undefined' && window.innerWidth >= 1280 ? 5 : 4;

interface Product {
  id: number;
  name: string;
  description: string;
  categoryId: number;
  categoryName: string;
  frontViewurl: string | null;
  status: string;
  price: number;
  mrp: number | null;
  size: string;
  purity: string;
  weight: number | null;
  variantId?: number | string | null;
}

interface VariantSnippet {
  id?: number | string;
  size?: string | null;
  purity?: string | null;
  weight?: number | string | null;
  price?: number | null;
  mrp?: number | null;
  status?: string | null;
  stockQuantity?: number | null;
}

interface ProductResponse {
  id: number;
  name: string;
  description: string | null;
  image: string | null;
  price: number | null;
  mrp?: number | null;
  size?: string | null;
  purity?: string | null;
  weight?: number | string | null;
  variants?: VariantSnippet[] | null;
  listVariantResponse?: VariantSnippet[] | null;
  productVariants?: VariantSnippet[] | null;
  variantResponses?: VariantSnippet[] | null;
  status?: string;
}

interface CategoryResponse {
  id: number;
  name: string;
  status: string;
  products: ProductResponse[];
}

const API_URL = `${API_BASE_URL}/oxygold-api/admin/categories/categories-with-products`;

let productsCache: Product[] | null = null;
let productsInFlight: Promise<Product[]> | null = null;

const sharedVariantCache = new Map<number, ProductVariant>();
const sharedBreakupCache = new Map<number, GoldSilverRateBreakdown>();
const sharedDetailInFlight = new Map<
  number,
  Promise<{ variant?: ProductVariant; breakup?: GoldSilverRateBreakdown }>
>();

function mapCategoryResponseToProducts(data: unknown): Product[] {
  if (!Array.isArray(data)) {
    throw new Error('Invalid products response received.');
  }

  const categoryData = data as CategoryResponse[];
  return categoryData
    .filter((item) => isEntityActive(item.status))
    .flatMap((parentCategory) =>
      (parentCategory.products ?? [])
        .filter((product) => {
          if (!isEntityActive(product.status)) return false;
          const embedded =
            product.variants ??
            product.listVariantResponse ??
            product.productVariants ??
            product.variantResponses;
          if (Array.isArray(embedded) && embedded.length > 0) {
            return Boolean(pickPrimaryVariant(embedded));
          }
          return true;
        })
        .map<Product>((product) => {
          const primaryEmbedded = pickPrimaryVariant(
            product.variants ??
              product.listVariantResponse ??
              product.productVariants ??
              product.variantResponses,
          );
          const rawWeight = primaryEmbedded?.weight ?? product.weight;
          const rawMrp = primaryEmbedded?.mrp ?? product.mrp;

          return {
            id: product.id,
            name: product.name,
            description: product.description?.trim() ?? '',
            categoryId: parentCategory.id,
            categoryName: parentCategory.name,
            frontViewurl: resolveS3ImageUrl(product.image) || null,
            status: product.status ?? 'ACTIVE',
            price: Number(primaryEmbedded?.price ?? product.price) || 0,
            mrp: rawMrp != null ? Number(rawMrp) : null,
            size: String(primaryEmbedded?.size ?? product.size ?? '').trim(),
            purity: String(
              primaryEmbedded?.purity ?? product.purity ?? '',
            ).trim(),
            weight:
              rawWeight != null && rawWeight !== '' ? Number(rawWeight) : null,
            variantId: primaryEmbedded?.id ?? null,
          };
        }),
    );
}

async function fetchCategoriesWithProductsCached(
  force = false,
): Promise<Product[]> {
  if (!force && productsCache) {
    return productsCache;
  }
  if (!force && productsInFlight) {
    return productsInFlight;
  }

  productsInFlight = (async () => {
    const response = await fetch(API_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Unable to load products (${response.status}).`);
    }

    const data: unknown = await response.json();
    const mapped = mapCategoryResponseToProducts(data);
    productsCache = mapped;
    return mapped;
  })().finally(() => {
    productsInFlight = null;
  });

  return productsInFlight;
}

// Start prefetching landing products immediately if on home page
if (typeof window !== 'undefined' && window.location.pathname === '/') {
  void fetchCategoriesWithProductsCached().catch(() => undefined);
}

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function formatWeight(weight: number): string {
  return Number.isInteger(weight)
    ? String(weight)
    : weight.toFixed(2).replace(/\.?0+$/, '');
}

function pickPrimaryVariant<
  T extends { status?: string | null; stockQuantity?: number | null },
>(variants?: T[] | null): T | undefined {
  if (!variants?.length) return undefined;
  return (
    variants.find(
      (v) =>
        isEntityActive(v.status) &&
        (v.stockQuantity == null || Number(v.stockQuantity) > 0),
    ) || variants.find((v) => isEntityActive(v.status))
  );
}

function ProductImage({
  product,
  isPriority = false,
  isEager = false,
}: {
  product: Product;
  isPriority?: boolean;
  isEager?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (!product.frontViewurl || failed) {
    return (
      <div className="grid h-full place-items-center text-[#B8962E]">
        <ShoppingBag size={48} strokeWidth={1.2} />
      </div>
    );
  }

  return (
    <img
      src={product.frontViewurl}
      alt={product.name}
      width={320}
      height={320}
      loading={isEager ? 'eager' : 'lazy'}
      decoding={isPriority ? 'sync' : 'async'}
      {...(isPriority
        ? ({ fetchpriority: 'high' } as Record<string, string>)
        : {})}
      onError={() => setFailed(true)}
      className="h-full w-full object-contain p-3 transition duration-500 group-hover:scale-105 sm:p-5 lg:p-6"
    />
  );
}

export default function GoldProductsLanding() {
  const navigate = useNavigate();

  const tabsRef = useRef<HTMLDivElement>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [promoBannerFailed, setPromoBannerFailed] = useState(false);
  const [hasLiveCampaign, setHasLiveCampaign] = useState(false);
  const [newYearModalOpen, setNewYearModalOpen] = useState(false);
  const [testSession, setTestSession] = useState(() => isTestSessionEnabled());
  const { campaignsVisible } = useCampaignVisibility();

  useEffect(() => {
    if (!SHOW_NEW_YEAR_WISHES || !campaignsVisible || !hasLiveCampaign) return;
    try {
      if (sessionStorage.getItem('oxygold_ny2027_modal_shown') === '1') return;
      sessionStorage.setItem('oxygold_ny2027_modal_shown', '1');
    } catch {
      // ignore storage errors
    }
    setNewYearModalOpen(true);
  }, [campaignsVisible, hasLiveCampaign]);

  useEffect(() => {
    const sync = () => setTestSession(isTestSessionEnabled());
    window.addEventListener('loginTypeChanged', sync);
    window.addEventListener('userLoggedOut', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('loginTypeChanged', sync);
      window.removeEventListener('userLoggedOut', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const [showAllProducts, setShowAllProducts] = useState(false);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  const [canScrollTabsLeft, setCanScrollTabsLeft] = useState(false);
  const [canScrollTabsRight, setCanScrollTabsRight] = useState(false);

  // Price Breakup & Variant State
  const [variantCache, setVariantCache] = useState<
    Record<number, ProductVariant>
  >({});
  const [breakupCache, setBreakupCache] = useState<
    Record<number, GoldSilverRateBreakdown>
  >({});
  const [variantSettled, setVariantSettled] = useState<Record<number, true>>(
    {},
  );
  const [breakupSettled, setBreakupSettled] = useState<Record<number, true>>(
    {},
  );
  const [loadingBreakupId, setLoadingBreakupId] = useState<number | null>(null);
  const [hoveredProductId, setHoveredProductId] = useState<number | null>(null);
  const fetchingRef = useRef<Set<number>>(new Set());

  const fetchBreakupForProduct = useCallback(async (product: Product) => {
    const productId = product.id;
    if (!isEntityActive(product.status) || fetchingRef.current.has(productId))
      return;
    fetchingRef.current.add(productId);
    setLoadingBreakupId(productId);
    try {
      let targetVariantId: string | number | null = product.variantId || null;
      if (!targetVariantId) {
        const { product: fetchedProduct, variants } =
          await fetchProductVariants(String(productId), {
            includeImages: false,
          });
        if (fetchedProduct && !isEntityActive(fetchedProduct.status)) {
          setVariantSettled((prev) => ({ ...prev, [productId]: true }));
          return;
        }
        const primaryVariant = pickPrimaryVariant(variants);
        if (primaryVariant) {
          setVariantCache((prev) => ({ ...prev, [productId]: primaryVariant }));
          targetVariantId = primaryVariant.id;
        }
        setVariantSettled((prev) => ({ ...prev, [productId]: true }));
      }
      if (!targetVariantId) return;
      const data = await fetchGoldSilverRateBreakdown(targetVariantId);
      if (data) {
        setBreakupCache((prev) => ({ ...prev, [productId]: data }));
      }
    } catch (err) {
      console.warn(
        'Failed to fetch price breakup for product:',
        productId,
        err,
      );
    } finally {
      setVariantSettled((prev) =>
        prev[productId] ? prev : { ...prev, [productId]: true },
      );
      setBreakupSettled((prev) =>
        prev[productId] ? prev : { ...prev, [productId]: true },
      );
      setLoadingBreakupId((curr) => (curr === productId ? null : curr));
    }
  }, []);

  const hasOfferDiscount = useCallback(
    (breakup?: GoldSilverRateBreakdown | null) => {
      if (!breakup) return false;
      return (
        Number(breakup.discountPercentage || 0) > 0 ||
        Number(breakup.discountAmount || 0) > 0
      );
    },
    [],
  );

  const handleMouseEnterBreakup = useCallback(
    (product: Product) => {
      setHoveredProductId(product.id);
      if (!breakupCache[product.id]) {
        fetchBreakupForProduct(product);
      }
    },
    [breakupCache, fetchBreakupForProduct],
  );

  useEffect(() => {
    let cancelled = false;

    async function loadProducts() {
      if (!productsCache || retryKey > 0) {
        setLoading(true);
      }
      setError('');
      fetchingRef.current.clear();

      try {
        const mappedProducts = await fetchCategoriesWithProductsCached(
          retryKey > 0,
        );
        if (!cancelled) {
          setProducts(mappedProducts);
        }
      } catch (reason) {
        if (!cancelled) {
          setError((reason as Error).message || 'Unable to load products.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadProducts();

    return () => {
      cancelled = true;
    };
  }, [retryKey]);

  const visibleBaseProducts = useMemo(
    () =>
      testSession
        ? products
        : products.filter((product) => !isTestingCategoryName(product.categoryName)),
    [products, testSession],
  );

  const categories = useMemo(
    () => [
      'All',
      ...Array.from(
        new Set(
          visibleBaseProducts.map((product) => product.categoryName).filter(Boolean),
        ),
      ),
    ],
    [visibleBaseProducts],
  );

  const filteredProducts = useMemo(() => {
    const search = query.trim().toLowerCase();

    return visibleBaseProducts.filter((product) => {
      const matchesCategory =
        category === 'All' || product.categoryName === category;

      const matchesSearch =
        !search ||
        [product.name, product.description, product.categoryName]
          .filter(Boolean)
          .some((value) => value.toLowerCase().includes(search));

      return matchesCategory && matchesSearch;
    });
  }, [category, visibleBaseProducts, query]);

  const shouldSliceInitial =
    !showAllProducts &&
    category === 'All' &&
    !query.trim() &&
    filteredProducts.length > INITIAL_VISIBLE_PRODUCTS;

  const visibleProducts = useMemo(
    () =>
      shouldSliceInitial
        ? filteredProducts.slice(0, INITIAL_VISIBLE_PRODUCTS)
        : filteredProducts,
    [filteredProducts, shouldSliceInitial],
  );

  useEffect(() => {
    if (!visibleProducts.length) return;

    let cancelled = false;
    let pendingVariants: Record<number, ProductVariant> = {};
    let pendingBreakups: Record<number, GoldSilverRateBreakdown> = {};
    let pendingVariantDone: Record<number, true> = {};
    let pendingBreakupDone: Record<number, true> = {};
    let flushTimer: number | null = null;

    const flush = () => {
      if (flushTimer !== null) {
        window.clearTimeout(flushTimer);
        flushTimer = null;
      }
      if (cancelled) return;
      const vBatch = pendingVariants;
      const bBatch = pendingBreakups;
      const vDoneBatch = pendingVariantDone;
      const bDoneBatch = pendingBreakupDone;
      pendingVariants = {};
      pendingBreakups = {};
      pendingVariantDone = {};
      pendingBreakupDone = {};

      if (Object.keys(vBatch).length > 0) {
        setVariantCache((prev) => ({ ...prev, ...vBatch }));
      }
      if (Object.keys(vDoneBatch).length > 0) {
        setVariantSettled((prev) => ({ ...prev, ...vDoneBatch }));
      }
      if (Object.keys(bBatch).length > 0) {
        setBreakupCache((prev) => ({ ...prev, ...bBatch }));
      }
      if (Object.keys(bDoneBatch).length > 0) {
        setBreakupSettled((prev) => ({ ...prev, ...bDoneBatch }));
      }
    };

    const scheduleFlush = () => {
      if (flushTimer === null) {
        flushTimer = window.setTimeout(flush, 60);
      }
    };

    const fetchProductDetailsDeduped = (product: Product) => {
      const existing = sharedDetailInFlight.get(product.id);
      if (existing) return existing;

      const promise = (async () => {
        if (!isEntityActive(product.status)) {
          return { variant: undefined, breakup: undefined };
        }
        let primaryVariant = sharedVariantCache.get(product.id);
        let targetVariantId: string | number | undefined =
          product.variantId || primaryVariant?.id;

        if (!targetVariantId) {
          const { product: fetchedProduct, variants } =
            await fetchProductVariants(String(product.id), {
              includeImages: false,
            });
          if (fetchedProduct && !isEntityActive(fetchedProduct.status)) {
            return { variant: undefined, breakup: undefined };
          }
          primaryVariant = pickPrimaryVariant(variants);
          if (primaryVariant) {
            sharedVariantCache.set(product.id, primaryVariant);
            targetVariantId = primaryVariant.id;
          }
        }

        if (!targetVariantId) {
          return { variant: primaryVariant, breakup: undefined };
        }

        let breakup = sharedBreakupCache.get(product.id);
        if (!breakup) {
          const fetchedBreakup =
            await fetchGoldSilverRateBreakdown(targetVariantId);
          if (fetchedBreakup) {
            sharedBreakupCache.set(product.id, fetchedBreakup);
            breakup = fetchedBreakup;
          }
        }

        return { variant: primaryVariant, breakup };
      })().finally(() => {
        sharedDetailInFlight.delete(product.id);
      });

      sharedDetailInFlight.set(product.id, promise);
      return promise;
    };

    const queue = visibleProducts.filter(
      (product) => !fetchingRef.current.has(product.id),
    );
    if (!queue.length) return;

    const runPrefetch = () => {
      if (cancelled) return;
      let cursor = 0;
      const concurrency = Math.min(3, queue.length);

      const worker = async () => {
        while (!cancelled && cursor < queue.length) {
          const product = queue[cursor++];
          if (!product) break;
          fetchingRef.current.add(product.id);
          try {
            const cachedVariant = sharedVariantCache.get(product.id);
            const cachedBreakup = sharedBreakupCache.get(product.id);
            if ((product.variantId || cachedVariant) && cachedBreakup) {
              if (cachedVariant) pendingVariants[product.id] = cachedVariant;
              pendingBreakups[product.id] = cachedBreakup;
              pendingVariantDone[product.id] = true;
              pendingBreakupDone[product.id] = true;
              scheduleFlush();
              continue;
            }

            const { variant, breakup } =
              await fetchProductDetailsDeduped(product);
            if (!cancelled) {
              if (variant) pendingVariants[product.id] = variant;
              if (breakup) pendingBreakups[product.id] = breakup;
              pendingVariantDone[product.id] = true;
              pendingBreakupDone[product.id] = true;
              scheduleFlush();
            }
          } catch (err) {
            fetchingRef.current.delete(product.id);
            if (!cancelled) {
              pendingVariantDone[product.id] = true;
              pendingBreakupDone[product.id] = true;
              scheduleFlush();
            }
            console.warn(
              'Failed to prefetch product details:',
              product.id,
              err,
            );
          }
        }
      };

      void Promise.allSettled(
        Array.from({ length: concurrency }, () => worker()),
      ).then(() => {
        if (!cancelled) flush();
      });
    };

    const win = window as Window & {
      requestIdleCallback?: (
        cb: () => void,
        opts?: { timeout: number },
      ) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const idleId = win.requestIdleCallback
      ? win.requestIdleCallback(runPrefetch, { timeout: 900 })
      : window.setTimeout(runPrefetch, 450);

    return () => {
      cancelled = true;
      if (win.cancelIdleCallback) {
        win.cancelIdleCallback(idleId);
      } else {
        window.clearTimeout(idleId);
      }
      if (flushTimer !== null) {
        window.clearTimeout(flushTimer);
      }
    };
  }, [visibleProducts]);

  useEffect(() => {
    if (!shouldSliceInitial) return;
    const node = loadMoreSentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShowAllProducts(true);
          observer.disconnect();
        }
      },
      { rootMargin: '120px 0px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldSliceInitial]);

  // A small result set uses wider editorial cards so the section never looks
  // empty after a category selection or search.
  const useFeaturedCards =
    filteredProducts.length > 0 && filteredProducts.length <= 3;
  const isSingleProduct = filteredProducts.length === 1;

  const updateTabArrows = useCallback(() => {
    const tabs = tabsRef.current;
    if (!tabs) return;

    setCanScrollTabsLeft(tabs.scrollLeft > 4);

    setCanScrollTabsRight(
      tabs.scrollLeft + tabs.clientWidth < tabs.scrollWidth - 4,
    );
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(updateTabArrows);

    window.addEventListener('resize', updateTabArrows);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', updateTabArrows);
    };
  }, [categories.length, updateTabArrows]);

  const scrollTabs = (direction: 'left' | 'right') => {
    tabsRef.current?.scrollBy({
      left: direction === 'left' ? -220 : 220,
      behavior: 'smooth',
    });
  };

  const openProduct = (product: Product) => {
    const productPath = `/physical-gold/product/${product.id}`;
    const productState = {
      categoryId: product.categoryId,
      categoryName: product.categoryName,
    };

    navigate(productPath, {
      state: {
        ...productState,
      },
    });
  };

  return (
    <section
      aria-labelledby="gold-products-title"
      className="relative isolate overflow-x-clip pt-28 text-white min-[480px]:pt-32 sm:pt-28 md:pt-32 lg:pt-[132px]"
      style={{
        background: 'transparent',
      }}
    >
      <div className="pointer-events-none absolute inset-0 opacity-[0.05] [background-image:linear-gradient(rgba(255,255,255,.14)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.14)_1px,transparent_1px)] [background-size:52px_52px]" />

      <div className="relative mx-auto w-full max-w-8xl sm:px-4 px-2 pb-6 pt-4  sm:pb-10 sm:pt-8  lg:pb-8 lg:pt-6">
        {campaignsVisible && (
          <div className="mx-auto w-full max-w-6xl">
            <CampaignDashboardHero onlyRunning onHasLiveCampaign={setHasLiveCampaign} />
          </div>
        )}
        <NewYearWishesModal
          isOpen={newYearModalOpen}
          onClose={() => setNewYearModalOpen(false)}
        />
        {!hasLiveCampaign && !promoBannerFailed && (
          <div className="mx-auto mb-4 w-full max-w-6xl overflow-hidden rounded-xl border border-[#D4AF37]/30 shadow-[0_8px_28px_rgba(8,2,24,0.28)] sm:mb-6 sm:rounded-2xl">
            <Link
              to="/physical-gold/campaigns"
              aria-label="View OxyGold Campaigns"
              className="block w-full cursor-pointer transition-transform duration-200 hover:scale-[1.005]"
            >
              <picture className="block w-full">
                <source
                  media="(min-width: 768px)"
                  srcSet="/promotion-1.webp"
                />

                <img
                  src="/comingsoon-mobile.webp"
                  alt="OXYGOLD.AI Jewellery Promotion Banner"
                  loading="eager"
                  decoding="sync"
                  {...({ fetchpriority: 'high' } as Record<string, string>)}
                  onError={() => setPromoBannerFailed(true)}
                  className="block h-auto w-full object-cover"
                />
              </picture>
            </Link>
          </div>
        )}
        <header className="mx-auto max-w-3xl text-center">
          <h1
            id="gold-products-title"
            className="font-playfair text-[28px] font-black leading-[1.12] min-[380px]:text-3xl sm:text-4xl lg:text-5xl"
          >
            Buy Gold &amp; Silver{' '}
            <span className="bg-gradient-to-r from-[#D4AF37] to-[#F5D36C] bg-clip-text text-transparent">
              Coins
            </span>
          </h1>
        </header>

        <div className="mt-5 flex w-full flex-col gap-3 sm:mt-7 sm:gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative min-w-0 flex-1">
            <button
              type="button"
              onClick={() => scrollTabs('left')}
              disabled={!canScrollTabsLeft}
              aria-label="Previous categories"
              className={`absolute left-0 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-[#2B0A59]/95 text-white shadow-lg transition hover:border-[#D4AF37]/60 hover:text-[#F5D36C] sm:grid ${
                canScrollTabsLeft
                  ? 'visible opacity-100'
                  : 'invisible pointer-events-none opacity-0'
              }`}
            >
              <ChevronLeft size={17} />
            </button>

            <div
              ref={tabsRef}
              onScroll={updateTabArrows}
              className="flex w-full min-w-0 snap-x snap-mandatory gap-2 overflow-x-auto py-1 scroll-smooth overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {categories.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(item)}
                  aria-pressed={category === item}
                  className={`shrink-0 snap-start rounded-lg border px-4 py-2.5 text-xs font-bold transition sm:px-5 sm:text-sm ${
                    category === item
                      ? 'border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] to-[#F5D36C] text-[#2B0A59] shadow-[0_8px_22px_rgba(212,175,55,.20)]'
                      : 'border-white/15 bg-white/[0.06] text-white/75 hover:border-[#D4AF37]/60 hover:text-[#F5D36C]'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => scrollTabs('right')}
              disabled={!canScrollTabsRight}
              aria-label="More categories"
              className={`absolute right-0 top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-[#2B0A59]/95 text-white shadow-lg transition hover:border-[#D4AF37]/60 hover:text-[#F5D36C] sm:grid ${
                canScrollTabsRight
                  ? 'visible opacity-100'
                  : 'invisible pointer-events-none opacity-0'
              }`}
            >
              <ChevronRight size={17} />
            </button>
          </div>

          <label className="hidden h-12 w-full items-center gap-3 rounded-xl border border-white/15 bg-white/[0.07] px-4 transition focus-within:border-[#D4AF37]/70 focus-within:ring-2 focus-within:ring-[#D4AF37]/15 sm:flex lg:w-72 lg:shrink-0">
            <Search size={16} className="shrink-0 text-[#F5D36C]" />

            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search jewellery"
              aria-label="Search jewellery"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-white outline-none placeholder:text-white/40 sm:text-sm"
            />

            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center text-white/50 hover:text-white"
              >
                <X size={16} />
              </button>
            )}
          </label>
        </div>

        {loading && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5 xl:grid-cols-5">
            {Array.from({ length: INITIAL_VISIBLE_PRODUCTS }).map(
              (_, index) => (
                <div
                  key={index}
                  className="flex w-full flex-col overflow-hidden rounded-xl border border-white/10 bg-white/[0.06] sm:rounded-2xl"
                >
                  <div className="aspect-square animate-pulse bg-white/[0.08]" />

                  <div className="flex flex-1 flex-col p-2.5 sm:p-4">
                    <div className="min-h-9 space-y-1.5 sm:min-h-10">
                      <div className="h-3.5 animate-pulse rounded bg-white/10 sm:h-4" />
                      <div className="h-3.5 w-2/3 animate-pulse rounded bg-white/10 sm:h-4" />
                    </div>
                    <div className="mt-1.5 flex min-h-[22px] items-center gap-1 sm:mt-2 sm:min-h-[24px] sm:gap-1.5">
                      <div className="h-[22px] w-14 animate-pulse rounded-md border border-[#D4AF37]/20 bg-white/[0.08] sm:h-6 sm:w-20" />
                      <div className="h-[22px] w-14 animate-pulse rounded-md border border-[#D4AF37]/20 bg-white/[0.08] sm:h-6 sm:w-20" />
                    </div>
                    <div className="mt-2 flex min-h-[28px] items-center justify-between gap-1.5 sm:mt-2.5 sm:min-h-[30px]">
                      <div className="h-5 w-16 animate-pulse rounded bg-white/15 sm:h-6 sm:w-20" />
                      <div className="h-[28px] w-[74px] animate-pulse rounded-full border border-[#D4AF37]/20 bg-white/[0.08] sm:h-[30px] sm:w-20" />
                    </div>
                    <div className="mt-auto pt-2.5 sm:pt-3">
                      <div className="h-10 w-full animate-pulse rounded-lg bg-[#D4AF37]/20 sm:rounded-xl" />
                    </div>
                  </div>
                </div>
              ),
            )}
          </div>
        )}

        {!loading && error && (
          <div className="mt-6 rounded-2xl border border-[#D4AF37]/25 bg-white/[0.05] p-6 backdrop-blur-md sm:mt-8 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-[#F5D36C]">
                  Featured Gold &amp; Silver Products
                </h2>
                <p className="text-xs sm:text-sm text-white/75 mt-1">
                  Explore BIS Hallmarked 22K Gold Jewellery, 24K Pure Gold Coins &amp; 999 Silver Coins by OXYGOLD.AI.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRetryKey((key) => key + 1)}
                className="inline-flex items-center gap-2 self-start rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D36C] px-4 py-2.5 text-xs font-black text-[#2B0A59]"
              >
                <RefreshCw size={14} />
                Refresh Live Catalog
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  name: '24K Digital Gold (999.5 Purity)',
                  desc: 'Buy, sell & store fractional 24K digital gold with instant liquidity and insured vaulting.',
                  tag: '24K • 999.5',
                  to: '/buy-gold',
                  cta: 'Buy Digital Gold',
                },
                {
                  name: '22K BIS Hallmarked Gold Coins',
                  desc: 'Certified 1g, 2g, 5g & 10g 22K/24K gold coins with doorstep insured delivery.',
                  tag: 'BIS Hallmarked',
                  to: '/physical-gold',
                  cta: 'View Gold Coins',
                },
                {
                  name: '999 Pure Silver Coins & Bars',
                  desc: 'Investment-grade 999 fine silver coins in 10g, 20g, 50g & 100g denominations.',
                  tag: '999 Silver',
                  to: '/physical-gold',
                  cta: 'View Silver Coins',
                },
                {
                  name: '22K Gold Jewellery Collection',
                  desc: 'Certified rings, necklaces, bangles & traditional ornaments with transparent making charges.',
                  tag: '22K Jewellery',
                  to: '/physical-gold',
                  cta: 'Explore Jewellery',
                },
              ].map((item) => (
                <div
                  key={item.name}
                  className="flex flex-col justify-between rounded-xl border border-white/15 bg-white/[0.04] p-4"
                >
                  <div>
                    <span className="inline-block rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#F5D36C]">
                      {item.tag}
                    </span>
                    <h3 className="mt-2.5 text-sm font-bold text-white">{item.name}</h3>
                    <p className="mt-1.5 text-xs text-white/70 leading-relaxed">{item.desc}</p>
                  </div>
                  <Link
                    to={item.to}
                    className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#F5D36C] px-3 py-2 text-xs font-bold text-[#2B0A59]"
                  >
                    {item.cta}
                    <ArrowRight size={13} />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && !error && filteredProducts.length === 0 && (
          <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.06] p-8 text-center backdrop-blur-md sm:mt-8 sm:p-10">
            <ShoppingBag className="mx-auto text-[#F5D36C]" size={38} />

            <h2 className="mt-4 text-lg font-bold">No products found</h2>

            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('All');
              }}
              className="mt-3 text-sm font-bold text-[#F5D36C]"
            >
              Clear filters
            </button>
          </div>
        )}

        {!loading && !error && filteredProducts.length > 0 && (
          <div className="mt-6 w-full sm:mt-8">
            <div
              className={
                isSingleProduct
                  ? 'mx-auto grid max-w-3xl grid-cols-1'
                  : useFeaturedCards
                    ? 'grid grid-cols-2 gap-3 sm:grid-cols-1 sm:gap-4 md:grid-cols-2 md:gap-5'
                    : 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5 xl:grid-cols-5'
              }
            >
              {visibleProducts.map((product, index) => {
                const activeVariant = variantCache[product.id];
                const displayPrice =
                  activeVariant?.price != null &&
                  Number(activeVariant.price) > 0
                    ? Number(activeVariant.price)
                    : product.price;
                const displayMrp =
                  activeVariant?.mrp != null && Number(activeVariant.mrp) > 0
                    ? Number(activeVariant.mrp)
                    : product.mrp;
                const displayPurity =
                  (activeVariant?.purity != null
                    ? String(activeVariant.purity).trim()
                    : '') || product.purity;
                const displayWeight =
                  activeVariant?.weight != null &&
                  Number(activeVariant.weight) > 0
                    ? Number(activeVariant.weight)
                    : product.weight;
                const hasMrpDiscount =
                  displayMrp != null &&
                  displayMrp > 0 &&
                  displayPrice > 0 &&
                  displayMrp > displayPrice;
                const mrpDiscountPct = hasMrpDiscount
                  ? Math.round(((displayMrp - displayPrice) / displayMrp) * 100)
                  : 0;
                const isVariantPending =
                  !product.variantId && !variantSettled[product.id];
                const isBreakupPending = !breakupSettled[product.id];

                return (
                  <article
                    key={product.id}
                    onClick={() => openProduct(product)}
                    className={`
                        group
                        flex
                        flex-col
                        w-full
                        min-w-0
                        cursor-pointer
                        rounded-xl
                        border
                        border-white/10
                        bg-white/[0.06]
                        shadow-[0_8px_22px_rgba(8,2,24,.18)]
                        transition
                        duration-300
                        hover:-translate-y-1
                        hover:border-[#D4AF37]/45
                        hover:shadow-[0_14px_34px_rgba(8,2,24,.25)]
                        sm:rounded-2xl
                        relative
                        ${hoveredProductId === product.id ? 'z-30' : 'z-0 hover:z-20'}
                        ${
                          useFeaturedCards
                            ? isSingleProduct
                              ? 'sm:flex-row sm:min-h-[230px]'
                              : 'sm:flex-row sm:min-h-[250px]'
                            : ''
                        }
                      `}
                  >
                    <div
                      className={`relative overflow-hidden bg-gradient-to-br from-[#fffdf8] to-[#f3eadc] ${
                        useFeaturedCards
                          ? isSingleProduct
                            ? 'aspect-[16/9] sm:aspect-auto sm:w-[42%] sm:shrink-0 rounded-t-xl sm:rounded-l-2xl sm:rounded-tr-none'
                            : 'aspect-square sm:aspect-auto sm:w-[44%] sm:shrink-0 rounded-t-xl sm:rounded-l-2xl sm:rounded-tr-none'
                          : 'aspect-square rounded-t-xl sm:rounded-t-2xl'
                      }`}
                    >
                      {hasMrpDiscount && mrpDiscountPct > 0 && (
                        <span className="absolute left-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-emerald-800 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm">
                          <Tag size={10} aria-hidden="true" />
                          {mrpDiscountPct}% OFF
                        </span>
                      )}
                      <ProductImage
                        product={product}
                        isPriority={false}
                        isEager={index < 2}
                      />
                    </div>

                    <div
                      className={`flex flex-1 flex-col p-2.5 sm:p-4 ${
                        useFeaturedCards
                          ? 'sm:justify-center sm:p-5 lg:p-6'
                          : ''
                      }`}
                    >
                      <h2
                        className={`font-playfair font-bold text-white ${
                          useFeaturedCards
                            ? 'line-clamp-2 min-h-9 text-xs leading-[1.15rem] sm:min-h-0 sm:text-xl sm:leading-7'
                            : 'line-clamp-2 min-h-9 text-xs leading-[1.15rem] sm:min-h-10 sm:text-base sm:leading-5'
                        }`}
                      >
                        <Link
                          to={`/physical-gold/product/${product.id}`}
                          state={{
                            categoryId: product.categoryId,
                            categoryName: product.categoryName,
                          }}
                          onClick={(event) => event.stopPropagation()}
                          className="text-inherit no-underline hover:text-[#F5D36C] focus:outline-none focus-visible:underline"
                        >
                          {product.name}
                        </Link>
                      </h2>

                      {useFeaturedCards && product.description && (
                        <p className="mt-2 hidden line-clamp-3 text-sm leading-6 text-white/65 sm:block">
                          {product.description}
                        </p>
                      )}

                      {displayPurity ||
                      (displayWeight != null && displayWeight > 0) ? (
                        <div className="mt-1.5 flex min-h-[22px] flex-nowrap items-center gap-1 sm:mt-2 sm:min-h-[24px] sm:flex-wrap sm:gap-1.5">
                          {displayPurity && (
                            <span className="min-w-0 truncate rounded-md border border-[#D4AF37]/30 bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] font-semibold text-white/80 whitespace-nowrap sm:text-[11px]">
                              <span className="hidden min-[380px]:inline">
                                Purity:{' '}
                              </span>
                              <span className="min-[380px]:hidden">Pur: </span>
                              <span className="text-[#F5D36C]">
                                {displayPurity}
                              </span>
                            </span>
                          )}
                          {displayWeight != null && displayWeight > 0 && (
                            <span className="min-w-0 truncate rounded-md border border-[#D4AF37]/30 bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] font-semibold text-white/80 whitespace-nowrap sm:text-[11px]">
                              <span className="hidden min-[380px]:inline">
                                Weight:{' '}
                              </span>
                              <span className="min-[380px]:hidden">Wt: </span>
                              <span className="text-[#F5D36C]">
                                {formatWeight(displayWeight)}g
                              </span>
                            </span>
                          )}
                        </div>
                      ) : isVariantPending ? (
                        <div
                          aria-hidden="true"
                          className="mt-1.5 flex min-h-[22px] flex-nowrap items-center gap-1 sm:mt-2 sm:min-h-[24px] sm:flex-wrap sm:gap-1.5"
                        >
                          <span className="h-[22px] w-14 animate-pulse rounded-md border border-[#D4AF37]/20 bg-white/[0.08] sm:h-6 sm:w-20" />
                          <span className="h-[22px] w-14 animate-pulse rounded-md border border-[#D4AF37]/20 bg-white/[0.08] sm:h-6 sm:w-20" />
                        </div>
                      ) : (
                        <div
                          aria-hidden="true"
                          className="mt-1.5 min-h-[22px] sm:mt-2 sm:min-h-[24px]"
                        />
                      )}

                      <div className="relative mt-2 flex min-h-[28px] items-center justify-between gap-1.5 sm:mt-2.5 sm:min-h-[30px]">
                        <div className="flex min-w-0 flex-wrap items-baseline gap-1.5">
                          {isVariantPending && displayPrice <= 0 ? (
                            <span
                              aria-hidden="true"
                              className="h-5 w-16 animate-pulse rounded bg-white/15 sm:h-6 sm:w-20"
                            />
                          ) : (
                            <p
                              className={`font-black text-[#F5D36C] whitespace-nowrap ${
                                useFeaturedCards
                                  ? 'text-sm sm:text-xl'
                                  : 'text-sm sm:text-lg'
                              }`}
                            >
                              {displayPrice > 0
                                ? currency.format(displayPrice)
                                : 'Live Market Rate'}
                            </p>
                          )}

                          {hasMrpDiscount && displayMrp != null && (
                            <span className="text-[11px] font-medium text-white/50 line-through whitespace-nowrap sm:text-xs">
                              {currency.format(displayMrp)}
                            </span>
                          )}
                        </div>

                        {/* Price Breakup Hover Trigger & Popover - Only displayed if discountPercentage > 0 or discountAmount > 0 */}
                        {hasOfferDiscount(breakupCache[product.id]) ? (
                          <div
                            className="relative shrink-0 ml-auto"
                            onMouseEnter={() =>
                              handleMouseEnterBreakup(product)
                            }
                            onMouseLeave={() => setHoveredProductId(null)}
                          >
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                if (hoveredProductId === product.id) {
                                  setHoveredProductId(null);
                                } else {
                                  handleMouseEnterBreakup(product);
                                }
                              }}
                              className="inline-flex min-h-[28px] sm:min-h-[30px] items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-[#F5D36C]/90 hover:text-[#F5D36C] bg-white/[0.08] hover:bg-white/[0.16] border border-[#D4AF37]/35 px-2.5 py-1 rounded-full transition cursor-pointer whitespace-nowrap"
                              title="View Offer"
                            >
                              <Info
                                size={11}
                                className="shrink-0 text-[#F5D36C]"
                                aria-hidden="true"
                              />
                              <span>View Offer</span>
                            </button>

                            {/* Hover / Click Popover Tooltip */}
                            {hoveredProductId === product.id && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 sm:left-auto sm:right-0 sm:translate-x-0 w-64 max-w-[85vw] sm:max-w-none z-50 rounded-xl border border-[#D4AF37]/50 bg-[#1A0B2E]/95 p-3.5 shadow-[0_10px_30px_rgba(0,0,0,0.8)] backdrop-blur-xl text-white transition-all duration-200"
                              >
                                <div className="flex items-center justify-between border-b border-white/15 pb-2 mb-2">
                                  <div className="flex items-center gap-1.5">
                                    <Tag
                                      size={12}
                                      className="text-[#F5D36C]"
                                      aria-hidden="true"
                                    />
                                    <span className="text-[12px] font-bold text-[#F5D36C]">
                                      View Offer
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    aria-label="Close offer details"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setHoveredProductId(null);
                                    }}
                                    className="inline-flex min-h-[24px] min-w-[24px] items-center justify-center cursor-pointer text-white/50 hover:text-white rounded-full p-1"
                                  >
                                    <X size={12} />
                                  </button>
                                </div>

                                {loadingBreakupId === product.id &&
                                !breakupCache[product.id] ? (
                                  <div className="flex flex-col items-center justify-center py-3 text-xs text-white/70 gap-1.5">
                                    <Loader2
                                      size={15}
                                      className="animate-spin text-[#F5D36C]"
                                    />
                                    <span>Fetching breakup...</span>
                                  </div>
                                ) : breakupCache[product.id] ? (
                                  <div className="space-y-1.5 text-[11px]">
                                    <div className="flex justify-between text-white/75">
                                      <span>Base Price:</span>
                                      <span className="font-semibold text-white">
                                        ₹
                                        {Number(
                                          breakupCache[product.id]
                                            .variantPrice || 0,
                                        ).toLocaleString('en-IN', {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                        })}
                                      </span>
                                    </div>
                                    <div className="flex justify-between text-white/75">
                                      <span>Making Charges :</span>
                                      <span className="font-semibold text-white">
                                        ₹
                                        {Number(
                                          breakupCache[product.id]
                                            .makingAmount || 0,
                                        ).toLocaleString('en-IN', {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                        })}
                                      </span>
                                    </div>
                                    {/* <div className="flex justify-between text-white/75">
                                      <span>Handling Charges:</span>
                                      <span className="font-semibold text-white">₹{Number(breakupCache[product.id].handlingAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                    </div> */}
                                    <div className="flex justify-between text-white/75">
                                      <span>
                                        GST (
                                        {breakupCache[product.id]
                                          .gstPercentage || 0}
                                        %):
                                      </span>
                                      <span className="font-semibold text-white">
                                        ₹
                                        {Number(
                                          breakupCache[product.id].gstAmount ||
                                            0,
                                        ).toLocaleString('en-IN', {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                        })}
                                      </span>
                                    </div>
                                    {(Number(
                                      breakupCache[product.id].discountAmount ||
                                        0,
                                    ) > 0 ||
                                      Number(
                                        breakupCache[product.id]
                                          .discountPercentage || 0,
                                      ) > 0) && (
                                      <div className="flex justify-between text-emerald-400">
                                        <span>
                                          Discount{' '}
                                          {Number(
                                            breakupCache[product.id]
                                              .discountPercentage || 0,
                                          ) > 0
                                            ? `(${breakupCache[product.id].discountPercentage}%)`
                                            : ''}
                                          :
                                        </span>
                                        <span className="font-semibold">
                                          -₹
                                          {Number(
                                            breakupCache[product.id]
                                              .discountAmount || 0,
                                          ).toLocaleString('en-IN', {
                                            minimumFractionDigits: 2,
                                            maximumFractionDigits: 2,
                                          })}
                                        </span>
                                      </div>
                                    )}
                                    <div className="flex justify-between border-t border-white/20 pt-1.5 text-[12px] font-bold text-[#F5D36C]">
                                      <span>Final Amount:</span>
                                      <span>
                                        ₹
                                        {(
                                          Number(
                                            breakupCache[product.id]
                                              .finalAmount || displayPrice,
                                          ) -
                                          Number(
                                            breakupCache[product.id]
                                              .handlingFee || 0,
                                          )
                                        ).toLocaleString('en-IN', {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                        })}
                                      </span>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="py-2 text-[11px] text-white/60 text-center">
                                    Price details unavailable
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ) : isBreakupPending ? (
                          <span
                            aria-hidden="true"
                            className="ml-auto h-[28px] w-[74px] shrink-0 animate-pulse rounded-full border border-[#D4AF37]/20 bg-white/[0.08] sm:h-[30px] sm:w-20"
                          />
                        ) : null}
                      </div>

                      <div
                        className={
                          useFeaturedCards ? 'mt-3' : 'mt-auto pt-2.5 sm:pt-3'
                        }
                      >
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            openProduct(product);
                          }}
                          className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#F5D36C] px-2 text-[11px] font-black text-[#2B0A59] shadow-[0_7px_18px_rgba(212,175,55,.18)] transition hover:-translate-y-0.5 hover:brightness-105 active:scale-95 sm:rounded-xl sm:px-3 sm:text-xs ${
                            useFeaturedCards
                              ? 'w-full sm:w-fit sm:min-w-32'
                              : 'w-full'
                          }`}
                        >
                          Buy Now
                          <ArrowRight size={14} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {shouldSliceInitial && (
              <div
                ref={loadMoreSentinelRef}
                className="mt-6 flex justify-center"
              >
                <button
                  type="button"
                  onClick={() => setShowAllProducts(true)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-white/[0.06] px-6 py-2.5 text-xs font-bold text-[#F5D36C] transition hover:border-[#D4AF37] hover:bg-white/[0.12] sm:text-sm"
                >
                  <span>View All Jewellery ({filteredProducts.length})</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
