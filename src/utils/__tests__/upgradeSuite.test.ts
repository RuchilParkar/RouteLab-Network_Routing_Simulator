import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALGORITHM_LIST } from '../../data/algorithmModules';
import { QUIZ_QUESTION_BANK } from '../../data/quizQuestions';
import { createSampleTopology } from '../../data/sampleNetwork';
import { runAlgorithm } from '../../algorithms';
import { isEditableElement } from '../../hooks/useKeyboardShortcuts';
import { useRouteLabStore } from '../../store/useRouteLabStore';
import type { NetworkEdge, NetworkNode, NetworkTopology } from '../../types/network';
import {
  parseImportedTopologyJson,
  serializeTopologyJson,
} from '../exportTopology';
import {
  buildQuizQuestions,
  computeQuizBreakdown,
  shuffleQuestionOptions,
  validateQuizQuestion,
  type QuizQuestion,
} from '../quizEngine';
import {
  DEFAULT_SESSION_STATE,
  loadQuizStorage,
  loadSessionState,
  loadTopologies,
  saveQuizStorage,
  saveSessionState,
} from '../storage';
import {
  sanitizeImportedTopology,
  validateSimulationInputs,
  validateTopology,
} from '../validation';
import { verifySimulationResult } from '../verifyResult';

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

describe('Phase 1 — Reliability, Validation & Recovery', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates topologies and catches duplicate IDs, missing endpoints, and negative-weight compatibility', () => {
    const sample = createSampleTopology();
    expect(validateTopology(sample)).toEqual({
      valid: true,
      errors: [],
      warnings: [],
    });

    const broken: NetworkTopology = {
      ...sample,
      nodes: [
        ...sample.nodes,
        { ...sample.nodes[0] }, // duplicate ID
      ],
      edges: [
        ...sample.edges,
        {
          id: 'bad-edge',
          source: 'missing-node',
          target: 'n1',
          weight: -2,
          latency: 5,
          bandwidth: 1000,
          status: 'active',
          directed: true,
        },
      ],
    };

    const res = validateTopology(broken);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('Duplicate node ID'))).toBe(true);
    expect(res.errors.some((e) => e.includes('missing source'))).toBe(true);
    expect(res.warnings.some((w) => w.includes('negative weight'))).toBe(true);
  });

  it('validates simulation inputs for empty graphs, missing endpoints, identical endpoints, and negative weights', () => {
    const sample = createSampleTopology();

    expect(validateSimulationInputs('dijkstra', [], [], 'n1', 'n6').valid).toBe(false);
    expect(
      validateSimulationInputs('dijkstra', sample.nodes, sample.edges, 'missing', 'n6').valid
    ).toBe(false);

    const same = validateSimulationInputs(
      'dijkstra',
      sample.nodes,
      sample.edges,
      'n1',
      'n1'
    );
    expect(same.valid).toBe(true);
    expect(same.warnings.some((w) => w.includes('identical'))).toBe(true);

    const negEdges: NetworkEdge[] = [
      ...sample.edges,
      {
        id: 'neg',
        source: 'n1',
        target: 'n2',
        weight: -3,
        latency: 1,
        bandwidth: 100,
        status: 'active',
        directed: true,
      },
    ];
    expect(
      validateSimulationInputs('dijkstra', sample.nodes, negEdges, 'n1', 'n6').valid
    ).toBe(false);
    expect(
      validateSimulationInputs('bellman-ford', sample.nodes, negEdges, 'n1', 'n6').valid
    ).toBe(true);
  });

  it('independently verifies all six algorithm results and catches cost tampering', () => {
    const sample = createSampleTopology();
    for (const mod of ALGORITHM_LIST) {
      const res = runAlgorithm(mod.id, sample.nodes, sample.edges, 'n1', 'n6');
      const v = verifySimulationResult(res, sample.nodes, sample.edges);
      expect(v.valid).toBe(true);
      expect(v.checks.endpointsMatch).toBe(true);
      expect(v.checks.loopless).toBe(true);
      expect(v.checks.activeOnly).toBe(true);
      expect(v.checks.costMatches).toBe(true);
    }

    const tampered = {
      ...runAlgorithm('dijkstra', sample.nodes, sample.edges, 'n1', 'n6'),
      totalCost: 999,
    };
    const badCheck = verifySimulationResult(tampered, sample.nodes, sample.edges);
    expect(badCheck.valid).toBe(false);
    expect(badCheck.checks.costMatches).toBe(false);
  });

  it('handles zero-weight edges, disconnected partitions, identical endpoints, and non-finite positions safely', () => {
    const nodes: NetworkNode[] = [
      { id: 'a', label: 'A', type: 'computer', position: { x: Number.NaN, y: 0 }, status: 'active' },
      { id: 'b', label: 'B', type: 'router', position: { x: 100, y: 0 }, status: 'active' },
      { id: 'c', label: 'C', type: 'server', position: { x: 300, y: 0 }, status: 'active' },
    ];
    const edges: NetworkEdge[] = [
      { id: 'e1', source: 'a', target: 'b', weight: 0, latency: 1, bandwidth: 100, status: 'active', directed: false },
    ];

    const aStarSame = runAlgorithm('a-star', nodes, edges, 'a', 'b');
    expect(aStarSame.status).toBe('found');
    expect(aStarSame.totalCost).toBe(0);
    expect(verifySimulationResult(aStarSame, nodes, edges).valid).toBe(true);

    const aStarDisc = runAlgorithm('a-star', nodes, edges, 'a', 'c');
    expect(aStarDisc.status).toBe('unreachable');
    expect(verifySimulationResult(aStarDisc, nodes, edges).valid).toBe(true);
  });

  it('recovers safely from corrupted or incompatible session storage and dangling topology edges', () => {
    localStorage.setItem('routelab_session_v1', '{broken json');
    expect(loadSessionState()).toEqual(DEFAULT_SESSION_STATE);

    localStorage.setItem(
      'routelab_session_v1',
      JSON.stringify({
        version: 99,
        activeRoute: 'nonexistent',
        selectedAlgorithm: 'fake',
        stepIndex: -4,
      })
    );
    expect(loadSessionState()).toEqual(DEFAULT_SESSION_STATE);

    saveSessionState({
      activeRoute: 'simulator',
      simulatorMode: 'fail',
      selectedAlgorithm: 'bellman-ford',
      speedMs: 0,
      stepIndex: 3,
      hasActiveSimulation: true,
    });
    const loaded = loadSessionState();
    expect(loaded.activeRoute).toBe('simulator');
    expect(loaded.simulatorMode).toBe('fail');
    expect(loaded.selectedAlgorithm).toBe('bellman-ford');
    expect(loaded.speedMs).toBe(0);
    expect(loaded.stepIndex).toBe(3);
    expect(loaded.hasActiveSimulation).toBe(true);

    // Dangling edges are rejected during topology loading
    const sample = createSampleTopology();
    localStorage.setItem(
      'routelab_topologies_v1',
      JSON.stringify([
        {
          ...sample,
          edges: [
            {
              id: 'dangling',
              source: 'n1',
              target: 'does-not-exist',
              weight: 1,
              status: 'active',
            },
          ],
        },
      ])
    );
    expect(loadTopologies()).toEqual([]);
  });

  it('guards against undefined historyByTopology and stale activeTopologyId without wiping valid user graphs', () => {
    const sample = createSampleTopology();
    const userTopo: NetworkTopology = {
      ...sample,
      id: 'user-saved-custom',
      name: 'User Custom Backbone',
    };
    localStorage.setItem('routelab_topologies_v1', JSON.stringify([sample, userTopo]));
    localStorage.setItem('routelab_active_topology_v1', 'stale-deleted-topo-id');

    const loaded = loadTopologies();
    expect(loaded).toHaveLength(2);
    expect(loaded.some((t) => t.id === 'user-saved-custom')).toBe(true);

    // Simulate missing/undefined historyByTopology on Zustand state (exact HMR/partial state crash trigger)
    useRouteLabStore.setState({
      topologies: loaded,
      activeTopologyId: sample.id,
      historyByTopology: undefined as unknown as Record<string, { past: NetworkTopology[]; future: NetworkTopology[] }>,
    });

    expect(() => useRouteLabStore.getState().canUndo()).not.toThrow();
    expect(() => useRouteLabStore.getState().canRedo()).not.toThrow();
    expect(useRouteLabStore.getState().canUndo()).toBe(false);
    expect(useRouteLabStore.getState().canRedo()).toBe(false);
    expect(useRouteLabStore.getState().undo()).toBe(false);
    expect(useRouteLabStore.getState().redo()).toBe(false);

    expect(() => useRouteLabStore.getState().pushHistorySnapshot()).not.toThrow();
    expect(useRouteLabStore.getState().canUndo()).toBe(true);
    expect(useRouteLabStore.getState().undo()).toBe(true);

    // Selecting saved user graph preserves its structure
    useRouteLabStore.getState().selectTopology('user-saved-custom');
    expect(useRouteLabStore.getState().getActiveTopology().name).toBe('User Custom Backbone');
  });

  it('toggles showEdgeWeights visibility state without altering graph edge weights or routing outputs', () => {
    useRouteLabStore.getState().resetToSampleTopology();
    expect(useRouteLabStore.getState().showEdgeWeights).toBe(true);

    const beforeWeights = useRouteLabStore
      .getState()
      .getActiveTopology()
      .edges.map((e) => e.weight);

    useRouteLabStore.getState().toggleShowEdgeWeights();
    expect(useRouteLabStore.getState().showEdgeWeights).toBe(false);
    expect(loadSessionState().showEdgeWeights).toBe(false);

    const topoHidden = useRouteLabStore.getState().getActiveTopology();
    expect(topoHidden.edges.map((e) => e.weight)).toEqual(beforeWeights);

    const dijkstraHidden = runAlgorithm('dijkstra', topoHidden.nodes, topoHidden.edges, 'n1', 'n6');
    const astarHidden = runAlgorithm('a-star', topoHidden.nodes, topoHidden.edges, 'n1', 'n6');
    expect(dijkstraHidden.status).toBe('found');
    expect(dijkstraHidden.totalCost).toBe(9);
    expect(astarHidden.status).toBe('found');
    expect(astarHidden.totalCost).toBe(9);

    useRouteLabStore.getState().setShowEdgeWeights(true);
    expect(useRouteLabStore.getState().showEdgeWeights).toBe(true);
    expect(loadSessionState().showEdgeWeights).toBe(true);
  });
});

describe('Phase 2 & 3 — Undo/Redo, Shortcuts & Export/Import', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    useRouteLabStore.getState().resetToSampleTopology();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('maintains consistent Undo and Redo stacks across graph edits and grouped drags', () => {
    const store = useRouteLabStore.getState();
    const initialCount = store.getActiveTopology().nodes.length;

    const newId = store.addNode('router', { x: 500, y: 120 }, 'R-Temp');
    expect(useRouteLabStore.getState().getActiveTopology().nodes).toHaveLength(
      initialCount + 1
    );
    expect(useRouteLabStore.getState().canUndo()).toBe(true);

    // Simulate live drag (recordHistory: false after initial snapshot)
    useRouteLabStore.getState().pushHistorySnapshot();
    useRouteLabStore
      .getState()
      .updateNode(newId, { position: { x: 510, y: 125 } }, { recordHistory: false });
    useRouteLabStore
      .getState()
      .updateNode(newId, { position: { x: 540, y: 160 } }, { recordHistory: false });

    expect(useRouteLabStore.getState().undo()).toBe(true);
    const afterDragUndo = useRouteLabStore
      .getState()
      .getActiveTopology()
      .nodes.find((n) => n.id === newId);
    expect(afterDragUndo?.position).toEqual({ x: 500, y: 120 });

    // Undo node creation
    expect(useRouteLabStore.getState().undo()).toBe(true);
    expect(useRouteLabStore.getState().getActiveTopology().nodes).toHaveLength(
      initialCount
    );
    expect(useRouteLabStore.getState().canRedo()).toBe(true);

    // Redo node creation
    expect(useRouteLabStore.getState().redo()).toBe(true);
    expect(useRouteLabStore.getState().getActiveTopology().nodes).toHaveLength(
      initialCount + 1
    );
  });

  it('protects editable form controls from hijacking keyboard shortcuts', () => {
    expect(isEditableElement(null)).toBe(false);
    expect(isEditableElement({ tagName: 'DIV', isContentEditable: false } as unknown as EventTarget)).toBe(false);
    expect(isEditableElement({ tagName: 'INPUT', isContentEditable: false } as unknown as EventTarget)).toBe(true);
    expect(isEditableElement({ tagName: 'SELECT', isContentEditable: false } as unknown as EventTarget)).toBe(true);
    expect(isEditableElement({ tagName: 'TEXTAREA', isContentEditable: false } as unknown as EventTarget)).toBe(true);
    expect(isEditableElement({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true);
  });

  it('round-trips JSON topology export and import with sanitization and duplicate-ID protection', () => {
    const sample = createSampleTopology();
    const json = serializeTopologyJson(sample);
    const parsed = parseImportedTopologyJson(json);

    expect(parsed.topology).not.toBeNull();
    expect(parsed.topology?.nodes).toHaveLength(sample.nodes.length);
    expect(parsed.topology?.edges).toHaveLength(sample.edges.length);

    // Importing an existing ID assigns a distinct ID instead of colliding
    const prevCount = useRouteLabStore.getState().topologies.length;
    const importedId = useRouteLabStore.getState().importTopology(parsed.topology!);
    expect(importedId).not.toBe(sample.id);
    expect(useRouteLabStore.getState().topologies).toHaveLength(prevCount + 1);

    // Reject malformed payloads
    expect(parseImportedTopologyJson('{not valid')).toEqual({
      topology: null,
      error: 'Malformed JSON file.',
    });
    expect(sanitizeImportedTopology({ name: 'Empty', nodes: [], edges: [] }).topology).toBeNull();
  });
});

describe('Phase 4 — Interactive Quiz Validation, Shuffling, Scoring & Persistence', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates all 120 curated questions with zero duplicates and 40 questions per difficulty', () => {
    expect(QUIZ_QUESTION_BANK).toHaveLength(120);

    const seenIds = new Set<string>();
    const seenPrompts = new Set<string>();
    const counts = { Beginner: 0, Intermediate: 0, Advanced: 0 };

    for (const q of QUIZ_QUESTION_BANK) {
      expect(validateQuizQuestion(q)).toBe(true);
      expect(seenIds.has(q.id)).toBe(false);
      expect(seenPrompts.has(q.question.toLowerCase())).toBe(false);
      seenIds.add(q.id);
      seenPrompts.add(q.question.toLowerCase());
      counts[q.difficulty]++;
    }

    expect(counts).toEqual({ Beginner: 40, Intermediate: 40, Advanced: 40 });

    // Invalid question detection
    const invalidQ: QuizQuestion = {
      id: 'bad',
      topic: 'Dijkstra',
      difficulty: 'Beginner',
      question: 'Broken?',
      options: ['Same', 'Same', 'Other', 'Last'],
      correctIndex: 0,
      explanation: 'Duplicate option should fail.',
    };
    expect(validateQuizQuestion(invalidQ)).toBe(false);
  });

  it('builds 10, 20, 30, and 40 unique questions and preserves answer correctness after option shuffling', () => {
    for (const diff of ['Beginner', 'Intermediate', 'Advanced'] as const) {
      for (const count of [10, 20, 30, 40]) {
        const picked = buildQuizQuestions(QUIZ_QUESTION_BANK, diff, count);
        expect(picked).toHaveLength(count);
        const ids = new Set(picked.map((q) => q.id));
        expect(ids.size).toBe(count);

        for (const pq of picked) {
          const original = QUIZ_QUESTION_BANK.find((o) => o.id === pq.id)!;
          expect(pq.options[pq.correctIndex]).toBe(
            original.options[original.correctIndex]
          );
        }
      }
    }

    // Deterministic RNG option shuffle check
    const sampleQ = QUIZ_QUESTION_BANK[0];
    let step = 0.75;
    const shuffled = shuffleQuestionOptions(sampleQ, () => {
      step = (step + 0.37) % 1;
      return step;
    });
    expect(shuffled.options[shuffled.correctIndex]).toBe(
      sampleQ.options[sampleQ.correctIndex]
    );
  });

  it('computes accurate breakdowns and isolates quiz storage from simulator storage', () => {
    const qs = buildQuizQuestions(QUIZ_QUESTION_BANK, 'Intermediate', 10);
    const answers: Record<string, number> = {};
    for (let i = 0; i < qs.length; i++) {
      answers[qs[i].id] =
        i < 7 ? qs[i].correctIndex : (qs[i].correctIndex + 1) % 4;
    }
    const breakdown = computeQuizBreakdown(qs, answers);
    expect(breakdown).toEqual({
      total: 10,
      answered: 10,
      correct: 7,
      incorrect: 3,
      percentage: 70,
    });

    // Save quiz state and confirm corrupt quiz payload falls back safely
    saveQuizStorage({ version: 1, score: 70 });
    localStorage.setItem('routelab_quiz_state_v1', '{broken');
    const recovered = loadQuizStorage(
      { ok: true },
      (v): v is { ok: boolean } =>
        Boolean(v && typeof v === 'object' && 'ok' in v)
    );
    expect(recovered).toEqual({ ok: true });
    expect(localStorage.getItem('routelab_topologies_v1')).toBeNull();
  });
});
