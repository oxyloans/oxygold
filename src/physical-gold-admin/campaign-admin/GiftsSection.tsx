import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Gift,
  Image as ImageIcon,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { resolveS3ImageUrl } from '../../PhysicalGold/physicalGoldData';
import {
  adjustCampaignGiftStock,
  CampaignRequestError,
  createCampaignGift,
  getCampaignGiftImages,
  listCampaignGifts,
  notifyToast,
  updateCampaignGift,
  updateCampaignGiftStatus,
  updateCampaignGiftStockThreshold,
  uploadCampaignGiftImage,
} from './campaignApi';
import { formatDateTime } from './CampaignFields';
import type {
  CampaignGift,
  CampaignGiftImages,
  CampaignGiftStatus,
  GiftImageViewType,
  GiftStockAdjustmentType,
  PageResponse,
} from './operations';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input, Select, Textarea } from './ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';

const GIFT_CATEGORIES = ['BOOKS', 'JEWELLERY', 'COINS', 'ACCESSORIES', 'MERCHANDISE', 'OTHER'];

const IMAGE_VIEWS: { key: keyof Omit<CampaignGiftImages, 'expiresIn'>; viewType: GiftImageViewType; label: string }[] = [
  { key: 'front', viewType: 'FRONT', label: 'Front' },
  { key: 'left', viewType: 'LEFT', label: 'Left' },
  { key: 'right', viewType: 'RIGHT', label: 'Right' },
  { key: 'back', viewType: 'BACK', label: 'Back' },
  { key: 'top', viewType: 'TOP', label: 'Top' },
  { key: 'bottom', viewType: 'BOTTOM', label: 'Bottom' },
];

function giftImgSrc(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  return resolveS3ImageUrl(raw) || raw;
}

function errMsg(err: unknown, fallback: string): string {
  if (err instanceof CampaignRequestError || err instanceof Error) {
    return err.message || fallback;
  }
  return fallback;
}

export function GiftsSection() {
  const [pageData, setPageData] = useState<PageResponse<CampaignGift> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters & pagination
  const [query, setQuery] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<CampaignGiftStatus | ''>('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sort, setSort] = useState('id,DESC');
  const [page, setPage] = useState(0);
  const size = 20;

  // Active modals
  const [showCreate, setShowCreate] = useState(false);
  const [editingGift, setEditingGift] = useState<CampaignGift | null>(null);
  const [stockGift, setStockGift] = useState<CampaignGift | null>(null);
  const [imagesGift, setImagesGift] = useState<CampaignGift | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const loadGifts = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError('');
      try {
        const data = await listCampaignGifts(
          {
            query: query.trim() || undefined,
            status: statusFilter || undefined,
            category: categoryFilter.trim() || undefined,
            page,
            size,
            sort,
          },
          signal,
        );
        setPageData(data);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setError(errMsg(err, 'Failed to load gifts.'));
      } finally {
        setLoading(false);
      }
    },
    [query, statusFilter, categoryFilter, page, size, sort],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadGifts(controller.signal);
    return () => controller.abort();
  }, [loadGifts]);

  const handleToggleStatus = async (gift: CampaignGift) => {
    const nextStatus: CampaignGiftStatus = gift.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setTogglingId(gift.giftId);
    try {
      const updated = await updateCampaignGiftStatus(gift.giftId, {
        version: gift.version,
        status: nextStatus,
      });
      setPageData(prev =>
        prev
          ? {
              ...prev,
              content: prev.content.map(item => (item.giftId === updated.giftId ? updated : item)),
            }
          : prev,
      );
      notifyToast(`Gift "${updated.giftName}" marked ${updated.status}.`, 'success');
    } catch (err) {
      notifyToast(errMsg(err, 'Failed to update gift status.'), 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const gifts = pageData?.content ?? [];
  const totalPages = pageData?.totalPages ?? 1;
  const totalElements = pageData?.totalElements ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900 flex items-center gap-2">
            <Gift className="w-5 h-5 text-amber-700" />
            Campaign Gifts &amp; Inventory
          </h2>
          <p className="text-xs text-zinc-500">
            Manage complimentary gifts, stock levels, low-stock thresholds, and multi-angle product images.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadGifts()} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            Add Gift
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                aria-label="Filter gifts"
                placeholder="Search gifts by name or code..."
                className="pl-9"
                value={searchInput}
                onChange={e => {
                  setSearchInput(e.target.value);
                  setPage(0);
                  setQuery(e.target.value);
                }}
              />
            </div>

            <Select
              value={statusFilter}
              onChange={e => {
                setPage(0);
                setStatusFilter(e.target.value as CampaignGiftStatus | '');
              }}
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
            </Select>

            <Select
              value={categoryFilter}
              onChange={e => {
                setPage(0);
                setCategoryFilter(e.target.value);
              }}
            >
              <option value="">All Categories</option>
              {GIFT_CATEGORIES.map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>

            <Select
              value={sort}
              onChange={e => {
                setPage(0);
                setSort(e.target.value);
              }}
            >
              <option value="id,DESC">Newest First</option>
              <option value="id,ASC">Oldest First</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-zinc-600 flex items-center justify-between">
            <span>{totalElements} gift{totalElements === 1 ? '' : 's'} found</span>
            {totalPages > 1 && (
              <span className="text-xs text-zinc-500">
                Page {page + 1} of {totalPages}
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {error ? (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between gap-3">
              <span>{error}</span>
              <Button variant="outline" size="sm" onClick={() => void loadGifts()}>
                Retry
              </Button>
            </div>
          ) : loading && gifts.length === 0 ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-zinc-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading gifts...
            </div>
          ) : gifts.length === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-500">
              No gifts match your filters. Click <strong>Add Gift</strong> to create one.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Gift</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Inventory</TableHead>
                    <TableHead>Updated</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {gifts.map(gift => {
                    const thumb = giftImgSrc(gift.images?.front);
                    const inv = gift.inventory;
                    return (
                      <TableRow key={gift.giftId}>
                        <TableCell>
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <div className="w-11 h-11 rounded-lg border border-zinc-200 bg-zinc-50 flex items-center justify-center overflow-hidden shrink-0">
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={gift.giftName}
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <Gift className="w-5 h-5 text-zinc-400" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-medium text-zinc-900 truncate">{gift.giftName}</div>
                              <div className="text-xs text-zinc-500 font-mono">{gift.giftCode}</div>
                              {gift.description && (
                                <div className="text-xs text-zinc-400 truncate max-w-[260px]">
                                  {gift.description}
                                </div>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{gift.category}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={gift.status === 'ACTIVE' ? 'success' : 'secondary'}>
                            {gift.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs space-y-0.5 min-w-[160px]">
                            <div className="flex items-center gap-1.5 font-medium text-zinc-900">
                              <span>Avail: {inv.availableQuantity}</span>
                              <span className="text-zinc-300">|</span>
                              <span>Phys: {inv.physicalStockQuantity}</span>
                              {inv.lowStock && (
                                <span className="inline-flex items-center gap-0.5 text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 text-[10px]">
                                  <AlertTriangle className="w-3 h-3" /> Low
                                </span>
                              )}
                            </div>
                            <div className="text-zinc-500">
                              Reserved: {inv.reservedQuantity} · Dist: {inv.distributedQuantity} · Threshold: {inv.lowStockThreshold}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-zinc-500 whitespace-nowrap">
                          {gift.updatedAt ? formatDateTime(gift.updatedAt) : '—'}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setEditingGift(gift)}
                              title="Edit gift details"
                            >
                              <Edit3 className="w-3.5 h-3.5 mr-1" />
                              Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setStockGift(gift)}
                              title="Adjust stock & threshold"
                            >
                              <Package className="w-3.5 h-3.5 mr-1" />
                              Stock
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setImagesGift(gift)}
                              title="Manage gift images"
                            >
                              <ImageIcon className="w-3.5 h-3.5 mr-1" />
                              Images
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={togglingId === gift.giftId}
                              onClick={() => void handleToggleStatus(gift)}
                            >
                              {togglingId === gift.giftId ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : gift.status === 'ACTIVE' ? (
                                'Deactivate'
                              ) : (
                                'Activate'
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-zinc-100">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0 || loading}
                onClick={() => setPage(p => Math.max(0, p - 1))}
              >
                <ChevronLeft className="w-4 h-4 mr-1" /> Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pageData?.last || loading}
                onClick={() => setPage(p => p + 1)}
              >
                Next <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {showCreate && (
        <CreateGiftModal
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            setPage(0);
            void loadGifts();
          }}
        />
      )}

      {editingGift && (
        <EditGiftModal
          gift={editingGift}
          onClose={() => setEditingGift(null)}
          onSaved={updated => {
            setEditingGift(null);
            setPageData(prev =>
              prev
                ? {
                    ...prev,
                    content: prev.content.map(item => (item.giftId === updated.giftId ? updated : item)),
                  }
                : prev,
            );
          }}
        />
      )}

      {stockGift && (
        <StockModal
          gift={stockGift}
          onClose={() => setStockGift(null)}
          onUpdated={inv => {
            setPageData(prev =>
              prev
                ? {
                    ...prev,
                    content: prev.content.map(item =>
                      item.giftId === inv.giftId ? { ...item, inventory: inv } : item,
                    ),
                  }
                : prev,
            );
            setStockGift(prev => (prev ? { ...prev, inventory: inv } : prev));
          }}
        />
      )}

      {imagesGift && (
        <ImagesModal
          gift={imagesGift}
          onClose={() => setImagesGift(null)}
          onImagesUpdated={imgs => {
            setPageData(prev =>
              prev
                ? {
                    ...prev,
                    content: prev.content.map(item =>
                      item.giftId === imagesGift.giftId ? { ...item, images: imgs } : item,
                    ),
                  }
                : prev,
            );
          }}
        />
      )}
    </div>
  );
}

/* ── Create Gift Modal ── */
function CreateGiftModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [giftCode, setGiftCode] = useState('');
  const [giftName, setGiftName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('BOOKS');
  const [initialStockQuantity, setInitialStockQuantity] = useState('100');
  const [lowStockThreshold, setLowStockThreshold] = useState('10');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!giftCode.trim() || !giftName.trim()) {
      setError('Gift code and gift name are required.');
      return;
    }
    setSubmitting(true);
    try {
      await createCampaignGift({
        giftCode: giftCode.trim(),
        giftName: giftName.trim(),
        description: description.trim(),
        category: category.trim() || 'OTHER',
        initialStockQuantity: Math.max(0, Number(initialStockQuantity) || 0),
        lowStockThreshold: Math.max(0, Number(lowStockThreshold) || 0),
      });
      notifyToast('Gift created successfully.', 'success');
      onCreated();
    } catch (err) {
      setError(errMsg(err, 'Failed to create gift.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title="Create Campaign Gift" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700 text-xs">{error}</div>}
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">Gift Code *</label>
          <Input value={giftCode} onChange={e => setGiftCode(e.target.value)} placeholder="AI-MATE-BOOK-001" required />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">Gift Name *</label>
          <Input value={giftName} onChange={e => setGiftName(e.target.value)} placeholder="AI Mate Book" required />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">Category</label>
          <Select value={category} onChange={e => setCategory(e.target.value)}>
            {GIFT_CATEGORIES.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">Description</label>
          <Textarea
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="Complimentary AI Mate Book"
            rows={2}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Initial Stock</label>
            <Input
              type="number"
              min={0}
              value={initialStockQuantity}
              onChange={e => setInitialStockQuantity(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Low Stock Threshold</label>
            <Input
              type="number"
              min={0}
              value={lowStockThreshold}
              onChange={e => setLowStockThreshold(e.target.value)}
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
            Create Gift
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ── Edit Gift Modal ── */
function EditGiftModal({
  gift,
  onClose,
  onSaved,
}: {
  gift: CampaignGift;
  onClose: () => void;
  onSaved: (updated: CampaignGift) => void;
}) {
  const [giftName, setGiftName] = useState(gift.giftName);
  const [description, setDescription] = useState(gift.description ?? '');
  const [category, setCategory] = useState(gift.category);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!giftName.trim()) {
      setError('Gift name is required.');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await updateCampaignGift(gift.giftId, {
        version: gift.version,
        giftName: giftName.trim(),
        description: description.trim(),
        category,
      });
      notifyToast('Gift updated successfully.', 'success');
      onSaved(updated);
    } catch (err) {
      setError(errMsg(err, 'Failed to update gift.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={`Edit Gift (${gift.giftCode})`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700 text-xs">{error}</div>}
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">Gift Name *</label>
          <Input value={giftName} onChange={e => setGiftName(e.target.value)} required />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">Category</label>
          <Select value={category} onChange={e => setCategory(e.target.value)}>
            {GIFT_CATEGORIES.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">Description</label>
          <Textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
            Save Changes
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ── Stock Adjustment & Threshold Modal ── */
function StockModal({
  gift,
  onClose,
  onUpdated,
}: {
  gift: CampaignGift;
  onClose: () => void;
  onUpdated: (inv: CampaignGift['inventory']) => void;
}) {
  const [adjustmentType, setAdjustmentType] = useState<GiftStockAdjustmentType>('ADD');
  const [quantity, setQuantity] = useState('10');
  const [reason, setReason] = useState('');
  const [threshold, setThreshold] = useState(String(gift.inventory.lowStockThreshold));
  const [adjusting, setAdjusting] = useState(false);
  const [savingThreshold, setSavingThreshold] = useState(false);
  const [error, setError] = useState('');

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Quantity must be greater than 0.');
      return;
    }
    if (!reason.trim()) {
      setError('Reason is required.');
      return;
    }
    setAdjusting(true);
    try {
      const inv = await adjustCampaignGiftStock(gift.giftId, {
        adjustmentType,
        quantity: qty,
        reason: reason.trim(),
        idempotencyKey: `gift-stock-${gift.giftId}-${uuidv4()}`,
      });
      onUpdated(inv);
      setReason('');
      notifyToast(`Stock ${adjustmentType === 'ADD' ? 'added' : 'removed'} successfully.`, 'success');
    } catch (err) {
      setError(errMsg(err, 'Failed to adjust stock.'));
    } finally {
      setAdjusting(false);
    }
  };

  const handleSaveThreshold = async () => {
    setError('');
    const val = Number(threshold);
    if (!Number.isFinite(val) || val < 0) {
      setError('Threshold must be 0 or greater.');
      return;
    }
    setSavingThreshold(true);
    try {
      const inv = await updateCampaignGiftStockThreshold(gift.giftId, {
        lowStockThreshold: val,
      });
      onUpdated(inv);
      notifyToast('Low stock threshold updated.', 'success');
    } catch (err) {
      setError(errMsg(err, 'Failed to update threshold.'));
    } finally {
      setSavingThreshold(false);
    }
  };

  const inv = gift.inventory;

  return (
    <ModalShell title={`Manage Stock — ${gift.giftName}`} onClose={onClose}>
      <div className="space-y-4">
        {error && <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700 text-xs">{error}</div>}

        <div className="grid grid-cols-4 gap-2 text-center bg-zinc-50 border border-zinc-200 rounded-lg p-2.5">
          <div>
            <div className="text-[11px] text-zinc-500">Available</div>
            <div className="text-sm font-semibold text-zinc-900">{inv.availableQuantity}</div>
          </div>
          <div>
            <div className="text-[11px] text-zinc-500">Physical</div>
            <div className="text-sm font-semibold text-zinc-900">{inv.physicalStockQuantity}</div>
          </div>
          <div>
            <div className="text-[11px] text-zinc-500">Reserved</div>
            <div className="text-sm font-semibold text-zinc-900">{inv.reservedQuantity}</div>
          </div>
          <div>
            <div className="text-[11px] text-zinc-500">Distributed</div>
            <div className="text-sm font-semibold text-zinc-900">{inv.distributedQuantity}</div>
          </div>
        </div>

        <form onSubmit={handleAdjust} className="space-y-3 border-t border-zinc-100 pt-3">
          <div className="text-xs font-semibold text-zinc-700">Stock Adjustment</div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Type</label>
              <Select
                value={adjustmentType}
                onChange={e => setAdjustmentType(e.target.value as GiftStockAdjustmentType)}
              >
                <option value="ADD">ADD</option>
                <option value="REMOVE">REMOVE</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Quantity</label>
              <Input
                type="number"
                min={1}
                value={quantity}
                onChange={e => setQuantity(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-zinc-600 mb-1">Reason *</label>
            <Input
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder={adjustmentType === 'ADD' ? 'New stock received' : 'Damaged books'}
              required
            />
          </div>
          <Button type="submit" size="sm" disabled={adjusting} className="w-full">
            {adjusting && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
            Apply Stock Adjustment
          </Button>
        </form>

        <div className="space-y-2 border-t border-zinc-100 pt-3">
          <div className="text-xs font-semibold text-zinc-700">Low Stock Threshold</div>
          <div className="flex gap-2">
            <Input
              type="number"
              min={0}
              value={threshold}
              onChange={e => setThreshold(e.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingThreshold}
              onClick={() => void handleSaveThreshold()}
            >
              {savingThreshold && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Update
            </Button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

/* ── Gift Images Modal ── */
function ImagesModal({
  gift,
  onClose,
  onImagesUpdated,
}: {
  gift: CampaignGift;
  onClose: () => void;
  onImagesUpdated: (imgs: CampaignGiftImages) => void;
}) {
  const [images, setImages] = useState<CampaignGiftImages>(gift.images ?? {});
  const [loading, setLoading] = useState(true);
  const [uploadingView, setUploadingView] = useState<GiftImageViewType | null>(null);
  const [error, setError] = useState('');

  const fetchImages = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getCampaignGiftImages(gift.giftId);
      setImages(data);
      onImagesUpdated(data);
    } catch (err) {
      setError(errMsg(err, 'Failed to load gift images.'));
    } finally {
      setLoading(false);
    }
  }, [gift.giftId, onImagesUpdated]);

  useEffect(() => {
    void fetchImages();
  }, [fetchImages]);

  const handleFileUpload = async (viewType: GiftImageViewType, file?: File) => {
    if (!file) return;
    setUploadingView(viewType);
    setError('');
    try {
      await uploadCampaignGiftImage(gift.giftId, viewType, file);
      notifyToast(`${viewType} image uploaded.`, 'success');
      await fetchImages();
    } catch (err) {
      setError(errMsg(err, `Failed to upload ${viewType} image.`));
    } finally {
      setUploadingView(null);
    }
  };

  return (
    <ModalShell title={`Gift Images — ${gift.giftName}`} onClose={onClose} wide>
      <div className="space-y-3">
        {error && <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700 text-xs">{error}</div>}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Refreshing image URLs...
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {IMAGE_VIEWS.map(({ key, viewType, label }) => {
            const url = giftImgSrc(images[key]);
            const isUploading = uploadingView === viewType;
            return (
              <div
                key={viewType}
                className="border border-zinc-200 rounded-lg p-2.5 flex flex-col gap-2 bg-zinc-50"
              >
                <div className="text-xs font-medium text-zinc-700 flex items-center justify-between">
                  <span>{label}</span>
                  <span className="text-[10px] text-zinc-400 font-mono">{viewType}</span>
                </div>
                <div className="aspect-square rounded border border-zinc-200 bg-white flex items-center justify-center overflow-hidden">
                  {url ? (
                    <img src={url} alt={`${gift.giftName} ${label}`} className="w-full h-full object-contain" />
                  ) : (
                    <ImageIcon className="w-6 h-6 text-zinc-300" />
                  )}
                </div>
                <label className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-zinc-300 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-700 cursor-pointer">
                  {isUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {url ? 'Replace' : 'Upload'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={isUploading}
                    onChange={e => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleFileUpload(viewType, f);
                    }}
                  />
                </label>
              </div>
            );
          })}
        </div>
      </div>
    </ModalShell>
  );
}

/* ── Lightweight Modal Shell ── */
function ModalShell({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`bg-white rounded-xl border border-zinc-200 shadow-xl w-full ${
          wide ? 'max-w-2xl' : 'max-w-md'
        } max-h-[90vh] overflow-y-auto`}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-100">
          <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-zinc-100 text-zinc-500"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}
