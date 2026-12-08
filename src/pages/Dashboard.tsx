import React, { useMemo } from 'react';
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
  Layers,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import { runAlgorithm } from '../algorithms';
import { NetworkCanvas } from '../components/network/NetworkCanvas';
import {
  MetricTile,
  SectionHeader,
  StatusBadge,
  SurfacePanel,
} from '../components/ui/WorkstationUI';
import { ALGORITHM_LIST, ALGORITHM_MODULES } from '../data/algorithmModules';
import { CHALLENGES } from '../data/challenges';
import { createSampleTopology } from '../data/sampleNetwork';
import { useRouteLabStore } from '../store/useRouteLabStore';
import type { AlgorithmId } from '../types/network';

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
  const sourceNodeId = useRouteLabStore((s) => s.sourceNodeId);
  const destinationNodeId = useRouteLabStore((s) => s.destinationNodeId);
  const selectedAlgorithm = useRouteLabStore((s) => s.selectedAlgorithm);
  const learningProgress = useRouteLabStore((s) => s.learningProgress);

  const activeTopo =
    topologies.find((t) => t.id === activeTopologyId) ??
    topologies[0] ??
    createSampleTopology();

  const failedNodes = activeTopo.nodes.filter((n) => n.status === 'failed').length;
  const failedEdges = activeTopo.edges.filter((e) => e.status === 'failed').length;
  const activeEdgeCount = activeTopo.edges.filter(
    (e) => e.status === 'active'
  ).length;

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

  // Compute live path summary for the currently active topology endpoints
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

  const nodeLabel = (id: string) =>
    activeTopo.nodes.find((n) => n.id === id)?.label ?? id;

  const activeAlgoName = (
    ALGORITHM_MODULES[selectedAlgorithm] ?? ALGORITHM_MODULES.dijkstra
  ).shortName;

  return (
    <div className="mx-auto max-w-[1380px] space-y-6 p-4 sm:p-6">
      {/* Live Network Overview + Embedded Product Canvas */}
      <SurfacePanel className="p-5">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:col-span-5">
            <div className="space-y-2">
              {failedNodes + failedEdges > 0 ? (
                <StatusBadge tone="warning">
                  <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {failedNodes + failedEdges} failed in active topology
                </StatusBadge>
              ) : (
                <StatusBadge tone="success">
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Active network healthy
                </StatusBadge>
              )}
              <h1 className="text-lg font-semibold leading-snug tracking-tight text-[#252B36] sm:text-xl">
                Live Network Simulation Overview
              </h1>
              <p className="max-w-lg text-xs leading-relaxed text-[#667085]">
                Inspect weighted shortest paths, simulate router and link outages, trace step-by-step execution, and benchmark six routing algorithms directly in the browser.
              </p>
            </div>

            <div className="rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-[#252B36]">
                  {nodeLabel(validSourceId)} → {nodeLabel(validDestinationId)}
                </span>
                <span className="font-medium tabular-nums text-[#4F46E5]">
                  {activeAlgoName}
                </span>
              </div>
              <div className="mt-1 tabular-nums">
                {liveRouteSummary.status === 'found' ? (
                  <span className="font-mono text-xs font-medium text-[#15803D]">
                    Cost {liveRouteSummary.totalCost} · {liveRouteSummary.hopCount} hops
                  </span>
                ) : (
                  <span className="text-xs font-medium text-[#B45309]">
                    {liveRouteSummary.errorMessage ?? liveRouteSummary.status}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => onLaunchSimulator({ mode: 'simulate' })}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#4F46E5] px-4 text-xs font-medium text-white transition-all duration-150 hover:bg-[#4338CA] active:scale-[0.98]"
              >
                <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Open Simulator</span>
              </button>
              <button
                onClick={onNavigateCompare}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#252B36] transition-all duration-150 hover:bg-[#F5F6F8] active:scale-[0.98]"
              >
                <GitCompare className="h-3.5 w-3.5 text-[#4F46E5]" strokeWidth={1.5} />
                <span>Compare Algorithms</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7">
            <NetworkCanvas
              nodes={activeTopo.nodes}
              edges={activeTopo.edges}
              sourceNodeId={validSourceId}
              destinationNodeId={validDestinationId}
              highlightedPath={
                liveRouteSummary.status === 'found' ? liveRouteSummary.path : []
              }
              className="h-[260px] sm:h-[290px]"
            />
          </div>
        </div>
      </SurfacePanel>

      {/* Simulation & Workspace Metrics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          label="Stored Topologies"
          value={topologies.length}
          sublabel={activeTopo.name}
          accent="blue"
        />
        <MetricTile
          label="Active Network Size"
          value={`${activeTopo.nodes.length}N / ${activeTopo.edges.length}E`}
          sublabel={`${activeEdgeCount} active links · ${failedNodes + failedEdges} failed`}
          accent={failedNodes + failedEdges > 0 ? 'warning' : 'cyan'}
        />
        <MetricTile
          label="Algorithms Studied"
          value={`${learningProgress.completedModules.length} / ${ALGORITHM_LIST.length}`}
          sublabel="Guided routing modules"
          accent="teal"
        />
        <MetricTile
          label="Challenges Solved"
          value={`${learningProgress.completedChallenges.length} / ${CHALLENGES.length}`}
          sublabel={`${totalScore} points earned`}
          accent="success"
        />
      </div>

      {/* Main Two-Column Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Simulation & Failure Modes + Topologies */}
        <div className="space-y-6 lg:col-span-7">
          <SurfacePanel className="p-4 sm:p-5">
            <SectionHeader
              title="Simulation & Failure Modes"
              subtitle="Open the canvas directly in any simulation or editing mode"
            />
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                {
                  mode: 'simulate' as const,
                  title: 'Simulate Routing',
                  desc: 'Step through algorithms, inspect tables, and forward packets.',
                  icon: Activity,
                  accent: 'text-[#4F46E5]',
                },
                {
                  mode: 'edit' as const,
                  title: 'Topology Builder',
                  desc: 'Add nodes, wire links, assign weights, and manage custom graphs.',
                  icon: SlidersHorizontal,
                  accent: 'text-[#4F46E5]',
                },
                {
                  mode: 'fail' as const,
                  title: 'Failure Lab',
                  desc: 'Disable routers or links and measure rerouted cost deltas.',
                  icon: AlertTriangle,
                  accent: 'text-[#D97706]',
                },
                {
                  mode: 'alternatives' as const,
                  title: 'Alternative Paths',
                  desc: 'Rank loopless backup routes with Yen’s k-shortest algorithm.',
                  icon: GitBranch,
                  accent: 'text-[#16A34A]',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.mode}
                    onClick={() => onLaunchSimulator({ mode: item.mode })}
                    className="group flex flex-col items-start rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-3.5 text-left transition-colors duration-150 hover:border-[#D1D5DB] hover:bg-[#FFFFFF]"
                  >
                    <div className="flex w-full items-center justify-between">
                      <Icon
                        className={`h-4 w-4 ${item.accent}`}
                        strokeWidth={1.5}
                      />
                      <ArrowRight
                        className="h-3.5 w-3.5 text-[#667085] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#252B36]"
                        strokeWidth={1.5}
                      />
                    </div>
                    <div className="mt-2.5 text-xs font-semibold text-[#252B36]">
                      {item.title}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#667085]">
                      {item.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </SurfacePanel>

          {/* Saved Topologies */}
          <SurfacePanel className="p-4 sm:p-5">
            <SectionHeader
              title="Saved Network Topologies"
              subtitle="Select any stored topology to activate and inspect"
              action={
                <button
                  onClick={() => onLaunchSimulator({ mode: 'edit' })}
                  className="text-xs font-medium text-[#4F46E5] hover:underline"
                >
                  Manage in Edit mode
                </button>
              }
            />
            <div className="mt-3.5 divide-y divide-[#E5E7EB] overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#FFFFFF]">
              {topologies.map((topo) => {
                const isActive = topo.id === activeTopo.id;
                const topoDown =
                  topo.nodes.filter((n) => n.status === 'failed').length +
                  topo.edges.filter((e) => e.status === 'failed').length;
                return (
                  <div
                    key={topo.id}
                    className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                      isActive ? 'bg-[#EEF2FF]/55' : 'hover:bg-[#F5F6F8]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Layers
                          className="h-3.5 w-3.5 shrink-0 text-[#4F46E5]"
                          strokeWidth={1.5}
                        />
                        <span className="truncate text-xs font-medium text-[#252B36]">
                          {topo.name}
                        </span>
                        {isActive && <StatusBadge tone="info">Active</StatusBadge>}
                      </div>
                      <div className="mt-0.5 truncate pl-5 text-xs text-[#667085]">
                        {topo.description}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-xs tabular-nums text-[#667085]">
                        {topo.nodes.length} nodes · {topo.edges.length} links
                        {topoDown > 0 ? ` · ${topoDown} down` : ''}
                      </span>
                      <button
                        onClick={() => {
                          selectTopology(topo.id);
                          onLaunchSimulator({ mode: 'simulate' });
                        }}
                        className="rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#252B36] transition-colors hover:bg-[#F5F6F8]"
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

        {/* Right: Shortest-Path Algorithms + Learning & Quiz Shortcuts */}
        <div className="space-y-6 lg:col-span-5">
          <SurfacePanel className="p-4 sm:p-5">
            <SectionHeader
              title="Shortest-Path Algorithms"
              subtitle="Launch the simulator with any supported algorithm"
            />
            <div className="mt-3.5 space-y-2">
              {ALGORITHM_LIST.map((mod) => {
                const studied = learningProgress.completedModules.includes(mod.id);
                return (
                  <div
                    key={mod.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] px-3 py-2 transition-colors hover:border-[#D1D5DB]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-[#252B36]">
                          {mod.shortName}
                        </span>
                        {studied && (
                          <CheckCircle2
                            className="h-3.5 w-3.5 text-[#16A34A]"
                            strokeWidth={1.5}
                          />
                        )}
                      </div>
                      <div className="truncate font-mono text-[11px] text-[#667085]">
                        {mod.timeComplexity}
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        onLaunchSimulator({ mode: 'simulate', algorithm: mod.id })
                      }
                      className="shrink-0 rounded-md border border-[#4F46E5]/25 bg-[#EEF2FF] px-2.5 py-1 text-xs font-medium text-[#4338CA] transition-colors hover:bg-[#4F46E5] hover:text-white"
                    >
                      Run
                    </button>
                  </div>
                );
              })}
            </div>
          </SurfacePanel>

          <SurfacePanel className="p-4 sm:p-5">
            <SectionHeader
              title="Interactive Learning & Assessment"
              subtitle="Guided algorithm traces, path challenges, and randomized quizzes"
            />
            <div className="mt-3.5 space-y-2.5">
              <button
                onClick={onNavigateLearn}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-3 text-left transition-colors hover:border-[#D1D5DB] hover:bg-[#FFFFFF]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#4F46E5]/20 bg-[#EEF2FF] text-[#4F46E5]">
                    <BookOpen className="h-4 w-4" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#252B36]">
                      Routing Algorithm Guides
                    </div>
                    <div className="text-xs tabular-nums text-[#667085]">
                      {learningProgress.completedModules.length} of{' '}
                      {ALGORITHM_LIST.length} studied
                    </div>
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-[#667085]"
                  strokeWidth={1.5}
                />
              </button>

              <button
                onClick={onNavigateChallenges}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-3 text-left transition-colors hover:border-[#D1D5DB] hover:bg-[#FFFFFF]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#16A34A]/25 bg-[#F0FDF4] text-[#15803D]">
                    <Award className="h-4 w-4" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#252B36]">
                      Hands-On Routing Challenges
                    </div>
                    <div className="text-xs tabular-nums text-[#667085]">
                      {learningProgress.completedChallenges.length} of{' '}
                      {CHALLENGES.length} solved · {totalScore} pts
                    </div>
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-[#667085]"
                  strokeWidth={1.5}
                />
              </button>

              <button
                onClick={onNavigateQuiz}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-3 text-left transition-colors hover:border-[#D1D5DB] hover:bg-[#FFFFFF]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#4F46E5]/20 bg-[#EEF2FF] text-[#4F46E5]">
                    <HelpCircle className="h-4 w-4" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#252B36]">
                      Routing & Algorithms Assessment
                    </div>
                    <div className="text-xs tabular-nums text-[#667085]">
                      10–40 randomized questions across 3 levels
                    </div>
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-[#667085]"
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
