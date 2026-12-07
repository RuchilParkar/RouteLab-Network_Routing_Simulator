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
    className={`rounded-lg border border-[#E8EBF0] ${
      elevated ? 'bg-[#F1F3F6]' : 'bg-[#FFFFFF]'
    } ${className}`}
  >
    {children}
  </div>
);

export type StatusTone = 'info' | 'cyan' | 'success' | 'warning' | 'error' | 'neutral';

const TONE_MAP: Record<StatusTone, string> = {
  info: 'border-[#456FE8]/25 bg-[#EDF2FF] text-[#355DD0]',
  cyan: 'border-[#456FE8]/25 bg-[#EDF2FF] text-[#456FE8]',
  success: 'border-[#16A085]/30 bg-[#ECFDF8] text-[#117A65]',
  warning: 'border-[#D99A35]/35 bg-[#FEF8EC] text-[#A46B13]',
  error: 'border-[#DC626B]/30 bg-[#FEF2F3] text-[#BE3B46]',
  neutral: 'border-[#E8EBF0] bg-[#F1F3F6] text-[#64748B]',
};

export interface StatusBadgeProps {
  children: React.ReactNode;
  tone?: StatusTone;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  children,
  tone = 'neutral',
  className = '',
}) => (
  <span
    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${TONE_MAP[tone]} ${className}`}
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
      <h2 className="text-sm font-semibold text-[#252B36]">{title}</h2>
      {subtitle && <p className="mt-0.5 text-xs text-[#64748B]">{subtitle}</p>}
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
  blue: 'text-[#456FE8]',
  cyan: 'text-[#252B36]',
  teal: 'text-[#16A085]',
  success: 'text-[#16A085]',
  warning: 'text-[#D99A35]',
  error: 'text-[#DC626B]',
};

export const MetricTile: React.FC<MetricTileProps> = ({
  label,
  value,
  sublabel,
  accent = 'blue',
  className = '',
}) => (
  <div
    className={`rounded-lg border border-[#E8EBF0] bg-[#FFFFFF] p-3.5 transition-colors hover:border-[#D9DEE7] ${className}`}
  >
    <div className="text-xs text-[#64748B]">{label}</div>
    <div
      className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${VALUE_COLOR[accent]}`}
    >
      {value}
    </div>
    {sublabel && <div className="mt-1 text-[11px] text-[#94A3B8]">{sublabel}</div>}
  </div>
);
