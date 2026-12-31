/**
 * Centralized Google Analytics 4 (GA4) Service
 *
 * - Reads Measurement ID strictly from `import.meta.env.VITE_GA_MEASUREMENT_ID`
 * - Initializes only in production (or when VITE_GA_DEBUG === 'true')
 * - Prevents duplicate initialization and duplicate rapid events
 * - Scrubs all PII (phone numbers, emails, tokens, passwords, names, addresses)
 * - Respects cookie consent (`analytics_consent`) and Do Not Track (`navigator.doNotTrack`)
 * - Never throws errors into the application
 */

export type AnalyticsParams = Record<string, unknown>;

export interface EcommerceItem {
  item_id: string;
  item_name: string;
  item_category?: string;
  item_category2?: string;
  item_variant?: string;
  price?: number;
  quantity?: number;
  currency?: string;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __oxygoldGaInitialized?: boolean;
  }
}

const MEASUREMENT_ID = (import.meta.env.VITE_GA_MEASUREMENT_ID || '').trim();
const IS_PROD = import.meta.env.PROD;
const IS_DEBUG = (import.meta.env.VITE_GA_DEBUG || '').trim().toLowerCase() === 'true';

const CONSENT_STORAGE_KEY = 'oxygold_analytics_consent';
const ANON_ID_STORAGE_KEY = 'oxygold_anon_id';
const ENTRY_PAGE_SESSION_KEY = 'oxygold_entry_page';
const UTM_SESSION_KEY = 'oxygold_utm_params';
const DEDUPE_WINDOW_MS = 500;

export interface UtmParams {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  utm_id?: string;
  gclid?: string;
  fbclid?: string;
  ref?: string;
}

const UTM_KEYS: Array<keyof UtmParams> = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'gclid',
  'fbclid',
  'ref',
];

const SENSITIVE_KEY_PATTERN =
  /password|passwd|pwd|mobile|phone|tel|email|mail|name|first_?name|last_?name|full_?name|address|street|pincode|zip|token|access_?token|refresh_?token|jwt|secret|otp|pin|pan|aadhaar|aadhar|upi|account_?number|ifsc|cvv|card/i;

const EMAIL_VALUE_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_VALUE_REGEX = /(?:\+?\d[\d\s-]{8,14}\d)/g;
const JWT_VALUE_REGEX = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;

let scriptLoaded = false;
let isInitialized = false;
let lastPagePath = '';
const recentEvents = new Map<string, number>();

export function isAnalyticsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (!MEASUREMENT_ID) return false;
  if (!IS_PROD && !IS_DEBUG) return false;
  return hasAnalyticsConsent();
}

export function hasAnalyticsConsent(): boolean {
  try {
    if (typeof navigator !== 'undefined' && navigator.doNotTrack === '1') {
      return false;
    }
    const stored = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (stored === 'denied' || stored === 'false') {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

export function setAnalyticsConsent(granted: boolean): void {
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, granted ? 'granted' : 'denied');
    if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
      window.gtag('consent', 'update', {
        analytics_storage: granted ? 'granted' : 'denied',
      });
    }
    if (granted && !isInitialized) {
      initGA4();
    }
  } catch {
    // Ignore storage/analytics errors
  }
}

function sanitizeString(value: string): string {
  return value
    .replace(JWT_VALUE_REGEX, '[REDACTED_TOKEN]')
    .replace(EMAIL_VALUE_REGEX, '[REDACTED_EMAIL]')
    .replace(PHONE_VALUE_REGEX, '[REDACTED_PHONE]')
    .slice(0, 150);
}

export function sanitizeParams(
  params?: AnalyticsParams,
  depth = 0
): Record<string, unknown> {
  if (!params || typeof params !== 'object' || depth > 4) return {};
  const cleaned: Record<string, unknown> = {};

  for (const [key, rawVal] of Object.entries(params)) {
    if (rawVal === undefined || rawVal === null || rawVal === '') continue;
    if (SENSITIVE_KEY_PATTERN.test(key)) continue;

    if (typeof rawVal === 'string') {
      cleaned[key] = sanitizeString(rawVal);
    } else if (typeof rawVal === 'number' || typeof rawVal === 'boolean') {
      cleaned[key] = rawVal;
    } else if (Array.isArray(rawVal)) {
      cleaned[key] = rawVal.slice(0, 20).map((item) => {
        if (item && typeof item === 'object') {
          return sanitizeParams(item as AnalyticsParams, depth + 1);
        }
        return typeof item === 'string' ? sanitizeString(item) : item;
      });
    } else if (typeof rawVal === 'object') {
      cleaned[key] = sanitizeParams(rawVal as AnalyticsParams, depth + 1);
    }
  }

  return cleaned;
}

export function sanitizePath(rawPath: string): string {
  try {
    const url = new URL(rawPath, window.location.origin);
    const sensitiveParams = ['token', 'access_token', 'otp', 'phone', 'mobile', 'email', 'password'];
    sensitiveParams.forEach((p) => url.searchParams.delete(p));
    return `${url.pathname}${url.search}`;
  } catch {
    return sanitizeString(rawPath);
  }
}

function hashUserId(rawId: string | number): string {
  const input = `oxy_${String(rawId)}_salt`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `u_${(hash >>> 0).toString(16)}`;
}

export function getAnonymousUserId(): string {
  try {
    let anonId = localStorage.getItem(ANON_ID_STORAGE_KEY);
    if (!anonId) {
      anonId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `anon_${crypto.randomUUID()}`
          : `anon_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(ANON_ID_STORAGE_KEY, anonId);
    }
    return anonId;
  } catch {
    return 'anon_session';
  }
}

export function getDeviceCategory(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const width = window.innerWidth;
  if (width < 768) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

export function getTrafficSource(): string {
  try {
    const utm = getStoredUtmParams();
    if (utm.utm_source) return sanitizeString(utm.utm_source);
    if (document.referrer) {
      const refHost = new URL(document.referrer).hostname;
      if (refHost && refHost !== window.location.hostname) {
        return refHost;
      }
    }
    return 'direct';
  } catch {
    return 'direct';
  }
}

export function captureUtmParams(searchStr?: string): { params: UtmParams; isNewCapture: boolean } {
  try {
    const query = new URLSearchParams(searchStr ?? window.location.search);
    const incoming: UtmParams = {};
    for (const key of UTM_KEYS) {
      const val = query.get(key)?.trim();
      if (val) {
        incoming[key] = sanitizeString(val);
      }
    }

    const hasIncoming = Object.keys(incoming).length > 0;
    const existingRaw = sessionStorage.getItem(UTM_SESSION_KEY);
    const existing: UtmParams = existingRaw ? JSON.parse(existingRaw) : {};

    if (hasIncoming) {
      const merged = { ...existing, ...incoming };
      sessionStorage.setItem(UTM_SESSION_KEY, JSON.stringify(merged));
      const changed = JSON.stringify(merged) !== JSON.stringify(existing);
      return { params: merged, isNewCapture: changed };
    }

    return { params: existing, isNewCapture: false };
  } catch {
    return { params: {}, isNewCapture: false };
  }
}

export function getStoredUtmParams(): UtmParams {
  try {
    const raw = sessionStorage.getItem(UTM_SESSION_KEY);
    return raw ? (JSON.parse(raw) as UtmParams) : {};
  } catch {
    return {};
  }
}

export function getOrSetEntryPage(currentPath: string): string {
  try {
    let entry = sessionStorage.getItem(ENTRY_PAGE_SESSION_KEY);
    if (!entry) {
      entry = currentPath;
      sessionStorage.setItem(ENTRY_PAGE_SESSION_KEY, entry);
    }
    return entry;
  } catch {
    return currentPath;
  }
}

function loadGtagScript(): void {
  if (scriptLoaded || typeof document === 'undefined' || !MEASUREMENT_ID) return;
  if (document.querySelector(`script[src*="googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}"]`)) {
    scriptLoaded = true;
    return;
  }
  scriptLoaded = true;
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(MEASUREMENT_ID)}`;
  document.head.appendChild(s);
}

/**
 * Initialize GA4 once. Safe to call multiple times.
 */
export function initGA4(): void {
  try {
    if (typeof window === 'undefined') return;
    if (isInitialized || window.__oxygoldGaInitialized) return;
    if (!isAnalyticsEnabled()) return;

    isInitialized = true;
    window.__oxygoldGaInitialized = true;

    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function gtag() {
        // gtag.js requires the Arguments object, not a rest-parameter Array
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer?.push(arguments);
      };
    }

    window.gtag('consent', 'default', {
      analytics_storage: hasAnalyticsConsent() ? 'granted' : 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });

    window.gtag('js', new Date());
    window.gtag('config', MEASUREMENT_ID, {
      send_page_view: false,
      anonymize_ip: true,
      debug_mode: IS_DEBUG || undefined,
      user_id: getAnonymousUserId(),
    });

    // Defer external script fetch until first user interaction or browser idle
    const triggerLoad = () => loadGtagScript();
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) => {
      window.addEventListener(ev, triggerLoad, { once: true, passive: true });
    });
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(triggerLoad, { timeout: 5000 });
    } else {
      window.setTimeout(triggerLoad, 4000);
    }
  } catch {
    // Never break app on analytics failure
  }
}

/**
 * Set anonymized user ID after login or clear on logout
 */
export function setAnalyticsUserId(rawUserId: string | number | null): void {
  try {
    if (!isAnalyticsEnabled() || typeof window.gtag !== 'function') return;
    const anonId = rawUserId ? hashUserId(rawUserId) : getAnonymousUserId();
    window.gtag('config', MEASUREMENT_ID, {
      send_page_view: false,
      user_id: anonId,
    });
  } catch {
    // Ignore
  }
}

function isDuplicateEvent(eventName: string, signature: string): boolean {
  const now = Date.now();
  const key = `${eventName}:${signature}`;
  const prev = recentEvents.get(key);
  if (prev && now - prev < DEDUPE_WINDOW_MS) {
    return true;
  }
  recentEvents.set(key, now);
  if (recentEvents.size > 100) {
    for (const [k, ts] of recentEvents.entries()) {
      if (now - ts > DEDUPE_WINDOW_MS * 2) {
        recentEvents.delete(k);
      }
    }
  }
  return false;
}

/**
 * Core event tracking method with PII scrubbing and deduplication
 */
export function trackEvent(eventName: string, params?: AnalyticsParams): void {
  try {
    if (!isAnalyticsEnabled()) return;
    if (!isInitialized) initGA4();
    if (typeof window.gtag !== 'function') return;

    const cleanParams = sanitizeParams(params);
    const sig = JSON.stringify(cleanParams);
    if (isDuplicateEvent(eventName, sig)) return;

    if (IS_DEBUG) {
      cleanParams.debug_mode = true;
    }

    window.gtag('event', eventName, cleanParams);
  } catch {
    // Never break application
  }
}

/**
 * Track SPA page_view with performance & navigation metadata
 */
export function trackPageView(details: {
  pagePath: string;
  pageName: string;
  pageTitle: string;
  navigationSource: string;
  loadTimeMs?: number;
}): void {
  try {
    const cleanPath = sanitizePath(details.pagePath);
    if (cleanPath === lastPagePath) return;
    lastPagePath = cleanPath;

    const entryPage = getOrSetEntryPage(cleanPath);
    const utm = getStoredUtmParams();
    trackEvent('page_view', {
      page_path: cleanPath,
      page_location: `${window.location.origin}${cleanPath}`,
      page_title: sanitizeString(details.pageTitle),
      page_name: details.pageName,
      navigation_source: sanitizeString(details.navigationSource),
      entry_page: entryPage,
      page_load_time_ms: details.loadTimeMs,
      device_category: getDeviceCategory(),
      traffic_source: getTrafficSource(),
      ...utm,
    });
  } catch {
    // Ignore
  }
}

export function resetLastPagePath(): void {
  lastPagePath = '';
}
