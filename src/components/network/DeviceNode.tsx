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

export const DeviceNode: React.FC<NodeProps> = ({ data, selected }) => {
  const d = data as DeviceNodeData;
  const Icon = iconMap[d.deviceType] ?? Cpu;
  const isFailed = d.status === 'failed' || d.visualState === 'failed';

  let surfaceClass = 'border-[#354454] bg-[#171F29]';
  let iconClass = 'bg-[#202B37] text-[#A5B1BE]';

  if (isFailed) {
    surfaceClass = 'border-[#E36F75] bg-[#281A1E]';
    iconClass = 'bg-[#E36F75]/15 text-[#E36F75]';
  } else if (d.visualState === 'current') {
    surfaceClass = 'border-[#E7AC59] bg-[#27231A]';
    iconClass = 'bg-[#E7AC59]/15 text-[#E7AC59]';
  } else if (d.visualState === 'path') {
    surfaceClass = 'border-[#64A6E8] bg-[#1B2A3A]';
    iconClass = 'bg-[#64A6E8]/20 text-[#64A6E8]';
  } else if (d.visualState === 'visited') {
    surfaceClass = 'border-[#65BB91] bg-[#182824]';
    iconClass = 'bg-[#65BB91]/15 text-[#65BB91]';
  } else if (d.visualState === 'frontier') {
    surfaceClass = 'border-[#39B8A5] bg-[#17282A]';
    iconClass = 'bg-[#39B8A5]/15 text-[#39B8A5]';
  } else if (selected) {
    surfaceClass = 'border-[#64A6E8] bg-[#202B37]';
    iconClass = 'bg-[#64A6E8]/20 text-[#64A6E8]';
  }

  return (
    <div
      title={`${d.label} · ${deviceTypeLabel[d.deviceType]}${d.ip ? ` · ${d.ip}` : ''} · ${isFailed ? 'Failed' : 'Active'}`}
      className={`relative min-w-[144px] rounded-md border px-2.5 py-2 transition-colors duration-150 ${surfaceClass}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-[#10151B] !bg-[#64A6E8]"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-[#10151B] !bg-[#39B8A5]"
      />

      {(d.isSource || d.isDestination || isFailed) && (
        <div className="mb-1.5 flex items-center gap-1 font-mono text-[10px] font-medium">
          {d.isSource && (
            <span className="rounded bg-[#64A6E8]/20 px-1.5 py-0.5 text-[#64A6E8]">
              SRC
            </span>
          )}
          {d.isDestination && (
            <span className="rounded bg-[#39B8A5]/20 px-1.5 py-0.5 text-[#39B8A5]">
              DST
            </span>
          )}
          {isFailed && (
            <span className="inline-flex items-center gap-1 rounded bg-[#E36F75]/20 px-1.5 py-0.5 text-[#E36F75]">
              <XCircle className="h-3 w-3" strokeWidth={1.5} />
              DOWN
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-2">
        <div
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded ${iconClass}`}
        >
          <Icon className="h-4 w-4" strokeWidth={1.5} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-medium text-[#E8EDF3]">
            {d.label}
          </div>
          <div className="truncate font-mono text-[11px] text-[#758496]">
            {d.ip ?? deviceTypeLabel[d.deviceType]}
          </div>
        </div>
      </div>

      {d.tentativeDistance !== undefined && (
        <div className="mt-1.5 flex items-center justify-between border-t border-[#354454] pt-1 font-mono text-[11px] tabular-nums">
          <span className="text-[#758496]">dist</span>
          <span
            className={
              Number.isFinite(d.tentativeDistance)
                ? 'font-medium text-[#64A6E8]'
                : 'text-[#758496]'
            }
          >
            {Number.isFinite(d.tentativeDistance) ? d.tentativeDistance : '∞'}
          </span>
        </div>
      )}

      {d.hasPacket && (
        <motion.div
          initial={{ scale: 0.75, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="absolute -right-2 -top-2 flex items-center justify-center rounded border border-[#10151B] bg-[#39B8A5] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0D1417]"
        >
          PKT
        </motion.div>
      )}
    </div>
  );
};
