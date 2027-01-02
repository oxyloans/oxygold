import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { initGA4, trackEvent, trackPageView, sanitizePath, captureUtmParams, setAnalyticsConsent, resetLastPagePath, hasAnalyticsConsent } from './ga4';
import { installApiTracker, installAxiosTracker } from './apiTracker';
import { analytics } from './appEvents';

const ROUTE_NAME_MAP: Array<{ match: RegExp; name: string }> = [
  { match: /^\/$/, name: 'OxyGold AI Home' },
  { match: /^\/oxygold-ai\/?$/, name: 'OxyGold Landing' },
  { match: /^\/login\/?$/, name: 'Login' },
  { match: /^\/register\/?$/, name: 'Register' },
  { match: /^\/hiddenlogin\/?$/, name: 'Hidden Login' },
  { match: /^\/buy-gold\/?$/, name: 'Buy Digital Gold' },
  { match: /^\/sell-gold\/?$/, name: 'Sell Digital Gold' },
  { match: /^\/review-order\/?$/, name: 'Review Digital Gold Order' },
  { match: /^\/order-summary\/?$/, name: 'Digital Gold Order Summary' },
  { match: /^\/payment-method\/?$/, name: 'Digital Gold Payment Method' },
  { match: /^\/payment-processing\/?$/, name: 'Digital Gold Payment Processing' },
  { match: /^\/payment-success\/?$/, name: 'Digital Gold Payment Status' },
  { match: /^\/payment-details\/?$/, name: 'Digital Gold Payment Details' },
  { match: /^\/sell-summary\/?$/, name: 'Digital Gold Sell Summary' },
  { match: /^\/sell-processing\/?$/, name: 'Digital Gold Sell Processing' },
  { match: /^\/sell-success\/?$/, name: 'Digital Gold Sell Status' },
  { match: /^\/bank-account\/?$/, name: 'Bank Account Management' },
  { match: /^\/portfolio\/?$/, name: 'Digital Gold Portfolio' },
  { match: /^\/select-gold\/?$/, name: 'Gold Selection' },
  { match: /^\/how-it-works\/?$/, name: 'How It Works' },
  { match: /^\/faq\/?$/, name: 'FAQ' },
  { match: /^\/about\/?$/, name: 'About Us' },
  { match: /^\/contact\/?$/, name: 'Contact Us' },
  { match: /^\/gold-insights\/?$/, name: 'Gold Insights' },
  { match: /^\/certificates\/?$/, name: 'Certificates' },
  { match: /^\/bis-certificate\/?$/, name: 'BIS Certificate' },
  { match: /^\/lease-gold\/?$/, name: 'Lease Gold Landing' },
  { match: /^\/sell-your-old-gold\/?$/, name: 'Sell Your Old Gold' },
  { match: /^\/buy5gmsget5gms\/?$/, name: 'Silver Reward Campaign' },
  { match: /^\/imageCreation\/?$/, name: 'AI Image Creation' },
  { match: /^\/videoCreation\/?$/, name: 'AI Video Creation' },
  { match: /^\/voiceAssistant/, name: 'AI Voice Assistant' },
  { match: /^\/physical-gold\/?$/, name: 'Physical Gold Storefront' },
  { match: /^\/physical-gold\/category\//, name: 'Physical Gold Category' },
  { match: /^\/physical-gold\/product\//, name: 'Physical Gold Product Details' },
  { match: /^\/physical-gold\/cart\/?$/, name: 'Physical Gold Cart' },
  { match: /^\/physical-gold\/wishlist\/?$/, name: 'Physical Gold Wishlist' },
  { match: /^\/physical-gold\/profile\/?$/, name: 'Physical Gold Profile & Orders' },
  { match: /^\/physical-gold\/payment-status\/?$/, name: 'Physical Gold Payment Status' },
  { match: /^\/physical-gold\/campaigns/, name: 'Physical Gold Campaign' },
  { match: /^\/physical-gold\/privacy-policy\/?$/, name: 'Privacy Policy' },
  { match: /^\/physical-gold\/terms-conditions\/?$/, name: 'Terms & Conditions' },
  { match: /^\/physical-gold\/shipping-policy\/?$/, name: 'Shipping Policy' },
  { match: /^\/physical-gold\/return-refund/, name: 'Return & Refund Policy' },
  { match: /^\/physical-gold\/cancellation-policy\/?$/, name: 'Cancellation Policy' },
  { match: /^\/physical-gold\/cookie-policy\/?$/, name: 'Cookie Policy' },
  { match: /^\/physical-gold\/faq\/?$/, name: 'Physical Gold FAQ' },
  { match: /^\/admin/, name: 'Admin Portal' },
  { match: /^\/campaign-admin/, name: 'Campaign Admin Portal' },
  { match: /^\/partner-admin/, name: 'Partner Admin Portal' },
  { match: /^\/partner/, name: 'Partner Portal' },
  { match: /^\/delivery-boy/, name: 'Delivery Boy Portal' },
];

function resolvePageName(pathname: string): string {
  const found = ROUTE_NAME_MAP.find((entry) => entry.match.test(pathname));
  return found ? found.name : 'Other page';
}

function getNavigationLoadTimeMs(): number | undefined {
  try {
    const entries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (entries && entries.length > 0 && entries[0].loadEventEnd > 0) {
      return Math.round(entries[0].loadEventEnd - entries[0].startTime);
    }
  } catch {
    // Ignore
  }
  return undefined;
}

function getElementLabel(el: HTMLElement): string {
  const explicit =
    el.getAttribute('data-ga-label') ||
    el.tagName.toLowerCase() ||
    '';
  return explicit.replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function AnalyticsProvider() {
  const location = useLocation();
  const [consent, setConsent] = useState(() => {
    try { return localStorage.getItem('oxygold_analytics_consent'); } catch { return null; }
  });
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [initialSearch] = useState(() => location.search);
  const chooseConsent = (granted: boolean) => {
    setAnalyticsConsent(granted);
    setConsent(granted ? 'granted' : 'denied');
    setPreferencesOpen(false);
    if (granted) {
      captureUtmParams(initialSearch);
      resetLastPagePath();
    }
  };
  const prevPathRef = useRef<string>('');
  const pageStartTimeRef = useRef<number>(Date.now());
  const isFirstPageRef = useRef<boolean>(true);
  const scrollMilestonesRef = useRef<Set<number>>(new Set());

  // Initialize GA4 & API trackers once
  useEffect(() => {
    initGA4();
    installApiTracker();
    installAxiosTracker();
  }, []);

  // Track SPA page views, UTM attribution, navigation source, engagement time, and exit page
  useEffect(() => {
    if (!hasAnalyticsConsent()) return;
    const currentPath = sanitizePath(`${location.pathname}${location.search}`);
    const pageName = resolvePageName(location.pathname);

    const { params: utmParams, isNewCapture } = captureUtmParams(location.search);
    if (isNewCapture) {
      trackEvent('utm_campaign_landing', {
        landing_page: currentPath,
        page_name: pageName,
        ...utmParams,
      });
    }

    // Flush engagement time for the previous route
    if (prevPathRef.current && prevPathRef.current !== currentPath) {
      const engagedMs = Date.now() - pageStartTimeRef.current;
      if (engagedMs >= 1000) {
        trackEvent('route_engagement', {
          engagement_time_msec: engagedMs,
          page_path: prevPathRef.current,
          page_name: resolvePageName(prevPathRef.current.split('?')[0]),
        });
      }
    }

    const navSource = prevPathRef.current
      ? prevPathRef.current
      : document.referrer
        ? document.referrer
        : 'direct';

    const loadTimeMs = isFirstPageRef.current ? getNavigationLoadTimeMs() : undefined;
    isFirstPageRef.current = false;

    // Reset per-page scroll milestones & start timer
    scrollMilestonesRef.current = new Set();
    pageStartTimeRef.current = Date.now();
    prevPathRef.current = currentPath;

    // Slight defer so route component can update document.title
    const timer = window.setTimeout(() => {
      trackPageView({
        pagePath: currentPath,
        pageName,
        pageTitle: document.title || pageName,
        navigationSource: navSource,
        loadTimeMs,
      });
    }, 50);

    return () => window.clearTimeout(timer);
  }, [location.pathname, location.search, consent]);

  // Scroll depth (25%, 50%, 75%, 90%)
  useEffect(() => {
    const thresholds = [25, 50, 75, 90];
    let ticking = false;

    const handleScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
        const docHeight =
          document.documentElement.scrollHeight - document.documentElement.clientHeight;
        if (docHeight <= 0) return;
        const percent = Math.round((window.scrollY / docHeight) * 100);

        for (const threshold of thresholds) {
          if (percent >= threshold && !scrollMilestonesRef.current.has(threshold)) {
            scrollMilestonesRef.current.add(threshold);
            trackEvent('scroll_depth', {
              percent_scrolled: threshold,
              page_path: sanitizePath(window.location.pathname),
              page_name: resolvePageName(window.location.pathname),
            });
          }
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [location.pathname]);

  // Exit page & session engagement on tab hide / unload
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        const engagedMs = Date.now() - pageStartTimeRef.current;
        const currentPath = sanitizePath(`${window.location.pathname}${window.location.search}`);
        trackEvent('route_engagement', {
          engagement_time_msec: Math.max(engagedMs, 0),
          exit_page: currentPath,
          page_name: resolvePageName(window.location.pathname),
        });
      } else if (document.visibilityState === 'visible') {
        pageStartTimeRef.current = Date.now();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Global delegated UI interaction tracking (links, buttons, menus, tabs, dropdowns, file uploads)
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      // 1. Tab clicks
      const tabEl = target.closest('[role="tab"]') as HTMLElement | null;
      if (tabEl) {
        const label = getElementLabel(tabEl);
        const tabGroup =
          tabEl.closest('[role="tablist"]')?.getAttribute('aria-label') ||
          window.location.pathname;
        if (label) analytics.trackTabSelect(tabGroup, label);
        return;
      }

      // 2. Link clicks (internal, outbound, navigation menu, file downloads)
      const anchor = target.closest('a') as HTMLAnchorElement | null;
      if (anchor) {
        const href = anchor.getAttribute('href') || '';
        const label = getElementLabel(anchor) || href;
        const isNav = Boolean(anchor.closest('nav, header'));

        if (anchor.hasAttribute('download') || /\.(pdf|csv|xlsx?|zip|docx?)(\?|$)/i.test(href)) {
          const ext = href.split('.').pop()?.split('?')[0] || 'file';
          analytics.trackFileDownload(label, ext, window.location.pathname);
          return;
        }

        if (isNav) {
          analytics.trackMenuClick(label, href);
        }

        const isExternal =
          /^https?:\/\//i.test(href) && !href.startsWith(window.location.origin);
        if (href) {
          analytics.trackLinkClick(label, href, isExternal);
        }
        return;
      }

      // 3. Button clicks (skip input controls)
      const button = target.closest('button, [role="button"]') as HTMLElement | null;
      if (button) {
        const customEvent = button.getAttribute('data-ga-event');
        const label = getElementLabel(button);
        const section =
          button.getAttribute('data-ga-section') ||
          button.closest('section, nav, header, footer, form')?.tagName.toLowerCase() ||
          window.location.pathname;

        if (customEvent) {
          trackEvent(customEvent, { button_label: label, section });
        } else if (button.closest('nav')) {
          if (label) analytics.trackMenuClick(label, window.location.pathname);
        } else if (label) {
          analytics.trackButtonClick(label, section);
        }
      }
    };

    const handleChange = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      if (target instanceof HTMLSelectElement) {
        const name =
          target.getAttribute('data-ga-label') ||
          target.getAttribute('aria-label') ||
          target.name ||
          target.id ||
          'select';
        if (target.hasAttribute('data-ga-label')) analytics.trackDropdownSelect(name, 'selected');
      } else if (target instanceof HTMLInputElement && target.type === 'file' && target.files?.length) {
        const file = target.files[0];
        analytics.trackFileUpload(
          'upload',
          file.type || 'unknown',
          window.location.pathname
        );
      }
    };

    document.addEventListener('click', handleClick, { capture: true, passive: true });
    document.addEventListener('change', handleChange, { capture: true, passive: true });
    return () => {
      document.removeEventListener('click', handleClick, { capture: true });
      document.removeEventListener('change', handleChange, { capture: true });
    };
  }, []);

  // Global JavaScript error & unhandled promise rejection tracking
  useEffect(() => {
    const handleWindowError = (event: ErrorEvent) => {
      analytics.trackError(
        event.message || 'Unhandled window error',
        false,
        `${event.filename || 'unknown'}:${event.lineno || 0}`
      );
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason =
        event.reason instanceof Error
          ? event.reason.message
          : typeof event.reason === 'string'
            ? event.reason
            : 'Unhandled promise rejection';
      analytics.trackError(reason, false, 'unhandledrejection');
    };

    window.addEventListener('error', handleWindowError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => {
      window.removeEventListener('error', handleWindowError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  const staffRoute = /^\/(admin|physical-gold-admin|campaign-admin|partner-admin|partner|delivery-boy)(\/|$)/i.test(location.pathname);
  if (staffRoute || !import.meta.env.VITE_GA_MEASUREMENT_ID) return null;
  return <>
    {(!consent || preferencesOpen) ? (
      <aside role="region" aria-label="Analytics preferences" className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-[9999] rounded-xl border border-stone-200 bg-white p-4 text-stone-800 shadow-lg">
        <p className="text-sm font-semibold">Analytics cookies</p>
        <p className="mt-1 text-sm">Help improve OxyGold by allowing optional Google Analytics measurement. You can decline and shop normally.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="rounded-md bg-stone-900 px-3 py-2 text-sm font-semibold text-white" onClick={() => chooseConsent(true)}>Allow analytics</button>
          <button type="button" className="rounded-md border border-stone-300 px-3 py-2 text-sm font-semibold" onClick={() => chooseConsent(false)}>Decline</button>
        </div>
      </aside>
    ) : null}
  </>;
}
