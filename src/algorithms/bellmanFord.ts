import type { ExecutionStep, NetworkEdge, NetworkNode, SimulationResult } from '../types/network';
import {
  buildActiveGraph,
  cloneDistances,
  clonePredecessors,
  makeStep,
  reconstructPath,
  validateEndpoints,
} from './types';

export function runBellmanFord(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  source: string,
  destination: string
): SimulationResult {
  const startTime = performance.now();
  const invalid = validateEndpoints('bellman-ford', nodes, source, destination);
  if (invalid) return invalid;

  const { nodeMap, activeEdges } = buildActiveGraph(nodes, edges);
  const nodeIds = Array.from(nodeMap.keys());
  const distances: Record<string, number> = {};
  const predecessors: Record<string, string | null> = {};
  const exploredEdges = new Set<string>();
  const visitedNodes = new Set<string>([source]);
  const steps: ExecutionStep[] = [];

  for (const id of nodeIds) {
    distances[id] = id === source ? 0 : Infinity;
    predecessors[id] = null;
  }

  steps.push(
    makeStep(steps.length, {
      type: 'init',
      currentNode: source,
      visitedNodes: [source],
      frontierNodes: [],
      distances: cloneDistances(distances),
      predecessors: clonePredecessors(predecessors),
      description: `Initialize ${nodeMap.get(source)?.label} = 0 and all other nodes = ∞.`,
      pseudocodeLine: 1,
    })
  );

  // Build directed edge list (undirected edges expand to both directions)
  const directedEdges: { id: string; u: string; v: string; w: number }[] = [];
  for (const e of activeEdges) {
    directedEdges.push({ id: e.id, u: e.source, v: e.target, w: e.weight });
    if (!e.directed) {
      directedEdges.push({ id: e.id, u: e.target, v: e.source, w: e.weight });
    }
  }

  const V = nodeIds.length;
  for (let i = 1; i <= V - 1; i++) {
    let anyUpdated = false;
    for (const edge of directedEdges) {
      if (!Number.isFinite(distances[edge.u])) continue;
      exploredEdges.add(edge.id);
      const alt = distances[edge.u] + edge.w;
      if (alt < distances[edge.v]) {
        distances[edge.v] = alt;
        predecessors[edge.v] = edge.u;
        visitedNodes.add(edge.v);
        anyUpdated = true;

        steps.push(
          makeStep(steps.length, {
            type: 'relax-edge',
            currentNode: edge.u,
            activeEdge: edge.id,
            visitedNodes: Array.from(visitedNodes),
            frontierNodes: [edge.v],
            distances: cloneDistances(distances),
            predecessors: clonePredecessors(predecessors),
            description: `Pass ${i}: Relax ${nodeMap.get(edge.u)?.label} → ${nodeMap.get(edge.v)?.label} (weight ${edge.w}), new distance = ${alt}.`,
            pseudocodeLine: 5,
          })
        );
      }
    }
    if (!anyUpdated) break;
  }

  // Check for negative-weight cycles reachable from source
  for (const edge of directedEdges) {
    if (
      Number.isFinite(distances[edge.u]) &&
      distances[edge.u] + edge.w < distances[edge.v]
    ) {
      steps.push(
        makeStep(steps.length, {
          type: 'negative-cycle',
          currentNode: edge.u,
          activeEdge: edge.id,
          visitedNodes: Array.from(visitedNodes),
          frontierNodes: [],
          distances: cloneDistances(distances),
          predecessors: clonePredecessors(predecessors),
          description: `Negative-weight cycle detected on link ${nodeMap.get(edge.u)?.label} → ${nodeMap.get(edge.v)?.label}.`,
          pseudocodeLine: 8,
        })
      );

      return {
        algorithm: 'bellman-ford',
        source,
        destination,
        path: [],
        totalCost: -Infinity,
        hopCount: 0,
        visitedNodes: Array.from(visitedNodes),
        exploredEdges: Array.from(exploredEdges),
        executionSteps: steps,
        executionTimeMs: performance.now() - startTime,
        status: 'negative-cycle',
        errorMessage: 'Reachable negative-weight cycle detected in the network.',
      };
    }
  }

  const path = reconstructPath(predecessors, source, destination);
  const found = path.length > 0 && Number.isFinite(distances[destination]);

  steps.push(
    makeStep(steps.length, {
      type: found ? 'found' : 'unreachable',
      currentNode: found ? destination : undefined,
      visitedNodes: Array.from(visitedNodes),
      frontierNodes: [],
      distances: cloneDistances(distances),
      predecessors: clonePredecessors(predecessors),
      description: found
        ? `Bellman-Ford completed: shortest route cost is ${distances[destination]} (${path.length - 1} hops).`
        : `Destination ${nodeMap.get(destination)?.label} is unreachable from ${nodeMap.get(source)?.label}.`,
      pseudocodeLine: found ? 10 : 11,
    })
  );

  return {
    algorithm: 'bellman-ford',
    source,
    destination,
    path,
    totalCost: found ? distances[destination] : Infinity,
    hopCount: found ? path.length - 1 : 0,
    visitedNodes: Array.from(visitedNodes),
    exploredEdges: Array.from(exploredEdges),
    executionSteps: steps,
    executionTimeMs: performance.now() - startTime,
    status: found ? 'found' : 'unreachable',
  };
}
