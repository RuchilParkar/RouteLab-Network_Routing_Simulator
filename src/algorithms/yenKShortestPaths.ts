import type { AlternativePath, NetworkEdge, NetworkNode } from '../types/network';
import { runDijkstra } from './dijkstra';

function computePathCostAndEdges(
  path: string[],
  edges: NetworkEdge[]
): { cost: number; edgeIds: string[] } | null {
  if (path.length === 0) return null;
  if (path.length === 1) return { cost: 0, edgeIds: [] };

  let totalCost = 0;
  const edgeIds: string[] = [];

  for (let i = 0; i < path.length - 1; i++) {
    const u = path[i];
    const v = path[i + 1];
    // Pick the active edge with minimum weight between u and v
    const matching = edges
      .filter(
        (e) =>
          e.status === 'active' &&
          ((e.source === u && e.target === v) ||
            (!e.directed && e.source === v && e.target === u))
      )
      .sort((a, b) => a.weight - b.weight);

    if (matching.length === 0) return null;
    totalCost += matching[0].weight;
    edgeIds.push(matching[0].id);
  }

  return { cost: totalCost, edgeIds };
}

/**
 * Yen's K-Shortest Loopless Paths Algorithm
 * Uses Dijkstra as the underlying shortest-path subroutine.
 */
export function findKShortestPaths(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  source: string,
  destination: string,
  k = 5
): AlternativePath[] {
  if (k <= 0) return [];
  const srcNode = nodes.find((n) => n.id === source && n.status === 'active');
  const dstNode = nodes.find((n) => n.id === destination && n.status === 'active');
  if (!srcNode || !dstNode) return [];

  // Check for negative weights since Yen's relies on Dijkstra
  const hasNegative = edges.some((e) => e.status === 'active' && e.weight < 0);
  if (hasNegative) return [];

  if (source === destination) {
    return [
      {
        rank: 1,
        path: [source],
        totalCost: 0,
        hopCount: 0,
        edgeIds: [],
      },
    ];
  }

  const firstResult = runDijkstra(nodes, edges, source, destination);
  if (firstResult.status !== 'found' || firstResult.path.length === 0) {
    return [];
  }

  const A: AlternativePath[] = [];
  const firstMeta = computePathCostAndEdges(firstResult.path, edges);
  if (!firstMeta) return [];

  A.push({
    rank: 1,
    path: firstResult.path,
    totalCost: firstMeta.cost,
    hopCount: firstResult.path.length - 1,
    edgeIds: firstMeta.edgeIds,
  });

  // Candidate pool B (deduplicated by path key)
  const B = new Map<string, AlternativePath>();

  for (let i = 1; i < k; i++) {
    const prevPath = A[i - 1].path;

    for (let spurIdx = 0; spurIdx < prevPath.length - 1; spurIdx++) {
      const spurNode = prevPath[spurIdx];
      const rootPath = prevPath.slice(0, spurIdx + 1);

      // Remove edges that share the same rootPath in existing A paths
      const removedEdges = new Set<string>();
      for (const existing of A) {
        if (
          existing.path.length > spurIdx + 1 &&
          rootPath.every((nodeId, idx) => existing.path[idx] === nodeId)
        ) {
          const u = existing.path[spurIdx];
          const v = existing.path[spurIdx + 1];
          for (const e of edges) {
            if (
              e.status === 'active' &&
              ((e.source === u && e.target === v) ||
                (!e.directed && e.source === v && e.target === u))
            ) {
              removedEdges.add(e.id);
            }
          }
        }
      }

      // Remove nodes in rootPath except spurNode to ensure loopless paths
      const rootNodesToHide = new Set(rootPath.slice(0, -1));

      const filteredNodes = nodes.map((n) =>
        rootNodesToHide.has(n.id) ? { ...n, status: 'failed' as const } : n
      );
      const filteredEdges = edges.map((e) =>
        removedEdges.has(e.id) ? { ...e, status: 'disabled' as const } : e
      );

      const spurResult = runDijkstra(
        filteredNodes,
        filteredEdges,
        spurNode,
        destination
      );

      if (spurResult.status === 'found' && spurResult.path.length > 0) {
        const totalPath = [...rootPath.slice(0, -1), ...spurResult.path];
        // Verify loopless
        const uniqueCheck = new Set(totalPath);
        if (uniqueCheck.size !== totalPath.length) continue;

        const key = totalPath.join('->');
        const alreadyInA = A.some((p) => p.path.join('->') === key);
        if (!alreadyInA && !B.has(key)) {
          const meta = computePathCostAndEdges(totalPath, edges);
          if (meta) {
            B.set(key, {
              rank: 0,
              path: totalPath,
              totalCost: meta.cost,
              hopCount: totalPath.length - 1,
              edgeIds: meta.edgeIds,
            });
          }
        }
      }
    }

    if (B.size === 0) break;

    // Select lowest-cost candidate (tie-break by hopCount, then lexicographically)
    const sortedCandidates = Array.from(B.values()).sort((a, b) => {
      if (a.totalCost !== b.totalCost) return a.totalCost - b.totalCost;
      if (a.hopCount !== b.hopCount) return a.hopCount - b.hopCount;
      return a.path.join(',').localeCompare(b.path.join(','));
    });

    const best = sortedCandidates[0];
    B.delete(best.path.join('->'));
    A.push({
      ...best,
      rank: A.length + 1,
    });
  }

  return A;
}
