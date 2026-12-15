import { isKnownNodeType, normalizeDeviceType } from '../data/deviceTypes';
import type {
  AlgorithmId,
  LearningProgress,
  NetworkEdge,
  NetworkNode,
  NetworkTopology,
} from '../types/network';

const TOPOLOGIES_KEY = 'routelab_topologies_v1';
const ACTIVE_TOPOLOGY_KEY = 'routelab_active_topology_v1';
const PROGRESS_KEY = 'routelab_learning_progress_v1';
const SESSION_KEY = 'routelab_session_v1';
const QUIZ_KEY = 'routelab_quiz_state_v1';

const VALID_NODE_STATUSES = new Set(['active', 'failed']);
const VALID_EDGE_STATUSES = new Set(['active', 'disabled', 'failed']);
const VALID_ALGORITHMS = new Set<AlgorithmId>([
  'dijkstra',
  'bellman-ford',
  'bfs',
  'dfs',
  'a-star',
  'floyd-warshall',
]);
const VALID_ROUTES = new Set([
  'dashboard',
  'simulator',
  'compare',
  'learn',
  'challenges',
  'quiz',
]);
const VALID_MODES = new Set(['simulate', 'edit', 'fail', 'alternatives']);
const VALID_HEURISTICS = new Set(['euclidean', 'manhattan', 'zero']);
const VALID_SPEEDS = new Set([1200, 650, 220, 0, 300, 120]);

export interface PersistedSessionState {
  version: 1;
  activeRoute: 'dashboard' | 'simulator' | 'compare' | 'learn' | 'challenges' | 'quiz';
  simulatorMode: 'simulate' | 'edit' | 'fail' | 'alternatives';
  sourceNodeId: string;
  destinationNodeId: string;
  selectedAlgorithm: AlgorithmId;
  aStarHeuristic: 'euclidean' | 'manhattan' | 'zero';
  speedMs: number;
  stepIndex: number;
  hasActiveSimulation: boolean;
  showEdgeWeights: boolean;
}

export const DEFAULT_SESSION_STATE: PersistedSessionState = {
  version: 1,
  activeRoute: 'dashboard',
  simulatorMode: 'simulate',
  sourceNodeId: '',
  destinationNodeId: '',
  selectedAlgorithm: 'dijkstra',
  aStarHeuristic: 'euclidean',
  speedMs: 650,
  stepIndex: 0,
  hasActiveSimulation: false,
  showEdgeWeights: true,
};

function isValidNode(n: unknown): n is NetworkNode {
  if (!n || typeof n !== 'object') return false;
  const obj = n as Record<string, unknown>;
  const pos = obj.position as Record<string, unknown> | undefined;
  const hasValidTypeOrMissing =
    obj.type === undefined ||
    obj.type === null ||
    obj.type === '' ||
    isKnownNodeType(obj.type);
  return (
    typeof obj.id === 'string' &&
    obj.id.trim().length > 0 &&
    typeof obj.label === 'string' &&
    hasValidTypeOrMissing &&
    typeof obj.status === 'string' &&
    VALID_NODE_STATUSES.has(obj.status) &&
    !!pos &&
    typeof pos.x === 'number' &&
    Number.isFinite(pos.x) &&
    typeof pos.y === 'number' &&
    Number.isFinite(pos.y)
  );
}

function isValidEdge(e: unknown): e is NetworkEdge {
  if (!e || typeof e !== 'object') return false;
  const obj = e as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.trim().length > 0 &&
    typeof obj.source === 'string' &&
    typeof obj.target === 'string' &&
    typeof obj.weight === 'number' &&
    Number.isFinite(obj.weight) &&
    typeof obj.status === 'string' &&
    VALID_EDGE_STATUSES.has(obj.status)
  );
}

export function isValidTopology(t: unknown): t is NetworkTopology {
  if (!t || typeof t !== 'object' || Array.isArray(t)) return false;
  const obj = t as Record<string, unknown>;
  if (
    typeof obj.id !== 'string' ||
    obj.id.trim().length === 0 ||
    typeof obj.name !== 'string' ||
    !Array.isArray(obj.nodes) ||
    !Array.isArray(obj.edges)
  ) {
    return false;
  }

  const nodeIds = new Set<string>();
  for (const n of obj.nodes) {
    if (!isValidNode(n)) return false;
    if (nodeIds.has(n.id)) return false;
    nodeIds.add(n.id);
  }

  const edgeIds = new Set<string>();
  for (const e of obj.edges) {
    if (!isValidEdge(e)) return false;
    if (edgeIds.has(e.id)) return false;
    if (!nodeIds.has(e.source) || !nodeIds.has(e.target)) return false;
    edgeIds.add(e.id);
  }

  return true;
}

function normalizeTopology(t: NetworkTopology): NetworkTopology {
  return {
    ...t,
    description: typeof t.description === 'string' ? t.description : '',
    createdAt: typeof t.createdAt === 'string' ? t.createdAt : new Date().toISOString(),
    updatedAt: typeof t.updatedAt === 'string' ? t.updatedAt : new Date().toISOString(),
    nodes: t.nodes.map((n) => ({
      ...n,
      type: normalizeDeviceType(n.type),
    })),
    edges: t.edges.map((e) => ({
      ...e,
      latency:
        typeof e.latency === 'number' && Number.isFinite(e.latency)
          ? Math.max(0, e.latency)
          : Math.max(1, Math.abs(e.weight) * 3),
      bandwidth:
        typeof e.bandwidth === 'number' && Number.isFinite(e.bandwidth)
          ? Math.max(1, e.bandwidth)
          : 1000,
      directed: Boolean(e.directed),
    })),
  };
}

export function loadTopologies(): NetworkTopology[] {
  try {
    const raw = localStorage.getItem(TOPOLOGIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidTopology).map(normalizeTopology);
  } catch {
    return [];
  }
}

export function saveTopologies(topologies: NetworkTopology[]): void {
  try {
    localStorage.setItem(TOPOLOGIES_KEY, JSON.stringify(topologies));
  } catch {
    // Ignore quota errors
  }
}

export function loadActiveTopologyId(): string | null {
  try {
    const val = localStorage.getItem(ACTIVE_TOPOLOGY_KEY);
    return typeof val === 'string' && val.trim().length > 0 ? val : null;
  } catch {
    return null;
  }
}

export function saveActiveTopologyId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_TOPOLOGY_KEY, id);
  } catch {
    // Ignore
  }
}

const DEFAULT_PROGRESS: LearningProgress = {
  completedModules: [],
  completedChallenges: [],
  quizScores: {},
};

export function loadLearningProgress(): LearningProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS, quizScores: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_PROGRESS, quizScores: {} };
    }
    const rawScores = parsed.quizScores;
    const quizScores: Record<string, number> = {};
    if (rawScores && typeof rawScores === 'object' && !Array.isArray(rawScores)) {
      for (const [k, v] of Object.entries(rawScores)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          quizScores[k] = v;
        }
      }
    }
    return {
      completedModules: Array.isArray(parsed.completedModules)
        ? parsed.completedModules.filter(
            (m: unknown): m is AlgorithmId =>
              typeof m === 'string' && VALID_ALGORITHMS.has(m as AlgorithmId)
          )
        : [],
      completedChallenges: Array.isArray(parsed.completedChallenges)
        ? parsed.completedChallenges.filter((c: unknown): c is string => typeof c === 'string')
        : [],
      quizScores,
    };
  } catch {
    return { ...DEFAULT_PROGRESS, quizScores: {} };
  }
}

export function saveLearningProgress(progress: LearningProgress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore
  }
}

export function loadSessionState(): PersistedSessionState {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return { ...DEFAULT_SESSION_STATE };
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      parsed.version !== 1
    ) {
      return { ...DEFAULT_SESSION_STATE };
    }

    const p = parsed as Record<string, unknown>;
    return {
      version: 1,
      activeRoute:
        typeof p.activeRoute === 'string' && VALID_ROUTES.has(p.activeRoute)
          ? (p.activeRoute as PersistedSessionState['activeRoute'])
          : DEFAULT_SESSION_STATE.activeRoute,
      simulatorMode:
        typeof p.simulatorMode === 'string' && VALID_MODES.has(p.simulatorMode)
          ? (p.simulatorMode as PersistedSessionState['simulatorMode'])
          : DEFAULT_SESSION_STATE.simulatorMode,
      sourceNodeId: typeof p.sourceNodeId === 'string' ? p.sourceNodeId : '',
      destinationNodeId: typeof p.destinationNodeId === 'string' ? p.destinationNodeId : '',
      selectedAlgorithm:
        typeof p.selectedAlgorithm === 'string' &&
        VALID_ALGORITHMS.has(p.selectedAlgorithm as AlgorithmId)
          ? (p.selectedAlgorithm as AlgorithmId)
          : DEFAULT_SESSION_STATE.selectedAlgorithm,
      aStarHeuristic:
        typeof p.aStarHeuristic === 'string' && VALID_HEURISTICS.has(p.aStarHeuristic)
          ? (p.aStarHeuristic as PersistedSessionState['aStarHeuristic'])
          : DEFAULT_SESSION_STATE.aStarHeuristic,
      speedMs:
        typeof p.speedMs === 'number' && Number.isFinite(p.speedMs) && VALID_SPEEDS.has(p.speedMs)
          ? p.speedMs
          : DEFAULT_SESSION_STATE.speedMs,
      stepIndex:
        typeof p.stepIndex === 'number' && Number.isInteger(p.stepIndex) && p.stepIndex >= 0
          ? p.stepIndex
          : 0,
      hasActiveSimulation: Boolean(p.hasActiveSimulation),
      showEdgeWeights:
        typeof p.showEdgeWeights === 'boolean'
          ? p.showEdgeWeights
          : DEFAULT_SESSION_STATE.showEdgeWeights,
    };
  } catch {
    return { ...DEFAULT_SESSION_STATE };
  }
}

export function saveSessionState(patch: Partial<PersistedSessionState>): void {
  try {
    const current = loadSessionState();
    const next: PersistedSessionState = {
      ...current,
      ...patch,
      version: 1,
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota / security errors
  }
}

export function loadQuizStorage<T>(fallback: T, validate: (v: unknown) => v is T): T {
  try {
    const raw = localStorage.getItem(QUIZ_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (validate(parsed)) return parsed;
    return fallback;
  } catch {
    return fallback;
  }
}

export function saveQuizStorage(payload: unknown): void {
  try {
    localStorage.setItem(QUIZ_KEY, JSON.stringify(payload));
  } catch {
    // Ignore
  }
}

export function resetCorruptedAppStorage(): void {
  try {
    localStorage.removeItem(TOPOLOGIES_KEY);
    localStorage.removeItem(ACTIVE_TOPOLOGY_KEY);
    localStorage.removeItem(PROGRESS_KEY);
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(QUIZ_KEY);
  } catch {
    // Ignore
  }
}
