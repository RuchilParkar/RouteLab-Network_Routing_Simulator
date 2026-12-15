import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runAlgorithm } from '../../algorithms';
import { useRouteLabStore } from '../../store/useRouteLabStore';
import { validateEdgeWeightInput } from '../validation';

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

describe('Cost Editor — Validation, Store History & Route Recalculation', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    useRouteLabStore.getState().resetToSampleTopology();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('rejects empty values, NaN, Infinity, and malformed strings without coercing to 0', () => {
    expect(validateEdgeWeightInput('').valid).toBe(false);
    expect(validateEdgeWeightInput('   ').valid).toBe(false);
    expect(validateEdgeWeightInput('NaN').valid).toBe(false);
    expect(validateEdgeWeightInput('Infinity').valid).toBe(false);
    expect(validateEdgeWeightInput('-Infinity').valid).toBe(false);
    expect(validateEdgeWeightInput('1e309').valid).toBe(false);
    expect(validateEdgeWeightInput('abc').valid).toBe(false);
    expect(validateEdgeWeightInput(Number.NaN).valid).toBe(false);
    expect(validateEdgeWeightInput(Number.POSITIVE_INFINITY).valid).toBe(false);

    // Ensure invalid values never coerce to 0
    for (const raw of ['', '   ', 'NaN', 'Infinity', 'bad']) {
      expect(validateEdgeWeightInput(raw).value).toBeNull();
    }

    // Valid finite weights including 0, decimals, and negative values (with warning)
    expect(validateEdgeWeightInput('0')).toEqual({ valid: true, value: 0 });
    expect(validateEdgeWeightInput('-0')).toEqual({ valid: true, value: 0 });
    expect(validateEdgeWeightInput('7.5')).toEqual({ valid: true, value: 7.5 });
    const neg = validateEdgeWeightInput('-3');
    expect(neg.valid).toBe(true);
    expect(neg.value).toBe(-3);
    expect(neg.warning).toBeTruthy();
  });

  it('edits edge weight, avoids unnecessary history on unchanged values, and supports Undo/Redo', () => {
    const pastCount = () => {
      const s = useRouteLabStore.getState();
      return s.historyByTopology[s.activeTopologyId]?.past.length ?? 0;
    };
    const store = useRouteLabStore.getState();
    const initialEdge = store.getActiveTopology().edges.find((e) => e.id === 'e3');
    expect(initialEdge?.weight).toBe(15);
    const baselinePast = pastCount();

    // Applying an identical weight or invalid weight should NOT push history
    store.updateEdge('e3', { weight: 15 });
    expect(pastCount()).toBe(baselinePast);

    store.updateEdge('e3', { weight: Number.NaN });
    expect(
      useRouteLabStore.getState().getActiveTopology().edges.find((e) => e.id === 'e3')?.weight
    ).toBe(15);
    expect(pastCount()).toBe(baselinePast);

    // Cancelling an edit means never calling updateEdge; graph remains untouched
    const draft = validateEdgeWeightInput('2');
    expect(draft.valid).toBe(true);
    // Simulate Apply -> pushes 1 undo snapshot
    store.updateEdge('e3', { weight: draft.value! });
    expect(pastCount()).toBe(baselinePast + 1);
    expect(
      useRouteLabStore.getState().getActiveTopology().edges.find((e) => e.id === 'e3')?.weight
    ).toBe(2);

    // Undo restores previous edge weight (15)
    expect(useRouteLabStore.getState().undo()).toBe(true);
    expect(
      useRouteLabStore.getState().getActiveTopology().edges.find((e) => e.id === 'e3')?.weight
    ).toBe(15);

    // Redo restores updated edge weight (2)
    expect(useRouteLabStore.getState().redo()).toBe(true);
    expect(
      useRouteLabStore.getState().getActiveTopology().edges.find((e) => e.id === 'e3')?.weight
    ).toBe(2);
  });

  it('recalculates Dijkstra and A* shortest paths immediately after weight updates', () => {
    let topo = useRouteLabStore.getState().getActiveTopology();

    // Baseline: n1 -> n3 (2) -> n4 (3) -> n5 (2) -> n6 (2) = cost 9
    const baselineDijkstra = runAlgorithm('dijkstra', topo.nodes, topo.edges, 'n1', 'n6');
    const baselineAStar = runAlgorithm('a-star', topo.nodes, topo.edges, 'n1', 'n6');
    expect(baselineDijkstra.path).toEqual(['n1', 'n3', 'n4', 'n5', 'n6']);
    expect(baselineDijkstra.totalCost).toBe(9);
    expect(baselineAStar.path).toEqual(['n1', 'n3', 'n4', 'n5', 'n6']);
    expect(baselineAStar.totalCost).toBe(9);

    // Lower e3 (n2 <-> n6) from 15 to 2 -> n1 -> n2 (4) -> n6 (2) becomes optimal at cost 6
    useRouteLabStore.getState().updateEdge('e3', { weight: 2 });
    topo = useRouteLabStore.getState().getActiveTopology();

    const updatedDijkstra = runAlgorithm('dijkstra', topo.nodes, topo.edges, 'n1', 'n6');
    const updatedAStar = runAlgorithm('a-star', topo.nodes, topo.edges, 'n1', 'n6');
    expect(updatedDijkstra.path).toEqual(['n1', 'n2', 'n6']);
    expect(updatedDijkstra.totalCost).toBe(6);
    expect(updatedAStar.path).toEqual(['n1', 'n2', 'n6']);
    expect(updatedAStar.totalCost).toBe(6);

    // Undo reverts shortest path back to cost 9
    useRouteLabStore.getState().undo();
    topo = useRouteLabStore.getState().getActiveTopology();
    expect(runAlgorithm('dijkstra', topo.nodes, topo.edges, 'n1', 'n6').totalCost).toBe(9);
  });

  it('supports editing multiple connections sequentially and safely ignores deleted or missing edges', () => {
    const pastCount = () => {
      const s = useRouteLabStore.getState();
      return s.historyByTopology[s.activeTopologyId]?.past.length ?? 0;
    };
    const store = useRouteLabStore.getState();
    const baselinePast = pastCount();

    // Missing edge is a clean no-op
    store.updateEdge('nonexistent-edge', { weight: 12 });
    expect(pastCount()).toBe(baselinePast);

    // Edit multiple connections
    store.updateEdge('e1', { weight: 1 }); // was 4
    store.updateEdge('e3', { weight: 3 }); // was 15
    let edges = useRouteLabStore.getState().getActiveTopology().edges;
    expect(edges.find((e) => e.id === 'e1')?.weight).toBe(1);
    expect(edges.find((e) => e.id === 'e3')?.weight).toBe(3);

    // Delete e3 and attempt updating it afterwards -> must not throw or corrupt history
    useRouteLabStore.getState().deleteEdge('e3');
    useRouteLabStore.getState().updateEdge('e3', { weight: 99 });
    edges = useRouteLabStore.getState().getActiveTopology().edges;
    expect(edges.find((e) => e.id === 'e3')).toBeUndefined();

    // Undo delete brings e3 back at weight 3, then undo weight edits in order
    expect(useRouteLabStore.getState().undo()).toBe(true);
    expect(
      useRouteLabStore.getState().getActiveTopology().edges.find((e) => e.id === 'e3')?.weight
    ).toBe(3);
    expect(useRouteLabStore.getState().undo()).toBe(true);
    expect(
      useRouteLabStore.getState().getActiveTopology().edges.find((e) => e.id === 'e3')?.weight
    ).toBe(15);
    expect(useRouteLabStore.getState().undo()).toBe(true);
    expect(
      useRouteLabStore.getState().getActiveTopology().edges.find((e) => e.id === 'e1')?.weight
    ).toBe(4);
  });
});
