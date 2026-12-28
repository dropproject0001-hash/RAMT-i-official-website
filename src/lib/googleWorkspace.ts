import { DriveApiError } from './googleDrive';
import type { ProjectRecord } from './types';

export interface WorkspacePresentationSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface WorkspaceSlideSummary {
  objectId: string;
  titleText: string;
  bodyText: string;
}

export interface WorkspacePresentationDetail {
  presentationId: string;
  title: string;
  slides: WorkspaceSlideSummary[];
  webViewLink: string;
}

export interface WorkspaceTaskList {
  id: string;
  title: string;
  updated?: string;
}

export interface WorkspaceTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
  updated?: string;
}

export function buildProjectBriefingRequests(project: ProjectRecord): {
  title: string;
  requests: Array<Record<string, unknown>>;
} {
  const safeTitle = `${project.title} — Technical Briefing`.slice(0, 120);
  const slide2Id = `ramti_slide_specs_${Date.now().toString(36)}`.slice(0, 48);
  const titleShapeId = `${slide2Id}_t`.slice(0, 50);
  const bodyShapeId = `${slide2Id}_b`.slice(0, 50);

  const featuresList = (project.features || []).slice(0, 6).map((f) => `• ${f}`).join('\n');
  const specsList = (project.specs || [])
    .slice(0, 5)
    .map((s) => `${s.label}: ${s.value}`)
    .join('\n');

  const bodyContent = [
    `Status: ${project.developmentStatus}${project.versionLabel ? ` · ${project.versionLabel}` : ''}`,
    project.shortDescription,
    featuresList ? `\nKey Capabilities:\n${featuresList}` : '',
    specsList ? `\nSpecifications:\n${specsList}` : '',
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 1800);

  return {
    title: safeTitle,
    requests: [
      {
        createSlide: {
          objectId: slide2Id,
          insertionIndex: 1,
          slideLayoutReference: {
            predefinedLayout: 'TITLE_AND_BODY',
          },
          placeholderIdMappings: [
            {
              layoutPlaceholder: { type: 'TITLE', index: 0 },
              objectId: titleShapeId,
            },
            {
              layoutPlaceholder: { type: 'BODY', index: 0 },
              objectId: bodyShapeId,
            },
          ],
        },
      },
      {
        insertText: {
          objectId: titleShapeId,
          insertionIndex: 0,
          text: `${project.title} (${project.categoryName})`,
        },
      },
      {
        insertText: {
          objectId: bodyShapeId,
          insertionIndex: 0,
          text: bodyContent,
        },
      },
    ],
  };
}

export function extractSlideText(slide: Record<string, unknown>, idx: number): WorkspaceSlideSummary {
  const objectId = typeof slide.objectId === 'string' ? slide.objectId : `slide-${idx + 1}`;
  const elements = Array.isArray(slide.pageElements) ? slide.pageElements : [];
  const snippets: string[] = [];

  for (const rawEl of elements) {
    if (!rawEl || typeof rawEl !== 'object') continue;
    const shape = (rawEl as { shape?: { text?: { textElements?: Array<{ textRun?: { content?: string } }> } } }).shape;
    const runs = shape?.text?.textElements;
    if (!Array.isArray(runs)) continue;
    const combined = runs
      .map((r) => r?.textRun?.content || '')
      .join('')
      .trim();
    if (combined) snippets.push(combined);
  }

  return {
    objectId,
    titleText: (snippets[0] || `Slide ${idx + 1}`).split('\n')[0].slice(0, 120),
    bodyText: snippets.slice(1).join('\n').slice(0, 400),
  };
}

async function workspaceJson<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  if (!accessToken) {
    throw new DriveApiError({
      status: 401,
      requiresReconnect: true,
      message: 'Connect your Google Workspace account first.',
    });
  }
  const resp = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  });

  if (resp.status === 401) {
    throw new DriveApiError({
      status: 401,
      requiresReconnect: true,
      message: 'Google Workspace session expired or missing permission. Reconnect with Google to continue.',
    });
  }
  if (resp.status === 403) {
    const errText = await resp.text().catch(() => '');
    throw new DriveApiError({
      status: 403,
      requiresReconnect: false,
      message: `Google Workspace permission declined or API quota/enablement needed: ${errText.slice(0, 180)}`,
    });
  }
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new DriveApiError({
      status: resp.status,
      requiresReconnect: false,
      message: `Workspace API failed (${resp.status}): ${errText.slice(0, 180)}`,
    });
  }
  if (resp.status === 204) {
    return {} as T;
  }
  return (await resp.json()) as T;
}

/* ─── Google Slides API v1 ──────────────────────────────────────────── */

export async function listWorkspacePresentations(
  accessToken: string,
): Promise<WorkspacePresentationSummary[]> {
  const q = encodeURIComponent(
    "mimeType='application/vnd.google-apps.presentation' and trashed=false",
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,webViewLink)');
  const data = await workspaceJson<{ files?: WorkspacePresentationSummary[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=25&fields=${fields}`,
    accessToken,
  );
  return Array.isArray(data.files) ? data.files : [];
}

export async function getWorkspacePresentation(
  accessToken: string,
  presentationId: string,
): Promise<WorkspacePresentationDetail> {
  const data = await workspaceJson<{
    presentationId: string;
    title?: string;
    slides?: Array<Record<string, unknown>>;
  }>(`https://slides.googleapis.com/v1/presentations/${encodeURIComponent(presentationId)}`, accessToken);

  const slides = Array.isArray(data.slides)
    ? data.slides.map((s, idx) => extractSlideText(s, idx))
    : [];

  return {
    presentationId: data.presentationId,
    title: data.title || 'Untitled Presentation',
    slides,
    webViewLink: `https://docs.google.com/presentation/d/${encodeURIComponent(data.presentationId)}/edit`,
  };
}

export async function createProjectBriefingDeck(
  accessToken: string,
  project: ProjectRecord,
): Promise<WorkspacePresentationDetail> {
  const { title, requests } = buildProjectBriefingRequests(project);
  const created = await workspaceJson<{ presentationId: string; title: string }>(
    'https://slides.googleapis.com/v1/presentations',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title }),
    },
  );

  await workspaceJson(
    `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(created.presentationId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ requests }),
    },
  );

  return getWorkspacePresentation(accessToken, created.presentationId);
}

export async function addSlideToPresentation(
  accessToken: string,
  presentationId: string,
  heading: string,
  body: string,
): Promise<WorkspacePresentationDetail> {
  const slideId = `ramti_add_${Date.now().toString(36)}`.slice(0, 48);
  const titleId = `${slideId}_t`.slice(0, 50);
  const bodyId = `${slideId}_b`.slice(0, 50);

  await workspaceJson(
    `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(presentationId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            createSlide: {
              objectId: slideId,
              slideLayoutReference: { predefinedLayout: 'TITLE_AND_BODY' },
              placeholderIdMappings: [
                { layoutPlaceholder: { type: 'TITLE', index: 0 }, objectId: titleId },
                { layoutPlaceholder: { type: 'BODY', index: 0 }, objectId: bodyId },
              ],
            },
          },
          { insertText: { objectId: titleId, insertionIndex: 0, text: heading.slice(0, 140) } },
          { insertText: { objectId: bodyId, insertionIndex: 0, text: body.slice(0, 1800) } },
        ],
      }),
    },
  );

  return getWorkspacePresentation(accessToken, presentationId);
}

/* ─── Google Tasks API v1 ───────────────────────────────────────────── */

export async function listWorkspaceTaskLists(accessToken: string): Promise<WorkspaceTaskList[]> {
  const data = await workspaceJson<{ items?: WorkspaceTaskList[] }>(
    'https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=20',
    accessToken,
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function listWorkspaceTasks(
  accessToken: string,
  taskListId: string,
): Promise<WorkspaceTaskItem[]> {
  const data = await workspaceJson<{ items?: WorkspaceTaskItem[] }>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks?showCompleted=true&showHidden=false&maxResults=50`,
    accessToken,
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function createWorkspaceTask(
  accessToken: string,
  taskListId: string,
  payload: { title: string; notes?: string; dueIso?: string },
): Promise<WorkspaceTaskItem> {
  const body: Record<string, string> = {
    title: payload.title.trim().slice(0, 240),
  };
  if (payload.notes?.trim()) body.notes = payload.notes.trim().slice(0, 1200);
  if (payload.dueIso?.trim()) body.due = payload.dueIso.trim();

  return workspaceJson<WorkspaceTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
}

export async function setWorkspaceTaskCompleted(
  accessToken: string,
  taskListId: string,
  taskId: string,
  completed: boolean,
): Promise<WorkspaceTaskItem> {
  return workspaceJson<WorkspaceTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: completed ? 'completed' : 'needsAction',
        completed: completed ? new Date().toISOString() : null,
      }),
    },
  );
}

export async function deleteWorkspaceTask(
  accessToken: string,
  taskListId: string,
  taskId: string,
): Promise<void> {
  await workspaceJson(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    accessToken,
    { method: 'DELETE' },
  );
}

/* ─── Google Sheets API v4 (Optional Portfolio Sheet Export) ───────── */

export async function exportProjectsToGoogleSheet(
  accessToken: string,
  projects: ProjectRecord[],
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; rowCount: number }> {
  const created = await workspaceJson<{ spreadsheetId: string; spreadsheetUrl: string }>(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title: `RAMTi Portfolio Matrix (${new Date().toISOString().slice(0, 10)})` },
      }),
    },
  );

  const values = [
    ['Project ID', 'Title', 'Category', 'Development Status', 'Version', 'Publication', 'Summary'],
    ...projects.map((p) => [
      p.id,
      p.title,
      p.categoryName,
      p.developmentStatus,
      p.versionLabel || '',
      p.publicationStatus,
      p.shortDescription || '',
    ]),
  ];

  await workspaceJson(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(created.spreadsheetId)}/values/A1:G${values.length}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values }),
    },
  );

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${encodeURIComponent(created.spreadsheetId)}/edit`,
    rowCount: projects.length,
  };
}
