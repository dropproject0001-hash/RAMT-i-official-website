import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Lock, ShieldCheck, AlertCircle, Loader2, LogOut } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

export const AdminLoginPage: React.FC = () => {
  const { user, authReady, signingIn, isSuperAdmin, authError, signInWithGoogle, logout, clearAuthError } =
    useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (authReady && user && isSuperAdmin) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [authReady, user, isSuperAdmin, navigate]);

  const inIframe = typeof window !== 'undefined' && window.self !== window.top;

  return (
    <div className="min-h-screen bg-[#07090D] carbon-weave text-[#E8ECF2] flex flex-col justify-center items-center p-5">
      <div className="w-full max-w-md">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#93A0B4] hover:text-[#E8ECF2] transition-colors mb-8"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Public Innovation Hub
        </Link>

        <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#252D3C] bg-[#171C26] mb-5">
            <Lock className="h-5 w-5 text-[#52A0FF]" />
          </div>

          <h1 className="font-display text-2xl font-bold tracking-tight text-[#F1F5FA]">
            Admin Headquarters
          </h1>
          <p className="mt-2 text-sm text-[#93A0B4] leading-relaxed">
            Private control center for managing projects, media albums, private documents, and publishing approvals.
          </p>

          <div className="mt-6 rounded-lg border border-[#252D3C] bg-[#0B0E14] px-4 py-3 flex items-start gap-2.5 text-xs text-[#93A0B4]">
            <ShieldCheck className="h-4 w-4 text-[#52A0FF] shrink-0 mt-0.5" />
            <span>
              Protected by Google Sign-In and database-level role verification. Only the authorized Super Admin account may access this environment.
            </span>
          </div>

          {user && !isSuperAdmin && (
            <div className="mt-5 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 space-y-2.5 text-xs text-amber-200">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <span className="flex-1">
                  Currently signed in as <strong>{user.email || 'unknown account'}</strong>, which does not have Super Admin access.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 rounded border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-100 hover:bg-amber-500/20"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out &amp; switch account
              </button>
            </div>
          )}

          {authError && (
            <div className="mt-5 rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <span className="flex-1">{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                className="text-red-300 hover:text-white underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={!authReady || signingIn}
            onClick={() => void signInWithGoogle()}
            className="mt-6 w-full inline-flex items-center justify-center gap-3 rounded-md bg-[#2E8BFF] px-5 py-3 text-sm font-semibold text-white hover:bg-[#52A0FF] disabled:bg-[#2E8BFF]/40 transition-colors"
          >
            {signingIn ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
            )}
            {!authReady
              ? 'Checking session…'
              : signingIn
                ? 'Opening Google Sign-In…'
                : 'Sign in with Google'}
          </button>

          {(inIframe || authError) && (
            <a
              href="/admin/login"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#93A0B4] hover:text-[#52A0FF] transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Popup blocked or stuck? Open login in a new tab
            </a>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-[#6E7C91]">
          Unauthorized visitors are restricted to published public content only.
        </p>
      </div>
    </div>
  );
};
