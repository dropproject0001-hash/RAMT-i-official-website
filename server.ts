import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SUPER_ADMIN_EMAIL = 'dropproject0001@gmail.com';
const AI_MODEL = 'gemini-3.5-flash-lite';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const RUNTIME_SIGNING_SECRET = process.env.SUBSCRIPTION_SIGNING_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

// Audio TTS requires v1beta (SDK 3.0+ defaults to v1).
const audioAi = process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY.trim(),
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    })
  : null;

function readFirebaseConfig(): { apiKey: string; projectId: string; firestoreDatabaseId: string } {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as {
      apiKey?: string;
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    return {
      apiKey: parsed.apiKey || '',
      projectId: parsed.projectId || '',
      firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
    };
  } catch {
    return { apiKey: '', projectId: '', firestoreDatabaseId: '(default)' };
  }
}

const FIREBASE_CONF = readFirebaseConfig();
const FIREBASE_API_KEY = FIREBASE_CONF.apiKey;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

interface VerifiedFirebaseUser {
  ok: true;
  uid: string;
  email: string;
  displayName: string;
  isSuperAdmin: boolean;
  idToken: string;
}

async function verifyFirebaseIdToken(
  idToken: string,
): Promise<VerifiedFirebaseUser | { ok: false; error: string }> {
  const trimmed = idToken.trim();
  if (!trimmed) return { ok: false, error: 'Empty ID token.' };
  if (!FIREBASE_API_KEY) return { ok: false, error: 'Server Firebase configuration missing.' };

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: trimmed }),
      },
    );
    if (!resp.ok) {
      return { ok: false, error: 'Invalid or expired authentication token.' };
    }
    const data = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
        disabled?: boolean;
      }>;
    };
    const user = data.users?.[0];
    if (!user || user.disabled || !user.localId) {
      return { ok: false, error: 'Account unavailable.' };
    }
    if (!user.emailVerified || !user.email) {
      return { ok: false, error: 'Verified email required.' };
    }
    return {
      ok: true,
      uid: user.localId,
      email: user.email,
      displayName: user.displayName || user.email.split('@')[0] || 'Member',
      isSuperAdmin: user.email.toLowerCase() === SUPER_ADMIN_EMAIL,
      idToken: trimmed,
    };
  } catch {
    return { ok: false, error: 'Unable to verify authentication session.' };
  }
}

async function verifySuperAdminBearer(authHeader?: string): Promise<{ ok: boolean; email?: string; error?: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, error: 'Missing Authorization Bearer token.' };
  }
  const verified = await verifyFirebaseIdToken(authHeader.slice('Bearer '.length));
  if (!verified.ok) return { ok: false, error: verified.error };
  if (!verified.isSuperAdmin) {
    return { ok: false, error: 'Super Admin privileges required.' };
  }
  return { ok: true, email: verified.email };
}

interface ServerMemberEntitlement {
  uid: string;
  registeredDisplayName: string;
  memberRole: 'owner' | 'team_panel' | 'pioneer_technician' | 'pro_member' | 'donator' | 'subscriber' | 'member';
  planKey: 'free_updates' | 'supporter' | 'pro_software' | 'workshop_sponsor';
  softwareProduct?: string;
  specialty?: string;
  status: 'active' | 'pending' | 'suspended';
  chatEnabled: boolean;
}

function readFirestoreField(
  fields: Record<string, { stringValue?: string; booleanValue?: boolean; integerValue?: string }>,
  key: string,
) {
  return fields[key];
}

async function fetchMemberEntitlementFromFirestore(
  user: VerifiedFirebaseUser,
): Promise<ServerMemberEntitlement | null> {
  if (!FIREBASE_CONF.projectId) return null;
  const dbId = FIREBASE_CONF.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_CONF.projectId)}/databases/${encodeURIComponent(dbId)}/documents/member_subscriptions/${encodeURIComponent(user.uid)}`;
  try {
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${user.idToken}` },
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      fields?: Record<string, { stringValue?: string; booleanValue?: boolean; integerValue?: string }>;
    };
    const f = json.fields;
    if (!f) return null;

    const roleRaw = readFirestoreField(f, 'memberRole')?.stringValue || 'member';
    const planRaw = readFirestoreField(f, 'planKey')?.stringValue || 'free_updates';
    const statusRaw = readFirestoreField(f, 'status')?.stringValue || 'active';

    const validRoles = new Set([
      'owner',
      'team_panel',
      'pioneer_technician',
      'pro_member',
      'donator',
      'subscriber',
      'member',
    ]);
    const validPlans = new Set(['free_updates', 'supporter', 'pro_software', 'workshop_sponsor']);

    return {
      uid: user.uid,
      registeredDisplayName:
        readFirestoreField(f, 'registeredDisplayName')?.stringValue || user.displayName,
      memberRole: (validRoles.has(roleRaw) ? roleRaw : 'member') as ServerMemberEntitlement['memberRole'],
      planKey: (validPlans.has(planRaw) ? planRaw : 'free_updates') as ServerMemberEntitlement['planKey'],
      softwareProduct: readFirestoreField(f, 'softwareProduct')?.stringValue,
      specialty: readFirestoreField(f, 'specialty')?.stringValue,
      status: (statusRaw === 'suspended' ? 'suspended' : statusRaw === 'pending' ? 'pending' : 'active'),
      chatEnabled: Boolean(readFirestoreField(f, 'chatEnabled')?.booleanValue),
    };
  } catch {
    return null;
  }
}

const BackupSchema = z.object({
  exportedAt: z.string().optional(),
  schemaVersion: z.string().optional(),
  collections: z.object({
    categories: z.array(z.record(z.string(), z.unknown())).max(200).optional(),
    projects: z.array(z.record(z.string(), z.unknown())).max(200).optional(),
    albums: z.array(z.record(z.string(), z.unknown())).max(200).optional(),
    photos: z.array(z.record(z.string(), z.unknown())).max(500).optional(),
    updates: z.array(z.record(z.string(), z.unknown())).max(200).optional(),
    announcements: z.array(z.record(z.string(), z.unknown())).max(100).optional(),
    documents: z.array(z.record(z.string(), z.unknown())).max(200).optional(),
    media_assets: z.array(z.record(z.string(), z.unknown())).max(300).optional(),
    site_settings: z.record(z.string(), z.unknown()).optional(),
  }),
});

const TechSearchSchema = z.object({
  query: z.string().trim().min(2).max(400),
  catalog: z
    .array(
      z.object({
        slug: z.string().max(140),
        title: z.string().max(160),
        category: z.string().max(120).optional(),
        status: z.string().max(80).optional(),
        summary: z.string().max(600).optional(),
        specs: z.array(z.string().max(160)).max(20).optional(),
      }),
    )
    .max(60),
});

const AdminAssistSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('project-copy'),
    title: z.string().trim().min(2).max(160),
    categoryName: z.string().max(120).optional(),
    notes: z.string().trim().min(3).max(2500),
  }),
  z.object({
    mode: z.literal('update-draft'),
    title: z.string().trim().min(2).max(180),
    projectTitle: z.string().max(140).optional(),
    updateCategory: z.string().max(80).optional(),
    language: z.enum(['en', 'taglish']).optional().default('en'),
    notes: z.string().trim().min(3).max(2500),
  }),
]);

const OrganizeUploadsSchema = z.object({
  language: z.enum(['en', 'taglish']).optional().default('en'),
  categories: z
    .array(
      z.object({
        id: z.string().max(120),
        name: z.string().max(140),
      }),
    )
    .max(60)
    .optional()
    .default([]),
  projects: z
    .array(
      z.object({
        id: z.string().max(120),
        title: z.string().max(160),
        categoryName: z.string().max(120).optional(),
        shortDescription: z.string().max(320).optional(),
      }),
    )
    .min(1)
    .max(80),
  albums: z
    .array(
      z.object({
        id: z.string().max(120),
        title: z.string().max(160),
        projectId: z.string().max(120),
        description: z.string().max(240).optional(),
      }),
    )
    .max(120)
    .optional()
    .default([]),
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        fileName: z.string().min(1).max(200),
        mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
        base64Data: z.string().min(20).max(600_000),
      }),
    )
    .min(1)
    .max(12),
});

const TtsRequestSchema = z.object({
  text: z.string().trim().min(2).max(1200),
  voice: z.enum(['Kore', 'Charon', 'Zephyr']).optional().default('Kore'),
  style: z.string().trim().max(120).optional(),
});

const AiUpdateProjectRefSchema = z.object({
  id: z.string().min(1).max(128),
  slug: z.string().max(140),
  title: z.string().max(160),
  developmentStatus: z.string().max(60),
  publicationStatus: z.string().max(40),
  versionLabel: z.string().max(60).optional().default(''),
  shortDescription: z.string().max(420).optional().default(''),
});

const AiUpdateDriveFileSchema = z.object({
  id: z.string().max(140),
  name: z.string().max(240),
  folder: z.string().max(80).optional().default(''),
  mimeType: z.string().max(120).optional().default(''),
  modifiedTime: z.string().max(60).optional().default(''),
});

const AiUpdateMonitorSchema = z.object({
  projects: z.array(AiUpdateProjectRefSchema).min(1).max(60),
  driveFiles: z.array(AiUpdateDriveFileSchema).max(80).optional().default([]),
  ownerNotes: z.string().max(6000).optional().default(''),
  preferredProjectId: z.string().max(128).optional().default(''),
  existingTitles: z.array(z.string().max(180)).max(120).optional().default([]),
});

const AiUpdateSignalInputSchema = z.object({
  signalId: z.string().min(1).max(128),
  sourceType: z.enum(['firestore_audit', 'google_drive', 'owner_notes']),
  sourceRef: z.string().max(240),
  targetProjectId: z.string().max(128),
  targetEntityType: z.enum(['project', 'update', 'announcement', 'document']),
  targetEntityId: z.string().max(128).optional(),
  headline: z.string().min(1).max(200),
  evidenceSummary: z.string().min(1).max(1000),
  verifiedFact: z.boolean(),
});

const AiUpdateOrganizeSchema = z.object({
  projects: z.array(AiUpdateProjectRefSchema).min(1).max(60),
  signals: z.array(AiUpdateSignalInputSchema).min(1).max(20),
});

const TTS_CACHE_MAX = 40;
const ttsWavCache = new Map<string, { audioBase64: string; mimeType: string }>();
const ttsRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkTtsRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ttsRateBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    ttsRateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 20) return false;
  entry.count += 1;
  return true;
}

function setTtsCache(key: string, value: { audioBase64: string; mimeType: string }) {
  if (ttsWavCache.has(key)) ttsWavCache.delete(key);
  ttsWavCache.set(key, value);
  if (ttsWavCache.size > TTS_CACHE_MAX) {
    const oldest = ttsWavCache.keys().next().value;
    if (oldest) ttsWavCache.delete(oldest);
  }
}

function extractJsonText(raw?: string): string {
  const trimmed = (raw || '{}').trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'Personal Innovation Hub' });
  });

  app.post('/api/backup/validate', (req, res) => {
    const parsed = BackupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        valid: false,
        error: 'Backup file structure is invalid.',
      });
      return;
    }
    const cols = parsed.data.collections;
    res.json({
      valid: true,
      summary: {
        categories: cols.categories?.length ?? 0,
        projects: cols.projects?.length ?? 0,
        albums: cols.albums?.length ?? 0,
        photos: cols.photos?.length ?? 0,
        updates: cols.updates?.length ?? 0,
        announcements: cols.announcements?.length ?? 0,
        documents: cols.documents?.length ?? 0,
        media_assets: cols.media_assets?.length ?? 0,
        site_settings: cols.site_settings ? 1 : 0,
      },
    });
  });

  // Public AI Tech Search grounded strictly in published catalog
  app.post('/api/ai/tech-search', async (req, res) => {
    const parsed = TechSearchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid technical search question (2–400 characters).' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI Tech Search is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    try {
      const catalogContext = JSON.stringify(parsed.data.catalog);
      const interaction = await ai.interactions.create({
        model: AI_MODEL,
        store: false,
        system_instruction:
          'You are the technical reference assistant for Personal Innovation Hub. Answer visitor questions using ONLY the published projects JSON provided. Be concise, factual, and never invent unpublished specifications or projects. Always return valid JSON matching the requested schema.',
        input: `Published Catalog:\n${catalogContext}\n\nVisitor Question:\n${parsed.data.query}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answer: {
                type: 'string',
                description: 'Concise engineering answer grounded strictly in the published catalog.',
              },
              recommendedSlugs: {
                type: 'array',
                items: { type: 'string' },
                description: 'Up to 4 project slugs from the catalog most relevant to the query.',
              },
            },
            required: ['answer', 'recommendedSlugs'],
          },
        },
      });

      const rawText = extractJsonText(interaction.output_text);
      const jsonResult = JSON.parse(rawText) as { answer?: string; recommendedSlugs?: string[] };
      const validSlugs = new Set(parsed.data.catalog.map((p) => p.slug));
      res.json({
        answer: typeof jsonResult.answer === 'string' ? jsonResult.answer : 'No matching details found.',
        recommendedSlugs: Array.isArray(jsonResult.recommendedSlugs)
          ? jsonResult.recommendedSlugs.filter((s) => validSlugs.has(s)).slice(0, 4)
          : [],
      });
    } catch (err) {
      console.error('AI tech-search failed:', err);
      res.status(500).json({ error: 'Unable to complete AI tech search right now. Please try standard search.' });
    }
  });

  // Super Admin Writing Assistant (strictly Firebase-authenticated)
  app.post('/api/ai/admin-assist', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(401).json({ error: authResult.error || 'Unauthorized' });
      return;
    }

    const parsed = AdminAssistSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid assistant request payload.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI Writing Assistant is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    try {
      if (parsed.data.mode === 'project-copy') {
        const interaction = await ai.interactions.create({
          model: AI_MODEL,
          store: false,
          system_instruction:
            'You are an executive engineering technical writer. Draft crisp, authoritative, factual copy for an automotive electrical, telemetry, or software engineering project based strictly on the admin notes provided. Avoid marketing fluff.',
          input: `Project Title: ${parsed.data.title}\nCategory: ${parsed.data.categoryName || 'Engineering'}\nRough Engineering Notes:\n${parsed.data.notes}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                tagline: { type: 'string' },
                shortDescription: { type: 'string' },
                fullDescription: { type: 'string' },
                objectives: { type: 'array', items: { type: 'string' } },
                features: { type: 'array', items: { type: 'string' } },
                specs: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      label: { type: 'string' },
                      value: { type: 'string' },
                    },
                    required: ['label', 'value'],
                  },
                },
              },
              required: ['tagline', 'shortDescription', 'fullDescription', 'objectives', 'features', 'specs'],
            },
          },
        });
        const draft = JSON.parse(extractJsonText(interaction.output_text));
        res.json({ mode: 'project-copy', draft });
        return;
      }

      const langInstruction =
        parsed.data.language === 'taglish'
          ? 'Write in natural, clear, professional Taglish (Filipino mixed with technical English automotive/engineering terms like ECU, RPM, telemetry, pinout, firmware, calibration). Keep it respectful, readable for experienced Filipino technicians, and free of slang.'
          : 'Write in crisp, professional English suitable for an executive engineering innovation journal.';

      const interaction = await ai.interactions.create({
        model: AI_MODEL,
        store: false,
        system_instruction: `You are an engineering release-notes writer for RAMTi Innovation Hub. ${langInstruction} Turn rough development notes into a refined optional title, a short photo caption (for accompanying update images), a concise summary, a detailed journal body, and clear milestone bullets.`,
        input: `Update Title: ${parsed.data.title}\nProject: ${parsed.data.projectTitle || 'Innovation Hub'}\nCategory: ${parsed.data.updateCategory || 'Engineering'}\nLanguage Style: ${parsed.data.language}\nNotes:\n${parsed.data.notes}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              suggestedTitle: { type: 'string' },
              photoCaption: { type: 'string' },
              summary: { type: 'string' },
              content: { type: 'string' },
              milestones: { type: 'array', items: { type: 'string' } },
            },
            required: ['suggestedTitle', 'photoCaption', 'summary', 'content', 'milestones'],
          },
        },
      });
      const draft = JSON.parse(extractJsonText(interaction.output_text));
      res.json({ mode: 'update-draft', language: parsed.data.language, draft });
    } catch (err) {
      console.error('AI admin-assist failed:', err);
      res.status(500).json({ error: 'AI drafting request failed. Please try again.' });
    }
  });

  // Super Admin AI Bulk Upload Organizer (multimodal image classification + captions)
  app.post('/api/ai/organize-uploads', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(401).json({ error: authResult.error || 'Unauthorized' });
      return;
    }

    const parsed = OrganizeUploadsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid upload organizer payload. Send 1–12 valid preview images.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI Upload Organizer is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const { language, projects, albums, categories, items } = parsed.data;
    const validProjectIds = new Set(projects.map((p) => p.id));
    const validAlbumMap = new Map(albums.map((a) => [a.id, a]));
    const defaultProjectId = projects[0].id;

    const langInstruction =
      language === 'taglish'
        ? 'Write photo captions and rationales in natural, professional Taglish (Filipino + technical English automotive/ECU/wiring terms). Keep it respectful, clear, and concise.'
        : 'Write photo captions and rationales in crisp, professional English suitable for an automotive engineering portfolio.';

    const inputBlocks: Array<
      { type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }
    > = [
      {
        type: 'text',
        text: [
          'Classify each uploaded image into the best matching RAMTi project/category and album.',
          'Rules:',
          '- Return one entry in "suggestions" for EVERY image itemId provided.',
          '- "projectId" MUST be one of the exact project IDs listed below.',
          '- If an existing album fits that project and image well, set "albumId" to that exact album ID and leave "suggestedNewAlbumTitle" empty.',
          '- If no existing album fits cleanly, set "albumId" to "" and provide a short descriptive "suggestedNewAlbumTitle" (2–5 words).',
          '- Write a clean, factual caption describing what is visually shown (or hinted by filename if unclear).',
          '- Write a short one-line rationale explaining why you selected that project and album.',
          '',
          `Available Categories: ${JSON.stringify(categories)}`,
          `Available Projects: ${JSON.stringify(projects)}`,
          `Available Albums: ${JSON.stringify(albums)}`,
        ].join('\n'),
      },
    ];

    for (const item of items) {
      inputBlocks.push({
        type: 'text',
        text: `Image itemId="${item.id}" fileName="${item.fileName}":`,
      });
      inputBlocks.push({
        type: 'image',
        mime_type: item.mimeType,
        data: item.base64Data,
      });
    }

    try {
      const interaction = await ai.interactions.create({
        model: AI_MODEL,
        store: false,
        system_instruction: `You are the media archivist AI for RAMTi Innovation Hub (Ruben Automotive Electrical Technology Innovation). ${langInstruction} Base assignments on visual cues (circuit boards, ECUs, wiring harnesses, software screens, gauges, laptops, academic benches, automotive tools) plus filenames.`,
        input: inputBlocks,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              suggestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    itemId: { type: 'string' },
                    projectId: { type: 'string' },
                    albumId: { type: 'string' },
                    suggestedNewAlbumTitle: { type: 'string' },
                    caption: { type: 'string' },
                    rationale: { type: 'string' },
                  },
                  required: [
                    'itemId',
                    'projectId',
                    'albumId',
                    'suggestedNewAlbumTitle',
                    'caption',
                    'rationale',
                  ],
                },
              },
            },
            required: ['suggestions'],
          },
        },
      });

      const raw = JSON.parse(extractJsonText(interaction.output_text)) as {
        suggestions?: Array<{
          itemId?: string;
          projectId?: string;
          albumId?: string;
          suggestedNewAlbumTitle?: string;
          caption?: string;
          rationale?: string;
        }>;
      };

      const rawList = Array.isArray(raw.suggestions) ? raw.suggestions : [];
      const byId = new Map(rawList.map((s) => [String(s.itemId || ''), s]));

      const normalized = items.map((item) => {
        const match = byId.get(item.id);
        const safeProjectId =
          match?.projectId && validProjectIds.has(match.projectId)
            ? match.projectId
            : defaultProjectId;
        const candidateAlbum = match?.albumId ? validAlbumMap.get(match.albumId) : undefined;
        const safeAlbumId =
          candidateAlbum && candidateAlbum.projectId === safeProjectId ? candidateAlbum.id : '';
        const newAlbumTitle =
          safeAlbumId ? '' : (match?.suggestedNewAlbumTitle || '').trim().slice(0, 80);

        return {
          itemId: item.id,
          projectId: safeProjectId,
          albumId: safeAlbumId,
          suggestedNewAlbumTitle: newAlbumTitle,
          caption: (match?.caption || '').trim().slice(0, 260),
          rationale: (match?.rationale || '').trim().slice(0, 220),
        };
      });

      res.json({ language, suggestions: normalized });
    } catch (err) {
      console.error('AI organize-uploads failed:', err);
      res.status(500).json({ error: 'Unable to analyze uploaded images right now. Please try again.' });
    }
  });

  // Public TTS audio narration for published gallery album & photograph captions
  app.post('/api/ai/tts', async (req, res) => {
    const parsed = TtsRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a caption between 2 and 1,200 characters.' });
      return;
    }

    const { text, voice, style } = parsed.data;
    const normalizedText = text.replace(/\s+/g, ' ').trim();
    const cacheKey = `${voice}::${style || 'default'}::${normalizedText.toLowerCase()}`;

    const cached = ttsWavCache.get(cacheKey);
    if (cached) {
      setTtsCache(cacheKey, cached);
      res.json({ ...cached, cached: true });
      return;
    }

    if (!audioAi) {
      res.status(503).json({
        error: 'Voice narration is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const clientIp = req.ip || 'local';
    if (!checkTtsRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many narration requests in a short window. Please wait a moment and try again.',
      });
      return;
    }

    const voiceStyle =
      style ||
      (voice === 'Charon'
        ? 'Calm, authoritative automotive engineering narrator'
        : voice === 'Zephyr'
          ? 'Warm, engaging exhibition host'
          : 'Clear, articulate museum and technology guide');

    try {
      const interaction = await audioAi.interactions.create({
        model: TTS_MODEL,
        input: [
          {
            type: 'text',
            text: normalizedText,
            annotations: [
              {
                type: 'speech_metadata',
                style: voiceStyle,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-US',
              voice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'The voice service returned no audio data. Please try again.' });
        return;
      }

      const payload = {
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      };
      setTtsCache(cacheKey, payload);
      res.json({ ...payload, cached: false });
    } catch (err) {
      console.error('AI TTS narration failed:', err);
      res.status(500).json({ error: 'Unable to generate audio narration right now. Please try again.' });
    }
  });

  // Tier 1 — AI Update Intelligence Monitor (Super Admin only, detects signals strictly from authorized inputs)
  app.post('/api/ai/update-monitor', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(401).json({ error: authResult.error || 'Unauthorized' });
      return;
    }

    const parsed = AiUpdateMonitorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid monitor scan payload.' });
      return;
    }

    const { projects, driveFiles, ownerNotes, preferredProjectId, existingTitles } = parsed.data;
    if (driveFiles.length === 0 && ownerNotes.trim().length < 5) {
      res.json({ tier: 'tier_1_monitor', signals: [] });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Tier 1 AI Monitor is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const validProjectIds = new Set(projects.map((p) => p.id));
    const fallbackProjectId =
      preferredProjectId && validProjectIds.has(preferredProjectId) ? preferredProjectId : projects[0].id;

    try {
      const interaction = await ai.interactions.create({
        model: AI_MODEL,
        store: false,
        system_instruction: [
          'You are Tier 1 (AI Update Intelligence Monitor) inside the existing RAMT-I website (Ruben LLEGO Automotive Modern Tech Innovation).',
          'Your ONLY job is to DETECT candidate website updates strictly from the authorized inputs provided: existing Firestore project records, connected Google Drive file metadata, and owner-supplied notes.',
          'STRICT RULES:',
          '- NEVER invent project developments, versions, metrics, or features that are not explicitly stated in the provided inputs.',
          '- Keep independent applications completely separate (e.g., Auto Electric Lab Pro Remastered, RAMTI Open Remap, RAMTI AutoSync, Auto Electric Lab Pro V1).',
          '- Mark verifiedFact = true ONLY when the signal is directly stated in owner notes or matches a concrete file name/version; otherwise false.',
          '- Target entity types: "project", "update", "announcement", or "document".',
          '- Return up to 10 high-signal candidate detections as strict JSON.',
        ].join('\n'),
        input: JSON.stringify({
          projects,
          preferredProjectId: fallbackProjectId,
          existingTitles: existingTitles.slice(0, 60),
          connectedDriveFiles: driveFiles,
          ownerSuppliedNotes: ownerNotes.trim(),
        }),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              signals: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    sourceType: { type: 'string', enum: ['google_drive', 'owner_notes'] },
                    sourceRef: { type: 'string' },
                    targetProjectId: { type: 'string' },
                    targetEntityType: { type: 'string', enum: ['project', 'update', 'announcement', 'document'] },
                    headline: { type: 'string' },
                    evidenceSummary: { type: 'string' },
                    verifiedFact: { type: 'boolean' },
                  },
                  required: [
                    'sourceType',
                    'sourceRef',
                    'targetProjectId',
                    'targetEntityType',
                    'headline',
                    'evidenceSummary',
                    'verifiedFact',
                  ],
                },
              },
            },
            required: ['signals'],
          },
        },
      });

      const raw = JSON.parse(extractJsonText(interaction.output_text)) as {
        signals?: Array<{
          sourceType?: 'google_drive' | 'owner_notes';
          sourceRef?: string;
          targetProjectId?: string;
          targetEntityType?: 'project' | 'update' | 'announcement' | 'document';
          headline?: string;
          evidenceSummary?: string;
          verifiedFact?: boolean;
        }>;
      };

      const safeSignals = (Array.isArray(raw.signals) ? raw.signals : []).slice(0, 10).map((s, idx) => ({
        signalId: `sig-t1-${Date.now()}-${idx}`,
        sourceType: s.sourceType === 'google_drive' ? 'google_drive' : 'owner_notes',
        sourceRef: String(s.sourceRef || (s.sourceType === 'google_drive' ? 'drive:ramti-hub' : 'owner_notes')).slice(0, 240),
        targetProjectId: s.targetProjectId && validProjectIds.has(s.targetProjectId) ? s.targetProjectId : fallbackProjectId,
        targetEntityType: ['project', 'update', 'announcement', 'document'].includes(String(s.targetEntityType))
          ? s.targetEntityType!
          : 'update',
        targetEntityId: s.targetEntityType === 'project' && s.targetProjectId && validProjectIds.has(s.targetProjectId)
          ? s.targetProjectId
          : undefined,
        headline: String(s.headline || 'Detected update').trim().slice(0, 180),
        evidenceSummary: String(s.evidenceSummary || '').trim().slice(0, 800),
        verifiedFact: Boolean(s.verifiedFact),
      }));

      res.json({ tier: 'tier_1_monitor', signals: safeSignals });
    } catch (err) {
      console.error('Tier 1 update-monitor failed:', err);
      res.status(500).json({ error: 'Tier 1 Monitor scan failed. Please try again.' });
    }
  });

  // Tier 2 — AI Content Intelligence Organizer (Super Admin only, structures & classifies signals into safe proposals)
  app.post('/api/ai/update-organize', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(401).json({ error: authResult.error || 'Unauthorized' });
      return;
    }

    const parsed = AiUpdateOrganizeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid organizer payload.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Tier 2 AI Organizer is unavailable because GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const { projects, signals } = parsed.data;
    const projectMap = new Map(projects.map((p) => [p.id, p]));

    try {
      const interaction = await ai.interactions.create({
        model: AI_MODEL,
        store: false,
        system_instruction: [
          'You are Tier 2 (AI Content Intelligence Organizer) inside the existing RAMT-I website.',
          'Organize each Tier 1 signal into a structured, accurate website update proposal for its exact independent project.',
          'RULES:',
          '- Preserve factual meaning and technical accuracy; NEVER invent unverified capabilities, specs, or benchmarks.',
          '- NEVER merge details across independent projects.',
          '- For targetEntityType "update", draft concise title, updateCategory, summary, content, and set publicationStatus to "draft".',
          '- For targetEntityType "announcement", draft title, body, and set publicationStatus to "draft".',
          '- For targetEntityType "project", include only explicitly supported fields inside proposedPatchJson (e.g., versionLabel, shortDescription, developmentStatus, tagline).',
          '- For targetEntityType "document", draft title, description, and docType.',
          '- Classification choices: "VERIFIED", "PENDING_VALIDATION", "DUPLICATE", "CONFLICTING", "REQUIRES_APPROVAL".',
          '- Return one organized proposal per signalId in strict JSON.',
        ].join('\n'),
        input: JSON.stringify({ projects, signals }),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              proposals: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    signalId: { type: 'string' },
                    title: { type: 'string' },
                    targetProjectId: { type: 'string' },
                    targetEntityType: { type: 'string', enum: ['project', 'update', 'announcement', 'document'] },
                    summary: { type: 'string' },
                    rationale: { type: 'string' },
                    suggestedClassification: {
                      type: 'string',
                      enum: ['VERIFIED', 'PENDING_VALIDATION', 'DUPLICATE', 'CONFLICTING', 'REQUIRES_APPROVAL'],
                    },
                    proposedPatchJson: { type: 'string' },
                  },
                  required: [
                    'signalId',
                    'title',
                    'targetProjectId',
                    'targetEntityType',
                    'summary',
                    'rationale',
                    'suggestedClassification',
                    'proposedPatchJson',
                  ],
                },
              },
            },
            required: ['proposals'],
          },
        },
      });

      const raw = JSON.parse(extractJsonText(interaction.output_text)) as {
        proposals?: Array<{
          signalId?: string;
          title?: string;
          targetProjectId?: string;
          targetEntityType?: 'project' | 'update' | 'announcement' | 'document';
          summary?: string;
          rationale?: string;
          suggestedClassification?: 'VERIFIED' | 'PENDING_VALIDATION' | 'DUPLICATE' | 'CONFLICTING' | 'REQUIRES_APPROVAL';
          proposedPatchJson?: string;
        }>;
      };

      const rawById = new Map((Array.isArray(raw.proposals) ? raw.proposals : []).map((p) => [String(p.signalId || ''), p]));
      const organized = signals.map((sig) => {
        const match = rawById.get(sig.signalId);
        const safeProjId =
          match?.targetProjectId && projectMap.has(match.targetProjectId)
            ? match.targetProjectId
            : sig.targetProjectId;
        const projTitle = projectMap.get(safeProjId)?.title || safeProjId;
        let parsedPatch: Record<string, unknown> = {};
        if (match?.proposedPatchJson) {
          try {
            const p = JSON.parse(match.proposedPatchJson);
            if (p && typeof p === 'object' && !Array.isArray(p)) {
              parsedPatch = p as Record<string, unknown>;
            }
          } catch {
            parsedPatch = {};
          }
        }

        return {
          signalId: sig.signalId,
          title: String(match?.title || sig.headline).trim().slice(0, 180),
          targetProjectId: safeProjId,
          targetProjectTitle: projTitle,
          targetEntityType: sig.targetEntityType,
          targetEntityId: sig.targetEntityId,
          sourceType: sig.sourceType,
          sourceRef: sig.sourceRef,
          summary: String(match?.summary || sig.evidenceSummary).trim().slice(0, 500),
          rationale: String(match?.rationale || 'Structured by Tier 2 Organizer from authorized source.').trim().slice(0, 900),
          suggestedClassification: match?.suggestedClassification || (sig.verifiedFact ? 'VERIFIED' : 'PENDING_VALIDATION'),
          verifiedFact: sig.verifiedFact,
          proposedPatch: parsedPatch,
        };
      });

      res.json({ tier: 'tier_2_organizer', proposals: organized });
    } catch (err) {
      console.error('Tier 2 update-organize failed:', err);
      res.status(500).json({ error: 'Tier 2 Organizer validation failed. Please try again.' });
    }
  });

  // Authoritative Subscription & Software License Activation Endpoint
  const SubscriptionCheckoutSchema = z.object({
    planKey: z.enum(['free_updates', 'supporter', 'pro_software', 'workshop_sponsor']),
    registeredDisplayName: z.string().trim().min(2).max(80),
    softwareProduct: z.string().trim().max(120).optional().default(''),
    softwareLicenseRef: z.string().trim().max(80).optional().default(''),
    specialty: z.string().trim().max(140).optional().default(''),
    amountCents: z.number().int().min(0).max(5000000),
    currency: z.enum(['USD', 'PHP']).optional().default('USD'),
    freeTierUpdatesOptIn: z.boolean().optional().default(true),
  });

  const PLAN_MINIMUM_CENTS: Record<'free_updates' | 'supporter' | 'pro_software' | 'workshop_sponsor', number> = {
    free_updates: 0,
    supporter: 500,
    pro_software: 2900,
    workshop_sponsor: 7900,
  };

  app.post('/api/subscriptions/checkout', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Sign in with Google before activating a subscription.' });
      return;
    }
    const verified = await verifyFirebaseIdToken(authHeader.slice('Bearer '.length));
    if (!verified.ok) {
      res.status(401).json({ error: verified.error });
      return;
    }

    const parsed = SubscriptionCheckoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid subscription details. Enter a registered name (2-80 chars).' });
      return;
    }

    const data = parsed.data;
    const minCents = PLAN_MINIMUM_CENTS[data.planKey];
    const finalAmountCents = data.planKey === 'free_updates' ? 0 : Math.max(minCents, data.amountCents);
    const ts = Date.now().toString(36);
    const sig = crypto
      .createHmac('sha256', RUNTIME_SIGNING_SECRET)
      .update(`${verified.uid}:${data.planKey}:${finalAmountCents}:${ts}`)
      .digest('hex')
      .slice(0, 16);
    const receiptRef = data.planKey === 'free_updates' ? '' : `ramti_sub_${sig}_${ts}`;

    const isPaid = data.planKey !== 'free_updates';
    const memberRole = verified.isSuperAdmin
      ? 'owner'
      : data.planKey === 'supporter'
        ? 'donator'
        : data.planKey === 'pro_software' || data.planKey === 'workshop_sponsor'
          ? 'pro_member'
          : 'member';

    res.json({
      activated: true,
      uid: verified.uid,
      email: verified.email,
      registeredDisplayName: data.registeredDisplayName,
      softwareProduct: data.softwareProduct || (isPaid ? 'RAMTi Hub Supporter' : 'Free-Tier Insider'),
      softwareLicenseRef: data.softwareLicenseRef,
      specialty: data.specialty,
      planKey: data.planKey,
      memberRole,
      status: 'active',
      amountPaidCents: finalAmountCents,
      currency: data.currency,
      chatEnabled: isPaid || verified.isSuperAdmin,
      prototypeAccess: isPaid || verified.isSuperAdmin,
      freeTierUpdatesOptIn: data.freeTierUpdatesOptIn,
      receiptRef,
    });
  });

  // Live Real-Time Chat Presence & Message Buffer
  interface LiveChatClient {
    ws: WebSocket;
    uid: string;
    registeredDisplayName: string;
    memberRole: ServerMemberEntitlement['memberRole'];
    badgeLabel: string;
    softwareProduct?: string;
    specialty?: string;
    channelId: string;
  }

  interface LiveChatMessage {
    id: string;
    channelId: string;
    senderUid: string;
    senderDisplayName: string;
    senderRole: ServerMemberEntitlement['memberRole'];
    senderBadge: string;
    softwareTag?: string;
    body: string;
    createdAt: string;
    clientTempId?: string;
  }

  const activeClients = new Map<WebSocket, LiveChatClient>();
  const channelMessageBuffers = new Map<string, LiveChatMessage[]>();

  function getRoleBadgeText(role: ServerMemberEntitlement['memberRole']): string {
    switch (role) {
      case 'owner':
        return 'OWNER';
      case 'team_panel':
        return 'PANEL TEAM';
      case 'pioneer_technician':
        return 'PIONEER TECH';
      case 'pro_member':
        return 'PRO SOFTWARE';
      case 'donator':
        return 'DONATOR';
      case 'subscriber':
        return 'SUBSCRIBER';
      default:
        return 'MEMBER';
    }
  }

  function snapshotOnlineRoster() {
    const deduped = new Map<
      string,
      {
        uid: string;
        registeredDisplayName: string;
        memberRole: ServerMemberEntitlement['memberRole'];
        badgeLabel: string;
        softwareProduct?: string;
        specialty?: string;
        channelId: string;
      }
    >();
    for (const c of activeClients.values()) {
      deduped.set(c.uid, {
        uid: c.uid,
        registeredDisplayName: c.registeredDisplayName,
        memberRole: c.memberRole,
        badgeLabel: c.badgeLabel,
        softwareProduct: c.softwareProduct,
        specialty: c.specialty,
        channelId: c.channelId,
      });
    }
    return Array.from(deduped.values());
  }

  function broadcastPresence() {
    const payload = JSON.stringify({
      type: 'presence:update',
      roster: snapshotOnlineRoster(),
    });
    for (const c of activeClients.values()) {
      if (c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(payload);
      }
    }
  }

  function broadcastChannelMessage(msg: LiveChatMessage) {
    const list = channelMessageBuffers.get(msg.channelId) || [];
    if (!list.some((m) => m.id === msg.id)) {
      list.push(msg);
      if (list.length > 80) list.shift();
      channelMessageBuffers.set(msg.channelId, list);
    }

    const payload = JSON.stringify({ type: 'chat:message', message: msg });
    for (const c of activeClients.values()) {
      if (c.ws.readyState === WebSocket.OPEN && c.channelId === msg.channelId) {
        c.ws.send(payload);
      }
    }
  }

  app.get('/api/chat/presence', (_req, res) => {
    res.json({ roster: snapshotOnlineRoster() });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  const httpServer = app.listen(port, '0.0.0.0', () => {
    console.log(`Personal Innovation Hub server listening on port ${port}`);
  });

  const chatWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '';
    if (!reqUrl.startsWith('/ws/chat')) {
      return;
    }
    chatWss.handleUpgrade(request, socket, head, (ws) => {
      chatWss.emit('connection', ws, request);
    });
  });

  chatWss.on('connection', (ws) => {
    let authenticatedClient: LiveChatClient | null = null;
    const authTimer = setTimeout(() => {
      if (!authenticatedClient && ws.readyState === WebSocket.OPEN) {
        ws.close(4001, 'Authentication timeout');
      }
    }, 12_000);

    ws.on('message', async (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'pong' }));
        return;
      }

      if (msg.type === 'auth') {
        const idToken = typeof msg.idToken === 'string' ? msg.idToken : '';
        const channelId =
          typeof msg.channelId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(msg.channelId)
            ? msg.channelId
            : 'chan-general-free-tiers';

        const verified = await verifyFirebaseIdToken(idToken);
        if (!verified.ok) {
          ws.send(JSON.stringify({ type: 'error', error: verified.error }));
          ws.close(4001, verified.error);
          return;
        }

        const firestoreEntitlement = await fetchMemberEntitlementFromFirestore(verified);
        const canChat =
          verified.isSuperAdmin ||
          (firestoreEntitlement &&
            firestoreEntitlement.status === 'active' &&
            (firestoreEntitlement.chatEnabled ||
              firestoreEntitlement.memberRole === 'owner' ||
              firestoreEntitlement.memberRole === 'team_panel' ||
              firestoreEntitlement.memberRole === 'pioneer_technician'));

        if (!canChat) {
          ws.send(
            JSON.stringify({
              type: 'error',
              error: 'Active paid subscription, donator pass, or Pro software membership required for live chat.',
            }),
          );
          ws.close(4003, 'Subscription required');
          return;
        }

        clearTimeout(authTimer);
        const effectiveRole: ServerMemberEntitlement['memberRole'] = verified.isSuperAdmin
          ? 'owner'
          : firestoreEntitlement?.memberRole || 'subscriber';
        const effectiveName = (
          firestoreEntitlement?.registeredDisplayName ||
          (verified.isSuperAdmin ? 'Ruben Llego' : verified.displayName)
        ).slice(0, 80);

        authenticatedClient = {
          ws,
          uid: verified.uid,
          registeredDisplayName: effectiveName,
          memberRole: effectiveRole,
          badgeLabel: getRoleBadgeText(effectiveRole),
          softwareProduct:
            firestoreEntitlement?.softwareProduct || (verified.isSuperAdmin ? 'RAMTi Founder Suite' : undefined),
          specialty: firestoreEntitlement?.specialty,
          channelId,
        };

        activeClients.set(ws, authenticatedClient);
        const history = channelMessageBuffers.get(channelId) || [];
        ws.send(
          JSON.stringify({
            type: 'auth:ok',
            self: {
              uid: authenticatedClient.uid,
              registeredDisplayName: authenticatedClient.registeredDisplayName,
              memberRole: authenticatedClient.memberRole,
              badgeLabel: authenticatedClient.badgeLabel,
              softwareProduct: authenticatedClient.softwareProduct,
            },
            history,
            roster: snapshotOnlineRoster(),
          }),
        );
        broadcastPresence();
        return;
      }

      if (!authenticatedClient) {
        ws.send(JSON.stringify({ type: 'error', error: 'Authenticate before sending messages.' }));
        return;
      }

      if (msg.type === 'join_channel') {
        const nextChannel =
          typeof msg.channelId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(msg.channelId)
            ? msg.channelId
            : authenticatedClient.channelId;
        authenticatedClient.channelId = nextChannel;
        ws.send(
          JSON.stringify({
            type: 'channel:joined',
            channelId: nextChannel,
            history: channelMessageBuffers.get(nextChannel) || [],
          }),
        );
        broadcastPresence();
        return;
      }

      if (msg.type === 'chat:send') {
        const body = typeof msg.body === 'string' ? msg.body.trim().slice(0, 2000) : '';
        if (!body) return;
        const targetChannel =
          typeof msg.channelId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(msg.channelId)
            ? msg.channelId
            : authenticatedClient.channelId;
        const clientTempId = typeof msg.clientTempId === 'string' ? msg.clientTempId.slice(0, 80) : undefined;
        const messageId =
          typeof msg.messageId === 'string' && /^[a-zA-Z0-9_-]{6,80}$/.test(msg.messageId)
            ? msg.messageId
            : `msg-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

        const chatMsg: LiveChatMessage = {
          id: messageId,
          channelId: targetChannel,
          senderUid: authenticatedClient.uid,
          senderDisplayName: authenticatedClient.registeredDisplayName,
          senderRole: authenticatedClient.memberRole,
          senderBadge: authenticatedClient.badgeLabel,
          softwareTag: authenticatedClient.softwareProduct,
          body,
          createdAt: new Date().toISOString(),
          clientTempId,
        };
        broadcastChannelMessage(chatMsg);
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimer);
      if (activeClients.has(ws)) {
        activeClients.delete(ws);
        broadcastPresence();
      }
    });
  });
}

startServer().catch((err) => {
  console.error('Server boot failed:', err);
  process.exit(1);
});
