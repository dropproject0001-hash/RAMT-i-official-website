import React, { createContext, useContext, useEffect, useState } from 'react';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, collection, getDocs } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import { clearInMemoryDriveToken, setInMemoryDriveToken } from '../lib/googleDrive';
import { SUPER_ADMIN_EMAIL } from '../lib/types';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  isSuperAdmin: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function extractAuthErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  return '';
}

function mapAuthErrorMessage(err: unknown): string {
  const code = extractAuthErrorCode(err);
  const rawMessage = err instanceof Error ? err.message : 'Sign-in failed.';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing authentication.';
    case 'auth/popup-blocked':
      return 'Browser blocked the sign-in popup. Allow popups for this site or open the login page in a new tab.';
    case 'auth/cancelled-popup-request':
      return 'A previous sign-in window was superseded. Please click Sign in with Google again.';
    case 'auth/unauthorized-domain':
      return `This domain (${typeof window !== 'undefined' ? window.location.hostname : 'current host'}) is not authorized for Google Sign-In in Firebase Authentication.`;
    case 'auth/network-request-failed':
      return 'Network error contacting Google Sign-In. Check your connection and try again.';
    case 'auth/web-storage-unsupported':
    case 'auth/operation-not-supported-in-this-environment':
      return 'Browser storage or popups are blocked in this embedded view. Open the login page in a new browser tab and enable cookies.';
    case 'auth/user-disabled':
      return 'This Google account has been disabled in Firebase Authentication.';
    case 'auth/internal-error':
      return 'Google Sign-In could not complete inside this view. Try allowing popups/third-party cookies or open the login page in a new tab.';
    default:
      if (rawMessage.includes('popup-closed-by-user')) {
        return 'Sign-in popup was closed before completing authentication.';
      }
      if (rawMessage.includes('popup-blocked')) {
        return 'Browser blocked the sign-in popup. Allow popups for this site or open the login page in a new tab.';
      }
      return rawMessage;
  }
}

async function ensureAdminMarkerDoc(nextUser: User): Promise<void> {
  const adminRef = doc(db, 'admins', nextUser.uid);
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const snap = await getDoc(adminRef);
      if (snap.exists()) {
        return;
      }

      await setDoc(adminRef, {
        uid: nextUser.uid,
        email: nextUser.email || SUPER_ADMIN_EMAIL,
        displayName: nextUser.displayName || 'Super Admin',
        role: 'super_admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    } catch (err) {
      lastErr = err;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, (attempt + 1) * 1000));
      }
    }
  }

  console.error(
    'Failed to create super admin marker doc after 3 attempts:',
    lastErr instanceof Error ? lastErr.message : String(lastErr),
  );
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        clearInMemoryDriveToken();
        setIsSuperAdmin(false);
        setAuthReady(true);
        return;
      }

      const emailLower = nextUser.email?.toLowerCase() || '';
      const isPrimary = nextUser.emailVerified && emailLower === SUPER_ADMIN_EMAIL.toLowerCase();
      if (isPrimary) {
        // Grant access immediately without blocking authReady on Firestore network latency
        setIsSuperAdmin(true);
        setAuthReady(true);
        void ensureAdminMarkerDoc(nextUser);
        return;
      }

      // Check if account exists in trusted admins collection by UID or email
      try {
        const uidSnap = await getDoc(doc(db, 'admins', nextUser.uid));
        if (nextUser.emailVerified && uidSnap.exists() && (uidSnap.data()?.role === 'super_admin' || uidSnap.data()?.role === 'admin')) {
          setIsSuperAdmin(true);
          setAuthReady(true);
          return;
        }
        const adminColSnap = await getDocs(collection(db, 'admins'));
        let foundAdmin = false;
        adminColSnap.forEach((d) => {
          const data = d.data();
          if (
            nextUser.emailVerified &&
            typeof data.email === 'string' &&
            data.email.toLowerCase() === emailLower &&
            (data.role === 'super_admin' || data.role === 'admin')
          ) {
            foundAdmin = true;
          }
        });
        setIsSuperAdmin(foundAdmin);
      } catch {
        setIsSuperAdmin(false);
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    if (signingIn) return;
    setAuthError(null);
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      const email = cred.user.email?.toLowerCase() || '';
      const matchesSuperAdmin =
        cred.user.emailVerified && email === SUPER_ADMIN_EMAIL.toLowerCase();

      if (matchesSuperAdmin) {
        if (oauthCred?.accessToken) {
          setInMemoryDriveToken(oauthCred.accessToken);
        }
        setUser(cred.user);
        setIsSuperAdmin(true);
        setAuthReady(true);
        void ensureAdminMarkerDoc(cred.user);
        return;
      }

      // Check database admin override before rejecting
      let allowed = false;
      try {
        const uidSnap = await getDoc(doc(db, 'admins', cred.user.uid));
        if (cred.user.emailVerified && uidSnap.exists() && (uidSnap.data()?.role === 'super_admin' || uidSnap.data()?.role === 'admin')) {
          allowed = true;
        } else {
          const adminColSnap = await getDocs(collection(db, 'admins'));
          adminColSnap.forEach((d) => {
            const data = d.data();
            if (
              cred.user.emailVerified &&
              typeof data.email === 'string' &&
              data.email.toLowerCase() === email &&
              (data.role === 'super_admin' || data.role === 'admin')
            ) {
              allowed = true;
            }
          });
        }
      } catch {
        allowed = false;
      }

      if (allowed) {
        if (oauthCred?.accessToken) {
          setInMemoryDriveToken(oauthCred.accessToken);
        }
        setUser(cred.user);
        setIsSuperAdmin(true);
        setAuthReady(true);
      } else {
        clearInMemoryDriveToken();
        await signOut(auth);
        setUser(null);
        setIsSuperAdmin(false);
        setAuthError(
          `Access denied for ${cred.user.email || 'this account'}. Please sign in with the authorized Super Admin Google account.`,
        );
      }
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
    } finally {
      setSigningIn(false);
    }
  };

  const logout = async () => {
    clearInMemoryDriveToken();
    await signOut(auth);
    setUser(null);
    setIsSuperAdmin(false);
    setAuthError(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        signingIn,
        isSuperAdmin,
        authError,
        signInWithGoogle,
        logout,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
