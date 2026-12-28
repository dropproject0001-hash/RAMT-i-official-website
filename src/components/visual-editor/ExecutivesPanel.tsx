import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  buildStoragePaths,
  optimizeImageFile,
  uploadBlobToStorage,
} from '../../lib/mediaUtils';
import { adminSaveMediaAsset } from '../../lib/repository';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import type { VisualExecutiveProfile } from '../../lib/visualConfig';
import { useToast } from '../../contexts/ToastContext';
import { SafeImage } from '../SafeImage';

interface ExecutivesPanelProps {
  executives: VisualExecutiveProfile[];
  onChange: (next: VisualExecutiveProfile[]) => void;
  onOpenLibrary: (execId: string) => void;
  onAssetsUpdated: () => Promise<void>;
}

export const ExecutivesPanel: React.FC<ExecutivesPanelProps> = ({
  executives,
  onChange,
  onOpenLibrary,
  onAssetsUpdated,
}) => {
  const toast = useToast();
  const [activeId, setActiveId] = useState<string>(executives[0]?.id || 'owner');
  const [uploading, setUploading] = useState(false);

  const active = executives.find((e) => e.id === activeId) || executives[0];
  if (!active) return null;

  const updateActive = (patch: Partial<VisualExecutiveProfile>) => {
    onChange(executives.map((e) => (e.id === active.id ? { ...e, ...patch } : e)));
  };

  const handleUploadPortrait = async (file: File) => {
    setUploading(true);
    try {
      const opt = await optimizeImageFile(file, 960, 360);
      const paths = buildStoragePaths();
      const storagePath = paths.siteBranding(`exec-${active.id}-${file.name}`);
      const thumbPath = paths.siteMedia(`thumb-exec-${active.id}-${file.name}`);
      const [url, thumbnailUrl] = await Promise.all([
        uploadBlobToStorage(storagePath, opt.blob, opt.mimeType),
        uploadBlobToStorage(thumbPath, opt.thumbBlob, 'image/webp'),
      ]);
      await adminSaveMediaAsset({
        label: `${active.name} Portrait`,
        kind: 'Branding',
        url,
        thumbnailUrl,
        storagePath,
        mimeType: opt.mimeType,
        sizeBytes: opt.blob.size,
      });
      await onAssetsUpdated();
      updateActive({ avatarUrl: url, focalX: 50, focalY: 28, zoom: 1 });
      toast.success(`Portrait uploaded for ${active.name}. Save & Publish to go live.`);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setUploading(false);
    }
  };

  const initials = active.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="space-y-4 pb-8">
      <div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#22D3EE]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Executive Credentials
        </div>
        <p className="mt-0.5 text-[11px] text-[#93A0B4]">
          Manage Owner & Strategic Partner portraits and verified profiles. Use real photos only.
        </p>
      </div>

      {/* Owner / Partner Tab Switcher (design-inspired) */}
      <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#252D3C] bg-[#0B0E14] p-1">
        {executives.map((exec) => (
          <button
            key={exec.id}
            type="button"
            onClick={() => setActiveId(exec.id)}
            className={`rounded-md py-2 px-2 text-xs font-semibold transition-all truncate ${
              active.id === exec.id
                ? 'bg-[#2E8BFF] text-white shadow-[0_0_16px_rgba(46,139,255,0.4)]'
                : 'text-[#93A0B4] hover:text-white'
            }`}
          >
            {exec.roleBadge === 'OWNER' ? 'Owner Profile' : exec.roleBadge === 'PARTNER' ? 'Partner Profile' : exec.name}
          </button>
        ))}
      </div>

      {/* Avatar Ring Frame & Controls */}
      <div className="rounded-xl border border-[#22D3EE]/35 bg-[#0B0E14] p-3.5 space-y-3">
        <div className="flex items-center gap-3.5">
          <div className="ramti-avatar-ring rounded-full p-[2px] shrink-0">
            <div className="h-20 w-20 rounded-full overflow-hidden bg-[#060B14] border-2 border-[#060B14] flex items-center justify-center">
              {active.avatarUrl ? (
                <SafeImage
                  src={active.avatarUrl}
                  alt={active.name}
                  className="h-full w-full object-cover"
                  style={{
                    objectPosition: `${active.focalX}% ${active.focalY}%`,
                    transform: `scale(${active.zoom})`,
                    transformOrigin: `${active.focalX}% ${active.focalY}%`,
                  }}
                />
              ) : (
                <span className="font-display italic text-xl font-extrabold ramti-brand-silver">
                  {initials || 'RT'}
                </span>
              )}
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <label className="w-full inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md bg-[#2E8BFF] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#52A0FF]">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading…' : 'Upload Portrait'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadPortrait(file);
                  e.target.value = '';
                }}
              />
            </label>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => onOpenLibrary(active.id)}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-[#252D3C] bg-[#11151D] py-1.5 text-[11px] font-medium text-[#E8ECF2] hover:border-[#22D3EE]"
              >
                <ImageIcon className="h-3 w-3 text-[#22D3EE]" />
                Gallery
              </button>
              {active.avatarUrl && (
                <button
                  type="button"
                  onClick={() => updateActive({ avatarUrl: '', focalX: 50, focalY: 30, zoom: 1 })}
                  title="Remove photo (restore monogram)"
                  className="inline-flex items-center justify-center rounded-md border border-[#252D3C] bg-[#11151D] px-2 py-1.5 text-red-400 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              {active.originalAvatarUrl && active.avatarUrl !== active.originalAvatarUrl && (
                <button
                  type="button"
                  onClick={() => updateActive({ avatarUrl: active.originalAvatarUrl || '' })}
                  title="Restore previous portrait"
                  className="inline-flex items-center justify-center rounded-md border border-[#252D3C] bg-[#11151D] px-2 py-1.5 text-[#93A0B4] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {active.avatarUrl && (
          <div className="grid grid-cols-3 gap-2 text-[10px] text-[#93A0B4] pt-1 border-t border-[#1F314D]">
            <label>
              X ({active.focalX}%)
              <input
                type="range"
                min={0}
                max={100}
                value={active.focalX}
                onChange={(e) => updateActive({ focalX: Number(e.target.value) })}
                className="w-full accent-[#22D3EE]"
              />
            </label>
            <label>
              Y ({active.focalY}%)
              <input
                type="range"
                min={0}
                max={100}
                value={active.focalY}
                onChange={(e) => updateActive({ focalY: Number(e.target.value) })}
                className="w-full accent-[#22D3EE]"
              />
            </label>
            <label>
              Zoom ({active.zoom.toFixed(1)}×)
              <input
                type="range"
                min={1}
                max={2.2}
                step={0.05}
                value={active.zoom}
                onChange={(e) => updateActive({ zoom: Number(e.target.value) })}
                className="w-full accent-[#22D3EE]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Profile Fields */}
      <div className="space-y-2.5 text-[11px] text-[#93A0B4]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#F1F5FA]">Profile Details</span>
          <button
            type="button"
            onClick={() => updateActive({ visible: !active.visible })}
            className="inline-flex items-center gap-1 rounded border border-[#252D3C] bg-[#0B0E14] px-2 py-1 text-[10px] text-[#E8ECF2]"
          >
            {active.visible ? <Eye className="h-3 w-3 text-[#22D3EE]" /> : <EyeOff className="h-3 w-3" />}
            {active.visible ? 'Visible' : 'Hidden'}
          </button>
        </div>

        <label className="block">
          Full Name
          <input
            type="text"
            value={active.name}
            onChange={(e) => updateActive({ name: e.target.value })}
            className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>
        <label className="block">
          Designation
          <input
            type="text"
            value={active.designation}
            onChange={(e) => updateActive({ designation: e.target.value })}
            className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>
        <label className="block">
          Category
          <input
            type="text"
            value={active.category}
            onChange={(e) => updateActive({ category: e.target.value })}
            className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>
        <label className="block">
          Official Email (optional)
          <input
            type="email"
            value={active.email}
            onChange={(e) => updateActive({ email: e.target.value })}
            placeholder="Leave blank if private"
            className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>
        <label className="block">
          Summary
          <textarea
            rows={3}
            value={active.summary}
            onChange={(e) => updateActive({ summary: e.target.value })}
            className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>
        <label className="block">
          Responsibilities
          <input
            type="text"
            value={active.responsibilities}
            onChange={(e) => updateActive({ responsibilities: e.target.value })}
            className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>

        <div className="space-y-1.5 pt-2 border-t border-[#252D3C]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#C8D3E3]">Verified Credentials List</span>
            <button
              type="button"
              disabled={active.credentials.length >= 10}
              onClick={() => updateActive({ credentials: [...active.credentials, 'New verified role or contribution'] })}
              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#22D3EE] hover:text-white disabled:opacity-40"
            >
              <Plus className="h-3 w-3" /> Add
            </button>
          </div>
          {active.credentials.map((cred, idx) => (
            <div key={idx} className="flex items-center gap-1.5">
              <input
                type="text"
                value={cred}
                onChange={(e) => {
                  const next = active.credentials.slice();
                  next[idx] = e.target.value;
                  updateActive({ credentials: next });
                }}
                className="flex-1 rounded border border-[#252D3C] bg-[#0B0E14] px-2 py-1 text-[11px] text-[#E8ECF2]"
              />
              <button
                type="button"
                onClick={() =>
                  updateActive({ credentials: active.credentials.filter((_, i) => i !== idx) })
                }
                className="p-1 text-red-400 hover:text-red-300"
                title="Remove entry"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
