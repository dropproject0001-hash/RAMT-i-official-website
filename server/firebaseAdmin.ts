import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, getApps, getApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ClientConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

let cachedConfig: ClientConfig | null = null;
let cachedDb: Firestore | null = null;
let cachedError: string | null = null;

function readClientConfig(): ClientConfig {
  if (cachedConfig) return cachedConfig;
  try {
    const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    cachedConfig = JSON.parse(raw) as ClientConfig;
  } catch {
    cachedConfig = {};
  }
  return cachedConfig;
}

export function getAdminApp(): App | null {
  try {
    if (getApps().length > 0) return getApp();
    const cfg = readClientConfig();
    if (!cfg.projectId) {
      cachedError = 'Missing projectId in firebase-applet-config.json.';
      return null;
    }
    return initializeApp({ projectId: cfg.projectId });
  } catch (err) {
    cachedError = err instanceof Error ? err.message.slice(0, 180) : 'Failed to initialize Firebase Admin.';
    return null;
  }
}

export function getAdminFirestore(): Firestore | null {
  if (cachedDb) return cachedDb;
  const app = getAdminApp();
  if (!app) return null;
  try {
    const cfg = readClientConfig();
    const dbId = cfg.firestoreDatabaseId || '(default)';
    cachedDb = dbId === '(default)' ? getFirestore(app) : getFirestore(app, dbId);
    cachedError = null;
    return cachedDb;
  } catch (err) {
    cachedError = err instanceof Error ? err.message.slice(0, 180) : 'Failed to initialize Admin Firestore.';
    return null;
  }
}

export function getAdminReadiness(): {
  initialized: boolean;
  projectConfigured: boolean;
  databaseIdConfigured: boolean;
  lastError?: string;
} {
  const cfg = readClientConfig();
  const db = getAdminFirestore();
  return {
    initialized: Boolean(db),
    projectConfigured: Boolean(cfg.projectId),
    databaseIdConfigured: Boolean(cfg.firestoreDatabaseId),
    ...(cachedError ? { lastError: cachedError } : {}),
  };
}
