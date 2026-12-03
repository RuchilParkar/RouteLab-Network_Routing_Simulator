import type { ExecutionStep, NetworkEdge, NetworkNode, SimulationResult } from '../types/network';
import {
  buildActiveGraph,
  cloneDistances,
  clonePredecessors,
  makeStep,
  validateEndpoints,
} from './types';

export function runFloydWarshall(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  source: string,
  destination: string
): SimulationResult {
  const startTime = performance.now();
  const invalid = validateEndpoints('floyd-warshall', nodes, source, destination);
  if (invalid) return invalid;

  const { nodeMap, activeEdges } = buildActiveGraph(nodes, edges);
  const nodeIds = Array.from(nodeMap.keys());
  const n = nodeIds.length;
  const idxMap = new Map<string, number>();
  nodeIds.forEach((id, i) => idxMap.set(id, i));

  const dist: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity))
  );
  const next: (number | null)[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? i : null))
  );

  const exploredEdges = new Set<string>();

  for (const e of activeEdges) {
    const u = idxMap.get(e.source);
    const v = idxMap.get(e.target);
    if (u === undefined || v === undefined) continue;
    exploredEdges.add(e.id);
    if (e.weight < dist[u][v]) {
      dist[u][v] = e.weight;
      next[u][v] = v;
    }
    if (!e.directed && e.weight < dist[v][u]) {
      dist[v][u] = e.weight;
      next[v][u] = u;
    }
  }

  const srcIdx = idxMap.get(source)!;
  const dstIdx = idxMap.get(destination)!;
  const steps: ExecutionStep[] = [];

  const getDistancesFromSource = (): Record<string, number> => {
    const d: Record<string, number> = {};
    nodeIds.forEach((id, i) => {
      d[id] = dist[srcIdx][i];
    });
    return d;
  };

  const getPredecessorsFromSource = (): Record<string, string | null> => {
    const p: Record<string, string | null> = {};
    nodeIds.forEach((id) => {
      p[id] = null;
    });
    // Reconstruct predecessor tree from source using `next`
    for (let j = 0; j < n; j++) {
      if (j === srcIdx || next[srcIdx][j] === null) continue;
      let curr = srcIdx;
      const seen = new Set<number>();
      while (curr !== j) {
        if (seen.has(curr)) break;
        seen.add(curr);
        const nxt = next[curr][j];
        if (nxt === null) break;
        p[nodeIds[nxt]] = nodeIds[curr];
        curr = nxt;
      }
    }
    return p;
  };

  const cloneMatrix = (m: number[][]): number[][] => m.map((row) => [...row]);

  steps.push(
    makeStep(steps.length, {
      type: 'init',
      currentNode: source,
      visitedNodes: [],
      frontierNodes: [],
      distances: cloneDistances(getDistancesFromSource()),
      predecessors: clonePredecessors(getPredecessorsFromSource()),
      description: `Initialize ${n}×${n} all-pairs distance matrix with direct edge weights.`,
      pseudocodeLine: 1,
      matrixSnapshot: cloneMatrix(dist),
      matrixNodeOrder: [...nodeIds],
    })
  );

  const visitedK: string[] = [];

  for (let k = 0; k < n; k++) {
    const kId = nodeIds[k];
    visitedK.push(kId);
    let updatedInPass = false;

    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(dist[i][k])) continue;
      for (let j = 0; j < n; j++) {
        if (!Number.isFinite(dist[k][j])) continue;
        const throughK = dist[i][k] + dist[k][j];
        if (throughK < dist[i][j]) {
          dist[i][j] = throughK;
          next[i][j] = next[i][k];
          updatedInPass = true;
        }
      }
    }

    steps.push(
      makeStep(steps.length, {
        type: 'matrix-update',
        currentNode: kId,
        visitedNodes: [...visitedK],
        frontierNodes: [],
        distances: cloneDistances(getDistancesFromSource()),
        predecessors: clonePredecessors(getPredecessorsFromSource()),
        description: updatedInPass
          ? `Intermediate node ${nodeMap.get(kId)?.label}: improved shorter paths in distance matrix.`
          : `Intermediate node ${nodeMap.get(kId)?.label}: no matrix distances improved.`,
        pseudocodeLine: 5,
        matrixSnapshot: cloneMatrix(dist),
        matrixNodeOrder: [...nodeIds],
      })
    );
  }

  // Check for negative cycles: dist[i][i] < 0
  for (let i = 0; i < n; i++) {
    if (dist[i][i] < 0) {
      // Check if negative cycle affects source->destination or exists in graph
      const cycleNodeId = nodeIds[i];
      steps.push(
        makeStep(steps.length, {
          type: 'negative-cycle',
          currentNode: cycleNodeId,
          visitedNodes: [...visitedK],
          frontierNodes: [],
          distances: cloneDistances(getDistancesFromSource()),
          predecessors: clonePredecessors(getPredecessorsFromSource()),
          description: `Negative-weight cycle detected via diagonal entry dist[${nodeMap.get(cycleNodeId)?.label}][${nodeMap.get(cycleNodeId)?.label}] = ${dist[i][i]} < 0.`,
          pseudocodeLine: 8,
          matrixSnapshot: cloneMatrix(dist),
          matrixNodeOrder: [...nodeIds],
        })
      );

      return {
        algorithm: 'floyd-warshall',
        source,
        destination,
        path: [],
        totalCost: -Infinity,
        hopCount: 0,
        visitedNodes: visitedK,
        exploredEdges: Array.from(exploredEdges),
        executionSteps: steps,
        executionTimeMs: performance.now() - startTime,
        status: 'negative-cycle',
        errorMessage: 'Negative-weight cycle detected in the distance matrix.',
      };
    }
  }

  // Reconstruct path from source to destination
  const path: string[] = [];
  if (next[srcIdx][dstIdx] !== null && Number.isFinite(dist[srcIdx][dstIdx])) {
    let curr: number | null = srcIdx;
    const seen = new Set<number>();
    while (curr !== null) {
      if (seen.has(curr)) {
        path.length = 0;
        break;
      }
      seen.add(curr);
      path.push(nodeIds[curr]);
      if (curr === dstIdx) break;
      curr = next[curr][dstIdx];
    }
  }

  const found = path.length > 0 && path[path.length - 1] === destination;

  steps.push(
    makeStep(steps.length, {
      type: found ? 'found' : 'unreachable',
      currentNode: found ? destination : undefined,
      visitedNodes: [...visitedK],
      frontierNodes: [],
      distances: cloneDistances(getDistancesFromSource()),
      predecessors: clonePredecessors(getPredecessorsFromSource()),
      description: found
        ? `All-pairs matrix complete: shortest route from ${nodeMap.get(source)?.label} to ${nodeMap.get(destination)?.label} costs ${dist[srcIdx][dstIdx]}.`
        : `No valid path exists from ${nodeMap.get(source)?.label} to ${nodeMap.get(destination)?.label}.`,
      pseudocodeLine: found ? 10 : 11,
      matrixSnapshot: cloneMatrix(dist),
      matrixNodeOrder: [...nodeIds],
    })
  );

  return {
    algorithm: 'floyd-warshall',
    source,
    destination,
    path,
    totalCost: found ? dist[srcIdx][dstIdx] : Infinity,
    hopCount: found ? path.length - 1 : 0,
    visitedNodes: visitedK,
    exploredEdges: Array.from(exploredEdges),
    executionSteps: steps,
    executionTimeMs: performance.now() - startTime,
    status: found ? 'found' : 'unreachable',
  };
}
