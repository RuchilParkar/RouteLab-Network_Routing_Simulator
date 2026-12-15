import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  GitBranch,
  GitCompare,
  HelpCircle,
  Play,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { runAlgorithm } from '../algorithms';
import { NetworkCanvas } from '../components/network/NetworkCanvas';
import { notify } from '../components/ui/ToastBanner';
import {
  SectionHeader,
  StatusBadge,
  SurfacePanel,
} from '../components/ui/WorkstationUI';
import { ALGORITHM_LIST, ALGORITHM_MODULES } from '../data/algorithmModules';
import { CHALLENGES } from '../data/challenges';
import { createSampleTopology } from '../data/sampleNetwork';
import { useRouteLabStore } from '../store/useRouteLabStore';
import type { AlgorithmId } from '../types/network';
import { analyzeNetworkHealth } from '../utils/networkHealth';

export type SimulatorLaunchMode = 'simulate' | 'edit' | 'fail' | 'alternatives';

interface DashboardProps {
  onLaunchSimulator: (options?: {
    mode?: SimulatorLaunchMode;
    algorithm?: AlgorithmId;
  }) => void;
  onNavigateCompare: () => void;
  onNavigateLearn: () => void;
  onNavigateChallenges: () => void;
  onNavigateQuiz: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  onLaunchSimulator,
  onNavigateCompare,
  onNavigateLearn,
  onNavigateChallenges,
  onNavigateQuiz,
}) => {
  const topologies = useRouteLabStore((s) => s.topologies);
  const activeTopologyId = useRouteLabStore((s) => s.activeTopologyId);
  const selectTopology = useRouteLabStore((s) => s.selectTopology);
  const createTopology = useRouteLabStore((s) => s.createTopology);
  const sourceNodeId = useRouteLabStore((s) => s.sourceNodeId);
  const destinationNodeId = useRouteLabStore((s) => s.destinationNodeId);
  const selectedAlgorithm = useRouteLabStore((s) => s.selectedAlgorithm);
  const learningProgress = useRouteLabStore((s) => s.learningProgress);

  const [newTopoName, setNewTopoName] = useState('');

  const activeTopo =
    topologies.find((t) => t.id === activeTopologyId) ??
    topologies[0] ??
    createSampleTopology();

  const failedNodes = activeTopo.nodes.filter((n) => n.status === 'failed').length;
  const failedEdges = activeTopo.edges.filter((e) => e.status === 'failed').length;

  const totalScore = Object.values(learningProgress.quizScores).reduce(
    (sum, s) => sum + s,
    0
  );

  const validAlgo =
    selectedAlgorithm in ALGORITHM_MODULES ? selectedAlgorithm : 'dijkstra';
  const validSourceId = activeTopo.nodes.some((n) => n.id === sourceNodeId)
    ? sourceNodeId
    : (activeTopo.nodes[0]?.id ?? '');
  const validDestinationId = activeTopo.nodes.some((n) => n.id === destinationNodeId)
    ? destinationNodeId
    : (activeTopo.nodes[activeTopo.nodes.length - 1]?.id ?? '');

  const liveRouteSummary = useMemo(() => {
    return runAlgorithm(
      validAlgo,
      activeTopo.nodes,
      activeTopo.edges,
      validSourceId,
      validDestinationId
    );
  }, [
    validAlgo,
    activeTopo.nodes,
    activeTopo.edges,
    validSourceId,
    validDestinationId,
  ]);

  const liveHealth = useMemo(
    () =>
      analyzeNetworkHealth(
        activeTopo.nodes,
        activeTopo.edges,
        validSourceId,
        validDestinationId
      ),
    [activeTopo.nodes, activeTopo.edges, validSourceId, validDestinationId]
  );

  const nodeLabel = (id: string) =>
    activeTopo.nodes.find((n) => n.id === id)?.label ?? id;

  const activeAlgoName = (
    ALGORITHM_MODULES[selectedAlgorithm] ?? ALGORITHM_MODULES.dijkstra
  ).shortName;

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTopoName.trim();
    if (!trimmed) return;
    createTopology(trimmed);
    setNewTopoName('');
    notify(`Created topology "${trimmed}"`, 'success');
    onLaunchSimulator({ mode: 'edit' });
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-4 sm:p-6">
      {/* Editorial Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#D9D9D2] pb-4 lg:flex-row lg:items-end">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#68717D]">
              Workstation Overview
            </span>
            {failedNodes + failedEdges > 0 ? (
              <StatusBadge tone="warning">
                <AlertTriangle className="h-3 w-3" strokeWidth={1.5} />
                {failedNodes + failedEdges} down
              </StatusBadge>
            ) : (
              <StatusBadge tone="success">
                <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} />
                Topology operational
              </StatusBadge>
            )}
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#202A35] sm:text-2xl">
            Network Routing & Graph Simulation Console
          </h1>
          <p className="max-w-2xl text-xs leading-relaxed text-[#68717D]">
            Analyze shortest-path forwarding, inspect node connectivity and degrees, simulate link failures, and benchmark six routing algorithms directly in the canvas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onLaunchSimulator({ mode: 'simulate' })}
            className="inline-flex h-8 items-center gap-1.5 rounded bg-[#315BEA] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#254AC9]"
          >
            <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Open Simulator</span>
          </button>
          <button
            onClick={onNavigateCompare}
            className="inline-flex h-8 items-center gap-1.5 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-3 text-xs font-medium text-[#202A35] transition-colors hover:bg-[#EAE9E3]"
          >
            <GitCompare className="h-3.5 w-3.5 text-[#315BEA]" strokeWidth={1.5} />
            <span>Compare Algorithms</span>
          </button>
        </div>
      </div>

      {/* Technical Metrics Ledger */}
      <div className="grid grid-cols-2 divide-x divide-y divide-[#D9D9D2] overflow-hidden rounded-md border border-[#D9D9D2] bg-[#FFFFFF] md:grid-cols-4 md:divide-y-0">
        <div className="px-4 py-3">
          <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#68717D]">
            Connectivity Score
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span
              className={`font-mono text-lg font-semibold ${
                liveHealth.connectivityScore === 100
                  ? 'text-[#25845A]'
                  : liveHealth.connectivityScore === 0
                    ? 'text-[#C84C45]'
                    : 'text-[#315BEA]'
              }`}
            >
              {liveHealth.connectivityScoreLabel}
            </span>
            <span className="font-mono text-[11px] text-[#68717D]">
              {liveHealth.reachablePairs}/{liveHealth.totalPossiblePairs} pairs
            </span>
          </div>
        </div>

        <div className="px-4 py-3">
          <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#68717D]">
            Active Topology
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="font-mono text-lg font-semibold text-[#202A35]">
              {activeTopo.nodes.length}N / {activeTopo.edges.length}E
            </span>
            <span className="truncate text-[11px] text-[#68717D]">
              {topologies.length} saved
            </span>
          </div>
        </div>

        <div className="px-4 py-3">
          <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#68717D]">
            Node Degree
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="font-mono text-lg font-semibold text-[#202A35]">
              avg {liveHealth.degreeAnalysis.averageDegreeLabel}
            </span>
            <span className="font-mono text-[11px] text-[#68717D]">
              max {liveHealth.degreeAnalysis.highestDegree ?? '—'} · iso{' '}
              {liveHealth.degreeAnalysis.isolatedCount}
            </span>
          </div>
        </div>

        <div className="px-4 py-3">
          <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#68717D]">
            Study & Mastery
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="font-mono text-lg font-semibold text-[#315BEA]">
              {learningProgress.completedModules.length}/{ALGORITHM_LIST.length}
            </span>
            <span className="text-[11px] text-[#68717D]">
              {learningProgress.completedChallenges.length}/{CHALLENGES.length} challenges ·{' '}
              {totalScore} pts
            </span>
          </div>
        </div>
      </div>

      {/* Main 12-Column Engineering Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Live Schematic & Saved Topologies */}
        <div className="space-y-5 lg:col-span-7">
          <SurfacePanel className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9D9D2] bg-[#EAE9E3]/45 px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#202A35]">
                  {activeTopo.name}
                </span>
                <span className="font-mono text-[11px] text-[#68717D]">
                  {nodeLabel(validSourceId)} → {nodeLabel(validDestinationId)}
                </span>
              </div>
              <div className="flex items-center gap-2 tabular-nums">
                <span className="text-[#68717D]">{activeAlgoName}</span>
                {liveRouteSummary.status === 'found' ? (
                  <span className="font-mono font-semibold text-[#25845A]">
                    Cost {liveRouteSummary.totalCost} · {liveRouteSummary.hopCount} hops
                  </span>
                ) : (
                  <span className="font-medium text-[#9A5B13]">
                    {liveRouteSummary.errorMessage ?? liveRouteSummary.status}
                  </span>
                )}
              </div>
            </div>

            <NetworkCanvas
              nodes={activeTopo.nodes}
              edges={activeTopo.edges}
              sourceNodeId={validSourceId}
              destinationNodeId={validDestinationId}
              highlightedPath={
                liveRouteSummary.status === 'found' ? liveRouteSummary.path : []
              }
              className="h-[290px] rounded-none border-0"
            />

            <div className="grid grid-cols-2 divide-x divide-y divide-[#D9D9D2] border-t border-[#D9D9D2] bg-[#FFFFFF] sm:grid-cols-4 sm:divide-y-0">
              {[
                {
                  mode: 'simulate' as const,
                  title: 'Simulate',
                  sub: 'Step & packet trace',
                  icon: Activity,
                  tint: 'text-[#315BEA]',
                },
                {
                  mode: 'edit' as const,
                  title: 'Topology Builder',
                  sub: 'Devices & weights',
                  icon: SlidersHorizontal,
                  tint: 'text-[#202A35]',
                },
                {
                  mode: 'fail' as const,
                  title: 'Failure Lab',
                  sub: 'Outage rerouting',
                  icon: AlertTriangle,
                  tint: 'text-[#E59A42]',
                },
                {
                  mode: 'alternatives' as const,
                  title: 'Alternatives',
                  sub: 'K-shortest paths',
                  icon: GitBranch,
                  tint: 'text-[#25845A]',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.mode}
                    onClick={() => onLaunchSimulator({ mode: item.mode })}
                    className="group flex flex-col items-start px-3.5 py-2.5 text-left transition-colors hover:bg-[#EAE9E3]/55"
                  >
                    <div className="flex w-full items-center justify-between">
                      <Icon className={`h-3.5 w-3.5 ${item.tint}`} strokeWidth={1.5} />
                      <ArrowRight
                        className="h-3 w-3 text-[#68717D] transition-transform group-hover:translate-x-0.5 group-hover:text-[#202A35]"
                        strokeWidth={1.5}
                      />
                    </div>
                    <div className="mt-1.5 text-xs font-semibold text-[#202A35]">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-[#68717D]">{item.sub}</div>
                  </button>
                );
              })}
            </div>
          </SurfacePanel>

          {/* Saved Topologies + Quick Create */}
          <SurfacePanel className="p-4">
            <SectionHeader
              title="Network Topologies"
              subtitle="Switch saved graphs or initialize a blank topology in Edit mode"
              action={
                <button
                  onClick={() => onLaunchSimulator({ mode: 'edit' })}
                  className="text-xs font-medium text-[#315BEA] hover:underline"
                >
                  Open builder
                </button>
              }
            />

            <form onSubmit={handleQuickCreate} className="mt-3 flex gap-2">
              <input
                type="text"
                aria-label="New topology name"
                placeholder="Create new topology name..."
                value={newTopoName}
                onChange={(e) => setNewTopoName(e.target.value)}
                className="h-8 min-w-0 flex-1 rounded border border-[#D9D9D2] bg-[#F3F2ED]/50 px-2.5 text-xs text-[#202A35] placeholder-[#68717D] focus:bg-[#FFFFFF]"
              />
              <button
                type="submit"
                disabled={!newTopoName.trim()}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded border border-[#315BEA]/30 bg-[#EBF0FD] px-3 text-xs font-medium text-[#315BEA] transition-colors hover:bg-[#315BEA] hover:text-white disabled:opacity-45"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Create topology</span>
              </button>
            </form>

            <div className="mt-3 divide-y divide-[#D9D9D2] overflow-hidden rounded border border-[#D9D9D2]">
              {topologies.map((topo) => {
                const isActive = topo.id === activeTopo.id;
                const topoDown =
                  topo.nodes.filter((n) => n.status === 'failed').length +
                  topo.edges.filter((e) => e.status === 'failed').length;
                const health = analyzeNetworkHealth(topo.nodes, topo.edges);
                return (
                  <div
                    key={topo.id}
                    className={`flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 transition-colors ${
                      isActive ? 'bg-[#EBF0FD]/55' : 'bg-[#FFFFFF] hover:bg-[#EAE9E3]/45'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold text-[#202A35]">
                          {topo.name}
                        </span>
                        {isActive && <StatusBadge tone="info">Active</StatusBadge>}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[#68717D]">
                        {topo.description}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3 tabular-nums">
                      <span className="font-mono text-[11px] text-[#68717D]">
                        {topo.nodes.length}N · {topo.edges.length}E ·{' '}
                        {health.connectivityScoreLabel}
                        {topoDown > 0 ? ` · ${topoDown} down` : ''}
                      </span>
                      <button
                        onClick={() => {
                          selectTopology(topo.id);
                          onLaunchSimulator({ mode: 'simulate' });
                        }}
                        className="rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#202A35] transition-colors hover:bg-[#EAE9E3]"
                      >
                        Launch
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </SurfacePanel>
        </div>

        {/* Right: Routing Engines + Guides & Assessment */}
        <div className="space-y-5 lg:col-span-5">
          <SurfacePanel className="p-4">
            <SectionHeader
              title="Routing Engines"
              subtitle="Launch any algorithm directly on the active topology"
            />
            <div className="mt-3 divide-y divide-[#D9D9D2] overflow-hidden rounded border border-[#D9D9D2]">
              {ALGORITHM_LIST.map((mod) => {
                const studied = learningProgress.completedModules.includes(mod.id);
                return (
                  <div
                    key={mod.id}
                    className="flex items-center justify-between gap-2 bg-[#FFFFFF] px-3 py-2 transition-colors hover:bg-[#EAE9E3]/35"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#202A35]">
                          {mod.shortName}
                        </span>
                        {studied && (
                          <CheckCircle2
                            className="h-3.5 w-3.5 text-[#25845A]"
                            strokeWidth={1.5}
                          />
                        )}
                      </div>
                      <div className="truncate font-mono text-[11px] text-[#68717D]">
                        {mod.timeComplexity} · Space {mod.spaceComplexity}
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        onLaunchSimulator({ mode: 'simulate', algorithm: mod.id })
                      }
                      className="shrink-0 rounded border border-[#315BEA]/30 bg-[#EBF0FD] px-2.5 py-1 text-xs font-medium text-[#315BEA] transition-colors hover:bg-[#315BEA] hover:text-white"
                    >
                      Run
                    </button>
                  </div>
                );
              })}
            </div>
          </SurfacePanel>

          <SurfacePanel className="p-4">
            <SectionHeader
              title="Guides, Challenges & Quiz"
              subtitle="Study traces, verify edge cases, and test routing knowledge"
            />
            <div className="mt-3 divide-y divide-[#D9D9D2] overflow-hidden rounded border border-[#D9D9D2]">
              <button
                onClick={onNavigateLearn}
                className="flex w-full items-center justify-between gap-3 bg-[#FFFFFF] px-3.5 py-3 text-left transition-colors hover:bg-[#EAE9E3]/45"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <BookOpen
                    className="h-4 w-4 shrink-0 text-[#315BEA]"
                    strokeWidth={1.5}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#202A35]">
                      Routing Algorithm Guides
                    </div>
                    <div className="text-[11px] tabular-nums text-[#68717D]">
                      {learningProgress.completedModules.length} of{' '}
                      {ALGORITHM_LIST.length} modules studied
                    </div>
                  </div>
                </div>
                <ArrowRight
                  className="h-3.5 w-3.5 shrink-0 text-[#68717D]"
                  strokeWidth={1.5}
                />
              </button>

              <button
                onClick={onNavigateChallenges}
                className="flex w-full items-center justify-between gap-3 bg-[#FFFFFF] px-3.5 py-3 text-left transition-colors hover:bg-[#EAE9E3]/45"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Award
                    className="h-4 w-4 shrink-0 text-[#25845A]"
                    strokeWidth={1.5}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#202A35]">
                      Hands-On Routing Challenges
                    </div>
                    <div className="text-[11px] tabular-nums text-[#68717D]">
                      {learningProgress.completedChallenges.length} of{' '}
                      {CHALLENGES.length} solved · {totalScore} pts
                    </div>
                  </div>
                </div>
                <ArrowRight
                  className="h-3.5 w-3.5 shrink-0 text-[#68717D]"
                  strokeWidth={1.5}
                />
              </button>

              <button
                onClick={onNavigateQuiz}
                className="flex w-full items-center justify-between gap-3 bg-[#FFFFFF] px-3.5 py-3 text-left transition-colors hover:bg-[#EAE9E3]/45"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <HelpCircle
                    className="h-4 w-4 shrink-0 text-[#315BEA]"
                    strokeWidth={1.5}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#202A35]">
                      Routing & Algorithms Assessment
                    </div>
                    <div className="text-[11px] text-[#68717D]">
                      10–40 randomized questions across 3 tiers
                    </div>
                  </div>
                </div>
                <ArrowRight
                  className="h-3.5 w-3.5 shrink-0 text-[#68717D]"
                  strokeWidth={1.5}
                />
              </button>
            </div>
          </SurfacePanel>
        </div>
      </div>
    </div>
  );
};
