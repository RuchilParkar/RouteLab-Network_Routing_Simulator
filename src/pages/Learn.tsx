import React, { useState } from 'react';
import {
  CheckCircle2,
  Play,
  RotateCcw,
  SkipForward,
  XCircle,
} from 'lucide-react';
import { NetworkCanvas } from '../components/network/NetworkCanvas';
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

  return (
    <div className="mx-auto max-w-[1280px] space-y-4 p-4 lg:p-5">
      {/* Study Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#354454] pb-3">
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
                className={`inline-flex h-8 items-center gap-1.5 rounded border px-3 text-xs transition-colors ${
                  active
                    ? 'border-[#64A6E8] bg-[#202B37] font-medium text-[#E8EDF3]'
                    : 'border-[#354454] bg-[#171F29] text-[#A5B1BE] hover:text-[#E8EDF3]'
                }`}
              >
                <span>{item.shortName}</span>
                {done && (
                  <CheckCircle2
                    className="h-3 w-3 text-[#65BB91]"
                    strokeWidth={1.75}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-xs tabular-nums text-[#758496]">
            {completedModules.length}/{ALGORITHM_LIST.length} studied
          </span>
          <button
            onClick={() => markModuleCompleted(selectedAlgo)}
            className={`h-8 rounded border px-3 text-xs font-medium transition-colors ${
              isCompleted
                ? 'border-[#65BB91]/50 bg-[#182824] text-[#65BB91]'
                : 'border-[#354454] bg-[#171F29] text-[#E8EDF3] hover:border-[#64A6E8]'
            }`}
          >
            {isCompleted ? 'Completed' : 'Mark studied'}
          </button>
          <button
            onClick={() => onOpenInSimulator(selectedAlgo)}
            className="h-8 rounded bg-[#64A6E8] px-3 text-xs font-medium text-[#0D1620] transition-colors hover:bg-[#7BB4ED]"
          >
            Try in simulator
          </button>
        </div>
      </div>

      {/* Overview & Specs */}
      <section className="rounded-md border border-[#354454] bg-[#171F29] p-4">
        <div className="text-[11px] font-medium text-[#39B8A5]">
          {mod.category}
        </div>
        <h1 className="mt-1 text-lg font-semibold text-[#E8EDF3]">
          {mod.name}
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[#A5B1BE]">
          {mod.introduction}
        </p>

        <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#354454] pt-3 text-xs md:grid-cols-3">
          <div>
            <div className="text-[11px] text-[#758496]">Goal</div>
            <div className="mt-0.5 text-[#E8EDF3]">{mod.objective}</div>
          </div>
          <div>
            <div className="text-[11px] text-[#758496]">Complexity</div>
            <div className="mt-0.5 font-mono text-[#E8EDF3]">
              {mod.timeComplexity} · Space {mod.spaceComplexity}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#758496]">Guarantee</div>
            <div className="mt-0.5 text-[#E8EDF3]">{mod.guaranteesOptimal}</div>
          </div>
        </div>
      </section>

      {/* Interactive Demo + Pseudocode */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-md border border-[#354454] bg-[#171F29] p-3 lg:col-span-7">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold text-[#E8EDF3]">
                Walkthrough on sample network (PC-A → SRV-Z)
              </h2>
              {player.result?.status === 'found' && player.isCompleted && (
                <div className="font-mono text-[11px] tabular-nums text-[#64A6E8]">
                  {player.result.path.map(nodeLabel).join(' → ')} (cost{' '}
                  {player.result.totalCost})
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => player.computeAndStart(true)}
                className="inline-flex h-7 items-center gap-1 rounded bg-[#64A6E8] px-2.5 text-xs font-medium text-[#0D1620]"
              >
                <Play className="h-3 w-3" strokeWidth={1.75} />
                <span>Play</span>
              </button>
              <button
                onClick={player.stepForward}
                className="inline-flex h-7 items-center gap-1 rounded border border-[#354454] bg-[#202B37] px-2.5 text-xs text-[#E8EDF3]"
              >
                <SkipForward className="h-3 w-3" strokeWidth={1.5} />
                <span>Step</span>
              </button>
              <button
                onClick={player.reset}
                className="inline-flex h-7 items-center gap-1 rounded border border-[#354454] bg-[#10151B] px-2.5 text-xs text-[#A5B1BE]"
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
            <div className="mt-2 rounded border border-[#354454] bg-[#202B37] px-3 py-2 text-xs text-[#E8EDF3]">
              <span className="mr-2 font-mono tabular-nums text-[#64A6E8]">
                Step {player.stepIndex + 1}/{player.totalSteps}
              </span>
              {player.currentStep.description}
            </div>
          )}
        </div>

        <div className="rounded-md border border-[#354454] bg-[#171F29] p-4 lg:col-span-5">
          <h2 className="mb-2 text-xs font-semibold text-[#E8EDF3]">
            Pseudocode
          </h2>
          <pre className="overflow-x-auto rounded border border-[#354454] bg-[#10151B] p-3 font-mono text-xs leading-6 text-[#A5B1BE]">
            {mod.pseudocode.map((line, idx) => {
              const active = player.currentStep?.pseudocodeLine === idx + 1;
              return (
                <div
                  key={idx}
                  className={`rounded px-1.5 ${
                    active
                      ? 'border-l-2 border-[#64A6E8] bg-[#202B37] text-[#E8EDF3]'
                      : ''
                  }`}
                >
                  <span className="mr-3 inline-block w-4 select-none text-[#758496]">
                    {idx + 1}
                  </span>
                  {line || ' '}
                </div>
              );
            })}
          </pre>
        </div>
      </section>

      {/* Explanation & Trade-offs */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3 rounded-md border border-[#354454] bg-[#171F29] p-4 text-xs lg:col-span-7">
          <div>
            <h3 className="font-semibold text-[#E8EDF3]">How it works</h3>
            <p className="mt-1 leading-relaxed text-[#A5B1BE]">
              {mod.howItWorks}
            </p>
          </div>
          <div className="border-t border-[#354454] pt-3">
            <h3 className="font-semibold text-[#E8EDF3]">Step-by-step</h3>
            <ol className="mt-1 list-decimal space-y-1 pl-4 text-[#A5B1BE]">
              {mod.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
        </div>

        <div className="space-y-3 rounded-md border border-[#354454] bg-[#171F29] p-4 text-xs lg:col-span-5">
          <div>
            <h3 className="font-semibold text-[#65BB91]">Strengths</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[#A5B1BE]">
              {mod.advantages.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </div>
          <div className="border-t border-[#354454] pt-3">
            <h3 className="font-semibold text-[#E7AC59]">Limits</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[#A5B1BE]">
              {mod.limitations.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
          <div className="border-t border-[#354454] pt-3">
            <h3 className="font-semibold text-[#64A6E8]">Where it is used</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[#A5B1BE]">
              {mod.realWorldApplications.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Check Questions */}
      <section className="space-y-3 rounded-md border border-[#354454] bg-[#171F29] p-4">
        <h2 className="text-xs font-semibold text-[#E8EDF3]">Quick check</h2>
        {mod.questions.map((q, qIdx) => {
          const chosen = answers[q.id];
          const answered = chosen !== undefined;
          const isCorrect = chosen === q.correctIndex;
          return (
            <div
              key={q.id}
              className="space-y-2 rounded border border-[#354454] bg-[#10151B] p-3 text-xs"
            >
              <div className="font-medium text-[#E8EDF3]">
                Q{qIdx + 1}. {q.question}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {q.options.map((opt, idx) => {
                  const selected = chosen === idx;
                  let cls =
                    'border-[#354454] bg-[#171F29] text-[#A5B1BE] hover:text-[#E8EDF3]';
                  if (answered) {
                    if (idx === q.correctIndex) {
                      cls = 'border-[#65BB91] bg-[#182824] text-[#E8EDF3]';
                    } else if (selected) {
                      cls = 'border-[#E36F75] bg-[#281A1E] text-[#E8EDF3]';
                    }
                  }
                  return (
                    <button
                      key={idx}
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [q.id]: idx }))
                      }
                      className={`rounded border px-3 py-2 text-left transition-colors ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {answered && (
                <div
                  className={`flex items-start gap-2 rounded border p-2 ${
                    isCorrect
                      ? 'border-[#65BB91]/50 bg-[#182824] text-[#65BB91]'
                      : 'border-[#E36F75]/50 bg-[#281A1E] text-[#E36F75]'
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
      </section>
    </div>
  );
};
