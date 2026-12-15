import { runBFS } from '../algorithms/bfs';
import { buildActiveGraph } from '../algorithms/types';
import { normalizeDeviceType } from '../data/deviceTypes';
import type {
  DeviceType,
  NetworkEdge,
  NetworkNode,
  NodeStatus,
} from '../types/network';

export type HealthSeverity = 'healthy' | 'warning' | 'error';

export interface NodeDegreeEntry {
  nodeId: string;
  label: string;
  deviceType: DeviceType;
  status: NodeStatus;
  /**
   * Total degree along active links between active endpoints:
   * undirected edges add 1 per connected endpoint (2 for a self-loop);
   * directed edges contribute total degree = inDegree + outDegree.
   */
  degree: number;
  inDegree: number;
  outDegree: number;
  isIsolated: boolean;
  isHighest: boolean;
  isLowest: boolean;
}

export interface NodeDegreeAnalysis {
  nodeDegrees: NodeDegreeEntry[];
  highestDegree: number | null;
  lowestDegree: number | null;
  averageDegree: number | null;
  averageDegreeLabel: string;
  highestDegreeNodeIds: string[];
  lowestDegreeNodeIds: string[];
  highestDegreeLabel: string;
  lowestDegreeLabel: string;
  isolatedCount: number;
  hasDirectedEdges: boolean;
}

export interface NetworkHealthReport {
  totalNodes: number;
  activeNodes: number;
  failedNodes: number;
  totalConnections: number;
  activeConnections: number;
  components: string[][];
  componentCount: number;
  primaryComponentIds: string[];
  disconnectedComponentIds: string[];
  isolatedNodeIds: string[];
  /** Number of unordered active node pairs connected by a path. */
  reachablePairs: number;
  /** Total possible unordered node pairs N * (N - 1) / 2, where N = totalNodes. */
  totalPossiblePairs: number;
  /** Connectivity percentage 0–100 (1 decimal), or null when totalNodes < 2 (N/A). */
  connectivityScore: number | null;
  /** Formatted score ('100%', '66.7%', 'N/A', etc.). */
  connectivityScoreLabel: string;
  /** True when at least one active edge is marked directed (weakly-connected pair score). */
  hasDirectedEdges: boolean;
  endpointsReachable: boolean | null;
  endpointMessage: string;
  connectivityStatus: HealthSeverity;
  statusLabel: string;
  suggestions: string[];
  degreeAnalysis: NodeDegreeAnalysis;
}

/**
 * Formats a numeric Connectivity Score (0–100) or null (empty / single-node) into a clean display label.
 */
export function formatConnectivityScore(score: number | null): string {
  if (score === null) return 'N/A';
  return Number.isInteger(score) ? `${score}%` : `${score.toFixed(1)}%`;
}

/**
 * Analyzes topology connectivity and Network Connectivity Score using existing graph structures
 * (`buildActiveGraph`) and BFS traversal (`runBFS` for endpoint reachability + BFS component discovery).
 *
 * Connectivity Score definition:
 * - Total possible unordered pairs = N * (N - 1) / 2, where N = totalNodes.
 * - Reachable unordered pairs = sum over active connected components C of |C| * (|C| - 1) / 2.
 * - Score = (reachablePairs / totalPossiblePairs) * 100 (null / N/A when N < 2).
 * - If active edges include `directed: true`, component pairs follow weakly connected traversal
 *   (`undirectedAdj`), while `endpointsReachable` checks strict one-way reachability via `runBFS`.
 */
export function analyzeNetworkHealth(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  sourceId?: string,
  destinationId?: string
): NetworkHealthReport {
  const totalNodes = nodes.length;
  const totalConnections = edges.length;
  const failedNodeIds = nodes.filter((n) => n.status === 'failed').map((n) => n.id);
  const failedEdgeCount = edges.filter((e) => e.status === 'failed').length;
  const disabledEdgeCount = edges.filter((e) => e.status === 'disabled').length;

  // Handle empty network
  if (totalNodes === 0) {
    return {
      totalNodes: 0,
      activeNodes: 0,
      failedNodes: 0,
      totalConnections: 0,
      activeConnections: 0,
      components: [],
      componentCount: 0,
      primaryComponentIds: [],
      disconnectedComponentIds: [],
      isolatedNodeIds: [],
      reachablePairs: 0,
      totalPossiblePairs: 0,
      connectivityScore: null,
      connectivityScoreLabel: 'N/A',
      hasDirectedEdges: false,
      endpointsReachable: null,
      endpointMessage: 'No nodes in network',
      connectivityStatus: 'warning',
      statusLabel: 'Empty network',
      suggestions: [
        'Add at least two nodes and link them in Edit mode to run routing simulations.',
      ],
      degreeAnalysis: {
        nodeDegrees: [],
        highestDegree: null,
        lowestDegree: null,
        averageDegree: null,
        averageDegreeLabel: 'N/A',
        highestDegreeNodeIds: [],
        lowestDegreeNodeIds: [],
        highestDegreeLabel: 'N/A',
        lowestDegreeLabel: 'N/A',
        isolatedCount: 0,
        hasDirectedEdges: false,
      },
    };
  }

  // Reuse core active-graph builder (active nodes & active edges)
  const { nodeMap, adj, activeEdges } = buildActiveGraph(nodes, edges);
  const activeNodes = nodeMap.size;
  const activeConnections = activeEdges.length;

  // Build symmetric neighbor lookup for general component connectivity analysis
  const undirectedAdj = new Map<string, Set<string>>();
  for (const id of nodeMap.keys()) {
    undirectedAdj.set(id, new Set());
  }
  for (const edge of activeEdges) {
    undirectedAdj.get(edge.source)?.add(edge.target);
    undirectedAdj.get(edge.target)?.add(edge.source);
  }

  // Detect isolated nodes (nodes with zero active connections)
  const isolatedSet = new Set<string>();
  const isolatedNodeIds: string[] = [];
  for (const node of nodes) {
    if (node.status !== 'active') continue;
    const degree = undirectedAdj.get(node.id)?.size ?? 0;
    if (degree === 0) {
      isolatedSet.add(node.id);
      isolatedNodeIds.push(node.id);
    }
  }

  // BFS connected components across active nodes
  const visited = new Set<string>();
  const components: string[][] = [];

  for (const node of nodes) {
    if (node.status !== 'active' || visited.has(node.id)) continue;

    const component: string[] = [];
    const queue: string[] = [node.id];
    visited.add(node.id);

    while (queue.length > 0) {
      const current = queue.shift()!;
      component.push(current);

      // If no directed links exist, adj matches undirectedAdj; undirectedAdj also prevents
      // directed traversal order from artificially splitting A -> B depending on node order.
      const neighbors = undirectedAdj.get(current);
      if (neighbors) {
        for (const nextId of neighbors) {
          if (!visited.has(nextId)) {
            visited.add(nextId);
            queue.push(nextId);
          }
        }
      }
    }

    components.push(component);
  }

  // Sort components largest-first so component #1 represents the primary backbone
  const sortedComponents = [...components].sort((a, b) => b.length - a.length);
  const primaryComponentIds =
    sortedComponents[0] && sortedComponents[0].length > 1
      ? sortedComponents[0]
      : sortedComponents[0] && isolatedNodeIds.length === 0
        ? sortedComponents[0]
        : [];

  const primarySet = new Set(primaryComponentIds);
  const disconnectedComponentIds: string[] = [];
  for (const comp of sortedComponents) {
    for (const id of comp) {
      if (!primarySet.has(id) && !isolatedSet.has(id)) {
        disconnectedComponentIds.push(id);
      }
    }
  }

  // Check selected source -> destination reachability using existing runBFS (respects directed edges)
  let endpointsReachable: boolean | null = null;
  let endpointMessage = 'Select source and destination nodes';

  if (sourceId && destinationId) {
    const bfsResult = runBFS(nodes, edges, sourceId, destinationId);
    if (bfsResult.status === 'found') {
      endpointsReachable = true;
      endpointMessage =
        sourceId === destinationId
          ? 'Reachable (same node)'
          : `Reachable (${bfsResult.hopCount} hops)`;
    } else if (bfsResult.status === 'invalid-input') {
      endpointsReachable = null;
      endpointMessage = 'Endpoints not found in active topology';
    } else {
      endpointsReachable = false;
      endpointMessage = bfsResult.errorMessage ?? 'Unreachable from source';
    }
  }

  const labelOf = (id: string) => nodes.find((n) => n.id === id)?.label ?? id;

  // Build actionable recovery suggestions
  const suggestions: string[] = [];

  if (totalNodes === 1) {
    const onlyNode = nodes[0];
    if (onlyNode.status === 'failed') {
      suggestions.push(
        `Recover node "${onlyNode.label}" in Failures mode and add a second connected node.`
      );
    } else {
      suggestions.push(
        `Only "${onlyNode.label}" exists. Add another node and link them in Edit mode to test routing.`
      );
    }
  } else {
    if (failedNodeIds.length > 0 || failedEdgeCount > 0) {
      suggestions.push(
        `Recover ${failedNodeIds.length} failed node(s) and ${failedEdgeCount} failed link(s) to restore full capacity.`
      );
    }
    if (disabledEdgeCount > 0) {
      suggestions.push(
        `${disabledEdgeCount} link(s) are currently disabled in Edit mode.`
      );
    }
    if (isolatedNodeIds.length > 0) {
      const names = isolatedNodeIds.slice(0, 3).map(labelOf).join(', ');
      const suffix =
        isolatedNodeIds.length > 3 ? ` (+${isolatedNodeIds.length - 3} more)` : '';
      suggestions.push(
        `Connect isolated node${isolatedNodeIds.length > 1 ? 's' : ''} (${names}${suffix}) to an active router in Edit mode.`
      );
    }
    if (sortedComponents.length > 1) {
      const multiNodeComps = sortedComponents.filter((c) => c.length > 1);
      if (multiNodeComps.length > 1) {
        const a = labelOf(multiNodeComps[0][0]);
        const b = labelOf(multiNodeComps[1][0]);
        suggestions.push(
          `Add a bridge connection between ${a} and ${b} to merge separate network segments.`
        );
      }
    }
    if (
      endpointsReachable === false &&
      sortedComponents.length === 1 &&
      adj.size > 1 &&
      activeEdges.some((e) => e.directed)
    ) {
      suggestions.push(
        'Selected destination is unreachable along one-way links; make edges undirected or add a return route.'
      );
    }
  }

  // Determine overall severity & status label
  let connectivityStatus: HealthSeverity = 'healthy';
  let statusLabel = 'Fully connected';

  if (totalNodes === 1) {
    connectivityStatus = failedNodeIds.length > 0 ? 'error' : 'warning';
    statusLabel = failedNodeIds.length > 0 ? 'Single node down' : 'Single-node network';
  } else if (activeNodes === 0) {
    connectivityStatus = 'error';
    statusLabel = 'All nodes failed';
  } else if (sortedComponents.length > 1 || endpointsReachable === false) {
    connectivityStatus = 'error';
    if (sortedComponents.length > 1 && isolatedNodeIds.length > 0) {
      statusLabel = `Disconnected (${sortedComponents.length} components, ${isolatedNodeIds.length} isolated)`;
    } else if (sortedComponents.length > 1) {
      statusLabel = `Disconnected (${sortedComponents.length} components)`;
    } else {
      statusLabel = 'Selected route unreachable';
    }
  } else if (failedNodeIds.length > 0 || failedEdgeCount > 0) {
    connectivityStatus = 'warning';
    statusLabel = 'Connected with degraded components';
  } else {
    connectivityStatus = 'healthy';
    statusLabel = 'Fully connected';
    suggestions.push('All active nodes belong to one connected component and endpoints are reachable.');
  }

  const hasDirectedEdges = activeEdges.some((e) => e.directed);
  const totalPossiblePairs = (totalNodes * (totalNodes - 1)) / 2;
  const reachablePairs = sortedComponents.reduce(
    (sum, comp) => sum + (comp.length * (comp.length - 1)) / 2,
    0
  );
  const rawConnectivityScore =
    totalPossiblePairs > 0 ? (reachablePairs * 100) / totalPossiblePairs : null;
  const connectivityScore =
    rawConnectivityScore === null ? null : Math.round(rawConnectivityScore * 10) / 10;
  const connectivityScoreLabel = formatConnectivityScore(connectivityScore);

  // Node degree analysis reusing activeEdges from buildActiveGraph
  const totalDegreeMap = new Map<string, number>();
  const inDegreeMap = new Map<string, number>();
  const outDegreeMap = new Map<string, number>();
  for (const node of nodes) {
    totalDegreeMap.set(node.id, 0);
    inDegreeMap.set(node.id, 0);
    outDegreeMap.set(node.id, 0);
  }
  for (const edge of activeEdges) {
    totalDegreeMap.set(edge.source, (totalDegreeMap.get(edge.source) ?? 0) + 1);
    totalDegreeMap.set(edge.target, (totalDegreeMap.get(edge.target) ?? 0) + 1);
    if (edge.directed) {
      outDegreeMap.set(edge.source, (outDegreeMap.get(edge.source) ?? 0) + 1);
      inDegreeMap.set(edge.target, (inDegreeMap.get(edge.target) ?? 0) + 1);
    }
  }

  let highestDegree = -Infinity;
  let lowestDegree = Infinity;
  let sumDegree = 0;
  for (const node of nodes) {
    const deg = totalDegreeMap.get(node.id) ?? 0;
    if (deg > highestDegree) highestDegree = deg;
    if (deg < lowestDegree) lowestDegree = deg;
    sumDegree += deg;
  }

  const highestDegreeNodeIds = nodes
    .filter((n) => (totalDegreeMap.get(n.id) ?? 0) === highestDegree)
    .map((n) => n.id);
  const lowestDegreeNodeIds = nodes
    .filter((n) => (totalDegreeMap.get(n.id) ?? 0) === lowestDegree)
    .map((n) => n.id);

  const highestSet = new Set(highestDegreeNodeIds);
  const lowestSet = new Set(lowestDegreeNodeIds);

  const nodeDegrees: NodeDegreeEntry[] = nodes
    .map((node) => {
      const deg = totalDegreeMap.get(node.id) ?? 0;
      return {
        nodeId: node.id,
        label: node.label,
        deviceType: normalizeDeviceType(node.type),
        status: node.status,
        degree: deg,
        inDegree: inDegreeMap.get(node.id) ?? 0,
        outDegree: outDegreeMap.get(node.id) ?? 0,
        isIsolated: deg === 0,
        isHighest: highestSet.has(node.id),
        isLowest: lowestSet.has(node.id),
      };
    })
    .sort((a, b) => b.degree - a.degree || a.label.localeCompare(b.label));

  const averageDegree = Math.round((sumDegree / nodes.length) * 10) / 10;
  const averageDegreeLabel = Number.isInteger(averageDegree)
    ? String(averageDegree)
    : averageDegree.toFixed(1);

  const formatExtremumLabel = (ids: string[], degValue: number): string => {
    if (ids.length === 0) return 'N/A';
    const first = labelOf(ids[0]);
    const extra = ids.length > 1 ? ` +${ids.length - 1}` : '';
    return `${first}${extra} (${degValue})`;
  };

  const degreeAnalysis: NodeDegreeAnalysis = {
    nodeDegrees,
    highestDegree,
    lowestDegree,
    averageDegree,
    averageDegreeLabel,
    highestDegreeNodeIds,
    lowestDegreeNodeIds,
    highestDegreeLabel: formatExtremumLabel(highestDegreeNodeIds, highestDegree),
    lowestDegreeLabel: formatExtremumLabel(lowestDegreeNodeIds, lowestDegree),
    isolatedCount: nodeDegrees.filter((e) => e.isIsolated).length,
    hasDirectedEdges,
  };

  return {
    totalNodes,
    activeNodes,
    failedNodes: failedNodeIds.length,
    totalConnections,
    activeConnections,
    components: sortedComponents,
    componentCount: sortedComponents.length,
    primaryComponentIds,
    disconnectedComponentIds,
    isolatedNodeIds,
    reachablePairs,
    totalPossiblePairs,
    connectivityScore,
    connectivityScoreLabel,
    hasDirectedEdges,
    endpointsReachable,
    endpointMessage,
    connectivityStatus,
    statusLabel,
    suggestions,
    degreeAnalysis,
  };
}
