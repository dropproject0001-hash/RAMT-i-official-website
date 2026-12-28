import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckSquare,
  ExternalLink,
  FileSpreadsheet,
  FolderPlus,
  Loader2,
  Plus,
  Presentation,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import { useGoogleDrive } from '../../contexts/GoogleDriveContext';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { logActivity } from '../../lib/repository';
import {
  addSlideToPresentation,
  createProjectBriefingDeck,
  createWorkspaceTask,
  deleteWorkspaceTask,
  exportProjectsToGoogleSheet,
  getWorkspacePresentation,
  listWorkspacePresentations,
  listWorkspaceTaskLists,
  listWorkspaceTasks,
  setWorkspaceTaskCompleted,
  type WorkspacePresentationDetail,
  type WorkspacePresentationSummary,
  type WorkspaceTaskItem,
  type WorkspaceTaskList,
} from '../../lib/googleWorkspace';
import type { ProjectRecord } from '../../lib/types';

interface AdminWorkspaceStudioProps {
  projects: ProjectRecord[];
}

type PendingWorkspaceConfirm =
  | { kind: 'create-deck'; project: ProjectRecord }
  | { kind: 'add-slide'; presentationId: string; presentationTitle: string; heading: string; body: string }
  | { kind: 'create-task'; listId: string; listTitle: string; title: string; notes: string }
  | { kind: 'toggle-task'; listId: string; task: WorkspaceTaskItem; nextCompleted: boolean }
  | { kind: 'delete-task'; listId: string; task: WorkspaceTaskItem }
  | { kind: 'export-sheet' }
  | null;

const GoogleSignInMark = () => (
  <svg viewBox="0 0 48 48" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

export const AdminWorkspaceStudio: React.FC<AdminWorkspaceStudioProps> = ({ projects }) => {
  const drive = useGoogleDrive();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'slides' | 'tasks'>('slides');
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  // Slides state
  const [presentations, setPresentations] = useState<WorkspacePresentationSummary[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState<string>('');
  const [selectedDeck, setSelectedDeck] = useState<WorkspacePresentationDetail | null>(null);
  const [briefingProjectId, setBriefingProjectId] = useState<string>(projects[0]?.id || '');
  const [slideHeading, setSlideHeading] = useState('');
  const [slideBody, setSlideBody] = useState('');
  const [lastSheetUrl, setLastSheetUrl] = useState<string | null>(null);

  // Tasks state
  const [taskLists, setTaskLists] = useState<WorkspaceTaskList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [tasks, setTasks] = useState<WorkspaceTaskItem[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskNotes, setNewTaskNotes] = useState('');

  // Confirmation & busy state
  const [confirmOp, setConfirmOp] = useState<PendingWorkspaceConfirm>(null);
  const [opBusy, setOpBusy] = useState(false);

  useEffect(() => {
    if (!briefingProjectId && projects.length > 0) {
      setBriefingProjectId(projects[0].id);
    }
  }, [projects, briefingProjectId]);

  const loadWorkspaceData = useCallback(async () => {
    if (!drive.accessToken) return;
    setLoadingWorkspace(true);
    try {
      const [decks, lists] = await Promise.all([
        listWorkspacePresentations(drive.accessToken),
        listWorkspaceTaskLists(drive.accessToken),
      ]);
      setPresentations(decks);
      setTaskLists(lists);

      if (lists.length > 0) {
        const listId = lists.some((l) => l.id === selectedListId) ? selectedListId : lists[0].id;
        setSelectedListId(listId);
        const items = await listWorkspaceTasks(drive.accessToken, listId);
        setTasks(items);
      } else {
        setTasks([]);
      }
    } catch (err) {
      drive.handleDriveError(err);
    } finally {
      setLoadingWorkspace(false);
    }
  }, [drive, selectedListId]);

  useEffect(() => {
    if (drive.accessToken && !drive.needsReconnect) {
      void loadWorkspaceData();
    }
  }, [drive.accessToken, drive.needsReconnect, loadWorkspaceData]);

  const handleSelectPresentation = async (id: string) => {
    if (!drive.accessToken) return;
    setSelectedDeckId(id);
    setLoadingWorkspace(true);
    try {
      const detail = await getWorkspacePresentation(drive.accessToken, id);
      setSelectedDeck(detail);
    } catch (err) {
      toast.error(drive.handleDriveError(err));
    } finally {
      setLoadingWorkspace(false);
    }
  };

  const handleSelectTaskList = async (listId: string) => {
    if (!drive.accessToken) return;
    setSelectedListId(listId);
    setLoadingWorkspace(true);
    try {
      const items = await listWorkspaceTasks(drive.accessToken, listId);
      setTasks(items);
    } catch (err) {
      toast.error(drive.handleDriveError(err));
    } finally {
      setLoadingWorkspace(false);
    }
  };

  const executeConfirmedOperation = async () => {
    if (!confirmOp || !drive.accessToken) return;
    setOpBusy(true);
    try {
      if (confirmOp.kind === 'create-deck') {
        const created = await createProjectBriefingDeck(drive.accessToken, confirmOp.project);
        toast.success(`Created Google Slides deck "${created.title}".`);
        setSelectedDeckId(created.presentationId);
        setSelectedDeck(created);
        await logActivity('create', 'google_slides', `Created briefing presentation for ${confirmOp.project.title}`, created.presentationId);
        await loadWorkspaceData();
      } else if (confirmOp.kind === 'add-slide') {
        const updated = await addSlideToPresentation(
          drive.accessToken,
          confirmOp.presentationId,
          confirmOp.heading,
          confirmOp.body,
        );
        setSelectedDeck(updated);
        setSlideHeading('');
        setSlideBody('');
        toast.success(`Added slide to "${confirmOp.presentationTitle}".`);
      } else if (confirmOp.kind === 'create-task') {
        await createWorkspaceTask(drive.accessToken, confirmOp.listId, {
          title: confirmOp.title,
          notes: confirmOp.notes,
        });
        setNewTaskTitle('');
        setNewTaskNotes('');
        toast.success('Added task to Google Tasks.');
        await handleSelectTaskList(confirmOp.listId);
      } else if (confirmOp.kind === 'toggle-task') {
        await setWorkspaceTaskCompleted(
          drive.accessToken,
          confirmOp.listId,
          confirmOp.task.id,
          confirmOp.nextCompleted,
        );
        toast.success(confirmOp.nextCompleted ? 'Task marked completed.' : 'Task reopened.');
        await handleSelectTaskList(confirmOp.listId);
      } else if (confirmOp.kind === 'delete-task') {
        await deleteWorkspaceTask(drive.accessToken, confirmOp.listId, confirmOp.task.id);
        toast.success('Task deleted from Google Tasks.');
        await handleSelectTaskList(confirmOp.listId);
      } else if (confirmOp.kind === 'export-sheet') {
        const exported = await exportProjectsToGoogleSheet(drive.accessToken, projects);
        setLastSheetUrl(exported.spreadsheetUrl);
        toast.success(`Exported ${exported.rowCount} RAMTi projects to Google Sheets.`);
        await logActivity('export', 'google_sheets', `Exported ${exported.rowCount} projects to Google Sheets`, exported.spreadsheetId);
      }
      setConfirmOp(null);
    } catch (err) {
      toast.error(drive.handleDriveError(err));
    } finally {
      setOpBusy(false);
    }
  };

  const confirmDialogMeta = (() => {
    if (!confirmOp) return { title: '', description: '', label: 'Confirm', destructive: false };
    switch (confirmOp.kind) {
      case 'create-deck':
        return {
          title: 'Create Google Slides Briefing',
          description: `Create a new Google Slides presentation in your Google Workspace for "${confirmOp.project.title}"?`,
          label: 'Create Presentation',
          destructive: false,
        };
      case 'add-slide':
        return {
          title: 'Append Slide to Presentation',
          description: `Insert new slide "${confirmOp.heading}" into "${confirmOp.presentationTitle}"?`,
          label: 'Insert Slide',
          destructive: false,
        };
      case 'create-task':
        return {
          title: 'Create Google Task',
          description: `Add "${confirmOp.title}" to Google Tasks list "${confirmOp.listTitle}"?`,
          label: 'Create Task',
          destructive: false,
        };
      case 'toggle-task':
        return {
          title: confirmOp.nextCompleted ? 'Complete Google Task' : 'Reopen Google Task',
          description: `Change status of "${confirmOp.task.title}" to ${confirmOp.nextCompleted ? 'Completed' : 'Needs Action'} in Google Tasks?`,
          label: confirmOp.nextCompleted ? 'Mark Complete' : 'Reopen Task',
          destructive: false,
        };
      case 'delete-task':
        return {
          title: 'Delete Google Task',
          description: `Permanently delete "${confirmOp.task.title}" from Google Tasks? This action cannot be undone.`,
          label: 'Delete Task',
          destructive: true,
        };
      case 'export-sheet':
        return {
          title: 'Export Portfolio to Google Sheets',
          description: `Create a new Google Sheet containing ${projects.length} RAMTi project record(s)?`,
          label: 'Create Spreadsheet',
          destructive: false,
        };
    }
  })();

  if (!drive.connected || drive.needsReconnect) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            Workspace Studio
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Connect Google Slides, Google Tasks, and Google Sheets for RAMTi project briefings and engineering action items.
          </p>
        </div>

        <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-8 max-w-2xl space-y-5">
          <div className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">
              Connect Google Workspace
            </h2>
            <p className="text-sm text-[#93A0B4] leading-relaxed">
              Signing in with your authorized Google account unlocks live read/write access to your Google Slides decks, Google Tasks engineering checklists, and Google Sheets portfolio exports using short-lived in-memory credentials.
            </p>
          </div>

          {drive.error && (
            <div className="rounded-md border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              {drive.error}
            </div>
          )}

          <button
            type="button"
            disabled={drive.connecting}
            onClick={() => void drive.connectDrive()}
            className="inline-flex items-center gap-3 rounded-md border border-[#DADCE0] bg-white px-4 py-2.5 text-sm font-medium text-[#1F1F1F] hover:bg-[#F8FAFC] disabled:opacity-60 transition-colors"
          >
            <GoogleSignInMark />
            <span>{drive.connecting ? 'Connecting Google Workspace…' : 'Sign in with Google'}</span>
          </button>
        </div>
      </div>
    );
  }

  const activeListTitle = taskLists.find((l) => l.id === selectedListId)?.title || 'Task List';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            Workspace Studio
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Live Google Slides technical briefings, Google Tasks checklists, and Google Sheets portfolio matrix exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmOp({ kind: 'export-sheet' })}
            className="inline-flex items-center gap-2 rounded-md border border-[#252D3C] bg-[#11151D] px-3.5 py-2 text-xs font-medium text-[#E8ECF2] hover:border-emerald-400/50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
            Export Sheet
          </button>
          <button
            type="button"
            disabled={loadingWorkspace}
            onClick={() => void loadWorkspaceData()}
            className="inline-flex items-center gap-2 rounded-md border border-[#252D3C] bg-[#11151D] px-3.5 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#52A0FF] ${loadingWorkspace ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {lastSheetUrl && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-200">
          <span>Google Sheet export created in your Workspace.</span>
          <a
            href={lastSheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-white underline"
          >
            Open Sheet <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      {/* Service Switcher */}
      <div className="flex items-center gap-2 border-b border-[#252D3C]">
        <button
          type="button"
          onClick={() => setActiveTab('slides')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
            activeTab === 'slides'
              ? 'border-[#2E8BFF] text-[#F1F5FA]'
              : 'border-transparent text-[#93A0B4] hover:text-white'
          }`}
        >
          <Presentation className="h-4 w-4 text-[#52A0FF]" />
          Google Slides ({presentations.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('tasks')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
            activeTab === 'tasks'
              ? 'border-[#2E8BFF] text-[#F1F5FA]'
              : 'border-transparent text-[#93A0B4] hover:text-white'
          }`}
        >
          <CheckSquare className="h-4 w-4 text-[#22D3EE]" />
          Google Tasks ({tasks.length})
        </button>
      </div>

      {activeTab === 'slides' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            {/* Create Briefing Deck */}
            <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-5 space-y-3">
              <h2 className="font-display text-sm font-semibold text-[#F1F5FA] flex items-center gap-2">
                <FolderPlus className="h-4 w-4 text-[#52A0FF]" />
                Generate Project Briefing Deck
              </h2>
              <p className="text-xs text-[#93A0B4]">
                Creates a live Google Slides deck seeded from the selected RAMTi platform record.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={briefingProjectId}
                  onChange={(e) => setBriefingProjectId(e.target.value)}
                  className="flex-1 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!briefingProjectId || opBusy}
                  onClick={() => {
                    const project = projects.find((p) => p.id === briefingProjectId);
                    if (project) setConfirmOp({ kind: 'create-deck', project });
                  }}
                  className="rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] whitespace-nowrap"
                >
                  Create Deck
                </button>
              </div>
            </div>

            {/* Presentations List */}
            <div className="rounded-lg border border-[#252D3C] bg-[#11151D] divide-y divide-[#1F2736]">
              <div className="px-4 py-3 text-xs font-semibold text-[#93A0B4]">
                Recent Google Slides
              </div>
              {loadingWorkspace && presentations.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#93A0B4] flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading presentations…
                </div>
              ) : presentations.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#93A0B4]">
                  No Google Slides presentations found in this account yet.
                </div>
              ) : (
                presentations.map((deck) => (
                  <button
                    key={deck.id}
                    type="button"
                    onClick={() => void handleSelectPresentation(deck.id)}
                    className={`w-full text-left px-4 py-3 transition-colors hover:bg-[#171C26] ${
                      selectedDeckId === deck.id ? 'bg-[#2E8BFF]/12 border-l-2 border-[#2E8BFF]' : ''
                    }`}
                  >
                    <div className="text-sm font-medium text-[#F1F5FA] truncate">{deck.name}</div>
                    {deck.modifiedTime && (
                      <div className="mt-0.5 font-mono-nums text-[11px] text-[#6E7C91]">
                        Modified {new Date(deck.modifiedTime).toLocaleDateString()}
                      </div>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Presentation Inspector + Add Slide */}
          <div className="lg:col-span-7 space-y-4">
            {!selectedDeck ? (
              <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-10 text-center text-sm text-[#93A0B4]">
                Select a presentation on the left to inspect its slides or append a technical release slide.
              </div>
            ) : (
              <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1F2736] pb-4">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#F1F5FA]">
                      {selectedDeck.title}
                    </h3>
                    <div className="font-mono-nums text-xs text-[#6E7C91]">
                      {selectedDeck.slides.length} slide(s)
                    </div>
                  </div>
                  <a
                    href={selectedDeck.webViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-1.5 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60"
                  >
                    Open in Slides <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                  {selectedDeck.slides.map((s, idx) => (
                    <div key={s.objectId} className="rounded-md border border-[#252D3C] bg-[#0B0E14] p-3.5">
                      <div className="font-mono-nums text-[11px] text-[#52A0FF]">Slide {idx + 1}</div>
                      <div className="mt-1 text-sm font-semibold text-[#F1F5FA]">{s.titleText}</div>
                      {s.bodyText && (
                        <p className="mt-1 text-xs text-[#93A0B4] whitespace-pre-line leading-relaxed">
                          {s.bodyText}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="border-t border-[#1F2736] pt-4 space-y-3">
                  <h4 className="text-xs font-semibold text-[#E8ECF2]">Append New Slide</h4>
                  <input
                    value={slideHeading}
                    onChange={(e) => setSlideHeading(e.target.value)}
                    placeholder="Slide headline (e.g., RAMTi Open Remap — Batch 10 Findings)"
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  />
                  <textarea
                    rows={3}
                    value={slideBody}
                    onChange={(e) => setSlideBody(e.target.value)}
                    placeholder="Slide bullet points or technical update summary…"
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={!slideHeading.trim() || opBusy}
                      onClick={() =>
                        setConfirmOp({
                          kind: 'add-slide',
                          presentationId: selectedDeck.presentationId,
                          presentationTitle: selectedDeck.title,
                          heading: slideHeading.trim(),
                          body: slideBody.trim() || 'Prepared inside RAMTi Innovation Hub.',
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Slide
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-lg border border-[#252D3C] bg-[#11151D] divide-y divide-[#1F2736]">
              <div className="px-4 py-3 text-xs font-semibold text-[#93A0B4]">
                Google Task Lists
              </div>
              {taskLists.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#93A0B4]">
                  No Google Task lists returned for this account.
                </div>
              ) : (
                taskLists.map((list) => (
                  <button
                    key={list.id}
                    type="button"
                    onClick={() => void handleSelectTaskList(list.id)}
                    className={`w-full text-left px-4 py-3 text-sm transition-colors hover:bg-[#171C26] ${
                      selectedListId === list.id ? 'bg-[#2E8BFF]/12 text-[#F1F5FA] font-semibold' : 'text-[#C2CBD8]'
                    }`}
                  >
                    {list.title}
                  </button>
                ))
              )}
            </div>

            {selectedListId && (
              <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-5 space-y-3">
                <h2 className="font-display text-sm font-semibold text-[#F1F5FA]">
                  New Engineering Task
                </h2>
                <input
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Task title (e.g., Verify AutoSync telemetry preset)"
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                />
                <textarea
                  rows={3}
                  value={newTaskNotes}
                  onChange={(e) => setNewTaskNotes(e.target.value)}
                  placeholder="Optional engineering notes…"
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                />
                <button
                  type="button"
                  disabled={!newTaskTitle.trim() || opBusy}
                  onClick={() =>
                    setConfirmOp({
                      kind: 'create-task',
                      listId: selectedListId,
                      listTitle: activeListTitle,
                      title: newTaskTitle.trim(),
                      notes: newTaskNotes.trim(),
                    })
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Task
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-8">
            <div className="rounded-lg border border-[#252D3C] bg-[#11151D] divide-y divide-[#1F2736]">
              <div className="px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F1F5FA]">{activeListTitle}</span>
                <span className="font-mono-nums text-[11px] text-[#6E7C91]">{tasks.length} item(s)</span>
              </div>
              {tasks.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#93A0B4]">
                  No tasks in this list yet.
                </div>
              ) : (
                tasks.map((task) => {
                  const completed = task.status === 'completed';
                  return (
                    <div key={task.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmOp({
                              kind: 'toggle-task',
                              listId: selectedListId,
                              task,
                              nextCompleted: !completed,
                            })
                          }
                          className="mt-0.5 text-[#52A0FF] hover:text-[#22D3EE]"
                          title={completed ? 'Reopen task' : 'Complete task'}
                        >
                          {completed ? (
                            <CheckSquare className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <Square className="h-4 w-4" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div
                            className={`text-sm font-medium ${
                              completed ? 'line-through text-[#6E7C91]' : 'text-[#F1F5FA]'
                            }`}
                          >
                            {task.title}
                          </div>
                          {task.notes && (
                            <p className="mt-1 text-xs text-[#93A0B4] whitespace-pre-line">{task.notes}</p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setConfirmOp({
                            kind: 'delete-task',
                            listId: selectedListId,
                            task,
                          })
                        }
                        className="p-1.5 rounded text-[#6E7C91] hover:text-red-400 shrink-0"
                        title="Delete task"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmOp)}
        title={confirmDialogMeta.title}
        description={confirmDialogMeta.description}
        confirmLabel={confirmDialogMeta.label}
        destructive={confirmDialogMeta.destructive}
        busy={opBusy}
        onConfirm={() => void executeConfirmedOperation()}
        onCancel={() => setConfirmOp(null)}
      />
    </div>
  );
};
