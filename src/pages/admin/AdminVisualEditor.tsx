import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  History,
  Image as ImageIcon,
  Layers,
  Menu,
  Monitor,
  Palette,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Undo2,
  Volume2,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useSound } from '../../contexts/SoundContext';
import { useVisualConfig, VisualPreviewOverrideProvider } from '../../contexts/VisualConfigContext';
import {
  adminGetVisualEditorState,
  adminListMediaAssets,
  adminListPhotos,
  adminListProjects,
  adminPublishVisualConfig,
  adminSaveDraftVisualConfig,
  getPublicSiteSettings,
  listPublicAlbums,
  listPublicAnnouncements,
  listPublicProjects,
  listPublicUpdates,
} from '../../lib/repository';
import {
  EXECUTIVE_COLLECTION_MEDIA,
  GENERATED_BANNERS,
  INITIAL_SITE_SETTINGS,
} from '../../lib/seedData';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import type {
  AlbumRecord,
  AnnouncementRecord,
  MediaAssetRecord,
  PhotoRecord,
  ProjectRecord,
  SiteSettingsRecord,
  UpdateRecord,
} from '../../lib/types';
import {
  createHistoryState,
  DEFAULT_VISUAL_CONFIG,
  duplicateSectionById,
  moveSectionByIndex,
  parseVisualConfigJson,
  pushHistoryState,
  redoHistory,
  removeSectionById,
  SECTION_TEMPLATES,
  undoHistory,
  type VisualBrandConfig,
  type VisualEffectsConfig,
  type VisualExecutiveProfile,
  type VisualHistoryState,
  type VisualMediaConfig,
  type VisualNavItemConfig,
  type VisualRevisionRecord,
  type VisualSectionConfig,
  type VisualSiteConfig,
  type VisualSoundConfig,
  type VisualThemeTokens,
} from '../../lib/visualConfig';
import { MobileBottomNavBar, PublicFooterBar, PublicHeaderBar } from '../../components/PublicLayout';
import { VisualSectionRenderer } from '../../components/VisualSectionRenderer';
import { MediaPickerModal } from '../../components/MediaPickerModal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ThemePanel } from '../../components/visual-editor/ThemePanel';
import { NavigationPanel } from '../../components/visual-editor/NavigationPanel';
import { MediaManagerPanel } from '../../components/visual-editor/MediaManagerPanel';
import { SectionInspector } from '../../components/visual-editor/SectionInspector';
import { EffectsPanel } from '../../components/visual-editor/EffectsPanel';
import { SoundPanel } from '../../components/visual-editor/SoundPanel';
import { ExecutivesPanel } from '../../components/visual-editor/ExecutivesPanel';

type LeftTab = 'sections' | 'inspector' | 'theme' | 'effects' | 'sound' | 'executives' | 'navigation' | 'media' | 'history';

export const AdminVisualEditor: React.FC = () => {
  const { user, authReady, isSuperAdmin } = useAuth();
  const toast = useToast();
  const { playSound } = useSound();
  const { reloadPublished } = useVisualConfig();

  const [loading, setLoading] = useState(true);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [history, setHistory] = useState<VisualHistoryState>(() =>
    createHistoryState(DEFAULT_VISUAL_CONFIG),
  );
  const [publishedRevision, setPublishedRevision] = useState(0);
  const [lastSavedSnapshot, setLastSavedSnapshot] = useState(() =>
    JSON.stringify(DEFAULT_VISUAL_CONFIG),
  );
  const [revisions, setRevisions] = useState<VisualRevisionRecord[]>([]);

  const [leftTab, setLeftTab] = useState<LeftTab>('sections');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
    DEFAULT_VISUAL_CONFIG.sections[0]?.id || null,
  );
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);

  // Live portfolio data for accurate preview rendering
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [updates, setUpdates] = useState<UpdateRecord[]>([]);
  const [albums, setAlbums] = useState<AlbumRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [settings, setSettings] = useState<SiteSettingsRecord | null>(null);

  // Media Library records
  const [mediaAssets, setMediaAssets] = useState<MediaAssetRecord[]>([]);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [adminProjects, setAdminProjects] = useState<ProjectRecord[]>([]);
  const [pickerTarget, setPickerTarget] = useState<
    null | { kind: 'logo' } | { kind: 'section'; sectionId: string } | { kind: 'exec'; execId: string }
  >(null);

  // Dialogs
  const [pendingDeleteSectionId, setPendingDeleteSectionId] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishLabel, setPublishLabel] = useState('');
  const [publishSummary, setPublishSummary] = useState('');

  const config = history.present;
  const isDirty = useMemo(
    () => JSON.stringify(config) !== lastSavedSnapshot,
    [config, lastSavedSnapshot],
  );

  const loadEditorData = useCallback(async () => {
    setLoading(true);
    try {
      const [editorState, pubProjects, pubUpdates, pubAlbums, pubAnn, pubSettings, mAssets, mPhotos, aProjects] =
        await Promise.all([
          adminGetVisualEditorState(),
          listPublicProjects(),
          listPublicUpdates(),
          listPublicAlbums(),
          listPublicAnnouncements(),
          getPublicSiteSettings(),
          adminListMediaAssets(),
          adminListPhotos(),
          adminListProjects(),
        ]);

      setHistory(createHistoryState(editorState.draft));
      setPublishedRevision(editorState.publishedRevisionNumber);
      setLastSavedSnapshot(JSON.stringify(editorState.draft));
      setRevisions(editorState.revisions);
      setSelectedSectionId(editorState.draft.sections[0]?.id || null);

      setProjects(pubProjects);
      setUpdates(pubUpdates);
      setAlbums(pubAlbums);
      setAnnouncements(pubAnn);
      setSettings(pubSettings);
      setMediaAssets(mAssets);
      setPhotos(mPhotos);
      setAdminProjects(aProjects);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const refreshMediaLibrary = useCallback(async () => {
    const [mAssets, mPhotos, aProjects] = await Promise.all([
      adminListMediaAssets(),
      adminListPhotos(),
      adminListProjects(),
    ]);
    setMediaAssets(mAssets);
    setPhotos(mPhotos);
    setAdminProjects(aProjects);
  }, []);

  useEffect(() => {
    if (!authReady || !user || !isSuperAdmin) return;
    void loadEditorData();
  }, [authReady, user, isSuperAdmin, loadEditorData]);

  const commitConfig = useCallback((updater: (prev: VisualSiteConfig) => VisualSiteConfig) => {
    setHistory((prev) => pushHistoryState(prev, updater(prev.present)));
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((prev) => undoHistory(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((prev) => redoHistory(prev));
  }, []);

  // Keyboard shortcuts for Undo / Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const handleChangeTheme = useCallback(
    (patch: Partial<VisualThemeTokens>, presetName?: string) => {
      commitConfig((prev) => ({
        ...prev,
        presetName: presetName ?? prev.presetName,
        theme: { ...prev.theme, ...patch },
      }));
    },
    [commitConfig],
  );

  const handleChangeBrand = useCallback(
    (patch: Partial<VisualBrandConfig>) => {
      commitConfig((prev) => ({
        ...prev,
        brand: { ...prev.brand, ...patch },
      }));
    },
    [commitConfig],
  );

  const handleChangeNavItems = useCallback(
    (next: VisualNavItemConfig[]) => {
      commitConfig((prev) => ({ ...prev, navItems: next }));
    },
    [commitConfig],
  );

  const handleChangeEffects = useCallback(
    (patch: Partial<VisualEffectsConfig>) => {
      commitConfig((prev) => ({ ...prev, effects: { ...prev.effects, ...patch } }));
    },
    [commitConfig],
  );

  const handleChangeSound = useCallback(
    (patch: Partial<VisualSoundConfig>) => {
      commitConfig((prev) => ({ ...prev, sound: { ...prev.sound, ...patch } }));
    },
    [commitConfig],
  );

  const handleChangeExecutives = useCallback(
    (next: VisualExecutiveProfile[]) => {
      commitConfig((prev) => ({ ...prev, executives: next }));
    },
    [commitConfig],
  );

  const handleUpdateSection = useCallback(
    (sectionId: string, patch: Partial<VisualSectionConfig>) => {
      commitConfig((prev) => ({
        ...prev,
        sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, ...patch } : s)),
      }));
    },
    [commitConfig],
  );

  const handleUpdateSectionMedia = useCallback(
    (sectionId: string, patch: Partial<VisualMediaConfig>) => {
      commitConfig((prev) => ({
        ...prev,
        sections: prev.sections.map((s) =>
          s.id === sectionId && s.media ? { ...s, media: { ...s.media, ...patch } } : s,
        ),
      }));
    },
    [commitConfig],
  );

  const handleQuickAction = useCallback(
    (action: 'up' | 'down' | 'duplicate' | 'toggle' | 'delete', sectionId: string) => {
      if (action === 'delete') {
        setPendingDeleteSectionId(sectionId);
        return;
      }
      if (action === 'duplicate') {
        let createdId: string | null = null;
        commitConfig((prev) => {
          const res = duplicateSectionById(prev.sections, sectionId);
          createdId = res.newId;
          return { ...prev, sections: res.sections };
        });
        if (createdId) setSelectedSectionId(createdId);
        return;
      }
      commitConfig((prev) => {
        const idx = prev.sections.findIndex((s) => s.id === sectionId);
        if (idx === -1) return prev;
        if (action === 'up') {
          return { ...prev, sections: moveSectionByIndex(prev.sections, idx, idx - 1) };
        }
        if (action === 'down') {
          return { ...prev, sections: moveSectionByIndex(prev.sections, idx, idx + 1) };
        }
        return {
          ...prev,
          sections: prev.sections.map((s) =>
            s.id === sectionId ? { ...s, visible: !s.visible } : s,
          ),
        };
      });
    },
    [commitConfig],
  );

  const confirmDeleteSection = () => {
    if (!pendingDeleteSectionId) return;
    commitConfig((prev) => {
      const nextSections = removeSectionById(prev.sections, pendingDeleteSectionId);
      if (selectedSectionId === pendingDeleteSectionId) {
        setSelectedSectionId(nextSections[0]?.id || null);
      }
      return { ...prev, sections: nextSections };
    });
    setPendingDeleteSectionId(null);
    toast.info('Section removed from draft.');
  };

  const handleAddTemplate = (templateIndex: number) => {
    const tpl = SECTION_TEMPLATES[templateIndex];
    if (!tpl) return;
    const newSection = tpl.create();
    commitConfig((prev) => ({
      ...prev,
      sections: [...prev.sections, newSection],
    }));
    setSelectedSectionId(newSection.id);
    setShowTemplatePicker(false);
    toast.success(`Added "${tpl.label}" section to draft.`);
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    try {
      await adminSaveDraftVisualConfig(config, config.presetName, publishedRevision);
      setLastSavedSnapshot(JSON.stringify(config));
      playSound('success');
      toast.success('Draft saved privately. Visitors still see the published version.');
    } catch (err) {
      playSound('error');
      toast.error(formatUserFacingError(err));
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const nextRev = publishedRevision + 1;
      await adminPublishVisualConfig(
        config,
        nextRev,
        publishLabel || config.presetName || `Revision ${nextRev}`,
        publishSummary || `Published layout & theme update v${nextRev}`,
      );
      setPublishedRevision(nextRev);
      setLastSavedSnapshot(JSON.stringify(config));
      setPublishModalOpen(false);
      setPublishLabel('');
      setPublishSummary('');
      await reloadPublished();
      const refreshed = await adminGetVisualEditorState();
      setRevisions(refreshed.revisions);
      playSound('publish');
      toast.success(`Published v${nextRev} live to the Public Innovation Hub.`);
    } catch (err) {
      playSound('error');
      toast.error(formatUserFacingError(err));
    } finally {
      setPublishing(false);
    }
  };

  const handleRestoreRevisionToDraft = (rev: VisualRevisionRecord) => {
    const parsed = parseVisualConfigJson(rev.configJson);
    commitConfig(() => parsed);
    setSelectedSectionId(parsed.sections[0]?.id || null);
    toast.info(`Loaded v${rev.revisionNumber} into draft. Preview it, then Save or Publish.`);
  };

  const handleResetDefault = () => {
    commitConfig(() => DEFAULT_VISUAL_CONFIG);
    setSelectedSectionId(DEFAULT_VISUAL_CONFIG.sections[0]?.id || null);
    setConfirmResetOpen(false);
    toast.info('Reset draft to default RAMTi layout. Save or Publish to apply.');
  };

  const getShowcaseCover = useCallback((proj: ProjectRecord): string => {
    const raw = proj.bannerUrl || proj.thumbnailUrl || '';
    if (
      proj.slug === 'auto-electric-lab-remastered-executive-edition' &&
      raw === EXECUTIVE_COLLECTION_MEDIA.bannerFlagship
    ) {
      return GENERATED_BANNERS.executiveStudio;
    }
    return raw || GENERATED_BANNERS.hero;
  }, []);

  const previewSectionData = useMemo(
    () => ({
      projects,
      updates,
      albums,
      announcements,
      techPillars: settings?.techPillars || INITIAL_SITE_SETTINGS.techPillars || [],
      loading: false,
      openSearch: () => {},
      getShowcaseCover,
    }),
    [projects, updates, albums, announcements, settings, getShowcaseCover],
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#07090D] flex items-center justify-center text-sm text-[#93A0B4]">
        Verifying Super Admin privileges…
      </div>
    );
  }

  if (!user || !isSuperAdmin) {
    return <Navigate to="/admin/login" replace />;
  }

  const selectedIndex = config.sections.findIndex((s) => s.id === selectedSectionId);
  const selectedSection = selectedIndex >= 0 ? config.sections[selectedIndex] : null;
  const previewFrameWidth =
    previewViewport === 'mobile' ? '390px' : previewViewport === 'tablet' ? '768px' : '100%';

  return (
    <div className="h-screen flex flex-col bg-[#06080C] text-[#E8ECF2] overflow-hidden">
      {/* Top Executive Command Bar */}
      <header className="h-14 shrink-0 border-b border-[#252D3C] bg-[#0B0E14] px-3 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/admin/dashboard"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#11151D] px-2.5 py-1.5 text-xs font-medium text-[#E8ECF2] hover:border-[#22D3EE] shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">HQ</span>
          </Link>
          <div className="min-w-0 hidden md:block">
            <div className="flex items-center gap-2">
              <span className="font-display italic text-sm font-bold text-[#F1F5FA] truncate">
                RAMTi Visual Studio
              </span>
              <span className="rounded bg-[#11151D] border border-[#252D3C] px-1.5 py-0.5 font-mono-nums text-[10px] text-[#22D3EE]">
                Live v{publishedRevision}
              </span>
              {isDirty && (
                <span className="rounded bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
                  Unsaved changes
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Viewport Toggle */}
        <div className="flex items-center gap-1 rounded-md border border-[#252D3C] bg-[#07090D] p-0.5">
          {[
            { id: 'desktop' as const, label: 'Desktop', icon: Monitor },
            { id: 'tablet' as const, label: 'Tablet', icon: Tablet },
            { id: 'mobile' as const, label: 'Mobile', icon: Smartphone },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setPreviewViewport(id)}
              title={label}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                previewViewport === id
                  ? 'bg-[#2E8BFF] text-white'
                  : 'text-[#93A0B4] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={history.past.length === 0}
            onClick={handleUndo}
            title="Undo (Ctrl+Z)"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#252D3C] bg-[#11151D] text-[#E8ECF2] hover:border-[#3A465C] disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={history.future.length === 0}
            onClick={handleRedo}
            title="Redo (Ctrl+Shift+Z)"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#252D3C] bg-[#11151D] text-[#E8ECF2] hover:border-[#3A465C] disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            title="Reset to default RAMTi layout"
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#252D3C] bg-[#11151D] text-[#93A0B4] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={savingDraft || loading}
            onClick={() => void handleSaveDraft()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-1.5 text-xs font-medium text-[#E8ECF2] hover:border-[#22D3EE] disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5 text-[#22D3EE]" />
            <span className="hidden sm:inline">{savingDraft ? 'Saving…' : 'Save Draft'}</span>
          </button>
          <button
            type="button"
            disabled={publishing || loading}
            onClick={() => {
              setPublishLabel(config.presetName);
              setPublishModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#2E8BFF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-45"
          >
            <Send className="h-3.5 w-3.5" />
            Publish Live
          </button>
        </div>
      </header>

      {/* Main 3-Pane Studio */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center text-sm text-[#93A0B4]">
          Loading Super Admin Visual Editor…
        </div>
      ) : (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          {/* Left Panel: Builder / Theme / Nav / Media / History */}
          <aside className="w-full lg:w-[320px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#252D3C] bg-[#090C12] flex flex-col max-h-[38vh] lg:max-h-none">
            <div className="flex overflow-x-auto border-b border-[#252D3C] bg-[#0B0E14] shrink-0">
              {[
                { id: 'sections' as const, label: 'Sections', icon: Layers, mobileOnly: false },
                { id: 'inspector' as const, label: 'Edit', icon: SlidersHorizontal, mobileOnly: true },
                { id: 'theme' as const, label: 'Theme', icon: Palette, mobileOnly: false },
                { id: 'effects' as const, label: 'FX', icon: Sparkles, mobileOnly: false },
                { id: 'sound' as const, label: 'Sound', icon: Volume2, mobileOnly: false },
                { id: 'executives' as const, label: 'Leaders', icon: ShieldCheck, mobileOnly: false },
                { id: 'navigation' as const, label: 'Nav', icon: Menu, mobileOnly: false },
                { id: 'media' as const, label: 'Media', icon: ImageIcon, mobileOnly: false },
                { id: 'history' as const, label: 'History', icon: History, mobileOnly: false },
              ].map(({ id, label, icon: Icon, mobileOnly }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLeftTab(id)}
                  className={`${mobileOnly ? 'xl:hidden flex' : 'flex'} shrink-0 min-w-[54px] flex-col items-center justify-center gap-1 py-2.5 px-2 text-[10px] font-medium border-b-2 transition-colors ${
                    leftTab === id
                      ? 'border-[#22D3EE] text-[#22D3EE] bg-[#22D3EE]/5'
                      : 'border-transparent text-[#93A0B4] hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3.5">
              {leftTab === 'sections' && (
                <div className="space-y-3 pb-8">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91]">
                      Homepage Sections ({config.sections.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowTemplatePicker((p) => !p)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#2E8BFF] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#52A0FF]"
                    >
                      <Plus className="h-3 w-3" /> Add
                    </button>
                  </div>

                  {showTemplatePicker && (
                    <div className="rounded-lg border border-[#22D3EE]/40 bg-[#0B0E14] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#22D3EE]">
                        <span>Insert Section Template</span>
                        <button type="button" onClick={() => setShowTemplatePicker(false)}>
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {SECTION_TEMPLATES.map((tpl, idx) => (
                        <button
                          key={tpl.type + idx}
                          type="button"
                          onClick={() => handleAddTemplate(idx)}
                          className="w-full rounded border border-[#252D3C] bg-[#11151D] px-2.5 py-2 text-left hover:border-[#22D3EE]"
                        >
                          <div className="text-xs font-semibold text-[#F1F5FA]">{tpl.label}</div>
                          <div className="text-[10px] text-[#93A0B4]">{tpl.description}</div>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {config.sections.map((sec, idx) => {
                      const active = sec.id === selectedSectionId;
                      return (
                        <div
                          key={sec.id}
                          draggable
                          onDragStart={() => setDragIndex(idx)}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragOverIndex(idx);
                          }}
                          onDragLeave={() => setDragOverIndex(null)}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (dragIndex !== null && dragIndex !== idx) {
                              commitConfig((prev) => ({
                                ...prev,
                                sections: moveSectionByIndex(prev.sections, dragIndex, idx),
                              }));
                            }
                            setDragIndex(null);
                            setDragOverIndex(null);
                          }}
                          onDragEnd={() => {
                            setDragIndex(null);
                            setDragOverIndex(null);
                          }}
                          onClick={() => setSelectedSectionId(sec.id)}
                          className={`group flex items-center gap-2 rounded-lg border px-2 py-2 cursor-pointer transition-colors ${
                            active
                              ? 'border-[#22D3EE] bg-[#22D3EE]/10'
                              : dragOverIndex === idx
                              ? 'border-[#2E8BFF] bg-[#2E8BFF]/10'
                              : 'border-[#252D3C] bg-[#0B0E14] hover:border-[#3A465C]'
                          } ${!sec.visible ? 'opacity-55' : ''}`}
                        >
                          <GripVertical className="h-3.5 w-3.5 text-[#6E7C91] shrink-0 cursor-grab" />
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-medium text-[#F1F5FA] truncate">{sec.label}</div>
                            <div className="text-[10px] text-[#6E7C91] truncate">{sec.type}</div>
                          </div>
                          <div
                            className="flex items-center gap-0.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleQuickAction('up', sec.id)}
                              className="p-0.5 text-[#6E7C91] hover:text-white disabled:opacity-25"
                              title="Move up"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === config.sections.length - 1}
                              onClick={() => handleQuickAction('down', sec.id)}
                              className="p-0.5 text-[#6E7C91] hover:text-white disabled:opacity-25"
                              title="Move down"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickAction('toggle', sec.id)}
                              className="p-0.5 text-[#6E7C91] hover:text-white"
                              title={sec.visible ? 'Hide' : 'Show'}
                            >
                              {sec.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickAction('duplicate', sec.id)}
                              className="p-0.5 text-[#6E7C91] hover:text-white"
                              title="Duplicate"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={config.sections.length <= 1}
                              onClick={() => handleQuickAction('delete', sec.id)}
                              className="p-0.5 text-red-400 hover:text-red-300 disabled:opacity-25"
                              title="Delete"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {leftTab === 'inspector' && (
                <SectionInspector
                  section={selectedSection}
                  sectionIndex={selectedIndex}
                  totalSections={config.sections.length}
                  onUpdate={(patch) => {
                    if (selectedSection) handleUpdateSection(selectedSection.id, patch);
                  }}
                  onUpdateMedia={(patch) => {
                    if (selectedSection) handleUpdateSectionMedia(selectedSection.id, patch);
                  }}
                  onOpenMediaLibrary={() => {
                    if (selectedSection) setPickerTarget({ kind: 'section', sectionId: selectedSection.id });
                  }}
                  onQuickAction={(action) => {
                    if (selectedSection) handleQuickAction(action, selectedSection.id);
                  }}
                />
              )}

              {leftTab === 'theme' && (
                <ThemePanel
                  config={config}
                  onChangeTheme={handleChangeTheme}
                  onChangeBrand={handleChangeBrand}
                  onPickLogo={() => setPickerTarget({ kind: 'logo' })}
                />
              )}

              {leftTab === 'effects' && (
                <EffectsPanel
                  effects={config.effects}
                  onChange={handleChangeEffects}
                />
              )}

              {leftTab === 'sound' && (
                <SoundPanel
                  sound={config.sound}
                  onChange={handleChangeSound}
                />
              )}

              {leftTab === 'executives' && (
                <ExecutivesPanel
                  executives={config.executives}
                  onChange={handleChangeExecutives}
                  onOpenLibrary={(execId) => setPickerTarget({ kind: 'exec', execId })}
                  onAssetsUpdated={refreshMediaLibrary}
                />
              )}

              {leftTab === 'navigation' && (
                <NavigationPanel
                  navItems={config.navItems}
                  onChangeNavItems={handleChangeNavItems}
                />
              )}

              {leftTab === 'media' && (
                <MediaManagerPanel
                  brand={config.brand}
                  sections={config.sections}
                  onChangeBrand={handleChangeBrand}
                  onChangeSectionMedia={handleUpdateSectionMedia}
                  onOpenLibrary={(target) => setPickerTarget(target)}
                  onAssetsUpdated={refreshMediaLibrary}
                />
              )}

              {leftTab === 'history' && (
                <div className="space-y-3 pb-8">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91]">
                    Published Revision History
                  </div>
                  {revisions.length === 0 ? (
                    <div className="rounded-lg border border-[#252D3C] bg-[#0B0E14] p-4 text-xs text-[#93A0B4]">
                      No published visual revisions yet. Click <strong className="text-white">Publish Live</strong> to create Revision v1.
                    </div>
                  ) : (
                    revisions.map((rev) => (
                      <div
                        key={rev.id}
                        className="rounded-lg border border-[#252D3C] bg-[#0B0E14] p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-nums text-xs font-semibold text-[#22D3EE]">
                            v{rev.revisionNumber}
                          </span>
                          <span className="text-[10px] text-[#6E7C91] truncate">{rev.publishedByEmail}</span>
                        </div>
                        <div className="text-xs font-semibold text-[#F1F5FA]">{rev.label}</div>
                        {rev.summary && (
                          <div className="text-[11px] text-[#93A0B4] leading-snug">{rev.summary}</div>
                        )}
                        <div className="pt-1.5 flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleRestoreRevisionToDraft(rev)}
                            className="flex-1 rounded border border-[#252D3C] bg-[#11151D] py-1.5 text-[11px] font-medium text-[#E8ECF2] hover:border-[#22D3EE]"
                          >
                            Load into Draft
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </aside>

          {/* Center Live Preview Canvas */}
          <main className="flex-1 overflow-auto bg-[#030508] p-3 sm:p-6 flex flex-col items-center">
            <div
              className="w-full transition-all duration-300 rounded-xl border border-[#252D3C] overflow-hidden shadow-2xl bg-[#07090D]"
              style={{ maxWidth: previewFrameWidth }}
            >
              <VisualPreviewOverrideProvider
                config={config}
                selectedSectionId={selectedSectionId}
                previewViewport={previewViewport}
                onSelectSection={setSelectedSectionId}
                onQuickAction={handleQuickAction}
              >
                <PublicHeaderBar visualConfig={config} isPreview />
                <div>
                  {config.sections.map((section, idx) => (
                    <VisualSectionRenderer
                      key={section.id}
                      section={section}
                      sectionIndex={idx}
                      totalSections={config.sections.length}
                      siteConfig={config}
                      data={previewSectionData}
                    />
                  ))}
                </div>
                <PublicFooterBar visualConfig={config} settings={settings} isPreview />
                <MobileBottomNavBar visualConfig={config} isPreview />
              </VisualPreviewOverrideProvider>
            </div>
          </main>

          {/* Right Element Inspector */}
          <aside className="hidden xl:block w-[320px] shrink-0 border-l border-[#252D3C] bg-[#090C12] overflow-y-auto p-4">
            <SectionInspector
              section={selectedSection}
              sectionIndex={selectedIndex}
              totalSections={config.sections.length}
              onUpdate={(patch) => {
                if (selectedSection) handleUpdateSection(selectedSection.id, patch);
              }}
              onUpdateMedia={(patch) => {
                if (selectedSection) handleUpdateSectionMedia(selectedSection.id, patch);
              }}
              onOpenMediaLibrary={() => {
                if (selectedSection) setPickerTarget({ kind: 'section', sectionId: selectedSection.id });
              }}
              onQuickAction={(action) => {
                if (selectedSection) handleQuickAction(action, selectedSection.id);
              }}
            />
          </aside>
        </div>
      )}

      {/* Media Picker Modal */}
      <MediaPickerModal
        open={Boolean(pickerTarget)}
        title={
          pickerTarget?.kind === 'logo'
            ? 'Select Brand Logo'
            : pickerTarget?.kind === 'exec'
            ? 'Select Executive Portrait'
            : 'Select Section Image'
        }
        mediaAssets={mediaAssets}
        photos={photos}
        projects={adminProjects}
        defaultKind={pickerTarget?.kind === 'logo' || pickerTarget?.kind === 'exec' ? 'Branding' : 'Banner'}
        onAssetsUpdated={refreshMediaLibrary}
        onSelect={(url) => {
          if (pickerTarget?.kind === 'logo') {
            handleChangeBrand({ logoUrl: url });
          } else if (pickerTarget?.kind === 'exec') {
            commitConfig((prev) => ({
              ...prev,
              executives: prev.executives.map((ex) =>
                ex.id === pickerTarget.execId ? { ...ex, avatarUrl: url, focalX: 50, focalY: 28, zoom: 1 } : ex,
              ),
            }));
          } else if (pickerTarget?.kind === 'section') {
            handleUpdateSectionMedia(pickerTarget.sectionId, { url });
          }
          setPickerTarget(null);
        }}
        onClose={() => setPickerTarget(null)}
      />

      {/* Delete Section Confirm */}
      <ConfirmDialog
        open={Boolean(pendingDeleteSectionId)}
        title="Delete Homepage Section?"
        description="This removes the section from your current draft. Visitors will not see this change until you Publish Live, and you can undo anytime before saving."
        confirmLabel="Remove Section"
        destructive
        onConfirm={confirmDeleteSection}
        onCancel={() => setPendingDeleteSectionId(null)}
      />

      {/* Reset Default Confirm */}
      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Draft to Default Layout?"
        description="This replaces your current draft with the factory RAMTi Innovation Hub layout and theme tokens. Your published revision remains live until you publish again."
        confirmLabel="Reset Draft"
        destructive
        onConfirm={handleResetDefault}
        onCancel={() => setConfirmResetOpen(false)}
      />

      {/* Publish Revision Modal */}
      {publishModalOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Publish Visual Changes"
          onClick={(e) => {
            if (e.target === e.currentTarget && !publishing) setPublishModalOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-xl border border-[#252D3C] bg-[#0B0E14] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#F1F5FA]">
                  Publish Revision v{publishedRevision + 1} Live
                </h2>
                <p className="mt-1 text-xs text-[#93A0B4]">
                  Updates the live Public Innovation Hub immediately and saves a snapshot in revision history.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                disabled={publishing}
                className="text-[#93A0B4] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block text-xs text-[#C8D3E3]">
              Revision Label
              <input
                type="text"
                value={publishLabel}
                onChange={(e) => setPublishLabel(e.target.value)}
                placeholder="e.g. RAMTi Navy Refresh"
                className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-2 text-xs text-[#F1F5FA]"
              />
            </label>
            <label className="block text-xs text-[#C8D3E3]">
              Change Summary (optional)
              <textarea
                rows={3}
                value={publishSummary}
                onChange={(e) => setPublishSummary(e.target.value)}
                placeholder="Brief note describing what changed…"
                className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-2 text-xs text-[#F1F5FA]"
              />
            </label>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={publishing}
                onClick={() => setPublishModalOpen(false)}
                className="rounded-md border border-[#252D3C] bg-[#11151D] px-4 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#3A465C]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublish()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" />
                {publishing ? 'Publishing…' : 'Publish Now'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
