import React, { useMemo, useState } from 'react';
import { Copy, FolderSync, HardDrive, Search, Trash2, UploadCloud } from 'lucide-react';
import { adminDeleteMediaAsset, adminSaveMediaAsset } from '../../lib/repository';
import {
  buildStoragePaths,
  optimizeImageFile,
  removeFromStorage,
  uploadBlobToStorage,
} from '../../lib/mediaUtils';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import type { MediaAssetKind, MediaAssetRecord, PhotoRecord, ProjectRecord } from '../../lib/types';
import { useToast } from '../../contexts/ToastContext';
import { SafeImage } from '../../components/SafeImage';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { GoogleDriveBrowser } from '../../components/GoogleDriveBrowser';
import { DriveStorageQuotaWidget } from '../../components/DriveStorageQuotaWidget';

interface AdminMediaLibraryProps {
  mediaAssets: MediaAssetRecord[];
  photos: PhotoRecord[];
  projects: ProjectRecord[];
  onRefresh: () => Promise<void>;
}

export const AdminMediaLibrary: React.FC<AdminMediaLibraryProps> = ({
  mediaAssets,
  photos,
  projects,
  onRefresh,
}) => {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'local' | 'drive'>('local');
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<string>('all');
  const [uploadKind, setUploadKind] = useState<MediaAssetKind>('Branding');
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MediaAssetRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const items = useMemo(() => {
    const out: Array<{
      id: string;
      url: string;
      label: string;
      kind: string;
      standaloneAsset?: MediaAssetRecord;
    }> = [];
    for (const m of mediaAssets) {
      out.push({ id: `asset-${m.id}`, url: m.url, label: m.label, kind: m.kind, standaloneAsset: m });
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

  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Asset URL copied to clipboard.');
    } catch {
      toast.error('Clipboard access denied.');
    }
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setUploading(true);
    let count = 0;
    try {
      const paths = buildStoragePaths();
      for (const file of files) {
        const opt = await optimizeImageFile(file, uploadKind === 'Logo' ? 640 : 1800);
        const storagePath = paths.siteMedia(file.name);
        const thumbPath = paths.siteMedia(`thumb-${file.name}`);
        const [url, thumbnailUrl] = await Promise.all([
          uploadBlobToStorage(storagePath, opt.blob, opt.mimeType),
          uploadBlobToStorage(thumbPath, opt.thumbBlob, 'image/webp'),
        ]);
        await adminSaveMediaAsset({
          label: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
          kind: uploadKind,
          url,
          thumbnailUrl,
          storagePath,
          mimeType: opt.mimeType,
          sizeBytes: opt.blob.size,
        });
        count += 1;
      }
      toast.success(`Uploaded ${count} asset${count === 1 ? '' : 's'} to Media Library.`);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setUploading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await adminDeleteMediaAsset(deleteTarget.id, deleteTarget.label);
      await removeFromStorage(deleteTarget.storagePath);
      toast.success(`Deleted "${deleteTarget.label}".`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            Media Library
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            {activeTab === 'local'
              ? (
                <>
                  Unified asset inventory across standalone branding uploads, project logos, banners, and gallery photos (<span className="font-mono-nums">{items.length}</span> shown).
                </>
              )
              : 'Browse, upload, organize, rename, preview, and trash assets inside your dedicated RAMTi Innovation Hub Google Drive folder.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-md border border-[#252D3C] bg-[#0B0E14] p-0.5 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('local')}
              data-testid="media-tab-local"
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'local' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'
              }`}
            >
              <HardDrive className="h-3.5 w-3.5" />
              Local Library
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('drive')}
              data-testid="media-tab-drive"
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'drive' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'
              }`}
            >
              <FolderSync className="h-3.5 w-3.5" />
              Google Drive
            </button>
          </div>

          {activeTab === 'local' && (
            <>
              <select
                value={uploadKind}
                onChange={(e) => setUploadKind(e.target.value as MediaAssetKind)}
                aria-label="Asset kind for upload"
                className="rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-2 text-xs text-[#E8ECF2]"
              >
                <option value="Branding">Branding</option>
                <option value="Logo">Logo</option>
                <option value="Banner">Banner</option>
                <option value="Photo">Photo</option>
              </select>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] whitespace-nowrap shrink-0">
                <UploadCloud className="h-4 w-4" />
                {uploading ? 'Uploading…' : 'Upload Assets'}
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => void handleUploadFiles(e.target.files)}
                />
              </label>
            </>
          )}
        </div>
      </div>

      {activeTab === 'drive' ? (
        <div className="space-y-4">
          <DriveStorageQuotaWidget />
          <GoogleDriveBrowser defaultFolder="mediaLibrary" />
        </div>
      ) : (
        <>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6E7C91]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search media labels..."
            className="w-full rounded-md border border-[#252D3C] bg-[#11151D] pl-9 pr-3 py-2 text-sm text-[#E8ECF2] placeholder:text-[#6E7C91] focus:border-[#2E8BFF] focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {['all', 'Branding', 'Logo', 'Banner', 'Photo'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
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

      {items.length === 0 ? (
        <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-12 text-center text-sm text-[#93A0B4]">
          No media assets match your filter.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {items.map((item) => (
            <div key={item.id} className="overflow-hidden rounded-lg border border-[#252D3C] bg-[#11151D] flex flex-col">
              <div className="aspect-[4/3] overflow-hidden border-b border-[#252D3C] bg-[#07090D]">
                <SafeImage src={item.url} alt={item.label} className="h-full w-full object-cover" />
              </div>
              <div className="p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#E8ECF2] truncate">{item.label}</div>
                  <div className="text-[11px] text-[#6E7C91]">{item.kind}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void copyUrl(item.url)}
                    className="p-1.5 rounded text-[#93A0B4] hover:text-white hover:bg-[#252D3C]"
                    title="Copy URL"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  {item.standaloneAsset && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item.standaloneAsset!)}
                      className="p-1.5 rounded text-[#93A0B4] hover:text-red-400 hover:bg-[#252D3C]"
                      title="Delete uploaded asset"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Media Asset"
        description={`Delete "${deleteTarget?.label || ''}" from the standalone Media Library?`}
        confirmLabel="Delete Asset"
        destructive
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
