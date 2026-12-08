import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Shuffle,
  XCircle,
} from 'lucide-react';
import { StatusBadge, SurfacePanel } from '../components/ui/WorkstationUI';
import { QUIZ_QUESTION_BANK } from '../data/quizQuestions';
import {
  buildQuizQuestions,
  computeQuizBreakdown,
  shuffleQuestionOptions,
  type PreparedQuizQuestion,
  type QuizDifficulty,
} from '../utils/quizEngine';
import { loadQuizStorage, saveQuizStorage } from '../utils/storage';

const QUESTION_COUNTS = [10, 20, 30, 40] as const;
const DIFFICULTIES: QuizDifficulty[] = ['Beginner', 'Intermediate', 'Advanced'];

type QuizPhase = 'setup' | 'active' | 'summary';

interface PersistedQuizSession {
  version: 1;
  phase: QuizPhase;
  difficulty: QuizDifficulty;
  questionCount: number;
  questions: PreparedQuizQuestion[];
  currentIndex: number;
  answers: Record<string, number>;
  completedAttempts: number;
  bestPercentage: number | null;
}

const DEFAULT_QUIZ_SESSION: PersistedQuizSession = {
  version: 1,
  phase: 'setup',
  difficulty: 'Beginner',
  questionCount: 10,
  questions: [],
  currentIndex: 0,
  answers: {},
  completedAttempts: 0,
  bestPercentage: null,
};

function isValidPersistedQuizSession(raw: unknown): raw is PersistedQuizSession {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) return false;
  if (obj.phase !== 'setup' && obj.phase !== 'active' && obj.phase !== 'summary') {
    return false;
  }
  if (!DIFFICULTIES.includes(obj.difficulty as QuizDifficulty)) return false;
  if (typeof obj.questionCount !== 'number' || !Number.isFinite(obj.questionCount)) {
    return false;
  }
  if (!Array.isArray(obj.questions)) return false;
  for (const q of obj.questions) {
    if (
      !q ||
      typeof q !== 'object' ||
      typeof (q as PreparedQuizQuestion).id !== 'string' ||
      !Array.isArray((q as PreparedQuizQuestion).options) ||
      (q as PreparedQuizQuestion).options.length !== 4 ||
      typeof (q as PreparedQuizQuestion).correctIndex !== 'number'
    ) {
      return false;
    }
  }
  if (obj.phase !== 'setup' && obj.questions.length === 0) return false;
  if (!obj.answers || typeof obj.answers !== 'object' || Array.isArray(obj.answers)) {
    return false;
  }
  return true;
}

export const Quiz: React.FC = () => {
  const [session, setSession] = useState<PersistedQuizSession>(() =>
    loadQuizStorage(DEFAULT_QUIZ_SESSION, isValidPersistedQuizSession)
  );
  const [reviewFilter, setReviewFilter] = useState<'incorrect' | 'all'>('incorrect');

  useEffect(() => {
    saveQuizStorage(session);
  }, [session]);

  const startQuiz = useCallback(
    (difficulty = session.difficulty, count = session.questionCount) => {
      const prepared = buildQuizQuestions(QUIZ_QUESTION_BANK, difficulty, count);
      setSession((prev) => ({
        ...prev,
        phase: 'active',
        difficulty,
        questionCount: count,
        questions: prepared,
        currentIndex: 0,
        answers: {},
      }));
    },
    [session.difficulty, session.questionCount]
  );

  const selectAnswer = (questionId: string, optionIdx: number) => {
    setSession((prev) => {
      if (prev.answers[questionId] !== undefined) return prev;
      return {
        ...prev,
        answers: {
          ...prev.answers,
          [questionId]: optionIdx,
        },
      };
    });
  };

  const finishQuiz = () => {
    setSession((prev) => {
      const breakdown = computeQuizBreakdown(prev.questions, prev.answers);
      const nextBest =
        prev.bestPercentage === null
          ? breakdown.percentage
          : Math.max(prev.bestPercentage, breakdown.percentage);
      return {
        ...prev,
        phase: 'summary',
        completedAttempts: prev.completedAttempts + 1,
        bestPercentage: nextBest,
      };
    });
    setReviewFilter('incorrect');
  };

  const retryIncorrectQuestions = () => {
    const incorrectIds = new Set(
      session.questions
        .filter((q) => session.answers[q.id] !== q.correctIndex)
        .map((q) => q.id)
    );
    const bankPool = QUIZ_QUESTION_BANK.filter((q) => incorrectIds.has(q.id));
    if (bankPool.length === 0) {
      startQuiz();
      return;
    }
    const prepared = bankPool.map((q) => shuffleQuestionOptions(q));
    setSession((prev) => ({
      ...prev,
      phase: 'active',
      questions: prepared,
      currentIndex: 0,
      answers: {},
    }));
  };

  const resetToSetup = () => {
    setSession((prev) => ({
      ...prev,
      phase: 'setup',
      questions: [],
      currentIndex: 0,
      answers: {},
    }));
  };

  const breakdown = useMemo(
    () => computeQuizBreakdown(session.questions, session.answers),
    [session.questions, session.answers]
  );

  const currentQuestion = session.questions[session.currentIndex] ?? null;
  const chosenOption = currentQuestion
    ? session.answers[currentQuestion.id]
    : undefined;
  const isAnswered = chosenOption !== undefined;
  const isCurrentCorrect =
    currentQuestion && isAnswered && chosenOption === currentQuestion.correctIndex;

  const progressPct =
    session.questions.length > 0
      ? Math.round((breakdown.answered / session.questions.length) * 100)
      : 0;

  const incorrectQuestions = useMemo(
    () =>
      session.questions.filter((q) => session.answers[q.id] !== q.correctIndex),
    [session.questions, session.answers]
  );

  // ==================== SETUP VIEW ====================
  if (session.phase === 'setup') {
    const availableForDiff = QUIZ_QUESTION_BANK.filter(
      (q) => q.difficulty === session.difficulty
    ).length;

    return (
      <div className="mx-auto max-w-[960px] space-y-5 p-4 sm:p-6">
        <SurfacePanel className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              {session.bestPercentage !== null && (
                <div className="mb-2">
                  <StatusBadge tone="success">
                    Best score: {session.bestPercentage}% ({session.completedAttempts}{' '}
                    {session.completedAttempts === 1 ? 'attempt' : 'attempts'})
                  </StatusBadge>
                </div>
              )}
              <h1 className="text-lg font-semibold leading-snug tracking-tight text-[#252B36] sm:text-xl">
                Routing & Algorithms Assessment
              </h1>
              <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[#667085]">
                Practice concepts across graph theory, Dijkstra, Bellman-Ford, BFS, DFS, shortest paths, network routing, and complexity. Question order and options are shuffled on each attempt.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#E5E7EB] pt-5 sm:grid-cols-2">
            {/* Difficulty Selector */}
            <div>
              <label className="mb-2 block text-xs font-medium text-[#252B36]">
                Difficulty level
              </label>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-1">
                {DIFFICULTIES.map((diff) => {
                  const active = session.difficulty === diff;
                  return (
                    <button
                      key={diff}
                      onClick={() =>
                        setSession((prev) => ({ ...prev, difficulty: diff }))
                      }
                      className={`rounded-md py-1.5 text-xs font-medium transition-colors duration-150 ${
                        active
                          ? 'bg-[#FFFFFF] text-[#4F46E5]'
                          : 'text-[#667085] hover:text-[#252B36]'
                      }`}
                    >
                      {diff}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs tabular-nums text-[#667085]">
                {availableForDiff} questions in {session.difficulty} pool
              </p>
            </div>

            {/* Count Selector */}
            <div>
              <label className="mb-2 block text-xs font-medium text-[#252B36]">
                Question count
              </label>
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-1">
                {QUESTION_COUNTS.map((cnt) => {
                  const active = session.questionCount === cnt;
                  return (
                    <button
                      key={cnt}
                      onClick={() =>
                        setSession((prev) => ({ ...prev, questionCount: cnt }))
                      }
                      className={`rounded-md py-1.5 text-xs font-medium tabular-nums transition-colors duration-150 ${
                        active
                          ? 'bg-[#FFFFFF] text-[#4F46E5]'
                          : 'text-[#667085] hover:text-[#252B36]'
                      }`}
                    >
                      {cnt} Qs
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-[#667085]">
                Explanations shown immediately after each selection.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-5">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#667085]">
              <span>Topics:</span>
              {[
                'Graph Theory',
                'Dijkstra',
                'Bellman-Ford',
                'BFS',
                'DFS',
                'Shortest Paths',
                'Network Routing',
                'Complexity',
              ].map((t) => (
                <span
                  key={t}
                  className="rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 py-0.5 text-[11px] text-[#667085]"
                >
                  {t}
                </span>
              ))}
            </div>

            <button
              onClick={() => startQuiz()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#4F46E5] px-4 text-xs font-medium text-white transition-all duration-150 hover:bg-[#4338CA] active:scale-[0.98]"
            >
              <Shuffle className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>
                Start {session.questionCount}-Question Quiz ({session.difficulty})
              </span>
            </button>
          </div>
        </SurfacePanel>
      </div>
    );
  }

  // ==================== SUMMARY VIEW ====================
  if (session.phase === 'summary') {
    const displayedReview =
      reviewFilter === 'incorrect' ? incorrectQuestions : session.questions;

    return (
      <div className="mx-auto max-w-[960px] space-y-5 p-4 sm:p-6">
        <SurfacePanel className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <StatusBadge
                tone={
                  breakdown.percentage >= 80
                    ? 'success'
                    : breakdown.percentage >= 50
                      ? 'warning'
                      : 'error'
                }
              >
                {session.difficulty} · {session.questions.length} Questions
              </StatusBadge>
              <h1 className="mt-2.5 text-lg font-semibold leading-snug text-[#252B36]">
                Quiz Complete
              </h1>
              <p className="mt-0.5 text-xs text-[#667085]">
                Review missed answers and explanations below, or start another attempt.
              </p>
            </div>

            <div className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F5F6F8] px-4 py-2.5">
              <Award className="h-5 w-5 text-[#4F46E5]" strokeWidth={1.5} />
              <div>
                <div className="text-lg font-semibold tabular-nums text-[#252B36]">
                  {breakdown.percentage}%
                </div>
                <div className="text-xs tabular-nums text-[#667085]">
                  {breakdown.correct} / {breakdown.total} correct
                </div>
              </div>
            </div>
          </div>

          {/* Score Breakdown Tiles */}
          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-[#E5E7EB] pt-4 text-xs">
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-3">
              <div className="font-medium text-[#667085]">Score</div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-[#4F46E5]">
                {breakdown.percentage}%
              </div>
            </div>
            <div className="rounded-lg border border-[#16A34A]/25 bg-[#F0FDF4] p-3">
              <div className="font-medium text-[#15803D]">Correct</div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-[#15803D]">
                {breakdown.correct}
              </div>
            </div>
            <div className="rounded-lg border border-[#DC2626]/25 bg-[#FEF2F2] p-3">
              <div className="font-medium text-[#B91C1C]">Incorrect</div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-[#B91C1C]">
                {incorrectQuestions.length}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-4">
            {incorrectQuestions.length > 0 && (
              <button
                onClick={retryIncorrectQuestions}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3.5 text-xs font-medium text-white transition-all duration-150 hover:bg-[#4338CA] active:scale-[0.98]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Retry {incorrectQuestions.length} incorrect</span>
              </button>
            )}
            <button
              onClick={() => startQuiz()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#252B36] transition-colors hover:bg-[#F5F6F8]"
            >
              <Shuffle className="h-3.5 w-3.5 text-[#4F46E5]" strokeWidth={1.5} />
              <span>Retry full quiz (new order)</span>
            </button>
            <button
              onClick={resetToSetup}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-xs text-[#667085] transition-colors hover:text-[#252B36]"
            >
              Change settings
            </button>
          </div>
        </SurfacePanel>

        {/* Answer Review List */}
        <SurfacePanel className="space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
            <h2 className="text-sm font-semibold text-[#252B36]">
              Answer Review ({displayedReview.length})
            </h2>
            <div className="flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-1 text-xs">
              <button
                onClick={() => setReviewFilter('incorrect')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors duration-150 ${
                  reviewFilter === 'incorrect'
                    ? 'bg-[#FFFFFF] text-[#B91C1C]'
                    : 'text-[#667085] hover:text-[#252B36]'
                }`}
              >
                Incorrect ({incorrectQuestions.length})
              </button>
              <button
                onClick={() => setReviewFilter('all')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors duration-150 ${
                  reviewFilter === 'all'
                    ? 'bg-[#FFFFFF] text-[#4F46E5]'
                    : 'text-[#667085] hover:text-[#252B36]'
                }`}
              >
                All ({session.questions.length})
              </button>
            </div>
          </div>

          {displayedReview.length === 0 ? (
            <div className="rounded-lg border border-[#16A34A]/25 bg-[#F0FDF4] p-3.5 text-xs text-[#15803D]">
              Every question was answered correctly.
            </div>
          ) : (
            <div className="space-y-2.5">
              {displayedReview.map((q) => {
                const chosen = session.answers[q.id];
                const right = chosen === q.correctIndex;
                return (
                  <div
                    key={q.id}
                    className="space-y-1.5 rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#667085]">
                        {q.topic} · {q.difficulty}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          right ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {right ? (
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                        )}
                        {right ? 'Correct' : 'Incorrect'}
                      </span>
                    </div>
                    <div className="font-medium leading-relaxed text-[#252B36]">
                      {q.question}
                    </div>
                    {!right && (
                      <div className="text-[#B91C1C]">
                        Your answer:{' '}
                        {chosen !== undefined ? q.options[chosen] : 'Unanswered'}
                      </div>
                    )}
                    <div className="text-[#15803D]">
                      Correct answer: {q.options[q.correctIndex]}
                    </div>
                    <p className="leading-relaxed text-[#667085]">{q.explanation}</p>
                  </div>
                );
              })}
            </div>
          )}
        </SurfacePanel>
      </div>
    );
  }

  // ==================== ACTIVE QUIZ VIEW ====================
  return (
    <div className="mx-auto max-w-[960px] space-y-5 p-4 sm:p-6">
      {/* Progress Header */}
      <SurfacePanel className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <StatusBadge tone="info">{session.difficulty}</StatusBadge>
            <span className="text-xs font-medium tabular-nums text-[#252B36]">
              Question {session.currentIndex + 1} of {session.questions.length}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-xs tabular-nums text-[#667085]">
              Score{' '}
              <strong className="font-semibold text-[#15803D]">
                {breakdown.correct}
              </strong>{' '}
              / {breakdown.answered} answered
            </span>
            <button
              onClick={() => startQuiz()}
              title="Restart with freshly shuffled questions"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-[#D1D5DB] bg-[#FFFFFF] px-2.5 text-xs text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Restart</span>
            </button>
            <button
              onClick={resetToSetup}
              className="h-7 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-xs text-[#667085] transition-colors hover:text-[#252B36]"
            >
              Setup
            </button>
          </div>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded bg-[#E5E7EB]">
          <div
            className="h-full bg-[#4F46E5] transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </SurfacePanel>

      {/* Active Question Card */}
      {currentQuestion && (
        <SurfacePanel className="space-y-4 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <StatusBadge tone="neutral">{currentQuestion.topic}</StatusBadge>
            <span className="text-xs tabular-nums text-[#667085]">
              {session.currentIndex + 1} / {session.questions.length}
            </span>
          </div>

          <h2 className="text-sm font-semibold leading-relaxed text-[#252B36]">
            {currentQuestion.question}
          </h2>

          <div className="space-y-2">
            {currentQuestion.options.map((opt, idx) => {
              const selected = chosenOption === idx;
              const letter = String.fromCharCode(65 + idx);
              let cls =
                'border-[#E5E7EB] bg-[#F5F6F8] text-[#252B36] hover:border-[#D1D5DB] hover:bg-[#FFFFFF]';
              if (isAnswered) {
                if (idx === currentQuestion.correctIndex) {
                  cls = 'border-[#16A34A] bg-[#F0FDF4] font-medium text-[#15803D]';
                } else if (selected) {
                  cls = 'border-[#DC2626] bg-[#FEF2F2] font-medium text-[#B91C1C]';
                } else {
                  cls = 'border-[#E5E7EB] bg-[#F5F6F8] text-[#667085]';
                }
              }

              return (
                <button
                  key={`${currentQuestion.id}-${idx}`}
                  disabled={isAnswered}
                  onClick={() => selectAnswer(currentQuestion.id, idx)}
                  className={`flex w-full items-start gap-2.5 rounded-lg border p-3 text-left text-xs transition-colors duration-150 ${cls}`}
                >
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-current/20 text-[11px] font-semibold">
                    {letter}
                  </span>
                  <span className="leading-relaxed">{opt}</span>
                </button>
              );
            })}
          </div>

          {isAnswered && (
            <div
              className={`rl-animate-in flex items-start gap-2 rounded-lg border p-3.5 text-xs ${
                isCurrentCorrect
                  ? 'border-[#16A34A]/30 bg-[#F0FDF4] text-[#15803D]'
                  : 'border-[#DC2626]/30 bg-[#FEF2F2] text-[#B91C1C]'
              }`}
            >
              {isCurrentCorrect ? (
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
                  {isCurrentCorrect ? 'Correct answer' : 'Incorrect answer'}
                </div>
                <p className="mt-0.5 leading-relaxed text-[#252B36]">
                  {currentQuestion.explanation}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-4">
            <button
              onClick={() =>
                setSession((prev) => ({
                  ...prev,
                  currentIndex: Math.max(0, prev.currentIndex - 1),
                }))
              }
              disabled={session.currentIndex === 0}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-3 text-xs text-[#667085] transition-colors hover:bg-[#F5F6F8] hover:text-[#252B36] disabled:opacity-45"
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Previous</span>
            </button>

            <div className="flex items-center gap-2">
              {session.currentIndex < session.questions.length - 1 ? (
                <button
                  onClick={() =>
                    setSession((prev) => ({
                      ...prev,
                      currentIndex: Math.min(
                        prev.questions.length - 1,
                        prev.currentIndex + 1
                      ),
                    }))
                  }
                  disabled={!isAnswered}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#4F46E5] px-3.5 text-xs font-medium text-white transition-all duration-150 hover:bg-[#4338CA] active:scale-[0.98] disabled:opacity-45"
                >
                  <span>Next question</span>
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              ) : (
                <button
                  onClick={finishQuiz}
                  disabled={!isAnswered}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#16A34A] px-4 text-xs font-medium text-white transition-all duration-150 hover:bg-[#15803D] active:scale-[0.98] disabled:opacity-45"
                >
                  <span>Finish & view score</span>
                </button>
              )}
            </div>
          </div>
        </SurfacePanel>
      )}
    </div>
  );
};
