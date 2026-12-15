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
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#68717D]">
              Practical Verification
            </span>
            <h1 className="mt-1 text-lg font-semibold leading-snug tracking-tight text-[#202A35] sm:text-xl">
              Hands-On Routing Challenges
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#68717D]">
              Practice shortest-path tracing, Dijkstra step prediction, link fault localization, and algorithm selection.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs tabular-nums">
            <span className="text-[#68717D]">
              Score <strong className="font-mono font-semibold text-[#315BEA]">{totalScore}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#202A35]">
              <Award className="h-4 w-4 text-[#25845A]" strokeWidth={1.5} />
              <span className="font-mono">{completedChallenges.length} / {CHALLENGES.length}</span> solved
            </span>
          </div>
        </div>
        <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-[#D9D9D2]">
          <div
            className="h-full bg-[#25845A] transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </SurfacePanel>

      {/* Completion Summary */}
      {completedChallenges.length === CHALLENGES.length && (
        <SurfacePanel className="border-[#25845A]/35 bg-[#EDF7F2] p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-medium text-[#25845A]">
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
              All {CHALLENGES.length} routing challenges completed
            </span>
            <StatusBadge tone="success">Final score: {totalScore} pts</StatusBadge>
          </div>
        </SurfacePanel>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <aside className="divide-y divide-[#D9D9D2] overflow-hidden rounded-md border border-[#D9D9D2] bg-[#FFFFFF] lg:col-span-4 lg:self-start">
          {CHALLENGES.map((ch) => {
            const done = completedChallenges.includes(ch.id);
            const active = ch.id === challenge.id;
            return (
              <button
                key={ch.id}
                onClick={() => selectChallenge(ch.id)}
                className={`w-full px-4 py-3 text-left transition-colors duration-150 ${
                  active
                    ? 'border-l-2 border-l-[#315BEA] bg-[#EBF0FD]/65'
                    : 'hover:bg-[#EAE9E3]/45'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#68717D]">
                    {ch.difficulty}
                  </span>
                  {done && (
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-[#25845A]"
                      strokeWidth={1.5}
                    />
                  )}
                </div>
                <div className="mt-0.5 text-xs font-semibold text-[#202A35]">
                  {ch.title}
                </div>
              </button>
            );
          })}
        </aside>

        <SurfacePanel className="space-y-4 p-5 lg:col-span-8">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#202A35]">
              {challenge.title}
            </h2>
            <StatusBadge tone="neutral">{challenge.difficulty}</StatusBadge>
          </div>

          <p className="text-xs leading-relaxed text-[#68717D]">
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
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#D9D9D2] bg-[#F3F2ED]/65 px-3.5 py-2 text-xs">
                <div>
                  <span className="mr-2 text-[#68717D]">Selected path:</span>
                  <span className="font-mono font-semibold text-[#315BEA]">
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
                  className="inline-flex items-center gap-1 text-[#68717D] transition-colors hover:text-[#202A35]"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} /> Clear
                </button>
              </div>
              {manualHint && (
                <div className="rounded border border-[#E59A42]/35 bg-[#FDF6EC] px-3 py-2 text-xs text-[#9A5B13]">
                  {manualHint}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {challenge.options?.map((opt) => {
                const isSelected = selectedOption === opt.id;
                let cls =
                  'border-[#D9D9D2] bg-[#F3F2ED]/50 text-[#202A35] hover:border-[#BFC0B8] hover:bg-[#FFFFFF]';
                if (submitted) {
                  if (opt.id === challenge.correctOptionId) {
                    cls = 'border-[#25845A] bg-[#EDF7F2] font-medium text-[#25845A]';
                  } else if (isSelected) {
                    cls = 'border-[#C84C45] bg-[#FBEFEE] font-medium text-[#C84C45]';
                  }
                } else if (isSelected) {
                  cls = 'border-[#315BEA] bg-[#EBF0FD] font-semibold text-[#315BEA]';
                }

                return (
                  <button
                    key={opt.id}
                    disabled={submitted}
                    onClick={() => setSelectedOption(opt.id)}
                    className={`rounded border p-3 text-left text-xs transition-colors duration-150 ${cls}`}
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
              className="h-8 rounded bg-[#315BEA] px-4 text-xs font-medium text-white transition-colors hover:bg-[#254AC9] disabled:opacity-45"
            >
              Check answer
            </button>
            {submitted && (
              <button
                onClick={() => selectChallenge(challenge.id)}
                className="h-8 rounded border border-[#D9D9D2] bg-[#FFFFFF] px-3 text-xs font-medium text-[#68717D] transition-colors hover:bg-[#EAE9E3] hover:text-[#202A35]"
              >
                Try again
              </button>
            )}
          </div>

          {submitted && (
            <div
              className={`rl-animate-in flex items-start gap-2 rounded border p-3.5 text-xs ${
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
              <div>
                <div className="font-semibold">
                  {isCorrect ? 'Correct' : 'Not quite'}
                </div>
                <p className="mt-0.5 leading-relaxed text-[#202A35]">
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
