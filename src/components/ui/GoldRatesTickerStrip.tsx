import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchGoldRatesBundle } from "../../services/goldRatesService";

type ShopRate = {
  id?: string;
  companyName: string;
  rate22kt: number | string | null;
  rate24kt: number | string | null;
  silverprice?: number | string | null;
  silverprice1g?: number | string | null;
};

type Props = {
  fixed?: boolean;
  top?: number;
  height?: number;
  speedSeconds?: number;
  maxShops?: number;
};

const safeNum = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n =
    typeof v === "number" ? v : Number(String(v).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

const formatINR = (v: number | null, maxDecimals = 0): string => {
  if (v === null || v === undefined || !Number.isFinite(v)) return "--";
  try {
    return new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: maxDecimals,
    }).format(maxDecimals === 0 ? Math.round(v) : v);
  } catch {
    return String(maxDecimals === 0 ? Math.round(v) : v);
  }
};

const extractIbjaLatest = (raw: any) => {
  if (!raw) return null;
  if (Array.isArray(raw)) return raw.length ? raw[raw.length - 1] : null;
  if (Array.isArray(raw.data))
    return raw.data.length ? raw.data[raw.data.length - 1] : null;
  if (Array.isArray(raw.result))
    return raw.result.length ? raw.result[raw.result.length - 1] : null;
  if (typeof raw === "object") return raw;
  return null;
};

const findIbjaRates = (
  raw: any,
): { r24: number | null; r22: number | null } => {
  const latest = extractIbjaLatest(raw);

  const r24 =
    safeNum(latest?.purity999) ??
    safeNum(latest?.gold24k) ??
    safeNum(latest?.rate24kt) ??
    safeNum(latest?.rate_24) ??
    safeNum(latest?.goldRate24);

  const r22 =
    safeNum(latest?.purity916) ??
    safeNum(latest?.gold22k) ??
    safeNum(latest?.rate22kt) ??
    safeNum(latest?.rate_22) ??
    safeNum(latest?.goldRate22);

  if (r24 !== null || r22 !== null) return { r24, r22 };

  const c24: number[] = [];
  const c22: number[] = [];

  const walk = (obj: any) => {
    if (!obj) return;
    if (Array.isArray(obj)) return obj.forEach(walk);
    if (typeof obj !== "object") return;

    for (const [k, v] of Object.entries(obj)) {
      const key = String(k).toLowerCase();
      const num = safeNum(v);

      if (num !== null) {
        if (
          key.includes("purity999") ||
          key.includes("999") ||
          key.includes("24k") ||
          key.includes("24kt") ||
          key.includes("rate24") ||
          key.includes("gold24")
        ) {
          c24.push(num);
        }

        if (
          key.includes("purity916") ||
          key.includes("916") ||
          key.includes("22k") ||
          key.includes("22kt") ||
          key.includes("rate22") ||
          key.includes("gold22")
        ) {
          c22.push(num);
        }
      }

      if (typeof v === "object") walk(v);
    }
  };

  walk(raw);
  return {
    r24: c24.length ? Math.max(...c24) : null,
    r22: c22.length ? Math.max(...c22) : null,
  };
};

export default function GoldRatesTickerStrip({
  fixed = true,
  top = 72,
  height = 40,
  speedSeconds = 65,
  maxShops = 6,
}: Props) {
  const [loading, setLoading] = useState(true);

  const [oxyRates, setOxyRates] = useState<{
    rate24g: number | null;
    rate22g: number | null;
    silver1g: number | null;
  }>({
    rate24g: null,
    rate22g: null,
    silver1g: null,
  });

  const [tickerItems, setTickerItems] = useState<string[]>([]);

  const loadRates = useCallback(async (force = false) => {
    try {
      const bundle = await fetchGoldRatesBundle(force);
      const shopsArr: ShopRate[] = Array.isArray(bundle.shops)
        ? bundle.shops
        : [];

      const oxy =
        shopsArr.find((s) =>
          String(s?.companyName || "")
            .toUpperCase()
            .includes("OXYGOLD"),
        ) ||
        shopsArr[0] ||
        null;

      const rate24g = safeNum(oxy?.rate24kt);
      const rate22g = safeNum(oxy?.rate22kt);
      const silverRaw = safeNum(oxy?.silverprice);
      const silver1g =
        safeNum(oxy?.silverprice1g) ??
        (silverRaw !== null
          ? silverRaw > 5000
            ? silverRaw / 1000
            : silverRaw > 500
              ? silverRaw / 10
              : silverRaw
          : null);

      setOxyRates({
        rate24g,
        rate22g,
        silver1g,
      });

      const ibjaFromShops = shopsArr.find(
        (s) =>
          String(s?.companyName || "")
            .trim()
            .toUpperCase() === "IBJA",
      );

      let resolvedIbja = {
        r24: safeNum(ibjaFromShops?.rate24kt),
        r22: safeNum(ibjaFromShops?.rate22kt),
      };

      if (resolvedIbja.r24 === null && resolvedIbja.r22 === null) {
        resolvedIbja = findIbjaRates(bundle.ibja);
      }

      const seen = new Set<string>();
      const list: string[] = [];

      shopsArr
        .filter((s) => {
          const name = String(s?.companyName || "").trim();
          if (!name) return false;
          const upper = name.toUpperCase();
          if (upper.includes("OXYGOLD")) return false;
          if (seen.has(upper)) return false;
          seen.add(upper);
          return true;
        })
        .slice(0, maxShops)
        .forEach((s) => {
          const v24 = safeNum(s.rate24kt);
          const v22 = safeNum(s.rate22kt);
          const parts: string[] = [];
          if (v24 !== null) parts.push(`24K ₹${formatINR(v24)}`);
          if (v22 !== null) parts.push(`22K ₹${formatINR(v22)}`);
          if (parts.length) list.push(`${s.companyName}: ${parts.join(" • ")}`);
        });

      if (
        !ibjaFromShops &&
        (resolvedIbja.r24 !== null || resolvedIbja.r22 !== null)
      ) {
        const ibjaParts: string[] = [];
        if (resolvedIbja.r24 !== null)
          ibjaParts.push(`24K ₹${formatINR(resolvedIbja.r24)}`);
        if (resolvedIbja.r22 !== null)
          ibjaParts.push(`22K ₹${formatINR(resolvedIbja.r22)}`);
        if (ibjaParts.length) list.unshift(`IBJA: ${ibjaParts.join(" • ")}`);
      }

      setTickerItems(list);
    } catch {
      // Keep previously loaded values on transient network errors
    } finally {
      setLoading(false);
    }
  }, [maxShops]);

  useEffect(() => {
    loadRates(false);
    const timer = window.setInterval(() => loadRates(true), 60 * 1000);
    return () => window.clearInterval(timer);
  }, [loadRates]);

  const effectiveHeight = Math.max(height, 40);

  const loopItems = useMemo(() => {
    if (!tickerItems.length) return [];
    return [...tickerItems, ...tickerItems];
  }, [tickerItems]);

  const ratePills = [
    {
      label: "24K",
      labelClass: "text-[#F5D36C]",
      value: formatINR(oxyRates.rate24g),
    },
    {
      label: "22K",
      labelClass: "text-[#F5D36C]",
      value: formatINR(oxyRates.rate22g),
    },
    {
      label: "Silver",
      labelClass: "text-slate-200",
      value: formatINR(oxyRates.silver1g, 2),
    },
  ];

  return (
    <div
      style={{
        position: fixed ? "fixed" : "relative",
        top: fixed ? top : undefined,
        left: 0,
        right: 0,
        zIndex: 55,
        height: effectiveHeight,
        background:
          "linear-gradient(90deg, rgba(212,175,55,0.95) 0%, rgba(245,211,108,0.95) 45%, rgba(212,175,55,0.95) 100%)",
        borderTop: "1px solid rgba(255,255,255,0.10)",
        borderBottom: "1px solid rgba(0,0,0,0.20)",
        color: "#2B0A59",
      }}
      aria-label="OxyGold live gold and silver rates bar"
    >
      <div className="mx-auto flex h-full w-full max-w-8xl items-center justify-between gap-2 px-1.5 min-[380px]:px-2 sm:gap-3 sm:px-4">
        {/* Pinned OXYGOLD.AI Live Rate Pills — stationary display (without scrolling) */}
        <div className="min-w-0 flex-1 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-none md:shrink-0 md:overflow-visible">
          <div className="mx-auto flex w-max items-center gap-1 min-[390px]:gap-1.5 sm:gap-2 md:mx-0">
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              {/* Live Status Badge */}
              <span
                aria-label="Live rates"
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#2B0A59] px-1.5 py-0.5 sm:gap-1.5 sm:px-2.5 shadow-sm"
              >
                <span
                  aria-hidden="true"
                  className="relative flex h-1.5 w-1.5 min-[360px]:h-2 min-[360px]:w-2 sm:h-2.5 sm:w-2.5 items-center justify-center"
                >
                  <span className="og-live-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
                  <span className="og-live-dot relative inline-flex h-1.5 w-1.5 min-[360px]:h-2 min-[360px]:w-2 sm:h-2.5 sm:w-2.5 rounded-full bg-emerald-400" />
                </span>
                <span className="hidden min-[360px]:inline text-[8.5px] min-[390px]:text-[9px] sm:text-[10px] font-extrabold tracking-wider text-white uppercase">
                  LIVE
                </span>
              </span>

              <span className="shrink-0 text-[9.5px] min-[390px]:text-[10px] sm:text-[11px] font-black tracking-tight sm:tracking-wide text-[#2B0A59] uppercase">
                OXYGOLD.AI
              </span>
            </div>

            {loading ? (
              <div className="flex shrink-0 items-center gap-1 min-[390px]:gap-1.5">
                {ratePills.map((pill) => (
                  <span
                    key={pill.label}
                    className="h-5 w-[64px] min-[390px]:w-[72px] sm:w-20 animate-pulse rounded-full bg-[#2B0A59]/20"
                  />
                ))}
              </div>
            ) : (
              <div className="flex shrink-0 items-center gap-1 min-[390px]:gap-1.5">
                {ratePills.map((pill) => (
                  <span
                    key={pill.label}
                    className="inline-flex shrink-0 items-center gap-0.5 sm:gap-1 rounded-full bg-[#2B0A59] px-1.5 py-0.5 min-[390px]:px-2 sm:px-2.5 text-[9.5px] min-[390px]:text-[10.5px] sm:text-xs leading-tight shadow-sm"
                  >
                    <span className={`font-bold ${pill.labelClass}`}>
                      {pill.label}
                    </span>
                    <span className="font-extrabold text-white tabular-nums">
                      ₹{pill.value}
                    </span>
                    <span className="hidden min-[520px]:inline text-[9px] sm:text-[9.5px] font-medium text-white/70">
                      /g
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Subtle divider between stationary OxyGold rates & slow-scrolling market rates */}
        {loopItems.length > 0 && (
          <span
            className="hidden md:block h-4 w-[1px] shrink-0 bg-[#2B0A59]/25"
            aria-hidden="true"
          />
        )}

        {/* Right Side Market Comparison Marquee (slowly scrolling) */}
        {loopItems.length > 0 && (
          <div
            className="hidden md:flex flex-1 min-w-0 items-center overflow-hidden"
            style={{
              WebkitMaskImage:
                "linear-gradient(to right, transparent, black 4%, black 96%, transparent)",
              maskImage:
                "linear-gradient(to right, transparent, black 4%, black 96%, transparent)",
            }}
          >
            <div
              className="og-ticker-track flex items-center gap-4 whitespace-nowrap text-[12px] font-semibold text-[#2B0A59]"
              style={{
                willChange: "transform",
                animation: `ogTickerScroll ${speedSeconds}s linear infinite`,
              }}
            >
              {loopItems.map((item, idx) => (
                <span key={idx} className="inline-flex items-center gap-3.5">
                  <span>{item}</span>
                  <span className="opacity-45 font-bold">|</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes ogTickerScroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        @keyframes ogLivePing {
          0% { transform: scale(0.9); opacity: 0.9; }
          75%, 100% { transform: scale(2.5); opacity: 0; }
        }
        @keyframes ogLiveGlow {
          0%, 100% {
            opacity: 1;
            transform: scale(1.1);
            box-shadow: 0 0 8px #34d399, 0 0 16px rgba(16, 185, 129, 0.85);
          }
          50% {
            opacity: 0.35;
            transform: scale(0.85);
            box-shadow: 0 0 2px #34d399;
          }
        }
        .og-live-ping {
          animation: ogLivePing 1.3s cubic-bezier(0, 0, 0.2, 1) infinite;
        }
        .og-live-dot {
          animation: ogLiveGlow 1.1s ease-in-out infinite;
        }
        .og-ticker-track:hover {
          animation-play-state: paused !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .og-ticker-track, .og-live-ping, .og-live-dot { animation: none !important; }
        }
      `}</style>
    </div>
  );
}
