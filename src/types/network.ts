export type DeviceType = 'router' | 'switch' | 'server' | 'pc' | 'firewall';
export type LegacyNodeType = 'computer' | 'node';
export type NodeType = DeviceType | LegacyNodeType;
export type NodeStatus = 'active' | 'failed';
export type EdgeStatus = 'active' | 'disabled' | 'failed';

export interface NetworkNode {
  id: string;
  label: string;
  type: NodeType;
  position: { x: number; y: number };
  status: NodeStatus;
  metadata?: {
    ip?: string;
    asn?: string;
    region?: string;
    notes?: string;
  };
}

export interface NetworkEdge {
  id: string;
  source: string;
  target: string;
  weight: number;
  latency: number; // ms
  bandwidth: number; // Mbps
  status: EdgeStatus;
  directed: boolean;
}

export interface NetworkTopology {
  id: string;
  name: string;
  description: string;
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  createdAt: string;
  updatedAt: string;
}

export type AlgorithmId =
  | 'dijkstra'
  | 'bellman-ford'
  | 'bfs'
  | 'dfs'
  | 'a-star'
  | 'floyd-warshall';

export type SimulationStatus =
  | 'found'
  | 'unreachable'
  | 'negative-cycle'
  | 'invalid-input';

export interface ExecutionStep {
  stepIndex: number;
  type:
    | 'init'
    | 'select-node'
    | 'explore-edge'
    | 'update-distance'
    | 'relax-edge'
    | 'enqueue'
    | 'dequeue'
    | 'push-stack'
    | 'pop-stack'
    | 'matrix-update'
    | 'found'
    | 'unreachable'
    | 'negative-cycle';
  currentNode?: string;
  activeEdge?: string;
  visitedNodes: string[];
  frontierNodes: string[];
  distances: Record<string, number>;
  predecessors: Record<string, string | null>;
  description: string;
  pseudocodeLine: number;
  /** Optional extra data for specific algorithms (e.g. Floyd-Warshall matrix) */
  matrixSnapshot?: number[][];
  matrixNodeOrder?: string[];
}

export interface SimulationResult {
  algorithm: AlgorithmId;
  source: string;
  destination: string;
  path: string[];
  totalCost: number;
  hopCount: number;
  visitedNodes: string[];
  exploredEdges: string[];
  executionSteps: ExecutionStep[];
  executionTimeMs: number;
  status: SimulationStatus;
  errorMessage?: string;
}

export interface AlternativePath {
  rank: number;
  path: string[];
  totalCost: number;
  hopCount: number;
  edgeIds: string[];
}

export interface LearningProgress {
  completedModules: AlgorithmId[];
  completedChallenges: string[];
  quizScores: Record<string, number>;
}
