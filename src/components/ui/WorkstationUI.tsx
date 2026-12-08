import React from 'react';

export interface SurfacePanelProps {
  children: React.ReactNode;
  className?: string;
  elevated?: boolean;
}

export const SurfacePanel: React.FC<SurfacePanelProps> = ({
  children,
  className = '',
  elevated = false,
}) => (
  <div
    className={`rounded-xl border border-[#E5E7EB] ${
      elevated ? 'bg-[#F5F6F8]' : 'bg-[#FFFFFF]'
    } ${className}`}
  >
    {children}
  </div>
);

export type StatusTone = 'info' | 'cyan' | 'success' | 'warning' | 'error' | 'neutral';

const TONE_MAP: Record<StatusTone, string> = {
  info: 'border-[#4F46E5]/20 bg-[#EEF2FF] text-[#4338CA]',
  cyan: 'border-[#4F46E5]/20 bg-[#EEF2FF] text-[#4F46E5]',
  success: 'border-[#16A34A]/25 bg-[#F0FDF4] text-[#15803D]',
  warning: 'border-[#D97706]/25 bg-[#FFFBEB] text-[#B45309]',
  error: 'border-[#DC2626]/25 bg-[#FEF2F2] text-[#B91C1C]',
  neutral: 'border-[#E5E7EB] bg-[#F5F6F8] text-[#667085]',
};

export interface StatusBadgeProps {
  children: React.ReactNode;
  tone?: StatusTone;
  mono?: boolean;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  children,
  tone = 'neutral',
  mono = false,
  className = '',
}) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums ${
      mono ? 'font-mono' : ''
    } ${TONE_MAP[tone]} ${className}`}
  >
    {children}
  </span>
);

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  action,
  className = '',
}) => (
  <div className={`flex flex-wrap items-center justify-between gap-3 ${className}`}>
    <div className="min-w-0">
      <h2 className="text-sm font-semibold leading-snug text-[#252B36]">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-0.5 text-xs leading-relaxed text-[#667085]">
          {subtitle}
        </p>
      )}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export interface MetricTileProps {
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: 'blue' | 'cyan' | 'teal' | 'success' | 'warning' | 'error';
  className?: string;
}

const VALUE_COLOR: Record<NonNullable<MetricTileProps['accent']>, string> = {
  blue: 'text-[#4F46E5]',
  cyan: 'text-[#252B36]',
  teal: 'text-[#16A34A]',
  success: 'text-[#16A34A]',
  warning: 'text-[#D97706]',
  error: 'text-[#DC2626]',
};

export const MetricTile: React.FC<MetricTileProps> = ({
  label,
  value,
  sublabel,
  accent = 'blue',
  className = '',
}) => (
  <div
    className={`rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4 transition-colors duration-150 hover:border-[#D1D5DB] ${className}`}
  >
    <div className="text-xs font-medium text-[#667085]">{label}</div>
    <div
      className={`mt-1.5 text-2xl font-semibold tracking-tight tabular-nums ${VALUE_COLOR[accent]}`}
    >
      {value}
    </div>
    {sublabel && (
      <div className="mt-1 truncate text-xs text-[#667085]">{sublabel}</div>
    )}
  </div>
);
