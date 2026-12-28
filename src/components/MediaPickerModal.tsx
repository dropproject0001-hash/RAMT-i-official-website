import React, { useMemo, useState } from 'react';
import { Check, Search, Upload, X } from 'lucide-react';
import { adminSaveMediaAsset } from '../lib/repository';
import { buildStoragePaths, optimizeImageFile, uploadBlobToStorage } from '../lib/mediaUtils';
import { formatUserFacingError } from '../lib/firestoreErrors';
import type { MediaAssetKind, MediaAssetRecord, PhotoRecord, ProjectRecord } from '../lib/types';
import { useToast } from '../contexts/ToastContext';
import { SafeImage } from './SafeImage';

interface MediaPickerModalProps {
  open: boolean;
  title?: string;
  mediaAssets: MediaAssetRecord[];
  photos: PhotoRecord[];
  projects: ProjectRecord[];
  defaultKind?: MediaAssetKind;
  onSelect: (url: string) => void;
  onClose: () => void;
  onAssetsUpdated?: () => Promise<void>;
}

export const MediaPickerModal: React.FC<MediaPickerModalProps> = ({
  open,
  title = 'Select Media Asset',
  mediaAssets,
  photos,
  projects,
  defaultKind = 'Photo',
  onSelect,
  onClose,
  onAssetsUpdated,
}) => {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<string>('all');
  const [uploading, setUploading] = useState(false);

  const items = useMemo(() => {
    const out: Array<{ id: string; url: string; label: string; kind: string }> = [];
    for (const m of mediaAssets) {
      out.push({ id: `asset-${m.id}`, url: m.url, label: m.label, kind: m.kind });
    }
    for (const p of projects) {
      if (p.logoUrl) out.push({ id: `logo-${p.id}`, url: p.logoUrl, label: `${p.title} Logo`, kind: 'Logo' });
      if (p.bannerUrl) out.push({ id: `ban-${p.id}`, url: p.bannerUrl, label: `${p.title} Banner`, kind: 'Banner' });
    }
    for (const ph of photos) {
      out.push({ id: `ph-${ph.id}`, url: ph.url, label: ph.caption || ph.altText || ph.id, kind: 'Photo' });
    }
    const seen = new Set<string>();
    const q = search.trim().toLowerCase();
    return out.filter((item) => {
      if (seen.has(item.url)) return false;
      seen.add(item.url);
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (q && !`${item.label} ${item.kind}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [mediaAssets, photos, projects, kindFilter, search]);

  const handleUploadNew = async (file: File) => {
    setUploading(true);
    try {
      const opt = await optimizeImageFile(file, defaultKind === 'Logo' ? 640 : 1800);
      const paths = buildStoragePaths();
      const storagePath = paths.siteMedia(file.name);
      const thumbPath = paths.siteMedia(`thumb-${file.name}`);
      const [url, thumbnailUrl] = await Promise.all([
        uploadBlobToStorage(storagePath, opt.blob, opt.mimeType),
        uploadBlobToStorage(thumbPath, opt.thumbBlob, 'image/webp'),
      ]);
      await adminSaveMediaAsset({
        label: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
        kind: defaultKind,
        url,
        thumbnailUrl,
        storagePath,
        mimeType: opt.mimeType,
        sizeBytes: opt.blob.size,
      });
      if (onAssetsUpdated) await onAssetsUpdated();
      toast.success('Media asset uploaded to library.');
      onSelect(url);
      onClose();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setUploading(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#252D3C] bg-[#0B0E14] shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#252D3C] bg-[#11151D] px-5 py-4">
          <h2 className="font-display text-base sm:text-lg font-semibold text-[#F1F5FA]">{title}</h2>
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#2E8BFF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#52A0FF]">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading…' : 'Upload New'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadNew(file);
                }}
              />
            </label>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#252D3C] bg-[#171C26] text-[#93A0B4] hover:text-white"
              aria-label="Close media picker"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between border-b border-[#252D3C] px-5 py-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6E7C91]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter media assets..."
              className="w-full rounded-md border border-[#252D3C] bg-[#11151D] pl-9 pr-3 py-1.5 text-xs text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {['all', 'Logo', 'Banner', 'Photo', 'Branding'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  kindFilter === k
                    ? 'bg-[#2E8BFF] text-white'
                    : 'border border-[#252D3C] bg-[#11151D] text-[#93A0B4] hover:text-white'
                }`}
              >
                {k === 'all' ? 'All' : k}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {items.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#93A0B4]">
              No matching images found. Upload a new asset above to add it immediately.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item.url);
                    onClose();
                  }}
                  className="group overflow-hidden rounded-lg border border-[#252D3C] bg-[#11151D] text-left hover:border-[#2E8BFF] transition-colors flex flex-col"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-[#252D3C] bg-[#07090D]">
                    <SafeImage src={item.url} alt={item.label} className="h-full w-full object-cover" />
                    <div className="absolute inset-0 bg-[#2E8BFF]/0 group-hover:bg-[#2E8BFF]/15 transition-colors flex items-center justify-center">
                      <span className="opacity-0 group-hover:opacity-100 rounded-md bg-[#07090D]/90 px-2.5 py-1 text-[11px] font-semibold text-white inline-flex items-center gap-1 border border-[#2E8BFF]/60">
                        <Check className="h-3 w-3 text-[#52A0FF]" />
                        Use Image
                      </span>
                    </div>
                  </div>
                  <div className="p-2.5">
                    <div className="text-xs font-medium text-[#E8ECF2] truncate">{item.label}</div>
                    <div className="text-[11px] text-[#6E7C91]">{item.kind}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
