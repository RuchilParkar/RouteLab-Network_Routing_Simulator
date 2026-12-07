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
    'border-[#D9DEE7] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(15,23,42,0.04)]';
  let iconClass = 'border-[#E8EBF0] bg-[#F7F8FA] text-[#64748B]';
  let statusDot = isFailed ? 'bg-[#DC626B]' : 'bg-[#16A085]';

  if (isFailed) {
    surfaceClass = 'border-[#DC626B] bg-[#FEF4F5]';
    iconClass = 'border-[#DC626B]/30 bg-[#FFFFFF] text-[#DC626B]';
  } else if (d.visualState === 'current') {
    surfaceClass = 'border-[#D99A35] bg-[#FFFDF7] ring-2 ring-[#D99A35]/20';
    iconClass = 'border-[#D99A35]/35 bg-[#FEF8EC] text-[#B47814]';
    statusDot = 'bg-[#D99A35]';
  } else if (d.visualState === 'path') {
    surfaceClass = 'border-[#456FE8] bg-[#EDF2FF] ring-1 ring-[#456FE8]/25';
    iconClass = 'border-[#456FE8]/30 bg-[#FFFFFF] text-[#456FE8]';
    statusDot = 'bg-[#456FE8]';
  } else if (d.visualState === 'visited') {
    surfaceClass = 'border-[#16A085]/70 bg-[#F2FBF9]';
    iconClass = 'border-[#16A085]/30 bg-[#FFFFFF] text-[#16A085]';
    statusDot = 'bg-[#16A085]';
  } else if (d.visualState === 'frontier') {
    surfaceClass = 'border-[#456FE8]/55 bg-[#F8FAFF]';
    iconClass = 'border-[#456FE8]/25 bg-[#EDF2FF] text-[#456FE8]';
    statusDot = 'bg-[#456FE8]';
  } else if (selected) {
    surfaceClass = 'border-[#456FE8] bg-[#FFFFFF] ring-2 ring-[#456FE8]/20';
    iconClass = 'border-[#456FE8]/30 bg-[#EDF2FF] text-[#456FE8]';
    statusDot = 'bg-[#456FE8]';
  }

  return (
    <div
      title={`${d.label} · ${deviceTypeLabel[d.deviceType]}${d.ip ? ` · ${d.ip}` : ''} · ${isFailed ? 'Failed' : 'Active'}`}
      className={`relative min-w-[152px] rounded-lg border px-2.5 py-2 transition-colors duration-150 ${surfaceClass}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-[#FFFFFF] !bg-[#456FE8]"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-[#FFFFFF] !bg-[#16A085]"
      />

      {/* Micro Header Bar */}
      <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[10px]">
        <div className="flex items-center gap-1">
          <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} />
          <span className="text-[#64748B]">
            {deviceTypeLabel[d.deviceType].toUpperCase()}
          </span>
        </div>

        <div className="flex items-center gap-1 font-medium">
          {d.isSource && (
            <span className="rounded border border-[#456FE8]/25 bg-[#EDF2FF] px-1 text-[#456FE8]">
              SRC
            </span>
          )}
          {d.isDestination && (
            <span className="rounded border border-[#16A085]/25 bg-[#ECFDF8] px-1 text-[#117A65]">
              DST
            </span>
          )}
          {isFailed && (
            <span className="inline-flex items-center gap-0.5 rounded border border-[#DC626B]/30 bg-[#FEF2F3] px-1 text-[#BE3B46]">
              <XCircle className="h-2.5 w-2.5" strokeWidth={1.75} />
              DOWN
            </span>
          )}
        </div>
      </div>

      {/* Identity Row */}
      <div className="flex items-center gap-2">
        <div
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${iconClass}`}
        >
          <Icon className="h-4 w-4" strokeWidth={1.5} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-medium text-[#252B36]">
            {d.label}
          </div>
          <div className="truncate font-mono text-[10.5px] text-[#64748B]">
            {d.ip ?? deviceTypeLabel[d.deviceType]}
          </div>
        </div>
      </div>

      {/* Live Tentative Distance */}
      {d.tentativeDistance !== undefined && (
        <div className="mt-1.5 flex items-center justify-between border-t border-[#E8EBF0] pt-1 font-mono text-[10.5px] tabular-nums">
          <span className="text-[#64748B]">dist</span>
          <span
            className={
              Number.isFinite(d.tentativeDistance)
                ? 'font-semibold text-[#456FE8]'
                : 'text-[#94A3B8]'
            }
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
          className="absolute -right-2 -top-2 flex items-center justify-center rounded-md border border-[#FFFFFF] bg-[#456FE8] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white shadow-sm"
        >
          PKT
        </motion.div>
      )}
    </div>
  );
});
DeviceNode.displayName = 'DeviceNode';
