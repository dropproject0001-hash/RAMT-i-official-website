import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export interface LightboxSlide {
  src: string;
  caption: string;
}

export interface EditorialLightboxAlbum {
  id: string;
  name: string;
  slides: LightboxSlide[];
}

interface EditorialLightboxProps {
  album: EditorialLightboxAlbum | null;
  onClose: () => void;
}

export const EditorialLightbox: React.FC<EditorialLightboxProps> = ({ album, onClose }) => {
  const [slideIndex, setSlideIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setSlideIndex(0);
    setZoomed(false);
  }, [album?.id]);

  useEffect(() => {
    if (!album) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') {
        setSlideIndex((i) => (i + 1) % Math.max(1, album.slides.length));
        setZoomed(false);
      } else if (e.key === 'ArrowLeft') {
        setSlideIndex((i) => (i - 1 + album.slides.length) % Math.max(1, album.slides.length));
        setZoomed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [album, onClose]);

  if (!album || album.slides.length === 0) return null;

  const current = album.slides[slideIndex] || album.slides[0];

  const next = () => {
    setSlideIndex((i) => (i + 1) % album.slides.length);
    setZoomed(false);
  };

  const prev = () => {
    setSlideIndex((i) => (i - 1 + album.slides.length) % album.slides.length);
    setZoomed(false);
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-[#080809] flex flex-col p-5 sm:p-8 text-[#f3f2ee]"
      role="dialog"
      aria-modal="true"
      aria-label={album.name}
      data-testid="editorial-lightbox"
    >
      <div className="max-w-6xl mx-auto w-full flex items-center justify-between gap-4 pb-5">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-medium truncate">{album.name}</h3>
          <p className="text-[12px] font-mono text-white/45 mt-0.5 tabular">
            {slideIndex + 1} / {album.slides.length}
          </p>
        </div>
        <div className="flex items-center gap-6 text-[13px] shrink-0">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className="text-white/75 hover:text-white transition-colors"
          >
            {zoomed ? 'Reset zoom' : 'Zoom'}
          </button>
          <a
            href={current.src}
            download={`RAMTi-${album.id}-${slideIndex + 1}.jpg`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-white/75 hover:text-white transition-colors"
          >
            Download
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lightbox"
            className="inline-flex items-center gap-1 hover:opacity-65 transition-opacity"
          >
            <span>Close</span>
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 max-w-6xl mx-auto w-full relative flex items-center justify-center min-h-0">
        {album.slides.length > 1 && (
          <button
            type="button"
            onClick={prev}
            aria-label="Previous slide"
            className="absolute left-0 sm:left-4 z-10 w-10 h-10 bg-black/60 text-white inline-flex items-center justify-center hover:bg-white hover:text-black transition-colors"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        <div className="w-full h-full flex items-center justify-center overflow-auto px-4">
          <img
            src={current.src}
            alt={current.caption || album.name}
            referrerPolicy="no-referrer"
            className="max-h-[68vh] max-w-full object-contain transition-transform duration-200"
            style={{ transform: zoomed ? 'scale(1.4)' : 'scale(1)' }}
          />
        </div>
        {album.slides.length > 1 && (
          <button
            type="button"
            onClick={next}
            aria-label="Next slide"
            className="absolute right-0 sm:right-4 z-10 w-10 h-10 bg-black/60 text-white inline-flex items-center justify-center hover:bg-white hover:text-black transition-colors"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="max-w-6xl mx-auto w-full pt-5 space-y-4">
        <p className="text-[13px] text-white/75">{current.caption}</p>
        {album.slides.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto">
            {album.slides.map((sl, i) => (
              <button
                key={`${album.id}-${i}`}
                type="button"
                onClick={() => {
                  setSlideIndex(i);
                  setZoomed(false);
                }}
                className={`shrink-0 w-16 h-11 overflow-hidden border transition-opacity ${
                  i === slideIndex
                    ? 'border-white opacity-100'
                    : 'border-white/20 opacity-45 hover:opacity-85'
                }`}
              >
                <img src={sl.src} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
