import type { NetworkEdge, NetworkNode, SimulationResult } from '../types/network';

export interface ResultVerification {
  valid: boolean;
  label: string;
  reason?: string;
  checks: {
    endpointsMatch: boolean;
    loopless: boolean;
    activeOnly: boolean;
    costMatches: boolean;
    optimalityVerified?: boolean;
  };
}

/**
 * Computes an independent reference shortest-path distance between source and destination
 * (Bellman-Ford relaxation for weighted shortest cost, or unit-weight BFS for hop count).
 */
function independentReferenceCost(
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  source: string,
  destination: string,
  unitWeight = false
): { status: 'found' | 'unreachable' | 'negative-cycle'; cost: number } {
  const activeNodes = new Set(
    nodes.filter((n) => n.status === 'active').map((n) => n.id)
  );
  if (!activeNodes.has(source) || !activeNodes.has(destination)) {
    return { status: 'unreachable', cost: Infinity };
  }
  if (source === destination) {
    return { status: 'found', cost: 0 };
  }

  const directedEdges: { u: string; v: string; w: number }[] = [];
  for (const e of edges) {
    if (e.status !== 'active') continue;
    if (!activeNodes.has(e.source) || !activeNodes.has(e.target)) continue;
    if (!Number.isFinite(e.weight)) continue;
    const w = unitWeight ? 1 : e.weight;
    directedEdges.push({ u: e.source, v: e.target, w });
    if (!e.directed) {
      directedEdges.push({ u: e.target, v: e.source, w });
    }
  }

  const dist = new Map<string, number>();
  for (const id of activeNodes) {
    dist.set(id, id === source ? 0 : Infinity);
  }

  const vCount = activeNodes.size;
  for (let i = 0; i < vCount - 1; i++) {
    let changed = false;
    for (const edge of directedEdges) {
      const du = dist.get(edge.u)!;
      if (!Number.isFinite(du)) continue;
      const cand = du + edge.w;
      if (cand < dist.get(edge.v)!) {
        dist.set(edge.v, cand);
        changed = true;
      }
    }
    if (!changed) break;
  }

  // Negative cycle reachable from source
  for (const edge of directedEdges) {
    const du = dist.get(edge.u)!;
    if (Number.isFinite(du) && du + edge.w < dist.get(edge.v)!) {
      return { status: 'negative-cycle', cost: -Infinity };
    }
  }

  const dstDist = dist.get(destination)!;
  if (!Number.isFinite(dstDist)) {
    return { status: 'unreachable', cost: Infinity };
  }
  return { status: 'found', cost: dstDist };
}

/** Independently verifies algorithm outputs against graph constraints and reference shortest distances. */
export function verifySimulationResult(
  result: SimulationResult,
  nodes: NetworkNode[],
  edges: NetworkEdge[]
): ResultVerification {
  const activeNodes = new Set(
    nodes.filter((n) => n.status === 'active').map((n) => n.id)
  );

  if (result.status === 'invalid-input' || result.status === 'negative-cycle') {
    return {
      valid: result.path.length === 0,
      label: result.status === 'negative-cycle' ? 'Cycle flagged' : 'Input guarded',
      checks: {
        endpointsMatch: true,
        loopless: true,
        activeOnly: true,
        costMatches: true,
      },
    };
  }

  if (result.status === 'unreachable') {
    const ref = independentReferenceCost(
      nodes,
      edges,
      result.source,
      result.destination,
      false
    );
    const consistent = ref.status !== 'found' && result.path.length === 0;
    return {
      valid: consistent,
      label: consistent ? 'Verified unreachable' : 'Mismatch detected',
      reason: consistent ? undefined : 'Reference solver found a valid path.',
      checks: {
        endpointsMatch: true,
        loopless: true,
        activeOnly: true,
        costMatches: true,
        optimalityVerified: consistent,
      },
    };
  }

  // status === 'found'
  const endpointsMatch =
    result.path.length >= 1 &&
    result.path[0] === result.source &&
    result.path[result.path.length - 1] === result.destination &&
    result.hopCount === result.path.length - 1;

  const loopless = new Set(result.path).size === result.path.length;
  const activeNodeCheck = result.path.every((id) => activeNodes.has(id));

  let computedCost = 0;
  let edgesValid = true;
  for (let i = 0; i < result.path.length - 1; i++) {
    const u = result.path[i];
    const v = result.path[i + 1];
    const matching = edges.filter(
      (e) =>
        e.status === 'active' &&
        Number.isFinite(e.weight) &&
        ((e.source === u && e.target === v) ||
          (!e.directed && e.source === v && e.target === u))
    );
    if (matching.length === 0) {
      edgesValid = false;
      break;
    }
    computedCost += Math.min(...matching.map((e) => e.weight));
  }

  const activeOnly = activeNodeCheck && edgesValid;
  const costMatches =
    edgesValid && Math.abs(computedCost - result.totalCost) <= 1e-6;

  let optimalityVerified: boolean | undefined;
  if (
    result.algorithm === 'dijkstra' ||
    result.algorithm === 'bellman-ford' ||
    result.algorithm === 'a-star' ||
    result.algorithm === 'floyd-warshall'
  ) {
    const ref = independentReferenceCost(
      nodes,
      edges,
      result.source,
      result.destination,
      false
    );
    optimalityVerified =
      ref.status === 'found' && Math.abs(ref.cost - result.totalCost) <= 1e-6;
  } else if (result.algorithm === 'bfs') {
    const refHops = independentReferenceCost(
      nodes,
      edges,
      result.source,
      result.destination,
      true
    );
    optimalityVerified =
      refHops.status === 'found' && refHops.cost === result.hopCount;
  }

  const valid =
    endpointsMatch &&
    loopless &&
    activeOnly &&
    costMatches &&
    (optimalityVerified ?? true);

  let reason: string | undefined;
  if (!endpointsMatch) reason = 'Path endpoints or hop count do not match.';
  else if (!loopless) reason = 'Returned path contains a repeated node.';
  else if (!activeOnly) reason = 'Returned path crosses a failed/disabled element.';
  else if (!costMatches) reason = `Path weight sum (${computedCost}) differs from reported cost (${result.totalCost}).`;
  else if (optimalityVerified === false) reason = 'Path does not match optimal reference objective.';

  const label = !valid
    ? 'Verification failed'
    : result.algorithm === 'dfs'
      ? 'Verified valid path'
      : result.algorithm === 'bfs'
        ? 'Verified min-hop'
        : 'Verified optimal';

  return {
    valid,
    label,
    reason,
    checks: {
      endpointsMatch,
      loopless,
      activeOnly,
      costMatches,
      optimalityVerified,
    },
  };
}
