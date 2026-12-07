import React, { useState } from 'react';
import { Award, CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { NetworkCanvas } from '../components/network/NetworkCanvas';
import { StatusBadge, SurfacePanel } from '../components/ui/WorkstationUI';
import { CHALLENGES, type ChallengeItem } from '../data/challenges';
import { useRouteLabStore } from '../store/useRouteLabStore';

export const Challenges: React.FC = () => {
  const completedChallenges = useRouteLabStore(
    (s) => s.learningProgress.completedChallenges
  );
  const quizScores = useRouteLabStore((s) => s.learningProgress.quizScores);
  const markChallengeCompleted = useRouteLabStore(
    (s) => s.markChallengeCompleted
  );

  const [activeId, setActiveId] = useState<string>(CHALLENGES[0].id);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [manualPath, setManualPath] = useState<string[]>([]);
  const [manualHint, setManualHint] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [isCorrect, setIsCorrect] = useState<boolean>(false);

  const challenge: ChallengeItem =
    CHALLENGES.find((c) => c.id === activeId) ?? CHALLENGES[0];

  const totalScore = Object.values(quizScores).reduce((acc, v) => acc + v, 0);
  const progressPct = Math.round(
    (completedChallenges.length / CHALLENGES.length) * 100
  );

  const selectChallenge = (id: string) => {
    setActiveId(id);
    setSelectedOption(null);
    setManualPath([]);
    setManualHint(null);
    setSubmitted(false);
    setIsCorrect(false);
  };

  const hasActiveLink = (u: string, v: string) =>
    (challenge.edges ?? []).some(
      (e) =>
        e.status === 'active' &&
        ((e.source === u && e.target === v) ||
          (!e.directed && e.source === v && e.target === u))
    );

  const handleManualNodeClick = (nodeId: string | null) => {
    if (!nodeId || challenge.kind !== 'manual-path' || submitted) return;
    setManualHint(null);
    setManualPath((prev) => {
      if (prev.length === 0) {
        if (nodeId === challenge.sourceId) return [nodeId];
        if (challenge.sourceId && hasActiveLink(challenge.sourceId, nodeId)) {
          return [challenge.sourceId, nodeId];
        }
        setManualHint(
          `Start from ${challenge.sourceId} or click a neighbor connected to ${challenge.sourceId}`
        );
        return prev;
      }
      if (prev[prev.length - 1] === nodeId) {
        return prev.slice(0, -1);
      }
      if (prev.includes(nodeId)) return prev;
      const last = prev[prev.length - 1];
      if (!hasActiveLink(last, nodeId)) {
        setManualHint(`No active link between ${last} and ${nodeId}`);
        return prev;
      }
      return [...prev, nodeId];
    });
  };

  const handleSubmit = () => {
    if (challenge.kind === 'manual-path') {
      const expected = challenge.expectedPaths ?? [];
      const ok = expected.some(
        (p) =>
          p.length === manualPath.length &&
          p.every((id, i) => id === manualPath[i])
      );
      setIsCorrect(ok);
      setSubmitted(true);
      if (ok) markChallengeCompleted(challenge.id, 100);
    } else {
      if (!selectedOption) return;
      const ok = selectedOption === challenge.correctOptionId;
      setIsCorrect(ok);
      setSubmitted(true);
      if (ok) markChallengeCompleted(challenge.id, 100);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Progress Bar */}
      <SurfacePanel className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold text-[#252B36]">
              Routing challenges & quiz
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Test shortest-path tracing, Dijkstra step prediction, failure detection, and algorithm selection.
            </p>
          </div>
          <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
            <span className="text-[#64748B]">
              Score <strong className="text-[#456FE8]">{totalScore}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#252B36]">
              <Award className="h-4 w-4 text-[#16A085]" strokeWidth={1.5} />
              {completedChallenges.length} / {CHALLENGES.length} solved
            </span>
          </div>
        </div>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded bg-[#E8EBF0]">
          <div
            className="h-full bg-[#16A085] transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </SurfacePanel>

      {/* Completion Summary */}
      {completedChallenges.length === CHALLENGES.length && (
        <SurfacePanel className="border-[#16A085]/40 bg-[#ECFDF8] p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-medium text-[#117A65]">
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
              All {CHALLENGES.length} routing challenges completed
            </span>
            <StatusBadge tone="success">Final score: {totalScore} pts</StatusBadge>
          </div>
        </SurfacePanel>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <aside className="divide-y divide-[#E8EBF0] overflow-hidden rounded-lg border border-[#E8EBF0] bg-[#FFFFFF] lg:col-span-4 lg:self-start">
          {CHALLENGES.map((ch, idx) => {
            const done = completedChallenges.includes(ch.id);
            const active = ch.id === challenge.id;
            return (
              <button
                key={ch.id}
                onClick={() => selectChallenge(ch.id)}
                className={`w-full px-3.5 py-3 text-left transition-colors ${
                  active
                    ? 'border-l-2 border-l-[#456FE8] bg-[#EDF2FF]/60'
                    : 'hover:bg-[#F7F8FA]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                    #{idx + 1} · {ch.difficulty}
                  </span>
                  {done && (
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-[#16A085]"
                      strokeWidth={1.5}
                    />
                  )}
                </div>
                <div className="mt-0.5 text-xs font-medium text-[#252B36]">
                  {ch.title}
                </div>
              </button>
            );
          })}
        </aside>

        <SurfacePanel className="space-y-4 p-4 lg:col-span-8">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#252B36]">
              {challenge.title}
            </h2>
            <StatusBadge tone="neutral">{challenge.difficulty}</StatusBadge>
          </div>

          <p className="text-xs leading-relaxed text-[#64748B]">
            {challenge.prompt}
          </p>

          {challenge.nodes && challenge.edges && (
            <NetworkCanvas
              nodes={challenge.nodes}
              edges={challenge.edges}
              sourceNodeId={challenge.sourceId}
              destinationNodeId={challenge.destinationId}
              highlightedPath={
                challenge.kind === 'manual-path' ? manualPath : []
              }
              onNodeSelect={handleManualNodeClick}
              className="h-[320px]"
            />
          )}

          {challenge.kind === 'manual-path' ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E8EBF0] bg-[#F7F8FA] px-3 py-2 text-xs">
                <div>
                  <span className="mr-2 text-[#64748B]">Your path:</span>
                  <span className="font-mono font-medium text-[#456FE8]">
                    {manualPath.length > 0
                      ? manualPath.join(' → ')
                      : 'Click nodes on the graph starting from A'}
                  </span>
                </div>
                <button
                  onClick={() => {
                    setManualPath([]);
                    setManualHint(null);
                    setSubmitted(false);
                  }}
                  className="inline-flex items-center gap-1 text-[#64748B] transition-colors hover:text-[#252B36]"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} /> Clear
                </button>
              </div>
              {manualHint && (
                <div className="rounded-md border border-[#D99A35]/40 bg-[#FEF8EC] px-3 py-2 text-xs text-[#A46B13]">
                  {manualHint}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {challenge.options?.map((opt) => {
                const isSelected = selectedOption === opt.id;
                let cls =
                  'border-[#E8EBF0] bg-[#F7F8FA] text-[#64748B] hover:border-[#D9DEE7] hover:text-[#252B36]';
                if (submitted) {
                  if (opt.id === challenge.correctOptionId) {
                    cls = 'border-[#16A085] bg-[#ECFDF8] font-medium text-[#117A65]';
                  } else if (isSelected) {
                    cls = 'border-[#DC626B] bg-[#FEF2F3] font-medium text-[#BE3B46]';
                  }
                } else if (isSelected) {
                  cls = 'border-[#456FE8] bg-[#EDF2FF] font-medium text-[#355DD0]';
                }

                return (
                  <button
                    key={opt.id}
                    disabled={submitted}
                    onClick={() => setSelectedOption(opt.id)}
                    className={`rounded-md border p-3 text-left text-xs transition-colors ${cls}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={handleSubmit}
              disabled={
                submitted ||
                (challenge.kind === 'manual-path'
                  ? manualPath.length < 2
                  : !selectedOption)
              }
              className="h-8 rounded-md bg-[#456FE8] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#355DD0] disabled:opacity-40"
            >
              Check answer
            </button>
            {submitted && (
              <button
                onClick={() => selectChallenge(challenge.id)}
                className="h-8 rounded-md border border-[#D9DEE7] bg-[#FFFFFF] px-3 text-xs font-medium text-[#64748B] transition-colors hover:bg-[#F1F3F6] hover:text-[#252B36]"
              >
                Try again
              </button>
            )}
          </div>

          {submitted && (
            <div
              className={`flex items-start gap-2 rounded-md border p-3 text-xs ${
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
              <div>
                <div className="font-medium">
                  {isCorrect ? 'Correct' : 'Not quite'}
                </div>
                <p className="mt-0.5 text-[#64748B]">{challenge.explanation}</p>
              </div>
            </div>
          )}
        </SurfacePanel>
      </div>
    </div>
  );
};
