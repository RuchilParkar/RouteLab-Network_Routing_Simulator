import type { AlgorithmId, NetworkEdge, NetworkNode, SimulationResult } from '../types/network';
import { type AStarHeuristic, runAStar } from './aStar';
import { runBellmanFord } from './bellmanFord';
import { runBFS } from './bfs';
import { runDFS } from './dfs';
import { runDijkstra } from './dijkstra';
import { runFloydWarshall } from './floydWarshall';

export { runAStar, type AStarHeuristic } from './aStar';
export { runBellmanFord } from './bellmanFord';
export { runBFS } from './bfs';
export { runDFS } from './dfs';
export { runDijkstra } from './dijkstra';
export { runFloydWarshall } from './floydWarshall';
export { findKShortestPaths } from './yenKShortestPaths';

export function runAlgorithm(
  algorithm: AlgorithmId,
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  source: string,
  destination: string,
  options?: { aStarHeuristic?: AStarHeuristic }
): SimulationResult {
  switch (algorithm) {
    case 'dijkstra':
      return runDijkstra(nodes, edges, source, destination);
    case 'bellman-ford':
      return runBellmanFord(nodes, edges, source, destination);
    case 'bfs':
      return runBFS(nodes, edges, source, destination);
    case 'dfs':
      return runDFS(nodes, edges, source, destination);
    case 'a-star':
      return runAStar(
        nodes,
        edges,
        source,
        destination,
        options?.aStarHeuristic ?? 'euclidean'
      );
    case 'floyd-warshall':
      return runFloydWarshall(nodes, edges, source, destination);
  }
}
