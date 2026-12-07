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
    <div className="mx-auto max-w-[1360px] space-y-4 p-4 sm:p-6">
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
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs transition-colors ${
                    active
                      ? 'border-[#456FE8]/35 bg-[#EDF2FF] font-medium text-[#456FE8]'
                      : 'border-[#E8EBF0] bg-[#FFFFFF] text-[#64748B] hover:border-[#D9DEE7] hover:text-[#252B36]'
                  }`}
                >
                  <span>{item.shortName}</span>
                  {done && (
                    <CheckCircle2
                      className="h-3 w-3 text-[#16A085]"
                      strokeWidth={1.75}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-[#64748B]">
              <span>
                {completedModules.length}/{ALGORITHM_LIST.length} studied
              </span>
              <div className="h-1.5 w-20 overflow-hidden rounded bg-[#E8EBF0]">
                <div
                  className="h-full bg-[#16A085] transition-[width] duration-200"
                  style={{ width: `${studiedPct}%` }}
                />
              </div>
            </div>
            <button
              onClick={() => markModuleCompleted(selectedAlgo)}
              className={`h-8 rounded-md border px-3 text-xs font-medium transition-colors ${
                isCompleted
                  ? 'border-[#16A085]/35 bg-[#ECFDF8] text-[#117A65]'
                  : 'border-[#D9DEE7] bg-[#FFFFFF] text-[#252B36] hover:bg-[#F1F3F6]'
              }`}
            >
              {isCompleted ? 'Completed' : 'Mark studied'}
            </button>
            <button
              onClick={() => onOpenInSimulator(selectedAlgo)}
              className="h-8 rounded-md bg-[#456FE8] px-3 text-xs font-medium text-white transition-colors hover:bg-[#355DD0]"
            >
              Try in simulator
            </button>
          </div>
        </div>
      </SurfacePanel>

      {/* Overview & Technical Specs */}
      <SurfacePanel className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="info">{mod.category}</StatusBadge>
          <StatusBadge tone="neutral">{mod.timeComplexity}</StatusBadge>
        </div>
        <h1 className="mt-2 text-lg font-semibold text-[#252B36]">{mod.name}</h1>
        <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
          {mod.introduction}
        </p>

        <div className="mt-3.5 grid grid-cols-1 gap-3 border-t border-[#E8EBF0] pt-3 text-xs md:grid-cols-3">
          <div className="rounded-md border border-[#E8EBF0] bg-[#F7F8FA] p-2.5">
            <div className="text-[11px] text-[#64748B]">Objective</div>
            <div className="mt-1 text-[#252B36]">{mod.objective}</div>
          </div>
          <div className="rounded-md border border-[#E8EBF0] bg-[#F7F8FA] p-2.5">
            <div className="text-[11px] text-[#64748B]">Complexity</div>
            <div className="mt-1 font-mono font-medium text-[#456FE8]">
              {mod.timeComplexity} · Space {mod.spaceComplexity}
            </div>
          </div>
          <div className="rounded-md border border-[#E8EBF0] bg-[#F7F8FA] p-2.5">
            <div className="text-[11px] text-[#64748B]">Guarantee</div>
            <div className="mt-1 text-[#252B36]">{mod.guaranteesOptimal}</div>
          </div>
        </div>
      </SurfacePanel>

      {/* Interactive Demo + Pseudocode */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SurfacePanel className="p-3.5 lg:col-span-7">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold text-[#252B36]">
                Walkthrough on sample network (PC-A → SRV-Z)
              </h2>
              {player.result?.status === 'found' && player.isCompleted && (
                <div className="font-mono text-[11px] font-medium tabular-nums text-[#456FE8]">
                  {player.result.path.map(nodeLabel).join(' → ')} (cost{' '}
                  {player.result.totalCost})
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => player.computeAndStart(true)}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-[#456FE8] px-2.5 text-xs font-medium text-white hover:bg-[#355DD0]"
              >
                <Play className="h-3 w-3" strokeWidth={1.75} />
                <span>Play</span>
              </button>
              <button
                onClick={player.stepForward}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[#D9DEE7] bg-[#FFFFFF] px-2.5 text-xs text-[#252B36] hover:bg-[#F1F3F6]"
              >
                <SkipForward className="h-3 w-3" strokeWidth={1.5} />
                <span>Step</span>
              </button>
              <button
                onClick={player.reset}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[#E8EBF0] bg-[#F7F8FA] px-2.5 text-xs text-[#64748B] hover:text-[#252B36]"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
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
            className="h-[320px]"
          />

          {player.currentStep && (
            <div className="mt-2.5 rounded-md border border-[#E8EBF0] bg-[#F7F8FA] px-3 py-2 text-xs text-[#252B36]">
              <span className="mr-2 font-mono font-medium tabular-nums text-[#456FE8]">
                Step {player.stepIndex + 1}/{player.totalSteps}
              </span>
              {player.currentStep.description}
            </div>
          )}
        </SurfacePanel>

        <SurfacePanel className="p-4 lg:col-span-5">
          <h2 className="mb-2 text-xs font-semibold text-[#252B36]">
            Pseudocode
          </h2>
          <pre className="overflow-x-auto rounded-md border border-[#E8EBF0] bg-[#F7F8FA] p-3 font-mono text-xs leading-6 text-[#64748B]">
            {mod.pseudocode.map((line, idx) => {
              const active = player.currentStep?.pseudocodeLine === idx + 1;
              return (
                <div
                  key={idx}
                  className={`rounded px-1.5 ${
                    active
                      ? 'border-l-2 border-[#456FE8] bg-[#EDF2FF] font-medium text-[#252B36]'
                      : ''
                  }`}
                >
                  <span className="mr-3 inline-block w-4 select-none text-[#94A3B8]">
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
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SurfacePanel className="space-y-3 p-4 text-xs lg:col-span-7">
          <div>
            <h3 className="font-semibold text-[#252B36]">How it works</h3>
            <p className="mt-1 leading-relaxed text-[#64748B]">
              {mod.howItWorks}
            </p>
          </div>
          <div className="border-t border-[#E8EBF0] pt-3">
            <h3 className="font-semibold text-[#252B36]">Step-by-step</h3>
            <ol className="mt-1.5 list-decimal space-y-1.5 pl-4 text-[#64748B]">
              {mod.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
        </SurfacePanel>

        <SurfacePanel className="space-y-3 p-4 text-xs lg:col-span-5">
          <div>
            <h3 className="font-semibold text-[#16A085]">Strengths</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[#64748B]">
              {mod.advantages.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </div>
          <div className="border-t border-[#E8EBF0] pt-3">
            <h3 className="font-semibold text-[#A46B13]">Limits</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[#64748B]">
              {mod.limitations.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
          <div className="border-t border-[#E8EBF0] pt-3">
            <h3 className="font-semibold text-[#456FE8]">Where it is used</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[#64748B]">
              {mod.realWorldApplications.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        </SurfacePanel>
      </section>

      {/* Quick Check Questions */}
      <SurfacePanel className="space-y-3 p-4">
        <h2 className="text-xs font-semibold text-[#252B36]">Quick check</h2>
        {mod.questions.map((q, qIdx) => {
          const chosen = answers[q.id];
          const answered = chosen !== undefined;
          const isCorrect = chosen === q.correctIndex;
          return (
            <div
              key={q.id}
              className="space-y-2 rounded-md border border-[#E8EBF0] bg-[#F7F8FA] p-3 text-xs"
            >
              <div className="font-medium text-[#252B36]">
                Q{qIdx + 1}. {q.question}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {q.options.map((opt, idx) => {
                  const selected = chosen === idx;
                  let cls =
                    'border-[#E8EBF0] bg-[#FFFFFF] text-[#64748B] hover:border-[#D9DEE7] hover:text-[#252B36]';
                  if (answered) {
                    if (idx === q.correctIndex) {
                      cls = 'border-[#16A085] bg-[#ECFDF8] font-medium text-[#117A65]';
                    } else if (selected) {
                      cls = 'border-[#DC626B] bg-[#FEF2F3] font-medium text-[#BE3B46]';
                    }
                  }
                  return (
                    <button
                      key={idx}
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [q.id]: idx }))
                      }
                      className={`rounded-md border px-3 py-2 text-left transition-colors ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {answered && (
                <div
                  className={`flex items-start gap-2 rounded-md border p-2 ${
                    isCorrect
                      ? 'border-[#16A085]/35 bg-[#ECFDF8] text-[#117A65]'
                      : 'border-[#DC626B]/35 bg-[#FEF2F3] text-[#BE3B46]'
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
                  <span>{q.explanation}</span>
                </div>
              )}
            </div>
          );
        })}
      </SurfacePanel>
    </div>
  );
};
