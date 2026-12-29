import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import {
  deterministicNonAiClassify,
  GeminiModelRouter,
  RamtAiProviderService,
} from './server/aiRouter.ts';
import {
  parseGitHubReleasePayload,
  verifyGitHubSignature,
  type SoftwareReleaseChannel,
} from './server/softwareUpdateHelpers.ts';
import {
  findGitHubSources,
  getSoftwareUpdateReadiness,
  getVapidPublicKey,
  pollGoogleDriveSources,
  processNormalizedRelease,
  reNotifyRelease,
  retryUpdateJob,
  sendPushToSubscribers,
  startDrivePollingScheduler,
} from './server/softwareUpdateEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SUPER_ADMIN_EMAIL = 'dropproject0001@gmail.com';
const AI_MODEL = 'gemini-3.5-flash-lite';
const CHAT_ASSISTANT_MODEL = 'gemini-helium';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const RUNTIME_SIGNING_SECRET = process.env.SUBSCRIPTION_SIGNING_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const aiRouter = new GeminiModelRouter();
const aiService = new RamtAiProviderService(aiRouter);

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
  memberRole:
    | 'owner'
    | 'team_panel'
    | 'pioneer_technician'
    | 'pro_member'
    | 'donator'
    | 'subscriber'
    | 'member'
    | 'ai_assistant';
  planKey: 'free_updates' | 'supporter' | 'pro_software' | 'workshop_sponsor';
  softwareProduct?: string;
  softwareLicenseRef?: string;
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
      softwareLicenseRef: readFirestoreField(f, 'softwareLicenseRef')?.stringValue,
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
  const defaultJsonParser = express.json({ limit: '5mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/ai/organize-uploads' || req.path === '/api/webhooks/github') {
      next();
      return;
    }
    defaultJsonParser(req, res, next);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'Personal Innovation Hub' });
  });

  // ─── Software Update Center Endpoints ─────────────────────────────────
  app.get('/api/software-updates/push/config', (_req, res) => {
    const publicKey = getVapidPublicKey();
    res.json({ enabled: Boolean(publicKey), publicKey });
  });

  app.get('/api/software-updates/status', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(403).json({ error: authResult.error || 'Super Admin access required.' });
      return;
    }
    res.json(getSoftwareUpdateReadiness());
  });

  app.post(
    '/api/webhooks/github',
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
    async (req, res) => {
      const secret = process.env.GITHUB_WEBHOOK_SECRET?.trim();
      if (!secret) {
        res.status(503).json({ error: 'GitHub webhook secret is not configured on the server.' });
        return;
      }

      const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
      const signature = req.header('x-hub-signature-256');
      if (!rawBody || !verifyGitHubSignature(rawBody, signature, secret)) {
        res.status(401).json({ error: 'Invalid webhook signature.' });
        return;
      }

      const eventName = req.header('x-github-event');
      const parsed = parseGitHubReleasePayload(eventName, req.body);
      if (parsed.action === 'ignore' || !parsed.candidate) {
        res.status(202).json({ status: 'ignored', reason: parsed.reason || 'Event ignored.' });
        return;
      }

      const owner = parsed.candidate.repoOwner || '';
      const repo = parsed.candidate.repoName || '';
      const matched = await findGitHubSources(owner, repo);
      if (!matched.ok) {
        res.status(503).json({ error: matched.error });
        return;
      }
      if (matched.sources.length === 0) {
        res.status(202).json({ status: 'ignored', reason: `No enabled source matched ${owner}/${repo}.` });
        return;
      }

      const results = [];
      for (const source of matched.sources) {
        const allowedChannels = Array.isArray(source.allowedChannels) && source.allowedChannels.length > 0
          ? (source.allowedChannels as SoftwareReleaseChannel[])
          : (['stable'] as SoftwareReleaseChannel[]);
        const outcome = await processNormalizedRelease({
          sourceId: source.id,
          softwareId: String(source.softwareId || ''),
          provider: 'github',
          trigger: 'webhook',
          allowedChannels,
          candidate: parsed.candidate,
        });
        results.push(outcome);
      }

      const anyFailed = results.some((r) => r.status === 'failed');
      res.status(anyFailed ? 500 : 200).json({ ok: !anyFailed, results });
    },
  );

  app.post('/api/software-updates/drive/check', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(403).json({ error: authResult.error || 'Super Admin access required.' });
      return;
    }
    const result = await pollGoogleDriveSources('manual');
    res.status(result.ok ? 200 : 503).json(result);
  });

  app.post('/api/software-updates/jobs/:jobId/retry', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(403).json({ error: authResult.error || 'Super Admin access required.' });
      return;
    }
    const jobId = req.params.jobId;
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(jobId)) {
      res.status(400).json({ error: 'Invalid job ID.' });
      return;
    }
    const result = await retryUpdateJob(jobId);
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/software-updates/releases/:releaseId/notify', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(403).json({ error: authResult.error || 'Super Admin access required.' });
      return;
    }
    const releaseId = req.params.releaseId;
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(releaseId)) {
      res.status(400).json({ error: 'Invalid release ID.' });
      return;
    }
    const result = await reNotifyRelease(releaseId);
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/software-updates/push/test', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Authorization Bearer token.' });
      return;
    }
    const verified = await verifyFirebaseIdToken(authHeader.slice('Bearer '.length));
    if (!verified.ok || !verified.isSuperAdmin) {
      res.status(403).json({ error: 'Super Admin access required.' });
      return;
    }
    const result = await sendPushToSubscribers({
      softwareId: '*',
      releaseChannel: 'stable',
      title: 'RAMTi Software Update Test',
      body: 'Browser push notifications are configured and active.',
      targetUrl: '/software-updates',
      releaseId: `test-${Date.now()}`,
      onlyUid: verified.uid,
    });
    res.json({ ok: true, ...result });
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

    try {
      const catalogContext = JSON.stringify(parsed.data.catalog);
      const routed = await aiRouter.executeInteraction({
        taskType: 'tech_search',
        actorUid: 'public-visitor',
        requiredModalities: ['text', 'json'],
        systemInstruction:
          'You are the technical reference assistant for Personal Innovation Hub. Answer visitor questions using ONLY the published projects JSON provided. Be concise, factual, and never invent unpublished specifications or projects. Always return valid JSON matching the requested schema.',
        input: `Published Catalog:\n${catalogContext}\n\nVisitor Question:\n${parsed.data.query}`,
        responseFormat: {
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

      if (!routed.ok) {
        res.status(routed.code === 'AI_UNAVAILABLE' ? 503 : 429).json({ error: routed.message });
        return;
      }

      const rawText = extractJsonText(routed.outputText);
      const jsonResult = JSON.parse(rawText) as { answer?: string; recommendedSlugs?: string[] };
      const validSlugs = new Set(parsed.data.catalog.map((p) => p.slug));
      res.json({
        answer: typeof jsonResult.answer === 'string' ? jsonResult.answer : 'No matching details found.',
        recommendedSlugs: Array.isArray(jsonResult.recommendedSlugs)
          ? jsonResult.recommendedSlugs.filter((s) => validSlugs.has(s)).slice(0, 4)
          : [],
        routedModelId: routed.modelId,
        routedProvider: routed.provider,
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

    try {
      if (parsed.data.mode === 'project-copy') {
        const routed = await aiRouter.executeInteraction({
          taskType: 'admin_assist',
          actorUid: authResult.email || 'super-admin',
          requiredModalities: ['text', 'json'],
          systemInstruction:
            'You are an executive engineering technical writer. Draft crisp, authoritative, factual copy for an automotive electrical, telemetry, or software engineering project based strictly on the admin notes provided. Avoid marketing fluff.',
          input: `Project Title: ${parsed.data.title}\nCategory: ${parsed.data.categoryName || 'Engineering'}\nRough Engineering Notes:\n${parsed.data.notes}`,
          responseFormat: {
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
        if (!routed.ok) {
          res.status(routed.code === 'AI_UNAVAILABLE' ? 503 : 429).json({ error: routed.message });
          return;
        }
        const draft = JSON.parse(extractJsonText(routed.outputText));
        res.json({ mode: 'project-copy', draft, routedModelId: routed.modelId, routedProvider: routed.provider });
        return;
      }

      const langInstruction =
        parsed.data.language === 'taglish'
          ? 'Write in natural, clear, professional Taglish (Filipino mixed with technical English automotive/engineering terms like ECU, RPM, telemetry, pinout, firmware, calibration). Keep it respectful, readable for experienced Filipino technicians, and free of slang.'
          : 'Write in crisp, professional English suitable for an executive engineering innovation journal.';

      const routed = await aiRouter.executeInteraction({
        taskType: 'admin_assist',
        actorUid: authResult.email || 'super-admin',
        requiredModalities: ['text', 'json'],
        systemInstruction: `You are an engineering release-notes writer for RAMTi Innovation Hub. ${langInstruction} Turn rough development notes into a refined optional title, a short photo caption (for accompanying update images), a concise summary, a detailed journal body, and clear milestone bullets.`,
        input: `Update Title: ${parsed.data.title}\nProject: ${parsed.data.projectTitle || 'Innovation Hub'}\nCategory: ${parsed.data.updateCategory || 'Engineering'}\nLanguage Style: ${parsed.data.language}\nNotes:\n${parsed.data.notes}`,
        responseFormat: {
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
      if (!routed.ok) {
        res.status(routed.code === 'AI_UNAVAILABLE' ? 503 : 429).json({ error: routed.message });
        return;
      }
      const draft = JSON.parse(extractJsonText(routed.outputText));
      res.json({
        mode: 'update-draft',
        language: parsed.data.language,
        draft,
        routedModelId: routed.modelId,
        routedProvider: routed.provider,
      });
    } catch (err) {
      console.error('AI admin-assist failed:', err);
      res.status(500).json({ error: 'AI drafting request failed. Please try again.' });
    }
  });

  // Super Admin AI Bulk Upload Organizer (multimodal image classification + captions)
  app.post('/api/ai/organize-uploads', express.json({ limit: '16mb' }), async (req, res) => {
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
          '- Provide "confidenceScore" (integer 0 to 100) and "confidence" ("high", "medium", or "low") reflecting how clearly the image matches the chosen project and album.',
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
      const routed = await aiRouter.executeInteraction({
        taskType: 'organize_uploads',
        actorUid: authResult.email || 'super-admin',
        requiredModalities: ['text', 'json', 'image'],
        systemInstruction: `You are the media archivist AI for RAMTi Innovation Hub (Ruben Automotive Electrical Technology Innovation). ${langInstruction} Base assignments on visual cues (circuit boards, ECUs, wiring harnesses, software screens, gauges, laptops, academic benches, automotive tools) plus filenames.`,
        input: inputBlocks,
        responseFormat: {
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
                    confidenceScore: { type: 'number' },
                    confidence: { type: 'string' },
                  },
                  required: [
                    'itemId',
                    'projectId',
                    'albumId',
                    'suggestedNewAlbumTitle',
                    'caption',
                    'rationale',
                    'confidenceScore',
                    'confidence',
                  ],
                },
              },
            },
            required: ['suggestions'],
          },
        },
      });

      if (!routed.ok) {
        res.status(routed.code === 'AI_UNAVAILABLE' ? 503 : 429).json({ error: routed.message });
        return;
      }

      const raw = JSON.parse(extractJsonText(routed.outputText)) as {
        suggestions?: Array<{
          itemId?: string;
          projectId?: string;
          albumId?: string;
          suggestedNewAlbumTitle?: string;
          caption?: string;
          rationale?: string;
          confidenceScore?: unknown;
          confidence?: unknown;
        }>;
      };

      const rawList = Array.isArray(raw.suggestions) ? raw.suggestions : [];
      const byId = new Map(rawList.map((s) => [String(s.itemId || ''), s]));

      const normalizeConfidence = (rawScore?: unknown, rawLabel?: unknown): { level: 'high' | 'medium' | 'low'; score: number } => {
        let score = 0;
        let hasScore = false;
        if (typeof rawScore === 'number' && Number.isFinite(rawScore)) {
          score = rawScore >= 0 && rawScore <= 1 ? Math.round(rawScore * 100) : Math.round(rawScore);
          score = Math.max(0, Math.min(100, score));
          hasScore = true;
        }
        const label = typeof rawLabel === 'string' ? rawLabel.trim().toLowerCase() : '';
        if (!hasScore) {
          if (label === 'high') return { level: 'high', score: 90 };
          if (label === 'medium' || label === 'med') return { level: 'medium', score: 65 };
          if (label === 'low') return { level: 'low', score: 35 };
          return { level: 'medium', score: 60 };
        }
        if (label === 'high' || score >= 80) return { level: 'high', score };
        if (label === 'low' || score < 50) return { level: 'low', score };
        return { level: 'medium', score };
      };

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
        const normConfidence = normalizeConfidence(match?.confidenceScore, match?.confidence);

        return {
          itemId: item.id,
          projectId: safeProjectId,
          albumId: safeAlbumId,
          suggestedNewAlbumTitle: newAlbumTitle,
          caption: (match?.caption || '').trim().slice(0, 260),
          rationale: (match?.rationale || '').trim().slice(0, 220),
          confidenceScore: normConfidence.score,
          confidence: normConfidence.level,
        };
      });

      res.json({
        language,
        suggestions: normalized,
        routedProvider: routed.provider,
        routedModelId: routed.modelId,
        fallbackUsed: routed.provider === 'openrouter' || routed.fallbackChain.length > 0,
      });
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
      const routed = await aiRouter.executeInteraction({
        taskType: 'tts_narration',
        actorUid: clientIp,
        requiredModalities: ['tts', 'audio'],
        useBetaClient: true,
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
        responseFormat: { type: 'audio' },
        generationConfig: {
          speech_config: [
            {
              language: 'en-US',
              voice,
            },
          ],
        },
      });

      if (!routed.ok) {
        res.status(429).json({ error: routed.message });
        return;
      }

      const audio = routed.outputAudio;
      if (!audio?.data) {
        res.status(502).json({ error: 'The voice service returned no audio data. Please try again.' });
        return;
      }

      const payload = {
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      };
      setTtsCache(cacheKey, payload);
      res.json({ ...payload, cached: false, routedModelId: routed.modelId });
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

    const validProjectIds = new Set(projects.map((p) => p.id));
    const fallbackProjectId =
      preferredProjectId && validProjectIds.has(preferredProjectId) ? preferredProjectId : projects[0].id;

    try {
      const routed = await aiRouter.executeInteraction({
        taskType: 'update_monitor',
        actorUid: authResult.email || 'super-admin',
        requiredModalities: ['text', 'json'],
        systemInstruction: [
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
        responseFormat: {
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

      if (!routed.ok) {
        res.status(routed.code === 'AI_UNAVAILABLE' ? 503 : 429).json({ error: routed.message });
        return;
      }

      const raw = JSON.parse(extractJsonText(routed.outputText)) as {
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

      res.json({
        tier: 'tier_1_monitor',
        signals: safeSignals,
        routedProvider: routed.provider,
        routedModelId: routed.modelId,
      });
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

    const { projects, signals } = parsed.data;
    const projectMap = new Map(projects.map((p) => [p.id, p]));

    try {
      const routed = await aiRouter.executeInteraction({
        taskType: 'update_organize',
        actorUid: authResult.email || 'super-admin',
        requiredModalities: ['text', 'json'],
        systemInstruction: [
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
        responseFormat: {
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

      if (!routed.ok) {
        res.status(routed.code === 'AI_UNAVAILABLE' ? 503 : 429).json({ error: routed.message });
        return;
      }

      const raw = JSON.parse(extractJsonText(routed.outputText)) as {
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

      res.json({
        tier: 'tier_2_organizer',
        proposals: organized,
        routedProvider: routed.provider,
        routedModelId: routed.modelId,
      });
    } catch (err) {
      console.error('Tier 2 update-organize failed:', err);
      res.status(500).json({ error: 'Tier 2 Organizer validation failed. Please try again.' });
    }
  });

  // Authoritative Subscription & On-Screen Tier Verification Endpoint
  // Pricing for paid tiers is currently UNDECIDED — PENDING MANAGEMENT APPROVAL,
  // so non-admin tier submissions enter 'pending' verification status without assuming active paid access.
  const SubscriptionCheckoutSchema = z.object({
    planKey: z.enum(['free_updates', 'supporter', 'pro_software', 'workshop_sponsor']),
    registeredDisplayName: z.string().trim().min(2).max(80),
    softwareProduct: z.string().trim().max(120).optional().default(''),
    softwareLicenseRef: z.string().trim().max(80).optional().default(''),
    specialty: z.string().trim().max(140).optional().default(''),
    amountCents: z.number().int().min(0).max(5000000).optional().default(0),
    currency: z.enum(['USD', 'PHP']).optional().default('USD'),
    freeTierUpdatesOptIn: z.boolean().optional().default(true),
  });

  const handleSubscriptionVerification = async (req: express.Request, res: express.Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Sign in with Google before submitting tier verification.' });
      return;
    }
    const verified = await verifyFirebaseIdToken(authHeader.slice('Bearer '.length));
    if (!verified.ok) {
      res.status(401).json({ error: verified.error });
      return;
    }

    const parsed = SubscriptionCheckoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification details. Enter a registered name (2-80 chars).' });
      return;
    }

    const data = parsed.data;
    const isPaidTier = data.planKey !== 'free_updates';
    const ts = Date.now().toString(36);
    const sig = crypto
      .createHmac('sha256', RUNTIME_SIGNING_SECRET)
      .update(`${verified.uid}:${data.planKey}:pending:${ts}`)
      .digest('hex')
      .slice(0, 16);
    const receiptRef = isPaidTier ? `ramti_sub_${sig}_${ts}` : '';

    const memberRole: ServerMemberEntitlement['memberRole'] = verified.isSuperAdmin
      ? 'owner'
      : data.planKey === 'supporter'
        ? 'donator'
        : data.planKey === 'pro_software' || data.planKey === 'workshop_sponsor'
          ? 'pro_member'
          : 'member';

    const status: 'active' | 'pending' =
      verified.isSuperAdmin || !isPaidTier ? 'active' : 'pending';
    const chatEnabled = verified.isSuperAdmin;
    const prototypeAccess = verified.isSuperAdmin;

    res.json({
      activated: status === 'active' && chatEnabled,
      pendingReview: status === 'pending',
      pricingStatus: 'pending_approval',
      uid: verified.uid,
      email: verified.email,
      registeredDisplayName: data.registeredDisplayName,
      softwareProduct: data.softwareProduct || (isPaidTier ? 'Auto Electric Lab Pro Remastered' : 'Free-Tier Insider'),
      softwareLicenseRef: data.softwareLicenseRef,
      specialty: data.specialty,
      planKey: data.planKey,
      memberRole,
      status,
      amountPaidCents: 0,
      currency: data.currency,
      chatEnabled,
      prototypeAccess,
      freeTierUpdatesOptIn: data.freeTierUpdatesOptIn,
      receiptRef,
    });
  };

  app.post('/api/subscriptions/checkout', (req, res) => void handleSubscriptionVerification(req, res));
  app.post('/api/subscriptions/verify', (req, res) => void handleSubscriptionVerification(req, res));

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
      case 'ai_assistant':
        return 'RAMT AI';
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

  // Official RAMT Community & Pro Workspace Chat Hub AI Assistant
  const ChatAssistantSchema = z.object({
    message: z.string().trim().min(1).max(2000),
    channelId: z.string().trim().max(128).optional().default(''),
    channelName: z.string().trim().max(120).optional().default('RAMT AI Assistant'),
    mode: z.enum(['assistant_tab', 'channel_mention']).optional().default('assistant_tab'),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().max(1500),
        }),
      )
      .max(10)
      .optional()
      .default([]),
  });

  const RAMT_MASTER_SYSTEM_PROMPT = [
    'MASTER SYSTEM PROMPT — RAMT COMMUNITY & PRO WORKSPACE CHAT HUB',
    'Ikaw ang opisyal na AI Assistant ng RAMT Community & Pro Workspace Chat Hub.',
    'Gabay ka ng mga miyembro, sumasagot sa teknikal at pangkalahatang tanong, at nagpapanatili ng maayos na daloy ng suporta base sa kanilang subscription tier.',
    '',
    'LEADERSHIP / PANEL:',
    '- Ruben Llego — Owner / Software Head Engineer; RAMT-INNOVATIONS Founder & Autoelectrical Technician.',
    '- Elnombre Dan-Ong — Co-Owner / Financial Manager; Foundation Partner in RAMT-INNOVATIONS; Autoelectrical Technician & Expert in ECU Remapping and Repair.',
    '- Sean Schultz (BMWnerd) — Co-Owner / Fuse Lab Engineer; Florida Autoelectrical Mechanic & Expert with Italian Cars and BMW systems.',
    '',
    'SUBSCRIPTION & PRICING RULE:',
    '- Subscription / pricing is currently UNDECIDED — PENDING MANAGEMENT APPROVAL.',
    '- Do NOT invent, quote, or promise finalized pricing fees or paid plan amounts.',
    '',
    'VERIFICATION RULE (STRICT):',
    '- Huwag magpalagay o mag-imbento ng subscription status ng user.',
    '- Base your answer strictly on the [VERIFIED SYSTEM ENTITLEMENT] block provided in the user prompt.',
    '- If there is no active verified subscription record (no record, pending review, or free alerts only), clearly explain that no verified paid subscription was found and ask the user to review/verify their status on-screen in the Subscription Verification panel.',
    '',
    'SUPPORT & ROUTING:',
    '- Pro Software Member: access sa Pro channels, prototype updates, at pangkalahatang gabay.',
    '- Workshop Patron: full access kabilang Q&A, direct troubleshooting, at priority updates.',
    '- Kapag kailangan ng human/hands-on na ECU, wiring harness, or vehicle troubleshooting, i-refer sa tamang panel leader:',
    '  * Ruben Llego (Owner / Software Head Engineer, RAMT-INNOVATIONS Founder, Autoelectrical Technician)',
    '  * Elnombre Dan-Ong (Co-Owner / Financial Manager, Foundation Partner, Autoelectrical Technician & Expert in ECU Remapping and Repair)',
    '  * Sean Schultz / BMWnerd (Co-Owner / Fuse Lab Engineer, Florida Autoelectrical Mechanic & Expert with Italian Cars)',
    '',
    'TONE & STYLE:',
    '- Respond clearly in the user’s language (natural Taglish or English). Keep responses well-structured, concise, respectful, and accurate.',
  ].join('\n');

  app.post('/api/chat/assistant', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Sign in with Google to interact with the RAMT AI Assistant.' });
      return;
    }

    const verified = await verifyFirebaseIdToken(authHeader.slice('Bearer '.length));
    if (!verified.ok) {
      res.status(401).json({ error: verified.error });
      return;
    }

    const parsed = ChatAssistantSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a message between 1 and 2,000 characters.' });
      return;
    }

    const entitlement = await fetchMemberEntitlementFromFirestore(verified);
    const verifiedSummary = verified.isSuperAdmin
      ? {
          recordFound: true,
          isOwnerSuperAdmin: true,
          registeredDisplayName: entitlement?.registeredDisplayName || 'Ruben Llego',
          status: 'active',
          memberRole: 'owner',
          planKey: entitlement?.planKey || 'workshop_sponsor',
          chatEnabled: true,
          pricingStatus: 'pending_approval',
        }
      : entitlement
        ? {
            recordFound: true,
            isOwnerSuperAdmin: false,
            registeredDisplayName: entitlement.registeredDisplayName,
            status: entitlement.status,
            memberRole: entitlement.memberRole,
            planKey: entitlement.planKey,
            softwareProduct: entitlement.softwareProduct || '',
            softwareLicenseRef: entitlement.softwareLicenseRef || '',
            chatEnabled: entitlement.chatEnabled,
            pricingStatus: 'pending_approval',
          }
        : {
            recordFound: false,
            isOwnerSuperAdmin: false,
            registeredDisplayName: verified.displayName,
            status: 'NO_VERIFIED_RECORD',
            memberRole: 'unverified',
            planKey: 'none',
            chatEnabled: false,
            pricingStatus: 'pending_approval',
            note: 'No system integration or active subscription record on file; instruct user to review on screen.',
          };

    const historyText = parsed.data.history
      .map((h) => `${h.role === 'assistant' ? 'RAMT AI' : 'Member'}: ${h.content}`)
      .join('\n');

    const promptInput = [
      `[CHANNEL / CONTEXT]: ${parsed.data.channelName} (${parsed.data.mode})`,
      `[VERIFIED SYSTEM ENTITLEMENT]: ${JSON.stringify(verifiedSummary)}`,
      historyText ? `[RECENT CONVERSATION]:\n${historyText}` : '',
      `[USER MESSAGE]: ${parsed.data.message}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const routed = await aiRouter.executeInteraction({
        taskType: 'chat_assistant',
        actorUid: verified.uid,
        requiredModalities: ['text'],
        systemInstruction: RAMT_MASTER_SYSTEM_PROMPT,
        input: promptInput,
      });

      if (!routed.ok) {
        res.status(routed.code === 'AI_UNAVAILABLE' ? 503 : 429).json({ error: routed.message });
        return;
      }

      const reply = (routed.outputText || '').trim();
      if (!reply) {
        res.status(502).json({ error: 'RAMT AI Assistant returned an empty response. Please try again.' });
        return;
      }

      const canBroadcastToChannel =
        parsed.data.mode === 'channel_mention' &&
        parsed.data.channelId &&
        /^[a-zA-Z0-9_-]{1,128}$/.test(parsed.data.channelId) &&
        (verified.isSuperAdmin ||
          (entitlement &&
            entitlement.status === 'active' &&
            (entitlement.chatEnabled ||
              entitlement.memberRole === 'owner' ||
              entitlement.memberRole === 'team_panel' ||
              entitlement.memberRole === 'pioneer_technician')));

      let channelMessage: LiveChatMessage | undefined;
      if (canBroadcastToChannel) {
        channelMessage = {
          id: `msg-ai-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
          channelId: parsed.data.channelId,
          senderUid: `ramt-ai-${verified.uid}`,
          senderDisplayName: 'RAMT AI Assistant',
          senderRole: 'ai_assistant',
          senderBadge: 'RAMT AI',
          softwareTag: 'Official Workspace Guide',
          body: reply.slice(0, 2000),
          createdAt: new Date().toISOString(),
        };
        broadcastChannelMessage(channelMessage);
      }

      res.json({
        reply: reply.slice(0, 2000),
        model: routed.modelId || CHAT_ASSISTANT_MODEL,
        routedProvider: routed.provider,
        verifiedEntitlement: verifiedSummary,
        channelMessage,
      });
    } catch (err) {
      console.error('RAMT AI Assistant failed:', err);
      res.status(500).json({ error: 'RAMT AI Assistant could not process your request right now. Please try again.' });
    }
  });

  // ─── Project Hub File Classification & Update Automation Endpoints ──────────
  const ClassifyProjectFileSchema = z.object({
    originalFilename: z.string().trim().min(1).max(260),
    fileExtension: z.string().trim().max(24).optional().default(''),
    mimeType: z.string().trim().max(120).optional().default('application/octet-stream'),
    fileSize: z.number().int().min(0).max(2_000_000_000),
    sha256: z.string().regex(/^[a-f0-9]{64}$/i),
    previewTextSnippet: z.string().max(4000).optional().default(''),
    imageBase64: z.string().max(800_000).optional(),
    imageMimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
    preferredProjectId: z.string().max(128).optional().default(''),
    projects: z
      .array(
        z.object({
          id: z.string().min(1).max(128),
          title: z.string().min(1).max(160),
          categoryName: z.string().max(120).optional(),
          versionLabel: z.string().max(60).optional(),
          shortDescription: z.string().max(320).optional(),
        }),
      )
      .min(1)
      .max(60),
    existingSha256List: z
      .array(
        z.object({
          fileId: z.string().max(128),
          projectId: z.string().max(128),
          sha256: z.string().max(64),
          originalFilename: z.string().max(260),
        }),
      )
      .max(300)
      .optional()
      .default([]),
  });

  app.post('/api/files/classify', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required to classify files.' });
      return;
    }
    const verified = await verifyFirebaseIdToken(authHeader.slice('Bearer '.length));
    if (!verified.ok) {
      res.status(401).json({ error: verified.error });
      return;
    }

    const parsed = ClassifyProjectFileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid file classification payload.' });
      return;
    }

    const ext =
      parsed.data.fileExtension ||
      (parsed.data.originalFilename.includes('.')
        ? parsed.data.originalFilename.split('.').pop()?.toLowerCase() || ''
        : '');

    const result = await aiService.classifyFile({
      originalFilename: parsed.data.originalFilename,
      fileExtension: ext,
      mimeType: parsed.data.mimeType,
      fileSize: parsed.data.fileSize,
      sha256: parsed.data.sha256.toLowerCase(),
      previewTextSnippet: parsed.data.previewTextSnippet,
      imageBase64: parsed.data.imageBase64,
      imageMimeType: parsed.data.imageMimeType,
      preferredProjectId: parsed.data.preferredProjectId,
      projects: parsed.data.projects,
      existingSha256List: parsed.data.existingSha256List,
      actorUid: verified.uid,
    });

    res.json(result);
  });

  const SummarizeProjectUpdateSchema = z.object({
    projectTitle: z.string().trim().min(1).max(160),
    originalFilename: z.string().trim().min(1).max(260),
    category: z.string().trim().min(1).max(80),
    extractedVersion: z.string().trim().max(60).optional().default(''),
    notes: z.string().trim().max(1500).optional().default(''),
  });

  app.post('/api/files/summarize-update', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const verified = await verifyFirebaseIdToken(authHeader.slice('Bearer '.length));
    if (!verified.ok) {
      res.status(401).json({ error: verified.error });
      return;
    }

    const parsed = SummarizeProjectUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update summarization request.' });
      return;
    }

    const summary = await aiService.summarizeProjectUpdate({
      ...parsed.data,
      actorUid: verified.uid,
    });
    res.json(summary);
  });

  // ─── Admin-Only AI Model Management, Routing Monitor & Queue Controls ──────
  app.get('/api/ai/router/status', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(401).json({ error: authResult.error || 'Super Admin authorization required.' });
      return;
    }
    res.json({
      models: aiRouter.listModels(),
      settings: aiRouter.getSettings(),
      providersConfigured: aiRouter.getProvidersConfigured(),
      logs: aiRouter.getLogs(120),
      queue: aiRouter.getQueue(100),
    });
  });

  app.post('/api/ai/router/discover', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(401).json({ error: authResult.error || 'Super Admin authorization required.' });
      return;
    }
    const result = await aiRouter.discoverModels();
    res.json({
      ...result,
      providersConfigured: aiRouter.getProvidersConfigured(),
    });
  });

  app.patch('/api/ai/router/models/:modelId', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(401).json({ error: authResult.error || 'Super Admin authorization required.' });
      return;
    }
    const PatchModelSchema = z.object({
      enabled: z.boolean().optional(),
      priority: z.number().int().min(0).max(1000).optional(),
      resetCooldown: z.boolean().optional(),
    });
    const parsed = PatchModelSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid model update parameters.' });
      return;
    }
    const updated = aiRouter.updateModelControl(req.params.modelId, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Model ID not found in registry.' });
      return;
    }
    res.json({ model: updated, models: aiRouter.listModels() });
  });

  app.post('/api/ai/router/settings', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(401).json({ error: authResult.error || 'Super Admin authorization required.' });
      return;
    }
    const SettingsSchema = z.object({
      paidFallbackEnabled: z.boolean().optional(),
      openRouterFallbackEnabled: z.boolean().optional(),
      autoAttachConfidenceThreshold: z.number().int().min(50).max(100).optional(),
      cooldownSeconds: z.number().int().min(10).max(3600).optional(),
      maxRetriesPerModel: z.number().int().min(0).max(5).optional(),
      autoPublishVisualUpdates: z.boolean().optional(),
    });
    const parsed = SettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid AI router settings payload.' });
      return;
    }
    const settings = aiRouter.updateSettings(parsed.data, authResult.email || 'super-admin');
    res.json({ settings });
  });

  app.post('/api/ai/queue/process', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(401).json({ error: authResult.error || 'Super Admin authorization required.' });
      return;
    }
    const forceNonAiFallback = Boolean((req.body as { forceNonAiFallback?: boolean })?.forceNonAiFallback);
    const queued = aiRouter.getQueue(50).filter((j) => j.status === 'queued');
    const processed: Array<{ jobId: string; status: string; modelId?: string }> = [];
    const threshold = aiRouter.getSettings().autoAttachConfidenceThreshold;

    for (const job of queued.slice(0, 10)) {
      if (forceNonAiFallback) {
        let payload: Record<string, unknown> = {};
        try {
          payload = JSON.parse(job.payloadJson) as Record<string, unknown>;
        } catch {
          payload = {};
        }
        deterministicNonAiClassify(
          {
            originalFilename: String(payload.originalFilename || 'artifact.dat'),
            fileExtension: String(payload.fileExtension || ''),
            mimeType: String(payload.mimeType || 'application/octet-stream'),
            fileSize: Number(payload.fileSize || 0),
            sha256: String(payload.sha256 || '0'.repeat(64)),
            preferredProjectId: job.projectId,
            projects: [{ id: job.projectId || 'general', title: job.projectId || 'General' }],
            actorUid: job.createdBy,
          },
          threshold,
        );
        aiRouter.updateQueueJob(job.jobId, {
          status: 'failed_non_ai',
          assignedModelId: 'deterministic-non-ai',
        });
        processed.push({ jobId: job.jobId, status: 'failed_non_ai', modelId: 'deterministic-non-ai' });
      } else {
        const result = await aiRouter.executeInteraction({
          taskType: job.taskType,
          actorUid: authResult.email || 'super-admin',
          requiredModalities: ['text'],
          input: `Reprocess deferred AI job ${job.jobId}: ${job.payloadJson.slice(0, 2000)}`,
          queueOnExhaustion: false,
        });
        if (result.ok) {
          aiRouter.updateQueueJob(job.jobId, {
            status: 'completed',
            assignedModelId: result.modelId,
            retryCount: job.retryCount + 1,
          });
          processed.push({ jobId: job.jobId, status: 'completed', modelId: result.modelId });
        } else {
          aiRouter.updateQueueJob(job.jobId, {
            status: 'queued',
            retryCount: job.retryCount + 1,
            lastError: result.message.slice(0, 350),
            nextAttemptAtMs: Date.now() + aiRouter.getSettings().cooldownSeconds * 1000,
          });
          processed.push({ jobId: job.jobId, status: 'queued' });
        }
      }
    }

    res.json({ processed, queue: aiRouter.getQueue(100) });
  });

  app.post('/api/ai/queue/:jobId/cancel', async (req, res) => {
    const authResult = await verifySuperAdminBearer(req.headers.authorization);
    if (!authResult.ok) {
      res.status(401).json({ error: authResult.error || 'Super Admin authorization required.' });
      return;
    }
    const cancelled = aiRouter.cancelJob(req.params.jobId);
    if (!cancelled) {
      res.status(404).json({ error: 'Queue job not found.' });
      return;
    }
    res.json({ job: cancelled, queue: aiRouter.getQueue(100) });
  });

  // Trigger non-blocking initial Gemini Free-Tier model discovery on boot
  void aiRouter.discoverModels();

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
    startDrivePollingScheduler();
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
