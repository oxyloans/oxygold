import { useEffect, useId, useState } from 'react';
import { Eye, FileImage, Plus, Trash2, Upload } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { previewCampaignBanner } from './campaignApi';
import type { CampaignBanner } from './operations';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from './ui/card';
import { Input } from './ui/input';

export interface QueuedBanner {
  id: string;
  file: File;
  displayOrder: number;
  altText: string;
  active: boolean;
  previewUrl: string;
}

export function BannerManager({
  campaignId,
  existingBanners,
  queuedBanners,
  removedBannerIds,
  disabled = false,
  onQueueChange,
  onToggleRemoveExisting,
}: {
  campaignId?: number;
  existingBanners: CampaignBanner[];
  queuedBanners: QueuedBanner[];
  removedBannerIds: number[];
  disabled?: boolean;
  onQueueChange: (items: QueuedBanner[]) => void;
  onToggleRemoveExisting: (bannerId: number) => void;
}) {
  const hint = useId();
  const fileInputId = useId();
  const [altText, setAltText] = useState('');
  const [displayOrder, setDisplayOrder] = useState(
    () => existingBanners.length + queuedBanners.length,
  );
  const [previewUrls, setPreviewUrls] = useState<
    Record<number, { url: string; error?: string }>
  >({});
  const [loadingPreview, setLoadingPreview] = useState<number | null>(null);

  useEffect(() => {
    setDisplayOrder(existingBanners.length + queuedBanners.length);
  }, [existingBanners.length, queuedBanners.length]);

  async function loadPreview(bannerId: number) {
    if (!campaignId) return;
    setLoadingPreview(bannerId);
    try {
      const res = await previewCampaignBanner(campaignId, bannerId);
      setPreviewUrls((prev) => ({ ...prev, [bannerId]: { url: res.url } }));
    } catch (err) {
      setPreviewUrls((prev) => ({
        ...prev,
        [bannerId]: {
          url: '',
          error: err instanceof Error ? err.message : 'Unable to load preview.',
        },
      }));
    } finally {
      setLoadingPreview(null);
    }
  }

  function handleFilePicked(file?: File) {
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    onQueueChange([
      ...queuedBanners,
      {
        id: uuidv4(),
        file,
        displayOrder,
        altText: altText.trim(),
        active: true,
        previewUrl,
      },
    ]);
    setAltText('');
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Campaign Banners</CardTitle>
          <CardDescription className="mt-1">
            Upload PNG, JPEG or WebP banners (max 5 MB). New files upload
            automatically on save.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {existingBanners.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Saved Banners ({existingBanners.length})
            </h3>
            <div className="space-y-2">
              {existingBanners.map((banner) => {
                const markedRemove = removedBannerIds.includes(banner.id);
                const preview = previewUrls[banner.id];
                return (
                  <div
                    key={banner.id}
                    className={`rounded-xl border border-purple-100 bg-purple-50/30 p-3 ${
                      markedRemove ? 'opacity-55 line-through' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="truncate text-sm text-slate-900">
                            {banner.originalFilename || `Banner #${banner.id}`}
                          </strong>
                          <Badge variant={banner.active ? 'success' : 'secondary'}>
                            {banner.active ? 'Active' : 'Inactive'}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-500">
                          Order {banner.displayOrder}
                          {banner.altText ? ` · ${banner.altText}` : ''}
                        </p>
                        {preview?.error && (
                          <p className="text-xs text-rose-600">{preview.error}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {campaignId && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={loadingPreview === banner.id}
                            onClick={() => void loadPreview(banner.id)}
                          >
                            <Eye size={14} />
                            {loadingPreview === banner.id
                              ? 'Loading…'
                              : 'Preview'}
                          </Button>
                        )}
                        {!disabled && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => onToggleRemoveExisting(banner.id)}
                          >
                            <Trash2 size={14} />
                            {markedRemove ? 'Undo remove' : 'Remove'}
                          </Button>
                        )}
                      </div>
                    </div>
                    {preview?.url && (
                      <img
                        src={preview.url}
                        alt={banner.altText || 'Campaign banner preview'}
                        className="mt-3 max-h-64 w-full rounded-lg border border-slate-200 object-contain"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {queuedBanners.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Queued for Upload ({queuedBanners.length})
            </h3>
            <div className="space-y-2">
              {queuedBanners.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-100 bg-purple-50/30 p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={item.previewUrl}
                      alt={item.altText || item.file.name}
                      className="h-12 w-20 shrink-0 rounded-lg border border-slate-200 object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.file.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        Order {item.displayOrder}
                        {item.altText ? ` · ${item.altText}` : ''}
                      </p>
                    </div>
                  </div>
                  {!disabled && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        URL.revokeObjectURL(item.previewUrl);
                        onQueueChange(
                          queuedBanners.filter((q) => q.id !== item.id),
                        );
                      }}
                    >
                      <Trash2 size={14} />
                      Remove
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {!disabled && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Display Order
              </label>
              <Input
                type="number"
                min={0}
                value={displayOrder}
                onChange={(e) =>
                  setDisplayOrder(Math.max(0, Number(e.target.value) || 0))
                }
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Alt Text (Optional)
              </label>
              <Input
                type="text"
                maxLength={300}
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder="e.g. Festive Silver Campaign"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor={fileInputId}
                className="text-xs font-semibold text-slate-700"
              >
                Add Banner Image
              </label>
              <label
                htmlFor={fileInputId}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-[#d8d0e8] bg-[#faf8fd] px-4 py-3 transition-colors hover:border-[#6339b4] hover:bg-[#f3eefb]"
              >
                <Input
                  id={fileInputId}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  aria-describedby={hint}
                  className="sr-only"
                  onChange={(e) => {
                    handleFilePicked(e.currentTarget.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#efe9fa] text-[#6339b4]">
                    <FileImage size={19} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#231b37]">
                      Choose an image to queue
                    </p>
                    <p id={hint} className="text-xs text-[#635a73]">
                      PNG, JPEG or WebP (max 5 MB)
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(fileInputId)?.click();
                  }}
                  className="shrink-0 text-[#6339b4]"
                >
                  <Upload size={14} aria-hidden="true" />
                  <Plus size={13} aria-hidden="true" />
                  <span>Browse</span>
                </Button>
              </label>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
