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

  let stroke = '#94A3B8';
  let strokeWidth = 1.75;
  let strokeDasharray: string | undefined;

  if (isFailed) {
    stroke = '#DC626B';
    strokeWidth = 2;
    strokeDasharray = '6 4';
  } else if (isDisabled) {
    stroke = '#CBD5E1';
    strokeWidth = 1.5;
    strokeDasharray = '3 4';
  } else if (d.visualState === 'path') {
    stroke = '#456FE8';
    strokeWidth = 3;
  } else if (d.visualState === 'alt' && d.altColor) {
    stroke = d.altColor;
    strokeWidth = 2.75;
  } else if (d.visualState === 'exploring') {
    stroke = '#D99A35';
    strokeWidth = 2.75;
  } else if (selected) {
    stroke = '#456FE8';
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
                ? 'border-[#DC626B]/45 bg-[#FEF2F3] text-[#BE3B46] line-through'
                : isDisabled
                  ? 'border-[#E8EBF0] bg-[#F1F3F6] text-[#94A3B8]'
                  : d.visualState === 'path'
                    ? 'border-[#456FE8] bg-[#EDF2FF] text-[#355DD0]'
                    : d.visualState === 'exploring'
                      ? 'border-[#D99A35] bg-[#FEF8EC] text-[#A46B13]'
                      : selected
                        ? 'border-[#456FE8] bg-[#EDF2FF] text-[#355DD0]'
                        : 'border-[#D9DEE7] bg-[#FFFFFF] text-[#252B36]'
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
