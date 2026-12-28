import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Loader2,
  Megaphone,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import {
  announceLuckyDrawWinner,
  CampaignRequestError,
  getCampaignDetails,
  getCampaignSummary,
  getLuckyDraw,
  getLuckyDrawResults,
  getPrizeDelivery,
  listCampaignParticipants,
  listCampaignPurchases,
  listCampaigns,
  listPrizeDeliveries,
  notifyToast,
  selectLuckyDrawWinner,
  updateCampaignStatus,
  updatePrizeDeliveryStatus,
} from './campaignApi';
import {
  formatCurrency,
  formatDateTime,
  formatWeight,
} from './CampaignFields';
import { formatEligibilityMode, formatEligibilityStatus } from '../../campaignQualification';
import { CreateCampaign } from './CreateCampaign';
import { DrawPicker, useDrawChoices } from './DrawPicker';
import { EditCampaign } from './EditCampaign';
import { GiftsSection } from './GiftsSection';
import type {
  AdminDashboard,
  AdminPurchaseRow,
  CampaignConfiguration,
  CampaignDetails,
  CampaignStatus,
  CampaignType,
  DrawView,
  ExecuteResult,
  ExecutionStatus,
  LuckyDrawResults,
  LuckyDrawStatus,
  PageResponse,
  ParticipantView,
  PrizeCollectionType,
  PrizeDeliveryAction,
  PrizeDeliveryRecord,
  PrizeDeliveryStatus,
  PrizeDeliveryView,
} from './operations';
import { Badge, type BadgeProps } from './ui/badge';
import { Button } from './ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './ui/card';
import { Input, Select } from './ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';
import type { AdminSectionSlug } from './workflows';

function statusBadgeVariant(status?: string): BadgeProps['variant'] {
  const s = String(status ?? '').toUpperCase();
  if (
    [
      'ACTIVE',
      'QUALIFIED',
      'QUALIFYING',
      'ALREADY_QUALIFIED',
      'WEIGHT_VERIFIED',
      'COMPLETED',
      'ANNOUNCED',
      'DELIVERED',
      'COLLECTED',
      'PICKED_UP',
      'PAID',
    ].includes(s)
  ) {
    return 'success';
  }
  if (['CANCELLED', 'CANCELED', 'INELIGIBLE', 'NON_QUALIFYING', 'BLOCKED', 'FAILED'].includes(s)) {
    return 'destructive';
  }
  if (
    [
      'IN_PROGRESS',
      'MINIMUM_WEIGHT_PENDING',
      'COUNTED_TOWARDS_QUALIFICATION',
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

function StatusBadge({ status }: { status?: string }) {
  if (!status) return null;
  return (
    <Badge variant={statusBadgeVariant(status)}>
      {status.replace(/_/g, ' ')}
    </Badge>
  );
}

function CampaignModeBadge({ mode }: { mode?: string | null }) {
  const normalized = String(mode ?? 'LIVE').trim().toUpperCase();
  const isTest = normalized === 'TEST';
  return (
    <Badge variant={isTest ? 'warning' : 'success'}>
      {isTest ? 'Test' : 'Live'}
    </Badge>
  );
}

function QualificationBadge({ status }: { status?: string | null }) {
  if (!status) return null;
  return (
    <Badge variant={statusBadgeVariant(status)}>
      {formatEligibilityStatus(status)}
    </Badge>
  );
}

function notifyUnhandledError(err: unknown) {
  if (err instanceof CampaignRequestError) return; // already toasted by campaignRequest
  if (err instanceof Error && err.message.trim()) {
    notifyToast(err.message, 'error');
  }
}

function formatBlockingReason(reason: string): string {
  const trimmed = reason.trim();
  if (/^[A-Z0-9_]+$/.test(trimmed)) {
    return trimmed
      .toLowerCase()
      .split('_')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }
  return trimmed;
}

function ShadcnPagination({
  page,
  totalPages,
  totalElements,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalElements?: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalPages <= 1 && (totalElements ?? 0) === 0) return null;
  return (
    <CardFooter>
      <p className="text-xs text-slate-500">
        Page <strong className="text-slate-800">{page + 1}</strong> of{' '}
        <strong className="text-slate-800">{Math.max(1, totalPages)}</strong>
        {typeof totalElements === 'number' && ` · ${totalElements} total`}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft size={14} />
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page + 1 >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight size={14} />
        </Button>
      </div>
    </CardFooter>
  );
}

/* ── Allowed Prize Delivery Actions by Status & Collection Type ── */
function allowedPrizeDeliveryActions(
  status: PrizeDeliveryStatus,
  collectionType: PrizeCollectionType | null,
): PrizeDeliveryAction[] {
  const isDelivery =
    collectionType === 'HOME_DELIVERY' ||
    collectionType === 'NOMINEE_COLLECTION';
  const isPickup = collectionType === 'SELF_PICKUP';

  switch (status) {
    case 'CLAIM_CONFIRMED':
    case 'READY_FOR_PROCESSING':
      return ['PACK'];
    case 'PACKED':
      if (isDelivery) return ['DISPATCH'];
      if (isPickup) return ['READY_FOR_PICKUP'];
      return [];
    case 'READY_FOR_PICKUP':
      return isPickup ? ['CONFIRM_PICKUP'] : [];
    case 'DISPATCHED':
      return isDelivery ? ['CONFIRM_DELIVERY'] : [];
    case 'DELIVERED':
    case 'COLLECTED':
      return ['COMPLETE'];
    default:
      return [];
  }
}

/* ── 1. Dashboard Section ── */
function DashboardSection({
  campaignId,
  onNavigate,
  onEditCampaign,
}: {
  campaignId?: number;
  onNavigate: (section: AdminSectionSlug) => void;
  onEditCampaign: (id: number) => void;
}) {
  const [summary, setSummary] = useState<AdminDashboard>();
  const [details, setDetails] = useState<CampaignDetails>();
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!campaignId) return;
    setLoading(true);
    try {
      const [s, d] = await Promise.all([
        getCampaignSummary(campaignId),
        getCampaignDetails(campaignId),
      ]);
      setSummary(s);
      setDetails(d);
    } catch (err) {
      notifyUnhandledError(err);
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!campaignId) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <p className="text-sm font-medium text-slate-600">
            Select a campaign from the selector above or create a new campaign.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button onClick={() => onNavigate('campaigns')}>
              Browse campaigns
            </Button>
            <Button variant="outline" onClick={() => onNavigate('create')}>
              Create campaign
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>
                {details?.configuration.name ||
                  summary?.campaignName ||
                  `Campaign #${campaignId}`}
              </CardTitle>
              {(details?.configuration.status || summary?.campaignStatus) && (
                <StatusBadge
                  status={
                    details?.configuration.status || summary?.campaignStatus
                  }
                />
              )}
              {details?.configuration.campaignMode && (
                <CampaignModeBadge mode={details.configuration.campaignMode} />
              )}
            </div>
            {details && (
              <CardDescription>
                {details.configuration.code} ·{' '}
                {details.configuration.campaignType} · Purchase window{' '}
                {formatDateTime(details.configuration.purchaseStartsAt)} →{' '}
                {formatDateTime(details.configuration.purchaseEndsAt)}
              </CardDescription>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void load()}
              disabled={loading}
            >
              <RefreshCw
                size={14}
                className={loading ? 'animate-spin' : undefined}
              />
              Refresh
            </Button>
            <Button size="sm" onClick={() => onEditCampaign(campaignId)}>
              <Edit3 size={14} />
              Configure / Lifecycle
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {loading && !summary ? (
            <div className="flex items-center justify-center py-10 text-slate-500">
              <Loader2 size={20} className="animate-spin" />
            </div>
          ) : summary ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-xl border border-[#ede8f5] bg-[#faf8fd] p-4">
                <p className="text-xs font-medium text-[#635a73]">
                  Eligible Customers
                </p>
                <p className="mt-1 text-2xl font-bold text-[#231b37]">
                  {summary.uniqueEligibleCustomers}
                </p>
                <p className="mt-1 text-xs text-[#635a73]">
                  {summary.totalDrawEntries} draw entries
                </p>
              </div>
              <div className="rounded-xl border border-[#ede8f5] bg-[#faf8fd] p-4">
                <p className="text-xs font-medium text-[#635a73]">Purchases</p>
                <p className="mt-1 text-2xl font-bold text-[#231b37]">
                  {summary.attributedOrders}
                </p>
                <p className="mt-1 text-xs text-[#635a73]">
                  {summary.verifiedQualifyingOrders} verified ·{' '}
                  {summary.pendingPaymentCount} pending
                </p>
              </div>
              <div className="rounded-xl border border-[#ede8f5] bg-[#faf8fd] p-4">
                <p className="text-xs font-medium text-[#635a73]">
                  Attributed Revenue
                </p>
                <p className="mt-1 text-2xl font-bold text-[#231b37]">
                  {formatCurrency(summary.verifiedAttributedRevenue)}
                </p>
                <p className="mt-1 text-xs text-[#635a73]">
                  {summary.configuredDrawCount} configured draw(s)
                </p>
              </div>
              <div className="rounded-xl border border-[#ede8f5] bg-[#faf8fd] p-4">
                <p className="text-xs font-medium text-[#635a73]">Winners</p>
                <p className="mt-1 text-2xl font-bold text-[#231b37]">
                  {summary.publishedWinnerCount} / {summary.selectedWinnerCount}
                </p>
                <p className="mt-1 text-xs text-[#635a73]">
                  Announced / Selected ({summary.configuredRewardSlots} slots)
                </p>
              </div>
              <div className="rounded-xl border border-[#ede8f5] bg-[#faf8fd] p-4">
                <p className="text-xs font-medium text-[#635a73]">
                  Prize Deliveries
                </p>
                <p className="mt-1 text-2xl font-bold text-[#231b37]">
                  {summary.completedFulfillments}
                </p>
                <p className="mt-1 text-xs text-[#635a73]">
                  {summary.claimedRewards} claimed · {summary.pendingClaims}{' '}
                  pending claim
                </p>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {summary?.weightByMetal && summary.weightByMetal.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Qualifying Weight by Metal</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
              {summary.weightByMetal.map((m, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-4"
                >
                  <p className="text-xs font-medium text-slate-500">
                    {m.metalCode} {m.purityCode}
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {formatWeight(m.totalWeightGrams)}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/* ── 2. Campaigns List Section ── */
function CampaignsListSection({
  selectedCampaignId,
  editingCampaignId,
  onSelectCampaign,
  onEditCampaign,
  onCloseEdit,
  onCreateNew,
}: {
  selectedCampaignId?: number;
  editingCampaignId?: number;
  onSelectCampaign: (c: CampaignConfiguration) => void;
  onEditCampaign: (id: number) => void;
  onCloseEdit: () => void;
  onCreateNew: () => void;
}) {
  const [statusFilter, setStatusFilter] = useState<CampaignStatus | ''>('');
  const [typeFilter, setTypeFilter] = useState<CampaignType | ''>('');
  const [modeFilter, setModeFilter] = useState<'test' | 'live' | ''>('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<CampaignConfiguration>>();
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listCampaigns({
        status: statusFilter || undefined,
        campaignType: typeFilter || undefined,
        campaignMode: modeFilter || undefined,
        query: query.trim() || undefined,
        page,
        size: 12,
      });
      setData(res);
    } catch (err) {
      notifyUnhandledError(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, modeFilter, query, page]);

  useEffect(() => {
    void load();
  }, [load]);

  if (editingCampaignId) {
    return (
      <EditCampaign
        campaignId={editingCampaignId}
        onUpdated={(details) => {
          onSelectCampaign(details.configuration);
          void load();
        }}
        onBack={onCloseEdit}
      />
    );
  }

  async function toggleStatus(c: CampaignConfiguration) {
    setBusyId(c.id);
    try {
      const next = c.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      await updateCampaignStatus(c.id, c.version, next);
      await load();
    } catch (err) {
      notifyUnhandledError(err);
      if (err instanceof CampaignRequestError && err.status === 409) {
        await load();
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Campaigns</CardTitle>
          <CardDescription className="mt-1">
            Filter, inspect, edit or manage lifecycle status.
          </CardDescription>
        </div>
        <Button size="sm" onClick={onCreateNew}>
          <Plus size={15} />
          Create campaign
        </Button>
      </CardHeader>

      <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/50 px-5 py-3.5 sm:grid-cols-4">
        <div className="relative">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#635a73]"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Search by name or code…"
            style={{ paddingLeft: 36 }}
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as CampaignStatus | '');
            setPage(0);
          }}
        >
          <option value="">All statuses</option>
          <option value="INACTIVE">INACTIVE</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="COMPLETED">COMPLETED</option>
          <option value="CANCELLED">CANCELLED</option>
        </Select>
        <Select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as CampaignType | '');
            setPage(0);
          }}
        >
          <option value="">All types</option>
          <option value="DAILY">DAILY</option>
          <option value="WEEKLY">WEEKLY</option>
          <option value="MONTHLY">MONTHLY</option>
          <option value="CUSTOM">CUSTOM</option>
        </Select>
        <Select
          aria-label="Campaign Mode"
          value={modeFilter}
          onChange={(e) => {
            setModeFilter(e.target.value as 'test' | 'live' | '');
            setPage(0);
          }}
        >
          <option value="">All</option>
          <option value="live">Live</option>
          <option value="test">Test</option>
        </Select>
      </div>

      {loading && !data ? (
        <CardContent className="flex justify-center py-10 text-slate-500">
          <Loader2 size={20} className="animate-spin" />
        </CardContent>
      ) : !data || data.content.length === 0 ? (
        <CardContent className="py-10 text-center text-sm text-slate-500">
          No campaigns match the current filters.
        </CardContent>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Campaign</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Purchase Window</TableHead>
                <TableHead>Min Weight</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.content.map((c) => (
                <TableRow
                  key={c.id}
                  className={
                    c.id === selectedCampaignId ? 'bg-purple-50/70' : undefined
                  }
                >
                  <TableCell>
                    <div className="font-semibold text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500">{c.code}</div>
                  </TableCell>
                  <TableCell>{c.campaignType}</TableCell>
                  <TableCell>
                    <CampaignModeBadge mode={c.campaignMode} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={c.status} />
                  </TableCell>
                  <TableCell className="text-xs">
                    <div>{formatDateTime(c.purchaseStartsAt)}</div>
                    <div className="text-slate-500">
                      → {formatDateTime(c.purchaseEndsAt)}
                    </div>
                  </TableCell>
                  <TableCell>{formatWeight(c.minimumWeightGrams)}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          onSelectCampaign(c);
                          onEditCampaign(c.id);
                        }}
                      >
                        <Edit3 size={13} />
                        Edit
                      </Button>
                      {(c.status === 'INACTIVE' || c.status === 'ACTIVE') && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busyId === c.id}
                          onClick={() => void toggleStatus(c)}
                        >
                          {c.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <ShadcnPagination
            page={data.number}
            totalPages={data.totalPages}
            totalElements={data.totalElements}
            onPageChange={setPage}
          />
        </>
      )}
    </Card>
  );
}

/* ── 4. Lucky Draws Section ── */
function isAdminDrawTerminal(
  exec?: ExecutionStatus,
  status?: LuckyDrawStatus,
): boolean {
  const s = exec?.drawStatus ?? status;
  if (s === 'BLOCKED' || s === 'CANCELLED') return true;
  if (s !== 'COMPLETED' || !exec) return false;
  const resolvedCount = exec.publishedWinnerCount + exec.unallocatedRankCount;
  const allRanksAccountedFor =
    exec.configuredWinnerCount > 0
      ? resolvedCount >= exec.configuredWinnerCount
      : true;
  return (
    exec.remainingRanks <= 0 &&
    exec.nextExecutableRank === null &&
    allRanksAccountedFor
  );
}

function LuckyDrawsSection({ campaignId }: { campaignId?: number }) {
  const choices = useDrawChoices(campaignId);
  const [selectedDrawId, setSelectedDrawId] = useState('');
  const [drawDetail, setDrawDetail] = useState<DrawView>();
  const [results, setResults] = useState<LuckyDrawResults>();
  const [loading, setLoading] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [lastSelected, setLastSelected] = useState<ExecuteResult>();
  const [announcingId, setAnnouncingId] = useState<number | 'all' | null>(null);

  const idempotencyRef = useRef<{ key: string; token: string } | null>(null);
  const choicesReloadRef = useRef(choices.reload);
  choicesReloadRef.current = choices.reload;

  useEffect(() => {
    if (choices.draws.length > 0 && !selectedDrawId) {
      setSelectedDrawId(String(choices.draws[0].configuration.id));
    }
  }, [choices.draws, selectedDrawId]);

  useEffect(() => {
    setSelectedDrawId('');
    setDrawDetail(undefined);
    setResults(undefined);
    setLastSelected(undefined);
  }, [campaignId]);

  const loadDraw = useCallback(async () => {
    if (!campaignId || !selectedDrawId) return;
    setLoading(true);
    try {
      const [detail, res] = await Promise.all([
        getLuckyDraw(campaignId, selectedDrawId),
        getLuckyDrawResults(campaignId, selectedDrawId, 0, 50),
      ]);
      setDrawDetail(detail);
      setResults(res);
    } catch (err) {
      notifyUnhandledError(err);
    } finally {
      setLoading(false);
    }
  }, [campaignId, selectedDrawId]);

  useEffect(() => {
    void loadDraw();
  }, [loadDraw]);

  const currentDrawStatus =
    results?.execution?.drawStatus ?? drawDetail?.configuration.status;
  const scheduledDrawAt = drawDetail?.configuration.scheduledDrawAt;
  const drawTerminal = isAdminDrawTerminal(
    results?.execution,
    drawDetail?.configuration.status,
  );
  const scheduledMs = scheduledDrawAt ? Date.parse(scheduledDrawAt) : NaN;
  const isScheduledDue = Number.isFinite(scheduledMs) && Date.now() >= scheduledMs;
  const isAutoPollingFast =
    !drawTerminal &&
    Boolean(campaignId && selectedDrawId && drawDetail) &&
    (isScheduledDue ||
      currentDrawStatus === 'FINALIZING' ||
      currentDrawStatus === 'FROZEN' ||
      currentDrawStatus === 'DRAWING');

  useEffect(() => {
    if (!campaignId || !selectedDrawId || !drawDetail || drawTerminal) return;

    let active = true;
    let timer: number | undefined;
    let controller: AbortController | null = null;
    let lastKnownStatus = currentDrawStatus;

    const scheduleNext = (delayMs: number) => {
      if (!active) return;
      timer = window.setTimeout(() => void tick(), delayMs);
    };

    const nextDelayMs = (status?: LuckyDrawStatus) => {
      const due = Number.isFinite(scheduledMs) && Date.now() >= scheduledMs;
      const executing =
        due ||
        status === 'FINALIZING' ||
        status === 'FROZEN' ||
        status === 'DRAWING';
      if (executing) return 1500;
      if (Number.isFinite(scheduledMs) && scheduledMs > Date.now()) {
        return Math.min(Math.max(250, scheduledMs - Date.now()), 15000);
      }
      return 15000;
    };

    const tick = async () => {
      if (!active) return;
      controller?.abort();
      controller = new AbortController();
      const signal = controller.signal;

      try {
        const res = await getLuckyDrawResults(
          campaignId,
          selectedDrawId,
          0,
          50,
          signal,
        );
        if (!active || signal.aborted) return;

        setResults(res);
        const nextStatus = res.execution?.drawStatus;
        if (nextStatus && nextStatus !== lastKnownStatus) {
          lastKnownStatus = nextStatus;
          getLuckyDraw(campaignId, selectedDrawId, signal)
            .then((detail) => {
              if (active && !signal.aborted) setDrawDetail(detail);
            })
            .catch(() => {});
        }

        if (isAdminDrawTerminal(res.execution, lastKnownStatus)) {
          choicesReloadRef.current();
          return;
        }
        scheduleNext(nextDelayMs(nextStatus ?? lastKnownStatus));
      } catch {
        if (!active || signal.aborted) return;
        scheduleNext(nextDelayMs(lastKnownStatus));
      }
    };

    scheduleNext(nextDelayMs(currentDrawStatus));

    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
      controller?.abort();
    };
  }, [
    campaignId,
    selectedDrawId,
    drawDetail?.configuration.id,
    scheduledMs,
    drawTerminal,
    isAutoPollingFast,
  ]);

  if (!campaignId) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-slate-500">
          Select a campaign first to manage lucky draws.
        </CardContent>
      </Card>
    );
  }

  const exec = results?.execution;
  const winners = results?.winners?.content ?? [];
  const nextRank = exec?.nextExecutableRank ?? null;

  async function handleSelectWinner() {
    if (!campaignId || !selectedDrawId || !nextRank || selecting) return;
    const opKey = `${campaignId}:${selectedDrawId}:${nextRank}`;
    if (!idempotencyRef.current || idempotencyRef.current.key !== opKey) {
      idempotencyRef.current = { key: opKey, token: uuidv4() };
    }
    const idempotencyKey = idempotencyRef.current.token;

    setSelecting(true);
    setSpinning(true);
    try {
      const res = await selectLuckyDrawWinner(
        campaignId,
        selectedDrawId,
        nextRank,
        idempotencyKey,
      );
      idempotencyRef.current = null;
      await new Promise((resolve) => setTimeout(resolve, 900));
      setSpinning(false);
      setLastSelected(res);
      await loadDraw();
      choices.reload();
    } catch (err) {
      setSpinning(false);
      notifyUnhandledError(err);
    } finally {
      setSelecting(false);
    }
  }

  async function handleAnnounce(winnerId?: number) {
    if (!campaignId || !selectedDrawId) return;
    setAnnouncingId(winnerId ?? 'all');
    try {
      await announceLuckyDrawWinner(campaignId, selectedDrawId, winnerId);
      await loadDraw();
      choices.reload();
    } catch (err) {
      notifyUnhandledError(err);
    } finally {
      setAnnouncingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <CardTitle>Lucky Draw Control</CardTitle>
            {isAutoPollingFast && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                Live syncing
              </span>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadDraw()}
            disabled={loading}
          >
            <RefreshCw
              size={14}
              className={loading ? 'animate-spin' : undefined}
            />
            Refresh
          </Button>
        </CardHeader>

        <div className="border-b border-slate-100 bg-slate-50/50 px-5 py-3.5">
          <DrawPicker
            choices={choices}
            value={selectedDrawId}
            onChange={setSelectedDrawId}
          />
        </div>

        <CardContent className="space-y-4">
          {drawDetail && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-purple-100 bg-purple-50/40 p-4">
                <p className="text-xs font-medium text-slate-500">
                  Business Date
                </p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {drawDetail.configuration.businessDate || 'Single draw'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Scheduled:{' '}
                  {formatDateTime(drawDetail.configuration.scheduledDrawAt)}
                </p>
              </div>
              <div className="rounded-xl border border-purple-100 bg-purple-50/40 p-4">
                <p className="mb-1.5 text-xs font-medium text-slate-500">
                  Draw Status
                </p>
                <StatusBadge
                  status={exec?.drawStatus || drawDetail.configuration.status}
                />
                <p className="mt-2 text-xs text-slate-500">
                  Eligible participants: {exec?.frozenParticipantCount ?? '—'}
                </p>
              </div>
              <div className="rounded-xl border border-purple-100 bg-purple-50/40 p-4">
                <p className="text-xs font-medium text-slate-500">
                  Selected / Configured
                </p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {exec?.selectedWinnerCount ?? 0} /{' '}
                  {exec?.configuredWinnerCount ??
                    drawDetail.configuration.winnerCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Remaining: {exec?.remainingRanks ?? '—'}
                </p>
              </div>
              <div className="rounded-xl border border-purple-100 bg-purple-50/40 p-4">
                <p className="text-xs font-medium text-slate-500">Announced</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {exec?.publishedWinnerCount ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Next rank: {nextRank != null ? `#${nextRank}` : 'Done'}
                </p>
              </div>
            </div>
          )}

          {exec?.blockingReasons && exec.blockingReasons.length > 0 && (
            <Card className="border-[#fde68a] bg-[#fef3c7]/45 shadow-none" role="status">
              <CardContent className="flex items-start gap-3 p-4">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#fef3c7] text-[#92400e]">
                  <AlertTriangle size={16} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#92400e]">
                      Draw Execution Notes
                    </h3>
                    <Badge variant="warning">
                      {exec.blockingReasons.length}{' '}
                      {exec.blockingReasons.length === 1 ? 'Note' : 'Notes'}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {exec.blockingReasons.map((r, i) => (
                      <Badge
                        key={i}
                        variant="outline"
                        className="border-[#fde68a] bg-white/90 px-2.5 py-1 text-xs font-medium normal-case tracking-normal text-[#92400e]"
                      >
                        {formatBlockingReason(r)}
                      </Badge>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {drawDetail && (
            <div className="space-y-3 border-t border-slate-100 pt-4">
              {spinning ? (
                <div
                  className="flex items-center gap-3 rounded-xl border border-purple-200 bg-purple-50 p-4"
                  role="status"
                >
                  <Sparkles
                    size={22}
                    className="animate-spin text-purple-700"
                  />
                  <div>
                    <strong className="text-sm text-purple-950">
                      Selecting Rank #{nextRank} winner from backend pool…
                    </strong>
                    <p className="text-xs text-purple-700">
                      Authoritative backend selection in progress.
                    </p>
                  </div>
                </div>
              ) : lastSelected ? (
                <div
                  className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950"
                  role="status"
                >
                  <Award size={24} className="shrink-0 text-emerald-700" />
                  <div>
                    <strong className="text-sm">
                      Rank #{lastSelected.winnerRank} Winner · Entry{' '}
                      {lastSelected.participantEntryCode || '—'} (User #
                      {lastSelected.userId ?? '—'})
                    </strong>
                    <p className="text-xs text-emerald-800">
                      Prize:{' '}
                      {lastSelected.reward?.productName || 'Configured prize'} ·
                      Outcome: {lastSelected.operationOutcome}
                    </p>
                  </div>
                </div>
              ) : null}

              {/* Clear 2-Step Winner Execution Controls */}
              {(() => {
                const unannouncedWinners = winners.filter((w) => w.status === 'SELECTED');
                const configuredCount =
                  exec?.configuredWinnerCount ?? drawDetail.configuration.winnerCount ?? 0;
                const selectedCount = exec?.selectedWinnerCount ?? winners.length;
                const publishedCount =
                  exec?.publishedWinnerCount ?? winners.filter((w) => w.status === 'PUBLISHED').length;
                const allSelected =
                  !nextRank || (configuredCount > 0 && selectedCount >= configuredCount);
                const allPublished =
                  configuredCount > 0 && publishedCount >= configuredCount;

                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${
                          allSelected
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-purple-50 text-purple-700 border border-purple-200'
                        }`}
                      >
                        1. Select Winners ({selectedCount}/{configuredCount || '—'})
                        {allSelected && <CheckCircle2 size={13} />}
                      </span>
                      <ChevronRight size={14} className="text-slate-400" />
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${
                          allPublished
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : unannouncedWinners.length > 0
                              ? 'bg-amber-50 text-amber-800 border border-amber-300'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        2. Announce to Users ({publishedCount}/{configuredCount || '—'})
                        {allPublished && <CheckCircle2 size={13} />}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!allSelected && nextRank && (
                        <Button
                          disabled={selecting || exec?.executionPermitted === false}
                          onClick={() => void handleSelectWinner()}
                        >
                          <Sparkles size={15} />
                          {selecting ? 'Selecting…' : `Step 1: Select Rank #${nextRank} Winner`}
                        </Button>
                      )}
                      {unannouncedWinners.length > 0 && (
                        <Button
                          variant={allSelected ? 'default' : 'outline'}
                          disabled={announcingId !== null}
                          onClick={() => void handleAnnounce()}
                        >
                          <Megaphone size={15} />
                          {announcingId === 'all'
                            ? 'Announcing…'
                            : `Step 2: Announce Rank #${unannouncedWinners[0].rank} Winner (Visible to Users)`}
                        </Button>
                      )}
                      {allPublished && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                          <CheckCircle2 size={14} /> All winners selected &amp; announced
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </CardContent>
      </Card>

      {drawDetail && drawDetail.catalogueRewards.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Configured Rank-Wise Prizes</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rank</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Qty</TableHead>
                <TableHead>Expected Delivery</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {drawDetail.catalogueRewards.map((p) => (
                <TableRow key={p.rewardId}>
                  <TableCell>#{p.rank}</TableCell>
                  <TableCell>
                    {p.productName || p.productNameSnapshot}
                  </TableCell>
                  <TableCell>{p.sku || p.skuSnapshot || '—'}</TableCell>
                  <TableCell>{p.quantity}</TableCell>
                  <TableCell>{p.expectedDeliveryDate || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Winners ({winners.length})</CardTitle>
        </CardHeader>
        {winners.length === 0 ? (
          <CardContent className="py-8 text-center text-sm text-slate-500">
            No winners selected for this draw yet.
          </CardContent>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rank</TableHead>
                <TableHead>User / Winner Code</TableHead>
                <TableHead>Entry code</TableHead>
                <TableHead>Prize</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Selected / Announced</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {winners.map((w) => (
                <TableRow key={w.winnerId}>
                  <TableCell>#{w.rank}</TableCell>
                  <TableCell>
                    <div className="font-semibold text-slate-900">
                      {w.userName ? `${w.userName} (#${w.userId})` : `User #${w.userId}`}
                    </div>
                    <div className="text-xs text-slate-500">{w.winnerCode}</div>
                  </TableCell>
                  <TableCell>{w.entryCode || '—'}</TableCell>
                  <TableCell>
                    <div className="font-medium text-slate-900">
                      {w.reward?.productName || 'Configured prize'}
                    </div>
                    {w.reward && (
                      <div className="text-xs text-slate-500">
                        {[
                          w.reward.metalCode,
                          w.reward.purityCode,
                          w.reward.unitWeightGrams != null
                            ? `${w.reward.unitWeightGrams}g × ${w.reward.quantity ?? 1}`
                            : null,
                          w.reward.expectedDeliveryDate
                            ? `Delivery ${w.reward.expectedDeliveryDate}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={w.status} />
                  </TableCell>
                  <TableCell className="text-xs">
                    <div>{formatDateTime(w.selectedAt)}</div>
                    {w.publishedAt && (
                      <div className="text-slate-500">
                        Announced {formatDateTime(w.publishedAt)}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    {w.status === 'SELECTED' ? (
                      <Button
                        size="sm"
                        disabled={announcingId !== null}
                        onClick={() => void handleAnnounce(w.winnerId)}
                      >
                        <Megaphone size={13} />
                        {announcingId === w.winnerId
                          ? 'Announcing…'
                          : 'Announce'}
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">Announced</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

/* ── 5. Participants Section ── */
function ParticipantsSection({ campaignId }: { campaignId?: number }) {
  const choices = useDrawChoices(campaignId);
  const [luckyDrawId, setLuckyDrawId] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<ParticipantView>>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLuckyDrawId('');
    setPage(0);
  }, [campaignId]);

  useEffect(() => {
    if (!campaignId) return;
    setLoading(true);
    listCampaignParticipants(campaignId, {
      luckyDrawId: luckyDrawId || undefined,
      page,
      size: 20,
    })
      .then(setData)
      .catch(notifyUnhandledError)
      .finally(() => setLoading(false));
  }, [campaignId, luckyDrawId, page]);

  if (!campaignId) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-slate-500">
          Select a campaign to view participants.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Participants</CardTitle>
      </CardHeader>
      <div className="border-b border-slate-100 bg-slate-50/50 px-5 py-3.5">
        <DrawPicker
          choices={choices}
          value={luckyDrawId}
          allowAll
          onChange={(v) => {
            setLuckyDrawId(v);
            setPage(0);
          }}
        />
      </div>
      {loading && !data ? (
        <CardContent className="flex justify-center py-10 text-slate-500">
          <Loader2 size={20} className="animate-spin" />
        </CardContent>
      ) : !data || data.content.length === 0 ? (
        <CardContent className="py-10 text-center text-sm text-slate-500">
          No participants found.
        </CardContent>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Participant ID</TableHead>
                <TableHead>Participant</TableHead>
                <TableHead>Entry Code</TableHead>
                <TableHead>Qualified Weight</TableHead>
                <TableHead>Qualified At</TableHead>
                <TableHead>Qualifying Purchase</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.content.map((p) => (
                <TableRow key={p.participantId}>
                  <TableCell>#{p.participantId}</TableCell>
                  <TableCell>
                    <div className="font-semibold text-slate-900">
                      {p.name?.trim() || `User #${p.userId}`}
                    </div>
                    <div className="text-xs text-slate-500">
                      User #{p.userId}
                      {p.phoneNumber ? ` · ${p.phoneNumber}` : ''}
                    </div>
                  </TableCell>
                  <TableCell className="font-semibold text-slate-900">
                    {p.entryCode}
                  </TableCell>
                  <TableCell>{formatWeight(p.qualifiedWeightGrams)}</TableCell>
                  <TableCell>{formatDateTime(p.qualifiedAt)}</TableCell>
                  <TableCell>#{p.qualifyingPurchaseId}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <ShadcnPagination
            page={data.number}
            totalPages={data.totalPages}
            totalElements={data.totalElements}
            onPageChange={setPage}
          />
        </>
      )}
    </Card>
  );
}

/* ── 6. Purchases Section ── */
function PurchasesSection({ campaignId }: { campaignId?: number }) {
  const choices = useDrawChoices(campaignId);
  const [luckyDrawId, setLuckyDrawId] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<AdminPurchaseRow>>();
  const [loading, setLoading] = useState(false);
  const [selectedPurchase, setSelectedPurchase] = useState<AdminPurchaseRow | null>(null);

  useEffect(() => {
    setLuckyDrawId('');
    setPage(0);
    setSelectedPurchase(null);
  }, [campaignId]);

  useEffect(() => {
    if (!selectedPurchase) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPurchase(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedPurchase]);

  useEffect(() => {
    if (!campaignId) return;
    setLoading(true);
    listCampaignPurchases(campaignId, {
      luckyDrawId: luckyDrawId || undefined,
      page,
      size: 20,
    })
      .then(setData)
      .catch(notifyUnhandledError)
      .finally(() => setLoading(false));
  }, [campaignId, luckyDrawId, page]);

  if (!campaignId) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-slate-500">
          Select a campaign to view purchases.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Campaign Purchases</CardTitle>
      </CardHeader>
      <div className="border-b border-slate-100 bg-slate-50/50 px-5 py-3.5">
        <DrawPicker
          choices={choices}
          value={luckyDrawId}
          allowAll
          onChange={(v) => {
            setLuckyDrawId(v);
            setPage(0);
          }}
        />
      </div>
      {loading && !data ? (
        <CardContent className="flex justify-center py-10 text-slate-500">
          <Loader2 size={20} className="animate-spin" />
        </CardContent>
      ) : !data || data.content.length === 0 ? (
        <CardContent className="py-10 text-center text-sm text-slate-500">
          No campaign purchases recorded yet.
        </CardContent>
      ) : (
        <>
          <CardContent className="border-b border-slate-100 py-3 text-xs text-slate-500">
            Each purchase is shown as its own record, including multiple purchases from the same customer.
          </CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order &amp; Customer</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Weight &amp; Amount</TableHead>
                <TableHead>Verified At</TableHead>
                <TableHead className="text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.content.map((row) => (
                <TableRow
                  key={row.campaignPurchaseId}
                  className="transition-colors hover:bg-[#faf8fd]"
                >
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        Order #{row.orderId}
                      </span>
                      {row.drawId != null && (
                        <span className="rounded-md border border-[#d7c7f5] bg-[#f4effc] px-1.5 py-0.5 text-[10px] font-bold text-[#532c9b]">
                          Draw #{row.drawId}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      <span className="font-medium text-slate-700">
                        {row.customerName || `User #${row.customerId}`}
                      </span>
                      {row.phoneNumber ? ` · ${row.phoneNumber}` : ''}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={row.purchaseStatus} />
                      <QualificationBadge status={row.eligibilityContribution} />
                    </div>
                    <div className="mt-1 text-[11px] font-medium text-slate-500">
                      {formatEligibilityMode(row.eligibilityMode)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatWeight(row.eligibleWeightGrams)}
                      </span>
                      {row.totalWeightGrams != null &&
                        row.totalWeightGrams !== row.eligibleWeightGrams && (
                          <span className="text-[11px] text-slate-400">
                            / {formatWeight(row.totalWeightGrams)} total
                          </span>
                        )}
                    </div>
                    <div className="mt-0.5 text-xs font-medium text-slate-600 tabular-nums">
                      {formatCurrency(row.orderAmount)}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-slate-600 tabular-nums">
                    {formatDateTime(
                      row.verifiedPaymentAt || row.purchaseTimestamp,
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedPurchase(row)}
                    >
                      <Eye size={14} />
                      View Details
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <ShadcnPagination
            page={data.number}
            totalPages={data.totalPages}
            totalElements={data.totalElements}
            onPageChange={setPage}
          />
        </>
      )}
      {selectedPurchase && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="purchase-detail-title"
          onClick={() => setSelectedPurchase(null)}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#e4ddef] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#ece6f5] bg-gradient-to-r from-[#f7f4fc] to-white px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3
                    id="purchase-detail-title"
                    className="text-base font-bold text-slate-900"
                  >
                    Order #{selectedPurchase.orderId}
                  </h3>
                  {selectedPurchase.drawId != null && (
                    <Badge variant="default">Draw #{selectedPurchase.drawId}</Badge>
                  )}
                  <StatusBadge status={selectedPurchase.purchaseStatus} />
                  <QualificationBadge
                    status={selectedPurchase.eligibilityContribution}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">
                    {selectedPurchase.customerName ||
                      `User #${selectedPurchase.customerId}`}
                  </span>
                  {selectedPurchase.phoneNumber
                    ? ` · ${selectedPurchase.phoneNumber}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close purchase details"
                onClick={() => setSelectedPurchase(null)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
              >
                <X size={16} />
              </button>
            </div>

            <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5 text-xs">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-bold uppercase tracking-wider text-slate-500">
                    Purchased Products
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    {selectedPurchase.productSnapshots?.length ?? 0} item
                    {(selectedPurchase.productSnapshots?.length ?? 0) === 1
                      ? ''
                      : 's'}
                  </span>
                </div>
                {Array.isArray(selectedPurchase.productSnapshots) &&
                selectedPurchase.productSnapshots.length > 0 ? (
                  <div className="space-y-2">
                    {selectedPurchase.productSnapshots.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5"
                      >
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#efe9fa] text-[#532c9b]">
                          <Package size={14} />
                        </div>
                        <span className="font-medium text-slate-800">{item}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-500">
                    No product snapshot available.
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                  <div className="text-[11px] font-medium text-emerald-700">
                    Eligible
                  </div>
                  <div className="mt-1 text-sm font-bold text-emerald-950 tabular-nums">
                    {selectedPurchase.eligibleQuantity} qty ·{' '}
                    {formatWeight(selectedPurchase.eligibleWeightGrams)}
                  </div>
                </div>
                {selectedPurchase.totalQuantity != null && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="text-[11px] font-medium text-slate-500">
                      Total Order
                    </div>
                    <div className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                      {selectedPurchase.totalQuantity} qty
                      {selectedPurchase.totalWeightGrams != null
                        ? ` · ${formatWeight(selectedPurchase.totalWeightGrams)}`
                        : ''}
                    </div>
                  </div>
                )}
                {selectedPurchase.ineligibleQuantity != null && (
                  <div
                    className={`rounded-xl border p-3 ${
                      selectedPurchase.ineligibleQuantity > 0
                        ? 'border-amber-200 bg-amber-50/70'
                        : 'border-slate-200 bg-slate-50/80'
                    }`}
                  >
                    <div
                      className={`text-[11px] font-medium ${
                        selectedPurchase.ineligibleQuantity > 0
                          ? 'text-amber-700'
                          : 'text-slate-500'
                      }`}
                    >
                      Ineligible
                    </div>
                    <div
                      className={`mt-1 text-sm font-bold tabular-nums ${
                        selectedPurchase.ineligibleQuantity > 0
                          ? 'text-amber-950'
                          : 'text-slate-900'
                      }`}
                    >
                      {selectedPurchase.ineligibleQuantity} qty
                      {selectedPurchase.ineligibleWeightGrams != null
                        ? ` · ${formatWeight(selectedPurchase.ineligibleWeightGrams)}`
                        : ''}
                    </div>
                  </div>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:grid-cols-3">
                <div>
                  <dt className="text-slate-500">Order Amount</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(selectedPurchase.orderAmount)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Eligibility Mode</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {formatEligibilityMode(selectedPurchase.eligibilityMode)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Purchased At</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    {formatDateTime(selectedPurchase.purchaseTimestamp)}
                  </dd>
                </div>
                {selectedPurchase.verifiedPaymentAt && (
                  <div>
                    <dt className="text-slate-500">Verified At</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                      {formatDateTime(selectedPurchase.verifiedPaymentAt)}
                    </dd>
                  </div>
                )}
                {selectedPurchase.reviewReason && (
                  <div className="col-span-2 sm:col-span-3">
                    <dt className="text-slate-500">Review Reason</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {selectedPurchase.reviewReason}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

/* ── 7. Prize Delivery Section ── */
function PrizeDeliverySection({ campaignId }: { campaignId?: number }) {
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<PrizeDeliveryRecord>>();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<PrizeDeliveryView>();
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<PrizeDeliveryAction | null>(
    null,
  );
  const [courierName, setCourierName] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [verificationCode, setVerificationCode] = useState('');

  const loadList = useCallback(async () => {
    if (!campaignId) return;
    setLoading(true);
    try {
      const res = await listPrizeDeliveries(campaignId, page, 20);
      setData(res);
    } catch (err) {
      notifyUnhandledError(err);
    } finally {
      setLoading(false);
    }
  }, [campaignId, page]);

  useEffect(() => {
    setSelectedId(null);
    setDetail(undefined);
    void loadList();
  }, [loadList]);

  async function openDetail(prizeDeliveryId: number) {
    if (!campaignId) return;
    setSelectedId(prizeDeliveryId);
    try {
      const res = await getPrizeDelivery(campaignId, prizeDeliveryId);
      setDetail(res);
      setCourierName('');
      setTrackingNumber(res.trackingNumber ?? '');
      setTrackingUrl(res.trackingUrl ?? '');
      setVerificationCode('');
    } catch (err) {
      notifyUnhandledError(err);
    }
  }

  async function runAction(action: PrizeDeliveryAction) {
    if (!campaignId || !detail) return;
    if (
      action === 'DISPATCH' &&
      (!courierName.trim() || !trackingNumber.trim())
    ) {
      notifyToast(
        'Courier name and tracking number are required to dispatch.',
        'error',
      );
      return;
    }
    if (action === 'CONFIRM_PICKUP' && !verificationCode.trim()) {
      notifyToast(
        'Verification code is required to confirm self-pickup.',
        'error',
      );
      return;
    }

    setBusyAction(action);
    try {
      const updated = await updatePrizeDeliveryStatus(
        campaignId,
        detail.prizeDeliveryId,
        {
          action,
          courierName: action === 'DISPATCH' ? courierName.trim() : undefined,
          trackingNumber:
            action === 'DISPATCH' ? trackingNumber.trim() : undefined,
          trackingUrl:
            action === 'DISPATCH' && trackingUrl.trim()
              ? trackingUrl.trim()
              : undefined,
          verificationCode:
            action === 'CONFIRM_PICKUP' ? verificationCode.trim() : undefined,
          idempotencyKey: `${detail.prizeDeliveryId}-${action}-${uuidv4()}`,
        },
      );
      setDetail(updated);
      await loadList();
    } catch (err) {
      notifyUnhandledError(err);
    } finally {
      setBusyAction(null);
    }
  }

  if (!campaignId) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-slate-500">
          Select a campaign to manage prize deliveries.
        </CardContent>
      </Card>
    );
  }

  const actions = detail
    ? allowedPrizeDeliveryActions(
        detail.prizeDeliveryStatus,
        detail.prizeCollectionType,
      )
    : [];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package size={17} />
            <span>Prize Deliveries</span>
          </CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadList()}
            disabled={loading}
          >
            <RefreshCw
              size={14}
              className={loading ? 'animate-spin' : undefined}
            />
            Refresh
          </Button>
        </CardHeader>

        {loading && !data ? (
          <CardContent className="flex justify-center py-10 text-slate-500">
            <Loader2 size={20} className="animate-spin" />
          </CardContent>
        ) : !data || data.content.length === 0 ? (
          <CardContent className="py-10 text-center text-sm text-slate-500">
            No prize delivery records yet.
          </CardContent>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Delivery Code</TableHead>
                  <TableHead>Winner</TableHead>
                  <TableHead>Collection Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Fee / Payment</TableHead>
                  <TableHead>Tracking</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.content.map((item) => {
                  const pid = item.prizeDeliveryId ?? item.id;
                  return (
                    <TableRow
                      key={pid}
                      className={
                        pid === selectedId ? 'bg-purple-50/70' : undefined
                      }
                    >
                      <TableCell className="font-semibold text-slate-900">
                        {item.prizeDeliveryCode}
                      </TableCell>
                      <TableCell>Winner #{item.winnerId}</TableCell>
                      <TableCell>
                        {item.prizeCollectionType
                          ? item.prizeCollectionType.replace(/_/g, ' ')
                          : 'Unclaimed'}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={item.prizeDeliveryStatus} />
                      </TableCell>
                      <TableCell>
                        {item.deliveryCharge > 0
                          ? `${formatCurrency(item.deliveryCharge, item.currency || 'INR')} (${item.deliveryPaymentStatus})`
                          : item.deliveryPaymentStatus}
                      </TableCell>
                      <TableCell>{item.trackingNumber || '—'}</TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void openDetail(pid)}
                        >
                          Manage
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <ShadcnPagination
              page={data.number}
              totalPages={data.totalPages}
              totalElements={data.totalElements}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>

      {detail && (
        <Card>
          <CardHeader>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Truck size={17} />
                <CardTitle>{detail.prizeDeliveryCode}</CardTitle>
                <StatusBadge status={detail.prizeDeliveryStatus} />
              </div>
              <CardDescription>
                Collection:{' '}
                <strong className="text-slate-700">
                  {detail.prizeCollectionType
                    ? detail.prizeCollectionType.replace(/_/g, ' ')
                    : 'Not selected'}
                </strong>{' '}
                · Payment: {detail.deliveryPaymentStatus} · Expected delivery:{' '}
                {detail.expectedDeliveryDate || '—'}
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {actions.includes('DISPATCH') && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Courier Name *
                  </label>
                  <Input
                    value={courierName}
                    onChange={(e) => setCourierName(e.target.value)}
                    placeholder="e.g. BlueDart"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Tracking Number *
                  </label>
                  <Input
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="AWB / Tracking ID"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Tracking URL (Optional)
                  </label>
                  <Input
                    type="url"
                    value={trackingUrl}
                    onChange={(e) => setTrackingUrl(e.target.value)}
                    placeholder="https://…"
                  />
                </div>
              </div>
            )}

            {actions.includes('CONFIRM_PICKUP') && (
              <div className="max-w-sm space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Pickup Verification Code *
                </label>
                <Input
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value)}
                  placeholder="Enter customer pickup code"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {actions.length === 0 ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <CheckCircle2 size={14} />
                  No further manual status transitions available for this
                  delivery.
                </span>
              ) : (
                actions.map((action) => (
                  <Button
                    key={action}
                    disabled={busyAction !== null}
                    onClick={() => void runAction(action)}
                  >
                    {busyAction === action
                      ? 'Updating…'
                      : action.replace(/_/g, ' ')}
                  </Button>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/* ── Main Section Router ── */
export function CampaignSection({
  section,
  selectedCampaignId,
  editingCampaignId,
  onSelectCampaign,
  onEditCampaign,
  onCloseEdit,
  onNavigate,
}: {
  section: AdminSectionSlug;
  selectedCampaignId?: number;
  editingCampaignId?: number;
  onSelectCampaign: (c: CampaignConfiguration) => void;
  onEditCampaign: (id: number) => void;
  onCloseEdit: () => void;
  onNavigate: (section: AdminSectionSlug) => void;
}) {
  switch (section) {
    case 'dashboard':
      return (
        <DashboardSection
          campaignId={selectedCampaignId}
          onNavigate={onNavigate}
          onEditCampaign={(id) => {
            onEditCampaign(id);
            onNavigate('campaigns');
          }}
        />
      );
    case 'campaigns':
      return (
        <CampaignsListSection
          selectedCampaignId={selectedCampaignId}
          editingCampaignId={editingCampaignId}
          onSelectCampaign={onSelectCampaign}
          onEditCampaign={onEditCampaign}
          onCloseEdit={onCloseEdit}
          onCreateNew={() => onNavigate('create')}
        />
      );
    case 'create':
      return (
        <CreateCampaign
          onCreated={(details) => {
            onSelectCampaign(details.configuration);
            onEditCampaign(details.configuration.id);
            onNavigate('campaigns');
          }}
        />
      );
    case 'gifts':
      return <GiftsSection />;
    case 'lucky-draws':
      return <LuckyDrawsSection campaignId={selectedCampaignId} />;
    case 'participants':
      return <ParticipantsSection campaignId={selectedCampaignId} />;
    case 'purchases':
      return <PurchasesSection campaignId={selectedCampaignId} />;
    case 'prize-delivery':
      return <PrizeDeliverySection campaignId={selectedCampaignId} />;
    default:
      return null;
  }
}
