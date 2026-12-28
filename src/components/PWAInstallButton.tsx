import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'subtle' | 'primary' }> = ({ variant = 'subtle' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const baseClass =
    variant === 'primary'
      ? 'inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-sm font-medium text-white hover:bg-[#52A0FF] transition-colors whitespace-nowrap shrink-0'
      : 'inline-flex items-center gap-2 rounded-md border border-[#252D3C] bg-[#11151D] px-3.5 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 hover:text-white transition-colors whitespace-nowrap shrink-0';

  if (isInstallable) {
    return (
      <button type="button" onClick={() => void install()} className={baseClass}>
        <Download className="h-3.5 w-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={baseClass}>
          <Download className="h-3.5 w-3.5" />
          Install App
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-lg border border-[#252D3C] bg-[#11151D] p-6 text-[#E8ECF2]">
              <div className="flex items-start justify-between gap-4">
                <h3 className="font-display text-lg font-semibold">Install on iPhone or iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="text-[#93A0B4] hover:text-white"
                  aria-label="Close install instructions"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2 text-sm text-[#93A0B4]">
                <li>1. Tap the <strong className="text-[#E8ECF2]">Share</strong> button in Safari.</li>
                <li>2. Scroll down and select <strong className="text-[#E8ECF2]">Add to Home Screen</strong>.</li>
                <li>3. Tap <strong className="text-[#E8ECF2]">Add</strong> to launch Innovation Hub fullscreen.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-md border border-[#252D3C] bg-[#171C26] py-2 text-sm font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
