import type { LearningProgress, NetworkEdge, NetworkNode, NetworkTopology } from '../types/network';

const TOPOLOGIES_KEY = 'routelab_topologies_v1';
const ACTIVE_TOPOLOGY_KEY = 'routelab_active_topology_v1';
const PROGRESS_KEY = 'routelab_learning_progress_v1';

const VALID_NODE_TYPES = new Set(['computer', 'router', 'server', 'node']);
const VALID_NODE_STATUSES = new Set(['active', 'failed']);
const VALID_EDGE_STATUSES = new Set(['active', 'disabled', 'failed']);

function isValidNode(n: unknown): n is NetworkNode {
  if (!n || typeof n !== 'object') return false;
  const obj = n as Record<string, unknown>;
  const pos = obj.position as Record<string, unknown> | undefined;
  return (
    typeof obj.id === 'string' &&
    typeof obj.label === 'string' &&
    typeof obj.type === 'string' &&
    VALID_NODE_TYPES.has(obj.type) &&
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
    typeof obj.source === 'string' &&
    typeof obj.target === 'string' &&
    typeof obj.weight === 'number' &&
    Number.isFinite(obj.weight) &&
    typeof obj.status === 'string' &&
    VALID_EDGE_STATUSES.has(obj.status)
  );
}

export function isValidTopology(t: unknown): t is NetworkTopology {
  if (!t || typeof t !== 'object') return false;
  const obj = t as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.name === 'string' &&
    Array.isArray(obj.nodes) &&
    obj.nodes.every(isValidNode) &&
    Array.isArray(obj.edges) &&
    obj.edges.every(isValidEdge)
  );
}

export function loadTopologies(): NetworkTopology[] {
  try {
    const raw = localStorage.getItem(TOPOLOGIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidTopology);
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
    return localStorage.getItem(ACTIVE_TOPOLOGY_KEY);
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
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return DEFAULT_PROGRESS;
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
            (m: unknown): m is LearningProgress['completedModules'][number] =>
              typeof m === 'string'
          )
        : [],
      completedChallenges: Array.isArray(parsed.completedChallenges)
        ? parsed.completedChallenges.filter(
            (c: unknown): c is string => typeof c === 'string'
          )
        : [],
      quizScores,
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveLearningProgress(progress: LearningProgress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore
  }
}
