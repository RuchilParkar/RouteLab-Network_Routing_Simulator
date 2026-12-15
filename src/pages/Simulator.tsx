import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FastForward,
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

const ROUTE_COLORS = ['#4F46E5', '#16A34A', '#D97706', '#667085', '#4338CA'];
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
    <div className="relative h-[calc(100vh-48px)] w-full overflow-hidden bg-[#F5F6F8]">
      {/* A. Network Visualization Centerpiece */}
      <div
        className={`h-full w-full ${panelOpen ? 'pb-[40vh] md:pb-0 md:pr-[352px]' : ''}`}
      >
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
      </div>

      {/* B / C / D. Floating White Control & Playback Toolbar */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-1.5 shadow-sm">
          {/* Mode Switcher */}
          <div className="flex items-center rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-0.5">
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
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                  mode === tab.id
                    ? 'bg-[#FFFFFF] text-[#4F46E5]'
                    : 'text-[#667085] hover:text-[#252B36]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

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
                className="h-7 max-w-[125px] rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-2 text-xs text-[#252B36]"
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
                className="h-7 max-w-[125px] rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-2 text-xs text-[#252B36]"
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
                className="h-7 max-w-[140px] rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-2 text-xs text-[#252B36]"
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
                  className="h-7 rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-2 text-xs text-[#252B36]"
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
                    className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-[#4F46E5] px-2.5 text-xs font-medium text-white transition-all duration-150 hover:bg-[#4338CA] active:scale-[0.98]"
                  >
                    <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Run</span>
                  </button>
                ) : player.isPlaying ? (
                  <button
                    onClick={player.pause}
                    className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#D97706] bg-[#FFFBEB] px-2.5 text-xs font-medium text-[#B45309] transition-colors"
                  >
                    <Pause className="h-3.5 w-3.5 text-[#D97706]" strokeWidth={1.5} />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    onClick={player.resume}
                    disabled={player.isCompleted}
                    className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-[#4F46E5] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#4338CA] disabled:opacity-45"
                  >
                    <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Resume</span>
                  </button>
                )}

                <button
                  onClick={player.stepBackward}
                  disabled={!player.result || player.stepIndex === 0}
                  aria-label="Step back"
                  title="Step back"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#D1D5DB] bg-[#FFFFFF] text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36] disabled:opacity-45"
                >
                  <SkipBack className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
                <button
                  onClick={player.stepForward}
                  disabled={player.isCompleted && !!player.result}
                  aria-label="Step forward"
                  title="Step forward"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#D1D5DB] bg-[#FFFFFF] text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36] disabled:opacity-45"
                >
                  <SkipForward className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
                <button
                  onClick={() => {
                    player.reset();
                    setPacketRecoveryNote(null);
                  }}
                  aria-label="Reset simulation"
                  title="Reset"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E5E7EB] bg-[#F5F6F8] text-[#667085] transition-colors hover:bg-[#E5E7EB]/60 hover:text-[#252B36]"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>

                <div
                  className="flex h-7 items-center gap-1 rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-1.5"
                  title="Animation speed (Slow / Normal / Fast / Instant)"
                >
                  <FastForward
                    className="h-3.5 w-3.5 text-[#667085]"
                    strokeWidth={1.5}
                  />
                  <select
                    aria-label="Playback speed"
                    value={player.speedMs}
                    onChange={(e) => player.setSpeedMs(Number(e.target.value))}
                    className="bg-transparent text-xs tabular-nums text-[#252B36] focus:outline-none"
                  >
                    <option value={1200} className="bg-[#FFFFFF] text-[#252B36]">Slow</option>
                    <option value={650} className="bg-[#FFFFFF] text-[#252B36]">Normal</option>
                    <option value={220} className="bg-[#FFFFFF] text-[#252B36]">Fast</option>
                    <option value={0} className="bg-[#FFFFFF] text-[#252B36]">Instant</option>
                  </select>
                </div>

                <button
                  onClick={() => {
                    setInspectorTab('packet');
                    setPanelOpen(true);
                    player.startPacketJourney();
                  }}
                  className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#4F46E5]/25 bg-[#EEF2FF] px-2.5 text-xs font-medium text-[#4338CA] transition-colors hover:bg-[#4F46E5] hover:text-white"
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
              <div className="inline-flex h-7 items-center overflow-hidden rounded-md border border-[#D1D5DB] bg-[#FFFFFF]">
                <span
                  className="flex items-center pl-2 text-[#667085]"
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
                  className="h-full bg-transparent px-1.5 text-xs text-[#252B36] focus:outline-none"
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
                  className="inline-flex h-full items-center border-l border-[#E5E7EB] bg-[#EEF2FF] px-2.5 text-xs font-medium text-[#4F46E5] transition-colors hover:bg-[#4F46E5] hover:text-white"
                >
                  + Add {getDeviceTypeOption(newDeviceType).label}
                </button>
              </div>

              <select
                aria-label="Connect from node"
                value={connectSrc}
                onChange={(e) => setConnectSrc(e.target.value)}
                className="h-7 max-w-[105px] rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-1.5 text-xs text-[#252B36]"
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
                className="h-7 max-w-[105px] rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-1.5 text-xs text-[#252B36]"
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
                className="h-7 w-12 rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-1.5 font-mono text-xs tabular-nums text-[#252B36]"
              />
              <button
                onClick={() => handleConnect(connectSrc, connectDst, connectWeight)}
                className="h-7 rounded-md bg-[#4F46E5] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#4338CA]"
              >
                Connect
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
                className="h-7 rounded-md border border-[#D1D5DB] bg-[#F5F6F8] px-2 text-xs text-[#667085] transition-colors hover:bg-[#E5E7EB]/70 hover:text-[#252B36]"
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
                className="h-7 rounded-md border border-[#DC2626]/30 bg-[#FEF2F2] px-2.5 text-xs font-medium text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] disabled:opacity-45"
              >
                Fail destination
              </button>
              <button
                onClick={recoverAllComponents}
                disabled={!hasFailures}
                className="h-7 rounded-md bg-[#4F46E5] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#4338CA] disabled:opacity-45"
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
                className="h-7 rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-2 text-xs tabular-nums text-[#252B36]"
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
                className="h-7 rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 text-xs text-[#252B36] transition-colors hover:bg-[#F5F6F8] disabled:opacity-45"
              >
                Fail #1 & switch
              </button>
              <button
                onClick={() => {
                  recoverAllComponents();
                  setSwitchNote(null);
                }}
                className="h-7 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 text-xs text-[#667085] transition-colors hover:text-[#252B36]"
              >
                Restore
              </button>
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {/* History, Fit, Weights, Export, Shortcuts Utility Strip */}
          <div className="flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-1 shadow-sm">
            <button
              onClick={handleUndo}
              disabled={!canUndo}
              aria-label="Undo graph change"
              title="Undo (Ctrl+Z)"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36] disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
            <button
              onClick={handleRedo}
              disabled={!canRedo}
              aria-label="Redo graph change"
              title="Redo (Ctrl+Y)"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36] disabled:opacity-40"
            >
              <Redo2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
            <span className="h-4 w-px bg-[#E5E7EB]" />
            <button
              onClick={handleFitView}
              aria-label="Fit graph to screen"
              title="Fit graph to screen (F)"
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36]"
            >
              <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Fit</span>
            </button>
            <button
              onClick={toggleShowEdgeWeights}
              aria-label="Toggle edge weights"
              aria-pressed={showEdgeWeights}
              title={showEdgeWeights ? 'Hide edge weight labels' : 'Show edge weight labels'}
              className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs transition-colors ${
                showEdgeWeights
                  ? 'bg-[#EEF2FF] font-medium text-[#4F46E5]'
                  : 'text-[#667085] hover:bg-[#F5F6F8] hover:text-[#252B36]'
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
              className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs transition-colors ${
                healthCheckActive
                  ? 'bg-[#EEF2FF] font-medium text-[#4F46E5]'
                  : 'text-[#667085] hover:bg-[#F5F6F8] hover:text-[#252B36]'
              }`}
            >
              <HeartPulse className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Health Check</span>
            </button>
            <button
              onClick={handleExportPng}
              aria-label="Export PNG"
              title="Export topology canvas as PNG"
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36]"
            >
              <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span className="hidden xl:inline">PNG</span>
            </button>
            <button
              onClick={handleExportJson}
              aria-label="Export JSON"
              title="Export topology as JSON"
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36]"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span className="hidden xl:inline">JSON</span>
            </button>
            <button
              onClick={() => importInputRef.current?.click()}
              disabled={isImporting}
              aria-label="Import JSON topology"
              title="Import topology from JSON file"
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36] disabled:opacity-50"
            >
              {isImporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4F46E5]" strokeWidth={1.5} />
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
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                shortcutsOpen
                  ? 'bg-[#EEF2FF] text-[#4F46E5]'
                  : 'text-[#667085] hover:bg-[#F5F6F8] hover:text-[#252B36]'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>

          <button
            onClick={() => setPanelOpen((p) => !p)}
            className="shrink-0 whitespace-nowrap rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#667085] shadow-sm transition-colors hover:border-[#D1D5DB] hover:text-[#252B36]"
          >
            {panelOpen ? 'Hide details' : 'Show details'}
          </button>
        </div>
      </div>

      {/* Keyboard Shortcuts Reference Popover */}
      {shortcutsOpen && (
        <div
          role="dialog"
          aria-label="Keyboard shortcuts"
          className="rl-animate-in absolute right-3 top-14 z-30 w-72 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-3.5 text-xs shadow-sm"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#E5E7EB] pb-2">
            <span className="font-semibold text-[#252B36]">Keyboard shortcuts</span>
            <button
              onClick={() => setShortcutsOpen(false)}
              className="text-[#667085] hover:text-[#252B36]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
          <div className="space-y-1.5 text-xs text-[#667085]">
            <div className="flex justify-between"><span>Run / Pause / Resume</span><kbd className="rounded bg-[#F5F6F8] px-1.5 py-0.5 text-[11px] text-[#252B36]">Space</kbd></div>
            <div className="flex justify-between"><span>Step back / forward</span><kbd className="rounded bg-[#F5F6F8] px-1.5 py-0.5 text-[11px] text-[#252B36]">← / →</kbd></div>
            <div className="flex justify-between"><span>Send packet</span><kbd className="rounded bg-[#F5F6F8] px-1.5 py-0.5 text-[11px] text-[#252B36]">P</kbd></div>
            <div className="flex justify-between"><span>Reset simulation</span><kbd className="rounded bg-[#F5F6F8] px-1.5 py-0.5 text-[11px] text-[#252B36]">R</kbd></div>
            <div className="flex justify-between"><span>Fit graph to screen</span><kbd className="rounded bg-[#F5F6F8] px-1.5 py-0.5 text-[11px] text-[#252B36]">F</kbd></div>
            <div className="flex justify-between"><span>Undo / Redo</span><kbd className="rounded bg-[#F5F6F8] px-1.5 py-0.5 text-[11px] text-[#252B36]">Ctrl+Z / Y</kbd></div>
            <div className="flex justify-between"><span>Delete selected (Edit)</span><kbd className="rounded bg-[#F5F6F8] px-1.5 py-0.5 text-[11px] text-[#252B36]">Del</kbd></div>
            <div className="flex justify-between"><span>Switch mode</span><kbd className="rounded bg-[#F5F6F8] px-1.5 py-0.5 text-[11px] text-[#252B36]">1 – 4</kbd></div>
          </div>
        </div>
      )}

      {/* Bottom-left Legend (Desktop) */}
      <div className="pointer-events-none absolute bottom-3 left-14 z-10 hidden md:flex items-center gap-3 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-1.5 text-[11px] text-[#667085] shadow-sm">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#D97706]" /> Current
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#4F46E5]/55" /> Candidate
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#16A34A]" /> Visited
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#4F46E5]" /> Path
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#DC2626]" /> Down
        </span>
      </div>

      {/* E. Results, Timeline & Inspector Panel */}
      {panelOpen && (
        <aside
          aria-label="Simulation details panel"
          className="absolute bottom-2 inset-x-2 max-h-[40vh] z-20 flex flex-col overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-sm md:inset-x-auto md:bottom-3 md:right-3 md:top-16 md:max-h-none md:w-[340px]"
        >
          <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#F5F6F8] px-3.5 py-2.5">
            <div className="min-w-0">
              <span className="text-xs font-semibold text-[#252B36]">
                {mode === 'simulate'
                  ? `${algoMod.shortName} · Telemetry`
                  : mode === 'edit'
                    ? 'Topology Properties'
                    : mode === 'fail'
                      ? 'Network Failure Simulation'
                      : `Alternative Paths (${altPaths.length})`}
              </span>
              {mode === 'simulate' && (
                <div
                  className="truncate font-mono text-[10.5px] text-[#667085]"
                  title={`Time: ${algoMod.timeComplexity} · Space: ${algoMod.spaceComplexity}`}
                >
                  Time {algoMod.timeComplexity} · Space {algoMod.spaceComplexity}
                </div>
              )}
            </div>
            <button
              onClick={() => setPanelOpen(false)}
              aria-label="Close details panel"
              className="text-[#667085] transition-colors hover:text-[#252B36]"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
            {/* NETWORK CONNECTIVITY SCORE & HEALTH CHECK REPORT */}
            {healthReport ? (
              <section
                aria-label="Network health report"
                className="rl-animate-in space-y-2.5 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        healthReport.connectivityStatus === 'healthy'
                          ? 'bg-[#16A34A]'
                          : healthReport.connectivityStatus === 'warning'
                            ? 'bg-[#D97706]'
                            : 'bg-[#DC2626]'
                      }`}
                    />
                    <span className="font-semibold text-[#252B36]">
                      Network Health Check
                    </span>
                  </div>
                  <button
                    onClick={() => setHealthCheckActive(false)}
                    className="text-[11px] font-medium text-[#4F46E5] hover:underline"
                  >
                    Clear highlights
                  </button>
                </div>

                <div
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                    healthReport.connectivityStatus === 'healthy'
                      ? 'border-[#16A34A]/25 bg-[#F0FDF4] text-[#15803D]'
                      : healthReport.connectivityStatus === 'warning'
                        ? 'border-[#D97706]/30 bg-[#FFFBEB] text-[#B45309]'
                        : 'border-[#DC2626]/25 bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {healthReport.statusLabel}
                </div>

                <div
                  aria-label="Network connectivity score"
                  className="space-y-1.5 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 py-2 tabular-nums"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#252B36]">
                      Network Connectivity Score
                    </span>
                    <span
                      className={`font-mono text-xs font-semibold ${
                        healthReport.connectivityScore === null
                          ? 'text-[#667085]'
                          : healthReport.connectivityScore === 100
                            ? 'text-[#15803D]'
                            : healthReport.connectivityScore === 0
                              ? 'text-[#B91C1C]'
                              : 'text-[#B45309]'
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
                    className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]"
                  >
                    <div
                      className="h-full rounded-full bg-[#4F46E5] transition-all duration-200"
                      style={{ width: `${healthReport.connectivityScore ?? 0}%` }}
                    />
                  </div>
                  {healthReport.hasDirectedEdges && (
                    <div className="text-[10.5px] text-[#667085]">
                      Weakly connected pair reachability across active links.
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 tabular-nums">
                  <div className="rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 py-1.5">
                    <div className="text-[11px] text-[#667085]">Reachable pairs</div>
                    <div className="mt-0.5 text-sm font-semibold text-[#252B36]">
                      {healthReport.reachablePairs}
                    </div>
                  </div>
                  <div className="rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 py-1.5">
                    <div className="text-[11px] text-[#667085]">Total possible pairs</div>
                    <div className="mt-0.5 text-sm font-semibold text-[#252B36]">
                      {healthReport.totalPossiblePairs}
                    </div>
                  </div>
                  <div className="rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 py-1.5">
                    <div className="text-[11px] text-[#667085]">Connected components</div>
                    <div className="mt-0.5 text-sm font-semibold text-[#252B36]">
                      {healthReport.componentCount}
                    </div>
                  </div>
                  <div className="rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 py-1.5">
                    <div className="text-[11px] text-[#667085]">Isolated nodes</div>
                    <div
                      className={`mt-0.5 text-sm font-semibold ${
                        healthReport.isolatedNodeIds.length > 0
                          ? 'text-[#B45309]'
                          : 'text-[#252B36]'
                      }`}
                    >
                      {healthReport.isolatedNodeIds.length}
                    </div>
                  </div>
                  <div className="rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 py-1.5">
                    <div className="text-[11px] text-[#667085]">Total nodes</div>
                    <div className="mt-0.5 text-sm font-semibold text-[#252B36]">
                      {healthReport.totalNodes}
                    </div>
                  </div>
                  <div className="rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 py-1.5">
                    <div className="text-[11px] text-[#667085]">Total connections</div>
                    <div className="mt-0.5 text-sm font-semibold text-[#252B36]">
                      {healthReport.totalConnections}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 py-1.5">
                  <span className="text-[#667085]">Source → Dest</span>
                  <span
                    className={`text-right font-medium ${
                      healthReport.endpointsReachable === true
                        ? 'text-[#15803D]'
                        : healthReport.endpointsReachable === false
                          ? 'text-[#B91C1C]'
                          : 'text-[#667085]'
                    }`}
                  >
                    {healthReport.endpointMessage}
                  </span>
                </div>

                {healthReport.suggestions.length > 0 && (
                  <div className="space-y-1 border-t border-[#E5E7EB] pt-2">
                    <div className="text-[11px] font-medium text-[#252B36]">
                      Suggestions
                    </div>
                    <ul className="list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-[#667085]">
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
                className="space-y-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] p-2.5 tabular-nums"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        liveHealthReport.connectivityScore === null
                          ? 'bg-[#94A3B8]'
                          : liveHealthReport.connectivityScore === 100
                            ? 'bg-[#16A34A]'
                            : liveHealthReport.connectivityScore === 0
                              ? 'bg-[#DC2626]'
                              : 'bg-[#D97706]'
                      }`}
                    />
                    <span className="font-semibold text-[#252B36]">
                      Network Connectivity Score
                    </span>
                  </div>
                  <span
                    className={`font-mono text-xs font-semibold ${
                      liveHealthReport.connectivityScore === null
                        ? 'text-[#667085]'
                        : liveHealthReport.connectivityScore === 100
                          ? 'text-[#15803D]'
                          : liveHealthReport.connectivityScore === 0
                            ? 'text-[#B91C1C]'
                            : 'text-[#B45309]'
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
                  className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]"
                >
                  <div
                    className="h-full rounded-full bg-[#4F46E5] transition-all duration-200"
                    style={{ width: `${liveHealthReport.connectivityScore ?? 0}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="flex items-center justify-between rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 py-1">
                    <span className="text-[#667085]">Reachable pairs</span>
                    <span className="font-mono font-semibold text-[#252B36]">
                      {liveHealthReport.reachablePairs}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 py-1">
                    <span className="text-[#667085]">Total possible pairs</span>
                    <span className="font-mono font-semibold text-[#252B36]">
                      {liveHealthReport.totalPossiblePairs}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 py-1">
                    <span className="text-[#667085]">Connected components</span>
                    <span className="font-mono font-semibold text-[#252B36]">
                      {liveHealthReport.componentCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 py-1">
                    <span className="text-[#667085]">Isolated nodes</span>
                    <span
                      className={`font-mono font-semibold ${
                        liveHealthReport.isolatedNodeIds.length > 0
                          ? 'text-[#B45309]'
                          : 'text-[#252B36]'
                      }`}
                    >
                      {liveHealthReport.isolatedNodeIds.length}
                    </span>
                  </div>
                </div>

                {liveHealthReport.hasDirectedEdges && (
                  <div className="text-[10.5px] text-[#667085]">
                    Weakly connected pair reachability across active links.
                  </div>
                )}
              </section>
            )}

            {/* SIMULATE PANEL */}
            {mode === 'simulate' && (
              <>
                {packetRecoveryNote && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#D97706]/30 bg-[#FFFBEB] px-3 py-2 text-[#252B36]">
                    <span>{packetRecoveryNote}</span>
                    <button
                      onClick={() => {
                        recoverAllComponents();
                        setPacketRecoveryNote(null);
                        player.reset();
                      }}
                      className="shrink-0 font-medium text-[#B45309] underline"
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
                      <div className="space-y-2 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-3">
                        <div className="flex items-start justify-between gap-3">
                          <span className="shrink-0 font-medium text-[#667085]">Result</span>
                          {player.result.status === 'found' ? (
                            <div className="flex flex-col items-end gap-0.5">
                              <span className="inline-flex items-center gap-1 font-mono font-medium tabular-nums text-[#15803D]">
                                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                                Cost {player.result.totalCost} · {player.result.hopCount} hops
                              </span>
                              {resultVerification && (
                                <span
                                  title={resultVerification.reason ?? 'Independently checked against path & cost constraints'}
                                  className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                    resultVerification.valid
                                      ? 'text-[#15803D]'
                                      : 'text-[#B91C1C]'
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
                                  ? 'text-[#B45309]'
                                  : 'text-[#B91C1C]'
                              }`}
                            >
                              {meta.label}
                              {meta.detail ? `: ${meta.detail}` : ''}
                            </span>
                          )}
                        </div>

                        {/* Interactive Step Timeline Bar */}
                        {player.totalSteps > 1 && (
                          <div className="space-y-1.5 border-t border-[#E5E7EB] pt-2">
                            <div className="flex items-center justify-between text-[11px] tabular-nums text-[#667085]">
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
                              className="h-1.5 w-full cursor-pointer accent-[#4F46E5]"
                            />
                          </div>
                        )}

                        {player.currentStep && (
                          <div className="border-t border-[#E5E7EB] pt-2 leading-relaxed text-[#252B36]">
                            <span className="mr-1.5 font-mono font-medium text-[#4F46E5]">
                              [{player.stepIndex + 1}/{player.totalSteps}]
                            </span>
                            {player.currentStep.description}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                <div className="flex border-b border-[#E5E7EB]">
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
                          ? 'border-b-2 border-[#4F46E5] font-medium text-[#4F46E5]'
                          : 'text-[#667085] hover:text-[#252B36]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {inspectorTab === 'trace' && (
                  <div className="space-y-3">
                    <pre className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-2.5 font-mono text-[10.5px] leading-5">
                      {algoMod.pseudocode.map((line, idx) => {
                        const active =
                          player.currentStep?.pseudocodeLine === idx + 1;
                        return (
                          <div
                            key={idx}
                            className={`rounded px-1 transition-colors ${
                              active
                                ? 'border-l-2 border-[#4F46E5] bg-[#EEF2FF] font-medium text-[#252B36]'
                                : 'text-[#667085]'
                            }`}
                          >
                            <span className="mr-2 inline-block w-4 select-none text-[#667085]/70">
                              {idx + 1}
                            </span>
                            {line || ' '}
                          </div>
                        );
                      })}
                    </pre>

                    <div className="space-y-1.5">
                      {player.result && player.result.executionSteps.length > 0 ? (
                        player.result.executionSteps
                          .slice(0, player.stepIndex + 1)
                          .map((step) => (
                            <button
                              key={step.stepIndex}
                              onClick={() => player.jumpToStep(step.stepIndex)}
                              className={`block w-full rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                                step.stepIndex === player.stepIndex
                                  ? 'border-[#4F46E5]/40 bg-[#EEF2FF] text-[#252B36]'
                                  : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#667085] hover:border-[#D1D5DB] hover:text-[#252B36]'
                              }`}
                            >
                              <span className="mr-1.5 font-mono font-medium text-[#4F46E5]">
                                #{step.stepIndex + 1}
                              </span>
                              {step.description}
                            </button>
                          ))
                      ) : (
                        <div className="text-[#667085]">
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
                          <tr className="border-b border-[#E5E7EB] text-[11px] font-medium text-[#667085]">
                            <th className="py-1.5">Node</th>
                            <th className="py-1.5">
                              {selectedAlgorithm === 'bfs' ? 'Hops' : 'Dist'}
                            </th>
                            <th className="py-1.5">Prev</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5E7EB]">
                          {Object.entries(player.currentStep.distances).map(
                            ([id, dist]) => (
                              <tr key={id}>
                                <td className="py-1.5 text-[#252B36]">
                                  {nodeLabel(id)}
                                </td>
                                <td className="py-1.5 font-mono font-medium text-[#4F46E5]">
                                  {Number.isFinite(dist) ? dist : '∞'}
                                </td>
                                <td className="py-1.5 text-[#667085]">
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
                      <div className="text-[#667085]">
                        Run the simulation to inspect the routing table.
                      </div>
                    )}

                    {player.currentStep?.matrixSnapshot &&
                      player.currentStep.matrixNodeOrder && (
                        <div className="overflow-x-auto border-t border-[#E5E7EB] pt-2.5">
                          <div className="mb-1 text-[11px] font-medium text-[#667085]">
                            All-pairs distance matrix
                          </div>
                          <table className="w-full text-center font-mono text-[11px] tabular-nums">
                            <thead>
                              <tr className="border-b border-[#E5E7EB] text-[#667085]">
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
                                    className="border-b border-[#E5E7EB]"
                                  >
                                    <td className="p-1 text-[#667085]">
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
                                            ? 'text-[#DC2626]'
                                            : Number.isFinite(val)
                                              ? 'text-[#4F46E5]'
                                              : 'text-[#667085]/70'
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
                        className="h-8 flex-1 rounded-lg bg-[#4F46E5] font-medium text-white transition-all duration-150 hover:bg-[#4338CA] active:scale-[0.98]"
                      >
                        Send packet
                      </button>
                      {player.result?.status === 'found' &&
                        player.result.path.length > 1 && (
                          <button
                            onClick={handleSimulateMidJourneyFailure}
                            className="h-8 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 text-[#252B36] transition-colors hover:bg-[#F5F6F8]"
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
                                  className={`rounded-md border px-1.5 py-0.5 ${
                                    here
                                      ? 'border-[#4F46E5] bg-[#4F46E5] font-medium text-white'
                                      : passed
                                        ? 'border-[#16A34A]/30 bg-[#F0FDF4] text-[#15803D]'
                                        : 'border-[#E5E7EB] bg-[#F5F6F8] text-[#667085]'
                                  }`}
                                >
                                  {nodeLabel(nodeId)}
                                </span>
                                {idx < player.result!.path.length - 1 && (
                                  <span className="text-[#667085]">→</span>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </div>
                        <div className="space-y-1.5 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-3 tabular-nums">
                          <div className="flex justify-between">
                            <span className="text-[#667085]">
                              Current hop
                            </span>
                            <span className="font-mono text-[#252B36]">
                              {player.packetHopIndex !== null
                                ? `${nodeLabel(player.packetNodeId)} (${player.packetHopIndex}/${player.result.hopCount})`
                                : 'Ready'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#667085]">
                              Cost so far
                            </span>
                            <span className="font-mono font-medium text-[#4F46E5]">
                              {player.packetHopIndex !== null
                                ? `${packetAccumulatedCost} / ${player.result.totalCost}`
                                : player.result.totalCost}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#667085]">Status</span>
                            <span className="font-medium text-[#15803D]">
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
                      <div className="text-[#667085]">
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
                  <div className="rl-animate-in rounded-lg border border-[#4F46E5]/25 bg-[#EEF2FF] px-3 py-1.5 text-[#4338CA]">
                    {editFeedback}
                  </div>
                )}

                <div className="space-y-2 border-b border-[#E5E7EB] pb-3">
                  <div className="flex gap-1.5">
                    <select
                      aria-label="Saved topology"
                      value={activeTopologyId}
                      onChange={(e) => {
                        selectTopology(e.target.value);
                        setSelectedNodeId(null);
                        setSelectedEdgeId(null);
                      }}
                      className="h-8 min-w-0 flex-1 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2 text-[#252B36]"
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
                        className="h-8 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-2.5 text-[#B91C1C]"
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
                      className="h-8 min-w-0 flex-1 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 text-[#252B36] placeholder-[#667085]"
                    />
                    <button
                      type="submit"
                      className="h-8 rounded-lg border border-[#D1D5DB] bg-[#F5F6F8] px-2.5 text-[#252B36] transition-colors hover:bg-[#E5E7EB]/60"
                    >
                      Save
                    </button>
                  </form>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={handleExportPng}
                      className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-2 text-[11px] text-[#252B36] transition-colors hover:bg-[#F5F6F8]"
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-[#667085]" strokeWidth={1.5} />
                      <span>Export PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-2 text-[11px] text-[#252B36] transition-colors hover:bg-[#F5F6F8]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#667085]" strokeWidth={1.5} />
                      <span>Export JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => importInputRef.current?.click()}
                      disabled={isImporting}
                      className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-2 text-[11px] text-[#252B36] transition-colors hover:bg-[#F5F6F8] disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#667085]" strokeWidth={1.5} />
                      <span>{isImporting ? 'Importing...' : 'Import JSON'}</span>
                    </button>
                  </div>

                  {topoValidation.warnings.length > 0 && (
                    <div className="rounded-lg border border-[#D97706]/30 bg-[#FFFBEB] px-2.5 py-1.5 text-[11px] text-[#B45309]">
                      {topoValidation.warnings[0]}
                    </div>
                  )}
                </div>

                {selectedNode ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#252B36]">
                        Node Properties
                      </span>
                      <span className="rounded border border-[#E5E7EB] bg-[#F5F6F8] px-1.5 py-0.5 font-mono text-[10.5px] text-[#667085]">
                        {selectedNode.id}
                      </span>
                    </div>
                    <div>
                      <label htmlFor="edit-node-name" className="mb-1 block text-[11px] text-[#667085]">
                        Name
                      </label>
                      <input
                        id="edit-node-name"
                        type="text"
                        value={selectedNode.label}
                        onChange={(e) =>
                          updateNode(selectedNode.id, { label: e.target.value })
                        }
                        className="h-8 w-full rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 text-[#252B36]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="edit-node-type" className="mb-1 block text-[11px] text-[#667085]">
                          Device Type
                        </label>
                        <div className="flex h-8 items-center rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2">
                          {(() => {
                            const CurrentIcon = getDeviceTypeOption(selectedNode.type).icon;
                            return (
                              <CurrentIcon
                                className="mr-1.5 h-3.5 w-3.5 shrink-0 text-[#4F46E5]"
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
                            className="h-full min-w-0 flex-1 bg-transparent text-[#252B36] focus:outline-none"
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
                        <label htmlFor="edit-node-status" className="mb-1 block text-[11px] text-[#667085]">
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
                          className="h-8 w-full rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2 text-[#252B36]"
                        >
                          <option value="active">Active</option>
                          <option value="failed">Failed</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="edit-node-ip" className="mb-1 block text-[11px] text-[#667085]">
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
                        className="h-8 w-full rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 font-mono text-[#252B36]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => {
                          setSourceNodeId(selectedNode.id);
                          player.reset();
                          setPacketRecoveryNote(null);
                        }}
                        className="h-8 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36]"
                      >
                        Set source
                      </button>
                      <button
                        onClick={() => {
                          setDestinationNodeId(selectedNode.id);
                          player.reset();
                          setPacketRecoveryNote(null);
                        }}
                        className="h-8 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36]"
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
                      className="h-8 w-full rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] text-[#B91C1C]"
                    >
                      Delete node
                    </button>
                  </div>
                ) : selectedEdge ? (
                  <div className="space-y-2.5">
                    <div className="font-semibold text-[#252B36]">
                      {nodeLabel(selectedEdge.source)}{' '}
                      {selectedEdge.directed ? '→' : '↔'}{' '}
                      {nodeLabel(selectedEdge.target)}
                    </div>
                    <div>
                      <label htmlFor="edit-edge-weight" className="mb-1 block text-[11px] text-[#667085]">
                        Weight
                      </label>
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
                        className="h-8 w-full rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 font-mono tabular-nums text-[#252B36]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="edit-edge-latency" className="mb-1 block text-[11px] text-[#667085]">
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
                          className="h-8 w-full rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 font-mono tabular-nums text-[#252B36]"
                        />
                      </div>
                      <div>
                        <label htmlFor="edit-edge-bandwidth" className="mb-1 block text-[11px] text-[#667085]">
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
                          className="h-8 w-full rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 font-mono tabular-nums text-[#252B36]"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="edit-edge-status" className="mb-1 block text-[11px] text-[#667085]">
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
                        className="h-8 w-full rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-2 text-[#252B36]"
                      >
                        <option value="active">Active</option>
                        <option value="disabled">Disabled</option>
                        <option value="failed">Failed</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-[#667085]">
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
                      className="h-8 w-full rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] text-[#B91C1C]"
                    >
                      Delete link
                    </button>
                  </div>
                ) : (
                  <div className="leading-relaxed text-[#667085]">
                    Click any node or edge to edit its properties, or drag handles between nodes to add a link.
                  </div>
                )}
              </div>
            )}

            {/* FAILURES PANEL */}
            {mode === 'fail' && (
              <div className="space-y-3">
                <div className="space-y-1.5 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-3 tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#667085]">Status</span>
                    {failureCurrentResult.status === 'found' ? (
                      disruptionReasons.length > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[#B45309]">
                          <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" strokeWidth={1.5} /> Rerouted
                        </span>
                      ) : (
                        <span className="font-medium text-[#15803D]">Primary intact</span>
                      )
                    ) : (
                      <span className="font-medium text-[#B91C1C]">No route</span>
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-[#667085]">
                    Original:{' '}
                    {baselineResult.status === 'found'
                      ? `${baselineResult.path.map(nodeLabel).join(' → ')} (${baselineResult.totalCost})`
                      : '—'}
                  </div>
                  <div className="font-mono text-[11px] text-[#252B36]">
                    Current:{' '}
                    {failureCurrentResult.status === 'found'
                      ? `${failureCurrentResult.path.map(nodeLabel).join(' → ')} (${failureCurrentResult.totalCost})`
                      : 'Unreachable'}
                  </div>
                  {failureCostDiff !== null && failureCostDiff !== 0 && (
                    <div className="font-mono text-[11px] font-medium text-[#B45309]">
                      Cost change: {failureCostDiff > 0 ? `+${failureCostDiff}` : failureCostDiff}
                    </div>
                  )}
                </div>

                {disruptionReasons.length > 0 && (
                  <div className="rounded-lg border border-[#D97706]/30 bg-[#FFFBEB] p-3 text-[#252B36]">
                    <div className="font-semibold text-[#B45309]">
                      Primary Path Impact
                    </div>
                    <ul className="mt-1 list-disc pl-4 text-[#667085]">
                      {disruptionReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <div className="mb-1.5 font-medium text-[#667085]">
                    Nodes ({failedNodes.length} down)
                  </div>
                  <div className="space-y-1">
                    {nodes.map((n) => {
                      const down = n.status === 'failed';
                      return (
                        <div
                          key={n.id}
                          className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-1.5"
                        >
                          <span className={down ? 'text-[#B91C1C] line-through' : 'text-[#252B36]'}>
                            {n.label}
                          </span>
                          <button
                            onClick={() =>
                              setNodeStatus(n.id, down ? 'active' : 'failed')
                            }
                            className="text-xs font-medium text-[#4F46E5] hover:underline"
                          >
                            {down ? 'Recover' : 'Fail'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 font-medium text-[#667085]">
                    Links ({failedEdges.length} down)
                  </div>
                  <div className="space-y-1">
                    {edges.map((e) => {
                      const down = e.status === 'failed';
                      return (
                        <div
                          key={e.id}
                          className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-1.5"
                        >
                          <span className={down ? 'text-[#B91C1C] line-through' : 'text-[#252B36]'}>
                            {nodeLabel(e.source)} ↔ {nodeLabel(e.target)} ({e.weight})
                          </span>
                          <button
                            onClick={() =>
                              setEdgeStatus(e.id, down ? 'active' : 'failed')
                            }
                            className="text-xs font-medium text-[#4F46E5] hover:underline"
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
                  <div className="rounded-lg border border-[#D97706]/30 bg-[#FFFBEB] p-2.5 text-[#B45309]">
                    {switchNote}
                  </div>
                )}
                <div className="text-[#667085]">
                  Ranked loopless routes via Yen’s algorithm
                </div>
                {altPaths.length === 0 ? (
                  <div className="text-[#B91C1C]">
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
                        className={`w-full rounded-lg border p-3 text-left transition-colors duration-150 ${
                          selected
                            ? 'border-[#4F46E5] bg-[#EEF2FF]/65'
                            : 'border-[#E5E7EB] bg-[#FFFFFF] hover:border-[#D1D5DB]'
                        }`}
                      >
                        <div className="flex items-center justify-between tabular-nums">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#252B36]">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                            {p.rank === 1 ? 'Primary #1' : `Alt #${p.rank}`}
                          </span>
                          <span className="font-mono font-medium text-[#4F46E5]">
                            Cost {p.totalCost}
                            {p.rank > 1 ? ` (+${delta})` : ''}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-[#667085]">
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
  );
};
