import type { ExecutionStep, NetworkEdge, NetworkNode, SimulationResult } from '../types/network';
import {
  buildActiveGraph,
  cloneDistances,
  clonePredecessors,
  makeStep,
  reconstructPath,
  validateEndpoints,
} from './types';

interface StackFrame {
  node: string;
  parent: string | null;
  edgeWeight: number;
}

export function runDFS(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  source: string,
  destination: string
): SimulationResult {
  const startTime = performance.now();
  const invalid = validateEndpoints('dfs', nodes, source, destination);
  if (invalid) return invalid;

  const { nodeMap, adj } = buildActiveGraph(nodes, edges);
  const distances: Record<string, number> = {};
  const predecessors: Record<string, string | null> = {};
  const visited = new Set<string>();
  const exploredEdges = new Set<string>();
  const stack: StackFrame[] = [{ node: source, parent: null, edgeWeight: 0 }];
  const steps: ExecutionStep[] = [];

  for (const id of nodeMap.keys()) {
    distances[id] = id === source ? 0 : Infinity;
    predecessors[id] = null;
  }

  steps.push(
    makeStep(steps.length, {
      type: 'init',
      currentNode: source,
      visitedNodes: [],
      frontierNodes: [source],
      distances: cloneDistances(distances),
      predecessors: clonePredecessors(predecessors),
      description: `Push source ${nodeMap.get(source)?.label} onto the DFS stack.`,
      pseudocodeLine: 1,
    })
  );

  while (stack.length > 0) {
    const frame = stack.pop()!;
    const u = frame.node;
    if (visited.has(u)) continue;

    visited.add(u);
    if (frame.parent !== null) {
      predecessors[u] = frame.parent;
      distances[u] = distances[frame.parent] + frame.edgeWeight;
    }

    steps.push(
      makeStep(steps.length, {
        type: 'pop-stack',
        currentNode: u,
        visitedNodes: Array.from(visited),
        frontierNodes: stack.map((f) => f.node),
        distances: cloneDistances(distances),
        predecessors: clonePredecessors(predecessors),
        description: `Pop ${nodeMap.get(u)?.label} from stack and mark as visited.`,
        pseudocodeLine: 4,
      })
    );

    if (u === destination) {
      break;
    }

    const neighbors = adj.get(u) ?? [];
    for (const { nodeId: v, edgeId, weight } of neighbors) {
      exploredEdges.add(edgeId);
      if (visited.has(v)) continue;

      stack.push({ node: v, parent: u, edgeWeight: weight });

      steps.push(
        makeStep(steps.length, {
          type: 'push-stack',
          currentNode: u,
          activeEdge: edgeId,
          visitedNodes: Array.from(visited),
          frontierNodes: stack.map((f) => f.node),
          distances: cloneDistances(distances),
          predecessors: clonePredecessors(predecessors),
          description: `Push unvisited neighbor ${nodeMap.get(v)?.label} onto stack.`,
          pseudocodeLine: 8,
        })
      );
    }
  }

  const path = reconstructPath(predecessors, source, destination);
  const found = path.length > 0 && visited.has(destination);

  steps.push(
    makeStep(steps.length, {
      type: found ? 'found' : 'unreachable',
      currentNode: found ? destination : undefined,
      visitedNodes: Array.from(visited),
      frontierNodes: [],
      distances: cloneDistances(distances),
      predecessors: clonePredecessors(predecessors),
      description: found
        ? `DFS reached ${nodeMap.get(destination)?.label} in ${path.length - 1} hops (total weight ${distances[destination]}). Note: DFS does not guarantee shortest path.`
        : `Destination ${nodeMap.get(destination)?.label} is unreachable from ${nodeMap.get(source)?.label}.`,
      pseudocodeLine: found ? 10 : 11,
    })
  );

  return {
    algorithm: 'dfs',
    source,
    destination,
    path,
    totalCost: found ? distances[destination] : Infinity,
    hopCount: found ? path.length - 1 : 0,
    visitedNodes: Array.from(visited),
    exploredEdges: Array.from(exploredEdges),
    executionSteps: steps,
    executionTimeMs: performance.now() - startTime,
    status: found ? 'found' : 'unreachable',
  };
}
