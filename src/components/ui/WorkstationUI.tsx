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
    className={`rounded-md border border-[#D9D9D2] ${
      elevated ? 'bg-[#EAE9E3]/60' : 'bg-[#FFFFFF]'
    } ${className}`}
  >
    {children}
  </div>
);

export type StatusTone = 'info' | 'cyan' | 'success' | 'warning' | 'error' | 'neutral';

const TONE_MAP: Record<StatusTone, string> = {
  info: 'border-[#315BEA]/25 bg-[#EBF0FD] text-[#315BEA]',
  cyan: 'border-[#315BEA]/25 bg-[#EBF0FD] text-[#315BEA]',
  success: 'border-[#25845A]/30 bg-[#EDF7F2] text-[#25845A]',
  warning: 'border-[#E59A42]/35 bg-[#FDF6EC] text-[#9A5B13]',
  error: 'border-[#C84C45]/30 bg-[#FBEFEE] text-[#C84C45]',
  neutral: 'border-[#D9D9D2] bg-[#EAE9E3]/70 text-[#68717D]',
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
    className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium tabular-nums ${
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
  <div className={`flex flex-wrap items-baseline justify-between gap-3 ${className}`}>
    <div className="min-w-0">
      <h2 className="text-sm font-semibold tracking-tight text-[#202A35]">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-0.5 text-xs leading-relaxed text-[#68717D]">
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
  blue: 'text-[#315BEA]',
  cyan: 'text-[#202A35]',
  teal: 'text-[#25845A]',
  success: 'text-[#25845A]',
  warning: 'text-[#9A5B13]',
  error: 'text-[#C84C45]',
};

export const MetricTile: React.FC<MetricTileProps> = ({
  label,
  value,
  sublabel,
  accent = 'blue',
  className = '',
}) => (
  <div
    className={`rounded-md border border-[#D9D9D2] bg-[#FFFFFF] px-4 py-3.5 transition-colors duration-150 hover:border-[#BFC0B8] ${className}`}
  >
    <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#68717D]">
      {label}
    </div>
    <div
      className={`mt-1 text-xl font-semibold tracking-tight tabular-nums ${VALUE_COLOR[accent]}`}
    >
      {value}
    </div>
    {sublabel && (
      <div className="mt-1 truncate text-xs text-[#68717D]">{sublabel}</div>
    )}
  </div>
);
