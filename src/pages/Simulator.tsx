import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FastForward,
  Monitor,
  Network,
  Pause,
  Play,
  RotateCcw,
  Send,
  Server,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import {
  findKShortestPaths,
  runAlgorithm,
  type AStarHeuristic,
} from '../algorithms';
import { NetworkCanvas } from '../components/network/NetworkCanvas';
import { ALGORITHM_LIST, ALGORITHM_MODULES } from '../data/algorithmModules';
import { useSimulationPlayer } from '../hooks/useSimulationPlayer';
import { useRouteLabStore } from '../store/useRouteLabStore';
import { getResultStatusMeta } from '../utils/resultStatus';
import type {
  AlgorithmId,
  EdgeStatus,
  NodeStatus,
  NodeType,
} from '../types/network';

type SimulatorMode = 'simulate' | 'edit' | 'fail' | 'alternatives';

const ROUTE_COLORS = ['#64A6E8', '#39B8A5', '#E7AC59', '#65BB91', '#A5B1BE'];

export const Simulator: React.FC = () => {
  const topologies = useRouteLabStore((s) => s.topologies);
  const activeTopologyId = useRouteLabStore((s) => s.activeTopologyId);
  const selectTopology = useRouteLabStore((s) => s.selectTopology);
  const createTopology = useRouteLabStore((s) => s.createTopology);
  const deleteTopology = useRouteLabStore((s) => s.deleteTopology);
  const resetToSampleTopology = useRouteLabStore((s) => s.resetToSampleTopology);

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
  const setSourceNodeId = useRouteLabStore((s) => s.setSourceNodeId);
  const setDestinationNodeId = useRouteLabStore((s) => s.setDestinationNodeId);
  const setSelectedAlgorithm = useRouteLabStore((s) => s.setSelectedAlgorithm);

  const topo =
    topologies.find((t) => t.id === activeTopologyId) ?? topologies[0];
  const nodes = topo.nodes;
  const edges = topo.edges;

  const [mode, setMode] = useState<SimulatorMode>('simulate');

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
    sourceId: sourceNodeId,
    destinationId: destinationNodeId,
    algorithm: selectedAlgorithm,
    aStarHeuristic,
  });

  const prevTopoIdRef = useRef(activeTopologyId);
  useEffect(() => {
    if (prevTopoIdRef.current !== activeTopologyId) {
      prevTopoIdRef.current = activeTopologyId;
      player.reset();
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setPacketRecoveryNote(null);
      setSwitchNote(null);
      setConnectSrc('');
      setConnectDst('');
    }
  }, [activeTopologyId, player]);

  const algoMod = ALGORITHM_MODULES[selectedAlgorithm];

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
      sourceNodeId,
      destinationNodeId
    );
  }, [nodes, edges, sourceNodeId, destinationNodeId]);

  const failureCurrentResult = useMemo(
    () =>
      runAlgorithm('dijkstra', nodes, edges, sourceNodeId, destinationNodeId),
    [nodes, edges, sourceNodeId, destinationNodeId]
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
        if (node.id === destinationNodeId) {
          reasons.push(`Destination "${node.label}" is down`);
        } else if (node.id === sourceNodeId) {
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
  }, [baselineResult, nodes, edges, sourceNodeId, destinationNodeId]);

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
            sourceNodeId,
            destinationNodeId,
            kCount
          )
        : [],
    [mode, nodes, edges, sourceNodeId, destinationNodeId, kCount]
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

  const feedbackTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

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

  return (
    <div className="relative h-[calc(100vh-44px)] w-full overflow-hidden bg-[#10151B]">
      {/* Full-Viewport Canvas (reserves desktop panel width so graph and MiniMap stay clear) */}
      <div
        className={`h-full w-full ${panelOpen ? 'pb-[42vh] md:pb-0 md:pr-[356px]' : ''}`}
      >
        <NetworkCanvas
          key={activeTopologyId}
          nodes={nodes}
          edges={edges}
          editable={mode === 'edit'}
          sourceNodeId={sourceNodeId}
          destinationNodeId={destinationNodeId}
          selectedNodeId={mode === 'edit' ? selectedNodeId : null}
          selectedEdgeId={mode === 'edit' ? selectedEdgeId : null}
          currentNodeId={
            mode === 'simulate' ? player.currentStep?.currentNode : undefined
          }
          visitedNodeIds={
            mode === 'simulate' ? player.currentStep?.visitedNodes : []
          }
          frontierNodeIds={
            mode === 'simulate' ? player.currentStep?.frontierNodes : []
          }
          activeEdgeId={
            mode === 'simulate' ? player.currentStep?.activeEdge : undefined
          }
          highlightedPath={canvasHighlightedPath}
          highlightedAltColor={
            mode === 'alternatives' && activeAltPath
              ? ROUTE_COLORS[(activeAltPath.rank - 1) % ROUTE_COLORS.length]
              : undefined
          }
          tentativeDistances={
            mode === 'simulate' ? player.currentStep?.distances : undefined
          }
          packetNodeId={mode === 'simulate' ? player.packetNodeId : null}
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
          onNodePositionChange={(id, pos) => {
            if (mode === 'edit') updateNode(id, { position: pos });
          }}
          onConnectNodes={(src, dst) => {
            if (mode === 'edit') handleConnect(src, dst, 4);
          }}
          showMiniMap
          className="h-full w-full rounded-none border-0"
        />
      </div>

      {/* Floating Top Toolbar */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded-md border border-[#354454] bg-[#171F29] p-1.5">
          {/* Mode Tabs */}
          <div className="flex items-center rounded bg-[#10151B] p-0.5">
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
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  mode === tab.id
                    ? 'bg-[#64A6E8] text-[#0D1620]'
                    : 'text-[#A5B1BE] hover:text-[#E8EDF3]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Simulate Controls */}
          {mode === 'simulate' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Source node"
                value={sourceNodeId}
                onChange={(e) => {
                  setSourceNodeId(e.target.value);
                  player.reset();
                }}
                className="h-7 max-w-[125px] rounded border border-[#354454] bg-[#10151B] px-2 text-xs text-[#E8EDF3]"
              >
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    From: {n.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Destination node"
                value={destinationNodeId}
                onChange={(e) => {
                  setDestinationNodeId(e.target.value);
                  player.reset();
                }}
                className="h-7 max-w-[125px] rounded border border-[#354454] bg-[#10151B] px-2 text-xs text-[#E8EDF3]"
              >
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    To: {n.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Algorithm"
                value={selectedAlgorithm}
                onChange={(e) => {
                  setSelectedAlgorithm(e.target.value as AlgorithmId);
                  player.reset();
                  setPacketRecoveryNote(null);
                }}
                className="h-7 max-w-[140px] rounded border border-[#354454] bg-[#10151B] px-2 text-xs text-[#E8EDF3]"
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
                  className="h-7 rounded border border-[#354454] bg-[#10151B] px-2 text-xs text-[#E8EDF3]"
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
                    className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded bg-[#64A6E8] px-2.5 text-xs font-medium text-[#0D1620] transition-colors hover:bg-[#7BB4ED]"
                  >
                    <Play className="h-3 w-3" strokeWidth={1.75} />
                    <span>Run</span>
                  </button>
                ) : player.isPlaying ? (
                  <button
                    onClick={player.pause}
                    className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded border border-[#E7AC59] bg-[#27231A] px-2.5 text-xs font-medium text-[#E8EDF3]"
                  >
                    <Pause className="h-3 w-3 text-[#E7AC59]" strokeWidth={1.5} />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    onClick={player.resume}
                    disabled={player.isCompleted}
                    className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded bg-[#64A6E8] px-2.5 text-xs font-medium text-[#0D1620] disabled:opacity-40"
                  >
                    <Play className="h-3 w-3" strokeWidth={1.75} />
                    <span>Resume</span>
                  </button>
                )}

                <button
                  onClick={player.stepBackward}
                  disabled={!player.result || player.stepIndex === 0}
                  aria-label="Step back"
                  title="Step back"
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#354454] bg-[#202B37] text-[#A5B1BE] hover:text-[#E8EDF3] disabled:opacity-40"
                >
                  <SkipBack className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
                <button
                  onClick={player.stepForward}
                  disabled={player.isCompleted && !!player.result}
                  aria-label="Step forward"
                  title="Step forward"
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#354454] bg-[#202B37] text-[#A5B1BE] hover:text-[#E8EDF3] disabled:opacity-40"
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
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#354454] bg-[#10151B] text-[#A5B1BE] hover:text-[#E8EDF3]"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>

                <div className="flex h-7 items-center gap-1 rounded border border-[#354454] bg-[#10151B] px-1.5">
                  <FastForward
                    className="h-3 w-3 text-[#758496]"
                    strokeWidth={1.5}
                  />
                  <select
                    aria-label="Playback speed"
                    value={player.speedMs}
                    onChange={(e) => player.setSpeedMs(Number(e.target.value))}
                    className="bg-transparent text-xs tabular-nums text-[#E8EDF3] focus:outline-none"
                  >
                    <option value={1200} className="bg-[#171F29]">0.5×</option>
                    <option value={650} className="bg-[#171F29]">1×</option>
                    <option value={300} className="bg-[#171F29]">2×</option>
                    <option value={120} className="bg-[#171F29]">4×</option>
                  </select>
                </div>

                <button
                  onClick={() => {
                    setInspectorTab('packet');
                    setPanelOpen(true);
                    player.startPacketJourney();
                  }}
                  className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded border border-[#39B8A5]/60 bg-[#17282A] px-2.5 text-xs font-medium text-[#39B8A5] hover:bg-[#1E3538]"
                >
                  <Send className="h-3 w-3" strokeWidth={1.5} />
                  <span>Send packet</span>
                </button>
              </div>
            </div>
          )}

          {/* Edit Controls */}
          {mode === 'edit' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { type: 'computer' as NodeType, label: 'PC', icon: Monitor },
                  { type: 'router' as NodeType, label: 'Router', icon: Network },
                  { type: 'server' as NodeType, label: 'Server', icon: Server },
                  { type: 'node' as NodeType, label: 'Node', icon: Cpu },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.type}
                    onClick={() => {
                      const id = addNode(item.type);
                      setSelectedNodeId(id);
                      setSelectedEdgeId(null);
                      player.reset();
                      setPacketRecoveryNote(null);
                      showEditFeedback(`Added ${item.label}`);
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded border border-[#354454] bg-[#10151B] px-2 text-xs text-[#E8EDF3] hover:border-[#64A6E8]"
                  >
                    <Icon className="h-3 w-3 text-[#A5B1BE]" strokeWidth={1.5} />
                    <span>+ {item.label}</span>
                  </button>
                );
              })}

              <select
                aria-label="Connect from node"
                value={connectSrc}
                onChange={(e) => setConnectSrc(e.target.value)}
                className="h-7 max-w-[105px] rounded border border-[#354454] bg-[#10151B] px-1.5 text-xs text-[#E8EDF3]"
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
                className="h-7 max-w-[105px] rounded border border-[#354454] bg-[#10151B] px-1.5 text-xs text-[#E8EDF3]"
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
                className="h-7 w-12 rounded border border-[#354454] bg-[#10151B] px-1.5 font-mono text-xs tabular-nums text-[#E8EDF3]"
              />
              <button
                onClick={() => handleConnect(connectSrc, connectDst, connectWeight)}
                className="h-7 rounded bg-[#64A6E8] px-2.5 text-xs font-medium text-[#0D1620]"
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
                className="h-7 rounded border border-[#354454] bg-[#202B37] px-2 text-xs text-[#A5B1BE] hover:text-[#E8EDF3]"
              >
                Reset
              </button>
            </div>
          )}

          {/* Failure Controls */}
          {mode === 'fail' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => setNodeStatus(destinationNodeId, 'failed')}
                className="h-7 rounded border border-[#E36F75]/60 bg-[#281A1E] px-2.5 text-xs font-medium text-[#E36F75]"
              >
                Fail destination
              </button>
              <button
                onClick={recoverAllComponents}
                disabled={!hasFailures}
                className="h-7 rounded bg-[#64A6E8] px-2.5 text-xs font-medium text-[#0D1620] disabled:opacity-40"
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
                className="h-7 rounded border border-[#354454] bg-[#10151B] px-2 text-xs tabular-nums text-[#E8EDF3]"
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
                className="h-7 rounded border border-[#354454] bg-[#202B37] px-2.5 text-xs text-[#E8EDF3] hover:border-[#E7AC59] disabled:opacity-40"
              >
                Fail #1 & switch
              </button>
              <button
                onClick={() => {
                  recoverAllComponents();
                  setSwitchNote(null);
                }}
                className="h-7 rounded border border-[#354454] bg-[#10151B] px-2 text-xs text-[#A5B1BE] hover:text-[#E8EDF3]"
              >
                Restore
              </button>
            </div>
          )}
        </div>

        <button
          onClick={() => setPanelOpen((p) => !p)}
          className="pointer-events-auto shrink-0 whitespace-nowrap rounded-md border border-[#354454] bg-[#171F29] px-2.5 py-1.5 text-xs font-medium text-[#A5B1BE] hover:text-[#E8EDF3]"
        >
          {panelOpen ? 'Hide details' : 'Show details'}
        </button>
      </div>

      {/* Bottom-left Graph Legend (Desktop) */}
      <div className="pointer-events-none absolute bottom-3 left-14 z-10 hidden md:flex items-center gap-3 rounded-md border border-[#354454] bg-[#171F29] px-3 py-1.5 text-[11px] text-[#A5B1BE]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#E7AC59]" /> Current
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#39B8A5]" /> Candidate
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#65BB91]" /> Visited
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#64A6E8]" /> Path
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#E36F75]" /> Down
        </span>
      </div>

      {/* Floating Right Panel (Desktop) / Bottom Sheet (Mobile) */}
      {panelOpen && (
        <aside className="absolute bottom-2 inset-x-2 max-h-[42vh] z-20 flex flex-col overflow-hidden rounded-md border border-[#354454] bg-[#171F29] md:inset-x-auto md:bottom-3 md:right-3 md:top-16 md:max-h-none md:w-[344px]">
          <div className="flex items-center justify-between border-b border-[#354454] bg-[#202B37] px-3 py-2">
            <span className="text-xs font-semibold text-[#E8EDF3]">
              {mode === 'simulate'
                ? `${algoMod.shortName} · Details`
                : mode === 'edit'
                  ? 'Topology & properties'
                  : mode === 'fail'
                    ? 'Failure lab'
                    : `Alternative paths (${altPaths.length})`}
            </span>
            <button
              onClick={() => setPanelOpen(false)}
              aria-label="Close details panel"
              className="text-[#758496] hover:text-[#E8EDF3]"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
            {/* SIMULATE PANEL */}
            {mode === 'simulate' && (
              <>
                {packetRecoveryNote && (
                  <div className="flex items-center justify-between gap-2 rounded border border-[#E7AC59]/60 bg-[#27231A] px-2.5 py-2 text-[#E8EDF3]">
                    <span>{packetRecoveryNote}</span>
                    <button
                      onClick={() => {
                        recoverAllComponents();
                        setPacketRecoveryNote(null);
                        player.reset();
                      }}
                      className="shrink-0 font-medium text-[#E7AC59] underline"
                    >
                      Recover
                    </button>
                  </div>
                )}

                {player.result &&
                  (() => {
                    const meta = getResultStatusMeta(player.result);
                    return (
                      <div className="rounded border border-[#354454] bg-[#10151B] p-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <span className="shrink-0 text-[#758496]">Result</span>
                          {player.result.status === 'found' ? (
                            <span className="inline-flex items-center gap-1 font-mono font-medium tabular-nums text-[#65BB91]">
                              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                              Cost {player.result.totalCost} · {player.result.hopCount} hops
                            </span>
                          ) : (
                            <span
                              className={`text-right font-medium ${
                                meta.tone === 'warning'
                                  ? 'text-[#E7AC59]'
                                  : 'text-[#E36F75]'
                              }`}
                            >
                              {meta.label}
                              {meta.detail ? `: ${meta.detail}` : ''}
                            </span>
                          )}
                        </div>
                        {player.currentStep && (
                          <div className="mt-1.5 border-t border-[#354454] pt-1.5 text-[#E8EDF3]">
                            <span className="mr-1.5 font-mono text-[#64A6E8]">
                              [{player.stepIndex + 1}/{player.totalSteps}]
                            </span>
                            {player.currentStep.description}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                <div className="flex border-b border-[#354454]">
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
                      className={`px-2.5 py-1.5 text-xs ${
                        inspectorTab === t.id
                          ? 'border-b-2 border-[#64A6E8] font-medium text-[#E8EDF3]'
                          : 'text-[#758496] hover:text-[#E8EDF3]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {inspectorTab === 'trace' && (
                  <div className="space-y-3">
                    <pre className="overflow-x-auto rounded border border-[#354454] bg-[#10151B] p-2 font-mono text-[10.5px] leading-5">
                      {algoMod.pseudocode.map((line, idx) => {
                        const active =
                          player.currentStep?.pseudocodeLine === idx + 1;
                        return (
                          <div
                            key={idx}
                            className={`rounded px-1 ${
                              active
                                ? 'border-l-2 border-[#64A6E8] bg-[#202B37] text-[#E8EDF3]'
                                : 'text-[#758496]'
                            }`}
                          >
                            <span className="mr-2 inline-block w-4 select-none text-[#758496]/60">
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
                              className={`block w-full rounded border px-2 py-1.5 text-left ${
                                step.stepIndex === player.stepIndex
                                  ? 'border-[#64A6E8] bg-[#202B37] text-[#E8EDF3]'
                                  : 'border-[#354454] bg-[#10151B] text-[#A5B1BE]'
                              }`}
                            >
                              <span className="mr-1.5 font-mono text-[#64A6E8]">
                                #{step.stepIndex + 1}
                              </span>
                              {step.description}
                            </button>
                          ))
                      ) : (
                        <div className="text-[#758496]">
                          Press Run or Next to step through the algorithm.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {inspectorTab === 'table' && (
                  <div className="space-y-3">
                    {player.currentStep ? (
                      <table className="w-full text-left font-mono text-xs tabular-nums">
                        <thead>
                          <tr className="border-b border-[#354454] font-sans text-[11px] text-[#758496]">
                            <th className="py-1">Node</th>
                            <th className="py-1">
                              {selectedAlgorithm === 'bfs' ? 'Hops' : 'Dist'}
                            </th>
                            <th className="py-1">Prev</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#354454]/60">
                          {Object.entries(player.currentStep.distances).map(
                            ([id, dist]) => (
                              <tr key={id}>
                                <td className="py-1 text-[#E8EDF3]">
                                  {nodeLabel(id)}
                                </td>
                                <td className="py-1 text-[#64A6E8]">
                                  {Number.isFinite(dist) ? dist : '∞'}
                                </td>
                                <td className="py-1 text-[#A5B1BE]">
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
                      <div className="text-[#758496]">
                        Run the simulation to inspect the routing table.
                      </div>
                    )}

                    {player.currentStep?.matrixSnapshot &&
                      player.currentStep.matrixNodeOrder && (
                        <div className="overflow-x-auto border-t border-[#354454] pt-2">
                          <div className="mb-1 text-[11px] text-[#758496]">
                            All-pairs matrix
                          </div>
                          <table className="w-full text-center font-mono text-[11px] tabular-nums">
                            <thead>
                              <tr className="border-b border-[#354454] text-[#758496]">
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
                                    className="border-b border-[#354454]/40"
                                  >
                                    <td className="p-1 text-[#A5B1BE]">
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
                                            ? 'text-[#E36F75]'
                                            : Number.isFinite(val)
                                              ? 'text-[#64A6E8]'
                                              : 'text-[#758496]'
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
                        className="h-8 flex-1 rounded bg-[#39B8A5] font-medium text-[#0D1417]"
                      >
                        Send packet
                      </button>
                      {player.result?.status === 'found' &&
                        player.result.path.length > 1 && (
                          <button
                            onClick={handleSimulateMidJourneyFailure}
                            className="h-8 rounded border border-[#354454] bg-[#202B37] px-2.5 text-[#E8EDF3] hover:border-[#E7AC59]"
                          >
                            Fail next link
                          </button>
                        )}
                    </div>

                    {player.result?.status === 'found' ? (
                      <div className="space-y-2">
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
                                      ? 'border-[#39B8A5] bg-[#39B8A5] font-medium text-[#0D1417]'
                                      : passed
                                        ? 'border-[#65BB91]/50 bg-[#182824] text-[#65BB91]'
                                        : 'border-[#354454] bg-[#10151B] text-[#A5B1BE]'
                                  }`}
                                >
                                  {nodeLabel(nodeId)}
                                </span>
                                {idx < player.result!.path.length - 1 && (
                                  <span className="text-[#758496]">→</span>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </div>
                        <div className="space-y-1 rounded border border-[#354454] bg-[#10151B] p-2.5 font-mono tabular-nums">
                          <div className="flex justify-between">
                            <span className="font-sans text-[#758496]">
                              Current hop
                            </span>
                            <span>
                              {player.packetHopIndex !== null
                                ? `${nodeLabel(player.packetNodeId)} (${player.packetHopIndex}/${player.result.hopCount})`
                                : 'Ready'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="font-sans text-[#758496]">
                              Cost so far
                            </span>
                            <span>
                              {player.packetHopIndex !== null
                                ? `${packetAccumulatedCost} / ${player.result.totalCost}`
                                : player.result.totalCost}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="font-sans text-[#758496]">Status</span>
                            <span className="text-[#65BB91]">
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
                      <div className="text-[#758496]">
                        Find a route first to send a packet.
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
                  <div className="rounded border border-[#64A6E8]/60 bg-[#202B37] px-2.5 py-1.5 text-[#E8EDF3]">
                    {editFeedback}
                  </div>
                )}

                <div className="space-y-2 border-b border-[#354454] pb-3">
                  <div className="flex gap-1.5">
                    <select
                      aria-label="Saved topology"
                      value={activeTopologyId}
                      onChange={(e) => {
                        selectTopology(e.target.value);
                        setSelectedNodeId(null);
                        setSelectedEdgeId(null);
                      }}
                      className="h-8 min-w-0 flex-1 rounded border border-[#354454] bg-[#10151B] px-2 text-[#E8EDF3]"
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
                        className="h-8 rounded border border-[#E36F75]/50 bg-[#281A1E] px-2.5 text-[#E36F75]"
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
                      className="h-8 min-w-0 flex-1 rounded border border-[#354454] bg-[#10151B] px-2 text-[#E8EDF3] placeholder-[#758496]"
                    />
                    <button
                      type="submit"
                      className="h-8 rounded border border-[#354454] bg-[#202B37] px-2.5 text-[#E8EDF3] hover:border-[#64A6E8]"
                    >
                      Save
                    </button>
                  </form>
                </div>

                {selectedNode ? (
                  <div className="space-y-2.5">
                    <div className="font-medium text-[#E8EDF3]">Node settings</div>
                    <div>
                      <label htmlFor="edit-node-name" className="mb-1 block text-[11px] text-[#A5B1BE]">
                        Name
                      </label>
                      <input
                        id="edit-node-name"
                        type="text"
                        value={selectedNode.label}
                        onChange={(e) =>
                          updateNode(selectedNode.id, { label: e.target.value })
                        }
                        className="h-8 w-full rounded border border-[#354454] bg-[#10151B] px-2 text-[#E8EDF3]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="edit-node-type" className="mb-1 block text-[11px] text-[#A5B1BE]">
                          Type
                        </label>
                        <select
                          id="edit-node-type"
                          value={selectedNode.type}
                          onChange={(e) =>
                            updateNode(selectedNode.id, {
                              type: e.target.value as NodeType,
                            })
                          }
                          className="h-8 w-full rounded border border-[#354454] bg-[#10151B] px-2 text-[#E8EDF3]"
                        >
                          <option value="computer">Computer</option>
                          <option value="router">Router</option>
                          <option value="server">Server</option>
                          <option value="node">Node</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="edit-node-status" className="mb-1 block text-[11px] text-[#A5B1BE]">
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
                          className="h-8 w-full rounded border border-[#354454] bg-[#10151B] px-2 text-[#E8EDF3]"
                        >
                          <option value="active">Active</option>
                          <option value="failed">Failed</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="edit-node-ip" className="mb-1 block text-[11px] text-[#A5B1BE]">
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
                        className="h-8 w-full rounded border border-[#354454] bg-[#10151B] px-2 font-mono text-[#E8EDF3]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => {
                          setSourceNodeId(selectedNode.id);
                          player.reset();
                          setPacketRecoveryNote(null);
                        }}
                        className="h-8 rounded border border-[#354454] bg-[#10151B] text-[#A5B1BE] hover:text-[#E8EDF3]"
                      >
                        Set source
                      </button>
                      <button
                        onClick={() => {
                          setDestinationNodeId(selectedNode.id);
                          player.reset();
                          setPacketRecoveryNote(null);
                        }}
                        className="h-8 rounded border border-[#354454] bg-[#10151B] text-[#A5B1BE] hover:text-[#E8EDF3]"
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
                      className="h-8 w-full rounded border border-[#E36F75]/50 bg-[#281A1E] text-[#E36F75]"
                    >
                      Delete node
                    </button>
                  </div>
                ) : selectedEdge ? (
                  <div className="space-y-2.5">
                    <div className="font-medium text-[#E8EDF3]">
                      {nodeLabel(selectedEdge.source)}{' '}
                      {selectedEdge.directed ? '→' : '↔'}{' '}
                      {nodeLabel(selectedEdge.target)}
                    </div>
                    <div>
                      <label htmlFor="edit-edge-weight" className="mb-1 block text-[11px] text-[#A5B1BE]">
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
                        className="h-8 w-full rounded border border-[#354454] bg-[#10151B] px-2 font-mono tabular-nums text-[#E8EDF3]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="edit-edge-latency" className="mb-1 block text-[11px] text-[#A5B1BE]">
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
                          className="h-8 w-full rounded border border-[#354454] bg-[#10151B] px-2 font-mono tabular-nums text-[#E8EDF3]"
                        />
                      </div>
                      <div>
                        <label htmlFor="edit-edge-bandwidth" className="mb-1 block text-[11px] text-[#A5B1BE]">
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
                          className="h-8 w-full rounded border border-[#354454] bg-[#10151B] px-2 font-mono tabular-nums text-[#E8EDF3]"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="edit-edge-status" className="mb-1 block text-[11px] text-[#A5B1BE]">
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
                        className="h-8 w-full rounded border border-[#354454] bg-[#10151B] px-2 text-[#E8EDF3]"
                      >
                        <option value="active">Active</option>
                        <option value="disabled">Disabled</option>
                        <option value="failed">Failed</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-[#A5B1BE]">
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
                      className="h-8 w-full rounded border border-[#E36F75]/50 bg-[#281A1E] text-[#E36F75]"
                    >
                      Delete link
                    </button>
                  </div>
                ) : (
                  <div className="text-[#A5B1BE]">
                    Click any node or edge to edit it, or drag handles between nodes to add a link.
                  </div>
                )}
              </div>
            )}

            {/* FAILURES PANEL */}
            {mode === 'fail' && (
              <div className="space-y-3">
                <div className="space-y-1.5 rounded border border-[#354454] bg-[#10151B] p-2.5 font-mono tabular-nums">
                  <div className="flex items-center justify-between font-sans">
                    <span className="text-[#A5B1BE]">Status</span>
                    {failureCurrentResult.status === 'found' ? (
                      disruptionReasons.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-[#E7AC59]">
                          <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.5} /> Rerouted
                        </span>
                      ) : (
                        <span className="text-[#65BB91]">Primary intact</span>
                      )
                    ) : (
                      <span className="text-[#E36F75]">No route</span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#A5B1BE]">
                    Original:{' '}
                    {baselineResult.status === 'found'
                      ? `${baselineResult.path.map(nodeLabel).join(' → ')} (${baselineResult.totalCost})`
                      : '—'}
                  </div>
                  <div className="text-[11px] text-[#E8EDF3]">
                    Current:{' '}
                    {failureCurrentResult.status === 'found'
                      ? `${failureCurrentResult.path.map(nodeLabel).join(' → ')} (${failureCurrentResult.totalCost})`
                      : 'Unreachable'}
                  </div>
                  {failureCostDiff !== null && failureCostDiff !== 0 && (
                    <div className="text-[11px] text-[#E7AC59]">
                      Cost change: {failureCostDiff > 0 ? `+${failureCostDiff}` : failureCostDiff}
                    </div>
                  )}
                </div>

                {disruptionReasons.length > 0 && (
                  <div className="rounded border border-[#E7AC59]/50 bg-[#27231A] p-2.5 text-[#E8EDF3]">
                    <div className="font-medium text-[#E7AC59]">
                      Why the old route broke
                    </div>
                    <ul className="mt-1 list-disc pl-4 text-[#A5B1BE]">
                      {disruptionReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <div className="mb-1.5 text-[#A5B1BE]">
                    Nodes ({failedNodes.length} down)
                  </div>
                  <div className="space-y-1">
                    {nodes.map((n) => {
                      const down = n.status === 'failed';
                      return (
                        <div
                          key={n.id}
                          className="flex items-center justify-between rounded border border-[#354454] bg-[#10151B] px-2 py-1"
                        >
                          <span className={down ? 'text-[#E36F75] line-through' : ''}>
                            {n.label}
                          </span>
                          <button
                            onClick={() =>
                              setNodeStatus(n.id, down ? 'active' : 'failed')
                            }
                            className="text-[11px] text-[#64A6E8] hover:underline"
                          >
                            {down ? 'Recover' : 'Fail'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[#A5B1BE]">
                    Links ({failedEdges.length} down)
                  </div>
                  <div className="space-y-1">
                    {edges.map((e) => {
                      const down = e.status === 'failed';
                      return (
                        <div
                          key={e.id}
                          className="flex items-center justify-between rounded border border-[#354454] bg-[#10151B] px-2 py-1"
                        >
                          <span className={down ? 'text-[#E36F75] line-through' : ''}>
                            {nodeLabel(e.source)} ↔ {nodeLabel(e.target)} ({e.weight})
                          </span>
                          <button
                            onClick={() =>
                              setEdgeStatus(e.id, down ? 'active' : 'failed')
                            }
                            className="text-[11px] text-[#64A6E8] hover:underline"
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
                  <div className="rounded border border-[#E7AC59]/50 bg-[#27231A] p-2 text-[#E8EDF3]">
                    {switchNote}
                  </div>
                )}
                <div className="text-[#A5B1BE]">
                  Ranked loopless routes via Yen’s algorithm
                </div>
                {altPaths.length === 0 ? (
                  <div className="text-[#E36F75]">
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
                        className={`w-full rounded border p-2.5 text-left transition-colors ${
                          selected
                            ? 'border-[#64A6E8] bg-[#202B37]'
                            : 'border-[#354454] bg-[#10151B] hover:border-[#64A6E8]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono tabular-nums">
                          <span className="inline-flex items-center gap-1.5 font-sans font-medium text-[#E8EDF3]">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                            {p.rank === 1 ? 'Primary #1' : `Alt #${p.rank}`}
                          </span>
                          <span className="text-[#64A6E8]">
                            Cost {p.totalCost}
                            {p.rank > 1 ? ` (+${delta})` : ''}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-[#A5B1BE]">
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
