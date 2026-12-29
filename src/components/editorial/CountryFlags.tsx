import React from 'react';

export const PhilippinesFlagIcon: React.FC<{ className?: string }> = ({
  className = 'h-3.5 w-[22px]',
}) => (
  <svg
    viewBox="0 0 36 20"
    className={`${className} rounded-[2px] shrink-0 shadow-[0_0_0_1px_rgba(17,17,16,0.16)]`}
    role="img"
    aria-label="Philippine national flag"
  >
    <rect width="36" height="10" y="0" fill="#0038A8" />
    <rect width="36" height="10" y="10" fill="#CE1126" />
    <polygon points="0,0 16,10 0,20" fill="#FFFFFF" />
    <circle cx="5.8" cy="10" r="2.2" fill="#FCD116" />
    {/* 8 stylized sun rays */}
    <path
      d="M5.8 6.4V7.5M5.8 12.5V13.6M2.2 10H3.3M8.3 10H9.4M3.3 7.5L4.1 8.3M7.5 11.7L8.3 12.5M3.3 12.5L4.1 11.7M7.5 8.3L8.3 7.5"
      stroke="#FCD116"
      strokeWidth="0.9"
      strokeLinecap="round"
    />
    {/* 3 golden stars */}
    <circle cx="2.1" cy="3.1" r="0.95" fill="#FCD116" />
    <circle cx="2.1" cy="16.9" r="0.95" fill="#FCD116" />
    <circle cx="12.6" cy="10" r="0.95" fill="#FCD116" />
  </svg>
);

export const UsaFlagIcon: React.FC<{ className?: string }> = ({
  className = 'h-3.5 w-[22px]',
}) => (
  <svg
    viewBox="0 0 36 20"
    className={`${className} rounded-[2px] shrink-0 shadow-[0_0_0_1px_rgba(17,17,16,0.16)]`}
    role="img"
    aria-label="United States national flag"
  >
    <rect width="36" height="20" fill="#FFFFFF" />
    {/* 7 red stripes */}
    <rect y="0" width="36" height="1.54" fill="#B22234" />
    <rect y="3.08" width="36" height="1.54" fill="#B22234" />
    <rect y="6.15" width="36" height="1.54" fill="#B22234" />
    <rect y="9.23" width="36" height="1.54" fill="#B22234" />
    <rect y="12.31" width="36" height="1.54" fill="#B22234" />
    <rect y="15.38" width="36" height="1.54" fill="#B22234" />
    <rect y="18.46" width="36" height="1.54" fill="#B22234" />
    {/* Blue canton */}
    <rect width="15" height="10.77" fill="#3C3B6E" />
    {/* Crisp star grid */}
    <g fill="#FFFFFF">
      <circle cx="2.5" cy="2.1" r="0.55" />
      <circle cx="5.5" cy="2.1" r="0.55" />
      <circle cx="8.5" cy="2.1" r="0.55" />
      <circle cx="11.5" cy="2.1" r="0.55" />
      <circle cx="4" cy="4.2" r="0.55" />
      <circle cx="7" cy="4.2" r="0.55" />
      <circle cx="10" cy="4.2" r="0.55" />
      <circle cx="2.5" cy="6.3" r="0.55" />
      <circle cx="5.5" cy="6.3" r="0.55" />
      <circle cx="8.5" cy="6.3" r="0.55" />
      <circle cx="11.5" cy="6.3" r="0.55" />
      <circle cx="4" cy="8.4" r="0.55" />
      <circle cx="7" cy="8.4" r="0.55" />
      <circle cx="10" cy="8.4" r="0.55" />
    </g>
  </svg>
);

export const RamtiDualFlags: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    className={`inline-flex items-center gap-1.5 shrink-0 ${className}`}
    title="Philippines 🇵🇭 · USA 🇺🇸"
    data-testid="ramti-header-flags"
  >
    <PhilippinesFlagIcon />
    <UsaFlagIcon />
  </span>
);
