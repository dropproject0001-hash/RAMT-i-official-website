import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Link2,
  Loader2,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { PhotoRecord } from '../lib/types';
import { classifyMediaOrientation } from '../lib/hubUtils';
import {
  NARRATION_VOICES,
  useCaptionNarration,
  type NarrationVoiceId,
} from '../hooks/useCaptionNarration';
import { SafeImage } from './SafeImage';

type NarrationController = ReturnType<typeof useCaptionNarration>;

interface LightboxProps {
  photos: PhotoRecord[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (next: number) => void;
  narration?: NarrationController;
}

export const Lightbox: React.FC<LightboxProps> = ({
  photos,
  activeIndex,
  onClose,
  onChangeIndex,
  narration: externalNarration,
}) => {
  const internalNarration = useCaptionNarration();
  const narration = externalNarration ?? internalNarration;
  const isOpen = activeIndex !== null && photos[activeIndex] !== undefined;
  const [copied, setCopied] = useState(false);
  const wasOpenRef = useRef(false);
  const lastAutoIndexRef = useRef<number | null>(null);

  const photo = isOpen && activeIndex !== null ? photos[activeIndex] : null;
  const captionText = photo ? (photo.caption || photo.altText || '').trim() : '';
  const photoNarrationKey = photo ? `photo:${photo.id}` : '';
  const isThisPhotoActive = Boolean(photoNarrationKey && narration.activeKey === photoNarrationKey);
  const isLoading = isThisPhotoActive && narration.status === 'loading';
  const isPlaying = isThisPhotoActive && narration.status === 'playing';
  const isError = isThisPhotoActive && narration.status === 'error';

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        narration.stop();
        onClose();
      }
      if (e.key === 'ArrowRight') onChangeIndex((activeIndex + 1) % photos.length);
      if (e.key === 'ArrowLeft') onChangeIndex((activeIndex - 1 + photos.length) % photos.length);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, activeIndex, photos.length, onClose, onChangeIndex, narration]);

  // Stop narration when closing Lightbox or switching photos; trigger auto-narrate only if enabled
  useEffect(() => {
    setCopied(false);

    if (!isOpen || !photo) {
      if (wasOpenRef.current) {
        narration.stop();
        wasOpenRef.current = false;
        lastAutoIndexRef.current = null;
      }
      return;
    }

    const indexChanged = lastAutoIndexRef.current !== activeIndex;
    wasOpenRef.current = true;

    if (indexChanged) {
      lastAutoIndexRef.current = activeIndex;
      narration.stop();
      if (narration.autoNarrate && captionText.length >= 2) {
        void narration.narrate(photoNarrationKey, captionText);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeIndex, photo?.id]);

  if (!isOpen || activeIndex === null || !photo) return null;
  const orientation = classifyMediaOrientation(photo);

  const handleCopyLink = async () => {
    try {
      const shareUrl = window.location.href;
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  const handleClose = () => {
    narration.stop();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-black/95"
      role="dialog"
      aria-modal="true"
      aria-label={photo.caption || 'Photograph viewer'}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#252D3C]/80">
        <div className="flex items-center gap-3 text-xs text-[#93A0B4]">
          <span className="font-mono-nums text-[#E8ECF2]">
            {activeIndex + 1} / {photos.length}
          </span>
          <span aria-hidden="true" className="text-[#3F4D63]">·</span>
          <span className="capitalize">{orientation}</span>
          {photo.width && photo.height && (
            <>
              <span aria-hidden="true" className="text-[#3F4D63] hidden sm:inline">·</span>
              <span className="font-mono-nums hidden sm:inline">
                {photo.width}×{photo.height}
              </span>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={narration.voiceId}
            onChange={(e) => narration.setVoiceId(e.target.value as NarrationVoiceId)}
            aria-label="Narration voice"
            data-testid="lightbox-voice-select"
            className="hidden sm:block h-10 rounded-md border border-[#252D3C] bg-[#11151D] px-2.5 text-xs font-medium text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
          >
            {NARRATION_VOICES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => narration.setAutoNarrate(!narration.autoNarrate)}
            aria-pressed={narration.autoNarrate}
            data-testid="lightbox-auto-narrate-toggle"
            className={`hidden md:inline-flex h-10 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
              narration.autoNarrate
                ? 'border-[#22D3EE]/60 bg-[#22D3EE]/15 text-[#67E8F9]'
                : 'border-[#252D3C] bg-[#11151D] text-[#93A0B4] hover:text-[#E8ECF2] hover:border-[#2E8BFF]/60'
            }`}
            title="Automatically narrate captions as you step through photos"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            Auto-Narrate {narration.autoNarrate ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#11151D] px-3 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 transition-colors whitespace-nowrap"
            aria-label="Copy link to current gallery view"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5 text-[#52A0FF]" />
                Copy Link
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#252D3C] bg-[#11151D] text-[#E8ECF2] hover:border-[#2E8BFF]/60 transition-colors"
            aria-label="Close photograph viewer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="relative flex-1 flex items-center justify-center p-4 sm:p-10 overflow-hidden">
        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((activeIndex - 1 + photos.length) % photos.length)}
            className="absolute left-3 sm:left-6 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#252D3C] bg-[#11151D] text-[#E8ECF2] hover:border-[#2E8BFF] transition-colors"
            aria-label="Previous photograph"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <div className="max-h-full max-w-5xl w-full flex items-center justify-center">
          <SafeImage
            src={photo.url}
            alt={photo.altText || photo.caption || 'Gallery photograph'}
            loading="eager"
            className={`max-h-[70vh] w-auto max-w-full object-contain rounded-lg border border-[#252D3C] bg-[#07090D] ${
              orientation === 'portrait' ? 'shadow-2xl' : ''
            }`}
          />
        </div>

        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((activeIndex + 1) % photos.length)}
            className="absolute right-3 sm:right-6 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#252D3C] bg-[#11151D] text-[#E8ECF2] hover:border-[#2E8BFF] transition-colors"
            aria-label="Next photograph"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="border-t border-[#252D3C]/80 px-4 sm:px-6 py-4 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#E8ECF2] max-w-3xl leading-relaxed">
            {photo.caption || photo.altText || 'Untitled photograph'}
          </p>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {captionText.length >= 2 && (
              <button
                type="button"
                data-testid="lightbox-narrate-btn"
                onClick={() => void narration.narrate(photoNarrationKey, captionText)}
                aria-pressed={isPlaying || isLoading}
                className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isPlaying
                    ? 'border-[#22D3EE]/70 bg-[#22D3EE]/18 text-[#67E8F9]'
                    : isLoading
                      ? 'border-[#2E8BFF]/60 bg-[#2E8BFF]/15 text-[#93C5FD]'
                      : 'border-[#252D3C] bg-[#11151D] text-[#E8ECF2] hover:border-[#2E8BFF]/70 hover:text-white'
                }`}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Preparing Audio...
                  </>
                ) : isPlaying ? (
                  <>
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    Stop Narration
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5 text-[#52A0FF]" aria-hidden="true" />
                    {isError ? 'Retry Narration' : 'Narrate Caption'}
                  </>
                )}
              </button>
            )}
            <span className="text-[11px] text-[#7E8DA3] whitespace-nowrap shrink-0 hidden lg:inline">
              Arrow keys to navigate · Esc to close
            </span>
          </div>
        </div>
        {isError && narration.errorMessage && (
          <div
            role="alert"
            data-testid="lightbox-narration-error"
            className="inline-flex items-center gap-2 rounded-md border border-rose-500/40 bg-rose-500/12 px-3 py-1.5 text-xs text-rose-200"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{narration.errorMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
};
