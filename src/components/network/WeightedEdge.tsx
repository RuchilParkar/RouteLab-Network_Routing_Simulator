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
  visualState?: 'idle' | 'exploring' | 'path' | 'failed' | 'disabled' | 'alt';
  altColor?: string;
}

export const WeightedEdge: React.FC<EdgeProps> = ({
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

  let stroke = '#485A6E';
  let strokeWidth = 2;
  let strokeDasharray: string | undefined;

  if (isFailed) {
    stroke = '#E36F75';
    strokeWidth = 2.25;
    strokeDasharray = '6 4';
  } else if (isDisabled) {
    stroke = '#273544';
    strokeWidth = 1.5;
    strokeDasharray = '3 4';
  } else if (d.visualState === 'path') {
    stroke = '#64A6E8';
    strokeWidth = 3.25;
  } else if (d.visualState === 'alt' && d.altColor) {
    stroke = d.altColor;
    strokeWidth = 3;
  } else if (d.visualState === 'exploring') {
    stroke = '#E7AC59';
    strokeWidth = 3;
  } else if (selected) {
    stroke = '#E8EDF3';
    strokeWidth = 2.75;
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
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'none',
          }}
          className={`nodrag nopan rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums transition-colors duration-150 ${
            isFailed
              ? 'border-[#E36F75] bg-[#281A1E] text-[#E36F75] line-through'
              : isDisabled
                ? 'border-[#354454] bg-[#10151B] text-[#758496]'
                : d.visualState === 'path'
                  ? 'border-[#64A6E8] bg-[#1B2A3A] text-[#E8EDF3]'
                  : d.visualState === 'exploring'
                    ? 'border-[#E7AC59] bg-[#27231A] text-[#E8EDF3]'
                    : selected
                      ? 'border-[#E8EDF3] bg-[#273544] text-[#E8EDF3]'
                      : 'border-[#354454] bg-[#171F29] text-[#A5B1BE]'
          }`}
        >
          {d.weight}
        </div>
      </EdgeLabelRenderer>
    </>
  );
};
