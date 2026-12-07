import type {
  AlgorithmId,
  ExecutionStep,
  NetworkEdge,
  NetworkNode,
  SimulationResult,
} from '../types/network';

export interface AdjNeighbor {
  nodeId: string;
  edgeId: string;
  weight: number;
}

export interface ActiveGraph {
  nodeMap: Map<string, NetworkNode>;
  adj: Map<string, AdjNeighbor[]>;
  activeEdges: NetworkEdge[];
}

export function buildActiveGraph(
  nodes: NetworkNode[],
  edges: NetworkEdge[]
): ActiveGraph {
  const nodeMap = new Map<string, NetworkNode>();
  const adj = new Map<string, AdjNeighbor[]>();

  for (const node of nodes) {
    if (node.status === 'active') {
      nodeMap.set(node.id, node);
      adj.set(node.id, []);
    }
  }

  const activeEdges: NetworkEdge[] = [];
  for (const edge of edges) {
    if (edge.status !== 'active') continue;
    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) continue;
    if (!Number.isFinite(edge.weight)) continue;

    activeEdges.push(edge);
    adj.get(edge.source)!.push({
      nodeId: edge.target,
      edgeId: edge.id,
      weight: edge.weight,
    });
    if (!edge.directed) {
      adj.get(edge.target)!.push({
        nodeId: edge.source,
        edgeId: edge.id,
        weight: edge.weight,
      });
    }
  }

  return { nodeMap, adj, activeEdges };
}

export function validateEndpoints(
  algorithm: AlgorithmId,
  nodes: NetworkNode[],
  source: string,
  destination: string
): SimulationResult | null {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return {
      algorithm,
      source,
      destination,
      path: [],
      totalCost: Infinity,
      hopCount: 0,
      visitedNodes: [],
      exploredEdges: [],
      executionSteps: [],
      executionTimeMs: 0,
      status: 'invalid-input',
      errorMessage: 'Topology has no nodes.',
    };
  }

  const srcNode = nodes.find((n) => n.id === source);
  const dstNode = nodes.find((n) => n.id === destination);

  if (!srcNode || !dstNode) {
    return {
      algorithm,
      source,
      destination,
      path: [],
      totalCost: Infinity,
      hopCount: 0,
      visitedNodes: [],
      exploredEdges: [],
      executionSteps: [],
      executionTimeMs: 0,
      status: 'invalid-input',
      errorMessage: 'Source or destination node does not exist in topology.',
    };
  }

  if (srcNode.status !== 'active') {
    return {
      algorithm,
      source,
      destination,
      path: [],
      totalCost: Infinity,
      hopCount: 0,
      visitedNodes: [],
      exploredEdges: [],
      executionSteps: [],
      executionTimeMs: 0,
      status: 'unreachable',
      errorMessage: `Source node "${srcNode.label}" is currently failed.`,
    };
  }

  if (dstNode.status !== 'active') {
    return {
      algorithm,
      source,
      destination,
      path: [],
      totalCost: Infinity,
      hopCount: 0,
      visitedNodes: [],
      exploredEdges: [],
      executionSteps: [],
      executionTimeMs: 0,
      status: 'unreachable',
      errorMessage: `Destination node "${dstNode.label}" is currently failed.`,
    };
  }

  return null;
}

export function reconstructPath(
  predecessors: Record<string, string | null>,
  source: string,
  destination: string
): string[] {
  const path: string[] = [];
  let curr: string | null = destination;
  const seen = new Set<string>();

  while (curr !== null) {
    if (seen.has(curr)) return []; // Cycle guard
    seen.add(curr);
    path.unshift(curr);
    if (curr === source) break;
    curr = predecessors[curr] ?? null;
  }

  if (path[0] !== source) return [];
  return path;
}

export function cloneDistances(
  distances: Record<string, number>
): Record<string, number> {
  return { ...distances };
}

export function clonePredecessors(
  predecessors: Record<string, string | null>
): Record<string, string | null> {
  return { ...predecessors };
}

export function makeStep(
  stepIndex: number,
  partial: Omit<ExecutionStep, 'stepIndex'>
): ExecutionStep {
  return { stepIndex, ...partial };
}
