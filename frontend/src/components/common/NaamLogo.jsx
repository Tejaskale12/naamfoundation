import React, { useState } from 'react';

const SIZE_MAP = {
  xs: {
    box: 'h-8 w-8',
    title: 'text-sm',
    tagline: 'text-[10px]',
  },
  sm: {
    box: 'h-9 w-9',
    title: 'text-base',
    tagline: 'text-[11px]',
  },
  md: {
    box: 'h-11 w-11',
    title: 'text-lg',
    tagline: 'text-xs',
  },
  lg: {
    box: 'h-14 w-14',
    title: 'text-2xl',
    tagline: 'text-xs',
  },
};

function FallbackEmblem({ variant = 'light', className = 'h-10 w-10' }) {
  const isDark = variant === 'dark';
  const bgFill = isDark ? '#FFFFFF' : '#0E552B';
  const strokeAccent = '#D97706';
  const leafFill = isDark ? '#0E552B' : '#FFFFFF';
  const ringStroke = isDark ? '#D97706' : '#ECFDF3';

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="NAAM Foundation Emblem"
      role="img"
    >
      <rect width="64" height="64" rx="16" fill={bgFill} />
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="12"
        stroke={ringStroke}
        strokeOpacity={isDark ? '0.45' : '0.35'}
        strokeWidth="1.75"
      />
      {/* Warm rising sun arc representing rural empowerment */}
      <path
        d="M18 39C18 31.268 24.268 25 32 25C39.732 25 46 31.268 46 39"
        stroke={strokeAccent}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Stylized sprout / hands helping farmers */}
      <path
        d="M32 46V27"
        stroke={leafFill}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M32 34C27.5 34 23.5 30.8 22 26C26.8 26.2 30.8 29 32 34Z"
        fill={leafFill}
      />
      <path
        d="M32 31C36.5 31 40.5 27.8 42 23C37.2 23.2 33.2 26 32 31Z"
        fill={strokeAccent}
      />
      {/* Protective cradling hands curve at base */}
      <path
        d="M16 44.5C21.2 48.2 26.5 50 32 50C37.5 50 42.8 48.2 48 44.5"
        stroke={leafFill}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function NaamLogo({
  size = 'md',
  variant = 'light', // 'light' | 'dark' | 'print'
  showText = true,
  showTagline = false,
  compact = false,
  className = '',
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const scale = SIZE_MAP[size] || SIZE_MAP.md;

  const isDark = variant === 'dark';
  const titleColor = isDark ? 'text-white' : 'text-naam-green';
  const subTitleColor = isDark ? 'text-emerald-100/80' : 'text-slate-500';
  const badgeBorder = isDark
    ? 'border-white/20 bg-white/95'
    : 'border-naam-border bg-white';

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <div
        className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl ${scale.box} ${
          imgFailed ? '' : `border p-1 shadow-sm ${badgeBorder}`
        }`}
      >
        {!imgFailed ? (
          <img
            src="./assets/naam-logo.png"
            alt="NAAM Foundation Logo"
            className="h-full w-full object-contain"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <FallbackEmblem variant={variant} className="h-full w-full" />
        )}
      </div>

      {showText && !compact && (
        <div className="min-w-0 leading-tight">
          <div className="flex items-center gap-1.5">
            <span
              className={`font-extrabold tracking-tight ${scale.title} ${titleColor}`}
            >
              NAAM Foundation
            </span>
          </div>
          {showTagline ? (
            <p
              className={`mt-0.5 font-medium italic ${scale.tagline} ${subTitleColor}`}
            >
              &ldquo;Helping The Hands That Feed The Nation&rdquo;
            </p>
          ) : (
            <p
              className={`mt-0.5 text-[11px] font-medium tracking-wide uppercase ${subTitleColor}`}
            >
              Kit Distribution System
            </p>
          )}
        </div>
      )}
    </div>
  );
}