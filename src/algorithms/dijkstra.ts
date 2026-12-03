import type { ExecutionStep, NetworkEdge, NetworkNode, SimulationResult } from '../types/network';
import {
  buildActiveGraph,
  cloneDistances,
  clonePredecessors,
  makeStep,
  reconstructPath,
  validateEndpoints,
} from './types';

class MinHeap<T> {
  private heap: { key: number; value: T }[] = [];

  get size(): number {
    return this.heap.length;
  }

  push(key: number, value: T): void {
    this.heap.push({ key, value });
    this.bubbleUp(this.heap.length - 1);
  }

  pop(): { key: number; value: T } | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parent = Math.floor((idx - 1) / 2);
      if (this.heap[parent].key <= this.heap[idx].key) break;
      [this.heap[parent], this.heap[idx]] = [this.heap[idx], this.heap[parent]];
      idx = parent;
    }
  }

  private sinkDown(idx: number): void {
    const len = this.heap.length;
    while (true) {
      let smallest = idx;
      const left = 2 * idx + 1;
      const right = 2 * idx + 2;
      if (left < len && this.heap[left].key < this.heap[smallest].key) {
        smallest = left;
      }
      if (right < len && this.heap[right].key < this.heap[smallest].key) {
        smallest = right;
      }
      if (smallest === idx) break;
      [this.heap[idx], this.heap[smallest]] = [this.heap[smallest], this.heap[idx]];
      idx = smallest;
    }
  }
}

export function runDijkstra(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  source: string,
  destination: string
): SimulationResult {
  const startTime = performance.now();
  const invalid = validateEndpoints('dijkstra', nodes, source, destination);
  if (invalid) return invalid;

  const { nodeMap, adj, activeEdges } = buildActiveGraph(nodes, edges);

  // Dijkstra requires non-negative edge weights
  const negativeEdge = activeEdges.find((e) => e.weight < 0);
  if (negativeEdge) {
    return {
      algorithm: 'dijkstra',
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
      errorMessage:
        'Dijkstra’s algorithm requires non-negative edge weights. Use Bellman-Ford for negative weights.',
    };
  }

  const distances: Record<string, number> = {};
  const predecessors: Record<string, string | null> = {};
  const visited = new Set<string>();
  const exploredEdges = new Set<string>();
  const steps: ExecutionStep[] = [];
  const pq = new MinHeap<string>();
  const frontier = new Set<string>([source]);

  for (const id of nodeMap.keys()) {
    distances[id] = id === source ? 0 : Infinity;
    predecessors[id] = null;
  }

  pq.push(0, source);

  steps.push(
    makeStep(steps.length, {
      type: 'init',
      currentNode: source,
      visitedNodes: [],
      frontierNodes: [source],
      distances: cloneDistances(distances),
      predecessors: clonePredecessors(predecessors),
      description: `Initialize distances: set ${nodeMap.get(source)?.label} = 0 and all other nodes = ∞.`,
      pseudocodeLine: 1,
    })
  );

  while (pq.size > 0) {
    const item = pq.pop()!;
    const u = item.value;
    if (visited.has(u)) continue;

    visited.add(u);
    frontier.delete(u);

    steps.push(
      makeStep(steps.length, {
        type: 'select-node',
        currentNode: u,
        visitedNodes: Array.from(visited),
        frontierNodes: Array.from(frontier),
        distances: cloneDistances(distances),
        predecessors: clonePredecessors(predecessors),
        description: `Select unvisited node ${nodeMap.get(u)?.label} with smallest tentative distance (${distances[u]}).`,
        pseudocodeLine: 4,
      })
    );

    if (u === destination) {
      break;
    }

    const neighbors = adj.get(u) ?? [];
    for (const { nodeId: v, edgeId, weight } of neighbors) {
      if (visited.has(v)) continue;
      exploredEdges.add(edgeId);

      steps.push(
        makeStep(steps.length, {
          type: 'explore-edge',
          currentNode: u,
          activeEdge: edgeId,
          visitedNodes: Array.from(visited),
          frontierNodes: Array.from(frontier),
          distances: cloneDistances(distances),
          predecessors: clonePredecessors(predecessors),
          description: `Inspect link from ${nodeMap.get(u)?.label} to ${nodeMap.get(v)?.label} (weight ${weight}).`,
          pseudocodeLine: 6,
        })
      );

      const alt = distances[u] + weight;
      if (alt < distances[v]) {
        distances[v] = alt;
        predecessors[v] = u;
        frontier.add(v);
        pq.push(alt, v);

        steps.push(
          makeStep(steps.length, {
            type: 'update-distance',
            currentNode: u,
            activeEdge: edgeId,
            visitedNodes: Array.from(visited),
            frontierNodes: Array.from(frontier),
            distances: cloneDistances(distances),
            predecessors: clonePredecessors(predecessors),
            description: `Update ${nodeMap.get(v)?.label} distance to ${alt} via ${nodeMap.get(u)?.label}.`,
            pseudocodeLine: 9,
          })
        );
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
        ? `Shortest route found with total cost ${distances[destination]} (${path.length - 1} hops).`
        : `Destination ${nodeMap.get(destination)?.label} is unreachable from ${nodeMap.get(source)?.label}.`,
      pseudocodeLine: found ? 10 : 11,
    })
  );

  return {
    algorithm: 'dijkstra',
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
