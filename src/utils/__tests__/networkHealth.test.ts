import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleTopology } from '../../data/sampleNetwork';
import { useRouteLabStore } from '../../store/useRouteLabStore';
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

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('Node Degree Analysis', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    useRouteLabStore.getState().resetToSampleTopology();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('handles empty and single-node graphs safely', () => {
    const empty = analyzeNetworkHealth([], []).degreeAnalysis;
    expect(empty.nodeDegrees).toEqual([]);
    expect(empty.highestDegree).toBeNull();
    expect(empty.lowestDegree).toBeNull();
    expect(empty.averageDegree).toBeNull();
    expect(empty.averageDegreeLabel).toBe('N/A');
    expect(empty.isolatedCount).toBe(0);

    const soloNode: NetworkNode = {
      id: 'solo',
      label: 'Solo-FW',
      type: 'firewall',
      position: { x: 0, y: 0 },
      status: 'active',
    };
    const single = analyzeNetworkHealth([soloNode], []).degreeAnalysis;
    expect(single.nodeDegrees).toHaveLength(1);
    expect(single.nodeDegrees[0]).toMatchObject({
      nodeId: 'solo',
      label: 'Solo-FW',
      deviceType: 'firewall',
      degree: 0,
      isIsolated: true,
      isHighest: true,
      isLowest: true,
    });
    expect(single.highestDegree).toBe(0);
    expect(single.lowestDegree).toBe(0);
    expect(single.averageDegreeLabel).toBe('0');
    expect(single.isolatedCount).toBe(1);
  });

  it('calculates degrees, highest/lowest/average insights, and isolated counts across device types', () => {
    const nodes: NetworkNode[] = [
      { id: 'sw1', label: 'Core-SW', type: 'switch', position: { x: 200, y: 100 }, status: 'active' },
      { id: 'r1', label: 'Edge-R', type: 'router', position: { x: 100, y: 100 }, status: 'active' },
      { id: 'fw1', label: 'Perimeter-FW', type: 'firewall', position: { x: 300, y: 100 }, status: 'active' },
      { id: 'srv1', label: 'App-SRV', type: 'server', position: { x: 200, y: 200 }, status: 'active' },
      { id: 'pc1', label: 'User-PC', type: 'pc', position: { x: 50, y: 220 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 'sw1', target: 'r1', weight: 2, latency: 2, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e2', source: 'sw1', target: 'fw1', weight: 3, latency: 3, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e3', source: 'sw1', target: 'srv1', weight: 1, latency: 1, bandwidth: 1000, status: 'active', directed: false },
    ];

    const da = analyzeNetworkHealth(nodes, edges).degreeAnalysis;
    expect(da.highestDegree).toBe(3);
    expect(da.highestDegreeNodeIds).toEqual(['sw1']);
    expect(da.lowestDegree).toBe(0);
    expect(da.lowestDegreeNodeIds).toEqual(['pc1']);
    expect(da.isolatedCount).toBe(1);
    // Sum = 3 + 1 + 1 + 1 + 0 = 6 => avg = 1.2
    expect(da.averageDegree).toBe(1.2);
    expect(da.averageDegreeLabel).toBe('1.2');
    expect(da.nodeDegrees[0]).toMatchObject({
      nodeId: 'sw1',
      deviceType: 'switch',
      degree: 3,
      isHighest: true,
    });
  });

  it('updates degrees dynamically when adding/deleting nodes and edges via store', () => {
    const store = useRouteLabStore.getState();
    const initialTopo = store.getActiveTopology();
    const initialDa = analyzeNetworkHealth(initialTopo.nodes, initialTopo.edges).degreeAnalysis;
    // Sample 6-node, 7-edge backbone => total degree sum = 14, avg = 2.3, top = 3 (n2, n4)
    expect(initialDa.highestDegree).toBe(3);
    expect(initialDa.highestDegreeNodeIds.sort()).toEqual(['n2', 'n4']);
    expect(initialDa.averageDegree).toBe(2.3);

    // Add a Switch node + connect two links -> swId becomes deg 2
    const swId = store.addNode('switch', { x: 400, y: 400 }, 'Core-SW');
    const e1 = store.addEdge(swId, 'n1', 3);
    const e2 = store.addEdge(swId, 'n4', 2);
    expect(e1).toBeTruthy();
    expect(e2).toBeTruthy();

    let topo = useRouteLabStore.getState().getActiveTopology();
    let da = analyzeNetworkHealth(topo.nodes, topo.edges).degreeAnalysis;
    expect(da.highestDegree).toBe(4); // n4 gained a link -> deg 4
    expect(da.highestDegreeNodeIds).toEqual(['n4']);
    expect(da.nodeDegrees.find((d) => d.nodeId === swId)?.degree).toBe(2);

    // Delete one edge -> n4 drops back to 3, swId drops to 1
    useRouteLabStore.getState().deleteEdge(e2!);
    topo = useRouteLabStore.getState().getActiveTopology();
    da = analyzeNetworkHealth(topo.nodes, topo.edges).degreeAnalysis;
    expect(da.highestDegree).toBe(3);
    expect(da.nodeDegrees.find((d) => d.nodeId === swId)?.degree).toBe(1);

    // Delete added node -> returns cleanly to 6 nodes
    useRouteLabStore.getState().deleteNode(swId);
    topo = useRouteLabStore.getState().getActiveTopology();
    da = analyzeNetworkHealth(topo.nodes, topo.edges).degreeAnalysis;
    expect(da.nodeDegrees).toHaveLength(6);
    expect(da.averageDegree).toBe(2.3);
  });

  it('handles self-loops, duplicate/parallel edges, and directed total degree consistently', () => {
    const nodes: NetworkNode[] = [
      { id: 'a', label: 'Router-A', type: 'router', position: { x: 0, y: 0 }, status: 'active' },
      { id: 'b', label: 'Server-B', type: 'server', position: { x: 180, y: 0 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      // Duplicate / parallel edges between a and b
      { id: 'e1', source: 'a', target: 'b', weight: 2, latency: 2, bandwidth: 1000, status: 'active', directed: true },
      { id: 'e2', source: 'a', target: 'b', weight: 5, latency: 4, bandwidth: 1000, status: 'active', directed: false },
      // Self-loop on a (adds 2 incident endpoints to total degree)
      { id: 'e3', source: 'a', target: 'a', weight: 1, latency: 1, bandwidth: 1000, status: 'active', directed: false },
    ];

    const da = analyzeNetworkHealth(nodes, edges).degreeAnalysis;
    expect(da.hasDirectedEdges).toBe(true);
    const entryA = da.nodeDegrees.find((d) => d.nodeId === 'a');
    const entryB = da.nodeDegrees.find((d) => d.nodeId === 'b');
    // a: 1 (e1 out) + 1 (e2) + 2 (e3 loop) = 4
    expect(entryA).toMatchObject({ degree: 4, outDegree: 1, inDegree: 0, isIsolated: false });
    // b: 1 (e1 in) + 1 (e2) = 2
    expect(entryB).toMatchObject({ degree: 2, inDegree: 1, outDegree: 0, isIsolated: false });
    expect(da.highestDegree).toBe(4);
    expect(da.lowestDegree).toBe(2);
    expect(da.averageDegree).toBe(3);
  });
});
