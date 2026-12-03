import type { SimulationResult } from '../types/network';

export interface ResultStatusMeta {
  label: string;
  tone: 'success' | 'warning' | 'error';
  detail?: string;
}

/** Formats simulation result statuses into consistent user-facing labels and tones. */
export function getResultStatusMeta(
  result: Pick<SimulationResult, 'status' | 'errorMessage'>
): ResultStatusMeta {
  switch (result.status) {
    case 'found':
      return { label: 'Found', tone: 'success' };
    case 'negative-cycle':
      return {
        label: 'Negative cycle',
        tone: 'warning',
        detail: result.errorMessage ?? 'Negative-weight cycle detected.',
      };
    case 'invalid-input': {
      const unsupported =
        result.errorMessage?.toLowerCase().includes('negative') ?? false;
      return {
        label: unsupported ? 'Unsupported config' : 'Invalid input',
        tone: unsupported ? 'warning' : 'error',
        detail: result.errorMessage,
      };
    }
    case 'unreachable':
    default:
      return {
        label: 'Unreachable',
        tone: 'error',
        detail: result.errorMessage,
      };
  }
}
