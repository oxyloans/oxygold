export const ELIGIBILITY_MODE_LABELS: Record<string, string> = {
  SINGLE_ORDER: 'Single Order',
  CUMULATIVE: 'Cumulative',
};

export const ELIGIBILITY_STATUS_LABELS: Record<string, string> = {
  QUALIFYING: 'Qualified',
  ALREADY_QUALIFIED: 'Already Qualified',
  MINIMUM_WEIGHT_PENDING: 'Minimum Weight Pending',
  COUNTED_TOWARDS_QUALIFICATION: 'Counted Towards Qualification',
  NON_QUALIFYING: 'Not Qualified',
  WEIGHT_VERIFIED: 'Weight Verified',
};

export function formatEligibilityMode(mode?: string | null): string {
  const normalized = String(mode ?? '').trim().toUpperCase();
  return ELIGIBILITY_MODE_LABELS[normalized] ?? formatCodeLabel(normalized, 'Unknown');
}

export function formatEligibilityStatus(status?: string | null): string {
  const normalized = String(status ?? '').trim().toUpperCase();
  return ELIGIBILITY_STATUS_LABELS[normalized] ?? formatCodeLabel(normalized, 'Unknown');
}

function formatCodeLabel(value: string, fallback: string): string {
  if (!value) return fallback;
  return value
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function isQualificationComplete(status?: string | null, entryCode?: string | null): boolean {
  const normalized = String(status ?? '').trim().toUpperCase();
  return Boolean(entryCode?.trim()) || ['QUALIFYING', 'ALREADY_QUALIFIED', 'QUALIFIED', 'WEIGHT_VERIFIED'].includes(normalized);
}
