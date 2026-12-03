import type { AlgorithmId } from '../types/network';

export interface KnowledgeQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface AlgorithmModule {
  id: AlgorithmId;
  name: string;
  shortName: string;
  category: 'Weighted Shortest Path' | 'Unweighted / Traversal' | 'Heuristic Search' | 'All-Pairs Shortest Path';
  objective: string;
  summary: string;
  introduction: string;
  purpose: string;
  howItWorks: string;
  steps: string[];
  pseudocode: string[];
  timeComplexity: string;
  spaceComplexity: string;
  supportsNegativeWeights: boolean;
  guaranteesOptimal: string;
  advantages: string[];
  limitations: string[];
  realWorldApplications: string[];
  questions: KnowledgeQuestion[];
}

export const ALGORITHM_MODULES: Record<AlgorithmId, AlgorithmModule> = {
  dijkstra: {
    id: 'dijkstra',
    name: "Dijkstra's Algorithm",
    shortName: 'Dijkstra',
    category: 'Weighted Shortest Path',
    objective: 'Minimizes total non-negative edge weight (cost) from a single source.',
    summary:
      'Greedy priority-queue algorithm that computes optimal least-cost routes across networks with non-negative link metrics.',
    introduction:
      "Conceived by Edsger W. Dijkstra in 1956, Dijkstra's algorithm is the foundational shortest-path algorithm behind link-state Internet routing protocols such as OSPF (Open Shortest Path First) and IS-IS.",
    purpose:
      'Find the minimum-cost path from a single source node to a destination (or all reachable nodes) when every link cost is zero or positive.',
    howItWorks:
      'It maintains a tentative distance to every node and uses a min-priority queue to always settle the unvisited node with the smallest known distance first. Once a node is settled, its shortest distance is final because no negative edges exist to lower it later.',
    steps: [
      'Assign distance 0 to the source node and ∞ to all other nodes; push source into a min-priority queue.',
      'Pop the unvisited node u with the smallest tentative distance.',
      'If u is the destination, stop early—its shortest path is finalized.',
      'Inspect every active neighbor v of u. Compute alt = dist[u] + weight(u, v).',
      'If alt < dist[v], update dist[v] = alt, set predecessor[v] = u, and push v into the priority queue.',
      'Repeat until the destination is reached or the queue is empty.',
    ],
    pseudocode: [
      'dist[src] ← 0; dist[v] ← ∞; pq.push(0, src)',
      'while pq is not empty:',
      '  u ← pq.popMin()',
      '  if u is visited: continue; mark u visited',
      '  if u == dest: break',
      '  for each active neighbor (v, w) of u:',
      '    alt ← dist[u] + w',
      '    if alt < dist[v]:',
      '      dist[v] ← alt; prev[v] ← u; pq.push(alt, v)',
      'return reconstructPath(prev, src, dest)',
      'return UNREACHABLE',
    ],
    timeComplexity: 'O((V + E) log V) with a binary min-heap',
    spaceComplexity: 'O(V + E)',
    supportsNegativeWeights: false,
    guaranteesOptimal: 'Yes, whenever all edge weights ≥ 0.',
    advantages: [
      'Guaranteed optimal least-cost path for non-negative link weights.',
      'Fast in practice with a priority queue and supports early exit upon reaching destination.',
      'Deterministic and widely used in link-state routing (OSPF, IS-IS).',
    ],
    limitations: [
      'Fails or produces incorrect paths if any reachable link has a negative weight.',
      'Explores radially in all directions unless paired with a goal heuristic (unlike A*).',
    ],
    realWorldApplications: [
      'OSPF (Open Shortest Path First) and IS-IS interior gateway routing protocols',
      'Traffic engineering & MPLS path computation',
      'GPS road navigation systems (with non-negative travel times)',
    ],
    questions: [
      {
        id: 'dijk-q1',
        question: 'Why does Dijkstra’s algorithm fail with negative edge weights?',
        options: [
          'The priority queue cannot store negative numbers',
          'It assumes a settled node’s distance can never be improved by a later path',
          'It only works on directed acyclic graphs',
          'It ignores edge weights completely',
        ],
        correctIndex: 1,
        explanation:
          'Dijkstra greedily locks in the distance of the popped node. A negative edge explored later could create a cheaper path to an already settled node.',
      },
      {
        id: 'dijk-q2',
        question: 'Which property does Dijkstra optimize in a weighted network?',
        options: [
          'Minimum number of hops regardless of weight',
          'Maximum bandwidth along the path',
          'Minimum sum of non-negative edge weights',
          'Deepest traversal order',
        ],
        correctIndex: 2,
        explanation:
          'Dijkstra minimizes the cumulative sum of non-negative edge weights, even if that route uses more hops than an expensive direct link.',
      },
    ],
  },
  'bellman-ford': {
    id: 'bellman-ford',
    name: 'Bellman-Ford Algorithm',
    shortName: 'Bellman-Ford',
    category: 'Weighted Shortest Path',
    objective: 'Minimizes total edge weight and handles negative weights & negative-cycle detection.',
    summary:
      'Iterative edge-relaxation algorithm that handles negative link weights and detects negative-weight routing loops.',
    introduction:
      'Developed by Richard Bellman and Lester Ford Jr., Bellman-Ford underpins classic distance-vector routing protocols such as RIP (Routing Information Protocol).',
    purpose:
      'Compute shortest paths from a single source even when edges have negative weights, and reliably detect reachable negative-weight cycles.',
    howItWorks:
      'Any simple path in a graph of V nodes has at most V − 1 edges. Bellman-Ford relaxes every edge V − 1 times so shortest path estimates propagate hop by hop. A final V-th pass checks if any edge can still be relaxed—if so, a negative cycle exists.',
    steps: [
      'Initialize dist[source] = 0 and dist[all others] = ∞.',
      'Repeat V − 1 passes over all active directed edges (u → v, weight w).',
      'For each edge, if dist[u] + w < dist[v], update dist[v] and predecessor[v] = u.',
      'Optimization: stop early if an entire pass yields zero updates.',
      'Perform one extra pass over all edges; if any dist[u] + w < dist[v], report a negative-weight cycle.',
    ],
    pseudocode: [
      'dist[src] ← 0; dist[v] ← ∞; prev[v] ← null',
      'for i ← 1 to |V| - 1:',
      '  for each edge (u, v, w) in E:',
      '    if dist[u] + w < dist[v]:',
      '      dist[v] ← dist[u] + w; prev[v] ← u',
      '  if no updates in pass: break',
      'for each edge (u, v, w) in E:',
      '  if dist[u] + w < dist[v]:',
      '    return NEGATIVE_CYCLE',
      'return reconstructPath(prev, src, dest)',
      'return UNREACHABLE',
    ],
    timeComplexity: 'O(V · E)',
    spaceComplexity: 'O(V)',
    supportsNegativeWeights: true,
    guaranteesOptimal: 'Yes, provided no reachable negative-weight cycle exists.',
    advantages: [
      'Supports negative edge weights without failing silently.',
      'Explicitly detects reachable negative-weight cycles.',
      'Naturally maps to distributed distance-vector updates between neighboring routers.',
    ],
    limitations: [
      'Slower than Dijkstra (O(V · E) vs O((V + E) log V)) on dense non-negative graphs.',
      'Suffers from slow convergence (“count-to-infinity”) in naive distributed implementations.',
    ],
    realWorldApplications: [
      'Distance-vector routing protocols (RIP, RIPv2, EIGRP concepts)',
      'BGP policy routing concepts (path-vector extensions)',
      'Currency arbitrage & financial cycle detection',
    ],
    questions: [
      {
        id: 'bf-q1',
        question: 'Why does Bellman-Ford run at most V − 1 relaxation passes?',
        options: [
          'Because routers only have V − 1 interfaces',
          'Any shortest simple path has at most V − 1 edges',
          'Negative cycles always have length V',
          'It visits each edge only once per simulation',
        ],
        correctIndex: 1,
        explanation:
          'A loopless path across V vertices can contain at most V − 1 edges, so V − 1 passes are sufficient to settle all shortest simple paths.',
      },
      {
        id: 'bf-q2',
        question: 'What happens if an edge can still be relaxed during the V-th pass?',
        options: [
          'The destination is unreachable',
          'The graph is disconnected',
          'A reachable negative-weight cycle exists',
          'The source equals the destination',
        ],
        correctIndex: 2,
        explanation:
          'If a path improves beyond V − 1 edges, it must repeat a vertex with a net negative cycle weight.',
      },
    ],
  },
  bfs: {
    id: 'bfs',
    name: 'Breadth-First Search (BFS)',
    shortName: 'BFS',
    category: 'Unweighted / Traversal',
    objective: 'Minimizes the number of hops (edges) — ignores link weights.',
    summary:
      'FIFO queue-based level-order traversal that guarantees the fewest-hop path between source and destination.',
    introduction:
      'Breadth-First Search explores a network in expanding concentric layers of hop distance from the source, treating every active link as having unit cost 1.',
    purpose:
      'Find the path with the minimum number of hops (edges) in an unweighted network, or discover all reachable nodes layer by layer.',
    howItWorks:
      'BFS uses a First-In-First-Out (FIFO) queue. Starting from the source at hop 0, it visits all 1-hop neighbors before moving to 2-hop neighbors, ensuring the first time the destination is reached, it is via the minimum number of hops.',
    steps: [
      'Mark source as visited, set hop[source] = 0, and enqueue source.',
      'Dequeue node u from the front of the FIFO queue.',
      'Inspect each active neighbor v of u.',
      'If v has not been visited: mark visited, record hop[v] = hop[u] + 1, set predecessor[v] = u, and enqueue v.',
      'Stop as soon as destination is discovered or the queue becomes empty.',
    ],
    pseudocode: [
      'visited.add(src); queue.enqueue(src)',
      'while queue is not empty:',
      '  u ← queue.dequeue()',
      '  for each active neighbor v of u:',
      '    if v not in visited:',
      '      visited.add(v); prev[v] ← u',
      '      queue.enqueue(v)',
      '      if v == dest: break',
      '',
      'return reconstructPath(prev, src, dest)',
      'return UNREACHABLE',
    ],
    timeComplexity: 'O(V + E)',
    spaceComplexity: 'O(V)',
    supportsNegativeWeights: false,
    guaranteesOptimal: 'Optimal for minimum hop count (unweighted); NOT optimal for weighted link costs.',
    advantages: [
      'Linear time O(V + E) — faster than weighted shortest-path algorithms.',
      'Always finds the route with the fewest intermediate hops.',
      'Simple FIFO queue mechanics.',
    ],
    limitations: [
      'Ignores link weights, latency, and bandwidth.',
      'May choose a congested or high-cost 2-hop link over a fast 4-hop backbone path.',
    ],
    realWorldApplications: [
      'RIP hop-count metric routing (when links are unweighted)',
      'Peer-to-peer network flooding & neighbor discovery',
      'Spanning-tree / broadcast reachability checks',
    ],
    questions: [
      {
        id: 'bfs-q1',
        question: 'What does BFS optimize when routing between two nodes?',
        options: [
          'Minimum cumulative edge weight',
          'Minimum number of hops (edges)',
          'Highest link bandwidth',
          'Longest path without cycles',
        ],
        correctIndex: 1,
        explanation:
          'BFS treats all edges equally and minimizes hop count. On weighted graphs, a minimum-hop path can have a higher total weight than a multi-hop path.',
      },
    ],
  },
  dfs: {
    id: 'dfs',
    name: 'Depth-First Search (DFS)',
    shortName: 'DFS',
    category: 'Unweighted / Traversal',
    objective: 'Explores connectivity deeply along a branch first — does NOT optimize cost or hops.',
    summary:
      'LIFO stack-based traversal that probes deep into network branches to verify reachability and discover topology structure.',
    introduction:
      'Depth-First Search follows one path as deep as possible before backtracking. Unlike Dijkstra or BFS, DFS is a graph traversal algorithm rather than an optimal routing algorithm.',
    purpose:
      'Verify whether a destination is reachable, explore connected components, detect cycles, or trace topological ordering.',
    howItWorks:
      'Using a Last-In-First-Out (LIFO) stack (or recursion), DFS pops the most recently discovered node, marks it visited, and pushes unvisited neighbors onto the stack.',
    steps: [
      'Push the source node onto the LIFO stack.',
      'Pop node u from the top of the stack; skip if already visited.',
      'Mark u as visited; if u == destination, stop.',
      'Push each unvisited active neighbor v of u onto the stack and record predecessor[v] = u.',
      'Repeat until the destination is visited or the stack is empty.',
    ],
    pseudocode: [
      'stack.push(src)',
      'while stack is not empty:',
      '  u ← stack.pop()',
      '  if u in visited: continue; mark u visited',
      '  if u == dest: break',
      '  for each active neighbor v of u:',
      '    if v not in visited:',
      '      prev[v] ← u; stack.push(v)',
      '',
      'return reconstructPath(prev, src, dest)',
      'return UNREACHABLE',
    ],
    timeComplexity: 'O(V + E)',
    spaceComplexity: 'O(V)',
    supportsNegativeWeights: false,
    guaranteesOptimal: 'No — finds a valid path if one exists, but not guaranteed shortest by hops or cost.',
    advantages: [
      'Very low memory footprint on deep, narrow graphs.',
      'Fast O(V + E) connectivity verification and cycle detection.',
      'Essential building block for bridges, articulation points, and biconnected components.',
    ],
    limitations: [
      'Does NOT guarantee shortest path by edge weight or hop count.',
      'Path depends heavily on neighbor ordering.',
    ],
    realWorldApplications: [
      'Network reachability & loop/cycle detection',
      'Identifying single points of failure (articulation routers)',
      'Topological sorting & maze/topology probing',
    ],
    questions: [
      {
        id: 'dfs-q1',
        question: 'Is the path returned by DFS guaranteed to be the shortest route?',
        options: [
          'Yes, it always minimizes total cost',
          'Yes, it always minimizes hop count',
          'No, DFS only guarantees finding a valid path if one exists',
          'Only if the graph has negative weights',
        ],
        correctIndex: 2,
        explanation:
          'DFS commits deeply to the first branch on the stack, which can be much longer and costlier than alternative routes.',
      },
    ],
  },
  'a-star': {
    id: 'a-star',
    name: 'A* (A-Star) Search',
    shortName: 'A* Search',
    category: 'Heuristic Search',
    objective: 'Minimizes f(n) = g(n) + h(n) — finds optimal least-cost paths faster using goal-directed heuristics.',
    summary:
      'Informed best-first search that combines exact path cost g(n) with a heuristic estimate h(n) toward the destination.',
    introduction:
      'A* extends Dijkstra’s algorithm by adding a heuristic estimate h(n) of the remaining cost to the destination. When h(n) is admissible (never overestimates the true remaining cost), A* still guarantees the exact optimal path while exploring fewer nodes.',
    purpose:
      'Accelerate single-pair shortest-path search by biasing exploration toward the target node.',
    howItWorks:
      'At each step, A* selects the node minimizing f(n) = g(n) + h(n), where g(n) is the actual cost from the source and h(n) is the estimated distance to the destination. If h(n) = 0, A* reduces identically to Dijkstra.',
    steps: [
      'Set g[src] = 0 and f[src] = h(src, dest); add src to the open set.',
      'Select node current in open set with the smallest f-score.',
      'If current == dest, reconstruct and return the optimal path.',
      'Move current to the closed set and inspect each active neighbor v.',
      'Compute tentativeG = g[current] + weight(current, v). If better, update g[v], f[v] = g[v] + h(v, dest), and add v to open set.',
    ],
    pseudocode: [
      'g[src] ← 0; f[src] ← h(src, dest); openSet.add(src)',
      'while openSet is not empty:',
      '  curr ← node in openSet with min f[curr]',
      '  openSet.remove(curr); closedSet.add(curr)',
      '  if curr == dest: break',
      '  for each neighbor (v, w) of curr:',
      '    tentativeG ← g[curr] + w',
      '    if tentativeG < g[v]:',
      '      prev[v] ← curr; g[v] ← tentativeG; f[v] ← g[v] + h(v)',
      'return reconstructPath(prev, src, dest)',
      'return UNREACHABLE',
    ],
    timeComplexity: 'O(E) best case with strong heuristic; O((V + E) log V) worst case',
    spaceComplexity: 'O(V)',
    supportsNegativeWeights: false,
    guaranteesOptimal: 'Yes, when edge weights ≥ 0 and heuristic h(n) is admissible (never overestimates).',
    advantages: [
      'Explores significantly fewer nodes than Dijkstra on spatial/geometric topologies.',
      'Configurable heuristic allows trading optimality guarantees for speed if desired.',
      'Reduces gracefully to Dijkstra when heuristic h(n) = 0.',
    ],
    limitations: [
      'Requires a meaningful heuristic (e.g., node coordinates or geographic latency estimate).',
      'An inadmissible heuristic (overestimating cost) can cause suboptimal routes.',
    ],
    realWorldApplications: [
      'Geographic WAN / fiber routing with coordinate-based latency bounds',
      'Robotics path planning and game AI navigation',
      'Overlay network & CDN latency-aware path selection',
    ],
    questions: [
      {
        id: 'astar-q1',
        question: 'When is A* guaranteed to find the exact optimal shortest path?',
        options: [
          'Whenever the heuristic overestimates the remaining cost',
          'When edge weights are non-negative and the heuristic is admissible (never overestimates)',
          'Only on unweighted trees',
          'When f(n) = h(n) only',
        ],
        correctIndex: 1,
        explanation:
          'An admissible heuristic h(n) ≤ true_cost(n, dest) ensures A* never prunes a path that could lead to a lower total cost.',
      },
    ],
  },
  'floyd-warshall': {
    id: 'floyd-warshall',
    name: 'Floyd-Warshall Algorithm',
    shortName: 'Floyd-Warshall',
    category: 'All-Pairs Shortest Path',
    objective: 'Computes shortest paths between ALL pairs of nodes simultaneously via dynamic programming.',
    summary:
      'Dynamic-programming matrix algorithm that computes all-pairs shortest distances and detects negative cycles.',
    introduction:
      'Published by Robert Floyd and Stephen Warshall in 1962, this algorithm builds a complete |V| × |V| routing table across every pair of nodes in a network.',
    purpose:
      'Precompute the shortest distance between every pair of routers (i, j) in one unified matrix computation.',
    howItWorks:
      'It iterates over each node k as a potential intermediate router. For every pair (i, j), it checks whether routing i → k → j is cheaper than the best known path i → j. If dist[i][i] becomes negative for any node i, a negative cycle exists.',
    steps: [
      'Initialize a |V| × |V| matrix D where D[i][i] = 0, direct edges have weight w, and missing links are ∞.',
      'For each intermediate node k from 0 to |V| − 1:',
      '  For each source i and destination j, set D[i][j] = min(D[i][j], D[i][k] + D[k][j]).',
      'Check the diagonal: if any D[i][i] < 0, report a negative-weight cycle.',
      'Reconstruct the path from the next-hop matrix.',
    ],
    pseudocode: [
      'init matrix D[i][j] ← edge weight (or ∞, 0 on diagonal)',
      'for k ← 0 to |V| - 1:',
      '  for i ← 0 to |V| - 1:',
      '    for j ← 0 to |V| - 1:',
      '      if D[i][k] + D[k][j] < D[i][j]:',
      '        D[i][j] ← D[i][k] + D[k][j]; next[i][j] ← next[i][k]',
      'for i ← 0 to |V| - 1:',
      '  if D[i][i] < 0: return NEGATIVE_CYCLE',
      '',
      'return reconstructFromMatrix(next, src, dest)',
      'return UNREACHABLE',
    ],
    timeComplexity: 'O(V³)',
    spaceComplexity: 'O(V²)',
    supportsNegativeWeights: true,
    guaranteesOptimal: 'Yes, for all pairs simultaneously (absent negative cycles).',
    advantages: [
      'Computes every pair’s shortest path in a single pass of O(V³).',
      'Handles negative weights and detects negative cycles via diagonal check.',
      'Very clean matrix structure suited for dense small-to-medium topologies.',
    ],
    limitations: [
      'Cubic time O(V³) and quadratic memory O(V²) do not scale to thousands of nodes.',
      'Always computes all pairs even if you only need one source-destination path.',
    ],
    realWorldApplications: [
      'Centralized SDN (Software-Defined Networking) all-pairs latency tables',
      'Transitive closure and reachability matrices',
      'Network diameter & centrality analysis',
    ],
    questions: [
      {
        id: 'fw-q1',
        question: 'How does Floyd-Warshall detect a negative-weight cycle?',
        options: [
          'The priority queue overflows',
          'A diagonal entry dist[i][i] becomes negative (< 0)',
          'A row becomes all infinity',
          'All edge weights are summed',
        ],
        correctIndex: 1,
        explanation:
          'Starting from dist[i][i] = 0, if a path from node i back to itself yields a negative total cost, dist[i][i] drops below 0.',
      },
    ],
  },
};

export const ALGORITHM_LIST: AlgorithmModule[] = [
  ALGORITHM_MODULES.dijkstra,
  ALGORITHM_MODULES['bellman-ford'],
  ALGORITHM_MODULES.bfs,
  ALGORITHM_MODULES.dfs,
  ALGORITHM_MODULES['a-star'],
  ALGORITHM_MODULES['floyd-warshall'],
];
