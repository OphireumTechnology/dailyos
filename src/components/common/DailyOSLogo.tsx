import React from 'react';

interface DailyOSLogoProps {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Original geometric DailyOS SVG brand mark combining a precision squircle frame,
 * interlocking "D" vault/calendar geometry, upward financial trajectory, and task check anchor.
 */
export const DailyOSLogo: React.FC<DailyOSLogoProps> = ({
  compact = false,
  size = 'md',
  className = '',
}) => {
  const dims = size === 'lg' ? 36 : size === 'sm' ? 26 : 30;
  const textSize = size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-[15px]' : 'text-[17px]';

  return (
    <div
      className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 group ${className}`}
    >
      <svg
        width={dims}
        height={dims}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 transition-transform duration-200 group-hover:scale-[1.03]"
      >
        <defs>
          <linearGradient id="dailyos_chassis" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id="dailyos_arc" x1="18" y1="14" x2="48" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
          <linearGradient id="dailyos_trend" x1="20" y1="44" x2="46" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>

        {/* Precision squircle chassis with hairline rim */}
        <rect width="64" height="64" rx="15" fill="url(#dailyos_chassis)" />
        <rect
          x="1"
          y="1"
          width="62"
          height="62"
          rx="14"
          stroke="rgba(148,163,184,0.22)"
          strokeWidth="1.5"
        />

        {/* Subtle structural ledger grid line */}
        <path d="M16 24H48" stroke="rgba(148,163,184,0.14)" strokeWidth="1.5" />

        {/* Architectural "D" vault / schedule contour */}
        <path
          d="M18 16H31.5C41.7173 16 48 22.6 48 32C48 41.4 41.7173 48 31.5 48H18V16Z"
          stroke="url(#dailyos_arc)"
          strokeWidth="4.75"
          strokeLinejoin="round"
        />

        {/* Integrated completion check + upward growth vector */}
        <path
          d="M23.5 34.5L29 40L43.5 23.5"
          stroke="url(#dailyos_trend)"
          strokeWidth="4.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Precision apex node */}
        <circle cx="43.5" cy="23.5" r="2.75" fill="#34D399" />
      </svg>

      {!compact && (
        <span className={`${textSize} font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-none`}>
          Daily<span className="text-[var(--dailyos-accent)] dark:text-blue-400">OS</span>
        </span>
      )}
    </div>
  );
};
