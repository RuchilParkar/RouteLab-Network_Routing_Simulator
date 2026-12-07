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

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 p-4 sm:p-6">
      {/* Workstation Overview Header */}
      <SurfacePanel className="p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="info">RouteLab 2.1</StatusBadge>
              <StatusBadge tone="neutral">Client-Side Engine</StatusBadge>
              {failedNodes + failedEdges > 0 ? (
                <StatusBadge tone="warning">
                  <AlertTriangle className="h-3 w-3" strokeWidth={1.5} />
                  {failedNodes + failedEdges} down in active graph
                </StatusBadge>
              ) : (
                <StatusBadge tone="success">
                  <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} />
                  Active network healthy
                </StatusBadge>
              )}
            </div>
            <h1 className="text-lg font-semibold tracking-tight text-[#252B36] sm:text-xl">
              Network Routing & Graph Simulation Workstation
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-[#64748B]">
              Model weighted, directed, and resilient topologies directly in the browser. Inspect shortest-path execution, packet forwarding, link failures, and six routing algorithms side by side.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={() => onLaunchSimulator({ mode: 'simulate' })}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#456FE8] px-4 text-xs font-medium text-white transition-colors hover:bg-[#355DD0]"
            >
              <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Open Simulator</span>
            </button>
            <button
              onClick={onNavigateCompare}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#D9DEE7] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#252B36] transition-colors hover:bg-[#F1F3F6]"
            >
              <GitCompare className="h-3.5 w-3.5 text-[#456FE8]" strokeWidth={1.5} />
              <span>Compare Algorithms</span>
            </button>
          </div>
        </div>

        {/* Real Active Route Readout */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E8EBF0] bg-[#F7F8FA] px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[#64748B]">Active route preview:</span>
            <span className="font-mono text-[#252B36]">
              {nodeLabel(validSourceId)} → {nodeLabel(validDestinationId)}
            </span>
            <span className="text-[#64748B]">via</span>
            <StatusBadge tone="info">
              {(ALGORITHM_MODULES[selectedAlgorithm] ?? ALGORITHM_MODULES.dijkstra).shortName}
            </StatusBadge>
          </div>
          <div className="font-mono text-xs tabular-nums">
            {liveRouteSummary.status === 'found' ? (
              <span className="font-medium text-[#16A085]">
                Cost {liveRouteSummary.totalCost} · {liveRouteSummary.hopCount} hops
              </span>
            ) : (
              <span className="font-medium text-[#A46B13]">
                {liveRouteSummary.errorMessage ?? liveRouteSummary.status}
              </span>
            )}
          </div>
        </div>
      </SurfacePanel>

      {/* Real Application Statistics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          label="Saved Topologies"
          value={topologies.length}
          sublabel={`Active: ${activeTopo.name}`}
          accent="blue"
        />
        <MetricTile
          label="Active Graph Elements"
          value={`${activeTopo.nodes.length}N / ${activeTopo.edges.length}E`}
          sublabel={`${activeEdgeCount} active links · ${failedNodes + failedEdges} failed`}
          accent={failedNodes + failedEdges > 0 ? 'warning' : 'cyan'}
        />
        <MetricTile
          label="Algorithms Studied"
          value={`${learningProgress.completedModules.length} / ${ALGORITHM_LIST.length}`}
          sublabel="Guided interactive modules"
          accent="teal"
        />
        <MetricTile
          label="Quiz Progress"
          value={`${learningProgress.completedChallenges.length} / ${CHALLENGES.length}`}
          sublabel={`Total score: ${totalScore} pts`}
          accent="success"
        />
      </div>

      {/* Main Two-Column Section */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Workstation Mode Shortcuts + Topologies */}
        <div className="space-y-5 lg:col-span-7">
          <SurfacePanel className="p-4">
            <SectionHeader
              title="Simulator Workspaces"
              subtitle="Jump straight into simulation, topology editing, fault testing, or k-shortest path analysis"
            />
            <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[
                {
                  mode: 'simulate' as const,
                  title: 'Simulate Routing',
                  desc: 'Step through algorithms, inspect tables, and animate packet delivery.',
                  icon: Activity,
                  accent: 'text-[#456FE8]',
                },
                {
                  mode: 'edit' as const,
                  title: 'Topology Builder',
                  desc: 'Add nodes, wire links, assign weights, and manage custom saved graphs.',
                  icon: SlidersHorizontal,
                  accent: 'text-[#456FE8]',
                },
                {
                  mode: 'fail' as const,
                  title: 'Failure Lab',
                  desc: 'Disable links or routers and compare rerouted costs against baseline.',
                  icon: AlertTriangle,
                  accent: 'text-[#D99A35]',
                },
                {
                  mode: 'alternatives' as const,
                  title: 'Alternative Paths',
                  desc: 'Compute ranked loopless backup routes via Yen’s k-shortest algorithm.',
                  icon: GitBranch,
                  accent: 'text-[#16A085]',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.mode}
                    onClick={() => onLaunchSimulator({ mode: item.mode })}
                    className="group flex flex-col items-start rounded-md border border-[#E8EBF0] bg-[#F7F8FA] p-3.5 text-left transition-colors hover:border-[#D9DEE7] hover:bg-[#F1F3F6]"
                  >
                    <div className="flex w-full items-center justify-between">
                      <Icon
                        className={`h-4 w-4 ${item.accent}`}
                        strokeWidth={1.5}
                      />
                      <ArrowRight
                        className="h-3.5 w-3.5 text-[#94A3B8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#252B36]"
                        strokeWidth={1.5}
                      />
                    </div>
                    <div className="mt-2.5 text-xs font-semibold text-[#252B36]">
                      {item.title}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#64748B]">
                      {item.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </SurfacePanel>

          {/* Saved Topologies */}
          <SurfacePanel className="p-4">
            <SectionHeader
              title="Saved Network Topologies"
              subtitle="Stored locally in browser storage; select any topology to activate and inspect"
              action={
                <button
                  onClick={() => onLaunchSimulator({ mode: 'edit' })}
                  className="text-xs font-medium text-[#456FE8] hover:underline"
                >
                  Manage in Edit mode
                </button>
              }
            />
            <div className="mt-3 divide-y divide-[#E8EBF0] overflow-hidden rounded-md border border-[#E8EBF0] bg-[#FFFFFF]">
              {topologies.map((topo) => {
                const isActive = topo.id === activeTopo.id;
                const topoDown =
                  topo.nodes.filter((n) => n.status === 'failed').length +
                  topo.edges.filter((e) => e.status === 'failed').length;
                return (
                  <div
                    key={topo.id}
                    className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                      isActive ? 'bg-[#EDF2FF]/50' : 'hover:bg-[#F7F8FA]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Layers
                          className="h-3.5 w-3.5 shrink-0 text-[#456FE8]"
                          strokeWidth={1.5}
                        />
                        <span className="truncate text-xs font-medium text-[#252B36]">
                          {topo.name}
                        </span>
                        {isActive && <StatusBadge tone="info">Active</StatusBadge>}
                      </div>
                      <div className="mt-0.5 truncate pl-5 text-[11px] text-[#64748B]">
                        {topo.description}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                        {topo.nodes.length}N · {topo.edges.length}E
                        {topoDown > 0 ? ` · ${topoDown} down` : ''}
                      </span>
                      <button
                        onClick={() => {
                          selectTopology(topo.id);
                          onLaunchSimulator({ mode: 'simulate' });
                        }}
                        className="rounded-md border border-[#D9DEE7] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-medium text-[#252B36] transition-colors hover:bg-[#F1F3F6]"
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

        {/* Right: Algorithm Shortcuts + Learning & Quiz Shortcuts */}
        <div className="space-y-5 lg:col-span-5">
          <SurfacePanel className="p-4">
            <SectionHeader
              title="Algorithm Shortcuts"
              subtitle="Launch the simulator directly with any routing algorithm"
            />
            <div className="mt-3 space-y-2">
              {ALGORITHM_LIST.map((mod) => {
                const studied = learningProgress.completedModules.includes(mod.id);
                return (
                  <div
                    key={mod.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-[#E8EBF0] bg-[#F7F8FA] px-3 py-2 transition-colors hover:border-[#D9DEE7]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-[#252B36]">
                          {mod.shortName}
                        </span>
                        {studied && (
                          <CheckCircle2
                            className="h-3.5 w-3.5 text-[#16A085]"
                            strokeWidth={1.5}
                          />
                        )}
                      </div>
                      <div className="truncate font-mono text-[10px] text-[#64748B]">
                        {mod.timeComplexity} · {mod.category}
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        onLaunchSimulator({ mode: 'simulate', algorithm: mod.id })
                      }
                      className="shrink-0 rounded-md border border-[#456FE8]/25 bg-[#EDF2FF] px-2.5 py-1 text-[11px] font-medium text-[#456FE8] transition-colors hover:bg-[#456FE8] hover:text-white"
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
              title="Learning & Challenges"
              subtitle="Interactive tutorials and hands-on routing assessments"
            />
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
              <button
                onClick={onNavigateLearn}
                className="flex items-center justify-between gap-3 rounded-md border border-[#E8EBF0] bg-[#F7F8FA] p-3 text-left transition-colors hover:border-[#D9DEE7] hover:bg-[#F1F3F6]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#456FE8]/20 bg-[#EDF2FF] text-[#456FE8]">
                    <BookOpen className="h-4 w-4" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#252B36]">
                      Algorithm Modules
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-[#64748B]">
                      {learningProgress.completedModules.length} of{' '}
                      {ALGORITHM_LIST.length} studied
                    </div>
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-[#94A3B8]"
                  strokeWidth={1.5}
                />
              </button>

              <button
                onClick={onNavigateChallenges}
                className="flex items-center justify-between gap-3 rounded-md border border-[#E8EBF0] bg-[#F7F8FA] p-3 text-left transition-colors hover:border-[#D9DEE7] hover:bg-[#F1F3F6]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#16A085]/25 bg-[#ECFDF8] text-[#16A085]">
                    <Award className="h-4 w-4" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#252B36]">
                      Routing Challenges
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-[#64748B]">
                      {learningProgress.completedChallenges.length} of{' '}
                      {CHALLENGES.length} solved · {totalScore} pts
                    </div>
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-[#94A3B8]"
                  strokeWidth={1.5}
                />
              </button>

              <button
                onClick={onNavigateQuiz}
                className="flex items-center justify-between gap-3 rounded-md border border-[#E8EBF0] bg-[#F7F8FA] p-3 text-left transition-colors hover:border-[#D9DEE7] hover:bg-[#F1F3F6]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#456FE8]/20 bg-[#EDF2FF] text-[#456FE8]">
                    <HelpCircle className="h-4 w-4" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#252B36]">
                      Interactive MCQ Quiz
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-[#64748B]">
                      10–40 randomized questions · 3 levels
                    </div>
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-[#94A3B8]"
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
