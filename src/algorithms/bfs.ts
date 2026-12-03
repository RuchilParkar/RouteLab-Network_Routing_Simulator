import type { ExecutionStep, NetworkEdge, NetworkNode, SimulationResult } from '../types/network';
import {
  buildActiveGraph,
  cloneDistances,
  clonePredecessors,
  makeStep,
  reconstructPath,
  validateEndpoints,
} from './types';

export function runBFS(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  source: string,
  destination: string
): SimulationResult {
  const startTime = performance.now();
  const invalid = validateEndpoints('bfs', nodes, source, destination);
  if (invalid) return invalid;

  const { nodeMap, adj } = buildActiveGraph(nodes, edges);
  const distances: Record<string, number> = {}; // hop count
  const weightedCost: Record<string, number> = {};
  const predecessors: Record<string, string | null> = {};
  const visited = new Set<string>([source]);
  const exploredEdges = new Set<string>();
  const queue: string[] = [source];
  const steps: ExecutionStep[] = [];

  for (const id of nodeMap.keys()) {
    distances[id] = id === source ? 0 : Infinity;
    weightedCost[id] = id === source ? 0 : Infinity;
    predecessors[id] = null;
  }

  steps.push(
    makeStep(steps.length, {
      type: 'init',
      currentNode: source,
      visitedNodes: [source],
      frontierNodes: [...queue],
      distances: cloneDistances(distances),
      predecessors: clonePredecessors(predecessors),
      description: `Enqueue source ${nodeMap.get(source)?.label} at hop distance 0.`,
      pseudocodeLine: 1,
    })
  );

  let foundDest = source === destination;

  while (queue.length > 0 && !foundDest) {
    const u = queue.shift()!;

    steps.push(
      makeStep(steps.length, {
        type: 'dequeue',
        currentNode: u,
        visitedNodes: Array.from(visited),
        frontierNodes: [...queue],
        distances: cloneDistances(distances),
        predecessors: clonePredecessors(predecessors),
        description: `Dequeue ${nodeMap.get(u)?.label} (hop ${distances[u]}) and inspect its neighbors.`,
        pseudocodeLine: 3,
      })
    );

    const neighbors = adj.get(u) ?? [];
    for (const { nodeId: v, edgeId, weight } of neighbors) {
      exploredEdges.add(edgeId);
      if (visited.has(v)) continue;

      visited.add(v);
      distances[v] = distances[u] + 1;
      weightedCost[v] = weightedCost[u] + weight;
      predecessors[v] = u;
      queue.push(v);

      steps.push(
        makeStep(steps.length, {
          type: 'enqueue',
          currentNode: u,
          activeEdge: edgeId,
          visitedNodes: Array.from(visited),
          frontierNodes: [...queue],
          distances: cloneDistances(distances),
          predecessors: clonePredecessors(predecessors),
          description: `Discover ${nodeMap.get(v)?.label} at ${distances[v]} hops via ${nodeMap.get(u)?.label}; enqueue it.`,
          pseudocodeLine: 7,
        })
      );

      if (v === destination) {
        foundDest = true;
        break;
      }
    }
  }

  const path = reconstructPath(predecessors, source, destination);
  const found = path.length > 0 && Number.isFinite(distances[destination]);

  steps.push(
    makeStep(steps.length, {
      type: found ? 'found' : 'unreachable',
      currentNode: found ? destination : undefined,
      visitedNodes: Array.from(visited),
      frontierNodes: [],
      distances: cloneDistances(distances),
      predecessors: clonePredecessors(predecessors),
      description: found
        ? `BFS found minimum-hop route (${path.length - 1} hops, total link weight ${weightedCost[destination]}).`
        : `Destination ${nodeMap.get(destination)?.label} is unreachable from ${nodeMap.get(source)?.label}.`,
      pseudocodeLine: found ? 10 : 11,
    })
  );

  return {
    algorithm: 'bfs',
    source,
    destination,
    path,
    totalCost: found ? weightedCost[destination] : Infinity,
    hopCount: found ? path.length - 1 : 0,
    visitedNodes: Array.from(visited),
    exploredEdges: Array.from(exploredEdges),
    executionSteps: steps,
    executionTimeMs: performance.now() - startTime,
    status: found ? 'found' : 'unreachable',
  };
}
