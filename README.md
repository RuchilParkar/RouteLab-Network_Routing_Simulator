# RouteLab – Network Routing Simulator

RouteLab is an interactive, browser-based educational workstation for learning and experimenting with network routing algorithms, graph topologies, link/node failures, and packet forwarding.

## Features

- **Interactive Network Simulator (`Simulator`)**:
  - **Simulate mode**: Run step-by-step visualizations across six routing algorithms with Play, Pause, Resume, Step Back, Step Forward, Reset, playback speed (`0.5×`–`4×`), synchronized pseudocode highlighting, clickable execution logs, tentative distance tables, Floyd–Warshall all-pairs distance matrices, and hop-by-hop packet forwarding with mid-journey link-failure recovery.
  - **Edit mode**: Add hosts (`PC`), routers, servers, and generic nodes; drag nodes freely; wire links via node handles or quick-connect; edit node labels, IPs, types, and statuses; configure edge weights (including negative weights for Bellman–Ford / Floyd–Warshall), latency, bandwidth, status, and directedness; save, switch, delete, or reset topologies to `localStorage`.
  - **Failures mode**: Fail or recover individual nodes, links, or the destination node directly from the panel or canvas, compare current rerouted paths and cost deltas against the healthy baseline, and recover all failed components in one click.
  - **Alternatives mode**: Compute and inspect ranked loopless `k`-shortest paths (`k = 2..5`) via Yen's algorithm, highlight individual alternatives on the graph, and simulate primary-link failure with automatic failover.
- **Algorithm Comparison (`Compare`)**: Run all six routing algorithms side by side on the active topology to compare status (`Found`, `Unreachable`, `Negative cycle`, `Unsupported config`, `Invalid input`), path, total cost, hop count, visited nodes, explored links, and execution time, with an interactive path preview.
- **Learning Modules (`Learn`)**: Self-paced modules for all six algorithms covering intuition, time/space complexity, step-by-step walkthroughs on the sample network, pseudocode tracing, trade-offs, quick-check questions, and module completion tracking.
- **Practical Challenges & Quiz (`Quiz`)**: Six hands-on exercises including interactive manual shortest-path tracing on the graph, Dijkstra next-node prediction, failed-link identification, alternative-route selection, algorithm choice scenarios, and objective MCQs with persistent scoring.

## Tech Stack

- **Framework**: React 19 + TypeScript + Vite 8
- **Graph Visualization**: `@xyflow/react` (React Flow)
- **State Management & Persistence**: Zustand + browser `localStorage`
- **Styling & Motion**: Tailwind CSS v4 + Framer Motion + Lucide React
- **Tooling & Testing**: Oxlint + Vitest

## Algorithms Supported

| Algorithm | Weight Support | Optimality Guarantee | Primary Use Case |
| --- | --- | --- | --- |
| **Dijkstra** | Non-negative weights (`≥ 0`) | Shortest weighted path | Single-source weighted shortest path (OSPF / IS-IS style) |
| **Bellman–Ford** | Positive, zero, and negative weights | Shortest weighted path + negative-cycle detection | Weighted graphs with negative edges |
| **BFS** | Unweighted (ignores weights) | Minimum hop count | Shortest path by hop count |
| **DFS** | Unweighted traversal | Reachability only (not optimal) | Graph connectivity exploration |
| **A\* Search** | Non-negative weights (`≥ 0`) | Optimal with admissible heuristics (`euclidean`, `manhattan`, `zero`) | Goal-directed shortest-path search |
| **Floyd–Warshall** | Positive, zero, and negative weights | All-pairs shortest paths + negative-cycle detection | Full-network routing distance matrix |
| **Yen's K-Shortest Paths** | Non-negative weights (`≥ 0`) | Top `k` ranked loopless paths | Backup & alternative route planning (`Alternatives` mode) |

## Screenshots

Add captured screenshots under `docs/screenshots/` before publishing if desired:

- `Simulator` — step-by-step algorithm execution, canvas graph, MiniMap, and Trace/Table/Packet inspector.
- `Compare` — six-algorithm side-by-side comparison table and path preview.
- `Learn` — interactive walkthrough and algorithm reference cards.
- `Quiz` — manual shortest-path trace and routing challenge workspace.

## Installation

Clone the repository and install dependencies using Node.js 20+ (tested on Node v24):

```bash
git clone https://github.com/RuchilParkar/RouteLab-Network_Routing_Simulator.git
cd RouteLab-Network_Routing_Simulator
npm install
```

## Development Commands

```bash
# Start Vite development server
npm run dev

# Run linter (oxlint)
npm run lint

# Run unit and validation tests (vitest)
npm test

# Type-check and build production bundle (dist/)
npm run build

# Preview production build locally
npm run preview
```

## How to Use the Simulator

1. **Run a simulation**: In **Simulator → Simulate**, choose **From** (source), **To** (destination), and an algorithm, then click **Run** or **Step Forward**. Inspect tentative distances on node cards and the **Trace & log**, **Table**, or **Packet** tabs on the right.
2. **Trace packet delivery**: Click **Send packet** to step a packet hop by hop along the discovered route, or click **Fail next link** inside the **Packet** tab to trigger mid-journey rerouting.
3. **Build or edit networks**: Switch to **Edit** to add devices, drag handles between nodes (or use quick-connect), edit node/link weights and directedness, and save custom topologies.
4. **Test resilience & backup paths**: Switch to **Failures** to break nodes/links and compare reroute costs, or **Alternatives** to inspect backup routes ranked by cost.
5. **Compare & practice**: Use **Compare** to benchmark all six algorithms together, **Learn** for guided walkthroughs, and **Quiz** to test path-tracing and routing concepts.

## Project Structure

```text
RouteLab/
├── index.html
├── package.json
├── vite.config.ts
├── public/
│   └── routelab-logo.jpg
└── src/
    ├── App.tsx
    ├── main.tsx
    ├── index.css
    ├── algorithms/
    │   ├── aStar.ts
    │   ├── bellmanFord.ts
    │   ├── bfs.ts
    │   ├── dfs.ts
    │   ├── dijkstra.ts
    │   ├── floydWarshall.ts
    │   ├── yenKShortestPaths.ts
    │   ├── index.ts
    │   ├── types.ts
    │   └── __tests__/
    ├── components/
    │   ├── layout/TopBar.tsx
    │   └── network/
    │       ├── DeviceNode.tsx
    │       ├── WeightedEdge.tsx
    │       └── NetworkCanvas.tsx
    ├── data/
    │   ├── algorithmModules.ts
    │   ├── challenges.ts
    │   └── sampleNetwork.ts
    ├── hooks/
    │   └── useSimulationPlayer.ts
    ├── pages/
    │   ├── Simulator.tsx
    │   ├── AlgorithmComparison.tsx
    │   ├── Learn.tsx
    │   └── Challenges.tsx
    ├── store/
    │   └── useRouteLabStore.ts
    ├── types/
    │   └── network.ts
    └── utils/
        ├── resultStatus.ts
        ├── storage.ts
        └── __tests__/
```

## Testing Instructions

- **Automated unit & regression tests**: `npm test` runs Vitest suites in `src/algorithms/__tests__/` and `src/utils/__tests__/` covering shortest-path correctness, disconnected/cyclic/zero-weight graphs, topology validation, `localStorage` sanitization, and result status formatting.
- **Static checks**: `npm run lint` runs Oxlint and `npm run build` runs `tsc -b` + Vite bundling.

## Limitations

- All computations and persistence run strictly client-side in the browser using `localStorage`; there is no backend sync or multi-user sharing.
- Dijkstra, A\*, and Yen's K-Shortest Paths intentionally reject active negative-weight edges (`Unsupported config`) rather than attempting heuristic or priority-queue workarounds; switch to Bellman–Ford or Floyd–Warshall when modeling negative-weight edges.
- Simulation walkthroughs execute step snapshots precomputed at run start, so large user-created graphs scale best within typical educational topology sizes (up to tens of nodes).

## License

No repository `LICENSE` file is currently included. Third-party dependencies (`React`, `@xyflow/react`, `Zustand`, `Tailwind CSS`, `Framer Motion`, `Lucide React`, `Vite`, `Vitest`, `Oxlint`) remain under their respective upstream licenses.
