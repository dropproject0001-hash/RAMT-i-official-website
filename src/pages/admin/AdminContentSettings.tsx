import React, { useState } from 'react';
import { Upload, Save, Plus, X, FolderOpen } from 'lucide-react';
import { adminSaveSiteSettings } from '../../lib/repository';
import { buildStoragePaths, optimizeImageFile, uploadBlobToStorage } from '../../lib/mediaUtils';
import { firebaseProjectId, firestoreDatabaseId, storageBucketName } from '../../lib/firebase';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import type {
  MediaAssetRecord,
  PhotoRecord,
  ProjectRecord,
  SiteSettingsRecord,
} from '../../lib/types';
import { useToast } from '../../contexts/ToastContext';
import { MediaPickerModal } from '../../components/MediaPickerModal';
import { StorageDiagnosticsPanel } from '../../components/StorageDiagnosticsPanel';

interface AdminContentSettingsProps {
  mode: 'content' | 'settings';
  settings: SiteSettingsRecord;
  mediaAssets: MediaAssetRecord[];
  photos: PhotoRecord[];
  projects: ProjectRecord[];
  onRefresh: () => Promise<void>;
}

export const AdminContentSettings: React.FC<AdminContentSettingsProps> = ({
  mode,
  settings,
  mediaAssets,
  photos,
  projects,
  onRefresh,
}) => {
  const toast = useToast();
  const [draft, setDraft] = useState<SiteSettingsRecord>(settings);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const handleBannerUpload = async (file: File) => {
    setUploading(true);
    try {
      const opt = await optimizeImageFile(file, 1920);
      const path = buildStoragePaths().siteBanner(file.name);
      const url = await uploadBlobToStorage(path, opt.blob, opt.mimeType);
      setDraft((prev) => ({ ...prev, heroBannerUrl: url }));
      toast.success('Hero banner uploaded.');
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminSaveSiteSettings(draft, 'public');
      toast.success('Website content saved and live on Public Hub.');
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'settings') {
    return (
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            System Settings
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Environment configuration, backend bindings, Storage bucket diagnostics, and progressive web app status.
          </p>
        </div>

        <div className="rounded-lg border border-[#252D3C] bg-[#11151D] divide-y divide-[#1F2736] text-sm">
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-[#93A0B4]">Firebase Project ID</span>
            <span className="font-mono-nums text-[#F1F5FA]">{firebaseProjectId}</span>
          </div>
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-[#93A0B4]">Cloud Firestore Database</span>
            <span className="font-mono-nums text-[#F1F5FA] break-all">{firestoreDatabaseId}</span>
          </div>
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-[#93A0B4]">Firebase Storage Bucket</span>
            <span className="font-mono-nums text-[#F1F5FA] break-all">{storageBucketName}</span>
          </div>
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-[#93A0B4]">Super Admin Auth Method</span>
            <span className="text-[#F1F5FA]">Google Sign-In (Verified Email Required)</span>
          </div>
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-[#93A0B4]">Progressive Web App (PWA)</span>
            <span className="text-emerald-400">Manifest & Service Worker Active</span>
          </div>
        </div>

        <StorageDiagnosticsPanel />
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            Website Content Management
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Update public headlines, About copy, technology pillars, hero banner, and contact links.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] whitespace-nowrap shrink-0"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>

      <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-6 space-y-5">
        <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">Brand & Hero</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#93A0B4] mb-1">Brand Name</label>
            <input
              required
              value={draft.brandName || ''}
              onChange={(e) => setDraft({ ...draft, brandName: e.target.value })}
              className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#93A0B4] mb-1">Location Label</label>
            <input
              value={draft.location || ''}
              onChange={(e) => setDraft({ ...draft, location: e.target.value })}
              className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#93A0B4] mb-1">Hero Headline</label>
          <input
            value={draft.heroTitle || ''}
            onChange={(e) => setDraft({ ...draft, heroTitle: e.target.value })}
            className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#93A0B4] mb-1">Hero Subtitle</label>
          <textarea
            rows={2}
            value={draft.heroSubtitle || ''}
            onChange={(e) => setDraft({ ...draft, heroSubtitle: e.target.value })}
            className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
          />
        </div>
        <div className="space-y-2">
          <label className="block text-xs font-medium text-[#93A0B4]">Hero Banner URL</label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={draft.heroBannerUrl || ''}
              onChange={(e) => setDraft({ ...draft, heroBannerUrl: e.target.value })}
              className="flex-1 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
            />
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 shrink-0">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading…' : 'Upload Banner'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleBannerUpload(file);
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="inline-flex items-center gap-2 rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs font-medium text-[#52A0FF] hover:border-[#2E8BFF]/60 shrink-0"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Browse Media
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-6 space-y-5">
        <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">Introduction & About</h2>
        <div>
          <label className="block text-xs font-medium text-[#93A0B4] mb-1">Introduction Headline</label>
          <input
            value={draft.hubIntroTitle || ''}
            onChange={(e) => setDraft({ ...draft, hubIntroTitle: e.target.value })}
            className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#93A0B4] mb-1">Introduction Body</label>
          <textarea
            rows={3}
            value={draft.hubIntroBody || ''}
            onChange={(e) => setDraft({ ...draft, hubIntroBody: e.target.value })}
            className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#93A0B4] mb-1">About Headline</label>
          <input
            value={draft.aboutTitle || ''}
            onChange={(e) => setDraft({ ...draft, aboutTitle: e.target.value })}
            className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#93A0B4] mb-1">About Narrative</label>
          <textarea
            rows={4}
            value={draft.aboutBody || ''}
            onChange={(e) => setDraft({ ...draft, aboutBody: e.target.value })}
            className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
          />
        </div>
      </div>

      <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-6 space-y-5">
        <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">Direct Contact & Links</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#93A0B4] mb-1">Public Email</label>
            <input
              type="email"
              value={draft.contactEmail || ''}
              onChange={(e) => setDraft({ ...draft, contactEmail: e.target.value })}
              className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#93A0B4] mb-1">Public Phone (Optional)</label>
            <input
              value={draft.contactPhone || ''}
              onChange={(e) => setDraft({ ...draft, contactPhone: e.target.value })}
              className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-[#93A0B4]">External / Social Links</label>
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  socialLinks: [...(draft.socialLinks || []), { label: '', url: '' }],
                })
              }
              className="inline-flex items-center gap-1 text-xs text-[#52A0FF] hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add Link
            </button>
          </div>
          {(draft.socialLinks || []).map((link, idx) => (
            <div key={idx} className="flex gap-2">
              <input
                placeholder="Label (e.g. GitHub)"
                value={link.label}
                onChange={(e) => {
                  const next = [...(draft.socialLinks || [])];
                  next[idx] = { ...link, label: e.target.value };
                  setDraft({ ...draft, socialLinks: next });
                }}
                className="w-1/3 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-1.5 text-xs text-[#E8ECF2]"
              />
              <input
                placeholder="https://... or mailto:..."
                value={link.url}
                onChange={(e) => {
                  const next = [...(draft.socialLinks || [])];
                  next[idx] = { ...link, url: e.target.value };
                  setDraft({ ...draft, socialLinks: next });
                }}
                className="flex-1 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-1.5 text-xs text-[#E8ECF2]"
              />
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    socialLinks: (draft.socialLinks || []).filter((_, i) => i !== idx),
                  })
                }
                className="px-2 text-[#93A0B4] hover:text-red-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <MediaPickerModal
        open={pickerOpen}
        title="Select Hero Banner Image"
        mediaAssets={mediaAssets}
        photos={photos}
        projects={projects}
        defaultKind="Banner"
        onSelect={(url) => setDraft((prev) => ({ ...prev, heroBannerUrl: url }))}
        onClose={() => setPickerOpen(false)}
        onAssetsUpdated={onRefresh}
      />
    </form>
  );
};
