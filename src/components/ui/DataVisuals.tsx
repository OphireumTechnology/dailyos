import React from 'react';
import { motion } from 'motion/react';

interface CircularProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  label?: string;
  sublabel?: string;
}

/**
 * Precision SVG circular progress indicator for Savings Goals and Project completion.
 */
export const CircularProgressRing: React.FC<CircularProgressRingProps> = ({
  percent,
  size = 76,
  strokeWidth = 6.5,
  color = 'var(--dailyos-accent)',
  label,
  sublabel,
}) => {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-slate-100 dark:stroke-slate-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          stroke={color}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 500ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50 text-xs">
          {label ?? `${Math.round(clamped)}%`}
        </span>
        {sublabel && (
          <span className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5">{sublabel}</span>
        )}
      </div>
    </div>
  );
};

interface ChartTooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

interface FinancialChartTooltipProps {
  active?: boolean;
  payload?: ChartTooltipPayloadItem[];
  label?: string;
  formatValue?: (value: number, name?: string) => string;
}

/**
 * Clean SaaS-grade chart tooltip honoring light/dark surfaces and tabular numerals.
 */
export const FinancialChartTooltip: React.FC<FinancialChartTooltipProps> = ({
  active,
  payload,
  label,
  formatValue,
}) => {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700/90 bg-white/95 dark:bg-[#0E1525]/95 backdrop-blur-xs px-3 py-2.5 shadow-lg text-xs min-w-[148px]">
      {label && (
        <div className="font-medium text-slate-500 dark:text-slate-400 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800">
          {label}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const num = Number(entry.value ?? 0);
          const rendered = formatValue ? formatValue(num, entry.name) : num.toLocaleString();
          return (
            <div key={`${entry.name || idx}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: entry.color || '#2563EB' }}
                />
                {entry.name}
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                {rendered}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Restrained compositor-only route page transition (160ms opacity + 5px translateY).
 */
export const PageTransition: React.FC<{ routeKey: string; children: React.ReactNode }> = ({
  routeKey,
  children,
}) => (
  <motion.div
    key={routeKey}
    initial={{ opacity: 0, y: 5 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
  >
    {children}
  </motion.div>
);
