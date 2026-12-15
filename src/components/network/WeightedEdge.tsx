import React from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getStraightPath,
  type EdgeProps,
} from '@xyflow/react';
import type { EdgeStatus } from '../../types/network';

export interface WeightedEdgeData extends Record<string, unknown> {
  weight: number;
  latency?: number;
  bandwidth?: number;
  status: EdgeStatus;
  directed?: boolean;
  showWeight?: boolean;
  visualState?: 'idle' | 'exploring' | 'path' | 'failed' | 'disabled' | 'alt';
  altColor?: string;
}

export const WeightedEdge: React.FC<EdgeProps> = React.memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
  selected,
  markerEnd,
}) => {
  const d = (data ?? { weight: 1, status: 'active' }) as WeightedEdgeData;
  const [edgePath, labelX, labelY] = getStraightPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
  });

  const isFailed = d.status === 'failed' || d.visualState === 'failed';
  const isDisabled = d.status === 'disabled' || d.visualState === 'disabled';

  let stroke = '#8A929D';
  let strokeWidth = 1.75;
  let strokeDasharray: string | undefined;

  if (isFailed) {
    stroke = '#C84C45';
    strokeWidth = 2;
    strokeDasharray = '6 4';
  } else if (isDisabled) {
    stroke = '#D9D9D2';
    strokeWidth = 1.5;
    strokeDasharray = '3 4';
  } else if (d.visualState === 'path') {
    stroke = '#315BEA';
    strokeWidth = 3;
  } else if (d.visualState === 'alt' && d.altColor) {
    stroke = d.altColor;
    strokeWidth = 2.75;
  } else if (d.visualState === 'exploring') {
    stroke = '#E59A42';
    strokeWidth = 2.75;
  } else if (selected) {
    stroke = '#315BEA';
    strokeWidth = 2.5;
  }

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke,
          strokeWidth,
          strokeDasharray,
          transition:
            'stroke 160ms cubic-bezier(0.22, 1, 0.36, 1), stroke-width 160ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
      {d.showWeight !== false && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'none',
            }}
            className={`nodrag nopan rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums transition-colors duration-150 ${
              isFailed
                ? 'border-[#C84C45]/40 bg-[#FBEFEE] text-[#C84C45] line-through'
                : isDisabled
                  ? 'border-[#D9D9D2] bg-[#EAE9E3] text-[#68717D]'
                  : d.visualState === 'path'
                    ? 'border-[#315BEA] bg-[#EBF0FD] text-[#315BEA]'
                    : d.visualState === 'exploring'
                      ? 'border-[#E59A42] bg-[#FDF6EC] text-[#9A5B13]'
                      : selected
                        ? 'border-[#315BEA] bg-[#EBF0FD] text-[#315BEA]'
                        : 'border-[#D9D9D2] bg-[#FFFFFF] text-[#202A35]'
            }`}
          >
            {d.weight}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});
WeightedEdge.displayName = 'WeightedEdge';
