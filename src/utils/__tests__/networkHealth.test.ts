import { describe, expect, it } from 'vitest';
import { createSampleTopology } from '../../data/sampleNetwork';
import type { NetworkEdge, NetworkNode } from '../../types/network';
import { analyzeNetworkHealth } from '../networkHealth';

describe('Network Health Check Analyzer', () => {
  it('reports healthy fully connected topology with reachable endpoints', () => {
    const sample = createSampleTopology();
    const report = analyzeNetworkHealth(sample.nodes, sample.edges, 'n1', 'n6');

    expect(report.totalNodes).toBe(6);
    expect(report.totalConnections).toBe(7);
    expect(report.componentCount).toBe(1);
    expect(report.isolatedNodeIds).toEqual([]);
    expect(report.disconnectedComponentIds).toEqual([]);
    expect(report.endpointsReachable).toBe(true);
    expect(report.connectivityStatus).toBe('healthy');
    expect(report.statusLabel).toBe('Fully connected');
  });

  it('detects isolated nodes with zero active connections', () => {
    const nodes: NetworkNode[] = [
      { id: 'a', label: 'Router-A', type: 'router', position: { x: 0, y: 0 }, status: 'active' },
      { id: 'b', label: 'Router-B', type: 'router', position: { x: 120, y: 0 }, status: 'active' },
      { id: 'iso1', label: 'Orphan-1', type: 'computer', position: { x: 240, y: 120 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 'a', target: 'b', weight: 4, latency: 5, bandwidth: 1000, status: 'active', directed: false },
    ];

    const report = analyzeNetworkHealth(nodes, edges, 'a', 'iso1');
    expect(report.totalNodes).toBe(3);
    expect(report.totalConnections).toBe(1);
    expect(report.componentCount).toBe(2);
    expect(report.isolatedNodeIds).toEqual(['iso1']);
    expect(report.endpointsReachable).toBe(false);
    expect(report.connectivityStatus).toBe('error');
    expect(report.suggestions.some((s) => s.includes('Orphan-1'))).toBe(true);
  });

  it('detects multiple disconnected components and provides bridge suggestions', () => {
    const nodes: NetworkNode[] = [
      { id: 'a', label: 'East-1', type: 'computer', position: { x: 0, y: 0 }, status: 'active' },
      { id: 'b', label: 'East-2', type: 'router', position: { x: 120, y: 0 }, status: 'active' },
      { id: 'c', label: 'East-3', type: 'server', position: { x: 240, y: 0 }, status: 'active' },
      { id: 'd', label: 'West-1', type: 'router', position: { x: 0, y: 180 }, status: 'active' },
      { id: 'e', label: 'West-2', type: 'server', position: { x: 120, y: 180 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 'a', target: 'b', weight: 2, latency: 4, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e2', source: 'b', target: 'c', weight: 3, latency: 4, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e3', source: 'd', target: 'e', weight: 5, latency: 8, bandwidth: 1000, status: 'active', directed: false },
    ];

    const report = analyzeNetworkHealth(nodes, edges, 'a', 'e');
    expect(report.totalNodes).toBe(5);
    expect(report.totalConnections).toBe(3);
    expect(report.componentCount).toBe(2);
    expect(report.isolatedNodeIds).toEqual([]);
    expect(report.primaryComponentIds).toHaveLength(3);
    expect(report.disconnectedComponentIds.sort()).toEqual(['d', 'e']);
    expect(report.endpointsReachable).toBe(false);
    expect(report.connectivityStatus).toBe('error');
    expect(report.suggestions.some((s) => s.includes('bridge'))).toBe(true);
  });

  it('handles empty network safely', () => {
    const report = analyzeNetworkHealth([], [], '', '');
    expect(report.totalNodes).toBe(0);
    expect(report.totalConnections).toBe(0);
    expect(report.componentCount).toBe(0);
    expect(report.isolatedNodeIds).toEqual([]);
    expect(report.endpointsReachable).toBeNull();
    expect(report.connectivityStatus).toBe('warning');
    expect(report.statusLabel).toBe('Empty network');
    expect(report.suggestions.length).toBeGreaterThan(0);
  });

  it('handles single-node network safely', () => {
    const nodes: NetworkNode[] = [
      { id: 'solo', label: 'Solo-Node', type: 'router', position: { x: 100, y: 100 }, status: 'active' },
    ];
    const report = analyzeNetworkHealth(nodes, [], 'solo', 'solo');

    expect(report.totalNodes).toBe(1);
    expect(report.totalConnections).toBe(0);
    expect(report.componentCount).toBe(1);
    expect(report.isolatedNodeIds).toEqual(['solo']);
    expect(report.endpointsReachable).toBe(true);
    expect(report.connectivityStatus).toBe('warning');
    expect(report.statusLabel).toBe('Single-node network');
    expect(report.suggestions.some((s) => s.includes('Solo-Node'))).toBe(true);
  });

  it('checks directed reachability when edges explicitly define one-way direction', () => {
    const nodes: NetworkNode[] = [
      { id: 'a', label: 'A', type: 'computer', position: { x: 0, y: 0 }, status: 'active' },
      { id: 'b', label: 'B', type: 'server', position: { x: 200, y: 0 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 'a', target: 'b', weight: 3, latency: 5, bandwidth: 1000, status: 'active', directed: true },
    ];

    const forward = analyzeNetworkHealth(nodes, edges, 'a', 'b');
    expect(forward.componentCount).toBe(1);
    expect(forward.endpointsReachable).toBe(true);
    expect(forward.connectivityStatus).toBe('healthy');

    const reverse = analyzeNetworkHealth(nodes, edges, 'b', 'a');
    expect(reverse.componentCount).toBe(1);
    expect(reverse.endpointsReachable).toBe(false);
    expect(reverse.connectivityStatus).toBe('error');
    expect(reverse.suggestions.some((s) => s.includes('one-way'))).toBe(true);
  });
});

describe('Network Connectivity Score', () => {
  const mkNode = (id: string): NetworkNode => ({
    id,
    label: id.toUpperCase(),
    type: 'router',
    position: { x: 0, y: 0 },
    status: 'active',
  });

  const mkEdge = (id: string, source: string, target: string): NetworkEdge => ({
    id,
    source,
    target,
    weight: 4,
    latency: 5,
    bandwidth: 1000,
    status: 'active',
    directed: false,
  });

  it('returns 100% for a fully connected graph', () => {
    const sample = createSampleTopology();
    const report = analyzeNetworkHealth(sample.nodes, sample.edges, 'n1', 'n6');

    expect(report.totalPossiblePairs).toBe(15);
    expect(report.reachablePairs).toBe(15);
    expect(report.connectivityScore).toBe(100);
    expect(report.connectivityScoreLabel).toBe('100%');
  });

  it('calculates exact score for two disconnected components', () => {
    const nodes = ['a', 'b', 'c', 'd', 'e'].map(mkNode);
    const edges = [mkEdge('e1', 'a', 'b'), mkEdge('e2', 'b', 'c'), mkEdge('e3', 'd', 'e')];
    const report = analyzeNetworkHealth(nodes, edges);

    // Total pairs = 5*4/2 = 10; reachable = 3*2/2 + 2*1/2 = 4 => 40%
    expect(report.componentCount).toBe(2);
    expect(report.totalPossiblePairs).toBe(10);
    expect(report.reachablePairs).toBe(4);
    expect(report.connectivityScore).toBe(40);
    expect(report.connectivityScoreLabel).toBe('40%');
  });

  it('calculates partial and 0% scores for graphs with multiple isolated nodes', () => {
    const nodes = ['a', 'b', 'iso1', 'iso2'].map(mkNode);

    const partial = analyzeNetworkHealth(nodes, [mkEdge('e1', 'a', 'b')]);
    // Total pairs = 4*3/2 = 6; reachable = 1 => 16.7%
    expect(partial.isolatedNodeIds).toEqual(['iso1', 'iso2']);
    expect(partial.totalPossiblePairs).toBe(6);
    expect(partial.reachablePairs).toBe(1);
    expect(partial.connectivityScore).toBe(16.7);
    expect(partial.connectivityScoreLabel).toBe('16.7%');

    const zero = analyzeNetworkHealth(nodes, []);
    expect(zero.isolatedNodeIds).toHaveLength(4);
    expect(zero.totalPossiblePairs).toBe(6);
    expect(zero.reachablePairs).toBe(0);
    expect(zero.connectivityScore).toBe(0);
    expect(zero.connectivityScoreLabel).toBe('0%');
  });

  it('returns N/A for empty graph', () => {
    const report = analyzeNetworkHealth([], []);
    expect(report.totalPossiblePairs).toBe(0);
    expect(report.reachablePairs).toBe(0);
    expect(report.connectivityScore).toBeNull();
    expect(report.connectivityScoreLabel).toBe('N/A');
  });

  it('returns N/A for single-node graph', () => {
    const report = analyzeNetworkHealth([mkNode('solo')], []);
    expect(report.totalPossiblePairs).toBe(0);
    expect(report.reachablePairs).toBe(0);
    expect(report.connectivityScore).toBeNull();
    expect(report.connectivityScoreLabel).toBe('N/A');
  });

  it('updates score after adding an edge, deleting an edge, and deleting a node', () => {
    const baseNodes = ['a', 'b', 'c', 'd'].map(mkNode);
    const splitEdges = [mkEdge('e1', 'a', 'b'), mkEdge('e2', 'c', 'd')];

    // Before bridge edge: 2 components of size 2 => 2/6 = 33.3%
    const beforeAdd = analyzeNetworkHealth(baseNodes, splitEdges);
    expect(beforeAdd.reachablePairs).toBe(2);
    expect(beforeAdd.totalPossiblePairs).toBe(6);
    expect(beforeAdd.connectivityScore).toBe(33.3);

    // 6. After adding bridge edge (b-c): all 4 nodes connected => 6/6 = 100%
    const mergedEdges = [...splitEdges, mkEdge('e3', 'b', 'c')];
    const afterAdd = analyzeNetworkHealth(baseNodes, mergedEdges);
    expect(afterAdd.componentCount).toBe(1);
    expect(afterAdd.reachablePairs).toBe(6);
    expect(afterAdd.connectivityScore).toBe(100);
    expect(afterAdd.connectivityScoreLabel).toBe('100%');

    // 7. After deleting bridge edge (b-c) & one link (c-d): 1/6 = 16.7%
    const afterDeleteEdge = analyzeNetworkHealth(baseNodes, [mkEdge('e1', 'a', 'b')]);
    expect(afterDeleteEdge.componentCount).toBe(3);
    expect(afterDeleteEdge.isolatedNodeIds).toEqual(['c', 'd']);
    expect(afterDeleteEdge.reachablePairs).toBe(1);
    expect(afterDeleteEdge.connectivityScore).toBe(16.7);

    // 8. After deleting node 'd' (and re-checking remaining 3 nodes a-b + isolated c): 1/3 = 33.3%
    const threeNodes = baseNodes.filter((n) => n.id !== 'd');
    const afterDeleteNode = analyzeNetworkHealth(threeNodes, [mkEdge('e1', 'a', 'b')]);
    expect(afterDeleteNode.totalNodes).toBe(3);
    expect(afterDeleteNode.totalPossiblePairs).toBe(3);
    expect(afterDeleteNode.reachablePairs).toBe(1);
    expect(afterDeleteNode.connectivityScore).toBe(33.3);

    // Deleting isolated node 'c' leaves 2 connected nodes: 1/1 = 100%
    const twoConnected = threeNodes.filter((n) => n.id !== 'c');
    const afterDeleteIsolated = analyzeNetworkHealth(twoConnected, [mkEdge('e1', 'a', 'b')]);
    expect(afterDeleteIsolated.totalPossiblePairs).toBe(1);
    expect(afterDeleteIsolated.reachablePairs).toBe(1);
    expect(afterDeleteIsolated.connectivityScore).toBe(100);
  });
});
