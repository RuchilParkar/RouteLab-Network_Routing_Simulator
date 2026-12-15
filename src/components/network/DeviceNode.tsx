import React from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { motion } from 'framer-motion';
import { XCircle } from 'lucide-react';
import { getDeviceTypeOption, normalizeDeviceType } from '../../data/deviceTypes';
import type { DeviceType, NodeStatus, NodeType } from '../../types/network';

export interface DeviceNodeData extends Record<string, unknown> {
  nodeId?: string;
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
    | 'highest-degree'
    | 'failed';
  tentativeDistance?: number;
  degreeValue?: number;
  isHighestDegree?: boolean;
  isDegreeSelected?: boolean;
  isSource?: boolean;
  isDestination?: boolean;
  hasPacket?: boolean;
  selected?: boolean;
}

const IDLE_ICON_TONE: Record<DeviceType, string> = {
  router: 'border-[#315BEA]/25 bg-[#EBF0FD] text-[#315BEA]',
  switch: 'border-[#D9D9D2] bg-[#EAE9E3] text-[#202A35]',
  server: 'border-[#25845A]/25 bg-[#EDF7F2] text-[#25845A]',
  pc: 'border-[#D9D9D2] bg-[#F3F2ED] text-[#68717D]',
  firewall: 'border-[#E59A42]/35 bg-[#FDF6EC] text-[#9A5B13]',
};

const LEFT_STRIPE_TONE: Record<DeviceType, string> = {
  router: 'border-l-[#315BEA]',
  switch: 'border-l-[#202A35]',
  server: 'border-l-[#25845A]',
  pc: 'border-l-[#8A929D]',
  firewall: 'border-l-[#E59A42]',
};

export const DeviceNode: React.FC<NodeProps> = React.memo(({ id, data, selected }) => {
  const d = data as DeviceNodeData;
  const canonicalType = normalizeDeviceType(d.deviceType);
  const deviceMeta = getDeviceTypeOption(canonicalType);
  const Icon = deviceMeta.icon;
  const displayId = typeof d.nodeId === 'string' && d.nodeId ? d.nodeId : id;
  const isFailed = d.status === 'failed' || d.visualState === 'failed';

  let surfaceClass = `border-[#D9D9D2] bg-[#FFFFFF] border-l-[3px] ${LEFT_STRIPE_TONE[canonicalType]} hover:border-[#BFC0B8]`;
  let iconClass = IDLE_ICON_TONE[canonicalType];
  let statusDot = isFailed ? 'bg-[#C84C45]' : 'bg-[#25845A]';

  if (isFailed) {
    surfaceClass = 'border-[#C84C45] border-l-[3px] border-l-[#C84C45] bg-[#FBEFEE]';
    iconClass = 'border-[#C84C45]/30 bg-[#FFFFFF] text-[#C84C45]';
  } else if (d.visualState === 'isolated') {
    surfaceClass =
      'border-[#E59A42] border-l-[3px] border-l-[#E59A42] bg-[#FDF6EC] ring-2 ring-[#E59A42]/25';
    iconClass = 'border-[#E59A42]/35 bg-[#FFFFFF] text-[#9A5B13]';
    statusDot = 'bg-[#E59A42]';
  } else if (d.visualState === 'disconnected') {
    surfaceClass =
      'border-[#C84C45] border-l-[3px] border-l-[#C84C45] bg-[#FBEFEE] ring-2 ring-[#C84C45]/20';
    iconClass = 'border-[#C84C45]/30 bg-[#FFFFFF] text-[#C84C45]';
    statusDot = 'bg-[#C84C45]';
  } else if (d.visualState === 'current') {
    surfaceClass =
      'border-[#E59A42] border-l-[3px] border-l-[#E59A42] bg-[#FDF6EC] ring-2 ring-[#E59A42]/25';
    iconClass = 'border-[#E59A42]/35 bg-[#FFFFFF] text-[#9A5B13]';
    statusDot = 'bg-[#E59A42]';
  } else if (d.isDegreeSelected || selected) {
    surfaceClass =
      'border-[#315BEA] border-l-[3px] border-l-[#315BEA] bg-[#EBF0FD] ring-2 ring-[#315BEA]/25';
    iconClass = 'border-[#315BEA]/30 bg-[#FFFFFF] text-[#315BEA]';
    statusDot = 'bg-[#315BEA]';
  } else if (d.visualState === 'highest-degree' || d.isHighestDegree) {
    surfaceClass =
      'border-[#315BEA] border-l-[3px] border-l-[#315BEA] bg-[#F6F8FE] ring-2 ring-[#315BEA]/15';
    iconClass = 'border-[#315BEA]/25 bg-[#EBF0FD] text-[#315BEA]';
    statusDot = 'bg-[#315BEA]';
  } else if (d.visualState === 'path') {
    surfaceClass =
      'border-[#315BEA] border-l-[3px] border-l-[#315BEA] bg-[#EBF0FD] ring-1 ring-[#315BEA]/25';
    iconClass = 'border-[#315BEA]/30 bg-[#FFFFFF] text-[#315BEA]';
    statusDot = 'bg-[#315BEA]';
  } else if (d.visualState === 'visited') {
    surfaceClass =
      'border-[#25845A]/75 border-l-[3px] border-l-[#25845A] bg-[#EDF7F2]';
    iconClass = 'border-[#25845A]/30 bg-[#FFFFFF] text-[#25845A]';
    statusDot = 'bg-[#25845A]';
  } else if (d.visualState === 'frontier') {
    surfaceClass =
      'border-[#315BEA]/55 border-l-[3px] border-l-[#315BEA] bg-[#F6F8FE]';
    iconClass = 'border-[#315BEA]/25 bg-[#EBF0FD] text-[#315BEA]';
    statusDot = 'bg-[#315BEA]';
  }

  return (
    <div
      title={`${d.label} (${displayId}) · ${deviceMeta.label}${d.ip ? ` · ${d.ip}` : ''} · ${isFailed ? 'Failed' : 'Active'}`}
      className={`relative min-w-[160px] rounded-md border px-2.5 py-2 transition-colors duration-150 ${surfaceClass}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !rounded-sm !border-[#FFFFFF] !bg-[#315BEA]"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !rounded-sm !border-[#FFFFFF] !bg-[#25845A]"
      />

      {/* Header Row */}
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px]">
        <div className="flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} />
          <span className="font-mono font-medium tracking-[0.04em] text-[#68717D]">
            {deviceMeta.label.toUpperCase()}
          </span>
        </div>

        <div className="flex items-center gap-1 font-mono font-medium">
          {d.isHighestDegree && !isFailed && (
            <span className="rounded border border-[#315BEA]/30 bg-[#EBF0FD] px-1 text-[#315BEA]">
              TOP
            </span>
          )}
          {d.isSource && (
            <span className="rounded border border-[#315BEA]/30 bg-[#EBF0FD] px-1 text-[#315BEA]">
              SRC
            </span>
          )}
          {d.isDestination && (
            <span className="rounded border border-[#25845A]/30 bg-[#EDF7F2] px-1 text-[#25845A]">
              DST
            </span>
          )}
          {d.visualState === 'isolated' && !isFailed && (
            <span className="rounded border border-[#E59A42]/35 bg-[#FDF6EC] px-1 text-[#9A5B13]">
              ISOLATED
            </span>
          )}
          {d.visualState === 'disconnected' && !isFailed && (
            <span className="rounded border border-[#C84C45]/30 bg-[#FBEFEE] px-1 text-[#C84C45]">
              SPLIT
            </span>
          )}
          {isFailed && (
            <span className="inline-flex items-center gap-0.5 rounded border border-[#C84C45]/30 bg-[#FBEFEE] px-1 text-[#C84C45]">
              <XCircle className="h-2.5 w-2.5" strokeWidth={1.5} />
              DOWN
            </span>
          )}
        </div>
      </div>

      {/* Identity Row */}
      <div className="flex items-center gap-2">
        <div
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded border ${iconClass}`}
        >
          <Icon className="h-4 w-4" strokeWidth={1.5} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold text-[#202A35]">
            {d.label}
          </div>
          <div className="truncate font-mono text-[10px] text-[#68717D]">
            {displayId}
            {d.ip ? ` · ${d.ip}` : ''}
          </div>
        </div>
      </div>

      {/* Live Node Degree */}
      {d.degreeValue !== undefined && (
        <div className="mt-1.5 flex items-center justify-between border-t border-[#D9D9D2] pt-1 text-[10.5px] tabular-nums">
          <span className="text-[#68717D]">degree</span>
          <span
            className={`font-mono font-semibold ${
              d.isHighestDegree || d.isDegreeSelected
                ? 'text-[#315BEA]'
                : d.degreeValue === 0
                  ? 'text-[#9A5B13]'
                  : 'text-[#202A35]'
            }`}
          >
            {d.degreeValue}
          </span>
        </div>
      )}

      {/* Live Tentative Distance */}
      {d.tentativeDistance !== undefined && (
        <div className="mt-1.5 flex items-center justify-between border-t border-[#D9D9D2] pt-1 text-[10.5px] tabular-nums">
          <span className="text-[#68717D]">dist</span>
          <span
            className={`font-mono ${
              Number.isFinite(d.tentativeDistance)
                ? 'font-semibold text-[#315BEA]'
                : 'text-[#68717D]'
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
          className="absolute -right-2 -top-2 flex items-center justify-center rounded border border-[#FFFFFF] bg-[#315BEA] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white"
        >
          PKT
        </motion.div>
      )}
    </div>
  );
});
DeviceNode.displayName = 'DeviceNode';
