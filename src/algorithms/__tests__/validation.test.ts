import { describe, expect, it } from 'vitest';
import type { AlgorithmId, NetworkEdge, NetworkNode, SimulationResult } from '../../types/network';
import { findKShortestPaths, runAlgorithm } from '../index';

function assertValidFoundResult(
  res: SimulationResult,
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  source: string,
  destination: string
) {
  expect(res.status).toBe('found');
  expect(res.path.length).toBeGreaterThanOrEqual(1);
  expect(res.path[0]).toBe(source);
  expect(res.path[res.path.length - 1]).toBe(destination);
  // Loopless
  expect(new Set(res.path).size).toBe(res.path.length);
  expect(res.hopCount).toBe(res.path.length - 1);

  const activeNodeSet = new Set(
    nodes.filter((n) => n.status === 'active').map((n) => n.id)
  );
  for (const id of res.path) {
    expect(activeNodeSet.has(id)).toBe(true);
  }

  // Verify every hop corresponds to an active edge and compute true weight sum
  let computedCost = 0;
  for (let i = 0; i < res.path.length - 1; i++) {
    const u = res.path[i];
    const v = res.path[i + 1];
    const matching = edges.filter(
      (e) =>
        e.status === 'active' &&
        ((e.source === u && e.target === v) ||
          (!e.directed && e.source === v && e.target === u))
    );
    expect(matching.length).toBeGreaterThan(0);
    computedCost += Math.min(...matching.map((e) => e.weight));
  }

  expect(res.totalCost).toBe(computedCost);
}

const ALL_ALGOS: AlgorithmId[] = [
  'dijkstra',
  'bellman-ford',
  'bfs',
  'dfs',
  'a-star',
  'floyd-warshall',
];

const WEIGHTED_OPTIMAL_ALGOS: AlgorithmId[] = [
  'dijkstra',
  'bellman-ford',
  'a-star',
  'floyd-warshall',
];

describe('Exhaustive Algorithm Validation', () => {
  it('handles zero-weight edges and zero-weight cycles without infinite loops', () => {
    const nodes: NetworkNode[] = [
      { id: 's', label: 'S', type: 'computer', position: { x: 0, y: 100 }, status: 'active' },
      { id: 'a', label: 'A', type: 'router', position: { x: 150, y: 0 }, status: 'active' },
      { id: 'b', label: 'B', type: 'router', position: { x: 150, y: 200 }, status: 'active' },
      { id: 'c', label: 'C', type: 'router', position: { x: 300, y: 100 }, status: 'active' },
      { id: 'd', label: 'D', type: 'server', position: { x: 450, y: 100 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 's', target: 'a', weight: 0, latency: 1, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e2', source: 'a', target: 'b', weight: 0, latency: 1, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e3', source: 'b', target: 's', weight: 0, latency: 1, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e4', source: 'b', target: 'c', weight: 0, latency: 1, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e5', source: 'c', target: 'd', weight: 3, latency: 5, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e6', source: 'a', target: 'd', weight: 10, latency: 10, bandwidth: 1000, status: 'active', directed: false },
    ];

    for (const algo of ALL_ALGOS) {
      const res = runAlgorithm(algo, nodes, edges, 's', 'd');
      assertValidFoundResult(res, nodes, edges, 's', 'd');
    }

    for (const algo of WEIGHTED_OPTIMAL_ALGOS) {
      const res = runAlgorithm(algo, nodes, edges, 's', 'd');
      expect(res.totalCost).toBe(3);
    }

    const yen = findKShortestPaths(nodes, edges, 's', 'd', 5);
    expect(yen.length).toBeGreaterThanOrEqual(2);
    expect(yen[0].totalCost).toBe(3);
    // All Yen paths must be loopless and strictly non-decreasing in cost
    for (let i = 0; i < yen.length; i++) {
      expect(new Set(yen[i].path).size).toBe(yen[i].path.length);
      if (i > 0) expect(yen[i].totalCost).toBeGreaterThanOrEqual(yen[i - 1].totalCost);
    }
  });

  it('handles parallel / duplicate edges and selects cheapest link', () => {
    const nodes: NetworkNode[] = [
      { id: 's', label: 'S', type: 'computer', position: { x: 0, y: 0 }, status: 'active' },
      { id: 'm', label: 'M', type: 'router', position: { x: 200, y: 0 }, status: 'active' },
      { id: 'd', label: 'D', type: 'server', position: { x: 400, y: 0 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 's', target: 'm', weight: 9, latency: 10, bandwidth: 100, status: 'active', directed: false },
      { id: 'e2', source: 's', target: 'm', weight: 2, latency: 4, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e3', source: 'm', target: 'd', weight: 5, latency: 6, bandwidth: 500, status: 'active', directed: false },
      { id: 'e4', source: 'm', target: 'd', weight: 1, latency: 2, bandwidth: 1000, status: 'active', directed: false },
    ];

    for (const algo of WEIGHTED_OPTIMAL_ALGOS) {
      const res = runAlgorithm(algo, nodes, edges, 's', 'd');
      assertValidFoundResult(res, nodes, edges, 's', 'd');
      expect(res.totalCost).toBe(3);
      expect(res.path).toEqual(['s', 'm', 'd']);
    }
  });

  it('handles cyclic graphs with cross-edges and failed links', () => {
    const nodes: NetworkNode[] = [
      { id: 'n1', label: 'N1', type: 'computer', position: { x: 0, y: 100 }, status: 'active' },
      { id: 'n2', label: 'N2', type: 'router', position: { x: 150, y: 0 }, status: 'active' },
      { id: 'n3', label: 'N3', type: 'router', position: { x: 150, y: 200 }, status: 'active' },
      { id: 'n4', label: 'N4', type: 'router', position: { x: 300, y: 0 }, status: 'active' },
      { id: 'n5', label: 'N5', type: 'router', position: { x: 300, y: 200 }, status: 'active' },
      { id: 'n6', label: 'N6', type: 'server', position: { x: 450, y: 100 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 'n1', target: 'n2', weight: 3, latency: 5, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e2', source: 'n1', target: 'n3', weight: 1, latency: 5, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e3', source: 'n2', target: 'n3', weight: 1, latency: 5, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e4', source: 'n2', target: 'n4', weight: 4, latency: 5, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e5', source: 'n3', target: 'n5', weight: 10, latency: 5, bandwidth: 1000, status: 'failed', directed: false },
      { id: 'e6', source: 'n4', target: 'n5', weight: 2, latency: 5, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e7', source: 'n4', target: 'n6', weight: 6, latency: 5, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e8', source: 'n5', target: 'n6', weight: 1, latency: 5, bandwidth: 1000, status: 'active', directed: false },
    ];

    // Best route: n1 -> n3 (1) -> n2 (1) -> n4 (4) -> n5 (2) -> n6 (1) = 9
    for (const algo of ALL_ALGOS) {
      const res = runAlgorithm(algo, nodes, edges, 'n1', 'n6');
      assertValidFoundResult(res, nodes, edges, 'n1', 'n6');
    }
    for (const algo of WEIGHTED_OPTIMAL_ALGOS) {
      const res = runAlgorithm(algo, nodes, edges, 'n1', 'n6');
      expect(res.totalCost).toBe(9);
      expect(res.path).toEqual(['n1', 'n3', 'n2', 'n4', 'n5', 'n6']);
    }

    const bfs = runAlgorithm('bfs', nodes, edges, 'n1', 'n6');
    expect(bfs.hopCount).toBe(3); // n1 -> n2 -> n4 -> n6 (3 hops, cost 13)
    expect(bfs.totalCost).toBe(13);

    const yen = findKShortestPaths(nodes, edges, 'n1', 'n6', 4);
    expect(yen.length).toBeGreaterThanOrEqual(3);
    expect(yen[0].totalCost).toBe(9);
    // Ensure no duplicate paths in Yen's output
    const keys = yen.map((p) => p.path.join('->'));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('returns unreachable on disconnected partitions across all algorithms and Yen', () => {
    const nodes: NetworkNode[] = [
      { id: 'a', label: 'A', type: 'computer', position: { x: 0, y: 0 }, status: 'active' },
      { id: 'b', label: 'B', type: 'router', position: { x: 100, y: 0 }, status: 'active' },
      { id: 'c', label: 'C', type: 'router', position: { x: 200, y: 0 }, status: 'active' },
      { id: 'd', label: 'D', type: 'server', position: { x: 300, y: 0 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 'a', target: 'b', weight: 2, latency: 5, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e2', source: 'c', target: 'd', weight: 2, latency: 5, bandwidth: 1000, status: 'active', directed: false },
    ];

    for (const algo of ALL_ALGOS) {
      const res = runAlgorithm(algo, nodes, edges, 'a', 'd');
      expect(res.status).toBe('unreachable');
      expect(res.path).toEqual([]);
      expect(res.totalCost).toBe(Infinity);
    }

    expect(findKShortestPaths(nodes, edges, 'a', 'd', 5)).toEqual([]);
  });
});
