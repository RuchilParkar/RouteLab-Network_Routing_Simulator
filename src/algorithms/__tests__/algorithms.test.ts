import { describe, expect, it } from 'vitest';
import { ALGORITHM_MODULES } from '../../data/algorithmModules';
import { createSampleTopology } from '../../data/sampleNetwork';
import type { AlgorithmId, NetworkEdge, NetworkNode } from '../../types/network';
import {
  findKShortestPaths,
  runAlgorithm,
  runAStar,
  runBellmanFord,
  runBFS,
  runDFS,
  runDijkstra,
  runFloydWarshall,
} from '../index';

describe('RouteLab Algorithm Engine', () => {
  it('calculates optimal cost vs minimum hops on the 6-node, 7-edge sample network', () => {
    const topo = createSampleTopology();
    expect(topo.nodes).toHaveLength(6);
    expect(topo.edges).toHaveLength(7);

    const dijkstra = runDijkstra(topo.nodes, topo.edges, 'n1', 'n6');
    expect(dijkstra.status).toBe('found');
    expect(dijkstra.path).toEqual(['n1', 'n3', 'n4', 'n5', 'n6']);
    expect(dijkstra.totalCost).toBe(9);
    expect(dijkstra.hopCount).toBe(4);

    const bellman = runBellmanFord(topo.nodes, topo.edges, 'n1', 'n6');
    expect(bellman.status).toBe('found');
    expect(bellman.totalCost).toBe(9);
    expect(bellman.path).toEqual(['n1', 'n3', 'n4', 'n5', 'n6']);

    const floyd = runFloydWarshall(topo.nodes, topo.edges, 'n1', 'n6');
    expect(floyd.status).toBe('found');
    expect(floyd.totalCost).toBe(9);

    const astar = runAStar(topo.nodes, topo.edges, 'n1', 'n6', 'euclidean');
    expect(astar.status).toBe('found');
    expect(astar.totalCost).toBe(9);

    // BFS minimizes hops (n1 -> n2 -> n6 is 2 hops, weight 19)
    const bfs = runBFS(topo.nodes, topo.edges, 'n1', 'n6');
    expect(bfs.status).toBe('found');
    expect(bfs.hopCount).toBe(2);
    expect(bfs.path).toEqual(['n1', 'n2', 'n6']);
    expect(bfs.totalCost).toBe(19);

    // DFS reaches destination
    const dfs = runDFS(topo.nodes, topo.edges, 'n1', 'n6');
    expect(dfs.status).toBe('found');
    expect(dfs.path[0]).toBe('n1');
    expect(dfs.path[dfs.path.length - 1]).toBe('n6');
  });

  it('handles disconnected graphs gracefully across all algorithms', () => {
    const nodes: NetworkNode[] = [
      { id: 'a', label: 'A', type: 'computer', position: { x: 0, y: 0 }, status: 'active' },
      { id: 'b', label: 'B', type: 'router', position: { x: 100, y: 0 }, status: 'active' },
      { id: 'c', label: 'C', type: 'server', position: { x: 200, y: 0 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 'a', target: 'b', weight: 5, latency: 5, bandwidth: 100, status: 'active', directed: false },
    ];

    for (const runner of [runDijkstra, runBellmanFord, runBFS, runDFS, runAStar, runFloydWarshall]) {
      const res = runner(nodes, edges, 'a', 'c');
      expect(res.status).toBe('unreachable');
      expect(res.path).toEqual([]);
      expect(res.totalCost).toBe(Infinity);
    }
  });

  it('ignores failed nodes and failed/disabled edges and recalculates route', () => {
    const topo = createSampleTopology();
    // Fail node n3 -> shortest path n1-n3-n4-n5-n6 is blocked; next best is n1-n2-n4-n5-n6 (cost 14)
    const nodesWithFailure = topo.nodes.map((n) =>
      n.id === 'n3' ? { ...n, status: 'failed' as const } : n
    );
    const res1 = runDijkstra(nodesWithFailure, topo.edges, 'n1', 'n6');
    expect(res1.status).toBe('found');
    expect(res1.path).toEqual(['n1', 'n2', 'n4', 'n5', 'n6']);
    expect(res1.totalCost).toBe(14);

    // Fail edge e4 (n2-n4) as well -> only n1-n2-n6 (cost 19) remains
    const edgesWithFailure = topo.edges.map((e) =>
      e.id === 'e4' ? { ...e, status: 'failed' as const } : e
    );
    const res2 = runDijkstra(nodesWithFailure, edgesWithFailure, 'n1', 'n6');
    expect(res2.status).toBe('found');
    expect(res2.path).toEqual(['n1', 'n2', 'n6']);
    expect(res2.totalCost).toBe(19);
  });

  it('handles equal-cost routes deterministically without loops', () => {
    const nodes: NetworkNode[] = [
      { id: 's', label: 'S', type: 'computer', position: { x: 0, y: 0 }, status: 'active' },
      { id: 'a', label: 'A', type: 'router', position: { x: 100, y: -50 }, status: 'active' },
      { id: 'b', label: 'B', type: 'router', position: { x: 100, y: 50 }, status: 'active' },
      { id: 'd', label: 'D', type: 'server', position: { x: 200, y: 0 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 's', target: 'a', weight: 5, latency: 5, bandwidth: 100, status: 'active', directed: false },
      { id: 'e2', source: 'a', target: 'd', weight: 5, latency: 5, bandwidth: 100, status: 'active', directed: false },
      { id: 'e3', source: 's', target: 'b', weight: 5, latency: 5, bandwidth: 100, status: 'active', directed: false },
      { id: 'e4', source: 'b', target: 'd', weight: 5, latency: 5, bandwidth: 100, status: 'active', directed: false },
    ];

    const res = runDijkstra(nodes, edges, 's', 'd');
    expect(res.status).toBe('found');
    expect(res.totalCost).toBe(10);
    expect(res.path).toHaveLength(3);

    const kPaths = findKShortestPaths(nodes, edges, 's', 'd', 3);
    expect(kPaths).toHaveLength(2);
    expect(kPaths[0].totalCost).toBe(10);
    expect(kPaths[1].totalCost).toBe(10);
    expect(kPaths[0].path).not.toEqual(kPaths[1].path);
  });

  it('supports negative edge weights in Bellman-Ford & Floyd-Warshall, and rejects in Dijkstra', () => {
    const nodes: NetworkNode[] = [
      { id: 's', label: 'S', type: 'computer', position: { x: 0, y: 0 }, status: 'active' },
      { id: 'a', label: 'A', type: 'router', position: { x: 100, y: 0 }, status: 'active' },
      { id: 'b', label: 'B', type: 'router', position: { x: 100, y: 100 }, status: 'active' },
      { id: 'd', label: 'D', type: 'server', position: { x: 200, y: 0 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 's', target: 'a', weight: 6, latency: 5, bandwidth: 100, status: 'active', directed: true },
      { id: 'e2', source: 'a', target: 'b', weight: -4, latency: 5, bandwidth: 100, status: 'active', directed: true },
      { id: 'e3', source: 'b', target: 'd', weight: 2, latency: 5, bandwidth: 100, status: 'active', directed: true },
      { id: 'e4', source: 's', target: 'd', weight: 7, latency: 5, bandwidth: 100, status: 'active', directed: true },
    ];

    const dijkstra = runDijkstra(nodes, edges, 's', 'd');
    expect(dijkstra.status).toBe('invalid-input');

    const bellman = runBellmanFord(nodes, edges, 's', 'd');
    expect(bellman.status).toBe('found');
    expect(bellman.path).toEqual(['s', 'a', 'b', 'd']);
    expect(bellman.totalCost).toBe(4);

    const floyd = runFloydWarshall(nodes, edges, 's', 'd');
    expect(floyd.status).toBe('found');
    expect(floyd.path).toEqual(['s', 'a', 'b', 'd']);
    expect(floyd.totalCost).toBe(4);
  });

  it('detects negative-weight cycles in Bellman-Ford and Floyd-Warshall', () => {
    const nodes: NetworkNode[] = [
      { id: 's', label: 'S', type: 'computer', position: { x: 0, y: 0 }, status: 'active' },
      { id: 'a', label: 'A', type: 'router', position: { x: 100, y: 0 }, status: 'active' },
      { id: 'b', label: 'B', type: 'router', position: { x: 200, y: 0 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 's', target: 'a', weight: 1, latency: 5, bandwidth: 100, status: 'active', directed: true },
      { id: 'e2', source: 'a', target: 'b', weight: -3, latency: 5, bandwidth: 100, status: 'active', directed: true },
      { id: 'e3', source: 'b', target: 'a', weight: 1, latency: 5, bandwidth: 100, status: 'active', directed: true },
    ];

    const bellman = runBellmanFord(nodes, edges, 's', 'b');
    expect(bellman.status).toBe('negative-cycle');

    const floyd = runFloydWarshall(nodes, edges, 's', 'b');
    expect(floyd.status).toBe('negative-cycle');
  });

  it('computes ranked loopless K-shortest paths via Yen’s algorithm', () => {
    const topo = createSampleTopology();
    const paths = findKShortestPaths(topo.nodes, topo.edges, 'n1', 'n6', 5);
    expect(paths.length).toBeGreaterThanOrEqual(3);
    expect(paths[0].path).toEqual(['n1', 'n3', 'n4', 'n5', 'n6']);
    expect(paths[0].totalCost).toBe(9);
    expect(paths[1].path).toEqual(['n1', 'n2', 'n4', 'n5', 'n6']);
    expect(paths[1].totalCost).toBe(14);
    expect(paths[2].path).toEqual(['n1', 'n2', 'n6']);
    expect(paths[2].totalCost).toBe(19);

    // Ensure sorted and loopless
    for (let i = 0; i < paths.length; i++) {
      expect(new Set(paths[i].path).size).toBe(paths[i].path.length);
      if (i > 0) {
        expect(paths[i].totalCost).toBeGreaterThanOrEqual(paths[i - 1].totalCost);
      }
    }
  });

  it('handles source equals destination and invalid inputs', () => {
    const topo = createSampleTopology();

    for (const runner of [runDijkstra, runBellmanFord, runBFS, runDFS, runAStar, runFloydWarshall]) {
      const same = runner(topo.nodes, topo.edges, 'n1', 'n1');
      expect(same.status).toBe('found');
      expect(same.path).toEqual(['n1']);
      expect(same.totalCost).toBe(0);
      expect(same.hopCount).toBe(0);

      const missing = runner(topo.nodes, topo.edges, 'nonexistent', 'n6');
      expect(missing.status).toBe('invalid-input');
      expect(missing.path).toEqual([]);
    }
  });

  it('records visual execution step sequence matching final result', () => {
    const topo = createSampleTopology();
    const res = runDijkstra(topo.nodes, topo.edges, 'n1', 'n6');
    expect(res.executionSteps.length).toBeGreaterThan(2);
    expect(res.executionSteps[0].type).toBe('init');
    const lastStep = res.executionSteps[res.executionSteps.length - 1];
    expect(lastStep.type).toBe('found');
    expect(lastStep.distances['n6']).toBe(res.totalCost);
    expect(lastStep.visitedNodes).toEqual(res.visitedNodes);
  });

  it('keeps DFS path and totalCost consistent on graphs with cross-edges', () => {
    const nodes: NetworkNode[] = [
      { id: 's', label: 'S', type: 'computer', position: { x: 0, y: 0 }, status: 'active' },
      { id: 'a', label: 'A', type: 'router', position: { x: 100, y: 0 }, status: 'active' },
      { id: 'b', label: 'B', type: 'router', position: { x: 100, y: 100 }, status: 'active' },
      { id: 'd', label: 'D', type: 'server', position: { x: 200, y: 0 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 's', target: 'a', weight: 10, latency: 5, bandwidth: 100, status: 'active', directed: true },
      { id: 'e2', source: 's', target: 'b', weight: 1, latency: 5, bandwidth: 100, status: 'active', directed: true },
      { id: 'e3', source: 'b', target: 'a', weight: 2, latency: 5, bandwidth: 100, status: 'active', directed: true },
      { id: 'e4', source: 'a', target: 'd', weight: 4, latency: 5, bandwidth: 100, status: 'active', directed: true },
    ];
    const dfs = runDFS(nodes, edges, 's', 'd');
    expect(dfs.status).toBe('found');
    expect(dfs.path).toEqual(['s', 'b', 'a', 'd']);
    expect(dfs.totalCost).toBe(7); // 1 + 2 + 4
  });

  it('guarantees A* optimality even with small edge weights across large pixel distances', () => {
    const nodes: NetworkNode[] = [
      { id: 's', label: 'S', type: 'computer', position: { x: 0, y: 0 }, status: 'active' },
      { id: 'a', label: 'A', type: 'router', position: { x: 1000, y: 0 }, status: 'active' },
      { id: 'b', label: 'B', type: 'router', position: { x: 500, y: 400 }, status: 'active' },
      { id: 'd', label: 'D', type: 'server', position: { x: 1200, y: 0 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 's', target: 'a', weight: 1, latency: 5, bandwidth: 100, status: 'active', directed: false },
      { id: 'e2', source: 'a', target: 'd', weight: 1, latency: 5, bandwidth: 100, status: 'active', directed: false },
      { id: 'e3', source: 's', target: 'b', weight: 3, latency: 5, bandwidth: 100, status: 'active', directed: false },
      { id: 'e4', source: 'b', target: 'd', weight: 3, latency: 5, bandwidth: 100, status: 'active', directed: false },
    ];
    const astar = runAStar(nodes, edges, 's', 'd', 'euclidean');
    expect(astar.status).toBe('found');
    expect(astar.totalCost).toBe(2);
    expect(astar.path).toEqual(['s', 'a', 'd']);
  });

  it('aligns every algorithm step pseudocodeLine with ALGORITHM_MODULES pseudocode bounds', () => {
    const topo = createSampleTopology();
    const algos: AlgorithmId[] = [
      'dijkstra',
      'bellman-ford',
      'bfs',
      'dfs',
      'a-star',
      'floyd-warshall',
    ];

    for (const algo of algos) {
      const res = runAlgorithm(algo, topo.nodes, topo.edges, 'n1', 'n6');
      const maxLines = ALGORITHM_MODULES[algo].pseudocode.length;
      expect(res.status).toBe('found');
      expect(res.executionSteps.length).toBeGreaterThan(0);

      for (const step of res.executionSteps) {
        expect(step.pseudocodeLine).toBeGreaterThanOrEqual(1);
        expect(step.pseudocodeLine).toBeLessThanOrEqual(maxLines);
      }

      const lastStep = res.executionSteps[res.executionSteps.length - 1];
      expect(lastStep.type).toBe('found');
      expect(lastStep.visitedNodes).toEqual(res.visitedNodes);
    }
  });
});
