import { isKnownNodeType, normalizeDeviceType } from '../data/deviceTypes';
import type {
  AlgorithmId,
  EdgeStatus,
  NetworkEdge,
  NetworkNode,
  NetworkTopology,
  NodeStatus,
} from '../types/network';

const VALID_NODE_STATUSES = new Set<NodeStatus>(['active', 'failed']);
const VALID_EDGE_STATUSES = new Set<EdgeStatus>(['active', 'disabled', 'failed']);

export interface TopologyValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface SimulationInputValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/** Validates structural integrity and graph constraints of a network topology. */
export function validateTopology(topology: NetworkTopology): TopologyValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!topology || typeof topology !== 'object') {
    return { valid: false, errors: ['Topology must be a valid object.'], warnings: [] };
  }
  if (typeof topology.id !== 'string' || topology.id.trim().length === 0) {
    errors.push('Topology ID is missing.');
  }
  if (typeof topology.name !== 'string' || topology.name.trim().length === 0) {
    errors.push('Topology name is required.');
  }
  if (!Array.isArray(topology.nodes)) {
    errors.push('Topology nodes must be an array.');
    return { valid: false, errors, warnings };
  }
  if (!Array.isArray(topology.edges)) {
    errors.push('Topology edges must be an array.');
    return { valid: false, errors, warnings };
  }

  if (topology.nodes.length === 0) {
    warnings.push('Topology has no nodes.');
  }

  const seenNodeIds = new Set<string>();
  for (const node of topology.nodes) {
    if (!node || typeof node !== 'object') {
      errors.push('Invalid node entry found.');
      continue;
    }
    if (typeof node.id !== 'string' || node.id.trim().length === 0) {
      errors.push('Node with empty ID detected.');
      continue;
    }
    if (seenNodeIds.has(node.id)) {
      errors.push(`Duplicate node ID "${node.id}".`);
    }
    seenNodeIds.add(node.id);

    if (typeof node.label !== 'string' || node.label.trim().length === 0) {
      warnings.push(`Node "${node.id}" has an empty label.`);
    }
    if (
      node.type !== undefined &&
      node.type !== null &&
      !isKnownNodeType(node.type)
    ) {
      errors.push(`Node "${node.id}" has invalid type "${String(node.type)}".`);
    }
    if (!VALID_NODE_STATUSES.has(node.status)) {
      errors.push(`Node "${node.id}" has invalid status "${String(node.status)}".`);
    }
    if (
      !node.position ||
      !Number.isFinite(node.position.x) ||
      !Number.isFinite(node.position.y)
    ) {
      errors.push(`Node "${node.id}" has non-finite coordinates.`);
    }
  }

  const seenEdgeIds = new Set<string>();
  const linkSignatures = new Set<string>();
  for (const edge of topology.edges) {
    if (!edge || typeof edge !== 'object') {
      errors.push('Invalid edge entry found.');
      continue;
    }
    if (typeof edge.id !== 'string' || edge.id.trim().length === 0) {
      errors.push('Edge with empty ID detected.');
      continue;
    }
    if (seenEdgeIds.has(edge.id)) {
      errors.push(`Duplicate edge ID "${edge.id}".`);
    }
    seenEdgeIds.add(edge.id);

    if (!seenNodeIds.has(edge.source)) {
      errors.push(`Edge "${edge.id}" references missing source "${edge.source}".`);
    }
    if (!seenNodeIds.has(edge.target)) {
      errors.push(`Edge "${edge.id}" references missing target "${edge.target}".`);
    }
    if (edge.source === edge.target) {
      warnings.push(`Edge "${edge.id}" is a self-loop on "${edge.source}".`);
    }
    if (!Number.isFinite(edge.weight)) {
      errors.push(`Edge "${edge.id}" has a non-finite weight.`);
    } else if (edge.weight < 0) {
      warnings.push(
        `Edge "${edge.id}" has negative weight (${edge.weight}); only Bellman-Ford and Floyd-Warshall support negative weights.`
      );
    }
    if (!Number.isFinite(edge.latency) || edge.latency < 0) {
      warnings.push(`Edge "${edge.id}" has invalid latency.`);
    }
    if (!Number.isFinite(edge.bandwidth) || edge.bandwidth <= 0) {
      warnings.push(`Edge "${edge.id}" has non-positive bandwidth.`);
    }
    if (!VALID_EDGE_STATUSES.has(edge.status)) {
      errors.push(`Edge "${edge.id}" has invalid status "${String(edge.status)}".`);
    }

    const sig = edge.directed
      ? `${edge.source}->${edge.target}`
      : [edge.source, edge.target].sort().join('<->');
    if (linkSignatures.has(sig)) {
      warnings.push(`Parallel link detected on ${edge.source} and ${edge.target}.`);
    }
    linkSignatures.add(sig);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/** Validates inputs before running a routing simulation. */
export function validateSimulationInputs(
  algorithm: AlgorithmId,
  nodes: NetworkNode[],
  edges: NetworkEdge[],
  source: string,
  destination: string
): SimulationInputValidation {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!Array.isArray(nodes) || nodes.length === 0) {
    errors.push('Topology has no nodes.');
    return { valid: false, errors, warnings };
  }

  const srcNode = nodes.find((n) => n.id === source);
  const dstNode = nodes.find((n) => n.id === destination);
  if (!srcNode) {
    errors.push('Source node does not exist in active topology.');
  } else if (srcNode.status !== 'active') {
    errors.push(`Source node "${srcNode.label}" is currently down.`);
  }

  if (!dstNode) {
    errors.push('Destination node does not exist in active topology.');
  } else if (dstNode.status !== 'active') {
    errors.push(`Destination node "${dstNode.label}" is currently down.`);
  }

  if (source && destination && source === destination) {
    warnings.push('Source and destination are identical (0-hop trivial path).');
  }

  const activeNegative = edges.some((e) => e.status === 'active' && Number.isFinite(e.weight) && e.weight < 0);
  if (activeNegative && (algorithm === 'dijkstra' || algorithm === 'a-star')) {
    errors.push(`${algorithm === 'dijkstra' ? 'Dijkstra' : 'A*'} cannot run on negative edge weights.`);
  }

  if (edges.some((e) => !Number.isFinite(e.weight))) {
    errors.push('One or more edges have non-finite weights.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/** Sanitizes and validates an imported JSON topology payload safely. */
export function sanitizeImportedTopology(raw: unknown): {
  topology: NetworkTopology | null;
  error?: string;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { topology: null, error: 'Invalid JSON structure: expected an object.' };
  }

  const obj = raw as Record<string, unknown>;
  const candidate =
    obj.topology && typeof obj.topology === 'object' && !Array.isArray(obj.topology)
      ? (obj.topology as Record<string, unknown>)
      : obj;

  if (typeof candidate.name !== 'string' || candidate.name.trim().length === 0) {
    return { topology: null, error: 'Topology name is missing or invalid.' };
  }
  if (!Array.isArray(candidate.nodes) || !Array.isArray(candidate.edges)) {
    return { topology: null, error: 'Topology must include nodes and edges arrays.' };
  }
  if (candidate.nodes.length === 0) {
    return { topology: null, error: 'Imported topology must contain at least one node.' };
  }

  const sanitizedNodes: NetworkNode[] = [];
  const nodeIds = new Set<string>();
  for (let i = 0; i < candidate.nodes.length; i++) {
    const n = candidate.nodes[i];
    if (!n || typeof n !== 'object') {
      return { topology: null, error: `Invalid node at index ${i}.` };
    }
    const nObj = n as Record<string, unknown>;
    const id = typeof nObj.id === 'string' && nObj.id.trim() ? nObj.id.trim() : '';
    if (!id || nodeIds.has(id)) {
      return { topology: null, error: `Missing or duplicate node ID at index ${i}.` };
    }
    const pos = nObj.position as Record<string, unknown> | undefined;
    if (
      !pos ||
      typeof pos.x !== 'number' ||
      !Number.isFinite(pos.x) ||
      typeof pos.y !== 'number' ||
      !Number.isFinite(pos.y)
    ) {
      return { topology: null, error: `Node "${id}" has invalid position coordinates.` };
    }
    const type = normalizeDeviceType(nObj.type);
    const status =
      typeof nObj.status === 'string' && VALID_NODE_STATUSES.has(nObj.status as NodeStatus)
        ? (nObj.status as NodeStatus)
        : 'active';
    const label =
      typeof nObj.label === 'string' && nObj.label.trim()
        ? nObj.label.trim().slice(0, 48)
        : id;

    let metadata: NetworkNode['metadata'];
    if (nObj.metadata && typeof nObj.metadata === 'object' && !Array.isArray(nObj.metadata)) {
      const m = nObj.metadata as Record<string, unknown>;
      metadata = {
        ...(typeof m.ip === 'string' ? { ip: m.ip.slice(0, 64) } : {}),
        ...(typeof m.asn === 'string' ? { asn: m.asn.slice(0, 32) } : {}),
        ...(typeof m.region === 'string' ? { region: m.region.slice(0, 48) } : {}),
        ...(typeof m.notes === 'string' ? { notes: m.notes.slice(0, 160) } : {}),
      };
    }

    nodeIds.add(id);
    sanitizedNodes.push({
      id,
      label,
      type,
      status,
      position: { x: pos.x, y: pos.y },
      ...(metadata ? { metadata } : {}),
    });
  }

  const sanitizedEdges: NetworkEdge[] = [];
  const edgeIds = new Set<string>();
  for (let i = 0; i < candidate.edges.length; i++) {
    const e = candidate.edges[i];
    if (!e || typeof e !== 'object') {
      return { topology: null, error: `Invalid edge at index ${i}.` };
    }
    const eObj = e as Record<string, unknown>;
    const id =
      typeof eObj.id === 'string' && eObj.id.trim() ? eObj.id.trim() : `e-${i + 1}`;
    if (edgeIds.has(id)) {
      return { topology: null, error: `Duplicate edge ID "${id}".` };
    }
    const source = typeof eObj.source === 'string' ? eObj.source : '';
    const target = typeof eObj.target === 'string' ? eObj.target : '';
    if (!nodeIds.has(source) || !nodeIds.has(target)) {
      return {
        topology: null,
        error: `Edge "${id}" references unknown endpoint (${source} → ${target}).`,
      };
    }
    if (typeof eObj.weight !== 'number' || !Number.isFinite(eObj.weight)) {
      return { topology: null, error: `Edge "${id}" has non-finite weight.` };
    }
    const status =
      typeof eObj.status === 'string' && VALID_EDGE_STATUSES.has(eObj.status as EdgeStatus)
        ? (eObj.status as EdgeStatus)
        : 'active';
    const latency =
      typeof eObj.latency === 'number' && Number.isFinite(eObj.latency)
        ? Math.max(0, eObj.latency)
        : Math.max(1, Math.abs(eObj.weight) * 3);
    const bandwidth =
      typeof eObj.bandwidth === 'number' && Number.isFinite(eObj.bandwidth)
        ? Math.max(1, eObj.bandwidth)
        : 1000;

    edgeIds.add(id);
    sanitizedEdges.push({
      id,
      source,
      target,
      weight: eObj.weight,
      latency,
      bandwidth,
      status,
      directed: Boolean(eObj.directed),
    });
  }

  const now = new Date().toISOString();
  const topology: NetworkTopology = {
    id:
      typeof candidate.id === 'string' && candidate.id.trim()
        ? candidate.id.trim()
        : `topo-${Date.now().toString(36)}`,
    name: candidate.name.trim().slice(0, 64),
    description:
      typeof candidate.description === 'string'
        ? candidate.description.trim().slice(0, 160)
        : 'Imported topology',
    nodes: sanitizedNodes,
    edges: sanitizedEdges,
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : now,
    updatedAt: now,
  };

  return { topology };
}

export interface EdgeWeightValidation {
  valid: boolean;
  value: number | null;
  error?: string;
  warning?: string;
}

/**
 * Validates and parses user-entered edge weight input without silently coercing invalid or empty text to 0.
 */
export function validateEdgeWeightInput(raw: string | number): EdgeWeightValidation {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { valid: false, value: null, error: 'Weight must be a finite number.' };
    }
    const clean = Object.is(raw, -0) ? 0 : raw;
    return {
      valid: true,
      value: clean,
      ...(clean < 0
        ? {
            warning:
              'Negative weights work with Bellman-Ford and Floyd-Warshall, not Dijkstra or A*.',
          }
        : {}),
    };
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {
      valid: false,
      value: null,
      error: 'Weight is required and cannot be empty.',
    };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return {
      valid: false,
      value: null,
      error: 'Enter a valid finite number (NaN and Infinity are not allowed).',
    };
  }

  const clean = Object.is(parsed, -0) ? 0 : parsed;
  return {
    valid: true,
    value: clean,
    ...(clean < 0
      ? {
          warning:
            'Negative weights work with Bellman-Ford and Floyd-Warshall, not Dijkstra or A*.',
        }
      : {}),
  };
}
