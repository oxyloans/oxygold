import { API_BASE_URL } from "../Config";

const API_SHOPS = `https://meta.oxyloans.com/api/product-service/all-different-gold-rates`;
const API_IBJA = `https://meta.oxyloans.com/api/oxybrick-service/getIbjGoldRates`;

const HARDCODE_FALLBACK_TOKEN =
  "eyJhbGciOiJIUzUxMiJ9.eyJzdWIiOiI4N2ZmMWE2My1jY2MyLTQ4MjQtOGQwMy1mMWEyYmVmODMzYjQiLCJpYXQiOjE3NzA4ODIyNjIsImV4cCI6MTc3MTc0NjI2Mn0.G-tBfedu0p0tsi9XVk6FQLT9xDqmpp4_Zkz0eT-lbad6_1OAXfUrrIMQ3d4vdEtkAbFjSr6GVlPOxvolAuoF0w";

const CACHE_TTL_MS = 30_000;

export type GoldRatesBundle = {
  shops: any[];
  ibja: any;
  shopsOk: boolean;
  ibjaOk: boolean;
  shopsStatus: number;
  ibjaStatus: number;
};

let cachedBundle: GoldRatesBundle | null = null;
let cacheTimestamp = 0;
let inFlightPromise: Promise<GoldRatesBundle> | null = null;

function getAuthToken(): string {
  const s = sessionStorage.getItem("accessToken");
  if (s && s.trim()) return s.trim();

  const l = localStorage.getItem("accessToken");
  if (l && l.trim()) return l.trim();

  const envTok = (import.meta as { env?: Record<string, string> })?.env?.VITE_OXY_ACCESS_TOKEN;
  if (typeof envTok === "string" && envTok.trim()) return envTok.trim();

  return HARDCODE_FALLBACK_TOKEN.trim();
}

async function fetchJsonSafe(url: string, headers: Record<string, string>) {
  const res = await fetch(url, { headers });
  const json = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, json };
}

/**
 * Fetch shop gold rates and IBJA benchmark rates with in-flight deduplication
 * and short-lived caching so ticker and dashboard share a single network round-trip.
 */
export async function fetchGoldRatesBundle(force = false): Promise<GoldRatesBundle> {
  const now = Date.now();
  if (!force && cachedBundle && now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedBundle;
  }
  if (!force && inFlightPromise) {
    return inFlightPromise;
  }

  const token = getAuthToken();
  const authHeaders: Record<string, string> = { Accept: "application/json" };
  if (token) authHeaders.Authorization = `Bearer ${token}`;
  const publicHeaders: Record<string, string> = { Accept: "application/json" };

  inFlightPromise = (async () => {
    const [shopsInitial, ibjaInitial] = await Promise.all([
      fetchJsonSafe(API_SHOPS, authHeaders),
      fetchJsonSafe(API_IBJA, authHeaders),
    ]);

    const [shopsRes, ibjaRes] = await Promise.all([
      shopsInitial.ok ? Promise.resolve(shopsInitial) : fetchJsonSafe(API_SHOPS, publicHeaders),
      ibjaInitial.ok ? Promise.resolve(ibjaInitial) : fetchJsonSafe(API_IBJA, publicHeaders),
    ]);

    const bundle: GoldRatesBundle = {
      shops: Array.isArray(shopsRes.json) ? shopsRes.json : [],
      ibja: ibjaRes.json,
      shopsOk: shopsRes.ok,
      ibjaOk: ibjaRes.ok,
      shopsStatus: shopsRes.status,
      ibjaStatus: ibjaRes.status,
    };

    if (shopsRes.ok || ibjaRes.ok) {
      cachedBundle = bundle;
      cacheTimestamp = Date.now();
    }

    return bundle;
  })().finally(() => {
    inFlightPromise = null;
  });

  return inFlightPromise;
}
