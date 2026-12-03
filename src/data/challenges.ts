import type { NetworkEdge, NetworkNode } from '../types/network';

export type ChallengeKind =
  | 'manual-path'
  | 'predict-next-node'
  | 'identify-failed-link'
  | 'select-alternative-route'
  | 'identify-algorithm'
  | 'mcq';

export interface ChallengeItem {
  id: string;
  title: string;
  kind: ChallengeKind;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  prompt: string;
  nodes?: NetworkNode[];
  edges?: NetworkEdge[];
  sourceId?: string;
  destinationId?: string;
  /** For manual-path: valid expected path(s) */
  expectedPaths?: string[][];
  /** For MCQ / predict-next-node / identify-failed-link / select-alternative-route / identify-algorithm */
  options?: { id: string; label: string }[];
  correctOptionId?: string;
  explanation: string;
}

const BASE_CHALLENGE_NODES: NetworkNode[] = [
  { id: 'A', label: 'A (Src)', type: 'computer', position: { x: 60, y: 160 }, status: 'active' },
  { id: 'B', label: 'B', type: 'router', position: { x: 240, y: 60 }, status: 'active' },
  { id: 'C', label: 'C', type: 'router', position: { x: 240, y: 260 }, status: 'active' },
  { id: 'D', label: 'D', type: 'router', position: { x: 430, y: 160 }, status: 'active' },
  { id: 'E', label: 'E (Dst)', type: 'server', position: { x: 610, y: 160 }, status: 'active' },
];

const BASE_CHALLENGE_EDGES: NetworkEdge[] = [
  { id: 'eAB', source: 'A', target: 'B', weight: 6, latency: 15, bandwidth: 1000, status: 'active', directed: false },
  { id: 'eAC', source: 'A', target: 'C', weight: 2, latency: 5, bandwidth: 1000, status: 'active', directed: false },
  { id: 'eCB', source: 'C', target: 'B', weight: 2, latency: 6, bandwidth: 1000, status: 'active', directed: false },
  { id: 'eBD', source: 'B', target: 'D', weight: 3, latency: 8, bandwidth: 1000, status: 'active', directed: false },
  { id: 'eCD', source: 'C', target: 'D', weight: 7, latency: 20, bandwidth: 1000, status: 'active', directed: false },
  { id: 'eDE', source: 'D', target: 'E', weight: 2, latency: 5, bandwidth: 1000, status: 'active', directed: false },
  { id: 'eBE', source: 'B', target: 'E', weight: 9, latency: 30, bandwidth: 500, status: 'active', directed: false },
];

export const CHALLENGES: ChallengeItem[] = [
  {
    id: 'ch-manual-shortest',
    title: 'Manual Shortest-Path Trace',
    kind: 'manual-path',
    difficulty: 'Beginner',
    prompt:
      'Click the nodes in order from A (Src) to E (Dst) to construct the lowest total-weight path.',
    nodes: BASE_CHALLENGE_NODES,
    edges: BASE_CHALLENGE_EDGES,
    sourceId: 'A',
    destinationId: 'E',
    expectedPaths: [['A', 'C', 'B', 'D', 'E']],
    explanation:
      'A → C (2) → B (2) → D (3) → E (2) yields a total cost of 9, which is cheaper than A → B → D → E (11) and A → C → D → E (11).',
  },
  {
    id: 'ch-dijkstra-next',
    title: 'Predict Next Dijkstra Node',
    kind: 'predict-next-node',
    difficulty: 'Intermediate',
    prompt:
      'Dijkstra starts at A (dist[A]=0). After settling A, tentative distances are dist[B]=6 and dist[C]=2. Then C is settled and relaxes B to dist[B]=4 and D to dist[D]=9. Which unvisited node will Dijkstra process NEXT?',
    nodes: BASE_CHALLENGE_NODES,
    edges: BASE_CHALLENGE_EDGES,
    sourceId: 'A',
    destinationId: 'E',
    options: [
      { id: 'B', label: 'Router B (tentative dist = 4)' },
      { id: 'D', label: 'Router D (tentative dist = 9)' },
      { id: 'E', label: 'Server E (tentative dist = ∞)' },
      { id: 'C', label: 'Router C (already settled)' },
    ],
    correctOptionId: 'B',
    explanation:
      'Dijkstra’s priority queue always pops the unvisited node with the smallest tentative distance. Between B (4) and D (9), B is selected next.',
  },
  {
    id: 'ch-failed-link',
    title: 'Identify the Failed Connection',
    kind: 'identify-failed-link',
    difficulty: 'Beginner',
    prompt:
      'Inspect the topology below: the primary optimal path A → C → B → D → E is disrupted. Which link failed?',
    nodes: BASE_CHALLENGE_NODES,
    edges: BASE_CHALLENGE_EDGES.map((e) =>
      e.id === 'eBD' ? { ...e, status: 'failed' as const } : e
    ),
    sourceId: 'A',
    destinationId: 'E',
    options: [
      { id: 'eAC', label: 'Link A ↔ C (weight 2)' },
      { id: 'eBD', label: 'Link B ↔ D (weight 3)' },
      { id: 'eDE', label: 'Link D ↔ E (weight 2)' },
      { id: 'eCB', label: 'Link C ↔ B (weight 2)' },
    ],
    correctOptionId: 'eBD',
    explanation:
      'Link B ↔ D is marked failed (red dashed line), severing the A → C → B → D → E primary route.',
  },
  {
    id: 'ch-alt-route',
    title: 'Select the Best Alternative Route',
    kind: 'select-alternative-route',
    difficulty: 'Intermediate',
    prompt:
      'With link B ↔ D failed (shown in red), which remaining loopless path from A to E has the lowest total cost?',
    nodes: BASE_CHALLENGE_NODES,
    edges: BASE_CHALLENGE_EDGES.map((e) =>
      e.id === 'eBD' ? { ...e, status: 'failed' as const } : e
    ),
    sourceId: 'A',
    destinationId: 'E',
    options: [
      { id: 'p1', label: 'A → C → D → E (cost 2 + 7 + 2 = 11)' },
      { id: 'p2', label: 'A → C → B → E (cost 2 + 2 + 9 = 13)' },
      { id: 'p3', label: 'A → B → E (cost 6 + 9 = 15)' },
      { id: 'p4', label: 'No valid route exists' },
    ],
    correctOptionId: 'p1',
    explanation:
      'Without B ↔ D, A → C → D → E has cost 11, beating A → C → B → E (13) and A → B → E (15).',
  },
  {
    id: 'ch-identify-algo',
    title: 'Identify the Right Algorithm',
    kind: 'identify-algorithm',
    difficulty: 'Intermediate',
    prompt:
      'A network administrator needs to compute shortest paths from a gateway to all subnets, and some policy links have negative cost adjustments (with no negative cycles). Which single-source algorithm should be selected?',
    options: [
      { id: 'dijkstra', label: "Dijkstra's Algorithm" },
      { id: 'bellman-ford', label: 'Bellman-Ford Algorithm' },
      { id: 'bfs', label: 'Breadth-First Search (BFS)' },
      { id: 'dfs', label: 'Depth-First Search (DFS)' },
    ],
    correctOptionId: 'bellman-ford',
    explanation:
      'Bellman-Ford handles negative edge weights safely and detects negative cycles, whereas Dijkstra requires non-negative weights and BFS/DFS ignore weights.',
  },
  {
    id: 'ch-mcq-objective',
    title: 'Optimization Objectives Check',
    kind: 'mcq',
    difficulty: 'Beginner',
    prompt:
      'Suppose Route 1 has 2 hops with link weights [10, 10] (total 20), and Route 2 has 4 hops with link weights [1, 2, 2, 1] (total 6). Which routes do BFS and Dijkstra choose respectively?',
    options: [
      { id: 'o1', label: 'BFS chooses Route 1 (2 hops); Dijkstra chooses Route 2 (cost 6)' },
      { id: 'o2', label: 'Both choose Route 2' },
      { id: 'o3', label: 'Both choose Route 1' },
      { id: 'o4', label: 'BFS chooses Route 2; Dijkstra chooses Route 1' },
    ],
    correctOptionId: 'o1',
    explanation:
      'BFS optimizes minimum hop count (2 < 4) by ignoring weights, whereas Dijkstra optimizes minimum cumulative weight (6 < 20).',
  },
];
