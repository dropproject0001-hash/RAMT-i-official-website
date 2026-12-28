import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const firestoreDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-officiallywebsit-1878520a-164d-4862-80fd-f2c113e37a24';

function createFirestoreInstance(): Firestore {
  try {
    // Force long-polling to avoid WebChannel streaming timeouts behind proxies,
    // Cloud Run preview iframes, and strict HTTPS-inspecting networks.
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 20 },
        ignoreUndefinedProperties: true,
      },
      firestoreDatabaseId,
    );
  } catch {
    // Fallback if Firestore was already initialized during hot reload
    return getFirestore(app, firestoreDatabaseId);
  }
}

// Pass firestoreDatabaseId explicitly to target the provisioned Enterprise database
export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const storage = getStorage(app);
export const GOOGLE_DRIVE_SCOPES: readonly string[] = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
];

export const GOOGLE_SLIDES_TASKS_SHEETS_SCOPES: readonly string[] = [
  'https://www.googleapis.com/auth/presentations',
  'https://www.googleapis.com/auth/presentations.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/tasks.readonly',
];

export const GOOGLE_WORKSPACE_SCOPES: readonly string[] = [
  ...GOOGLE_DRIVE_SCOPES,
  ...GOOGLE_SLIDES_TASKS_SHEETS_SCOPES,
];

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
for (const scope of GOOGLE_WORKSPACE_SCOPES) {
  googleProvider.addScope(scope);
}

// Least-privilege Google sign-in provider for RAMTi Chat Hub members & subscribers
export const memberGoogleProvider = new GoogleAuthProvider();
memberGoogleProvider.setCustomParameters({ prompt: 'select_account' });

export const firebaseProjectId = firebaseConfig.projectId;
export const storageBucketName = firebaseConfig.storageBucket;

async function testConnection(attempt = 0): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('the client is offline')) {
      if (attempt < 1) {
        setTimeout(() => {
          void testConnection(attempt + 1);
        }, 2000);
        return;
      }
      if (typeof navigator === 'undefined' || navigator.onLine) {
        console.warn(
          'Cloud Firestore backend could not be reached yet; continuing with retry/offline handling.',
        );
      }
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}
