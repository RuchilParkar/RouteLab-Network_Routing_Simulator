import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FastForward,
  GitFork,
  HeartPulse,
  Image as ImageIcon,
  Keyboard,
  Loader2,
  Maximize2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Send,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  findKShortestPaths,
  runAlgorithm,
  type AStarHeuristic,
} from '../algorithms';
import { NetworkCanvas } from '../components/network/NetworkCanvas';
import { notify } from '../components/ui/ToastBanner';
import { ALGORITHM_LIST, ALGORITHM_MODULES } from '../data/algorithmModules';
import {
  DEVICE_TYPE_OPTIONS,
  getDeviceTypeOption,
  normalizeDeviceType,
} from '../data/deviceTypes';
import { createSampleTopology } from '../data/sampleNetwork';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { useSimulationPlayer } from '../hooks/useSimulationPlayer';
import { useRouteLabStore } from '../store/useRouteLabStore';
import type {
  AlgorithmId,
  DeviceType,
  EdgeStatus,
  NetworkEdge,
  NetworkNode,
  NodeStatus,
} from '../types/network';
import {
  exportTopologyAsJson,
  exportTopologyAsPng,
  parseImportedTopologyJson,
} from '../utils/exportTopology';
import { getResultStatusMeta } from '../utils/resultStatus';
import { analyzeNetworkHealth } from '../utils/networkHealth';
import { saveSessionState } from '../utils/storage';
import { validateTopology } from '../utils/validation';
import { verifySimulationResult } from '../utils/verifyResult';

export type SimulatorMode = 'simulate' | 'edit' | 'fail' | 'alternatives';

const ROUTE_COLORS = ['#315BEA', '#25845A', '#E59A42', '#68717D', '#202A35'];
const EMPTY_NODES: NetworkNode[] = [];
const EMPTY_EDGES: NetworkEdge[] = [];

interface SimulatorProps {
  mode?: SimulatorMode;
  onModeChange?: (mode: SimulatorMode) => void;
}

export const Simulator: React.FC<SimulatorProps> = ({
  mode: controlledMode,
  onModeChange,
}) => {
  const topologies = useRouteLabStore((s) => s.topologies);
  const activeTopologyId = useRouteLabStore((s) => s.activeTopologyId);
  const selectTopology = useRouteLabStore((s) => s.selectTopology);
  const createTopology = useRouteLabStore((s) => s.createTopology);
  const importTopology = useRouteLabStore((s) => s.importTopology);
  const deleteTopology = useRouteLabStore((s) => s.deleteTopology);
  const resetToSampleTopology = useRouteLabStore((s) => s.resetToSampleTopology);

  const undo = useRouteLabStore((s) => s.undo);
  const redo = useRouteLabStore((s) => s.redo);
  const pushHistorySnapshot = useRouteLabStore((s) => s.pushHistorySnapshot);
  const canUndo = useRouteLabStore(
    (s) => (s.historyByTopology?.[s.activeTopologyId]?.past?.length ?? 0) > 0
  );
  const canRedo = useRouteLabStore(
    (s) => (s.historyByTopology?.[s.activeTopologyId]?.future?.length ?? 0) > 0
  );

  const addNode = useRouteLabStore((s) => s.addNode);
  const updateNode = useRouteLabStore((s) => s.updateNode);
  const deleteNode = useRouteLabStore((s) => s.deleteNode);
  const setNodeStatus = useRouteLabStore((s) => s.setNodeStatus);
  const addEdge = useRouteLabStore((s) => s.addEdge);
  const updateEdge = useRouteLabStore((s) => s.updateEdge);
  const deleteEdge = useRouteLabStore((s) => s.deleteEdge);
  const setEdgeStatus = useRouteLabStore((s) => s.setEdgeStatus);
  const recoverAllComponents = useRouteLabStore((s) => s.recoverAllComponents);

  const sourceNodeId = useRouteLabStore((s) => s.sourceNodeId);
  const destinationNodeId = useRouteLabStore((s) => s.destinationNodeId);
  const selectedAlgorithm = useRouteLabStore((s) => s.selectedAlgorithm);
  const showEdgeWeights = useRouteLabStore((s) => s.showEdgeWeights);
  const setSourceNodeId = useRouteLabStore((s) => s.setSourceNodeId);
  const setDestinationNodeId = useRouteLabStore((s) => s.setDestinationNodeId);
  const setSelectedAlgorithm = useRouteLabStore((s) => s.setSelectedAlgorithm);
  const toggleShowEdgeWeights = useRouteLabStore((s) => s.toggleShowEdgeWeights);

  const fallbackTopo = useMemo(() => createSampleTopology(), []);
  const topo =
    topologies.find((t) => t.id === activeTopologyId) ??
    topologies[0] ??
    fallbackTopo;
  const nodes = Array.isArray(topo.nodes) ? topo.nodes : EMPTY_NODES;
  const edges = Array.isArray(topo.edges) ? topo.edges : EMPTY_EDGES;
  const effectiveSourceId = nodes.some((n) => n.id === sourceNodeId)
    ? sourceNodeId
    : (nodes[0]?.id ?? '');
  const effectiveDestinationId = nodes.some((n) => n.id === destinationNodeId)
    ? destinationNodeId
    : (nodes[nodes.length - 1]?.id ?? '');
  const effectiveAlgorithm =
    selectedAlgorithm in ALGORITHM_MODULES ? selectedAlgorithm : 'dijkstra';

  const [internalMode, setInternalMode] = useState<SimulatorMode>('simulate');
  const mode = controlledMode ?? internalMode;
  const setMode = useCallback(
    (next: SimulatorMode) => {
      setInternalMode(next);
      saveSessionState({ simulatorMode: next });
      onModeChange?.(next);
    },
    [onModeChange]
  );

  // Canvas & UI controls
  const [fitViewTrigger, setFitViewTrigger] = useState<number>(0);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [healthCheckActive, setHealthCheckActive] = useState<boolean>(false);
  const [degreeAnalysisActive, setDegreeAnalysisActive] = useState<boolean>(false);
  const [degreeHighlightedNodeId, setDegreeHighlightedNodeId] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Simulate state
  const [aStarHeuristic, setAStarHeuristic] =
    useState<AStarHeuristic>('euclidean');
  const [packetRecoveryNote, setPacketRecoveryNote] = useState<string | null>(
    null
  );
  const [inspectorTab, setInspectorTab] = useState<'trace' | 'table' | 'packet'>(
    'trace'
  );
  const [panelOpen, setPanelOpen] = useState<boolean>(true);

  // Edit state
  const [newDeviceType, setNewDeviceType] = useState<DeviceType>('router');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [newTopoName, setNewTopoName] = useState('');
  const [connectSrc, setConnectSrc] = useState('');
  const [connectDst, setConnectDst] = useState('');
  const [connectWeight, setConnectWeight] = useState(4);
  const [editFeedback, setEditFeedback] = useState<string | null>(null);

  // Alternatives state
  const [kCount, setKCount] = useState<number>(4);
  const [selectedRank, setSelectedRank] = useState<number>(1);
  const [switchNote, setSwitchNote] = useState<string | null>(null);

  const nodeLabel = (id: string | null | undefined) =>
    nodes.find((n) => n.id === id)?.label ?? id ?? '—';

  const player = useSimulationPlayer({
    nodes,
    edges,
    sourceId: effectiveSourceId,
    destinationId: effectiveDestinationId,
    algorithm: effectiveAlgorithm,
    aStarHeuristic,
    persistSession: true,
  });

  useEffect(() => {
    if (effectiveSourceId && effectiveSourceId !== sourceNodeId) {
      setSourceNodeId(effectiveSourceId);
    }
    if (effectiveDestinationId && effectiveDestinationId !== destinationNodeId) {
      setDestinationNodeId(effectiveDestinationId);
    }
  }, [
    effectiveSourceId,
    effectiveDestinationId,
    sourceNodeId,
    destinationNodeId,
    setSourceNodeId,
    setDestinationNodeId,
  ]);

  const prevTopoIdRef = useRef(topo.id);
  const resetPlayer = player.reset;
  useEffect(() => {
    if (prevTopoIdRef.current !== topo.id) {
      prevTopoIdRef.current = topo.id;
      resetPlayer();
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setPacketRecoveryNote(null);
      setSwitchNote(null);
      setConnectSrc('');
      setConnectDst('');
      setFitViewTrigger((c) => c + 1);
    }
  }, [topo.id, resetPlayer]);

  const feedbackTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const algoMod = ALGORITHM_MODULES[effectiveAlgorithm] ?? ALGORITHM_MODULES.dijkstra;

  const topoValidation = useMemo(() => validateTopology(topo), [topo]);

  const liveHealthReport = useMemo(
    () =>
      analyzeNetworkHealth(
        nodes,
        edges,
        effectiveSourceId,
        effectiveDestinationId
      ),
    [nodes, edges, effectiveSourceId, effectiveDestinationId]
  );
  const healthReport = healthCheckActive ? liveHealthReport : null;
  const degreeAnalysis = liveHealthReport.degreeAnalysis;
  const effectiveDegreeHighlightedId =
    degreeAnalysisActive &&
    degreeHighlightedNodeId &&
    nodes.some((n) => n.id === degreeHighlightedNodeId)
      ? degreeHighlightedNodeId
      : null;

  const nodeDegreesMap = useMemo(() => {
    if (!degreeAnalysisActive) return undefined;
    const map: Record<string, number> = {};
    for (const entry of degreeAnalysis.nodeDegrees) {
      map[entry.nodeId] = entry.degree;
    }
    return map;
  }, [degreeAnalysisActive, degreeAnalysis]);

  const highestDegreeHighlightIds = useMemo(
    () =>
      degreeAnalysisActive && (degreeAnalysis.highestDegree ?? 0) > 0
        ? degreeAnalysis.highestDegreeNodeIds
        : [],
    [degreeAnalysisActive, degreeAnalysis]
  );

  const resultVerification = useMemo(() => {
    if (!player.result) return null;
    return verifySimulationResult(player.result, nodes, edges);
  }, [player.result, nodes, edges]);

  // Failure calculations
  const baselineResult = useMemo(() => {
    const healthyNodes = nodes.map((n) => ({
      ...n,
      status: 'active' as const,
    }));
    const healthyEdges = edges.map((e) => ({
      ...e,
      status:
        e.status === 'disabled' ? ('disabled' as const) : ('active' as const),
    }));
    return runAlgorithm(
      'dijkstra',
      healthyNodes,
      healthyEdges,
      effectiveSourceId,
      effectiveDestinationId
    );
  }, [nodes, edges, effectiveSourceId, effectiveDestinationId]);

  const failureCurrentResult = useMemo(
    () =>
      runAlgorithm(
        'dijkstra',
        nodes,
        edges,
        effectiveSourceId,
        effectiveDestinationId
      ),
    [nodes, edges, effectiveSourceId, effectiveDestinationId]
  );

  const failedNodes = nodes.filter((n) => n.status === 'failed');
  const failedEdges = edges.filter((e) => e.status === 'failed');
  const hasFailures = failedNodes.length > 0 || failedEdges.length > 0;

  const disruptionReasons = useMemo(() => {
    if (baselineResult.status !== 'found') return [];
    const reasons: string[] = [];
    for (const nodeId of baselineResult.path) {
      const node = nodes.find((n) => n.id === nodeId);
      if (node?.status === 'failed') {
        if (node.id === effectiveDestinationId) {
          reasons.push(`Destination "${node.label}" is down`);
        } else if (node.id === effectiveSourceId) {
          reasons.push(`Source "${node.label}" is down`);
        } else {
          reasons.push(`Router "${node.label}" failed`);
        }
      }
    }
    for (let i = 0; i < baselineResult.path.length - 1; i++) {
      const u = baselineResult.path[i];
      const v = baselineResult.path[i + 1];
      const edge = edges.find(
        (e) =>
          (e.source === u && e.target === v) ||
          (!e.directed && e.source === v && e.target === u)
      );
      if (edge && edge.status === 'failed') {
        const srcLabel =
          nodes.find((n) => n.id === edge.source)?.label ?? edge.source;
        const dstLabel =
          nodes.find((n) => n.id === edge.target)?.label ?? edge.target;
        reasons.push(`Link ${srcLabel} ↔ ${dstLabel} (${edge.weight}) failed`);
      }
    }
    return reasons;
  }, [baselineResult, nodes, edges, effectiveSourceId, effectiveDestinationId]);

  const failureCostDiff =
    baselineResult.status === 'found' &&
    failureCurrentResult.status === 'found'
      ? failureCurrentResult.totalCost - baselineResult.totalCost
      : null;

  // Alternative routes
  const altPaths = useMemo(
    () =>
      mode === 'alternatives'
        ? findKShortestPaths(
            nodes,
            edges,
            effectiveSourceId,
            effectiveDestinationId,
            kCount
          )
        : [],
    [mode, nodes, edges, effectiveSourceId, effectiveDestinationId, kCount]
  );

  const activeAltPath =
    altPaths.find((p) => p.rank === selectedRank) ?? altPaths[0] ?? null;
  const primaryAltPath = altPaths[0] ?? null;

  const canvasHighlightedPath = useMemo(() => {
    if (mode === 'simulate') {
      if (
        player.result &&
        player.isCompleted &&
        player.result.status === 'found'
      ) {
        return player.result.path;
      }
      return [];
    }
    if (mode === 'fail') {
      return failureCurrentResult.status === 'found'
        ? failureCurrentResult.path
        : [];
    }
    if (mode === 'alternatives') {
      return activeAltPath?.path ?? [];
    }
    return [];
  }, [
    mode,
    player.result,
    player.isCompleted,
    failureCurrentResult,
    activeAltPath,
  ]);

  const packetAccumulatedCost = useMemo(() => {
    if (
      !player.result ||
      player.packetHopIndex === null ||
      player.result.path.length === 0
    ) {
      return 0;
    }
    let cost = 0;
    for (let i = 0; i < player.packetHopIndex; i++) {
      const u = player.result.path[i];
      const v = player.result.path[i + 1];
      const edge = edges.find(
        (e) =>
          e.status === 'active' &&
          ((e.source === u && e.target === v) ||
            (!e.directed && e.source === v && e.target === u))
      );
      if (edge) cost += edge.weight;
    }
    return cost;
  }, [player.result, player.packetHopIndex, edges]);

  const showEditFeedback = (msg: string) => {
    setEditFeedback(msg);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setEditFeedback(null);
      feedbackTimerRef.current = null;
    }, 2400);
  };

  const handleConnect = (src: string, dst: string, weight = 4) => {
    if (!src || !dst || src === dst) {
      showEditFeedback('Pick two different nodes');
      return;
    }
    const edgeId = addEdge(src, dst, weight);
    if (!edgeId) {
      showEditFeedback('Link already exists');
      return;
    }
    setSelectedEdgeId(edgeId);
    setSelectedNodeId(null);
    player.reset();
    setPacketRecoveryNote(null);
    showEditFeedback('Link added');
  };

  const handleSimulateMidJourneyFailure = () => {
    if (!player.result || player.result.path.length < 2) return;
    const hopIdx = Math.min(
      player.packetHopIndex ?? 0,
      player.result.path.length - 2
    );
    const u = player.result.path[hopIdx];
    const v = player.result.path[hopIdx + 1];
    const edgeToFail = edges.find(
      (e) =>
        e.status === 'active' &&
        ((e.source === u && e.target === v) ||
          (!e.directed && e.source === v && e.target === u))
    );
    if (!edgeToFail) return;

    setEdgeStatus(edgeToFail.id, 'failed');
    const updatedEdges = edges.map((e) =>
      e.id === edgeToFail.id ? { ...e, status: 'failed' as const } : e
    );
    setPacketRecoveryNote(
      `Link ${nodeLabel(u)} ↔ ${nodeLabel(v)} failed. Recalculated with ${algoMod.shortName}.`
    );
    player.computeAndStart(false, { edges: updatedEdges });
  };

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId) ?? null;
  const selectedNodeDegreeEntry = useMemo(
    () =>
      selectedNode
        ? (degreeAnalysis.nodeDegrees.find((d) => d.nodeId === selectedNode.id) ?? null)
        : null,
    [selectedNode, degreeAnalysis]
  );
  const selectedNodeConnections = useMemo(() => {
    if (!selectedNode) return [];
    return edges
      .filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
      .map((e) => {
        const peerId = e.source === selectedNode.id ? e.target : e.source;
        const direction = e.directed
          ? e.source === selectedNode.id
            ? '→'
            : '←'
          : '↔';
        return { edge: e, peerId, direction };
      });
  }, [selectedNode, edges]);

  const handleFitView = useCallback(() => {
    setFitViewTrigger((c) => c + 1);
  }, []);

  const handleUndo = useCallback(() => {
    if (undo()) {
      player.reset();
      setPacketRecoveryNote(null);
      notify('Reverted last graph change', 'info');
    }
  }, [undo, player]);

  const handleRedo = useCallback(() => {
    if (redo()) {
      player.reset();
      setPacketRecoveryNote(null);
      notify('Restored graph change', 'info');
    }
  }, [redo, player]);

  const handleExportJson = useCallback(() => {
    const filename = exportTopologyAsJson(topo);
    notify(`Exported ${filename}`, 'success');
  }, [topo]);

  const handleExportPng = useCallback(() => {
    const ok = exportTopologyAsPng(topo, {
      highlightedPath: canvasHighlightedPath,
      sourceNodeId: effectiveSourceId,
      destinationNodeId: effectiveDestinationId,
      subtitle: `${algoMod.shortName} · ${nodes.length}N / ${edges.length}E`,
    });
    if (ok) {
      notify('Exported topology PNG', 'success');
    } else {
      notify('Unable to export empty topology as PNG', 'warning');
    }
  }, [topo, canvasHighlightedPath, effectiveSourceId, effectiveDestinationId, algoMod.shortName, nodes.length, edges.length]);

  const handleImportJsonFile = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setIsImporting(true);
      const reader = new FileReader();
      reader.onload = () => {
        setIsImporting(false);
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = parseImportedTopologyJson(text);
        if (!parsed.topology) {
          notify(parsed.error ?? 'Invalid topology JSON file', 'error');
          return;
        }
        importTopology(parsed.topology);
        setMode('edit');
        setPanelOpen(true);
        setSelectedNodeId(null);
        setSelectedEdgeId(null);
        player.reset();
        setFitViewTrigger((c) => c + 1);
        notify(`Imported "${parsed.topology.name}"`, 'success');
      };
      reader.onerror = () => {
        setIsImporting(false);
        notify('Failed to read JSON file', 'error');
      };
      reader.readAsText(file);
    },
    [importTopology, player, setMode]
  );

  const shortcutBindings = useMemo(
    () => [
      {
        key: ' ',
        handler: () => {
          if (mode !== 'simulate') return;
          if (!player.result) {
            setPacketRecoveryNote(null);
            player.computeAndStart(true);
          } else if (player.isPlaying) {
            player.pause();
          } else if (!player.isCompleted) {
            player.resume();
          } else {
            setPacketRecoveryNote(null);
            player.computeAndStart(true);
          }
        },
      },
      {
        key: 'ArrowRight',
        handler: () => {
          if (mode === 'simulate') player.stepForward();
        },
      },
      {
        key: 'ArrowLeft',
        handler: () => {
          if (mode === 'simulate') player.stepBackward();
        },
      },
      {
        key: 'r',
        handler: () => {
          if (mode === 'simulate') {
            player.reset();
            setPacketRecoveryNote(null);
          }
        },
      },
      {
        key: 'p',
        handler: () => {
          if (mode === 'simulate') {
            setInspectorTab('packet');
            setPanelOpen(true);
            player.startPacketJourney();
          }
        },
      },
      {
        key: 'f',
        handler: handleFitView,
      },
      {
        key: 'z',
        ctrlOrMeta: true,
        shift: false,
        handler: handleUndo,
      },
      {
        key: 'y',
        ctrlOrMeta: true,
        handler: handleRedo,
      },
      {
        key: 'z',
        ctrlOrMeta: true,
        shift: true,
        handler: handleRedo,
      },
      {
        key: 'Delete',
        handler: () => {
          if (mode !== 'edit') return;
          if (selectedNodeId) {
            deleteNode(selectedNodeId);
            setSelectedNodeId(null);
            player.reset();
            notify('Deleted node', 'info');
          } else if (selectedEdgeId) {
            deleteEdge(selectedEdgeId);
            setSelectedEdgeId(null);
            player.reset();
            notify('Deleted link', 'info');
          }
        },
      },
      {
        key: 'Backspace',
        handler: () => {
          if (mode !== 'edit') return;
          if (selectedNodeId) {
            deleteNode(selectedNodeId);
            setSelectedNodeId(null);
            player.reset();
            notify('Deleted node', 'info');
          } else if (selectedEdgeId) {
            deleteEdge(selectedEdgeId);
            setSelectedEdgeId(null);
            player.reset();
            notify('Deleted link', 'info');
          }
        },
      },
      {
        key: '1',
        handler: () => setMode('simulate'),
      },
      {
        key: '2',
        handler: () => setMode('edit'),
      },
      {
        key: '3',
        handler: () => setMode('fail'),
      },
      {
        key: '4',
        handler: () => setMode('alternatives'),
      },
      {
        key: '?',
        handler: () => setShortcutsOpen((v) => !v),
      },
      {
        key: 'Escape',
        allowInInput: true,
        handler: () => {
          setShortcutsOpen(false);
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
        },
      },
    ],
    [
      mode,
      player,
      handleFitView,
      handleUndo,
      handleRedo,
      selectedNodeId,
      selectedEdgeId,
      deleteNode,
      deleteEdge,
      setMode,
    ]
  );

  useKeyboardShortcuts(shortcutBindings, true);

  return (
    <div className="flex h-[calc(100vh-48px)] w-full flex-col overflow-hidden bg-[#F3F2ED]">
      {/* Structured Engineering Workbench Toolbar */}
      <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#D9D9D2] bg-[#FFFFFF] px-3 py-1.5">
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {/* Mode Switcher */}
          <div className="flex items-center rounded border border-[#D9D9D2] bg-[#EAE9E3]/80 p-0.5">
            {(
              [
                { id: 'simulate', label: 'Simulate' },
                { id: 'edit', label: 'Edit' },
                { id: 'fail', label: 'Failures' },
                { id: 'alternatives', label: 'Alternatives' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setMode(tab.id);
                  setPanelOpen(true);
                }}
                className={`rounded-sm px-2.5 py-1 text-xs transition-colors duration-150 ${
                  mode === tab.id
                    ? 'bg-[#FFFFFF] font-semibold text-[#315BEA]'
                    : 'font-medium text-[#68717D] hover:text-[#202A35]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="hidden h-5 w-px bg-[#D9D9D2] sm:inline-block" />

          {/* C & D. Algorithm Configuration & Playback Controls */}
          {mode === 'simulate' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Source node"
                value={effectiveSourceId}
                onChange={(e) => {
                  setSourceNodeId(e.target.value);
                  player.reset();
                }}
                className="h-7 max-w-[125px] rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2 text-xs text-[#202A35]"
              >
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    From: {n.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Destination node"
                value={effectiveDestinationId}
                onChange={(e) => {
                  setDestinationNodeId(e.target.value);
                  player.reset();
                }}
                className="h-7 max-w-[125px] rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2 text-xs text-[#202A35]"
              >
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    To: {n.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Algorithm"
                value={effectiveAlgorithm}
                onChange={(e) => {
                  setSelectedAlgorithm(e.target.value as AlgorithmId);
                  player.reset();
                  setPacketRecoveryNote(null);
                }}
                className="h-7 max-w-[140px] rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2 text-xs text-[#202A35]"
              >
                {ALGORITHM_LIST.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.shortName}
                  </option>
                ))}
              </select>

              {selectedAlgorithm === 'a-star' && (
                <select
                  aria-label="A* heuristic"
                  value={aStarHeuristic}
                  onChange={(e) => {
                    setAStarHeuristic(e.target.value as AStarHeuristic);
                    player.reset();
                  }}
                  className="h-7 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2 text-xs text-[#202A35]"
                >
                  <option value="euclidean">Euclidean</option>
                  <option value="manhattan">Manhattan</option>
                  <option value="zero">Zero</option>
                </select>
              )}

              <div className="flex flex-wrap items-center gap-1">
                {!player.result ? (
                  <button
                    onClick={() => {
                      setPacketRecoveryNote(null);
                      player.computeAndStart(true);
                    }}
                    className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded bg-[#315BEA] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#254AC9]"
                  >
                    <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Run</span>
                  </button>
                ) : player.isPlaying ? (
                  <button
                    onClick={player.pause}
                    className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded border border-[#E59A42] bg-[#FDF6EC] px-2.5 text-xs font-medium text-[#9A5B13] transition-colors"
                  >
                    <Pause className="h-3.5 w-3.5 text-[#E59A42]" strokeWidth={1.5} />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    onClick={player.resume}
                    disabled={player.isCompleted}
                    className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded bg-[#315BEA] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#254AC9] disabled:opacity-45"
                  >
                    <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Resume</span>
                  </button>
                )}

                <button
                  onClick={player.stepBackward}
                  disabled={!player.result || player.stepIndex === 0}
                  aria-label="Step back"
                  title="Step back (←)"
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#D9D9D2] bg-[#FFFFFF] text-[#68717D] transition-colors hover:bg-[#EAE9E3] hover:text-[#202A35] disabled:opacity-40"
                >
                  <SkipBack className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
                <button
                  onClick={player.stepForward}
                  disabled={player.isCompleted && !!player.result}
                  aria-label="Step forward"
                  title="Step forward (→)"
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#D9D9D2] bg-[#FFFFFF] text-[#68717D] transition-colors hover:bg-[#EAE9E3] hover:text-[#202A35] disabled:opacity-40"
                >
                  <SkipForward className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
                <button
                  onClick={() => {
                    player.reset();
                    setPacketRecoveryNote(null);
                  }}
                  aria-label="Reset simulation"
                  title="Reset (R)"
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#D9D9D2] bg-[#EAE9E3]/60 text-[#68717D] transition-colors hover:bg-[#EAE9E3] hover:text-[#202A35]"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>

                <div
                  className="flex h-7 items-center gap-1 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-1.5"
                  title="Playback speed (Slow / Normal / Fast / Instant)"
                >
                  <FastForward
                    className="h-3.5 w-3.5 text-[#68717D]"
                    strokeWidth={1.5}
                  />
                  <select
                    aria-label="Playback speed"
                    value={player.speedMs}
                    onChange={(e) => player.setSpeedMs(Number(e.target.value))}
                    className="bg-transparent text-xs tabular-nums text-[#202A35] focus:outline-none"
                  >
                    <option value={1200} className="bg-[#FFFFFF] text-[#202A35]">Slow</option>
                    <option value={650} className="bg-[#FFFFFF] text-[#202A35]">Normal</option>
                    <option value={220} className="bg-[#FFFFFF] text-[#202A35]">Fast</option>
                    <option value={0} className="bg-[#FFFFFF] text-[#202A35]">Instant</option>
                  </select>
                </div>

                <button
                  onClick={() => {
                    setInspectorTab('packet');
                    setPanelOpen(true);
                    player.startPacketJourney();
                  }}
                  className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded border border-[#315BEA]/30 bg-[#EBF0FD] px-2.5 text-xs font-medium text-[#315BEA] transition-colors hover:bg-[#315BEA] hover:text-white"
                >
                  <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Send packet</span>
                </button>
              </div>
            </div>
          )}

          {/* Edit Controls */}
          {mode === 'edit' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex h-7 items-center overflow-hidden rounded border border-[#D9D9D2] bg-[#FFFFFF]">
                <span
                  className="flex items-center pl-2 text-[#68717D]"
                  aria-hidden="true"
                >
                  {(() => {
                    const SelectedIcon = getDeviceTypeOption(newDeviceType).icon;
                    return (
                      <SelectedIcon className="h-3.5 w-3.5" strokeWidth={1.5} />
                    );
                  })()}
                </span>
                <select
                  aria-label="New node device type"
                  value={newDeviceType}
                  onChange={(e) => setNewDeviceType(e.target.value as DeviceType)}
                  className="h-full bg-transparent px-1.5 text-xs text-[#202A35] focus:outline-none"
                >
                  {DEVICE_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.type} value={opt.type}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const meta = getDeviceTypeOption(newDeviceType);
                    const id = addNode(meta.type);
                    setSelectedNodeId(id);
                    setSelectedEdgeId(null);
                    player.reset();
                    setPacketRecoveryNote(null);
                    showEditFeedback(`Added ${meta.label}`);
                  }}
                  className="inline-flex h-full items-center border-l border-[#D9D9D2] bg-[#EBF0FD] px-2.5 text-xs font-medium text-[#315BEA] transition-colors hover:bg-[#315BEA] hover:text-white"
                >
                  + Add {getDeviceTypeOption(newDeviceType).label}
                </button>
              </div>

              <select
                aria-label="Connect from node"
                value={connectSrc}
                onChange={(e) => setConnectSrc(e.target.value)}
                className="h-7 max-w-[105px] rounded border border-[#D9D9D2] bg-[#FFFFFF] px-1.5 text-xs text-[#202A35]"
              >
                <option value="">From</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Connect to node"
                value={connectDst}
                onChange={(e) => setConnectDst(e.target.value)}
                className="h-7 max-w-[105px] rounded border border-[#D9D9D2] bg-[#FFFFFF] px-1.5 text-xs text-[#202A35]"
              >
                <option value="">To</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                aria-label="New link weight"
                value={connectWeight}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) setConnectWeight(v);
                }}
                className="h-7 w-12 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-1.5 font-mono text-xs tabular-nums text-[#202A35]"
              />
              <button
                onClick={() => handleConnect(connectSrc, connectDst, connectWeight)}
                className="h-7 rounded bg-[#315BEA] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#254AC9]"
              >
                Connect
              </button>
              <button
                type="button"
                disabled={!selectedNode && !selectedEdge}
                aria-label="Delete selected node or link"
                title="Delete selected item (Del)"
                onClick={() => {
                  if (selectedNode) {
                    deleteNode(selectedNode.id);
                    setSelectedNodeId(null);
                    player.reset();
                    setPacketRecoveryNote(null);
                    notify('Deleted node', 'info');
                  } else if (selectedEdge) {
                    deleteEdge(selectedEdge.id);
                    setSelectedEdgeId(null);
                    player.reset();
                    setPacketRecoveryNote(null);
                    notify('Deleted link', 'info');
                  }
                }}
                className="inline-flex h-7 items-center gap-1 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2 text-xs text-[#C84C45] transition-colors hover:border-[#C84C45]/40 hover:bg-[#FBEFEE] disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span className="hidden lg:inline">Delete</span>
              </button>
              <button
                onClick={() => {
                  resetToSampleTopology();
                  setSelectedNodeId(null);
                  setSelectedEdgeId(null);
                  player.reset();
                  setPacketRecoveryNote(null);
                  showEditFeedback('Reset to default 6-node network');
                }}
                className="h-7 rounded border border-[#D9D9D2] bg-[#EAE9E3]/60 px-2 text-xs text-[#68717D] transition-colors hover:bg-[#EAE9E3] hover:text-[#202A35]"
              >
                Reset
              </button>
            </div>
          )}

          {/* Failure Controls */}
          {mode === 'fail' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => effectiveDestinationId && setNodeStatus(effectiveDestinationId, 'failed')}
                disabled={!effectiveDestinationId}
                className="h-7 rounded border border-[#C84C45]/35 bg-[#FBEFEE] px-2.5 text-xs font-medium text-[#C84C45] transition-colors hover:bg-[#FBEFEE]/80 disabled:opacity-45"
              >
                Fail destination
              </button>
              <button
                onClick={recoverAllComponents}
                disabled={!hasFailures}
                className="h-7 rounded bg-[#315BEA] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#254AC9] disabled:opacity-45"
              >
                Recover all
              </button>
            </div>
          )}

          {/* Alternatives Controls */}
          {mode === 'alternatives' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Number of paths"
                value={kCount}
                onChange={(e) => setKCount(Number(e.target.value))}
                className="h-7 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2 text-xs tabular-nums text-[#202A35]"
              >
                {[2, 3, 4, 5].map((k) => (
                  <option key={k} value={k}>
                    Top {k} paths
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  if (!primaryAltPath || primaryAltPath.edgeIds.length === 0)
                    return;
                  const edgeId = primaryAltPath.edgeIds[0];
                  const edge = edges.find((e) => e.id === edgeId);
                  if (!edge) return;
                  setEdgeStatus(edgeId, 'failed');
                  setSelectedRank(1);
                  setSwitchNote(
                    `Failed ${nodeLabel(edge.source)} ↔ ${nodeLabel(edge.target)} and switched.`
                  );
                }}
                disabled={!primaryAltPath || primaryAltPath.edgeIds.length === 0}
                className="h-7 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 text-xs text-[#202A35] transition-colors hover:bg-[#EAE9E3] disabled:opacity-45"
              >
                Fail #1 & switch
              </button>
              <button
                onClick={() => {
                  recoverAllComponents();
                  setSwitchNote(null);
                }}
                className="h-7 rounded border border-[#D9D9D2] bg-[#EAE9E3]/60 px-2 text-xs text-[#68717D] transition-colors hover:text-[#202A35]"
              >
                Restore
              </button>
            </div>
          )}
        </div>

        {/* Utility Action Strip */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            onClick={handleUndo}
            disabled={!canUndo}
            aria-label="Undo graph change"
            title="Undo (Ctrl+Z)"
            className="inline-flex h-7 w-7 items-center justify-center rounded border border-transparent text-[#68717D] transition-colors hover:border-[#D9D9D2] hover:bg-[#EAE9E3]/60 hover:text-[#202A35] disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
          <button
            onClick={handleRedo}
            disabled={!canRedo}
            aria-label="Redo graph change"
            title="Redo (Ctrl+Y)"
            className="inline-flex h-7 w-7 items-center justify-center rounded border border-transparent text-[#68717D] transition-colors hover:border-[#D9D9D2] hover:bg-[#EAE9E3]/60 hover:text-[#202A35] disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
          <span className="mx-0.5 h-4 w-px bg-[#D9D9D2]" />
          <button
            onClick={handleFitView}
            aria-label="Fit graph to screen"
            title="Reset view & fit graph (F)"
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs text-[#68717D] transition-colors hover:bg-[#EAE9E3]/60 hover:text-[#202A35]"
          >
            <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">Fit</span>
          </button>
          <button
            onClick={toggleShowEdgeWeights}
            aria-label="Toggle edge weights"
            aria-pressed={showEdgeWeights}
            title={showEdgeWeights ? 'Hide edge weights' : 'Show edge weights'}
            className={`inline-flex h-7 items-center gap-1 rounded px-2 text-xs transition-colors ${
              showEdgeWeights
                ? 'bg-[#EBF0FD] font-medium text-[#315BEA]'
                : 'text-[#68717D] hover:bg-[#EAE9E3]/60 hover:text-[#202A35]'
            }`}
          >
            {showEdgeWeights ? (
              <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />
            ) : (
              <EyeOff className="h-3.5 w-3.5" strokeWidth={1.5} />
            )}
            <span className="hidden sm:inline">Weights</span>
          </button>
          <button
            onClick={() => {
              setHealthCheckActive((prev) => {
                const next = !prev;
                if (next) setPanelOpen(true);
                return next;
              });
            }}
            aria-label="Network health check"
            aria-pressed={healthCheckActive}
            title="Run network connectivity & health check"
            className={`inline-flex h-7 items-center gap-1 rounded px-2 text-xs transition-colors ${
              healthCheckActive
                ? 'bg-[#EBF0FD] font-medium text-[#315BEA]'
                : 'text-[#68717D] hover:bg-[#EAE9E3]/60 hover:text-[#202A35]'
            }`}
          >
            <HeartPulse className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">Health Check</span>
          </button>
          <button
            onClick={() => {
              setDegreeAnalysisActive((prev) => {
                const next = !prev;
                if (next) {
                  setPanelOpen(true);
                } else {
                  setDegreeHighlightedNodeId(null);
                }
                return next;
              });
            }}
            aria-label="Node degree analysis"
            aria-pressed={degreeAnalysisActive}
            title="Analyze node degrees and hub connections"
            className={`inline-flex h-7 items-center gap-1 rounded px-2 text-xs transition-colors ${
              degreeAnalysisActive
                ? 'bg-[#EBF0FD] font-medium text-[#315BEA]'
                : 'text-[#68717D] hover:bg-[#EAE9E3]/60 hover:text-[#202A35]'
            }`}
          >
            <GitFork className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">Degrees</span>
          </button>
          <button
            onClick={handleExportPng}
            aria-label="Export PNG"
            title="Export topology canvas as PNG"
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs text-[#68717D] transition-colors hover:bg-[#EAE9E3]/60 hover:text-[#202A35]"
          >
            <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden xl:inline">PNG</span>
          </button>
          <button
            onClick={handleExportJson}
            aria-label="Export JSON"
            title="Export topology as JSON"
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs text-[#68717D] transition-colors hover:bg-[#EAE9E3]/60 hover:text-[#202A35]"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden xl:inline">JSON</span>
          </button>
          <button
            onClick={() => importInputRef.current?.click()}
            disabled={isImporting}
            aria-label="Import JSON topology"
            title="Import topology from JSON file"
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs text-[#68717D] transition-colors hover:bg-[#EAE9E3]/60 hover:text-[#202A35] disabled:opacity-50"
          >
            {isImporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#315BEA]" strokeWidth={1.5} />
            ) : (
              <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
            )}
            <span className="hidden xl:inline">
              {isImporting ? 'Importing...' : 'Import'}
            </span>
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJsonFile}
            className="hidden"
            aria-hidden="true"
          />
          <button
            onClick={() => setShortcutsOpen((v) => !v)}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            className={`inline-flex h-7 w-7 items-center justify-center rounded transition-colors ${
              shortcutsOpen
                ? 'bg-[#EBF0FD] text-[#315BEA]'
                : 'text-[#68717D] hover:bg-[#EAE9E3]/60 hover:text-[#202A35]'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
          <span className="mx-0.5 h-4 w-px bg-[#D9D9D2]" />
          <button
            onClick={() => setPanelOpen((p) => !p)}
            className="h-7 shrink-0 whitespace-nowrap rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#202A35] transition-colors hover:bg-[#EAE9E3]"
          >
            {panelOpen ? 'Hide details' : 'Show details'}
          </button>
        </div>

        {/* Keyboard Shortcuts Reference Popover */}
        {shortcutsOpen && (
          <div
            role="dialog"
            aria-label="Keyboard shortcuts"
            className="rl-animate-in absolute right-3 top-11 z-30 w-72 rounded-md border border-[#D9D9D2] bg-[#FFFFFF] p-3.5 text-xs shadow-sm"
          >
            <div className="mb-2 flex items-center justify-between border-b border-[#D9D9D2] pb-2">
              <span className="font-semibold text-[#202A35]">Keyboard shortcuts</span>
              <button
                onClick={() => setShortcutsOpen(false)}
                className="text-[#68717D] hover:text-[#202A35]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </div>
            <div className="space-y-1.5 text-xs text-[#68717D]">
              <div className="flex justify-between"><span>Run / Pause / Resume</span><kbd className="rounded border border-[#D9D9D2] bg-[#EAE9E3]/60 px-1.5 py-0.5 text-[11px] text-[#202A35]">Space</kbd></div>
              <div className="flex justify-between"><span>Step back / forward</span><kbd className="rounded border border-[#D9D9D2] bg-[#EAE9E3]/60 px-1.5 py-0.5 text-[11px] text-[#202A35]">← / →</kbd></div>
              <div className="flex justify-between"><span>Send packet</span><kbd className="rounded border border-[#D9D9D2] bg-[#EAE9E3]/60 px-1.5 py-0.5 text-[11px] text-[#202A35]">P</kbd></div>
              <div className="flex justify-between"><span>Reset simulation</span><kbd className="rounded border border-[#D9D9D2] bg-[#EAE9E3]/60 px-1.5 py-0.5 text-[11px] text-[#202A35]">R</kbd></div>
              <div className="flex justify-between"><span>Fit graph to screen</span><kbd className="rounded border border-[#D9D9D2] bg-[#EAE9E3]/60 px-1.5 py-0.5 text-[11px] text-[#202A35]">F</kbd></div>
              <div className="flex justify-between"><span>Undo / Redo</span><kbd className="rounded border border-[#D9D9D2] bg-[#EAE9E3]/60 px-1.5 py-0.5 text-[11px] text-[#202A35]">Ctrl+Z / Y</kbd></div>
              <div className="flex justify-between"><span>Delete selected (Edit)</span><kbd className="rounded border border-[#D9D9D2] bg-[#EAE9E3]/60 px-1.5 py-0.5 text-[11px] text-[#202A35]">Del</kbd></div>
              <div className="flex justify-between"><span>Switch mode</span><kbd className="rounded border border-[#D9D9D2] bg-[#EAE9E3]/60 px-1.5 py-0.5 text-[11px] text-[#202A35]">1 – 4</kbd></div>
            </div>
          </div>
        )}
      </div>

      {/* Main Split Engineering Workspace */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        {/* A. Network Visualization Centerpiece */}
        <div className="relative min-h-0 flex-1 bg-[#F3F2ED]">
          <NetworkCanvas
            key={topo.id}
            nodes={nodes}
            edges={edges}
            editable={mode === 'edit'}
            sourceNodeId={effectiveSourceId}
            destinationNodeId={effectiveDestinationId}
            selectedNodeId={mode === 'edit' ? selectedNodeId : null}
            selectedEdgeId={mode === 'edit' ? selectedEdgeId : null}
            currentNodeId={
              !healthReport && mode === 'simulate'
                ? player.currentStep?.currentNode
                : undefined
            }
            visitedNodeIds={
              healthReport
                ? healthReport.primaryComponentIds
                : mode === 'simulate'
                  ? player.currentStep?.visitedNodes
                  : []
            }
            frontierNodeIds={
              !healthReport && mode === 'simulate'
                ? player.currentStep?.frontierNodes
                : []
            }
            isolatedNodeIds={healthReport?.isolatedNodeIds ?? []}
            disconnectedNodeIds={healthReport?.disconnectedComponentIds ?? []}
            nodeDegreesMap={nodeDegreesMap}
            highestDegreeNodeIds={highestDegreeHighlightIds}
            degreeSelectedNodeId={effectiveDegreeHighlightedId}
            activeEdgeId={
              !healthReport && mode === 'simulate'
                ? player.currentStep?.activeEdge
                : undefined
            }
            highlightedPath={healthReport ? [] : canvasHighlightedPath}
            highlightedAltColor={
              !healthReport && mode === 'alternatives' && activeAltPath
                ? ROUTE_COLORS[(activeAltPath.rank - 1) % ROUTE_COLORS.length]
                : undefined
            }
            tentativeDistances={
              !healthReport && mode === 'simulate'
                ? player.currentStep?.distances
                : undefined
            }
            packetNodeId={
              !healthReport && mode === 'simulate' ? player.packetNodeId : null
            }
            fitViewTrigger={fitViewTrigger}
            showEdgeWeights={showEdgeWeights}
            onNodeSelect={(id) => {
              if (mode === 'edit') {
                setSelectedNodeId(id);
                if (id) setSelectedEdgeId(null);
              } else if (mode === 'fail' && id) {
                const n = nodes.find((node) => node.id === id);
                if (n)
                  setNodeStatus(n.id, n.status === 'active' ? 'failed' : 'active');
              }
            }}
            onEdgeSelect={(id) => {
              if (mode === 'edit') {
                setSelectedEdgeId(id);
                if (id) setSelectedNodeId(null);
              } else if (mode === 'fail' && id) {
                const e = edges.find((edge) => edge.id === id);
                if (e)
                  setEdgeStatus(e.id, e.status === 'active' ? 'failed' : 'active');
              }
            }}
            onNodeDragStart={pushHistorySnapshot}
            onNodePositionChange={(id, pos) => {
              if (mode === 'edit') updateNode(id, { position: pos }, { recordHistory: false });
            }}
            onConnectNodes={(src, dst) => {
              if (mode === 'edit') handleConnect(src, dst, 4);
            }}
            showMiniMap
            className="h-full w-full rounded-none border-0"
          />

          {/* Compact Bottom-Left Schematic Key (Desktop) */}
          <div className="pointer-events-none absolute bottom-3 left-14 z-10 hidden items-center gap-3 rounded border border-[#D9D9D2] bg-[#FFFFFF]/95 px-2.5 py-1 text-[11px] text-[#68717D] md:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#E59A42]" /> Current
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#315BEA]/55" /> Candidate
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#25845A]" /> Visited
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#315BEA]" /> Path
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#C84C45]" /> Down
            </span>
          </div>
        </div>

        {/* E. Docked Engineering Inspector Panel */}
        {panelOpen && (
          <aside
            aria-label="Simulation details panel"
            className="flex max-h-[42vh] w-full shrink-0 flex-col overflow-hidden border-t border-[#D9D9D2] bg-[#FFFFFF] md:max-h-none md:w-[356px] md:border-l md:border-t-0"
          >
            <div className="flex items-center justify-between border-b border-[#D9D9D2] bg-[#EAE9E3]/60 px-3.5 py-2.5">
              <div className="min-w-0">
                <span className="text-xs font-semibold text-[#202A35]">
                  {mode === 'simulate'
                    ? `${algoMod.shortName} · Telemetry`
                    : mode === 'edit'
                      ? 'Topology & Properties'
                      : mode === 'fail'
                        ? 'Failure Simulation'
                        : `Alternative Paths (${altPaths.length})`}
                </span>
                {mode === 'simulate' && (
                  <div
                    className="truncate font-mono text-[10.5px] text-[#68717D]"
                    title={`Time: ${algoMod.timeComplexity} · Space: ${algoMod.spaceComplexity}`}
                  >
                    Time {algoMod.timeComplexity} · Space {algoMod.spaceComplexity}
                  </div>
                )}
              </div>
              <button
                onClick={() => setPanelOpen(false)}
                aria-label="Close details panel"
                className="text-[#68717D] transition-colors hover:text-[#202A35]"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
            {/* NODE DEGREE ANALYSIS */}
            {degreeAnalysisActive && (
              <section
                aria-label="Node degree analysis panel"
                className="rl-animate-in space-y-2.5 rounded-md border border-[#D9D9D2] bg-[#FFFFFF] p-3 tabular-nums"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#315BEA]" />
                    <span className="font-semibold text-[#202A35]">
                      Node Degree Analysis
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {effectiveDegreeHighlightedId && (
                      <button
                        type="button"
                        onClick={() => setDegreeHighlightedNodeId(null)}
                        className="text-[11px] font-medium text-[#68717D] hover:text-[#202A35]"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDegreeAnalysisActive(false);
                        setDegreeHighlightedNodeId(null);
                      }}
                      aria-label="Close node degree analysis"
                      className="text-[11px] font-medium text-[#315BEA] hover:underline"
                    >
                      Close
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <button
                    type="button"
                    disabled={degreeAnalysis.highestDegreeNodeIds.length === 0}
                    onClick={() => {
                      const topId = degreeAnalysis.highestDegreeNodeIds[0];
                      if (topId) {
                        setDegreeHighlightedNodeId((prev) =>
                          prev === topId ? null : topId
                        );
                      }
                    }}
                    className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2 py-1.5 text-left transition-colors hover:border-[#315BEA]/45 disabled:cursor-default disabled:hover:border-[#D9D9D2]"
                  >
                    <div className="text-[#68717D]">Highest degree</div>
                    <div className="mt-0.5 truncate font-mono font-semibold text-[#315BEA]">
                      {degreeAnalysis.highestDegreeLabel}
                    </div>
                  </button>
                  <div className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2 py-1.5">
                    <div className="text-[#68717D]">Lowest degree</div>
                    <div className="mt-0.5 truncate font-mono font-semibold text-[#202A35]">
                      {degreeAnalysis.lowestDegreeLabel}
                    </div>
                  </div>
                  <div className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2 py-1.5">
                    <div className="text-[#68717D]">Average degree</div>
                    <div className="mt-0.5 font-mono font-semibold text-[#202A35]">
                      {degreeAnalysis.averageDegreeLabel}
                    </div>
                  </div>
                  <div className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2 py-1.5">
                    <div className="text-[#68717D]">Isolated (deg 0)</div>
                    <div
                      className={`mt-0.5 font-mono font-semibold ${
                        degreeAnalysis.isolatedCount > 0
                          ? 'text-[#9A5B13]'
                          : 'text-[#202A35]'
                      }`}
                    >
                      {degreeAnalysis.isolatedCount}
                    </div>
                  </div>
                </div>

                {degreeAnalysis.hasDirectedEdges && (
                  <div className="text-[10.5px] text-[#68717D]">
                    Directed links use total degree (in + out connections).
                  </div>
                )}

                {degreeAnalysis.nodeDegrees.length > 0 ? (
                  <div className="max-h-56 divide-y divide-[#D9D9D2] overflow-y-auto rounded border border-[#D9D9D2]">
                    {degreeAnalysis.nodeDegrees.map((entry) => {
                      const opt = getDeviceTypeOption(entry.deviceType);
                      const DeviceIcon = opt.icon;
                      const isSelected = effectiveDegreeHighlightedId === entry.nodeId;
                      const showTopTag =
                        entry.isHighest && (degreeAnalysis.highestDegree ?? 0) > 0;
                      return (
                        <button
                          key={entry.nodeId}
                          type="button"
                          onClick={() =>
                            setDegreeHighlightedNodeId((prev) =>
                              prev === entry.nodeId ? null : entry.nodeId
                            )
                          }
                          aria-pressed={isSelected}
                          className={`flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left transition-colors ${
                            isSelected
                              ? 'bg-[#EBF0FD]'
                              : showTopTag
                                ? 'bg-[#F6F8FE] hover:bg-[#EBF0FD]/65'
                                : 'bg-[#FFFFFF] hover:bg-[#EAE9E3]/45'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <DeviceIcon
                              className={`h-3.5 w-3.5 shrink-0 ${
                                isSelected || showTopTag
                                  ? 'text-[#315BEA]'
                                  : 'text-[#68717D]'
                              }`}
                              strokeWidth={1.5}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-medium text-[#202A35]">
                                  {entry.label}
                                </span>
                                {showTopTag && (
                                  <span className="shrink-0 font-mono text-[10px] font-medium text-[#315BEA]">
                                    TOP
                                  </span>
                                )}
                              </div>
                              <div className="truncate font-mono text-[10px] text-[#68717D]">
                                {opt.label} · {entry.nodeId}
                                {degreeAnalysis.hasDirectedEdges
                                  ? ` · in ${entry.inDegree}/out ${entry.outDegree}`
                                  : ''}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 font-mono text-xs font-semibold ${
                              isSelected || showTopTag
                                ? 'text-[#315BEA]'
                                : entry.isIsolated
                                  ? 'text-[#9A5B13]'
                                  : 'text-[#202A35]'
                            }`}
                          >
                            {entry.degree}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2.5 py-2 text-[11px] text-[#68717D]">
                    No nodes in topology.
                  </div>
                )}
              </section>
            )}

            {/* NETWORK CONNECTIVITY SCORE & HEALTH CHECK REPORT */}
            {healthReport ? (
              <section
                aria-label="Network health report"
                className="rl-animate-in space-y-2.5 rounded-md border border-[#D9D9D2] bg-[#FFFFFF] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        healthReport.connectivityStatus === 'healthy'
                          ? 'bg-[#25845A]'
                          : healthReport.connectivityStatus === 'warning'
                            ? 'bg-[#E59A42]'
                            : 'bg-[#C84C45]'
                      }`}
                    />
                    <span className="font-semibold text-[#202A35]">
                      Network Health Check
                    </span>
                  </div>
                  <button
                    onClick={() => setHealthCheckActive(false)}
                    className="text-[11px] font-medium text-[#315BEA] hover:underline"
                  >
                    Clear highlights
                  </button>
                </div>

                <div
                  className={`rounded border px-2.5 py-1.5 text-xs font-medium ${
                    healthReport.connectivityStatus === 'healthy'
                      ? 'border-[#25845A]/30 bg-[#EDF7F2] text-[#25845A]'
                      : healthReport.connectivityStatus === 'warning'
                        ? 'border-[#E59A42]/35 bg-[#FDF6EC] text-[#9A5B13]'
                        : 'border-[#C84C45]/30 bg-[#FBEFEE] text-[#C84C45]'
                  }`}
                >
                  {healthReport.statusLabel}
                </div>

                <div
                  aria-label="Network connectivity score"
                  className="space-y-1.5 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2.5 py-2 tabular-nums"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#202A35]">
                      Network Connectivity Score
                    </span>
                    <span
                      className={`font-mono text-xs font-semibold ${
                        healthReport.connectivityScore === null
                          ? 'text-[#68717D]'
                          : healthReport.connectivityScore === 100
                            ? 'text-[#25845A]'
                            : healthReport.connectivityScore === 0
                              ? 'text-[#C84C45]'
                              : 'text-[#9A5B13]'
                      }`}
                    >
                      {healthReport.connectivityScoreLabel}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Network connectivity score"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={healthReport.connectivityScore ?? 0}
                    className="h-1.5 w-full overflow-hidden rounded-full bg-[#D9D9D2]"
                  >
                    <div
                      className="h-full rounded-full bg-[#315BEA] transition-all duration-200"
                      style={{ width: `${healthReport.connectivityScore ?? 0}%` }}
                    />
                  </div>
                  {healthReport.hasDirectedEdges && (
                    <div className="text-[10.5px] text-[#68717D]">
                      Weakly connected pair reachability across active links.
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5 tabular-nums">
                  <div className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2.5 py-1.5">
                    <div className="text-[11px] text-[#68717D]">Reachable pairs</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-[#202A35]">
                      {healthReport.reachablePairs}
                    </div>
                  </div>
                  <div className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2.5 py-1.5">
                    <div className="text-[11px] text-[#68717D]">Total possible pairs</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-[#202A35]">
                      {healthReport.totalPossiblePairs}
                    </div>
                  </div>
                  <div className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2.5 py-1.5">
                    <div className="text-[11px] text-[#68717D]">Connected components</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-[#202A35]">
                      {healthReport.componentCount}
                    </div>
                  </div>
                  <div className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2.5 py-1.5">
                    <div className="text-[11px] text-[#68717D]">Isolated nodes</div>
                    <div
                      className={`mt-0.5 font-mono text-sm font-semibold ${
                        healthReport.isolatedNodeIds.length > 0
                          ? 'text-[#9A5B13]'
                          : 'text-[#202A35]'
                      }`}
                    >
                      {healthReport.isolatedNodeIds.length}
                    </div>
                  </div>
                  <div className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2.5 py-1.5">
                    <div className="text-[11px] text-[#68717D]">Total nodes</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-[#202A35]">
                      {healthReport.totalNodes}
                    </div>
                  </div>
                  <div className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2.5 py-1.5">
                    <div className="text-[11px] text-[#68717D]">Total connections</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-[#202A35]">
                      {healthReport.totalConnections}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2.5 py-1.5">
                  <span className="text-[#68717D]">Source → Dest</span>
                  <span
                    className={`text-right font-medium ${
                      healthReport.endpointsReachable === true
                        ? 'text-[#25845A]'
                        : healthReport.endpointsReachable === false
                          ? 'text-[#C84C45]'
                          : 'text-[#68717D]'
                    }`}
                  >
                    {healthReport.endpointMessage}
                  </span>
                </div>

                {healthReport.suggestions.length > 0 && (
                  <div className="space-y-1 border-t border-[#D9D9D2] pt-2">
                    <div className="text-[11px] font-medium text-[#202A35]">
                      Suggestions
                    </div>
                    <ul className="list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-[#68717D]">
                      {healthReport.suggestions.map((tip, idx) => (
                        <li key={idx}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            ) : (
              <section
                aria-label="Network connectivity score"
                className="space-y-2 rounded-md border border-[#D9D9D2] bg-[#FFFFFF] p-2.5 tabular-nums"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        liveHealthReport.connectivityScore === null
                          ? 'bg-[#68717D]'
                          : liveHealthReport.connectivityScore === 100
                            ? 'bg-[#25845A]'
                            : liveHealthReport.connectivityScore === 0
                              ? 'bg-[#C84C45]'
                              : 'bg-[#E59A42]'
                      }`}
                    />
                    <span className="font-semibold text-[#202A35]">
                      Network Connectivity Score
                    </span>
                  </div>
                  <span
                    className={`font-mono text-xs font-semibold ${
                      liveHealthReport.connectivityScore === null
                        ? 'text-[#68717D]'
                        : liveHealthReport.connectivityScore === 100
                          ? 'text-[#25845A]'
                          : liveHealthReport.connectivityScore === 0
                            ? 'text-[#C84C45]'
                            : 'text-[#9A5B13]'
                    }`}
                  >
                    {liveHealthReport.connectivityScoreLabel}
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-label="Network connectivity score"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={liveHealthReport.connectivityScore ?? 0}
                  className="h-1.5 w-full overflow-hidden rounded-full bg-[#D9D9D2]"
                >
                  <div
                    className="h-full rounded-full bg-[#315BEA] transition-all duration-200"
                    style={{ width: `${liveHealthReport.connectivityScore ?? 0}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="flex items-center justify-between rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2 py-1">
                    <span className="text-[#68717D]">Reachable pairs</span>
                    <span className="font-mono font-semibold text-[#202A35]">
                      {liveHealthReport.reachablePairs}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2 py-1">
                    <span className="text-[#68717D]">Total possible pairs</span>
                    <span className="font-mono font-semibold text-[#202A35]">
                      {liveHealthReport.totalPossiblePairs}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2 py-1">
                    <span className="text-[#68717D]">Connected components</span>
                    <span className="font-mono font-semibold text-[#202A35]">
                      {liveHealthReport.componentCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-2 py-1">
                    <span className="text-[#68717D]">Isolated nodes</span>
                    <span
                      className={`font-mono font-semibold ${
                        liveHealthReport.isolatedNodeIds.length > 0
                          ? 'text-[#9A5B13]'
                          : 'text-[#202A35]'
                      }`}
                    >
                      {liveHealthReport.isolatedNodeIds.length}
                    </span>
                  </div>
                </div>

                {liveHealthReport.hasDirectedEdges && (
                  <div className="text-[10.5px] text-[#68717D]">
                    Weakly connected pair reachability across active links.
                  </div>
                )}
              </section>
            )}

            {/* SIMULATE PANEL */}
            {mode === 'simulate' && (
              <>
                {packetRecoveryNote && (
                  <div className="flex items-center justify-between gap-2 rounded border border-[#E59A42]/40 bg-[#FDF6EC] px-3 py-2 text-[#202A35]">
                    <span>{packetRecoveryNote}</span>
                    <button
                      onClick={() => {
                        recoverAllComponents();
                        setPacketRecoveryNote(null);
                        player.reset();
                      }}
                      className="shrink-0 font-medium text-[#9A5B13] underline"
                    >
                      Recover
                    </button>
                  </div>
                )}

                {player.result &&
                  (() => {
                    const meta = getResultStatusMeta(player.result);
                    const total = Math.max(1, player.totalSteps - 1);
                    const pct =
                      player.totalSteps > 1
                        ? Math.round((player.stepIndex / total) * 100)
                        : 100;
                    return (
                      <div className="space-y-2 rounded-md border border-[#D9D9D2] bg-[#F3F2ED]/65 p-3">
                        <div className="flex items-start justify-between gap-3">
                          <span className="shrink-0 font-medium text-[#68717D]">Result</span>
                          {player.result.status === 'found' ? (
                            <div className="flex flex-col items-end gap-0.5">
                              <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-[#25845A]">
                                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                                Cost {player.result.totalCost} · {player.result.hopCount} hops
                              </span>
                              {resultVerification && (
                                <span
                                  title={resultVerification.reason ?? 'Independently checked against path & cost constraints'}
                                  className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                    resultVerification.valid
                                      ? 'text-[#25845A]'
                                      : 'text-[#C84C45]'
                                  }`}
                                >
                                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                                  {resultVerification.label}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span
                              className={`text-right font-medium ${
                                meta.tone === 'warning'
                                  ? 'text-[#9A5B13]'
                                  : 'text-[#C84C45]'
                              }`}
                            >
                              {meta.label}
                              {meta.detail ? `: ${meta.detail}` : ''}
                            </span>
                          )}
                        </div>

                        {/* Interactive Step Timeline Bar */}
                        {player.totalSteps > 1 && (
                          <div className="space-y-1.5 border-t border-[#D9D9D2] pt-2">
                            <div className="flex items-center justify-between text-[11px] tabular-nums text-[#68717D]">
                              <span>Timeline</span>
                              <span className="font-mono">
                                {player.stepIndex + 1} / {player.totalSteps} ({pct}%)
                              </span>
                            </div>
                            <input
                              type="range"
                              aria-label="Simulation timeline step"
                              min={0}
                              max={player.totalSteps - 1}
                              value={player.stepIndex}
                              onChange={(e) =>
                                player.jumpToStep(Number(e.target.value))
                              }
                              className="h-1.5 w-full cursor-pointer accent-[#315BEA]"
                            />
                          </div>
                        )}

                        {player.currentStep && (
                          <div className="border-t border-[#D9D9D2] pt-2 leading-relaxed text-[#202A35]">
                            <span className="mr-1.5 font-mono font-medium text-[#315BEA]">
                              [{player.stepIndex + 1}/{player.totalSteps}]
                            </span>
                            {player.currentStep.description}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                <div className="flex border-b border-[#D9D9D2]">
                  {(
                    [
                      { id: 'trace', label: 'Trace & log' },
                      { id: 'table', label: 'Table' },
                      { id: 'packet', label: 'Packet' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setInspectorTab(t.id)}
                      className={`px-2.5 py-1.5 text-xs transition-colors ${
                        inspectorTab === t.id
                          ? 'border-b-2 border-[#315BEA] font-semibold text-[#315BEA]'
                          : 'text-[#68717D] hover:text-[#202A35]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {inspectorTab === 'trace' && (
                  <div className="space-y-3">
                    <pre className="overflow-x-auto rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 p-2.5 font-mono text-[10.5px] leading-5">
                      {algoMod.pseudocode.map((line, idx) => {
                        const active =
                          player.currentStep?.pseudocodeLine === idx + 1;
                        return (
                          <div
                            key={idx}
                            className={`rounded-sm px-1 transition-colors ${
                              active
                                ? 'border-l-2 border-[#315BEA] bg-[#EBF0FD] font-medium text-[#202A35]'
                                : 'text-[#68717D]'
                            }`}
                          >
                            <span className="mr-2 inline-block w-4 select-none text-[#68717D]/70">
                              {idx + 1}
                            </span>
                            {line || ' '}
                          </div>
                        );
                      })}
                    </pre>

                    <div className="space-y-1">
                      {player.result && player.result.executionSteps.length > 0 ? (
                        player.result.executionSteps
                          .slice(0, player.stepIndex + 1)
                          .map((step) => (
                            <button
                              key={step.stepIndex}
                              onClick={() => player.jumpToStep(step.stepIndex)}
                              className={`block w-full rounded border px-2.5 py-1.5 text-left transition-colors ${
                                step.stepIndex === player.stepIndex
                                  ? 'border-[#315BEA]/40 bg-[#EBF0FD] text-[#202A35]'
                                  : 'border-[#D9D9D2] bg-[#FFFFFF] text-[#68717D] hover:border-[#BFC0B8] hover:text-[#202A35]'
                              }`}
                            >
                              <span className="mr-1.5 font-mono font-medium text-[#315BEA]">
                                #{step.stepIndex + 1}
                              </span>
                              {step.description}
                            </button>
                          ))
                      ) : (
                        <div className="text-[#68717D]">
                          Press Run or Step forward to trace execution.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {inspectorTab === 'table' && (
                  <div className="space-y-3">
                    {player.currentStep ? (
                      <table className="w-full text-left text-xs tabular-nums">
                        <thead>
                          <tr className="border-b border-[#D9D9D2] text-[11px] font-medium text-[#68717D]">
                            <th className="py-1.5">Node</th>
                            <th className="py-1.5">
                              {selectedAlgorithm === 'bfs' ? 'Hops' : 'Dist'}
                            </th>
                            <th className="py-1.5">Prev</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#D9D9D2]">
                          {Object.entries(player.currentStep.distances).map(
                            ([id, dist]) => (
                              <tr key={id}>
                                <td className="py-1.5 text-[#202A35]">
                                  {nodeLabel(id)}
                                </td>
                                <td className="py-1.5 font-mono font-semibold text-[#315BEA]">
                                  {Number.isFinite(dist) ? dist : '∞'}
                                </td>
                                <td className="py-1.5 text-[#68717D]">
                                  {player.currentStep?.predecessors[id]
                                    ? nodeLabel(player.currentStep.predecessors[id])
                                    : '—'}
                                </td>
                              </tr>
                            )
                          )}
                        </tbody>
                      </table>
                    ) : (
                      <div className="text-[#68717D]">
                        Run the simulation to inspect the routing table.
                      </div>
                    )}

                    {player.currentStep?.matrixSnapshot &&
                      player.currentStep.matrixNodeOrder && (
                        <div className="overflow-x-auto border-t border-[#D9D9D2] pt-2.5">
                          <div className="mb-1 text-[11px] font-medium text-[#68717D]">
                            All-pairs distance matrix
                          </div>
                          <table className="w-full text-center font-mono text-[11px] tabular-nums">
                            <thead>
                              <tr className="border-b border-[#D9D9D2] text-[#68717D]">
                                <th className="p-1" />
                                {player.currentStep.matrixNodeOrder.map((id) => (
                                  <th key={id} className="p-1">
                                    {nodeLabel(id).split(' ')[0]}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {player.currentStep.matrixSnapshot.map(
                                (row, rIdx) => (
                                  <tr
                                    key={rIdx}
                                    className="border-b border-[#D9D9D2]"
                                  >
                                    <td className="p-1 text-[#68717D]">
                                      {nodeLabel(
                                        player.currentStep!.matrixNodeOrder![
                                          rIdx
                                        ]
                                      ).split(' ')[0]}
                                    </td>
                                    {row.map((val, cIdx) => (
                                      <td
                                        key={cIdx}
                                        className={`p-1 ${
                                          val < 0
                                            ? 'text-[#C84C45]'
                                            : Number.isFinite(val)
                                              ? 'text-[#315BEA]'
                                              : 'text-[#68717D]/70'
                                        }`}
                                      >
                                        {Number.isFinite(val) ? val : '∞'}
                                      </td>
                                    ))}
                                  </tr>
                                )
                              )}
                            </tbody>
                          </table>
                        </div>
                      )}
                  </div>
                )}

                {inspectorTab === 'packet' && (
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      <button
                        onClick={player.startPacketJourney}
                        className="h-8 flex-1 rounded bg-[#315BEA] font-medium text-white transition-colors hover:bg-[#254AC9]"
                      >
                        Send packet
                      </button>
                      {player.result?.status === 'found' &&
                        player.result.path.length > 1 && (
                          <button
                            onClick={handleSimulateMidJourneyFailure}
                            className="h-8 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 text-[#202A35] transition-colors hover:bg-[#EAE9E3]"
                          >
                            Fail next link
                          </button>
                        )}
                    </div>

                    {player.result?.status === 'found' ? (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          {player.result.path.map((nodeId, idx) => {
                            const here = player.packetHopIndex === idx;
                            const passed =
                              player.packetHopIndex !== null &&
                              idx < player.packetHopIndex;
                            return (
                              <React.Fragment key={`${nodeId}-${idx}`}>
                                <span
                                  className={`rounded border px-1.5 py-0.5 ${
                                    here
                                      ? 'border-[#315BEA] bg-[#315BEA] font-medium text-white'
                                      : passed
                                        ? 'border-[#25845A]/30 bg-[#EDF7F2] text-[#25845A]'
                                        : 'border-[#D9D9D2] bg-[#F3F2ED]/65 text-[#68717D]'
                                  }`}
                                >
                                  {nodeLabel(nodeId)}
                                </span>
                                {idx < player.result!.path.length - 1 && (
                                  <span className="text-[#68717D]">→</span>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </div>
                        <div className="space-y-1.5 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 p-3 tabular-nums">
                          <div className="flex justify-between">
                            <span className="text-[#68717D]">
                              Current hop
                            </span>
                            <span className="font-mono text-[#202A35]">
                              {player.packetHopIndex !== null
                                ? `${nodeLabel(player.packetNodeId)} (${player.packetHopIndex}/${player.result.hopCount})`
                                : 'Ready'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#68717D]">
                              Cost so far
                            </span>
                            <span className="font-mono font-semibold text-[#315BEA]">
                              {player.packetHopIndex !== null
                                ? `${packetAccumulatedCost} / ${player.result.totalCost}`
                                : player.result.totalCost}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#68717D]">Status</span>
                            <span className="font-medium text-[#25845A]">
                              {player.packetHopIndex === null
                                ? 'Ready'
                                : player.packetHopIndex >=
                                    player.result.path.length - 1
                                  ? 'Arrived'
                                  : 'Moving'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[#68717D]">
                        Find a valid route first to send a packet.
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* EDIT PANEL */}
            {mode === 'edit' && (
              <div className="space-y-3">
                {editFeedback && (
                  <div className="rl-animate-in rounded border border-[#315BEA]/30 bg-[#EBF0FD] px-3 py-1.5 text-[#315BEA]">
                    {editFeedback}
                  </div>
                )}

                <div className="space-y-2 border-b border-[#D9D9D2] pb-3">
                  <div className="flex gap-1.5">
                    <select
                      aria-label="Saved topology"
                      value={activeTopologyId}
                      onChange={(e) => {
                        selectTopology(e.target.value);
                        setSelectedNodeId(null);
                        setSelectedEdgeId(null);
                      }}
                      className="h-8 min-w-0 flex-1 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2 text-[#202A35]"
                    >
                      {topologies.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    {topologies.length > 1 && (
                      <button
                        onClick={() => deleteTopology(activeTopologyId)}
                        className="h-8 rounded border border-[#C84C45]/35 bg-[#FBEFEE] px-2.5 text-[#C84C45]"
                      >
                        Delete
                      </button>
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newTopoName.trim()) return;
                      createTopology(newTopoName.trim());
                      setNewTopoName('');
                      setSelectedNodeId(null);
                      setSelectedEdgeId(null);
                      showEditFeedback('Saved topology');
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      type="text"
                      placeholder="New network name"
                      value={newTopoName}
                      onChange={(e) => setNewTopoName(e.target.value)}
                      className="h-8 min-w-0 flex-1 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 text-[#202A35] placeholder-[#68717D]"
                    />
                    <button
                      type="submit"
                      className="h-8 rounded border border-[#D9D9D2] bg-[#EAE9E3]/70 px-2.5 text-[#202A35] transition-colors hover:bg-[#EAE9E3]"
                    >
                      Save
                    </button>
                  </form>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={handleExportPng}
                      className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2 text-[11px] text-[#202A35] transition-colors hover:bg-[#EAE9E3]/60"
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-[#68717D]" strokeWidth={1.5} />
                      <span>Export PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2 text-[11px] text-[#202A35] transition-colors hover:bg-[#EAE9E3]/60"
                    >
                      <Download className="h-3.5 w-3.5 text-[#68717D]" strokeWidth={1.5} />
                      <span>Export JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => importInputRef.current?.click()}
                      disabled={isImporting}
                      className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2 text-[11px] text-[#202A35] transition-colors hover:bg-[#EAE9E3]/60 disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#68717D]" strokeWidth={1.5} />
                      <span>{isImporting ? 'Importing...' : 'Import JSON'}</span>
                    </button>
                  </div>

                  {topoValidation.warnings.length > 0 && (
                    <div className="rounded border border-[#E59A42]/35 bg-[#FDF6EC] px-2.5 py-1.5 text-[11px] text-[#9A5B13]">
                      {topoValidation.warnings[0]}
                    </div>
                  )}
                </div>

                {selectedNode ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#202A35]">
                        Node Properties
                      </span>
                      <span className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/80 px-1.5 py-0.5 font-mono text-[10.5px] text-[#68717D]">
                        {selectedNode.id}
                      </span>
                    </div>

                    {/* Contextual Node Degree & Direct Connections */}
                    <div className="space-y-1.5 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 p-2.5 tabular-nums">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#68717D]">Direct connections</span>
                        <span className="font-mono font-semibold text-[#315BEA]">
                          deg {selectedNodeDegreeEntry?.degree ?? 0} ({selectedNodeConnections.length} links)
                        </span>
                      </div>
                      {selectedNodeConnections.length > 0 ? (
                        <div className="max-h-24 space-y-1 overflow-y-auto pt-0.5">
                          {selectedNodeConnections.map(({ edge, peerId, direction }) => (
                            <button
                              key={edge.id}
                              type="button"
                              onClick={() => {
                                setSelectedEdgeId(edge.id);
                                setSelectedNodeId(null);
                              }}
                              className="flex w-full items-center justify-between rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2 py-1 text-[11px] text-[#202A35] transition-colors hover:border-[#315BEA]/45"
                            >
                              <span className="truncate">
                                {direction} {nodeLabel(peerId)}
                              </span>
                              <span className="ml-2 shrink-0 font-mono text-[#68717D]">
                                w {edge.weight}
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-[#9A5B13]">
                          Isolated node (no active links).
                        </div>
                      )}
                    </div>

                    <div>
                      <label htmlFor="edit-node-name" className="mb-1 block text-[11px] text-[#68717D]">
                        Name
                      </label>
                      <input
                        id="edit-node-name"
                        type="text"
                        value={selectedNode.label}
                        onChange={(e) =>
                          updateNode(selectedNode.id, { label: e.target.value })
                        }
                        className="h-8 w-full rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 text-[#202A35]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="edit-node-type" className="mb-1 block text-[11px] text-[#68717D]">
                          Device Type
                        </label>
                        <div className="flex h-8 items-center rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2">
                          {(() => {
                            const CurrentIcon = getDeviceTypeOption(selectedNode.type).icon;
                            return (
                              <CurrentIcon
                                className="mr-1.5 h-3.5 w-3.5 shrink-0 text-[#315BEA]"
                                strokeWidth={1.5}
                              />
                            );
                          })()}
                          <select
                            id="edit-node-type"
                            value={normalizeDeviceType(selectedNode.type)}
                            onChange={(e) =>
                              updateNode(selectedNode.id, {
                                type: e.target.value as DeviceType,
                              })
                            }
                            className="h-full min-w-0 flex-1 bg-transparent text-[#202A35] focus:outline-none"
                          >
                            {DEVICE_TYPE_OPTIONS.map((opt) => (
                              <option key={opt.type} value={opt.type}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label htmlFor="edit-node-status" className="mb-1 block text-[11px] text-[#68717D]">
                          Status
                        </label>
                        <select
                          id="edit-node-status"
                          value={selectedNode.status}
                          onChange={(e) => {
                            updateNode(selectedNode.id, {
                              status: e.target.value as NodeStatus,
                            });
                            player.reset();
                            setPacketRecoveryNote(null);
                          }}
                          className="h-8 w-full rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2 text-[#202A35]"
                        >
                          <option value="active">Active</option>
                          <option value="failed">Failed</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="edit-node-ip" className="mb-1 block text-[11px] text-[#68717D]">
                        IP address
                      </label>
                      <input
                        id="edit-node-ip"
                        type="text"
                        value={selectedNode.metadata?.ip ?? ''}
                        placeholder="10.0.1.1"
                        onChange={(e) =>
                          updateNode(selectedNode.id, {
                            metadata: {
                              ...selectedNode.metadata,
                              ip: e.target.value,
                            },
                          })
                        }
                        className="h-8 w-full rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 font-mono text-[#202A35]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => {
                          setSourceNodeId(selectedNode.id);
                          player.reset();
                          setPacketRecoveryNote(null);
                        }}
                        className="h-8 rounded border border-[#D9D9D2] bg-[#FFFFFF] text-[#68717D] transition-colors hover:bg-[#EAE9E3] hover:text-[#202A35]"
                      >
                        Set source
                      </button>
                      <button
                        onClick={() => {
                          setDestinationNodeId(selectedNode.id);
                          player.reset();
                          setPacketRecoveryNote(null);
                        }}
                        className="h-8 rounded border border-[#D9D9D2] bg-[#FFFFFF] text-[#68717D] transition-colors hover:bg-[#EAE9E3] hover:text-[#202A35]"
                      >
                        Set target
                      </button>
                    </div>
                    <button
                      onClick={() => {
                        deleteNode(selectedNode.id);
                        setSelectedNodeId(null);
                        player.reset();
                        setPacketRecoveryNote(null);
                      }}
                      className="h-8 w-full rounded border border-[#C84C45]/35 bg-[#FBEFEE] font-medium text-[#C84C45]"
                    >
                      Delete node
                    </button>
                  </div>
                ) : selectedEdge ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#202A35]">
                        Link Properties
                      </span>
                      <span className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/80 px-1.5 py-0.5 font-mono text-[10.5px] text-[#68717D]">
                        {selectedEdge.id}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 p-2.5 text-[11px]">
                      <div className="min-w-0">
                        <div className="text-[#68717D]">Source</div>
                        <div className="truncate font-medium text-[#202A35]">
                          {nodeLabel(selectedEdge.source)}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[#68717D]">Destination</div>
                        <div className="truncate font-medium text-[#202A35]">
                          {nodeLabel(selectedEdge.target)}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="edit-edge-weight" className="mb-1 block text-[11px] text-[#68717D]">
                        Weight / Cost
                      </label>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          aria-label="Decrease link weight"
                          onClick={() => {
                            updateEdge(selectedEdge.id, {
                              weight: selectedEdge.weight - 1,
                            });
                            player.reset();
                            setPacketRecoveryNote(null);
                          }}
                          className="h-8 w-8 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 font-mono text-sm text-[#202A35] hover:bg-[#EAE9E3]"
                        >
                          −
                        </button>
                        <input
                          id="edit-edge-weight"
                          type="number"
                          value={selectedEdge.weight}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            if (Number.isFinite(v)) {
                              updateEdge(selectedEdge.id, { weight: v });
                              player.reset();
                              setPacketRecoveryNote(null);
                            }
                          }}
                          className="h-8 min-w-0 flex-1 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 text-center font-mono tabular-nums text-[#202A35]"
                        />
                        <button
                          type="button"
                          aria-label="Increase link weight"
                          onClick={() => {
                            updateEdge(selectedEdge.id, {
                              weight: selectedEdge.weight + 1,
                            });
                            player.reset();
                            setPacketRecoveryNote(null);
                          }}
                          className="h-8 w-8 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 font-mono text-sm text-[#202A35] hover:bg-[#EAE9E3]"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="edit-edge-latency" className="mb-1 block text-[11px] text-[#68717D]">
                          Latency (ms)
                        </label>
                        <input
                          id="edit-edge-latency"
                          type="number"
                          min={0}
                          value={selectedEdge.latency}
                          onChange={(e) =>
                            updateEdge(selectedEdge.id, {
                              latency: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="h-8 w-full rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 font-mono tabular-nums text-[#202A35]"
                        />
                      </div>
                      <div>
                        <label htmlFor="edit-edge-bandwidth" className="mb-1 block text-[11px] text-[#68717D]">
                          Bandwidth (Mbps)
                        </label>
                        <input
                          id="edit-edge-bandwidth"
                          type="number"
                          min={1}
                          value={selectedEdge.bandwidth}
                          onChange={(e) =>
                            updateEdge(selectedEdge.id, {
                              bandwidth: Math.max(
                                1,
                                Number(e.target.value) || 1
                              ),
                            })
                          }
                          className="h-8 w-full rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 font-mono tabular-nums text-[#202A35]"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="edit-edge-status" className="mb-1 block text-[11px] text-[#68717D]">
                        Status
                      </label>
                      <select
                        id="edit-edge-status"
                        value={selectedEdge.status}
                        onChange={(e) => {
                          updateEdge(selectedEdge.id, {
                            status: e.target.value as EdgeStatus,
                          });
                          player.reset();
                          setPacketRecoveryNote(null);
                        }}
                        className="h-8 w-full rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2 text-[#202A35]"
                      >
                        <option value="active">Active</option>
                        <option value="disabled">Disabled</option>
                        <option value="failed">Failed</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-[#68717D]">
                      <input
                        type="checkbox"
                        checked={selectedEdge.directed}
                        onChange={(e) => {
                          updateEdge(selectedEdge.id, {
                            directed: e.target.checked,
                          });
                          player.reset();
                          setPacketRecoveryNote(null);
                        }}
                      />
                      <span>One-way (directed)</span>
                    </label>
                    <button
                      onClick={() => {
                        deleteEdge(selectedEdge.id);
                        setSelectedEdgeId(null);
                        player.reset();
                        setPacketRecoveryNote(null);
                      }}
                      className="h-8 w-full rounded border border-[#C84C45]/35 bg-[#FBEFEE] font-medium text-[#C84C45]"
                    >
                      Delete link
                    </button>
                  </div>
                ) : (
                  <div className="leading-relaxed text-[#68717D]">
                    Click any node or edge to inspect and edit its properties, or drag handles between nodes to connect them.
                  </div>
                )}
              </div>
            )}

            {/* FAILURES PANEL */}
            {mode === 'fail' && (
              <div className="space-y-3">
                <div className="space-y-1.5 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 p-3 tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#68717D]">Status</span>
                    {failureCurrentResult.status === 'found' ? (
                      disruptionReasons.length > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[#9A5B13]">
                          <AlertTriangle className="h-3.5 w-3.5 text-[#E59A42]" strokeWidth={1.5} /> Rerouted
                        </span>
                      ) : (
                        <span className="font-medium text-[#25845A]">Primary intact</span>
                      )
                    ) : (
                      <span className="font-medium text-[#C84C45]">No route</span>
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-[#68717D]">
                    Original:{' '}
                    {baselineResult.status === 'found'
                      ? `${baselineResult.path.map(nodeLabel).join(' → ')} (${baselineResult.totalCost})`
                      : '—'}
                  </div>
                  <div className="font-mono text-[11px] text-[#202A35]">
                    Current:{' '}
                    {failureCurrentResult.status === 'found'
                      ? `${failureCurrentResult.path.map(nodeLabel).join(' → ')} (${failureCurrentResult.totalCost})`
                      : 'Unreachable'}
                  </div>
                  {failureCostDiff !== null && failureCostDiff !== 0 && (
                    <div className="font-mono text-[11px] font-medium text-[#9A5B13]">
                      Cost change: {failureCostDiff > 0 ? `+${failureCostDiff}` : failureCostDiff}
                    </div>
                  )}
                </div>

                {disruptionReasons.length > 0 && (
                  <div className="rounded border border-[#E59A42]/35 bg-[#FDF6EC] p-3 text-[#202A35]">
                    <div className="font-semibold text-[#9A5B13]">
                      Primary Path Impact
                    </div>
                    <ul className="mt-1 list-disc pl-4 text-[#68717D]">
                      {disruptionReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <div className="mb-1.5 font-medium text-[#68717D]">
                    Nodes ({failedNodes.length} down)
                  </div>
                  <div className="space-y-1">
                    {nodes.map((n) => {
                      const down = n.status === 'failed';
                      return (
                        <div
                          key={n.id}
                          className="flex items-center justify-between rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 py-1.5"
                        >
                          <span className={down ? 'text-[#C84C45] line-through' : 'text-[#202A35]'}>
                            {n.label}
                          </span>
                          <button
                            onClick={() =>
                              setNodeStatus(n.id, down ? 'active' : 'failed')
                            }
                            className="text-xs font-medium text-[#315BEA] hover:underline"
                          >
                            {down ? 'Recover' : 'Fail'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 font-medium text-[#68717D]">
                    Links ({failedEdges.length} down)
                  </div>
                  <div className="space-y-1">
                    {edges.map((e) => {
                      const down = e.status === 'failed';
                      return (
                        <div
                          key={e.id}
                          className="flex items-center justify-between rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 py-1.5"
                        >
                          <span className={down ? 'text-[#C84C45] line-through' : 'text-[#202A35]'}>
                            {nodeLabel(e.source)} ↔ {nodeLabel(e.target)} ({e.weight})
                          </span>
                          <button
                            onClick={() =>
                              setEdgeStatus(e.id, down ? 'active' : 'failed')
                            }
                            className="text-xs font-medium text-[#315BEA] hover:underline"
                          >
                            {down ? 'Recover' : 'Fail'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ALTERNATIVES PANEL */}
            {mode === 'alternatives' && (
              <div className="space-y-2.5">
                {switchNote && (
                  <div className="rounded border border-[#E59A42]/35 bg-[#FDF6EC] p-2.5 text-[#9A5B13]">
                    {switchNote}
                  </div>
                )}
                <div className="text-[#68717D]">
                  Ranked loopless routes via Yen’s algorithm
                </div>
                {altPaths.length === 0 ? (
                  <div className="text-[#C84C45]">
                    No loopless paths found (check connectivity and non-negative weights).
                  </div>
                ) : (
                  altPaths.map((p) => {
                    const selected = activeAltPath?.rank === p.rank;
                    const delta = primaryAltPath
                      ? p.totalCost - primaryAltPath.totalCost
                      : 0;
                    const color =
                      ROUTE_COLORS[(p.rank - 1) % ROUTE_COLORS.length];
                    return (
                      <button
                        key={p.rank}
                        onClick={() => setSelectedRank(p.rank)}
                        className={`w-full rounded border p-3 text-left transition-colors duration-150 ${
                          selected
                            ? 'border-[#315BEA] bg-[#EBF0FD]/75'
                            : 'border-[#D9D9D2] bg-[#FFFFFF] hover:border-[#BFC0B8]'
                        }`}
                      >
                        <div className="flex items-center justify-between tabular-nums">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#202A35]">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                            {p.rank === 1 ? 'Primary #1' : `Alt #${p.rank}`}
                          </span>
                          <span className="font-mono font-semibold text-[#315BEA]">
                            Cost {p.totalCost}
                            {p.rank > 1 ? ` (+${delta})` : ''}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-[#68717D]">
                          {p.path.map(nodeLabel).join(' → ')}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </aside>
      )}
      </div>
    </div>
  );
};
