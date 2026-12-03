import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleTopology } from '../../data/sampleNetwork';
import { useRouteLabStore } from '../../store/useRouteLabStore';
import { isValidTopology, loadLearningProgress, loadTopologies } from '../storage';
import { getResultStatusMeta } from '../resultStatus';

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

describe('Topology validation', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('accepts the valid 6-node, 7-edge sample topology', () => {
    const sample = createSampleTopology();
    expect(isValidTopology(sample)).toBe(true);
  });

  it('rejects malformed topologies, invalid enums, or non-finite values', () => {
    expect(isValidTopology(null)).toBe(false);
    expect(isValidTopology({})).toBe(false);
    expect(
      isValidTopology({
        id: 'x',
        name: 'Bad',
        nodes: [{ id: '1' }],
        edges: [],
      })
    ).toBe(false);
    expect(
      isValidTopology({
        id: 'x',
        name: 'BadCoords',
        nodes: [
          {
            id: '1',
            label: 'A',
            type: 'computer',
            status: 'active',
            position: { x: Number.NaN, y: 0 },
          },
        ],
        edges: [],
      })
    ).toBe(false);
    expect(
      isValidTopology({
        id: 'x',
        name: 'BadEdge',
        nodes: [
          {
            id: '1',
            label: 'A',
            type: 'computer',
            status: 'active',
            position: { x: 0, y: 0 },
          },
        ],
        edges: [
          {
            id: 'e1',
            source: '1',
            target: '1',
            weight: Number.NaN,
            status: 'active',
          },
        ],
      })
    ).toBe(false);
  });

  it('recovers cleanly from corrupted LocalStorage payloads', () => {
    localStorage.setItem('routelab_topologies_v1', '{not valid json');
    localStorage.setItem('routelab_learning_progress_v1', '"corrupt"');

    expect(loadTopologies()).toEqual([]);
    expect(loadLearningProgress()).toEqual({
      completedModules: [],
      completedChallenges: [],
      quizScores: {},
    });

    localStorage.setItem(
      'routelab_learning_progress_v1',
      JSON.stringify({
        completedModules: ['dijkstra', 123, null],
        completedChallenges: ['ch-1', false],
        quizScores: { 'ch-1': 100, bad: 'NaN', inf: Infinity },
      })
    );
    expect(loadLearningProgress()).toEqual({
      completedModules: ['dijkstra'],
      completedChallenges: ['ch-1'],
      quizScores: { 'ch-1': 100 },
    });
  });

  it('sanitizes edge weights, latency, bandwidth, and missing endpoints in store mutations', () => {
    useRouteLabStore.getState().resetToSampleTopology();
    const store = useRouteLabStore.getState();

    expect(store.addEdge('n1', 'does-not-exist', 5)).toBeNull();
    const edgeId = store.addEdge('n1', 'n6', Number.NaN);
    expect(edgeId).toBeTruthy();

    const added = useRouteLabStore
      .getState()
      .getActiveTopology()
      .edges.find((e) => e.id === edgeId);
    expect(added?.weight).toBe(1);

    useRouteLabStore.getState().updateEdge(edgeId!, {
      weight: Number.POSITIVE_INFINITY,
      latency: -25,
      bandwidth: 0,
    });

    const updated = useRouteLabStore
      .getState()
      .getActiveTopology()
      .edges.find((e) => e.id === edgeId);
    expect(updated?.weight).toBe(1);
    expect(updated?.latency).toBe(0);
    expect(updated?.bandwidth).toBe(1);

    useRouteLabStore.getState().resetToSampleTopology();
  });

  it('distinguishes algorithm result statuses for UI presentation', () => {
    expect(getResultStatusMeta({ status: 'found' })).toEqual({
      label: 'Found',
      tone: 'success',
    });
    expect(getResultStatusMeta({ status: 'unreachable' }).label).toBe('Unreachable');
    expect(
      getResultStatusMeta({
        status: 'negative-cycle',
        errorMessage: 'Reachable negative-weight cycle detected in the network.',
      })
    ).toEqual({
      label: 'Negative cycle',
      tone: 'warning',
      detail: 'Reachable negative-weight cycle detected in the network.',
    });
    expect(
      getResultStatusMeta({
        status: 'invalid-input',
        errorMessage: 'Dijkstra’s algorithm requires non-negative edge weights.',
      })
    ).toEqual({
      label: 'Unsupported config',
      tone: 'warning',
      detail: 'Dijkstra’s algorithm requires non-negative edge weights.',
    });
    expect(
      getResultStatusMeta({
        status: 'invalid-input',
        errorMessage: 'Source or destination node does not exist in topology.',
      })
    ).toEqual({
      label: 'Invalid input',
      tone: 'error',
      detail: 'Source or destination node does not exist in topology.',
    });
  });
});
