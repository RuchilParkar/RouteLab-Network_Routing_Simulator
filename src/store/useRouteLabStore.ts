import { create } from 'zustand';
import { getDeviceTypeOption, normalizeDeviceType } from '../data/deviceTypes';
import { createSampleTopology, SAMPLE_TOPOLOGY_ID } from '../data/sampleNetwork';
import type {
  AlgorithmId,
  EdgeStatus,
  LearningProgress,
  NetworkEdge,
  NetworkNode,
  NetworkTopology,
  NodeStatus,
  NodeType,
} from '../types/network';
import {
  loadActiveTopologyId,
  loadLearningProgress,
  loadSessionState,
  loadTopologies,
  saveActiveTopologyId,
  saveLearningProgress,
  saveSessionState,
  saveTopologies,
} from '../utils/storage';

const MAX_HISTORY_STEPS = 50;

interface TopologyHistory {
  past: NetworkTopology[];
  future: NetworkTopology[];
}

function cloneTopologySnapshot(topo: NetworkTopology): NetworkTopology {
  return {
    ...topo,
    nodes: topo.nodes.map((n) => ({
      ...n,
      position: { ...n.position },
      ...(n.metadata ? { metadata: { ...n.metadata } } : {}),
    })),
    edges: topo.edges.map((e) => ({ ...e })),
  };
}

function pushPastSnapshot(
  historyMap: Record<string, TopologyHistory> | undefined,
  topo: NetworkTopology
): Record<string, TopologyHistory> {
  const safeMap = historyMap ?? {};
  const existing = safeMap[topo.id] ?? { past: [], future: [] };
  const nextPast = [...existing.past, cloneTopologySnapshot(topo)].slice(
    -MAX_HISTORY_STEPS
  );
  return {
    ...safeMap,
    [topo.id]: {
      past: nextPast,
      future: [],
    },
  };
}

function resolveValidEndpoints(
  topo: NetworkTopology,
  preferredSrc?: string,
  preferredDst?: string
): { sourceNodeId: string; destinationNodeId: string } {
  const hasSrc = preferredSrc && topo.nodes.some((n) => n.id === preferredSrc);
  const hasDst = preferredDst && topo.nodes.some((n) => n.id === preferredDst);
  const fallbackSrc = topo.nodes[0]?.id ?? '';
  const fallbackDst = topo.nodes[topo.nodes.length - 1]?.id ?? '';
  return {
    sourceNodeId: hasSrc ? preferredSrc! : fallbackSrc,
    destinationNodeId: hasDst ? preferredDst! : fallbackDst,
  };
}

interface RouteLabState {
  topologies: NetworkTopology[];
  activeTopologyId: string;
  sourceNodeId: string;
  destinationNodeId: string;
  selectedAlgorithm: AlgorithmId;
  showEdgeWeights: boolean;
  learningProgress: LearningProgress;
  historyByTopology: Record<string, TopologyHistory>;

  // Topology getters & history flags
  getActiveTopology: () => NetworkTopology;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // Topology actions
  selectTopology: (id: string) => void;
  createTopology: (name: string, description?: string) => string;
  importTopology: (topology: NetworkTopology) => string;
  deleteTopology: (id: string) => void;
  resetToSampleTopology: () => void;

  // History actions
  pushHistorySnapshot: () => void;
  undo: () => boolean;
  redo: () => boolean;

  // Node & Edge mutations on active topology
  addNode: (type: NodeType, position?: { x: number; y: number }, label?: string) => string;
  updateNode: (
    id: string,
    patch: Partial<NetworkNode>,
    options?: { recordHistory?: boolean }
  ) => void;
  deleteNode: (id: string) => void;
  setNodeStatus: (id: string, status: NodeStatus) => void;

  addEdge: (source: string, target: string, weight?: number) => string | null;
  updateEdge: (
    id: string,
    patch: Partial<NetworkEdge>,
    options?: { recordHistory?: boolean }
  ) => void;
  deleteEdge: (id: string) => void;
  setEdgeStatus: (id: string, status: EdgeStatus) => void;

  recoverAllComponents: () => void;

  // Simulation target selection & canvas display preferences
  setSourceNodeId: (id: string) => void;
  setDestinationNodeId: (id: string) => void;
  setSelectedAlgorithm: (algo: AlgorithmId) => void;
  setShowEdgeWeights: (show: boolean) => void;
  toggleShowEdgeWeights: () => void;

  // Learning progress
  markModuleCompleted: (algo: AlgorithmId) => void;
  markChallengeCompleted: (challengeId: string, score?: number) => void;
}

function initStoreState() {
  const saved = loadTopologies();
  const sample = createSampleTopology();
  const topologies = saved.length > 0 ? saved : [sample];
  const savedActiveId = loadActiveTopologyId();
  const activeId =
    savedActiveId && topologies.some((t) => t.id === savedActiveId)
      ? savedActiveId
      : topologies[0].id;
  const activeTopo =
    topologies.find((t) => t.id === activeId) ?? topologies[0];
  const session = loadSessionState();
  const endpoints = resolveValidEndpoints(
    activeTopo,
    session.sourceNodeId,
    session.destinationNodeId
  );

  return {
    topologies,
    activeId,
    sourceNodeId: endpoints.sourceNodeId,
    destinationNodeId: endpoints.destinationNodeId,
    selectedAlgorithm: session.selectedAlgorithm,
    showEdgeWeights: session.showEdgeWeights,
  };
}

const initial = initStoreState();

export const useRouteLabStore = create<RouteLabState>((set, get) => ({
  topologies: initial.topologies,
  activeTopologyId: initial.activeId,
  sourceNodeId: initial.sourceNodeId,
  destinationNodeId: initial.destinationNodeId,
  selectedAlgorithm: initial.selectedAlgorithm,
  showEdgeWeights: initial.showEdgeWeights,
  learningProgress: loadLearningProgress(),
  historyByTopology: {},

  getActiveTopology: () => {
    const { topologies, activeTopologyId } = get();
    const list = topologies.length > 0 ? topologies : [createSampleTopology()];
    return list.find((t) => t.id === activeTopologyId) ?? list[0];
  },

  canUndo: () => {
    const topo = get().getActiveTopology();
    const historyMap = get().historyByTopology ?? {};
    return (historyMap[topo.id]?.past?.length ?? 0) > 0;
  },

  canRedo: () => {
    const topo = get().getActiveTopology();
    const historyMap = get().historyByTopology ?? {};
    return (historyMap[topo.id]?.future?.length ?? 0) > 0;
  },

  selectTopology: (id) => {
    const topo = get().topologies.find((t) => t.id === id);
    if (!topo) return;
    saveActiveTopologyId(id);
    const endpoints = resolveValidEndpoints(topo);
    saveSessionState({
      sourceNodeId: endpoints.sourceNodeId,
      destinationNodeId: endpoints.destinationNodeId,
      stepIndex: 0,
      hasActiveSimulation: false,
    });
    set({
      activeTopologyId: id,
      sourceNodeId: endpoints.sourceNodeId,
      destinationNodeId: endpoints.destinationNodeId,
    });
  },

  createTopology: (name, description = 'Custom network topology') => {
    const id = `topo-${Date.now()}`;
    const now = new Date().toISOString();
    const newTopo: NetworkTopology = {
      id,
      name: name.trim() || 'Untitled Network',
      description,
      nodes: [
        {
          id: 'n1',
          label: 'PC-1',
          type: 'pc',
          position: { x: 150, y: 200 },
          status: 'active',
        },
        {
          id: 'n2',
          label: 'Router-1',
          type: 'router',
          position: { x: 400, y: 200 },
          status: 'active',
        },
      ],
      edges: [
        {
          id: 'e1',
          source: 'n1',
          target: 'n2',
          weight: 5,
          latency: 10,
          bandwidth: 1000,
          status: 'active',
          directed: false,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    const updated = [...get().topologies, newTopo];
    saveTopologies(updated);
    saveActiveTopologyId(id);
    saveSessionState({
      sourceNodeId: 'n1',
      destinationNodeId: 'n2',
      stepIndex: 0,
      hasActiveSimulation: false,
    });
    set({
      topologies: updated,
      activeTopologyId: id,
      sourceNodeId: 'n1',
      destinationNodeId: 'n2',
    });
    return id;
  },

  importTopology: (incoming) => {
    const existingIds = new Set(get().topologies.map((t) => t.id));
    const uniqueId = existingIds.has(incoming.id)
      ? `${incoming.id}-${Date.now().toString(36)}`
      : incoming.id;
    const now = new Date().toISOString();
    const imported: NetworkTopology = {
      ...cloneTopologySnapshot(incoming),
      id: uniqueId,
      updatedAt: now,
    };
    const updated = [...get().topologies, imported];
    const endpoints = resolveValidEndpoints(imported);
    saveTopologies(updated);
    saveActiveTopologyId(uniqueId);
    saveSessionState({
      sourceNodeId: endpoints.sourceNodeId,
      destinationNodeId: endpoints.destinationNodeId,
      stepIndex: 0,
      hasActiveSimulation: false,
    });
    set({
      topologies: updated,
      activeTopologyId: uniqueId,
      sourceNodeId: endpoints.sourceNodeId,
      destinationNodeId: endpoints.destinationNodeId,
    });
    return uniqueId;
  },

  deleteTopology: (id) => {
    const { topologies, activeTopologyId, historyByTopology } = get();
    if (topologies.length <= 1) return;
    const filtered = topologies.filter((t) => t.id !== id);
    const nextActive =
      activeTopologyId === id ? filtered[0].id : activeTopologyId;
    saveTopologies(filtered);
    saveActiveTopologyId(nextActive);
    const nextTopo = filtered.find((t) => t.id === nextActive) ?? filtered[0];
    const endpoints = resolveValidEndpoints(nextTopo);
    const nextHistory = { ...(historyByTopology ?? {}) };
    delete nextHistory[id];
    saveSessionState({
      sourceNodeId: endpoints.sourceNodeId,
      destinationNodeId: endpoints.destinationNodeId,
      stepIndex: 0,
      hasActiveSimulation: false,
    });
    set({
      topologies: filtered,
      activeTopologyId: nextActive,
      sourceNodeId: endpoints.sourceNodeId,
      destinationNodeId: endpoints.destinationNodeId,
      historyByTopology: nextHistory,
    });
  },

  resetToSampleTopology: () => {
    const current = get().getActiveTopology();
    const sample = createSampleTopology();
    const { topologies, historyByTopology } = get();
    const exists = topologies.some((t) => t.id === SAMPLE_TOPOLOGY_ID);
    const updated = exists
      ? topologies.map((t) => (t.id === SAMPLE_TOPOLOGY_ID ? sample : t))
      : [sample, ...topologies];
    saveTopologies(updated);
    saveActiveTopologyId(SAMPLE_TOPOLOGY_ID);
    const nextHistory =
      current.id === SAMPLE_TOPOLOGY_ID
        ? pushPastSnapshot(historyByTopology, current)
        : historyByTopology;
    saveSessionState({
      sourceNodeId: sample.nodes[0].id,
      destinationNodeId: sample.nodes[sample.nodes.length - 1].id,
      stepIndex: 0,
      hasActiveSimulation: false,
    });
    set({
      topologies: updated,
      activeTopologyId: SAMPLE_TOPOLOGY_ID,
      sourceNodeId: sample.nodes[0].id,
      destinationNodeId: sample.nodes[sample.nodes.length - 1].id,
      historyByTopology: nextHistory,
    });
  },

  pushHistorySnapshot: () => {
    const topo = get().getActiveTopology();
    set((state) => ({
      historyByTopology: pushPastSnapshot(state.historyByTopology, topo),
    }));
  },

  undo: () => {
    const topo = get().getActiveTopology();
    const safeHistory = get().historyByTopology ?? {};
    const hist = safeHistory[topo.id];
    if (!hist || hist.past.length === 0) return false;

    const previous = hist.past[hist.past.length - 1];
    const remainingPast = hist.past.slice(0, -1);
    const nextFuture = [cloneTopologySnapshot(topo), ...hist.future].slice(
      0,
      MAX_HISTORY_STEPS
    );

    const updated = get().topologies.map((t) =>
      t.id === topo.id ? previous : t
    );
    saveTopologies(updated);
    const endpoints = resolveValidEndpoints(
      previous,
      get().sourceNodeId,
      get().destinationNodeId
    );
    saveSessionState({
      sourceNodeId: endpoints.sourceNodeId,
      destinationNodeId: endpoints.destinationNodeId,
    });

    set((state) => ({
      topologies: updated,
      sourceNodeId: endpoints.sourceNodeId,
      destinationNodeId: endpoints.destinationNodeId,
      historyByTopology: {
        ...(state.historyByTopology ?? {}),
        [topo.id]: {
          past: remainingPast,
          future: nextFuture,
        },
      },
    }));
    return true;
  },

  redo: () => {
    const topo = get().getActiveTopology();
    const safeHistory = get().historyByTopology ?? {};
    const hist = safeHistory[topo.id];
    if (!hist || hist.future.length === 0) return false;

    const next = hist.future[0];
    const remainingFuture = hist.future.slice(1);
    const nextPast = [...hist.past, cloneTopologySnapshot(topo)].slice(
      -MAX_HISTORY_STEPS
    );

    const updated = get().topologies.map((t) => (t.id === topo.id ? next : t));
    saveTopologies(updated);
    const endpoints = resolveValidEndpoints(
      next,
      get().sourceNodeId,
      get().destinationNodeId
    );
    saveSessionState({
      sourceNodeId: endpoints.sourceNodeId,
      destinationNodeId: endpoints.destinationNodeId,
    });

    set((state) => ({
      topologies: updated,
      sourceNodeId: endpoints.sourceNodeId,
      destinationNodeId: endpoints.destinationNodeId,
      historyByTopology: {
        ...(state.historyByTopology ?? {}),
        [topo.id]: {
          past: nextPast,
          future: remainingFuture,
        },
      },
    }));
    return true;
  },

  addNode: (type, position, label) => {
    const topo = get().getActiveTopology();
    const id = `n-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
    const normalizedType = normalizeDeviceType(type);
    const meta = getDeviceTypeOption(normalizedType);
    const count =
      topo.nodes.filter((n) => normalizeDeviceType(n.type) === normalizedType)
        .length + 1;
    const newNode: NetworkNode = {
      id,
      label: label ?? `${meta.prefix}-${count}`,
      type: normalizedType,
      position: position ?? {
        x: 180 + (topo.nodes.length % 5) * 90,
        y: 120 + (topo.nodes.length % 4) * 70,
      },
      status: 'active',
    };
    const updatedTopo: NetworkTopology = {
      ...topo,
      nodes: [...topo.nodes, newNode],
      updatedAt: new Date().toISOString(),
    };
    const updated = get().topologies.map((t) =>
      t.id === topo.id ? updatedTopo : t
    );
    saveTopologies(updated);
    set((state) => ({
      topologies: updated,
      historyByTopology: pushPastSnapshot(state.historyByTopology, topo),
    }));
    return id;
  },

  updateNode: (id, patch, options) => {
    const topo = get().getActiveTopology();
    const recordHistory = options?.recordHistory ?? true;
    const safePatch: Partial<NetworkNode> = { ...patch };
    if (safePatch.type !== undefined) {
      safePatch.type = normalizeDeviceType(safePatch.type);
    }
    if (safePatch.position) {
      if (
        !Number.isFinite(safePatch.position.x) ||
        !Number.isFinite(safePatch.position.y)
      ) {
        delete safePatch.position;
      }
    }
    const updatedTopo: NetworkTopology = {
      ...topo,
      nodes: topo.nodes.map((n) => (n.id === id ? { ...n, ...safePatch } : n)),
      updatedAt: new Date().toISOString(),
    };
    const updated = get().topologies.map((t) =>
      t.id === topo.id ? updatedTopo : t
    );
    saveTopologies(updated);
    set((state) => ({
      topologies: updated,
      ...(recordHistory
        ? { historyByTopology: pushPastSnapshot(state.historyByTopology, topo) }
        : {}),
    }));
  },

  deleteNode: (id) => {
    const topo = get().getActiveTopology();
    if (!topo.nodes.some((n) => n.id === id)) return;
    const updatedNodes = topo.nodes.filter((n) => n.id !== id);
    const updatedEdges = topo.edges.filter(
      (e) => e.source !== id && e.target !== id
    );
    const updatedTopo: NetworkTopology = {
      ...topo,
      nodes: updatedNodes,
      edges: updatedEdges,
      updatedAt: new Date().toISOString(),
    };
    const updated = get().topologies.map((t) =>
      t.id === topo.id ? updatedTopo : t
    );
    saveTopologies(updated);
    set((state) => {
      const nextSrc =
        state.sourceNodeId === id
          ? (updatedNodes[0]?.id ?? '')
          : state.sourceNodeId;
      const nextDst =
        state.destinationNodeId === id
          ? (updatedNodes[updatedNodes.length - 1]?.id ?? '')
          : state.destinationNodeId;
      saveSessionState({ sourceNodeId: nextSrc, destinationNodeId: nextDst });
      return {
        topologies: updated,
        sourceNodeId: nextSrc,
        destinationNodeId: nextDst,
        historyByTopology: pushPastSnapshot(state.historyByTopology, topo),
      };
    });
  },

  setNodeStatus: (id, status) => {
    get().updateNode(id, { status });
  },

  addEdge: (source, target, weight = 1) => {
    if (!source || !target || source === target) return null;
    const topo = get().getActiveTopology();
    const hasSrc = topo.nodes.some((n) => n.id === source);
    const hasDst = topo.nodes.some((n) => n.id === target);
    if (!hasSrc || !hasDst) return null;
    const duplicate = topo.edges.some(
      (e) =>
        (e.source === source && e.target === target) ||
        (!e.directed && e.source === target && e.target === source)
    );
    if (duplicate) return null;
    const safeWeight = Number.isFinite(weight) ? weight : 1;
    const id = `e-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
    const newEdge: NetworkEdge = {
      id,
      source,
      target,
      weight: safeWeight,
      latency: Math.max(1, Math.abs(safeWeight) * 3),
      bandwidth: 1000,
      status: 'active',
      directed: false,
    };
    const updatedTopo: NetworkTopology = {
      ...topo,
      edges: [...topo.edges, newEdge],
      updatedAt: new Date().toISOString(),
    };
    const updated = get().topologies.map((t) =>
      t.id === topo.id ? updatedTopo : t
    );
    saveTopologies(updated);
    set((state) => ({
      topologies: updated,
      historyByTopology: pushPastSnapshot(state.historyByTopology, topo),
    }));
    return id;
  },

  updateEdge: (id, patch, options) => {
    const topo = get().getActiveTopology();
    const existing = topo.edges.find((e) => e.id === id);
    if (!existing) return;

    const recordHistory = options?.recordHistory ?? true;
    const sanitized: Partial<NetworkEdge> = { ...patch };
    if (
      sanitized.weight !== undefined &&
      !Number.isFinite(sanitized.weight)
    ) {
      delete sanitized.weight;
    }
    if (sanitized.latency !== undefined) {
      sanitized.latency = Number.isFinite(sanitized.latency)
        ? Math.max(0, sanitized.latency)
        : 0;
    }
    if (sanitized.bandwidth !== undefined) {
      sanitized.bandwidth = Number.isFinite(sanitized.bandwidth)
        ? Math.max(1, sanitized.bandwidth)
        : 1;
    }

    const merged: NetworkEdge = { ...existing, ...sanitized };
    const unchanged =
      merged.weight === existing.weight &&
      merged.latency === existing.latency &&
      merged.bandwidth === existing.bandwidth &&
      merged.status === existing.status &&
      merged.directed === existing.directed &&
      merged.source === existing.source &&
      merged.target === existing.target;
    if (unchanged) return;

    const updatedTopo: NetworkTopology = {
      ...topo,
      edges: topo.edges.map((e) => (e.id === id ? merged : e)),
      updatedAt: new Date().toISOString(),
    };
    const updated = get().topologies.map((t) =>
      t.id === topo.id ? updatedTopo : t
    );
    saveTopologies(updated);
    set((state) => ({
      topologies: updated,
      ...(recordHistory
        ? { historyByTopology: pushPastSnapshot(state.historyByTopology, topo) }
        : {}),
    }));
  },

  deleteEdge: (id) => {
    const topo = get().getActiveTopology();
    if (!topo.edges.some((e) => e.id === id)) return;
    const updatedTopo: NetworkTopology = {
      ...topo,
      edges: topo.edges.filter((e) => e.id !== id),
      updatedAt: new Date().toISOString(),
    };
    const updated = get().topologies.map((t) =>
      t.id === topo.id ? updatedTopo : t
    );
    saveTopologies(updated);
    set((state) => ({
      topologies: updated,
      historyByTopology: pushPastSnapshot(state.historyByTopology, topo),
    }));
  },

  setEdgeStatus: (id, status) => {
    get().updateEdge(id, { status });
  },

  recoverAllComponents: () => {
    const topo = get().getActiveTopology();
    const hasFailure =
      topo.nodes.some((n) => n.status === 'failed') ||
      topo.edges.some((e) => e.status === 'failed');
    if (!hasFailure) return;
    const updatedTopo: NetworkTopology = {
      ...topo,
      nodes: topo.nodes.map((n) => ({ ...n, status: 'active' })),
      edges: topo.edges.map((e) =>
        e.status === 'failed' ? { ...e, status: 'active' } : e
      ),
      updatedAt: new Date().toISOString(),
    };
    const updated = get().topologies.map((t) =>
      t.id === topo.id ? updatedTopo : t
    );
    saveTopologies(updated);
    set((state) => ({
      topologies: updated,
      historyByTopology: pushPastSnapshot(state.historyByTopology, topo),
    }));
  },

  setSourceNodeId: (id) => {
    saveSessionState({ sourceNodeId: id, stepIndex: 0, hasActiveSimulation: false });
    set({ sourceNodeId: id });
  },
  setDestinationNodeId: (id) => {
    saveSessionState({
      destinationNodeId: id,
      stepIndex: 0,
      hasActiveSimulation: false,
    });
    set({ destinationNodeId: id });
  },
  setSelectedAlgorithm: (algo) => {
    saveSessionState({
      selectedAlgorithm: algo,
      stepIndex: 0,
      hasActiveSimulation: false,
    });
    set({ selectedAlgorithm: algo });
  },
  setShowEdgeWeights: (show) => {
    saveSessionState({ showEdgeWeights: show });
    set({ showEdgeWeights: show });
  },
  toggleShowEdgeWeights: () => {
    const next = !(get().showEdgeWeights ?? true);
    saveSessionState({ showEdgeWeights: next });
    set({ showEdgeWeights: next });
  },

  markModuleCompleted: (algo) => {
    const prev = get().learningProgress;
    if (prev.completedModules.includes(algo)) return;
    const next: LearningProgress = {
      ...prev,
      completedModules: [...prev.completedModules, algo],
    };
    saveLearningProgress(next);
    set({ learningProgress: next });
  },

  markChallengeCompleted: (challengeId, score) => {
    const prev = get().learningProgress;
    const completed = prev.completedChallenges.includes(challengeId)
      ? prev.completedChallenges
      : [...prev.completedChallenges, challengeId];
    const next: LearningProgress = {
      ...prev,
      completedChallenges: completed,
      quizScores:
        score !== undefined
          ? { ...prev.quizScores, [challengeId]: score }
          : prev.quizScores,
    };
    saveLearningProgress(next);
    set({ learningProgress: next });
  },
}));
