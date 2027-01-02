import axios from 'axios';
import { trackEvent, isAnalyticsEnabled } from './ga4';

let fetchPatched = false;
let axiosPatched = false;

const IGNORED_HOST_PATTERNS = [
  'googletagmanager.com',
  'google-analytics.com',
  'analytics.google.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
];

function shouldIgnoreUrl(urlStr: string): boolean {
  return IGNORED_HOST_PATTERNS.some((host) => urlStr.includes(host));
}

function extractEndpoint(input: RequestInfo | URL): string {
  try {
    const raw =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const parsed = new URL(raw, window.location.origin);
    // Only report a stable operation label; never send endpoint parameters, IDs or query strings.
    const segments = parsed.pathname.split('/').filter(Boolean);
    const safeOperations = /^(?:createOrder|viewOrder|user|auth|login|logout|register|cart|order|orders|payment|products|categories|campaigns|verifyPan|profile|wallet|coupon|coupons|invoice|search)$/i;
    return '/' + (segments.filter(s => safeOperations.test(s)).join('/') || 'other');
  } catch {
    return 'unknown_endpoint';
  }
}

/**
 * Installs a lightweight fetch wrapper once to monitor API success & failure metrics
 * without reading or logging request bodies, headers, or auth tokens.
 */
export function installApiTracker(): void {
  if (typeof window === 'undefined' || fetchPatched || typeof window.fetch !== 'function') {
    return;
  }
  fetchPatched = true;
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (!isAnalyticsEnabled() || shouldIgnoreUrl(rawUrl)) {
      return originalFetch(input, init);
    }

    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const endpoint = extractEndpoint(input);
    const start = performance.now();

    try {
      const response = await originalFetch(input, init);
      const durationMs = Math.round(performance.now() - start);

      if (response.ok) {
        // Track mutations and core API calls; skip noisy polling if needed
        if (method !== 'GET' || durationMs > 1500) {
          trackEvent('api_request_success', {
            endpoint,
            method,
            status_code: response.status,
            duration_ms: durationMs,
          });
        }
      } else {
        trackEvent('api_request_error', {
          endpoint,
          method,
          status_code: response.status,
          duration_ms: durationMs,
        });
      }

      return response;
    } catch (error: unknown) {
      const durationMs = Math.round(performance.now() - start);
      const message = error instanceof Error ? error.message : 'Network error';
      trackEvent('api_request_error', {
        endpoint,
        method,
        status_code: 0,
        duration_ms: durationMs,
        error_message: message,
      });
      throw error;
    }
  };
}

/**
 * Installs Axios request/response interceptors once so axios-based modules
 * (e.g. AI image/video/voice) also report api_request_success & api_request_error.
 */
export function installAxiosTracker(): void {
  if (typeof window === 'undefined' || axiosPatched) return;
  axiosPatched = true;

  axios.interceptors.request.use((config) => {
    (config as any).__gaStartTime = performance.now();
    return config;
  });

  axios.interceptors.response.use(
    (response) => {
      try {
        const url = response.config?.url || '';
        if (isAnalyticsEnabled() && !shouldIgnoreUrl(url)) {
          const method = (response.config?.method || 'GET').toUpperCase();
          const start = (response.config as any).__gaStartTime;
          const durationMs = typeof start === 'number' ? Math.round(performance.now() - start) : undefined;
          if (method !== 'GET' || (durationMs !== undefined && durationMs > 1500)) {
            trackEvent('api_request_success', {
              endpoint: extractEndpoint(url),
              method,
              status_code: response.status,
              duration_ms: durationMs,
            });
          }
        }
      } catch {
        // Ignore analytics errors
      }
      return response;
    },
    (error) => {
      try {
        const url = error?.config?.url || '';
        if (isAnalyticsEnabled() && !shouldIgnoreUrl(url)) {
          const method = (error?.config?.method || 'GET').toUpperCase();
          const start = error?.config?.__gaStartTime;
          const durationMs = typeof start === 'number' ? Math.round(performance.now() - start) : undefined;
          trackEvent('api_request_error', {
            endpoint: extractEndpoint(url),
            method,
            status_code: error?.response?.status || 0,
            duration_ms: durationMs,
            error_message: error?.message || 'Axios request error',
          });
        }
      } catch {
        // Ignore analytics errors
      }
      return Promise.reject(error);
    }
  );
}
