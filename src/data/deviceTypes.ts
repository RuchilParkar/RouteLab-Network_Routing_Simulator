import type React from 'react';
import {
  ArrowLeftRight,
  Monitor,
  Router,
  Server,
  Shield,
} from 'lucide-react';
import type { DeviceType, NodeType } from '../types/network';

export interface DeviceTypeOption {
  type: DeviceType;
  label: string;
  prefix: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export const DEFAULT_DEVICE_TYPE: DeviceType = 'pc';

export const DEVICE_TYPE_OPTIONS: readonly DeviceTypeOption[] = [
  { type: 'router', label: 'Router', prefix: 'R', icon: Router },
  { type: 'switch', label: 'Switch', prefix: 'SW', icon: ArrowLeftRight },
  { type: 'server', label: 'Server', prefix: 'SRV', icon: Server },
  { type: 'pc', label: 'PC', prefix: 'PC', icon: Monitor },
  { type: 'firewall', label: 'Firewall', prefix: 'FW', icon: Shield },
] as const;

const DEVICE_TYPE_MAP = new Map<DeviceType, DeviceTypeOption>(
  DEVICE_TYPE_OPTIONS.map((opt) => [opt.type, opt])
);

const KNOWN_NODE_TYPES = new Set<string>([
  'router',
  'switch',
  'server',
  'pc',
  'firewall',
  'computer',
  'node',
]);

/**
 * Checks whether a value is one of the current 5 DeviceTypes or supported legacy node types.
 */
export function isKnownNodeType(value: unknown): value is NodeType {
  return typeof value === 'string' && KNOWN_NODE_TYPES.has(value);
}

/**
 * Normalizes any node type (including legacy `'computer'`, `'node'`, or missing types)
 * into one of the five supported DeviceType values, defaulting to `'pc'`.
 */
export function normalizeDeviceType(value: unknown): DeviceType {
  if (typeof value === 'string') {
    const lower = value.toLowerCase();
    if (lower === 'router' || lower === 'switch' || lower === 'server' || lower === 'pc' || lower === 'firewall') {
      return lower;
    }
  }
  return DEFAULT_DEVICE_TYPE;
}

/**
 * Returns metadata (icon, label, prefix) for a node's device type.
 */
export function getDeviceTypeOption(type: unknown): DeviceTypeOption {
  const canonical = normalizeDeviceType(type);
  return DEVICE_TYPE_MAP.get(canonical) ?? DEVICE_TYPE_MAP.get(DEFAULT_DEVICE_TYPE)!;
}
