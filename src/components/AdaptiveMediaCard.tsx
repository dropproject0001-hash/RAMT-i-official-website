import React, { useState } from 'react';
import type { PhotoRecord } from '../lib/types';
import {
  classifyMediaCategory,
  classifyMediaOrientation,
  type MediaOrientation,
} from '../lib/hubUtils';
import { SafeImage } from './SafeImage';

interface AdaptiveMediaCardProps {
  photo: PhotoRecord;
  fallbackLabel?: string;
  onClick: () => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  desktop: 'Desktop UI',
  mobile: 'Mobile UI',
  hardware: 'Hardware',
  video: 'Video',
};

export const AdaptiveMediaCard: React.FC<AdaptiveMediaCardProps> = ({
  photo,
  fallbackLabel,
  onClick,
}) => {
  const [detectedOrientation, setDetectedOrientation] = useState<MediaOrientation | null>(null);
  const [detectedDims, setDetectedDims] = useState<{ w: number; h: number } | null>(null);

  const initialOrientation = classifyMediaOrientation(photo);
  const orientation = detectedOrientation || initialOrientation;
  const mediaKind = classifyMediaCategory({
    ...photo,
    width: photo.width || detectedDims?.w,
    height: photo.height || detectedDims?.h,
  });

  const isPortrait = orientation === 'portrait';
  const isSquare = orientation === 'square';
  const pixelWidth = photo.width || detectedDims?.w;
  const pixelHeight = photo.height || detectedDims?.h;
  const isUltrawide = Boolean(pixelWidth && pixelHeight && pixelWidth / pixelHeight >= 2.05);

  const handleImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (!img.naturalWidth || !img.naturalHeight) return;
    setDetectedDims({ w: img.naturalWidth, h: img.naturalHeight });
    const ratio = img.naturalWidth / img.naturalHeight;
    if (ratio < 0.85) setDetectedOrientation('portrait');
    else if (ratio > 1.18) setDetectedOrientation('landscape');
    else setDetectedOrientation('square');
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex flex-col overflow-hidden rounded-xl border border-[#252D3C] bg-[#11151D] text-left transition-colors hover:border-[#2E8BFF]/60 h-full ${
        isPortrait ? 'sm:row-span-1' : ''
      }`}
    >
      <div
        className={`relative w-full overflow-hidden border-b border-[#1E2533] flex items-center justify-center ${
          isPortrait
            ? 'aspect-[4/5] bg-gradient-to-b from-[#0A0E16] via-[#07090D] to-[#0D121B] p-4 sm:p-5'
            : isSquare
              ? 'aspect-square bg-[#07090D] p-6'
              : 'aspect-[16/10] bg-[#07090D]'
        }`}
      >
        {isPortrait ? (
          <div className="h-full max-w-full aspect-[9/20] overflow-hidden rounded-lg border border-[#2D384B] bg-[#05070A] shadow-lg transition-transform duration-300 group-hover:scale-[1.02]">
            <SafeImage
              src={photo.thumbnailUrl || photo.url}
              alt={photo.altText || photo.caption || fallbackLabel || 'Gallery photograph'}
              onLoad={handleImgLoad}
              className="h-full w-full object-contain"
            />
          </div>
        ) : isSquare ? (
          <SafeImage
            src={photo.thumbnailUrl || photo.url}
            alt={photo.altText || photo.caption || fallbackLabel || 'Gallery emblem'}
            onLoad={handleImgLoad}
            className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <SafeImage
            src={photo.thumbnailUrl || photo.url}
            alt={photo.altText || photo.caption || fallbackLabel || 'Gallery photograph'}
            onLoad={handleImgLoad}
            className={
              isUltrawide
                ? 'h-full w-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.02]'
                : 'h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]'
            }
          />
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-4 gap-2">
        <p className="text-xs text-[#C2CBD8] leading-relaxed line-clamp-2">
          {photo.caption || photo.altText || 'View full resolution'}
        </p>
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#7E8DA3]">
          <span>
            {CATEGORY_LABELS[mediaKind] || 'Media'}
            <span className="mx-1.5 text-[#3F4D63]" aria-hidden="true">·</span>
            <span className="capitalize">{orientation}</span>
          </span>
          {pixelWidth && pixelHeight && (
            <span className="font-mono-nums">
              {pixelWidth}×{pixelHeight}
            </span>
          )}
        </div>
      </div>
    </button>
  );
};
