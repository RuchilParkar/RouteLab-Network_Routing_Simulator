import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runAlgorithm } from '../../algorithms';
import {
  DEVICE_TYPE_OPTIONS,
  getDeviceTypeOption,
  normalizeDeviceType,
} from '../../data/deviceTypes';
import { useRouteLabStore } from '../../store/useRouteLabStore';
import type { DeviceType, NetworkEdge, NetworkNode } from '../../types/network';
import { loadTopologies } from '../storage';
import { sanitizeImportedTopology, validateTopology } from '../validation';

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

describe('Device Types', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    useRouteLabStore.getState().resetToSampleTopology();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('supports all 5 device types with distinct icons and labels', () => {
    const types = DEVICE_TYPE_OPTIONS.map((o) => o.type);
    expect(types).toEqual(['router', 'switch', 'server', 'pc', 'firewall']);
    const icons = new Set(DEVICE_TYPE_OPTIONS.map((o) => o.icon));
    expect(icons.size).toBe(5);
    expect(getDeviceTypeOption(undefined).type).toBe('pc');
    expect(normalizeDeviceType('computer')).toBe('pc');
    expect(normalizeDeviceType('node')).toBe('pc');
  });

  it('creates, edits, moves, and connects each of the 5 device types while preserving types', () => {
    const store = useRouteLabStore.getState();
    const createdIds: Record<DeviceType, string> = {
      router: store.addNode('router', { x: 100, y: 100 }),
      switch: store.addNode('switch', { x: 220, y: 100 }),
      server: store.addNode('server', { x: 340, y: 100 }),
      pc: store.addNode('pc', { x: 460, y: 100 }),
      firewall: store.addNode('firewall', { x: 580, y: 100 }),
    };

    let nodes = useRouteLabStore.getState().getActiveTopology().nodes;
    for (const dt of ['router', 'switch', 'server', 'pc', 'firewall'] as DeviceType[]) {
      const node = nodes.find((n) => n.id === createdIds[dt]);
      expect(node?.type).toBe(dt);
    }

    // Move and connect nodes -> device types must stay intact
    useRouteLabStore
      .getState()
      .updateNode(createdIds.firewall, { position: { x: 640, y: 180 } });
    const linkId = useRouteLabStore
      .getState()
      .addEdge(createdIds.pc, createdIds.firewall, 7);
    expect(linkId).toBeTruthy();

    nodes = useRouteLabStore.getState().getActiveTopology().nodes;
    expect(nodes.find((n) => n.id === createdIds.firewall)?.type).toBe('firewall');
    expect(nodes.find((n) => n.id === createdIds.pc)?.type).toBe('pc');

    // Edit existing device type cleanly
    useRouteLabStore
      .getState()
      .updateNode(createdIds.pc, { type: 'server' });
    nodes = useRouteLabStore.getState().getActiveTopology().nodes;
    expect(nodes.find((n) => n.id === createdIds.pc)?.type).toBe('server');
  });

  it('loads older topologies with missing or legacy types and defaults them to pc while preserving IDs', () => {
    localStorage.setItem(
      'routelab_topologies_v1',
      JSON.stringify([
        {
          id: 'legacy-topo',
          name: 'Legacy Network',
          description: 'Pre-device-type topology',
          createdAt: '2025-01-01T00:00:00.000Z',
          updatedAt: '2025-01-01T00:00:00.000Z',
          nodes: [
            { id: 'old-1', label: 'Legacy-NoType', position: { x: 20, y: 40 }, status: 'active' },
            { id: 'old-2', label: 'Legacy-Computer', type: 'computer', position: { x: 180, y: 40 }, status: 'active' },
            { id: 'old-3', label: 'Legacy-Generic', type: 'node', position: { x: 340, y: 40 }, status: 'active' },
            { id: 'old-4', label: 'Legacy-Router', type: 'router', position: { x: 500, y: 40 }, status: 'active' },
          ],
          edges: [
            { id: 'e1', source: 'old-1', target: 'old-2', weight: 3, status: 'active' },
          ],
        },
      ])
    );

    const loaded = loadTopologies();
    expect(loaded).toHaveLength(1);
    const topo = loaded[0];
    expect(topo.nodes.map((n) => [n.id, n.type])).toEqual([
      ['old-1', 'pc'],
      ['old-2', 'pc'],
      ['old-3', 'pc'],
      ['old-4', 'router'],
    ]);
    expect(validateTopology(topo).valid).toBe(true);

    // JSON import fallback also defaults missing type to pc while preserving valid new types
    const imported = sanitizeImportedTopology({
      topology: {
        id: 'imp-1',
        name: 'Imported Legacy',
        nodes: [
          { id: 'x1', label: 'Untyped Host', position: { x: 0, y: 0 }, status: 'active' },
          { id: 'x2', label: 'Edge FW', type: 'firewall', position: { x: 120, y: 0 }, status: 'active' },
          { id: 'x3', label: 'Core SW', type: 'switch', position: { x: 240, y: 0 }, status: 'active' },
        ],
        edges: [
          { id: 'ex1', source: 'x1', target: 'x2', weight: 4, status: 'active' },
          { id: 'ex2', source: 'x2', target: 'x3', weight: 5, status: 'active' },
        ],
      },
    });
    expect(imported.topology).not.toBeNull();
    expect(imported.topology?.nodes.map((n) => [n.id, n.type])).toEqual([
      ['x1', 'pc'],
      ['x2', 'firewall'],
      ['x3', 'switch'],
    ]);
  });

  it('runs Dijkstra and A* accurately across topologies containing all 5 device types', () => {
    const nodes: NetworkNode[] = [
      { id: 'pc1', label: 'PC-1', type: 'pc', position: { x: 0, y: 100 }, status: 'active' },
      { id: 'sw1', label: 'SW-1', type: 'switch', position: { x: 150, y: 100 }, status: 'active' },
      { id: 'fw1', label: 'FW-1', type: 'firewall', position: { x: 300, y: 40 }, status: 'active' },
      { id: 'r1', label: 'R-1', type: 'router', position: { x: 300, y: 160 }, status: 'active' },
      { id: 'srv1', label: 'SRV-1', type: 'server', position: { x: 480, y: 100 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 'pc1', target: 'sw1', weight: 2, latency: 2, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e2', source: 'sw1', target: 'fw1', weight: 5, latency: 5, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e3', source: 'fw1', target: 'srv1', weight: 8, latency: 6, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e4', source: 'sw1', target: 'r1', weight: 3, latency: 3, bandwidth: 1000, status: 'active', directed: false },
      { id: 'e5', source: 'r1', target: 'srv1', weight: 4, latency: 4, bandwidth: 1000, status: 'active', directed: false },
    ];

    const dijkstra = runAlgorithm('dijkstra', nodes, edges, 'pc1', 'srv1');
    expect(dijkstra.status).toBe('found');
    expect(dijkstra.totalCost).toBe(9);
    expect(dijkstra.path).toEqual(['pc1', 'sw1', 'r1', 'srv1']);

    const aStar = runAlgorithm('a-star', nodes, edges, 'pc1', 'srv1');
    expect(aStar.status).toBe('found');
    expect(aStar.totalCost).toBe(9);
    expect(aStar.path).toEqual(['pc1', 'sw1', 'r1', 'srv1']);
  });
});
