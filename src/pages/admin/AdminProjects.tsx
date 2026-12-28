import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Copy,
  Trash2,
  Eye,
  Archive,
  RotateCcw,
  Upload,
  X,
  Globe,
  EyeOff,
  FolderOpen,
  Sparkles,
  Loader2,
  Video,
  GripVertical,
  CheckSquare,
  Square,
  ArrowUp,
  ArrowDown,
  Link2,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import {
  adminSaveProject,
  adminDeleteProject,
  adminBulkUpdateProjectStatus,
  adminReorderProjects,
} from '../../lib/repository';
import { buildProjectShareUrl, reorderItemsByIndex } from '../../lib/hubUtils';
import {
  ALLOWED_VIDEO_TYPES,
  MAX_VIDEO_BYTES,
  buildStoragePaths,
  optimizeImageFile,
  uploadBlobToStorage,
} from '../../lib/mediaUtils';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import {
  DEVELOPMENT_STATUSES,
  PUBLICATION_STATUSES,
  slugify,
  type CategoryRecord,
  type DevelopmentStatus,
  type MediaAssetRecord,
  type MilestoneItem,
  type PhotoRecord,
  type ProjectRecord,
  type PublicationStatus,
  type TechSpecItem,
  type VideoDemoItem,
} from '../../lib/types';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ProjectEmblem, SafeImage } from '../../components/SafeImage';
import { MediaPickerModal } from '../../components/MediaPickerModal';

interface AdminProjectsProps {
  projects: ProjectRecord[];
  categories: CategoryRecord[];
  mediaAssets: MediaAssetRecord[];
  photos: PhotoRecord[];
  onRefresh: () => Promise<void>;
  filterInnovationsOnly?: boolean;
}

interface ProjectDraft {
  id?: string;
  title: string;
  slug: string;
  tagline: string;
  shortDescription: string;
  fullDescription: string;
  categoryId: string;
  developmentStatus: DevelopmentStatus;
  publicationStatus: PublicationStatus;
  featured: boolean;
  innovationHighlight: boolean;
  versionLabel: string;
  year: string;
  logoUrl: string;
  bannerUrl: string;
  thumbnailUrl: string;
  objectivesText: string;
  featuresText: string;
  specs: TechSpecItem[];
  milestones: MilestoneItem[];
  videos: VideoDemoItem[];
  internalNotes: string;
  order: number;
}

function emptyDraft(categories: CategoryRecord[], nextOrder: number): ProjectDraft {
  return {
    title: '',
    slug: '',
    tagline: '',
    shortDescription: '',
    fullDescription: '',
    categoryId: categories[0]?.id || '',
    developmentStatus: 'In Development',
    publicationStatus: 'draft',
    featured: false,
    innovationHighlight: false,
    versionLabel: '',
    year: String(new Date().getFullYear()),
    logoUrl: '',
    bannerUrl: '',
    thumbnailUrl: '',
    objectivesText: '',
    featuresText: '',
    specs: [],
    milestones: [],
    videos: [],
    internalNotes: '',
    order: nextOrder,
  };
}

function projectToDraft(p: ProjectRecord): ProjectDraft {
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    tagline: p.tagline || '',
    shortDescription: p.shortDescription || '',
    fullDescription: p.fullDescription || '',
    categoryId: p.categoryId,
    developmentStatus: p.developmentStatus,
    publicationStatus: p.publicationStatus,
    featured: p.featured,
    innovationHighlight: p.innovationHighlight,
    versionLabel: p.versionLabel || '',
    year: p.year || '2026',
    logoUrl: p.logoUrl || '',
    bannerUrl: p.bannerUrl || '',
    thumbnailUrl: p.thumbnailUrl || '',
    objectivesText: (p.objectives || []).join('\n'),
    featuresText: (p.features || []).join('\n'),
    specs: p.specs || [],
    milestones: p.milestones || [],
    videos: p.videos || [],
    internalNotes: p.internalNotes || '',
    order: p.order ?? 10,
  };
}

export const AdminProjects: React.FC<AdminProjectsProps> = ({
  projects,
  categories,
  mediaAssets,
  photos,
  onRefresh,
  filterInnovationsOnly = false,
}) => {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [editorDraft, setEditorDraft] = useState<ProjectDraft | null>(null);
  const [previewProject, setPreviewProject] = useState<ProjectRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [pickerField, setPickerField] = useState<'logoUrl' | 'bannerUrl' | 'thumbnailUrl' | null>(null);
  const [aiNotes, setAiNotes] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (filterInnovationsOnly && !p.innovationHighlight && !p.featured) return false;
      if (statusFilter !== 'all' && p.publicationStatus !== statusFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.categoryName} ${p.shortDescription}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projects, search, statusFilter, filterInnovationsOnly]);

  const canReorder =
    !filterInnovationsOnly && statusFilter === 'all' && search.trim() === '' && visible.length > 1;

  const allVisibleSelected =
    visible.length > 0 && visible.every((p) => selectedIds.includes(p.id));

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(visible.map((p) => p.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...visible.map((p) => p.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const handleBulkStatus = async (nextStatus: PublicationStatus) => {
    if (selectedIds.length === 0) return;
    setSaving(true);
    try {
      const updated = await adminBulkUpdateProjectStatus(selectedIds, nextStatus);
      toast.success(
        `Updated ${updated} project${updated === 1 ? '' : 's'} to ${nextStatus}.`,
      );
      setSelectedIds([]);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setSaving(false);
    }
  };

  const commitProjectReorder = async (fromIdx: number, toIdx: number) => {
    if (!canReorder || fromIdx === toIdx) return;
    const reordered = reorderItemsByIndex(visible, fromIdx, toIdx);
    const updates = reordered.map((proj, idx) => ({ id: proj.id, order: idx + 1 }));
    setReordering(true);
    try {
      await adminReorderProjects(updates);
      toast.success('Project display order updated.');
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setReordering(false);
    }
  };

  const handleCopyProjectUrl = async (proj: ProjectRecord) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const url = buildProjectShareUrl(proj.slug, origin);
    try {
      await navigator.clipboard.writeText(url);
      toast.success(`Copied link for "${proj.title}".`);
    } catch {
      toast.error('Clipboard access is unavailable in this browser context.');
    }
  };

  const handleUploadAsset = async (
    file: File,
    field: 'logoUrl' | 'bannerUrl' | 'thumbnailUrl',
  ) => {
    if (!editorDraft) return;
    setUploadingField(field);
    try {
      const optimized = await optimizeImageFile(file, field === 'logoUrl' ? 640 : 1800);
      const paths = buildStoragePaths();
      const targetId = editorDraft.id || slugify(editorDraft.title || 'project');
      const path =
        field === 'logoUrl'
          ? paths.projectLogo(targetId, file.name)
          : paths.projectBanner(targetId, file.name);
      const url = await uploadBlobToStorage(path, optimized.blob, optimized.mimeType);
      setEditorDraft((prev) =>
        prev
          ? {
              ...prev,
              [field]: url,
              ...(field === 'bannerUrl' && !prev.thumbnailUrl ? { thumbnailUrl: url } : {}),
            }
          : prev,
      );
      toast.success('Image uploaded and optimized.');
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setUploadingField(null);
    }
  };

  const handleUploadVideoFile = async (file: File, videoIndex: number) => {
    if (!editorDraft) return;
    if (!ALLOWED_VIDEO_TYPES.includes(file.type)) {
      toast.error('Only MP4, WebM, Ogg, or MOV video files are supported.');
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      toast.error('Video exceeds the 80 MB maximum upload limit.');
      return;
    }
    setUploadingField(`video-${videoIndex}`);
    try {
      const targetId = editorDraft.id || slugify(editorDraft.title || 'project');
      const path = buildStoragePaths().projectVideo(targetId, file.name);
      const url = await uploadBlobToStorage(path, file, file.type);
      setEditorDraft((prev) => {
        if (!prev) return prev;
        const next = [...prev.videos];
        const current = next[videoIndex] || { title: '', url: '' };
        next[videoIndex] = {
          ...current,
          title: current.title || file.name.replace(/\.[^.]+$/, ''),
          url,
        };
        return { ...prev, videos: next };
      });
      toast.success('Video demonstration uploaded.');
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setUploadingField(null);
    }
  };

  const handleAiGenerateCopy = async () => {
    if (!editorDraft) return;
    if (!editorDraft.title.trim()) {
      toast.error('Enter a Project Title before running the AI Draft Assistant.');
      return;
    }
    if (aiNotes.trim().length < 3) {
      toast.error('Add brief engineering notes for the AI assistant.');
      return;
    }
    setAiBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Active administrator session required.');
      const category = categories.find((c) => c.id === editorDraft.categoryId);
      const resp = await fetch('/api/ai/admin-assist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: 'project-copy',
          title: editorDraft.title.trim(),
          categoryName: category?.name || 'Engineering',
          notes: aiNotes.trim(),
        }),
      });
      const payload = (await resp.json()) as {
        error?: string;
        draft?: {
          tagline?: string;
          shortDescription?: string;
          fullDescription?: string;
          objectives?: string[];
          features?: string[];
          specs?: TechSpecItem[];
        };
      };
      if (!resp.ok || !payload.draft) {
        throw new Error(payload.error || 'AI drafting failed.');
      }
      const d = payload.draft;
      setEditorDraft((prev) =>
        prev
          ? {
              ...prev,
              tagline: d.tagline || prev.tagline,
              shortDescription: d.shortDescription || prev.shortDescription,
              fullDescription: d.fullDescription || prev.fullDescription,
              objectivesText: Array.isArray(d.objectives) ? d.objectives.join('\n') : prev.objectivesText,
              featuresText: Array.isArray(d.features) ? d.features.join('\n') : prev.featuresText,
              specs: Array.isArray(d.specs) && d.specs.length > 0 ? d.specs : prev.specs,
            }
          : prev,
      );
      toast.success('AI draft populated into project fields. Review before saving.');
      setShowAiPanel(false);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setAiBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent, overridePubStatus?: PublicationStatus) => {
    e.preventDefault();
    if (!editorDraft) return;
    if (!editorDraft.title.trim()) {
      toast.error('Project title is required.');
      return;
    }
    const category = categories.find((c) => c.id === editorDraft.categoryId);
    if (!category) {
      toast.error('Please select a valid category.');
      return;
    }

    setSaving(true);
    try {
      await adminSaveProject(
        {
          title: editorDraft.title.trim(),
          slug: slugify(editorDraft.slug || editorDraft.title),
          tagline: editorDraft.tagline.trim(),
          shortDescription: editorDraft.shortDescription.trim() || editorDraft.title.trim(),
          fullDescription: editorDraft.fullDescription.trim(),
          categoryId: category.id,
          categoryName: category.name,
          developmentStatus: editorDraft.developmentStatus,
          publicationStatus: overridePubStatus || editorDraft.publicationStatus,
          featured: editorDraft.featured,
          innovationHighlight: editorDraft.innovationHighlight,
          versionLabel: editorDraft.versionLabel.trim(),
          year: editorDraft.year.trim(),
          logoUrl: editorDraft.logoUrl.trim(),
          bannerUrl: editorDraft.bannerUrl.trim(),
          thumbnailUrl: editorDraft.thumbnailUrl.trim() || editorDraft.bannerUrl.trim(),
          objectives: editorDraft.objectivesText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          features: editorDraft.featuresText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          specs: editorDraft.specs.filter((s) => s.label.trim() && s.value.trim()),
          milestones: editorDraft.milestones.filter((m) => m.title.trim()),
          videos: editorDraft.videos.filter((v) => v.title.trim() && v.url.trim()),
          internalNotes: editorDraft.internalNotes.trim(),
          order: editorDraft.order,
        },
        editorDraft.id,
      );
      toast.success(editorDraft.id ? 'Project updated.' : 'Project created.');
      setEditorDraft(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setSaving(false);
    }
  };

  const quickStatusChange = async (p: ProjectRecord, nextStatus: PublicationStatus) => {
    try {
      await adminSaveProject({ ...p, publicationStatus: nextStatus }, p.id);
      toast.success(`"${p.title}" set to ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    }
  };

  const handleDuplicate = async (p: ProjectRecord) => {
    try {
      await adminSaveProject({
        ...p,
        title: `${p.title} (Copy)`,
        slug: `${p.slug}-copy-${Date.now().toString().slice(-4)}`,
        publicationStatus: 'draft',
        featured: false,
        order: projects.length + 1,
      });
      toast.success(`Duplicated "${p.title}" as a Draft.`);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await adminDeleteProject(deleteTarget.id, deleteTarget.title);
      toast.success(`Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            {filterInnovationsOnly ? 'Innovation Spotlights' : 'Project Management'}
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            {filterInnovationsOnly
              ? 'Featured and highlighted innovations showcased on the public landing page.'
              : 'Create, bulk-publish, archive, drag to reorder, and manage every published project URL.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditorDraft(emptyDraft(categories, projects.length + 1))}
          className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          New Project
        </button>
      </div>

      {/* Filters & Bulk Toolbar */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6E7C91]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects..."
              className="w-full rounded-md border border-[#252D3C] bg-[#11151D] pl-9 pr-3 py-2 text-sm text-[#E8ECF2] placeholder:text-[#6E7C91] focus:border-[#2E8BFF] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-3">
            {canReorder && (
              <span className="hidden lg:inline text-xs text-[#7E8DA3]">
                {reordering ? 'Saving order…' : 'Drag rows to reorder'}
              </span>
            )}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter projects by visibility status"
              className="rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-2 text-sm text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
            >
              <option value="all">All Visibility States</option>
              {PUBLICATION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#2E8BFF]/40 bg-[#171C26] px-4 py-2.5 text-xs">
            <div className="flex items-center gap-3">
              <span className="font-mono-nums font-medium text-[#F1F5FA]">
                {selectedIds.length} selected
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-[#93A0B4] hover:text-white"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleBulkStatus('published')}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
              >
                <Globe className="h-3.5 w-3.5" />
                Publish
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleBulkStatus('draft')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-1.5 font-medium text-[#E8ECF2] hover:border-[#3E4C63] disabled:opacity-50"
              >
                <EyeOff className="h-3.5 w-3.5" />
                Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleBulkStatus('private')}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
              >
                Private
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleBulkStatus('archived')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-1.5 font-medium text-[#93A0B4] hover:text-amber-300 disabled:opacity-50"
              >
                <Archive className="h-3.5 w-3.5" />
                Archive
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-[#252D3C] bg-[#11151D]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#252D3C] bg-[#0B0E14] text-xs font-medium text-[#93A0B4]">
            <tr>
              <th className="pl-3 pr-2 py-3 w-20">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleSelectAllVisible}
                    aria-label={allVisibleSelected ? 'Deselect all visible projects' : 'Select all visible projects'}
                    className="text-[#93A0B4] hover:text-white"
                  >
                    {allVisibleSelected ? (
                      <CheckSquare className="h-4 w-4 text-[#52A0FF]" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>
                  <span className="sr-only">Order</span>
                </div>
              </th>
              <th className="px-3 py-3">Project</th>
              <th className="px-4 py-3 hidden md:table-cell">Category</th>
              <th className="px-4 py-3">Dev Status</th>
              <th className="px-4 py-3">Visibility</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1F2736]">
            {visible.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#93A0B4]">
                  No projects match your current filter.
                </td>
              </tr>
            ) : (
              visible.map((p, idx) => {
                const isSelected = selectedIds.includes(p.id);
                const isDragTarget = dragOverIndex === idx && dragIndex !== null && dragIndex !== idx;
                return (
                  <tr
                    key={p.id}
                    draggable={canReorder && !reordering}
                    onDragStart={() => {
                      if (!canReorder) return;
                      setDragIndex(idx);
                    }}
                    onDragOver={(e) => {
                      if (!canReorder || dragIndex === null) return;
                      e.preventDefault();
                      setDragOverIndex(idx);
                    }}
                    onDragLeave={() => {
                      if (dragOverIndex === idx) setDragOverIndex(null);
                    }}
                    onDrop={(e) => {
                      if (!canReorder || dragIndex === null) return;
                      e.preventDefault();
                      const from = dragIndex;
                      setDragIndex(null);
                      setDragOverIndex(null);
                      void commitProjectReorder(from, idx);
                    }}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    className={`transition-colors ${
                      isSelected ? 'bg-[#171C26]' : 'hover:bg-[#171C26]/70'
                    } ${isDragTarget ? 'ring-1 ring-inset ring-[#2E8BFF]' : ''}`}
                  >
                    <td className="pl-3 pr-2 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleSelection(p.id)}
                          aria-label={`Select project ${p.title}`}
                          className="text-[#93A0B4] hover:text-white"
                        >
                          {isSelected ? (
                            <CheckSquare className="h-4 w-4 text-[#52A0FF]" />
                          ) : (
                            <Square className="h-4 w-4" />
                          )}
                        </button>
                        {canReorder && (
                          <div className="inline-flex items-center gap-0.5 text-[#6E7C91]">
                            <GripVertical className="h-4 w-4 cursor-grab active:cursor-grabbing" aria-hidden="true" />
                            <div className="flex flex-col">
                              <button
                                type="button"
                                disabled={idx === 0 || reordering}
                                onClick={() => void commitProjectReorder(idx, idx - 1)}
                                className="hover:text-white disabled:opacity-25"
                                aria-label={`Move ${p.title} up`}
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === visible.length - 1 || reordering}
                                onClick={() => void commitProjectReorder(idx, idx + 1)}
                                className="hover:text-white disabled:opacity-25"
                                aria-label={`Move ${p.title} down`}
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <ProjectEmblem logoUrl={p.logoUrl} title={p.title} size="sm" />
                        <div className="min-w-0">
                          <div className="font-medium text-[#F1F5FA] truncate max-w-[260px]">{p.title}</div>
                          <div className="font-mono-nums text-[11px] text-[#6E7C91] truncate">
                            /projects/{p.slug}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#93A0B4] hidden md:table-cell max-w-[180px] truncate">
                      {p.categoryName}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#C2CBD8] whitespace-nowrap">
                      {p.developmentStatus}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span
                        className={
                          p.publicationStatus === 'published'
                            ? 'text-emerald-400'
                            : p.publicationStatus === 'archived'
                              ? 'text-[#6E7C91]'
                              : p.publicationStatus === 'private'
                                ? 'text-amber-400'
                                : 'text-[#93A0B4]'
                        }
                      >
                        {p.publicationStatus.charAt(0).toUpperCase() + p.publicationStatus.slice(1)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {p.publicationStatus === 'published' && (
                          <button
                            type="button"
                            title="Copy Public Project Link"
                            onClick={() => void handleCopyProjectUrl(p)}
                            className="p-1.5 rounded text-[#93A0B4] hover:text-[#52A0FF] hover:bg-[#252D3C]"
                            aria-label={`Copy public link for ${p.title}`}
                          >
                            <Link2 className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Preview Public Presentation"
                          onClick={() => setPreviewProject(p)}
                          className="p-1.5 rounded text-[#93A0B4] hover:text-white hover:bg-[#252D3C]"
                          aria-label={`Preview ${p.title}`}
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Edit Project"
                          onClick={() => setEditorDraft(projectToDraft(p))}
                          className="p-1.5 rounded text-[#93A0B4] hover:text-white hover:bg-[#252D3C]"
                          aria-label={`Edit ${p.title}`}
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        {p.publicationStatus === 'published' ? (
                          <button
                            type="button"
                            title="Unpublish (Save as Draft)"
                            onClick={() => void quickStatusChange(p, 'draft')}
                            className="p-1.5 rounded text-[#93A0B4] hover:text-amber-300 hover:bg-[#252D3C]"
                            aria-label={`Unpublish ${p.title}`}
                          >
                            <EyeOff className="h-4 w-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            title="Publish to Public Hub"
                            onClick={() => void quickStatusChange(p, 'published')}
                            className="p-1.5 rounded text-[#93A0B4] hover:text-emerald-400 hover:bg-[#252D3C]"
                            aria-label={`Publish ${p.title}`}
                          >
                            <Globe className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Duplicate Project"
                          onClick={() => void handleDuplicate(p)}
                          className="p-1.5 rounded text-[#93A0B4] hover:text-white hover:bg-[#252D3C]"
                          aria-label={`Duplicate ${p.title}`}
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                        {p.publicationStatus === 'archived' ? (
                          <button
                            type="button"
                            title="Restore Archived Project"
                            onClick={() => void quickStatusChange(p, 'draft')}
                            className="p-1.5 rounded text-[#93A0B4] hover:text-[#52A0FF] hover:bg-[#252D3C]"
                            aria-label={`Restore ${p.title}`}
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            title="Archive Project"
                            onClick={() => void quickStatusChange(p, 'archived')}
                            className="p-1.5 rounded text-[#93A0B4] hover:text-amber-300 hover:bg-[#252D3C]"
                            aria-label={`Archive ${p.title}`}
                          >
                            <Archive className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Delete Project"
                          onClick={() => setDeleteTarget(p)}
                          className="p-1.5 rounded text-[#93A0B4] hover:text-red-400 hover:bg-[#252D3C]"
                          aria-label={`Delete ${p.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Editor Modal */}
      {editorDraft && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-4xl flex flex-col rounded-xl border border-[#252D3C] bg-[#11151D] text-[#E8ECF2] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#252D3C] px-6 py-4 shrink-0">
              <h2 className="font-display text-lg font-semibold">
                {editorDraft.id ? 'Edit Project' : 'Create New Project'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorDraft(null)}
                className="text-[#93A0B4] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSave(e)}
              className="flex-1 overflow-y-auto p-6 space-y-6"
            >
              {/* AI Writing Assistant Toggle */}
              <div className="rounded-lg border border-[#252D3C] bg-[#0B0E14] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#F1F5FA]">
                    <Sparkles className="h-4 w-4 text-[#52A0FF]" />
                    AI Technical Copy Assistant
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAiPanel((p) => !p)}
                    className="rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-1 text-xs font-medium text-[#52A0FF] hover:border-[#2E8BFF]/60"
                  >
                    {showAiPanel ? 'Hide Assistant' : 'Draft from Notes'}
                  </button>
                </div>
                {showAiPanel && (
                  <div className="space-y-3 pt-1">
                    <textarea
                      rows={3}
                      value={aiNotes}
                      onChange={(e) => setAiNotes(e.target.value)}
                      placeholder="Paste rough hardware specs, voltage ratings, CAN protocols, goals, and key capabilities..."
                      className="w-full rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-2 text-xs text-[#E8ECF2] placeholder:text-[#6E7C91]"
                    />
                    <button
                      type="button"
                      disabled={aiBusy}
                      onClick={() => void handleAiGenerateCopy()}
                      className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-60"
                    >
                      {aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      {aiBusy ? 'Generating Draft…' : 'Populate Project Fields'}
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1.5">Project Title *</label>
                  <input
                    required
                    value={editorDraft.title}
                    onChange={(e) =>
                      setEditorDraft({
                        ...editorDraft,
                        title: e.target.value,
                        slug: editorDraft.id ? editorDraft.slug : slugify(e.target.value),
                      })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1.5">URL Slug *</label>
                  <input
                    required
                    value={editorDraft.slug}
                    onChange={(e) => setEditorDraft({ ...editorDraft, slug: slugify(e.target.value) })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 font-mono-nums text-sm text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1.5">Category *</label>
                  <select
                    value={editorDraft.categoryId}
                    onChange={(e) => setEditorDraft({ ...editorDraft, categoryId: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1.5">Development Status</label>
                  <select
                    value={editorDraft.developmentStatus}
                    onChange={(e) =>
                      setEditorDraft({
                        ...editorDraft,
                        developmentStatus: e.target.value as DevelopmentStatus,
                      })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
                  >
                    {DEVELOPMENT_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1.5">Publication Status</label>
                  <select
                    value={editorDraft.publicationStatus}
                    onChange={(e) =>
                      setEditorDraft({
                        ...editorDraft,
                        publicationStatus: e.target.value as PublicationStatus,
                      })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
                  >
                    {PUBLICATION_STATUSES.map((s) => (
                      <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1.5">Tagline</label>
                  <input
                    value={editorDraft.tagline}
                    onChange={(e) => setEditorDraft({ ...editorDraft, tagline: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1.5">Edition / Label</label>
                  <input
                    value={editorDraft.versionLabel}
                    onChange={(e) => setEditorDraft({ ...editorDraft, versionLabel: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1.5">Year / Order</label>
                  <div className="flex gap-2">
                    <input
                      value={editorDraft.year}
                      onChange={(e) => setEditorDraft({ ...editorDraft, year: e.target.value })}
                      className="w-1/2 rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-2 font-mono-nums text-sm text-[#E8ECF2]"
                    />
                    <input
                      type="number"
                      value={editorDraft.order}
                      onChange={(e) => setEditorDraft({ ...editorDraft, order: Number(e.target.value) })}
                      className="w-1/2 rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-2 font-mono-nums text-sm text-[#E8ECF2]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 text-sm">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editorDraft.featured}
                    onChange={(e) => setEditorDraft({ ...editorDraft, featured: e.target.checked })}
                    className="accent-[#2E8BFF]"
                  />
                  <span>Featured on Homepage</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editorDraft.innovationHighlight}
                    onChange={(e) =>
                      setEditorDraft({ ...editorDraft, innovationHighlight: e.target.checked })
                    }
                    className="accent-[#2E8BFF]"
                  />
                  <span>Innovation Spotlight</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1.5">Short Description (Cards) *</label>
                <textarea
                  required
                  rows={2}
                  maxLength={400}
                  value={editorDraft.shortDescription}
                  onChange={(e) => setEditorDraft({ ...editorDraft, shortDescription: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1.5">Full Project Description</label>
                <textarea
                  rows={4}
                  maxLength={8000}
                  value={editorDraft.fullDescription}
                  onChange={(e) => setEditorDraft({ ...editorDraft, fullDescription: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
                />
              </div>

              {/* Asset Uploads & Media Picker */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-[#252D3C] pt-5">
                {(
                  [
                    { field: 'logoUrl' as const, label: 'Project Logo' },
                    { field: 'bannerUrl' as const, label: 'Banner Image' },
                    { field: 'thumbnailUrl' as const, label: 'Thumbnail Image' },
                  ]
                ).map(({ field, label }) => (
                  <div key={field} className="space-y-2">
                    <label className="block text-xs font-medium text-[#93A0B4]">{label}</label>
                    <input
                      value={editorDraft[field]}
                      onChange={(e) => setEditorDraft({ ...editorDraft, [field]: e.target.value })}
                      placeholder="https://... or upload/browse"
                      className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
                    />
                    <div className="flex flex-wrap gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-2.5 py-1.5 text-xs text-[#E8ECF2] hover:border-[#2E8BFF]/60">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingField === field ? 'Uploading…' : 'Upload'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void handleUploadAsset(file, field);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setPickerField(field)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-2.5 py-1.5 text-xs text-[#52A0FF] hover:border-[#2E8BFF]/60"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Browse Media
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-[#252D3C] pt-5">
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1.5">
                    Objectives (one per line)
                  </label>
                  <textarea
                    rows={4}
                    value={editorDraft.objectivesText}
                    onChange={(e) => setEditorDraft({ ...editorDraft, objectivesText: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1.5">
                    Features (one per line)
                  </label>
                  <textarea
                    rows={4}
                    value={editorDraft.featuresText}
                    onChange={(e) => setEditorDraft({ ...editorDraft, featuresText: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                  />
                </div>
              </div>

              {/* Technical Specifications */}
              <div className="border-t border-[#252D3C] pt-5 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#93A0B4]">Technical Specifications</label>
                  <button
                    type="button"
                    onClick={() =>
                      setEditorDraft({
                        ...editorDraft,
                        specs: [...editorDraft.specs, { label: '', value: '' }],
                      })
                    }
                    className="text-xs text-[#52A0FF] hover:text-white"
                  >
                    + Add Spec
                  </button>
                </div>
                {editorDraft.specs.map((spec, idx) => (
                  <div key={idx} className="flex gap-2">
                    <input
                      placeholder="Label"
                      value={spec.label}
                      onChange={(e) => {
                        const next = [...editorDraft.specs];
                        next[idx] = { ...spec, label: e.target.value };
                        setEditorDraft({ ...editorDraft, specs: next });
                      }}
                      className="w-1/2 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-1.5 text-xs text-[#E8ECF2]"
                    />
                    <input
                      placeholder="Value"
                      value={spec.value}
                      onChange={(e) => {
                        const next = [...editorDraft.specs];
                        next[idx] = { ...spec, value: e.target.value };
                        setEditorDraft({ ...editorDraft, specs: next });
                      }}
                      className="w-1/2 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-1.5 text-xs text-[#E8ECF2]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditorDraft({
                          ...editorDraft,
                          specs: editorDraft.specs.filter((_, i) => i !== idx),
                        })
                      }
                      className="px-2 text-[#93A0B4] hover:text-red-400"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Milestones */}
              <div className="border-t border-[#252D3C] pt-5 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#93A0B4]">Development Milestones</label>
                  <button
                    type="button"
                    onClick={() =>
                      setEditorDraft({
                        ...editorDraft,
                        milestones: [...editorDraft.milestones, { date: '', title: '', detail: '' }],
                      })
                    }
                    className="text-xs text-[#52A0FF] hover:text-white"
                  >
                    + Add Milestone
                  </button>
                </div>
                {editorDraft.milestones.map((ms, idx) => (
                  <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2">
                    <input
                      placeholder="Date (e.g. Q4 2026)"
                      value={ms.date}
                      onChange={(e) => {
                        const next = [...editorDraft.milestones];
                        next[idx] = { ...ms, date: e.target.value };
                        setEditorDraft({ ...editorDraft, milestones: next });
                      }}
                      className="md:col-span-3 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-1.5 text-xs text-[#E8ECF2]"
                    />
                    <input
                      placeholder="Milestone title"
                      value={ms.title}
                      onChange={(e) => {
                        const next = [...editorDraft.milestones];
                        next[idx] = { ...ms, title: e.target.value };
                        setEditorDraft({ ...editorDraft, milestones: next });
                      }}
                      className="md:col-span-4 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-1.5 text-xs text-[#E8ECF2]"
                    />
                    <input
                      placeholder="Brief detail"
                      value={ms.detail}
                      onChange={(e) => {
                        const next = [...editorDraft.milestones];
                        next[idx] = { ...ms, detail: e.target.value };
                        setEditorDraft({ ...editorDraft, milestones: next });
                      }}
                      className="md:col-span-4 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-1.5 text-xs text-[#E8ECF2]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditorDraft({
                          ...editorDraft,
                          milestones: editorDraft.milestones.filter((_, i) => i !== idx),
                        })
                      }
                      className="md:col-span-1 flex items-center justify-center text-[#93A0B4] hover:text-red-400"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Video Demonstrations */}
              <div className="border-t border-[#252D3C] pt-5 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#93A0B4]">
                    <Video className="h-3.5 w-3.5 text-[#52A0FF]" />
                    Video Demonstrations (YouTube, Vimeo, or MP4/WebM)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setEditorDraft({
                        ...editorDraft,
                        videos: [...editorDraft.videos, { title: '', url: '', duration: '', caption: '' }],
                      })
                    }
                    className="text-xs text-[#52A0FF] hover:text-white"
                  >
                    + Add Video Demo
                  </button>
                </div>
                {editorDraft.videos.map((vid, idx) => (
                  <div key={idx} className="rounded-lg border border-[#252D3C] bg-[#0B0E14] p-3 space-y-2">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                      <input
                        placeholder="Demo title *"
                        value={vid.title}
                        onChange={(e) => {
                          const next = [...editorDraft.videos];
                          next[idx] = { ...vid, title: e.target.value };
                          setEditorDraft({ ...editorDraft, videos: next });
                        }}
                        className="md:col-span-5 rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-1.5 text-xs text-[#E8ECF2]"
                      />
                      <input
                        placeholder="Duration (e.g. 02:45)"
                        value={vid.duration || ''}
                        onChange={(e) => {
                          const next = [...editorDraft.videos];
                          next[idx] = { ...vid, duration: e.target.value };
                          setEditorDraft({ ...editorDraft, videos: next });
                        }}
                        className="md:col-span-2 rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-1.5 font-mono-nums text-xs text-[#E8ECF2]"
                      />
                      <input
                        placeholder="YouTube / Vimeo / MP4 URL *"
                        value={vid.url}
                        onChange={(e) => {
                          const next = [...editorDraft.videos];
                          next[idx] = { ...vid, url: e.target.value };
                          setEditorDraft({ ...editorDraft, videos: next });
                        }}
                        className="md:col-span-4 rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-1.5 text-xs text-[#E8ECF2]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditorDraft({
                            ...editorDraft,
                            videos: editorDraft.videos.filter((_, i) => i !== idx),
                          })
                        }
                        className="md:col-span-1 flex items-center justify-center text-[#93A0B4] hover:text-red-400"
                        aria-label="Remove video"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center">
                      <input
                        placeholder="Short caption describing what this video demonstrates"
                        value={vid.caption || ''}
                        onChange={(e) => {
                          const next = [...editorDraft.videos];
                          next[idx] = { ...vid, caption: e.target.value };
                          setEditorDraft({ ...editorDraft, videos: next });
                        }}
                        className="flex-1 w-full rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-1.5 text-xs text-[#E8ECF2]"
                      />
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-2.5 py-1.5 text-xs text-[#E8ECF2] hover:border-[#2E8BFF]/60 shrink-0">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingField === `video-${idx}` ? 'Uploading…' : 'Upload MP4'}
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/ogg,video/quicktime"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadVideoFile(f, idx);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-[#252D3C] pt-5">
                <label className="block text-xs font-medium text-amber-300 mb-1.5">
                  Internal Admin Notes (Never Public)
                </label>
                <textarea
                  rows={2}
                  value={editorDraft.internalNotes}
                  onChange={(e) => setEditorDraft({ ...editorDraft, internalNotes: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#252D3C] pt-5">
                <button
                  type="button"
                  onClick={() => setEditorDraft(null)}
                  className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs font-medium text-[#E8ECF2]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={(e) => void handleSave(e, 'draft')}
                  className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#3E4C63]"
                >
                  Save as Draft
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-[#2E8BFF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF]"
                >
                  {saving ? 'Saving…' : 'Save Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewProject && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[#252D3C] bg-[#07090D] p-6 sm:p-8">
            <div className="flex items-center justify-between border-b border-[#252D3C] pb-4 mb-6">
              <div className="text-xs text-[#52A0FF]">
                Public Presentation Preview · Status: {previewProject.publicationStatus}
              </div>
              <button type="button" onClick={() => setPreviewProject(null)} className="text-[#93A0B4] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="aspect-[16/9] overflow-hidden rounded-lg border border-[#252D3C] mb-6">
              <SafeImage
                src={previewProject.bannerUrl || previewProject.thumbnailUrl}
                alt={previewProject.title}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex items-center gap-4 mb-4">
              <ProjectEmblem logoUrl={previewProject.logoUrl} title={previewProject.title} size="md" />
              <div>
                <h3 className="font-display text-2xl font-bold text-[#F1F5FA]">{previewProject.title}</h3>
                <div className="text-xs text-[#93A0B4]">
                  {previewProject.categoryName} · {previewProject.developmentStatus} · {previewProject.year}
                </div>
              </div>
            </div>
            <p className="text-sm text-[#C2CBD8] leading-relaxed">
              {previewProject.fullDescription || previewProject.shortDescription}
            </p>
            <div className="mt-6 flex items-center justify-end gap-3 border-t border-[#252D3C] pt-4">
              {previewProject.publicationStatus !== 'published' && (
                <button
                  type="button"
                  onClick={() => {
                    void quickStatusChange(previewProject, 'published');
                    setPreviewProject(null);
                  }}
                  className="rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF]"
                >
                  Approve & Publish
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewProject(null)}
                className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs font-medium text-[#E8ECF2]"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Project"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title || ''}"? This cannot be undone.`}
        confirmLabel="Delete Permanently"
        destructive
        busy={saving}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <MediaPickerModal
        open={Boolean(pickerField)}
        title={
          pickerField === 'logoUrl'
            ? 'Select Project Logo'
            : pickerField === 'bannerUrl'
              ? 'Select Project Banner'
              : 'Select Project Thumbnail'
        }
        mediaAssets={mediaAssets}
        photos={photos}
        projects={projects}
        defaultKind={pickerField === 'logoUrl' ? 'Logo' : 'Banner'}
        onSelect={(url) => {
          if (!pickerField) return;
          setEditorDraft((prev) =>
            prev
              ? {
                  ...prev,
                  [pickerField]: url,
                  ...(pickerField === 'bannerUrl' && !prev.thumbnailUrl ? { thumbnailUrl: url } : {}),
                }
              : prev,
          );
        }}
        onClose={() => setPickerField(null)}
        onAssetsUpdated={onRefresh}
      />
    </div>
  );
};
