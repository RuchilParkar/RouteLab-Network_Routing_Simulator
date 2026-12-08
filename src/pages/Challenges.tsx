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
    <div className="space-y-5">
      {/* Header & Progress Bar */}
      <SurfacePanel className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold leading-snug tracking-tight text-[#252B36]">
              Hands-On Routing Challenges
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#667085]">
              Practice shortest-path tracing, Dijkstra step prediction, link fault localization, and algorithm selection.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs tabular-nums">
            <span className="text-[#667085]">
              Score <strong className="font-semibold text-[#4F46E5]">{totalScore}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#252B36]">
              <Award className="h-4 w-4 text-[#16A34A]" strokeWidth={1.5} />
              {completedChallenges.length} / {CHALLENGES.length} solved
            </span>
          </div>
        </div>
        <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded bg-[#E5E7EB]">
          <div
            className="h-full bg-[#16A34A] transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </SurfacePanel>

      {/* Completion Summary */}
      {completedChallenges.length === CHALLENGES.length && (
        <SurfacePanel className="border-[#16A34A]/30 bg-[#F0FDF4] p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-medium text-[#15803D]">
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
              All {CHALLENGES.length} routing challenges completed
            </span>
            <StatusBadge tone="success">Final score: {totalScore} pts</StatusBadge>
          </div>
        </SurfacePanel>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <aside className="divide-y divide-[#E5E7EB] overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] lg:col-span-4 lg:self-start">
          {CHALLENGES.map((ch) => {
            const done = completedChallenges.includes(ch.id);
            const active = ch.id === challenge.id;
            return (
              <button
                key={ch.id}
                onClick={() => selectChallenge(ch.id)}
                className={`w-full px-4 py-3 text-left transition-colors duration-150 ${
                  active
                    ? 'border-l-2 border-l-[#4F46E5] bg-[#EEF2FF]/65'
                    : 'hover:bg-[#F5F6F8]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#667085]">
                    {ch.difficulty}
                  </span>
                  {done && (
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-[#16A34A]"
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

        <SurfacePanel className="space-y-4 p-5 lg:col-span-8">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#252B36]">
              {challenge.title}
            </h2>
            <StatusBadge tone="neutral">{challenge.difficulty}</StatusBadge>
          </div>

          <p className="text-xs leading-relaxed text-[#667085]">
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
              className="h-[340px]"
            />
          )}

          {challenge.kind === 'manual-path' ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] px-3.5 py-2 text-xs">
                <div>
                  <span className="mr-2 text-[#667085]">Selected path:</span>
                  <span className="font-mono font-medium text-[#4F46E5]">
                    {manualPath.length > 0
                      ? manualPath.join(' → ')
                      : 'Click nodes starting from A'}
                  </span>
                </div>
                <button
                  onClick={() => {
                    setManualPath([]);
                    setManualHint(null);
                    setSubmitted(false);
                  }}
                  className="inline-flex items-center gap-1 text-[#667085] transition-colors hover:text-[#252B36]"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} /> Clear
                </button>
              </div>
              {manualHint && (
                <div className="rounded-lg border border-[#D97706]/30 bg-[#FFFBEB] px-3 py-2 text-xs text-[#B45309]">
                  {manualHint}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {challenge.options?.map((opt) => {
                const isSelected = selectedOption === opt.id;
                let cls =
                  'border-[#E5E7EB] bg-[#F5F6F8] text-[#252B36] hover:border-[#D1D5DB] hover:bg-[#FFFFFF]';
                if (submitted) {
                  if (opt.id === challenge.correctOptionId) {
                    cls = 'border-[#16A34A] bg-[#F0FDF4] font-medium text-[#15803D]';
                  } else if (isSelected) {
                    cls = 'border-[#DC2626] bg-[#FEF2F2] font-medium text-[#B91C1C]';
                  }
                } else if (isSelected) {
                  cls = 'border-[#4F46E5] bg-[#EEF2FF] font-medium text-[#4338CA]';
                }

                return (
                  <button
                    key={opt.id}
                    disabled={submitted}
                    onClick={() => setSelectedOption(opt.id)}
                    className={`rounded-lg border p-3 text-left text-xs transition-colors duration-150 ${cls}`}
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
              className="h-8 rounded-lg bg-[#4F46E5] px-4 text-xs font-medium text-white transition-all duration-150 hover:bg-[#4338CA] active:scale-[0.98] disabled:opacity-45"
            >
              Check answer
            </button>
            {submitted && (
              <button
                onClick={() => selectChallenge(challenge.id)}
                className="h-8 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-3 text-xs font-medium text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36]"
              >
                Try again
              </button>
            )}
          </div>

          {submitted && (
            <div
              className={`rl-animate-in flex items-start gap-2 rounded-lg border p-3.5 text-xs ${
                isCorrect
                  ? 'border-[#16A34A]/30 bg-[#F0FDF4] text-[#15803D]'
                  : 'border-[#DC2626]/30 bg-[#FEF2F2] text-[#B91C1C]'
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
                <div className="font-semibold">
                  {isCorrect ? 'Correct' : 'Not quite'}
                </div>
                <p className="mt-0.5 leading-relaxed text-[#252B36]">
                  {challenge.explanation}
                </p>
              </div>
            </div>
          )}
        </SurfacePanel>
      </div>
    </div>
  );
};
