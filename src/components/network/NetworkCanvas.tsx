import React, { useCallback, useEffect, useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  type Connection,
  ConnectionMode,
  Controls,
  type Edge,
  MarkerType,
  MiniMap,
  type Node,
  type OnNodesChange,
  ReactFlow,
  useReactFlow,
} from '@xyflow/react';
import { normalizeDeviceType } from '../../data/deviceTypes';
import type { NetworkEdge, NetworkNode } from '../../types/network';
import { DeviceNode, type DeviceNodeData } from './DeviceNode';
import { WeightedEdge, type WeightedEdgeData } from './WeightedEdge';

export interface NetworkCanvasProps {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  editable?: boolean;
  sourceNodeId?: string;
  destinationNodeId?: string;
  selectedNodeId?: string | null;
  selectedEdgeId?: string | null;
  // Simulation visual state
  currentNodeId?: string;
  visitedNodeIds?: string[];
  frontierNodeIds?: string[];
  isolatedNodeIds?: string[];
  disconnectedNodeIds?: string[];
  nodeDegreesMap?: Record<string, number>;
  highestDegreeNodeIds?: string[];
  degreeSelectedNodeId?: string | null;
  activeEdgeId?: string;
  highlightedPath?: string[];
  highlightedAltColor?: string;
  tentativeDistances?: Record<string, number>;
  packetNodeId?: string | null;
  // View / interaction triggers
  fitViewTrigger?: number;
  showEdgeWeights?: boolean;
  // Callbacks
  onNodeSelect?: (nodeId: string | null) => void;
  onEdgeSelect?: (edgeId: string | null) => void;
  onNodeDragStart?: () => void;
  onNodePositionChange?: (nodeId: string, pos: { x: number; y: number }) => void;
  onConnectNodes?: (source: string, target: string) => void;
  onPaneClick?: () => void;
  showMiniMap?: boolean;
  className?: string;
}

const nodeTypes = {
  device: DeviceNode,
};

const edgeTypes = {
  weighted: WeightedEdge,
};

const FIT_VIEW_OPTIONS = { padding: 0.22, maxZoom: 1.35 } as const;

const FitViewSync: React.FC<{ trigger: number }> = ({ trigger }) => {
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (trigger <= 0) return;
    const frame = window.requestAnimationFrame(() => {
      void fitView({ padding: 0.22, maxZoom: 1.35, duration: 220 });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [trigger, fitView]);
  return null;
};

export const NetworkCanvas: React.FC<NetworkCanvasProps> = React.memo(({
  nodes,
  edges,
  editable = false,
  sourceNodeId,
  destinationNodeId,
  selectedNodeId,
  selectedEdgeId,
  currentNodeId,
  visitedNodeIds = [],
  frontierNodeIds = [],
  isolatedNodeIds = [],
  disconnectedNodeIds = [],
  nodeDegreesMap,
  highestDegreeNodeIds = [],
  degreeSelectedNodeId = null,
  activeEdgeId,
  highlightedPath = [],
  highlightedAltColor,
  tentativeDistances,
  packetNodeId,
  fitViewTrigger = 0,
  showEdgeWeights = true,
  onNodeSelect,
  onEdgeSelect,
  onNodeDragStart,
  onNodePositionChange,
  onConnectNodes,
  onPaneClick,
  showMiniMap = false,
  className = 'h-[480px]',
}) => {
  const pathNodeSet = useMemo(() => new Set(highlightedPath), [highlightedPath]);
  const visitedSet = useMemo(() => new Set(visitedNodeIds), [visitedNodeIds]);
  const frontierSet = useMemo(() => new Set(frontierNodeIds), [frontierNodeIds]);
  const isolatedSet = useMemo(() => new Set(isolatedNodeIds), [isolatedNodeIds]);
  const disconnectedSet = useMemo(
    () => new Set(disconnectedNodeIds),
    [disconnectedNodeIds]
  );
  const highestDegreeSet = useMemo(
    () => new Set(highestDegreeNodeIds),
    [highestDegreeNodeIds]
  );

  // Build set of directed/undirected edge pairs in highlightedPath
  const pathEdgeSet = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < highlightedPath.length - 1; i++) {
      const u = highlightedPath[i];
      const v = highlightedPath[i + 1];
      set.add(`${u}->${v}`);
      set.add(`${v}->${u}`);
    }
    return set;
  }, [highlightedPath]);

  const flowNodes: Node<DeviceNodeData>[] = useMemo(
    () =>
      nodes.map((n) => {
        let visualState: DeviceNodeData['visualState'] = 'idle';
        const isHighestDegree = highestDegreeSet.has(n.id);
        const isDegreeSelected = degreeSelectedNodeId === n.id;

        if (n.status === 'failed') {
          visualState = 'failed';
        } else if (currentNodeId === n.id) {
          visualState = 'current';
        } else if (isolatedSet.has(n.id)) {
          visualState = 'isolated';
        } else if (disconnectedSet.has(n.id)) {
          visualState = 'disconnected';
        } else if (isHighestDegree && !isDegreeSelected) {
          visualState = 'highest-degree';
        } else if (pathNodeSet.has(n.id)) {
          visualState = 'path';
        } else if (visitedSet.has(n.id)) {
          visualState = 'visited';
        } else if (frontierSet.has(n.id)) {
          visualState = 'frontier';
        }

        return {
          id: n.id,
          type: 'device',
          position: n.position,
          selected: selectedNodeId === n.id || isDegreeSelected,
          draggable: editable,
          data: {
            nodeId: n.id,
            label: n.label,
            deviceType: normalizeDeviceType(n.type),
            status: n.status,
            ip: n.metadata?.ip,
            visualState,
            tentativeDistance: tentativeDistances ? tentativeDistances[n.id] : undefined,
            degreeValue: nodeDegreesMap ? nodeDegreesMap[n.id] : undefined,
            isHighestDegree,
            isDegreeSelected,
            isSource: sourceNodeId === n.id,
            isDestination: destinationNodeId === n.id,
            hasPacket: packetNodeId === n.id,
          },
        };
      }),
    [
      nodes,
      currentNodeId,
      isolatedSet,
      disconnectedSet,
      highestDegreeSet,
      degreeSelectedNodeId,
      nodeDegreesMap,
      pathNodeSet,
      visitedSet,
      frontierSet,
      selectedNodeId,
      editable,
      tentativeDistances,
      sourceNodeId,
      destinationNodeId,
      packetNodeId,
    ]
  );

  const flowEdges: Edge<WeightedEdgeData>[] = useMemo(
    () =>
      edges.map((e) => {
        let visualState: WeightedEdgeData['visualState'] = 'idle';
        const onPath =
          pathEdgeSet.has(`${e.source}->${e.target}`) &&
          e.status === 'active';

        if (e.status === 'failed') {
          visualState = 'failed';
        } else if (e.status === 'disabled') {
          visualState = 'disabled';
        } else if (activeEdgeId === e.id) {
          visualState = 'exploring';
        } else if (onPath) {
          visualState = highlightedAltColor ? 'alt' : 'path';
        }

        return {
          id: e.id,
          source: e.source,
          target: e.target,
          type: 'weighted',
          selected: selectedEdgeId === e.id,
          markerEnd: e.directed
            ? {
                type: MarkerType.ArrowClosed,
                color:
                  visualState === 'failed'
                    ? '#C84C45'
                    : visualState === 'path'
                      ? '#315BEA'
                      : visualState === 'exploring'
                        ? '#E59A42'
                        : '#68717D',
              }
            : undefined,
          data: {
            weight: e.weight,
            latency: e.latency,
            bandwidth: e.bandwidth,
            status: e.status,
            directed: e.directed,
            showWeight: showEdgeWeights,
            visualState,
            altColor: highlightedAltColor,
          },
        };
      }),
    [edges, pathEdgeSet, activeEdgeId, highlightedAltColor, selectedEdgeId, showEdgeWeights]
  );

  const handleNodesChange: OnNodesChange<Node<DeviceNodeData>> = useCallback(
    (changes) => {
      if (!editable || !onNodePositionChange) return;
      for (const ch of changes.getByType('position')) {
        if (ch.position) {
          onNodePositionChange(ch.id, ch.position);
        }
      }
    },
    [editable, onNodePositionChange]
  );

  const handleConnect = useCallback(
    (conn: Connection) => {
      if (!editable || !onConnectNodes) return;
      if (conn.source && conn.target) {
        onConnectNodes(conn.source, conn.target);
      }
    },
    [editable, onConnectNodes]
  );

  return (
    <div
      className={`w-full overflow-hidden rounded-md border border-[#D9D9D2] bg-[#F3F2ED] ${className}`}
    >
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={handleNodesChange}
        onNodeDragStart={() => {
          if (editable) onNodeDragStart?.();
        }}
        onConnect={handleConnect}
        onNodeClick={(_, node) => onNodeSelect?.(node.id)}
        onEdgeClick={(_, edge) => onEdgeSelect?.(edge.id)}
        onPaneClick={() => {
          onNodeSelect?.(null);
          onEdgeSelect?.(null);
          onPaneClick?.();
        }}
        nodesConnectable={editable}
        nodesDraggable={editable}
        connectionMode={ConnectionMode.Loose}
        elementsSelectable
        fitView
        fitViewOptions={FIT_VIEW_OPTIONS}
        minZoom={0.35}
        maxZoom={2}
      >
        <FitViewSync trigger={fitViewTrigger} />
        <Background
          variant={BackgroundVariant.Lines}
          gap={28}
          lineWidth={1}
          color="#E4E3DB"
        />
        <Controls showInteractive={false} />
        {showMiniMap && (
          <MiniMap
            className="hidden md:block"
            nodeColor={(n) => {
              const d = n.data as DeviceNodeData;
              if (d?.status === 'failed' || d?.visualState === 'disconnected') return '#C84C45';
              if (d?.visualState === 'isolated' || d?.visualState === 'current') return '#E59A42';
              if (d?.visualState === 'path' || d?.isHighestDegree || d?.isDegreeSelected) return '#315BEA';
              if (d?.visualState === 'visited') return '#25845A';
              return '#BFC0B8';
            }}
            maskColor="rgba(243, 242, 237, 0.72)"
          />
        )}
      </ReactFlow>
    </div>
  );
});
NetworkCanvas.displayName = 'NetworkCanvas';
