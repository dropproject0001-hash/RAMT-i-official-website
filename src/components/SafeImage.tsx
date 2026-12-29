import React, { useEffect, useState } from 'react';
import { Layers } from 'lucide-react';
import { safeUrl } from '../lib/types';
import { fetchStorageBlob } from '../lib/mediaUtils';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  fallbackLabel?: string;
  loading?: 'lazy' | 'eager';
  onLoad?: React.ReactEventHandler<HTMLImageElement>;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  style,
  fallbackLabel,
  loading = 'lazy',
  onLoad,
}) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [resolvedBlobUrl, setResolvedBlobUrl] = useState<string | null>(null);
  const isStoragePointer = Boolean(src && src.startsWith('storage://'));

  useEffect(() => {
    if (!isStoragePointer || !src) {
      setResolvedBlobUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    const path = src.slice('storage://'.length);
    setFailedSrc(null);
    fetchStorageBlob(path)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setResolvedBlobUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailedSrc(src);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isStoragePointer, src]);

  const validSrc = isStoragePointer ? resolvedBlobUrl || '' : safeUrl(src);
  const failed = Boolean(src && failedSrc === src) || Boolean(validSrc && failedSrc === validSrc);

  if (!validSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#11151D] carbon-weave text-[#93A0B4] ${className}`}
        style={style}
        aria-label={alt}
      >
        <Layers className="h-6 w-6 text-[#3A465C] mb-2" />
        {fallbackLabel && (
          <span className="font-display text-xs tracking-wide text-[#93A0B4] px-3 text-center truncate max-w-full">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={validSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onLoad={onLoad}
      onError={() => setFailedSrc(isStoragePointer ? src || validSrc : validSrc)}
      className={className}
      style={style}
    />
  );
};

interface ProjectEmblemProps {
  logoUrl?: string;
  title: string;
  size?: 'sm' | 'md' | 'lg';
}

export const ProjectEmblem: React.FC<ProjectEmblemProps> = ({ logoUrl, title, size = 'md' }) => {
  const [failed, setFailed] = useState(false);
  const valid = safeUrl(logoUrl);
  const dims =
    size === 'sm' ? 'h-9 w-9 rounded-lg' : size === 'lg' ? 'h-16 w-16 rounded-xl' : 'h-12 w-12 rounded-lg';

  if (valid && !failed) {
    return (
      <img
        src={valid}
        alt={`${title} emblem`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className={`${dims} object-cover border border-[#252D3C] bg-[#07090D] shrink-0`}
      />
    );
  }

  const initials = title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`${dims} flex items-center justify-center border border-[#2C3648] bg-gradient-to-br from-[#1C2330] to-[#0B0E14] font-display font-semibold text-[#E8ECF2] shrink-0 tracking-tight ${
        size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-xl' : 'text-sm'
      }`}
      aria-label={`${title} monogram`}
    >
      {initials || 'IH'}
    </div>
  );
};
