import React from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { motion } from 'framer-motion';
import { Cpu, Monitor, Network, Server, XCircle } from 'lucide-react';
import type { NodeStatus, NodeType } from '../../types/network';

export interface DeviceNodeData extends Record<string, unknown> {
  label: string;
  deviceType: NodeType;
  status: NodeStatus;
  ip?: string;
  visualState?:
    | 'idle'
    | 'current'
    | 'visited'
    | 'frontier'
    | 'path'
    | 'source'
    | 'destination'
    | 'isolated'
    | 'disconnected'
    | 'failed';
  tentativeDistance?: number;
  isSource?: boolean;
  isDestination?: boolean;
  hasPacket?: boolean;
  selected?: boolean;
}

const iconMap: Record<
  NodeType,
  React.ComponentType<{ className?: string; strokeWidth?: number }>
> = {
  computer: Monitor,
  router: Network,
  server: Server,
  node: Cpu,
};

const deviceTypeLabel: Record<NodeType, string> = {
  computer: 'Host',
  router: 'Router',
  server: 'Server',
  node: 'Node',
};

export const DeviceNode: React.FC<NodeProps> = React.memo(({ data, selected }) => {
  const d = data as DeviceNodeData;
  const Icon = iconMap[d.deviceType] ?? Cpu;
  const isFailed = d.status === 'failed' || d.visualState === 'failed';

  let surfaceClass =
    'border-[#D1D5DB] bg-[#FFFFFF]';
  let iconClass = 'border-[#E5E7EB] bg-[#F5F6F8] text-[#667085]';
  let statusDot = isFailed ? 'bg-[#DC2626]' : 'bg-[#16A34A]';

  if (isFailed) {
    surfaceClass = 'border-[#DC2626] bg-[#FEF2F2]';
    iconClass = 'border-[#DC2626]/25 bg-[#FFFFFF] text-[#DC2626]';
  } else if (d.visualState === 'isolated') {
    surfaceClass = 'border-[#D97706] bg-[#FFFBEB] ring-2 ring-[#D97706]/25';
    iconClass = 'border-[#D97706]/30 bg-[#FFFFFF] text-[#B45309]';
    statusDot = 'bg-[#D97706]';
  } else if (d.visualState === 'disconnected') {
    surfaceClass = 'border-[#DC2626] bg-[#FEF2F2] ring-2 ring-[#DC2626]/20';
    iconClass = 'border-[#DC2626]/25 bg-[#FFFFFF] text-[#DC2626]';
    statusDot = 'bg-[#DC2626]';
  } else if (d.visualState === 'current') {
    surfaceClass = 'border-[#D97706] bg-[#FFFBEB] ring-2 ring-[#D97706]/20';
    iconClass = 'border-[#D97706]/30 bg-[#FFFFFF] text-[#B45309]';
    statusDot = 'bg-[#D97706]';
  } else if (d.visualState === 'path') {
    surfaceClass = 'border-[#4F46E5] bg-[#EEF2FF] ring-1 ring-[#4F46E5]/20';
    iconClass = 'border-[#4F46E5]/25 bg-[#FFFFFF] text-[#4F46E5]';
    statusDot = 'bg-[#4F46E5]';
  } else if (d.visualState === 'visited') {
    surfaceClass = 'border-[#16A34A]/60 bg-[#F0FDF4]';
    iconClass = 'border-[#16A34A]/25 bg-[#FFFFFF] text-[#15803D]';
    statusDot = 'bg-[#16A34A]';
  } else if (d.visualState === 'frontier') {
    surfaceClass = 'border-[#4F46E5]/45 bg-[#F8FAFF]';
    iconClass = 'border-[#4F46E5]/20 bg-[#EEF2FF] text-[#4F46E5]';
    statusDot = 'bg-[#4F46E5]';
  } else if (selected) {
    surfaceClass = 'border-[#4F46E5] bg-[#FFFFFF] ring-2 ring-[#4F46E5]/20';
    iconClass = 'border-[#4F46E5]/25 bg-[#EEF2FF] text-[#4F46E5]';
    statusDot = 'bg-[#4F46E5]';
  }

  return (
    <div
      title={`${d.label} · ${deviceTypeLabel[d.deviceType]}${d.ip ? ` · ${d.ip}` : ''} · ${isFailed ? 'Failed' : 'Active'}`}
      className={`relative min-w-[154px] rounded-xl border px-3 py-2.5 transition-colors duration-150 ${surfaceClass}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-[#FFFFFF] !bg-[#4F46E5]"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-[#FFFFFF] !bg-[#16A34A]"
      />

      {/* Header Row */}
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px]">
        <div className="flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} />
          <span className="font-medium tracking-wide text-[#667085]">
            {deviceTypeLabel[d.deviceType].toUpperCase()}
          </span>
        </div>

        <div className="flex items-center gap-1 font-mono font-medium">
          {d.isSource && (
            <span className="rounded border border-[#4F46E5]/20 bg-[#EEF2FF] px-1 text-[#4338CA]">
              SRC
            </span>
          )}
          {d.isDestination && (
            <span className="rounded border border-[#16A34A]/25 bg-[#F0FDF4] px-1 text-[#15803D]">
              DST
            </span>
          )}
          {d.visualState === 'isolated' && !isFailed && (
            <span className="rounded border border-[#D97706]/30 bg-[#FFFBEB] px-1 text-[#B45309]">
              ISOLATED
            </span>
          )}
          {d.visualState === 'disconnected' && !isFailed && (
            <span className="rounded border border-[#DC2626]/25 bg-[#FEF2F2] px-1 text-[#B91C1C]">
              SPLIT
            </span>
          )}
          {isFailed && (
            <span className="inline-flex items-center gap-0.5 rounded border border-[#DC2626]/25 bg-[#FEF2F2] px-1 text-[#B91C1C]">
              <XCircle className="h-2.5 w-2.5" strokeWidth={1.5} />
              DOWN
            </span>
          )}
        </div>
      </div>

      {/* Identity Row */}
      <div className="flex items-center gap-2">
        <div
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${iconClass}`}
        >
          <Icon className="h-4 w-4" strokeWidth={1.5} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-medium text-[#252B36]">
            {d.label}
          </div>
          <div
            className={`truncate text-[10.5px] text-[#667085] ${
              d.ip ? 'font-mono' : ''
            }`}
          >
            {d.ip ?? deviceTypeLabel[d.deviceType]}
          </div>
        </div>
      </div>

      {/* Live Tentative Distance */}
      {d.tentativeDistance !== undefined && (
        <div className="mt-1.5 flex items-center justify-between border-t border-[#E5E7EB] pt-1 text-[10.5px] tabular-nums">
          <span className="text-[#667085]">dist</span>
          <span
            className={`font-mono ${
              Number.isFinite(d.tentativeDistance)
                ? 'font-semibold text-[#4F46E5]'
                : 'text-[#667085]'
            }`}
          >
            {Number.isFinite(d.tentativeDistance) ? d.tentativeDistance : '∞'}
          </span>
        </div>
      )}

      {/* Packet Indicator */}
      {d.hasPacket && (
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="absolute -right-2 -top-2 flex items-center justify-center rounded-md border border-[#FFFFFF] bg-[#4F46E5] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white"
        >
          PKT
        </motion.div>
      )}
    </div>
  );
});
DeviceNode.displayName = 'DeviceNode';
