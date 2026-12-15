import { getDeviceTypeOption } from '../data/deviceTypes';
import type { NetworkTopology } from '../types/network';
import { sanitizeImportedTopology } from './validation';

export interface TopologyJsonExportPayload {
  schemaVersion: 1;
  exportedAt: string;
  topology: NetworkTopology;
}

export function slugifyFilename(name: string): string {
  const clean = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || 'routelab-topology';
}

export function serializeTopologyJson(topology: NetworkTopology): string {
  const payload: TopologyJsonExportPayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    topology,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseImportedTopologyJson(jsonText: string): {
  topology: NetworkTopology | null;
  error?: string;
} {
  try {
    const parsed: unknown = JSON.parse(jsonText);
    return sanitizeImportedTopology(parsed);
  } catch {
    return { topology: null, error: 'Malformed JSON file.' };
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportTopologyAsJson(topology: NetworkTopology): string {
  const json = serializeTopologyJson(topology);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const filename = `${slugifyFilename(topology.name)}.json`;
  downloadBlob(blob, filename);
  return filename;
}

/**
 * Renders the topology (with optional highlighted path and source/destination tags)
 * directly to a high-DPI 2D canvas and returns a PNG data URL.
 */
export function renderTopologyToPngDataUrl(
  topology: NetworkTopology,
  options?: {
    highlightedPath?: string[];
    sourceNodeId?: string;
    destinationNodeId?: string;
    subtitle?: string;
  }
): string | null {
  if (typeof document === 'undefined' || topology.nodes.length === 0) return null;

  const nodeW = 152;
  const nodeH = 66;
  const margin = 68;

  const xs = topology.nodes.map((n) => n.position.x);
  const ys = topology.nodes.map((n) => n.position.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs) + nodeW;
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys) + nodeH;

  const width = Math.max(640, Math.round(maxX - minX + margin * 2));
  const height = Math.max(400, Math.round(maxY - minY + margin * 2 + 36));
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);

  // Background
  ctx.fillStyle = '#F3F2ED';
  ctx.fillRect(0, 0, width, height);

  // Subtle technical grid
  ctx.strokeStyle = '#E4E3DB';
  ctx.lineWidth = 1;
  for (let gx = 28; gx < width; gx += 28) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 28; gy < height; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  // Header metadata line
  ctx.fillStyle = '#202A35';
  ctx.font = '600 13px "IBM Plex Sans", system-ui, sans-serif';
  ctx.fillText(topology.name, 20, 26);

  if (options?.subtitle) {
    ctx.fillStyle = '#68717D';
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.fillText(options.subtitle, 20, 44);
  }

  const offsetX = margin - minX;
  const offsetY = margin + 24 - minY;

  const path = options?.highlightedPath ?? [];
  const pathEdgePairs = new Set<string>();
  const pathNodeSet = new Set<string>(path);
  for (let i = 0; i < path.length - 1; i++) {
    pathEdgePairs.add(`${path[i]}->${path[i + 1]}`);
    pathEdgePairs.add(`${path[i + 1]}->${path[i]}`);
  }

  const nodeMap = new Map(topology.nodes.map((n) => [n.id, n]));

  // Draw edges
  for (const edge of topology.edges) {
    const src = nodeMap.get(edge.source);
    const dst = nodeMap.get(edge.target);
    if (!src || !dst) continue;

    const x1 = src.position.x + offsetX + nodeW / 2;
    const y1 = src.position.y + offsetY + nodeH / 2;
    const x2 = dst.position.x + offsetX + nodeW / 2;
    const y2 = dst.position.y + offsetY + nodeH / 2;

    const onPath =
      edge.status === 'active' &&
      pathEdgePairs.has(`${edge.source}->${edge.target}`);
    const isFailed = edge.status === 'failed';
    const isDisabled = edge.status === 'disabled';

    ctx.save();
    ctx.beginPath();
    if (isFailed) {
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#C84C45';
      ctx.lineWidth = 2;
    } else if (isDisabled) {
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = '#D9D9D2';
      ctx.lineWidth = 1.5;
    } else if (onPath) {
      ctx.strokeStyle = '#315BEA';
      ctx.lineWidth = 3;
    } else {
      ctx.strokeStyle = '#8A929D';
      ctx.lineWidth = 1.75;
    }
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    if (edge.directed) {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const ax = (x1 + x2) / 2 + Math.cos(angle) * 18;
      const ay = (y1 + y2) / 2 + Math.sin(angle) * 18;
      ctx.beginPath();
      ctx.fillStyle = ctx.strokeStyle as string;
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - 8 * Math.cos(angle - Math.PI / 6), ay - 8 * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(ax - 8 * Math.cos(angle + Math.PI / 6), ay - 8 * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Weight pill
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const wText = String(edge.weight);
    ctx.font = '500 11px "JetBrains Mono", monospace';
    const pillW = Math.max(22, ctx.measureText(wText).width + 10);
    const pillH = 18;
    ctx.fillStyle = isFailed ? '#FBEFEE' : onPath ? '#EBF0FD' : '#FFFFFF';
    ctx.strokeStyle = isFailed ? '#C84C45' : onPath ? '#315BEA' : '#D9D9D2';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(mx - pillW / 2, my - pillH / 2, pillW, pillH, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isFailed ? '#C84C45' : onPath ? '#315BEA' : '#202A35';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(wText, mx, my + 0.5);
  }

  // Draw nodes
  for (const node of topology.nodes) {
    const x = node.position.x + offsetX;
    const y = node.position.y + offsetY;
    const isFailed = node.status === 'failed';
    const onPath = !isFailed && pathNodeSet.has(node.id);

    ctx.fillStyle = isFailed ? '#FBEFEE' : onPath ? '#EBF0FD' : '#FFFFFF';
    ctx.strokeStyle = isFailed ? '#C84C45' : onPath ? '#315BEA' : '#D9D9D2';
    ctx.lineWidth = onPath || isFailed ? 1.5 : 1;
    ctx.beginPath();
    ctx.roundRect(x, y, nodeW, nodeH, 6);
    ctx.fill();
    ctx.stroke();

    // Header row
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#68717D';
    ctx.font = '500 9.5px "JetBrains Mono", monospace';
    ctx.fillText(getDeviceTypeOption(node.type).label.toUpperCase(), x + 12, y + 18);

    if (options?.sourceNodeId === node.id) {
      ctx.fillStyle = '#315BEA';
      ctx.fillText('SRC', x + nodeW - 34, y + 18);
    } else if (options?.destinationNodeId === node.id) {
      ctx.fillStyle = '#25845A';
      ctx.fillText('DST', x + nodeW - 34, y + 18);
    } else if (isFailed) {
      ctx.fillStyle = '#C84C45';
      ctx.fillText('DOWN', x + nodeW - 40, y + 18);
    }

    // Label
    ctx.fillStyle = '#252B36';
    ctx.font = '600 12px Inter, system-ui, sans-serif';
    ctx.fillText(node.label.slice(0, 18), x + 12, y + 40);

    // IP / subtitle
    ctx.fillStyle = '#667085';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText(node.metadata?.ip ?? node.status, x + 12, y + 55);
  }

  return canvas.toDataURL('image/png');
}

export function exportTopologyAsPng(
  topology: NetworkTopology,
  options?: {
    highlightedPath?: string[];
    sourceNodeId?: string;
    destinationNodeId?: string;
    subtitle?: string;
  }
): boolean {
  const dataUrl = renderTopologyToPngDataUrl(topology, options);
  if (!dataUrl) return false;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `${slugifyFilename(topology.name)}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
