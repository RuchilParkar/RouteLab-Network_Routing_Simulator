import type { ExecutionStep, NetworkEdge, NetworkNode, SimulationResult } from '../types/network';
import {
  buildActiveGraph,
  cloneDistances,
  clonePredecessors,
  makeStep,
  reconstructPath,
  validateEndpoints,
} from './types';

export type AStarHeuristic = 'euclidean' | 'manhattan' | 'zero';

function computeAdmissibleScale(
  nodeMap: Map<string, NetworkNode>,
  activeEdges: NetworkEdge[],
  mode: AStarHeuristic
): number {
  if (mode === 'zero' || activeEdges.length === 0) return 0;
  let minRatio = Infinity;
  for (const e of activeEdges) {
    const u = nodeMap.get(e.source);
    const v = nodeMap.get(e.target);
    if (!u || !v) continue;
    if (
      !Number.isFinite(u.position?.x) ||
      !Number.isFinite(u.position?.y) ||
      !Number.isFinite(v.position?.x) ||
      !Number.isFinite(v.position?.y)
    ) {
      continue;
    }
    const dx = Math.abs(u.position.x - v.position.x);
    const dy = Math.abs(u.position.y - v.position.y);
    const pxDist = mode === 'manhattan' ? dx + dy : Math.hypot(dx, dy);
    if (pxDist > 0) {
      minRatio = Math.min(minRatio, e.weight / pxDist);
    }
  }
  return Number.isFinite(minRatio) ? minRatio : 0;
}

function computeHeuristic(
  a: NetworkNode,
  b: NetworkNode,
  mode: AStarHeuristic,
  scale: number
): number {
  if (mode === 'zero' || scale === 0) return 0;
  if (
    !Number.isFinite(a.position?.x) ||
    !Number.isFinite(a.position?.y) ||
    !Number.isFinite(b.position?.x) ||
    !Number.isFinite(b.position?.y)
  ) {
    return 0;
  }
  const dx = Math.abs(a.position.x - b.position.x);
  const dy = Math.abs(a.position.y - b.position.y);
  const raw = mode === 'manhattan' ? dx + dy : Math.hypot(dx, dy);
  return Number((raw * scale).toFixed(2));
}

export function runAStar(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  source: string,
  destination: string,
  heuristicMode: AStarHeuristic = 'euclidean'
): SimulationResult {
  const startTime = performance.now();
  const invalid = validateEndpoints('a-star', nodes, source, destination);
  if (invalid) return invalid;

  const { nodeMap, adj, activeEdges } = buildActiveGraph(nodes, edges);

  const negativeEdge = activeEdges.find((e) => e.weight < 0);
  if (negativeEdge) {
    return {
      algorithm: 'a-star',
      source,
      destination,
      path: [],
      totalCost: Infinity,
      hopCount: 0,
      visitedNodes: [],
      exploredEdges: [],
      executionSteps: [],
      executionTimeMs: performance.now() - startTime,
      status: 'invalid-input',
      errorMessage: 'A* requires non-negative edge weights.',
    };
  }

  const destNode = nodeMap.get(destination)!;
  const heuristicScale = computeAdmissibleScale(nodeMap, activeEdges, heuristicMode);
  const gScore: Record<string, number> = {};
  const fScore: Record<string, number> = {};
  const predecessors: Record<string, string | null> = {};
  const openSet = new Set<string>([source]);
  const closedSet = new Set<string>();
  const exploredEdges = new Set<string>();
  const steps: ExecutionStep[] = [];

  for (const id of nodeMap.keys()) {
    gScore[id] = id === source ? 0 : Infinity;
    fScore[id] =
      id === source
        ? computeHeuristic(nodeMap.get(source)!, destNode, heuristicMode, heuristicScale)
        : Infinity;
    predecessors[id] = null;
  }

  steps.push(
    makeStep(steps.length, {
      type: 'init',
      currentNode: source,
      visitedNodes: [],
      frontierNodes: [source],
      distances: cloneDistances(gScore),
      predecessors: clonePredecessors(predecessors),
      description: `Initialize A* (${heuristicMode} heuristic): g(${nodeMap.get(source)?.label}) = 0, f = ${fScore[source]}.`,
      pseudocodeLine: 1,
    })
  );

  while (openSet.size > 0) {
    // Pick node in openSet with lowest fScore
    let current: string | null = null;
    let bestF = Infinity;
    for (const id of openSet) {
      if (fScore[id] < bestF) {
        bestF = fScore[id];
        current = id;
      }
    }
    if (!current) break;

    openSet.delete(current);
    closedSet.add(current);

    steps.push(
      makeStep(steps.length, {
        type: 'select-node',
        currentNode: current,
        visitedNodes: Array.from(closedSet),
        frontierNodes: Array.from(openSet),
        distances: cloneDistances(gScore),
        predecessors: clonePredecessors(predecessors),
        description: `Select ${nodeMap.get(current)?.label} with lowest f-score (${fScore[current].toFixed(2)} = g:${gScore[current]} + h:${(fScore[current] - gScore[current]).toFixed(2)}).`,
        pseudocodeLine: 4,
      })
    );

    if (current === destination) {
      break;
    }

    const neighbors = adj.get(current) ?? [];
    for (const { nodeId: v, edgeId, weight } of neighbors) {
      if (closedSet.has(v)) continue;
      exploredEdges.add(edgeId);

      const tentativeG = gScore[current] + weight;
      if (tentativeG < gScore[v]) {
        predecessors[v] = current;
        gScore[v] = tentativeG;
        const h = computeHeuristic(nodeMap.get(v)!, destNode, heuristicMode, heuristicScale);
        fScore[v] = tentativeG + h;
        openSet.add(v);

        steps.push(
          makeStep(steps.length, {
            type: 'update-distance',
            currentNode: current,
            activeEdge: edgeId,
            visitedNodes: Array.from(closedSet),
            frontierNodes: Array.from(openSet),
            distances: cloneDistances(gScore),
            predecessors: clonePredecessors(predecessors),
            description: `Update ${nodeMap.get(v)?.label}: g = ${tentativeG}, h = ${h}, f = ${fScore[v].toFixed(2)}.`,
            pseudocodeLine: 8,
          })
        );
      }
    }
  }

  const path = reconstructPath(predecessors, source, destination);
  const found = path.length > 0 && Number.isFinite(gScore[destination]);

  steps.push(
    makeStep(steps.length, {
      type: found ? 'found' : 'unreachable',
      currentNode: found ? destination : undefined,
      visitedNodes: Array.from(closedSet),
      frontierNodes: [],
      distances: cloneDistances(gScore),
      predecessors: clonePredecessors(predecessors),
      description: found
        ? `A* found route with cost ${gScore[destination]} (${path.length - 1} hops).`
        : `Destination ${nodeMap.get(destination)?.label} is unreachable from ${nodeMap.get(source)?.label}.`,
      pseudocodeLine: found ? 10 : 11,
    })
  );

  return {
    algorithm: 'a-star',
    source,
    destination,
    path,
    totalCost: found ? gScore[destination] : Infinity,
    hopCount: found ? path.length - 1 : 0,
    visitedNodes: Array.from(closedSet),
    exploredEdges: Array.from(exploredEdges),
    executionSteps: steps,
    executionTimeMs: performance.now() - startTime,
    status: found ? 'found' : 'unreachable',
  };
}
