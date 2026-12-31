import { useCallback, useEffect, useRef } from 'react';
import { trackEvent, type AnalyticsParams } from './ga4';
import { analytics } from './appEvents';

/**
 * Reusable hook for tracking custom events, modals, forms, tabs, and dropdowns
 */
export function useAnalytics() {
  const track = useCallback((eventName: string, params?: AnalyticsParams) => {
    trackEvent(eventName, params);
  }, []);

  return {
    track,
    ...analytics,
  };
}

/**
 * Automatically tracks modal open/close transitions
 */
export function useModalTracking(modalName: string, isOpen: boolean) {
  const prevOpenRef = useRef<boolean>(false);

  useEffect(() => {
    if (isOpen && !prevOpenRef.current) {
      analytics.trackModal('open', modalName);
    } else if (!isOpen && prevOpenRef.current) {
      analytics.trackModal('close', modalName);
    }
    prevOpenRef.current = isOpen;
  }, [isOpen, modalName]);
}

/**
 * Helper hook for form submission and validation error tracking
 */
export function useFormTracking(formName: string) {
  const trackSubmit = useCallback(
    (status: 'success' | 'failure', extra?: Record<string, unknown>) => {
      analytics.trackFormSubmit(formName, status, extra);
    },
    [formName]
  );

  const trackValidationError = useCallback(
    (fieldName: string, message?: string) => {
      analytics.trackFormValidationError(formName, fieldName, message);
    },
    [formName]
  );

  return { trackSubmit, trackValidationError };
}
