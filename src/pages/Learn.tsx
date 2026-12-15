import React, { useState } from 'react';
import {
  CheckCircle2,
  Play,
  RotateCcw,
  SkipForward,
  XCircle,
} from 'lucide-react';
import { NetworkCanvas } from '../components/network/NetworkCanvas';
import { StatusBadge, SurfacePanel } from '../components/ui/WorkstationUI';
import { ALGORITHM_LIST, ALGORITHM_MODULES } from '../data/algorithmModules';
import { createSampleTopology } from '../data/sampleNetwork';
import { useSimulationPlayer } from '../hooks/useSimulationPlayer';
import { useRouteLabStore } from '../store/useRouteLabStore';
import type { AlgorithmId } from '../types/network';

interface LearnProps {
  onOpenInSimulator: (algo: AlgorithmId) => void;
}

const DEMO_TOPO = createSampleTopology();

export const Learn: React.FC<LearnProps> = ({ onOpenInSimulator }) => {
  const [selectedAlgo, setSelectedAlgo] = useState<AlgorithmId>('dijkstra');
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const completedModules = useRouteLabStore(
    (s) => s.learningProgress.completedModules
  );
  const markModuleCompleted = useRouteLabStore((s) => s.markModuleCompleted);

  const mod = ALGORITHM_MODULES[selectedAlgo];
  const isCompleted = completedModules.includes(selectedAlgo);

  const player = useSimulationPlayer({
    nodes: DEMO_TOPO.nodes,
    edges: DEMO_TOPO.edges,
    sourceId: 'n1',
    destinationId: 'n6',
    algorithm: selectedAlgo,
  });

  const nodeLabel = (id: string) =>
    DEMO_TOPO.nodes.find((n) => n.id === id)?.label ?? id;

  const studiedPct = Math.round(
    (completedModules.length / ALGORITHM_LIST.length) * 100
  );

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-4 sm:p-6">
      {/* Study Navigation Bar */}
      <SurfacePanel className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {ALGORITHM_LIST.map((item) => {
              const active = item.id === selectedAlgo;
              const done = completedModules.includes(item.id);
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    player.reset();
                    setSelectedAlgo(item.id);
                  }}
                  className={`inline-flex h-8 items-center gap-1.5 rounded border px-3 text-xs transition-colors duration-150 ${
                    active
                      ? 'border-[#315BEA]/40 bg-[#EBF0FD] font-semibold text-[#315BEA]'
                      : 'border-[#D9D9D2] bg-[#FFFFFF] text-[#68717D] hover:border-[#BFC0B8] hover:text-[#202A35]'
                  }`}
                >
                  <span>{item.shortName}</span>
                  {done && (
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-[#25845A]"
                      strokeWidth={1.5}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 text-xs tabular-nums text-[#68717D]">
              <span>
                {completedModules.length} of {ALGORITHM_LIST.length} studied
              </span>
              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#D9D9D2]">
                <div
                  className="h-full bg-[#25845A] transition-[width] duration-200"
                  style={{ width: `${studiedPct}%` }}
                />
              </div>
            </div>
            <button
              onClick={() => markModuleCompleted(selectedAlgo)}
              className={`h-8 rounded border px-3 text-xs font-medium transition-colors duration-150 ${
                isCompleted
                  ? 'border-[#25845A]/30 bg-[#EDF7F2] text-[#25845A]'
                  : 'border-[#D9D9D2] bg-[#FFFFFF] text-[#202A35] hover:bg-[#EAE9E3]'
              }`}
            >
              {isCompleted ? 'Completed' : 'Mark studied'}
            </button>
            <button
              onClick={() => onOpenInSimulator(selectedAlgo)}
              className="h-8 rounded bg-[#315BEA] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#254AC9]"
            >
              Try in simulator
            </button>
          </div>
        </div>
      </SurfacePanel>

      {/* Overview & Technical Specs */}
      <SurfacePanel className="p-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="info">{mod.category}</StatusBadge>
          <StatusBadge tone="neutral" mono>
            {mod.timeComplexity}
          </StatusBadge>
        </div>
        <h1 className="mt-2.5 text-lg font-semibold leading-snug tracking-tight text-[#202A35] sm:text-xl">
          {mod.name}
        </h1>
        <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-[#68717D]">
          {mod.introduction}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#D9D9D2] pt-4 text-xs md:grid-cols-3">
          <div className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 p-3">
            <div className="text-[11px] font-medium text-[#68717D]">Objective</div>
            <div className="mt-1 leading-relaxed text-[#202A35]">{mod.objective}</div>
          </div>
          <div className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 p-3">
            <div className="text-[11px] font-medium text-[#68717D]">Complexity</div>
            <div className="mt-1 font-mono font-medium text-[#315BEA]">
              {mod.timeComplexity} · Space {mod.spaceComplexity}
            </div>
          </div>
          <div className="rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 p-3">
            <div className="text-[11px] font-medium text-[#68717D]">Optimality</div>
            <div className="mt-1 leading-relaxed text-[#202A35]">{mod.guaranteesOptimal}</div>
          </div>
        </div>
      </SurfacePanel>

      {/* Interactive Demo + Pseudocode */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SurfacePanel className="p-4 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#202A35]">
                Step-by-Step Routing Trace (PC-A → SRV-Z)
              </h2>
              {player.result?.status === 'found' && player.isCompleted && (
                <div className="mt-0.5 font-mono text-xs font-medium tabular-nums text-[#315BEA]">
                  {player.result.path.map(nodeLabel).join(' → ')} (cost{' '}
                  {player.result.totalCost})
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => player.computeAndStart(true)}
                className="inline-flex h-7 items-center gap-1 rounded bg-[#315BEA] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#254AC9]"
              >
                <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Play</span>
              </button>
              <button
                onClick={player.stepForward}
                className="inline-flex h-7 items-center gap-1 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-2.5 text-xs text-[#202A35] transition-colors hover:bg-[#EAE9E3]"
              >
                <SkipForward className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Step</span>
              </button>
              <button
                onClick={player.reset}
                className="inline-flex h-7 items-center gap-1 rounded border border-[#D9D9D2] bg-[#EAE9E3]/60 px-2.5 text-xs text-[#68717D] transition-colors hover:text-[#202A35]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <NetworkCanvas
            nodes={DEMO_TOPO.nodes}
            edges={DEMO_TOPO.edges}
            sourceNodeId="n1"
            destinationNodeId="n6"
            currentNodeId={player.currentStep?.currentNode}
            visitedNodeIds={player.currentStep?.visitedNodes}
            frontierNodeIds={player.currentStep?.frontierNodes}
            activeEdgeId={player.currentStep?.activeEdge}
            highlightedPath={
              player.isCompleted && player.result?.status === 'found'
                ? player.result.path
                : []
            }
            tentativeDistances={player.currentStep?.distances}
            className="h-[340px]"
          />

          {player.currentStep && (
            <div className="mt-3 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-3 py-2 text-xs text-[#202A35]">
              <span className="mr-2 font-mono font-medium tabular-nums text-[#315BEA]">
                Step {player.stepIndex + 1}/{player.totalSteps}
              </span>
              {player.currentStep.description}
            </div>
          )}
        </SurfacePanel>

        <SurfacePanel className="p-4 lg:col-span-5">
          <h2 className="mb-2.5 text-sm font-semibold text-[#202A35]">
            Pseudocode Trace
          </h2>
          <pre className="overflow-x-auto rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 p-3 font-mono text-xs leading-6 text-[#68717D]">
            {mod.pseudocode.map((line, idx) => {
              const active = player.currentStep?.pseudocodeLine === idx + 1;
              return (
                <div
                  key={idx}
                  className={`rounded-sm px-1.5 transition-colors duration-150 ${
                    active
                      ? 'border-l-2 border-[#315BEA] bg-[#EBF0FD] font-medium text-[#202A35]'
                      : ''
                  }`}
                >
                  <span className="mr-3 inline-block w-4 select-none text-[#68717D]/70">
                    {idx + 1}
                  </span>
                  {line || ' '}
                </div>
              );
            })}
          </pre>
        </SurfacePanel>
      </section>

      {/* Explanation & Trade-offs */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SurfacePanel className="space-y-4 p-5 text-xs lg:col-span-7">
          <div>
            <h3 className="text-sm font-semibold text-[#202A35]">How It Works</h3>
            <p className="mt-1.5 leading-relaxed text-[#68717D]">
              {mod.howItWorks}
            </p>
          </div>
          <div className="border-t border-[#D9D9D2] pt-4">
            <h3 className="text-sm font-semibold text-[#202A35]">Execution Steps</h3>
            <ol className="mt-2 list-decimal space-y-1.5 pl-4 leading-relaxed text-[#68717D]">
              {mod.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
        </SurfacePanel>

        <SurfacePanel className="space-y-4 p-5 text-xs lg:col-span-5">
          <div>
            <h3 className="text-sm font-semibold text-[#25845A]">Strengths</h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 leading-relaxed text-[#68717D]">
              {mod.advantages.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </div>
          <div className="border-t border-[#D9D9D2] pt-3.5">
            <h3 className="text-sm font-semibold text-[#9A5B13]">Limitations</h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 leading-relaxed text-[#68717D]">
              {mod.limitations.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
          <div className="border-t border-[#D9D9D2] pt-3.5">
            <h3 className="text-sm font-semibold text-[#315BEA]">Production Use Cases</h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 leading-relaxed text-[#68717D]">
              {mod.realWorldApplications.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        </SurfacePanel>
      </section>

      {/* Concept Check */}
      <SurfacePanel className="space-y-3 p-5">
        <h2 className="text-sm font-semibold text-[#202A35]">Concept Check</h2>
        {mod.questions.map((q, qIdx) => {
          const chosen = answers[q.id];
          const answered = chosen !== undefined;
          const isCorrect = chosen === q.correctIndex;
          return (
            <div
              key={q.id}
              className="space-y-2.5 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 p-3.5 text-xs"
            >
              <div className="font-semibold text-[#202A35]">
                Q{qIdx + 1}. {q.question}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {q.options.map((opt, idx) => {
                  const selected = chosen === idx;
                  let cls =
                    'border-[#D9D9D2] bg-[#FFFFFF] text-[#202A35] hover:border-[#BFC0B8]';
                  if (answered) {
                    if (idx === q.correctIndex) {
                      cls = 'border-[#25845A] bg-[#EDF7F2] font-medium text-[#25845A]';
                    } else if (selected) {
                      cls = 'border-[#C84C45] bg-[#FBEFEE] font-medium text-[#C84C45]';
                    }
                  }
                  return (
                    <button
                      key={idx}
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [q.id]: idx }))
                      }
                      className={`rounded border px-3 py-2 text-left transition-colors duration-150 ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {answered && (
                <div
                  className={`rl-animate-in flex items-start gap-2 rounded border p-2.5 ${
                    isCorrect
                      ? 'border-[#25845A]/30 bg-[#EDF7F2] text-[#25845A]'
                      : 'border-[#C84C45]/30 bg-[#FBEFEE] text-[#C84C45]'
                  }`}
                >
                  {isCorrect ? (
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0"
                      strokeWidth={1.5}
                    />
                  ) : (
                    <XCircle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      strokeWidth={1.5}
                    />
                  )}
                  <span className="leading-relaxed text-[#202A35]">{q.explanation}</span>
                </div>
              )}
            </div>
          );
        })}
      </SurfacePanel>
    </div>
  );
};
