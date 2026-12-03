import { create } from 'zustand';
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
  loadTopologies,
  saveActiveTopologyId,
  saveLearningProgress,
  saveTopologies,
} from '../utils/storage';

interface RouteLabState {
  topologies: NetworkTopology[];
  activeTopologyId: string;
  sourceNodeId: string;
  destinationNodeId: string;
  selectedAlgorithm: AlgorithmId;
  learningProgress: LearningProgress;

  // Topology getters
  getActiveTopology: () => NetworkTopology;

  // Topology actions
  selectTopology: (id: string) => void;
  createTopology: (name: string, description?: string) => string;
  deleteTopology: (id: string) => void;
  resetToSampleTopology: () => void;

  // Node & Edge mutations on active topology
  addNode: (type: NodeType, position?: { x: number; y: number }, label?: string) => string;
  updateNode: (id: string, patch: Partial<NetworkNode>) => void;
  deleteNode: (id: string) => void;
  setNodeStatus: (id: string, status: NodeStatus) => void;

  addEdge: (source: string, target: string, weight?: number) => string | null;
  updateEdge: (id: string, patch: Partial<NetworkEdge>) => void;
  deleteEdge: (id: string) => void;
  setEdgeStatus: (id: string, status: EdgeStatus) => void;

  recoverAllComponents: () => void;

  // Simulation target selection
  setSourceNodeId: (id: string) => void;
  setDestinationNodeId: (id: string) => void;
  setSelectedAlgorithm: (algo: AlgorithmId) => void;

  // Learning progress
  markModuleCompleted: (algo: AlgorithmId) => void;
  markChallengeCompleted: (challengeId: string, score?: number) => void;
}

function initTopologies(): { topologies: NetworkTopology[]; activeId: string } {
  const saved = loadTopologies();
  const sample = createSampleTopology();
  const topologies = saved.length > 0 ? saved : [sample];
  const savedActiveId = loadActiveTopologyId();
  const activeId =
    savedActiveId && topologies.some((t) => t.id === savedActiveId)
      ? savedActiveId
      : topologies[0].id;
  return { topologies, activeId };
}

const initial = initTopologies();
const initialTopo = initial.topologies.find((t) => t.id === initial.activeId) ?? initial.topologies[0];

export const useRouteLabStore = create<RouteLabState>((set, get) => ({
  topologies: initial.topologies,
  activeTopologyId: initial.activeId,
  sourceNodeId: initialTopo.nodes[0]?.id ?? '',
  destinationNodeId: initialTopo.nodes[initialTopo.nodes.length - 1]?.id ?? '',
  selectedAlgorithm: 'dijkstra',
  learningProgress: loadLearningProgress(),

  getActiveTopology: () => {
    const { topologies, activeTopologyId } = get();
    return topologies.find((t) => t.id === activeTopologyId) ?? topologies[0];
  },

  selectTopology: (id) => {
    const topo = get().topologies.find((t) => t.id === id);
    if (!topo) return;
    saveActiveTopologyId(id);
    set({
      activeTopologyId: id,
      sourceNodeId: topo.nodes[0]?.id ?? '',
      destinationNodeId: topo.nodes[topo.nodes.length - 1]?.id ?? '',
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
          label: 'Node-1',
          type: 'computer',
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
    set({
      topologies: updated,
      activeTopologyId: id,
      sourceNodeId: 'n1',
      destinationNodeId: 'n2',
    });
    return id;
  },

  deleteTopology: (id) => {
    const { topologies, activeTopologyId } = get();
    if (topologies.length <= 1) return;
    const filtered = topologies.filter((t) => t.id !== id);
    const nextActive =
      activeTopologyId === id ? filtered[0].id : activeTopologyId;
    saveTopologies(filtered);
    saveActiveTopologyId(nextActive);
    const nextTopo = filtered.find((t) => t.id === nextActive) ?? filtered[0];
    set({
      topologies: filtered,
      activeTopologyId: nextActive,
      sourceNodeId: nextTopo.nodes[0]?.id ?? '',
      destinationNodeId: nextTopo.nodes[nextTopo.nodes.length - 1]?.id ?? '',
    });
  },

  resetToSampleTopology: () => {
    const sample = createSampleTopology();
    const { topologies } = get();
    const exists = topologies.some((t) => t.id === SAMPLE_TOPOLOGY_ID);
    const updated = exists
      ? topologies.map((t) => (t.id === SAMPLE_TOPOLOGY_ID ? sample : t))
      : [sample, ...topologies];
    saveTopologies(updated);
    saveActiveTopologyId(SAMPLE_TOPOLOGY_ID);
    set({
      topologies: updated,
      activeTopologyId: SAMPLE_TOPOLOGY_ID,
      sourceNodeId: sample.nodes[0].id,
      destinationNodeId: sample.nodes[sample.nodes.length - 1].id,
    });
  },

  addNode: (type, position, label) => {
    const topo = get().getActiveTopology();
    const id = `n-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
    const prefix =
      type === 'router'
        ? 'R'
        : type === 'server'
          ? 'SRV'
          : type === 'computer'
            ? 'PC'
            : 'N';
    const count = topo.nodes.filter((n) => n.type === type).length + 1;
    const newNode: NetworkNode = {
      id,
      label: label ?? `${prefix}-${count}`,
      type,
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
    set({ topologies: updated });
    return id;
  },

  updateNode: (id, patch) => {
    const topo = get().getActiveTopology();
    const updatedTopo: NetworkTopology = {
      ...topo,
      nodes: topo.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
      updatedAt: new Date().toISOString(),
    };
    const updated = get().topologies.map((t) =>
      t.id === topo.id ? updatedTopo : t
    );
    saveTopologies(updated);
    set({ topologies: updated });
  },

  deleteNode: (id) => {
    const topo = get().getActiveTopology();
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
    set((state) => ({
      topologies: updated,
      sourceNodeId:
        state.sourceNodeId === id ? updatedNodes[0]?.id ?? '' : state.sourceNodeId,
      destinationNodeId:
        state.destinationNodeId === id
          ? updatedNodes[updatedNodes.length - 1]?.id ?? ''
          : state.destinationNodeId,
    }));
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
    set({ topologies: updated });
    return id;
  },

  updateEdge: (id, patch) => {
    const topo = get().getActiveTopology();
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
    const updatedTopo: NetworkTopology = {
      ...topo,
      edges: topo.edges.map((e) => (e.id === id ? { ...e, ...sanitized } : e)),
      updatedAt: new Date().toISOString(),
    };
    const updated = get().topologies.map((t) =>
      t.id === topo.id ? updatedTopo : t
    );
    saveTopologies(updated);
    set({ topologies: updated });
  },

  deleteEdge: (id) => {
    const topo = get().getActiveTopology();
    const updatedTopo: NetworkTopology = {
      ...topo,
      edges: topo.edges.filter((e) => e.id !== id),
      updatedAt: new Date().toISOString(),
    };
    const updated = get().topologies.map((t) =>
      t.id === topo.id ? updatedTopo : t
    );
    saveTopologies(updated);
    set({ topologies: updated });
  },

  setEdgeStatus: (id, status) => {
    get().updateEdge(id, { status });
  },

  recoverAllComponents: () => {
    const topo = get().getActiveTopology();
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
    set({ topologies: updated });
  },

  setSourceNodeId: (id) => set({ sourceNodeId: id }),
  setDestinationNodeId: (id) => set({ destinationNodeId: id }),
  setSelectedAlgorithm: (algo) => set({ selectedAlgorithm: algo }),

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
