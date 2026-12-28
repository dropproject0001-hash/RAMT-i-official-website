import React, { useState } from 'react';
import { Image as ImageIcon, RotateCcw, Trash2, Upload } from 'lucide-react';
import {
  buildStoragePaths,
  optimizeImageFile,
  uploadBlobToStorage,
} from '../../lib/mediaUtils';
import { adminSaveMediaAsset } from '../../lib/repository';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import type { VisualBrandConfig, VisualMediaConfig, VisualSectionConfig } from '../../lib/visualConfig';
import { useToast } from '../../contexts/ToastContext';
import { SafeImage } from '../SafeImage';

interface MediaManagerPanelProps {
  brand: VisualBrandConfig;
  sections: VisualSectionConfig[];
  onChangeBrand: (patch: Partial<VisualBrandConfig>) => void;
  onChangeSectionMedia: (sectionId: string, patch: Partial<VisualMediaConfig>) => void;
  onOpenLibrary: (target: { kind: 'logo' } | { kind: 'section'; sectionId: string }) => void;
  onAssetsUpdated: () => Promise<void>;
}

export const MediaManagerPanel: React.FC<MediaManagerPanelProps> = ({
  brand,
  sections,
  onChangeBrand,
  onChangeSectionMedia,
  onOpenLibrary,
  onAssetsUpdated,
}) => {
  const toast = useToast();
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const mediaSections = sections.filter((s) => Boolean(s.media));

  const handleUpload = async (
    file: File,
    key: string,
    target: { kind: 'logo' } | { kind: 'section'; sectionId: string },
  ) => {
    setUploadingKey(key);
    try {
      const opt = await optimizeImageFile(file, target.kind === 'logo' ? 640 : 1800);
      const paths = buildStoragePaths();
      const storagePath =
        target.kind === 'logo' ? paths.siteBranding(file.name) : paths.siteBanner(file.name);
      const thumbPath = paths.siteMedia(`thumb-${file.name}`);
      const [url, thumbnailUrl] = await Promise.all([
        uploadBlobToStorage(storagePath, opt.blob, opt.mimeType),
        uploadBlobToStorage(thumbPath, opt.thumbBlob, 'image/webp'),
      ]);
      await adminSaveMediaAsset({
        label: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
        kind: target.kind === 'logo' ? 'Branding' : 'Banner',
        url,
        thumbnailUrl,
        storagePath,
        mimeType: opt.mimeType,
        sizeBytes: opt.blob.size,
      });
      await onAssetsUpdated();
      if (target.kind === 'logo') {
        onChangeBrand({ logoUrl: url });
      } else {
        onChangeSectionMedia(target.sectionId, { url });
      }
      toast.success('Image uploaded and applied to draft.');
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setUploadingKey(null);
    }
  };

  return (
    <div className="space-y-4 pb-8">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91]">
          Images & Cover Manager
        </div>
        <p className="mt-0.5 text-[11px] text-[#93A0B4]">
          Upload new photos, pick from Media Library, adjust crop focus, zoom, and overlays.
        </p>
      </div>

      {/* Brand Logo Slot */}
      <div className="rounded-lg border border-[#252D3C] bg-[#0B0E14] p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#F1F5FA]">Header Brand Logo</span>
          <span className="text-[10px] text-[#6E7C91]">Optional</span>
        </div>
        <div className="h-16 w-full overflow-hidden rounded border border-[#252D3C] bg-[#07090D] flex items-center justify-center">
          {brand.logoUrl ? (
            <SafeImage src={brand.logoUrl} alt={brand.wordmark} className="max-h-14 w-auto object-contain" />
          ) : (
            <span className="font-display italic font-extrabold text-xl ramti-brand-silver">
              {brand.wordmark}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <label className="flex-1 inline-flex cursor-pointer items-center justify-center gap-1 rounded border border-[#252D3C] bg-[#11151D] px-2 py-1.5 text-[11px] font-medium text-[#E8ECF2] hover:border-[#22D3EE]">
            <Upload className="h-3 w-3 text-[#22D3EE]" />
            {uploadingKey === 'logo' ? 'Uploading…' : 'Upload'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              disabled={uploadingKey !== null}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUpload(file, 'logo', { kind: 'logo' });
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => onOpenLibrary({ kind: 'logo' })}
            className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-[#252D3C] bg-[#11151D] px-2 py-1.5 text-[11px] font-medium text-[#E8ECF2] hover:border-[#22D3EE]"
          >
            <ImageIcon className="h-3 w-3 text-[#22D3EE]" />
            Library
          </button>
          {brand.logoUrl && (
            <button
              type="button"
              onClick={() => onChangeBrand({ logoUrl: '' })}
              className="inline-flex items-center justify-center rounded border border-[#252D3C] bg-[#11151D] px-2 py-1.5 text-red-400 hover:text-red-300"
              title="Remove image logo (use RAMTi wordmark)"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Section Media Slots */}
      {mediaSections.map((sec) => {
        const media = sec.media!;
        return (
          <div key={sec.id} className="rounded-lg border border-[#252D3C] bg-[#0B0E14] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#F1F5FA] truncate">{sec.label}</span>
              <span className="text-[10px] text-[#6E7C91] shrink-0">{sec.type}</span>
            </div>

            <div className="relative aspect-[16/9] w-full overflow-hidden rounded border border-[#252D3C] bg-[#07090D]">
              <SafeImage
                src={media.url}
                alt={media.alt}
                className={`h-full w-full ${media.objectFit === 'contain' ? 'object-contain' : 'object-cover'}`}
                style={{
                  objectPosition: `${media.focalX}% ${media.focalY}%`,
                  transform: `scale(${media.zoom})`,
                  transformOrigin: `${media.focalX}% ${media.focalY}%`,
                }}
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{ backgroundColor: media.overlayColor, opacity: media.overlayOpacity }}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <label className="flex-1 inline-flex cursor-pointer items-center justify-center gap-1 rounded border border-[#252D3C] bg-[#11151D] px-2 py-1.5 text-[11px] font-medium text-[#E8ECF2] hover:border-[#22D3EE]">
                <Upload className="h-3 w-3 text-[#22D3EE]" />
                {uploadingKey === sec.id ? 'Uploading…' : 'Upload'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploadingKey !== null}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleUpload(file, sec.id, { kind: 'section', sectionId: sec.id });
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => onOpenLibrary({ kind: 'section', sectionId: sec.id })}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-[#252D3C] bg-[#11151D] px-2 py-1.5 text-[11px] font-medium text-[#E8ECF2] hover:border-[#22D3EE]"
              >
                <ImageIcon className="h-3 w-3 text-[#22D3EE]" />
                Library
              </button>
              {media.originalUrl && media.url !== media.originalUrl && (
                <button
                  type="button"
                  onClick={() => onChangeSectionMedia(sec.id, { url: media.originalUrl, focalX: 50, focalY: 50, zoom: 1 })}
                  className="inline-flex items-center justify-center rounded border border-[#252D3C] bg-[#11151D] px-2 py-1.5 text-[#93A0B4] hover:text-white"
                  title="Restore original image"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
              {media.url && (
                <button
                  type="button"
                  onClick={() => onChangeSectionMedia(sec.id, { url: '' })}
                  className="inline-flex items-center justify-center rounded border border-[#252D3C] bg-[#11151D] px-2 py-1.5 text-red-400 hover:text-red-300"
                  title="Remove image"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] text-[#93A0B4]">
              <label>
                Fit
                <select
                  value={media.objectFit}
                  onChange={(e) =>
                    onChangeSectionMedia(sec.id, { objectFit: e.target.value as 'cover' | 'contain' })
                  }
                  className="mt-1 w-full rounded border border-[#252D3C] bg-[#11151D] px-1.5 py-1 text-xs text-[#E8ECF2]"
                >
                  <option value="cover">Cover Crop</option>
                  <option value="contain">Contain Full</option>
                </select>
              </label>
              <label>
                Ratio
                <select
                  value={media.aspectRatio}
                  onChange={(e) =>
                    onChangeSectionMedia(sec.id, {
                      aspectRatio: e.target.value as VisualMediaConfig['aspectRatio'],
                    })
                  }
                  className="mt-1 w-full rounded border border-[#252D3C] bg-[#11151D] px-1.5 py-1 text-xs text-[#E8ECF2]"
                >
                  <option value="auto">Auto</option>
                  <option value="16/10">16:10</option>
                  <option value="16/9">16:9</option>
                  <option value="4/3">4:3</option>
                  <option value="21/9">21:9</option>
                </select>
              </label>
            </div>

            <div className="space-y-1.5 text-[11px] text-[#93A0B4]">
              <label className="block">
                <span className="flex justify-between">
                  <span>Focal X</span>
                  <span className="font-mono-nums">{media.focalX}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={media.focalX}
                  onChange={(e) => onChangeSectionMedia(sec.id, { focalX: Number(e.target.value) })}
                  className="w-full accent-[#22D3EE]"
                />
              </label>
              <label className="block">
                <span className="flex justify-between">
                  <span>Focal Y</span>
                  <span className="font-mono-nums">{media.focalY}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={media.focalY}
                  onChange={(e) => onChangeSectionMedia(sec.id, { focalY: Number(e.target.value) })}
                  className="w-full accent-[#22D3EE]"
                />
              </label>
              <label className="block">
                <span className="flex justify-between">
                  <span>Zoom</span>
                  <span className="font-mono-nums">{media.zoom.toFixed(2)}×</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={2}
                  step={0.02}
                  value={media.zoom}
                  onChange={(e) => onChangeSectionMedia(sec.id, { zoom: Number(e.target.value) })}
                  className="w-full accent-[#22D3EE]"
                />
              </label>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span>Overlay Opacity</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={media.overlayColor}
                    onChange={(e) => onChangeSectionMedia(sec.id, { overlayColor: e.target.value.toUpperCase() })}
                    className="h-5 w-6 rounded border border-[#252D3C] bg-transparent p-0"
                  />
                  <span className="font-mono-nums w-8 text-right">{Math.round(media.overlayOpacity * 100)}%</span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={0.95}
                step={0.05}
                value={media.overlayOpacity}
                onChange={(e) => onChangeSectionMedia(sec.id, { overlayOpacity: Number(e.target.value) })}
                className="w-full accent-[#22D3EE]"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
