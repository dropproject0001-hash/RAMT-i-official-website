import React, { useState } from 'react';
import { Plus, Edit3, Trash2, X, FolderOpen, Upload, Sparkles, Loader2 } from 'lucide-react';
import { auth } from '../../lib/firebase';
import {
  adminSaveUpdate,
  adminDeleteUpdate,
  adminSaveAnnouncement,
  adminDeleteAnnouncement,
} from '../../lib/repository';
import { isScheduledReleaseLive } from '../../lib/hubUtils';
import { buildStoragePaths, optimizeImageFile, uploadBlobToStorage } from '../../lib/mediaUtils';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import type {
  AnnouncementRecord,
  MediaAssetRecord,
  PhotoRecord,
  ProjectRecord,
  PublicationStatus,
  UpdateRecord,
} from '../../lib/types';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { MediaPickerModal } from '../../components/MediaPickerModal';

interface AdminUpdatesAnnouncementsProps {
  updates: UpdateRecord[];
  announcements: AnnouncementRecord[];
  projects: ProjectRecord[];
  mediaAssets: MediaAssetRecord[];
  photos: PhotoRecord[];
  onRefresh: () => Promise<void>;
}

export const AdminUpdatesAnnouncements: React.FC<AdminUpdatesAnnouncementsProps> = ({
  updates,
  announcements,
  projects,
  mediaAssets,
  photos,
  onRefresh,
}) => {
  const toast = useToast();
  const [tab, setTab] = useState<'updates' | 'announcements'>('updates');
  const [editingUpdate, setEditingUpdate] = useState<(Partial<UpdateRecord> & { milestonesText?: string; attachmentsText?: string }) | null>(null);
  const [editingAnn, setEditingAnn] = useState<Partial<AnnouncementRecord> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'update' | 'announcement'; id: string; title: string } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [aiNotes, setAiNotes] = useState('');
  const [aiLanguage, setAiLanguage] = useState<'en' | 'taglish'>('en');
  const [aiSuggestedCaption, setAiSuggestedCaption] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [busy, setBusy] = useState(false);

  const appendAttachmentUrl = (url: string) => {
    setEditingUpdate((prev) => {
      if (!prev) return prev;
      const existing = (prev.attachmentsText || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      return {
        ...prev,
        attachmentsText: [...existing, url].join('\n'),
      };
    });
  };

  const handleUploadAttachment = async (file: File) => {
    if (!editingUpdate) return;
    setUploadingImg(true);
    try {
      const opt = await optimizeImageFile(file, 1600);
      const path = buildStoragePaths().siteMedia(file.name);
      const url = await uploadBlobToStorage(path, opt.blob, opt.mimeType);
      appendAttachmentUrl(url);
      toast.success('Attachment image uploaded.');
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setUploadingImg(false);
    }
  };

  const handleAiDraftUpdate = async () => {
    if (!editingUpdate?.title?.trim()) {
      toast.error('Enter an Update Title before running the AI assistant.');
      return;
    }
    if (aiNotes.trim().length < 3) {
      toast.error('Add rough release notes for the AI assistant.');
      return;
    }
    setAiBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Active administrator session required.');
      const proj = projects.find((p) => p.id === editingUpdate.projectId);
      const resp = await fetch('/api/ai/admin-assist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: 'update-draft',
          title: editingUpdate.title.trim(),
          projectTitle: proj?.title || 'Innovation Hub',
          updateCategory: editingUpdate.updateCategory || 'Engineering',
          language: aiLanguage,
          notes: aiNotes.trim(),
        }),
      });
      const payload = (await resp.json()) as {
        error?: string;
        draft?: {
          suggestedTitle?: string;
          photoCaption?: string;
          summary?: string;
          content?: string;
          milestones?: string[];
        };
      };
      if (!resp.ok || !payload.draft) {
        throw new Error(payload.error || 'AI drafting failed.');
      }
      const d = payload.draft;
      setAiSuggestedCaption(d.photoCaption || '');
      setEditingUpdate((prev) =>
        prev
          ? {
              ...prev,
              title: prev.title || d.suggestedTitle || prev.title,
              summary: d.summary || prev.summary,
              content: d.content || prev.content,
              milestonesText: Array.isArray(d.milestones)
                ? d.milestones.join('\n')
                : prev.milestonesText,
            }
          : prev,
      );
      toast.success(
        `AI update draft ready (${aiLanguage === 'taglish' ? 'Taglish' : 'English'}). Review before saving.`,
      );
      setShowAiPanel(false);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setAiBusy(false);
    }
  };

  const saveUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUpdate?.title?.trim()) return;
    const proj = projects.find((p) => p.id === editingUpdate.projectId) || projects[0];
    setBusy(true);
    try {
      await adminSaveUpdate(
        {
          title: editingUpdate.title.trim(),
          projectId: proj?.id || 'general',
          projectTitle: proj?.title || 'Innovation Hub',
          updateCategory: editingUpdate.updateCategory || 'Engineering',
          summary: editingUpdate.summary || '',
          content: editingUpdate.content || '',
          displayDate: editingUpdate.displayDate || new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          scheduledDate: editingUpdate.scheduledDate || '',
          milestones: (editingUpdate.milestonesText || '').split('\n').map((s) => s.trim()).filter(Boolean),
          attachments: (editingUpdate.attachmentsText || '').split('\n').map((s) => s.trim()).filter(Boolean),
          publicationStatus: editingUpdate.publicationStatus || 'draft',
        },
        editingUpdate.id,
      );
      toast.success(editingUpdate.id ? 'Update saved.' : 'Update created.');
      setEditingUpdate(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const saveAnn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAnn?.title?.trim() || !editingAnn.body?.trim()) return;
    setBusy(true);
    try {
      await adminSaveAnnouncement(
        {
          title: editingAnn.title.trim(),
          body: editingAnn.body.trim(),
          displayDate: editingAnn.displayDate || new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          linkUrl: editingAnn.linkUrl || '',
          publicationStatus: editingAnn.publicationStatus || 'draft',
        },
        editingAnn.id,
      );
      toast.success(editingAnn.id ? 'Announcement updated.' : 'Announcement created.');
      setEditingAnn(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      if (deleteTarget.type === 'update') {
        await adminDeleteUpdate(deleteTarget.id, deleteTarget.title);
      } else {
        await adminDeleteAnnouncement(deleteTarget.id, deleteTarget.title);
      }
      toast.success('Entry deleted.');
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
            Updates & Announcements
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Publish development milestones, scheduled journal logs, image attachments, and hub-wide notices.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            tab === 'updates'
              ? setEditingUpdate({
                  title: '',
                  projectId: projects[0]?.id || '',
                  updateCategory: 'Engineering',
                  displayDate: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
                  publicationStatus: 'draft',
                  milestonesText: '',
                  attachmentsText: '',
                })
              : setEditingAnn({
                  title: '',
                  body: '',
                  displayDate: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
                  publicationStatus: 'draft',
                })
          }
          className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          {tab === 'updates' ? 'New Update' : 'New Announcement'}
        </button>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-lg border border-[#252D3C] bg-[#0B0E14] p-1 gap-1">
        <button
          type="button"
          onClick={() => setTab('updates')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${
            tab === 'updates' ? 'bg-[#171C26] text-[#F1F5FA]' : 'text-[#93A0B4] hover:text-white'
          }`}
        >
          Development Updates ({updates.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('announcements')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${
            tab === 'announcements' ? 'bg-[#171C26] text-[#F1F5FA]' : 'text-[#93A0B4] hover:text-white'
          }`}
        >
          Announcements ({announcements.length})
        </button>
      </div>

      {tab === 'updates' ? (
        <div className="divide-y divide-[#1F2736] rounded-lg border border-[#252D3C] bg-[#11151D]">
          {updates.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#93A0B4]">No journal updates yet.</div>
          ) : (
            updates.map((upd) => {
              const isLive = isScheduledReleaseLive(upd.publicationStatus, upd.scheduledDate);
              const isScheduledFuture =
                upd.publicationStatus === 'published' && Boolean(upd.scheduledDate) && !isLive;
              return (
                <div key={upd.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-xs text-[#93A0B4]">
                      <span className="font-mono-nums">{upd.displayDate}</span> · {upd.updateCategory} · {upd.projectTitle} ·{' '}
                      {isScheduledFuture ? (
                        <span className="text-[#52A0FF] font-mono-nums">
                          Scheduled · {upd.scheduledDate}
                        </span>
                      ) : (
                        <span className={isLive ? 'text-emerald-400' : 'text-amber-300'}>
                          {isLive ? 'Live' : upd.publicationStatus}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 font-display text-lg font-semibold text-[#F1F5FA]">{upd.title}</h3>
                    {upd.summary && <p className="mt-1 text-sm text-[#93A0B4]">{upd.summary}</p>}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingUpdate({
                          ...upd,
                          milestonesText: (upd.milestones || []).join('\n'),
                          attachmentsText: (upd.attachments || []).join('\n'),
                        })
                      }
                      className="p-1.5 rounded text-[#93A0B4] hover:text-white hover:bg-[#252D3C]"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ type: 'update', id: upd.id, title: upd.title })}
                      className="p-1.5 rounded text-[#93A0B4] hover:text-red-400 hover:bg-[#252D3C]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="divide-y divide-[#1F2736] rounded-lg border border-[#252D3C] bg-[#11151D]">
          {announcements.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#93A0B4]">No announcements yet.</div>
          ) : (
            announcements.map((ann) => (
              <div key={ann.id} className="p-5 flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-[#93A0B4]">
                    <span className="font-mono-nums">{ann.displayDate}</span> ·{' '}
                    <span className={ann.publicationStatus === 'published' ? 'text-emerald-400' : 'text-amber-300'}>
                      {ann.publicationStatus}
                    </span>
                  </div>
                  <h3 className="mt-1 font-display text-lg font-semibold text-[#F1F5FA]">{ann.title}</h3>
                  <p className="mt-1 text-sm text-[#93A0B4]">{ann.body}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => setEditingAnn(ann)} className="p-1.5 rounded text-[#93A0B4] hover:text-white">
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ type: 'announcement', id: ann.id, title: ann.title })}
                    className="p-1.5 rounded text-[#93A0B4] hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Update Modal */}
      {editingUpdate && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#252D3C] bg-[#11151D] p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">
                {editingUpdate.id ? 'Edit Update' : 'New Update'}
              </h2>
              <button type="button" onClick={() => setEditingUpdate(null)} className="text-[#93A0B4] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void saveUpdate(e)} className="space-y-4">
              {/* AI Update Assistant */}
              <div className="rounded-lg border border-[#252D3C] bg-[#0B0E14] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F1F5FA]">
                    <Sparkles className="h-3.5 w-3.5 text-[#52A0FF]" />
                    AI Update Draft Assistant
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAiPanel((p) => !p)}
                    className="text-xs font-medium text-[#52A0FF] hover:text-white"
                  >
                    {showAiPanel ? 'Hide' : 'Draft from Notes'}
                  </button>
                </div>
                {showAiPanel && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#93A0B4]">Writing style:</span>
                      <div className="inline-flex rounded border border-[#252D3C] bg-[#11151D] p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setAiLanguage('en')}
                          aria-pressed={aiLanguage === 'en'}
                          className={`rounded px-2.5 py-0.5 font-medium ${
                            aiLanguage === 'en' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'
                          }`}
                        >
                          English
                        </button>
                        <button
                          type="button"
                          onClick={() => setAiLanguage('taglish')}
                          aria-pressed={aiLanguage === 'taglish'}
                          className={`rounded px-2.5 py-0.5 font-medium ${
                            aiLanguage === 'taglish' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'
                          }`}
                        >
                          Taglish
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={aiNotes}
                      onChange={(e) => setAiNotes(e.target.value)}
                      placeholder="Summarize commit logs, bench test metrics, or firmware milestones..."
                      className="w-full rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-2 text-xs text-[#E8ECF2]"
                    />
                    <button
                      type="button"
                      disabled={aiBusy}
                      onClick={() => void handleAiDraftUpdate()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#2E8BFF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-60"
                    >
                      {aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      {aiBusy ? 'Drafting…' : `Populate Update & Caption (${aiLanguage === 'taglish' ? 'Taglish' : 'English'})`}
                    </button>
                  </div>
                )}
                {aiSuggestedCaption && (
                  <div className="rounded border border-[#22D3EE]/35 bg-[#22D3EE]/8 px-3 py-2 text-[11px] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#7CEBFF]">Suggested Photo Caption</span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(aiSuggestedCaption);
                          toast.success('Photo caption copied.');
                        }}
                        className="text-[#52A0FF] hover:text-white"
                      >
                        Copy
                      </button>
                    </div>
                    <p className="text-[#DCE6F5]">{aiSuggestedCaption}</p>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Title *</label>
                <input
                  required
                  value={editingUpdate.title || ''}
                  onChange={(e) => setEditingUpdate({ ...editingUpdate, title: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1">Project</label>
                  <select
                    value={editingUpdate.projectId || ''}
                    onChange={(e) => setEditingUpdate({ ...editingUpdate, projectId: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.title}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1">Category</label>
                  <input
                    value={editingUpdate.updateCategory || ''}
                    onChange={(e) => setEditingUpdate({ ...editingUpdate, updateCategory: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1">Status</label>
                  <select
                    value={editingUpdate.publicationStatus || 'draft'}
                    onChange={(e) =>
                      setEditingUpdate({
                        ...editingUpdate,
                        publicationStatus: e.target.value as PublicationStatus,
                      })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                  >
                    <option value="draft">Draft</option>
                    <option value="private">Private</option>
                    <option value="published">Published</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1">Display Date</label>
                  <input
                    value={editingUpdate.displayDate || ''}
                    onChange={(e) => setEditingUpdate({ ...editingUpdate, displayDate: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1">
                    Scheduled Release Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={editingUpdate.scheduledDate || ''}
                    onChange={(e) => setEditingUpdate({ ...editingUpdate, scheduledDate: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                  />
                  <p className="mt-1 text-[11px] text-[#6E7C91]">
                    If set to a future date, published entries stay hidden until that date arrives.
                  </p>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Summary</label>
                <input
                  value={editingUpdate.summary || ''}
                  onChange={(e) => setEditingUpdate({ ...editingUpdate, summary: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Full Update Content</label>
                <textarea
                  rows={4}
                  value={editingUpdate.content || ''}
                  onChange={(e) => setEditingUpdate({ ...editingUpdate, content: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Milestones (one per line)</label>
                <textarea
                  rows={2}
                  value={editingUpdate.milestonesText || ''}
                  onChange={(e) => setEditingUpdate({ ...editingUpdate, milestonesText: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#93A0B4]">Attachment Image URLs (one per line)</label>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#252D3C] bg-[#171C26] px-2.5 py-1 text-[11px] text-[#E8ECF2] hover:border-[#2E8BFF]/60">
                      <Upload className="h-3 w-3" />
                      {uploadingImg ? 'Uploading…' : 'Upload Image'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={uploadingImg}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadAttachment(f);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setPickerOpen(true)}
                      className="inline-flex items-center gap-1 rounded border border-[#252D3C] bg-[#171C26] px-2.5 py-1 text-[11px] text-[#52A0FF] hover:border-[#2E8BFF]/60"
                    >
                      <FolderOpen className="h-3 w-3" />
                      Browse Media
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={editingUpdate.attachmentsText || ''}
                  onChange={(e) => setEditingUpdate({ ...editingUpdate, attachmentsText: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                />
              </div>
              <div className="flex justify-end gap-3 pt-3">
                <button type="button" onClick={() => setEditingUpdate(null)} className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-md bg-[#2E8BFF] px-5 py-2 text-xs font-semibold text-white">
                  {busy ? 'Saving…' : 'Save Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Announcement Modal */}
      {editingAnn && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-[#252D3C] bg-[#11151D] p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">
                {editingAnn.id ? 'Edit Announcement' : 'New Announcement'}
              </h2>
              <button type="button" onClick={() => setEditingAnn(null)} className="text-[#93A0B4] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void saveAnn(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Title *</label>
                <input
                  required
                  value={editingAnn.title || ''}
                  onChange={(e) => setEditingAnn({ ...editingAnn, title: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Message *</label>
                <textarea
                  required
                  rows={3}
                  value={editingAnn.body || ''}
                  onChange={(e) => setEditingAnn({ ...editingAnn, body: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1">Display Date</label>
                  <input
                    value={editingAnn.displayDate || ''}
                    onChange={(e) => setEditingAnn({ ...editingAnn, displayDate: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1">Status</label>
                  <select
                    value={editingAnn.publicationStatus || 'draft'}
                    onChange={(e) =>
                      setEditingAnn({ ...editingAnn, publicationStatus: e.target.value as PublicationStatus })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Link Path (e.g. /projects)</label>
                <input
                  value={editingAnn.linkUrl || ''}
                  onChange={(e) => setEditingAnn({ ...editingAnn, linkUrl: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                />
              </div>
              <div className="flex justify-end gap-3 pt-3">
                <button type="button" onClick={() => setEditingAnn(null)} className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-md bg-[#2E8BFF] px-5 py-2 text-xs font-semibold text-white">
                  {busy ? 'Saving…' : 'Save Announcement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Entry"
        description={`Delete "${deleteTarget?.title || ''}"?`}
        confirmLabel="Delete"
        destructive
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <MediaPickerModal
        open={pickerOpen}
        title="Attach Media Image to Update"
        mediaAssets={mediaAssets}
        photos={photos}
        projects={projects}
        defaultKind="Photo"
        onSelect={(url) => appendAttachmentUrl(url)}
        onClose={() => setPickerOpen(false)}
        onAssetsUpdated={onRefresh}
      />
    </div>
  );
};
