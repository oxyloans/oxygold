import { Badge, type BadgeProps } from './ui/badge';
import { Button } from './ui/button';

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatCurrency(
  value?: number | null,
  currency = 'INR',
): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatWeight(grams?: number | null): string {
  if (grams == null || !Number.isFinite(grams)) return '—';
  return `${grams} g`;
}

function statusVariant(status?: string | null): BadgeProps['variant'] {
  const s = String(status ?? '').toUpperCase();
  if (
    [
      'ACTIVE',
      'QUALIFIED',
      'COMPLETED',
      'ANNOUNCED',
      'DELIVERED',
      'COLLECTED',
      'PICKED_UP',
      'PAID',
      'PUBLISHED',
    ].includes(s)
  ) {
    return 'success';
  }
  if (['CANCELLED', 'CANCELED', 'INELIGIBLE', 'BLOCKED', 'FAILED'].includes(s)) {
    return 'destructive';
  }
  if (
    [
      'IN_PROGRESS',
      'DRAWING',
      'SELECTED',
      'DISPATCHED',
      'PACKED',
      'READY_FOR_PICKUP',
      'PENDING_PAYMENT',
    ].includes(s)
  ) {
    return 'warning';
  }
  return 'secondary';
}

export function StatusBadge({ status }: { status?: string | null }) {
  const label = status || 'UNKNOWN';
  return (
    <Badge variant={statusVariant(label)}>{label.replace(/_/g, ' ')}</Badge>
  );
}

export function PaginationBar({
  page,
  totalPages,
  totalElements,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalElements: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalPages <= 1 && totalElements === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ede8f5] px-5 py-3.5">
      <span className="text-xs text-[#635a73]">
        Page <strong className="text-[#231b37]">{page + 1}</strong> of{' '}
        <strong className="text-[#231b37]">{Math.max(1, totalPages)}</strong> (
        {totalElements} total)
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page + 1 >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
