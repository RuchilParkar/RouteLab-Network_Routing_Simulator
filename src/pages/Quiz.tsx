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
      <div className="mx-auto max-w-[960px] space-y-4 p-4 sm:p-6">
        <SurfacePanel className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <StatusBadge tone="info">Interactive Assessment</StatusBadge>
                {session.bestPercentage !== null && (
                  <StatusBadge tone="success">
                    Best: {session.bestPercentage}% ({session.completedAttempts}{' '}
                    {session.completedAttempts === 1 ? 'attempt' : 'attempts'})
                  </StatusBadge>
                )}
              </div>
              <h1 className="mt-2 text-lg font-semibold text-[#252B36]">
                Routing & Graph Algorithms Quiz
              </h1>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#64748B]">
                Test knowledge across graph theory, Dijkstra, Bellman-Ford, BFS, DFS, shortest paths, network routing, and time/space complexity. Both question order and answer options are randomized on every attempt.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#E8EBF0] pt-4 sm:grid-cols-2">
            {/* Difficulty Selector */}
            <div>
              <label className="mb-2 block text-xs font-medium text-[#252B36]">
                Difficulty level
              </label>
              <div className="grid grid-cols-3 gap-1.5 rounded-md border border-[#E8EBF0] bg-[#F1F3F6] p-1">
                {DIFFICULTIES.map((diff) => {
                  const active = session.difficulty === diff;
                  return (
                    <button
                      key={diff}
                      onClick={() =>
                        setSession((prev) => ({ ...prev, difficulty: diff }))
                      }
                      className={`rounded py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[#FFFFFF] text-[#456FE8] shadow-xs'
                          : 'text-[#64748B] hover:text-[#252B36]'
                      }`}
                    >
                      {diff}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 font-mono text-[11px] text-[#64748B]">
                {availableForDiff} validated questions available in {session.difficulty}
              </p>
            </div>

            {/* Count Selector */}
            <div>
              <label className="mb-2 block text-xs font-medium text-[#252B36]">
                Number of questions
              </label>
              <div className="grid grid-cols-4 gap-1.5 rounded-md border border-[#E8EBF0] bg-[#F1F3F6] p-1">
                {QUESTION_COUNTS.map((cnt) => {
                  const active = session.questionCount === cnt;
                  return (
                    <button
                      key={cnt}
                      onClick={() =>
                        setSession((prev) => ({ ...prev, questionCount: cnt }))
                      }
                      className={`rounded py-1.5 font-mono text-xs font-medium tabular-nums transition-colors ${
                        active
                          ? 'bg-[#FFFFFF] text-[#456FE8] shadow-xs'
                          : 'text-[#64748B] hover:text-[#252B36]'
                      }`}
                    >
                      {cnt} Qs
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11px] text-[#64748B]">
                No duplicate questions; instant explanations after every answer.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8EBF0] pt-4">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B]">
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
                  className="rounded border border-[#E8EBF0] bg-[#F7F8FA] px-1.5 py-0.5 text-[#64748B]"
                >
                  {t}
                </span>
              ))}
            </div>

            <button
              onClick={() => startQuiz()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-[#456FE8] px-4 text-xs font-medium text-white transition-colors hover:bg-[#355DD0]"
            >
              <Shuffle className="h-3.5 w-3.5" strokeWidth={1.75} />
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
      <div className="mx-auto max-w-[960px] space-y-4 p-4 sm:p-6">
        <SurfacePanel className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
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
              </div>
              <h1 className="mt-2 text-lg font-semibold text-[#252B36]">
                Quiz Complete
              </h1>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Review your score breakdown and explanations below, or retry missed questions.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 rounded-lg border border-[#E8EBF0] bg-[#F7F8FA] px-4 py-2.5">
                <Award className="h-5 w-5 text-[#456FE8]" strokeWidth={1.6} />
                <div>
                  <div className="font-mono text-lg font-semibold tabular-nums text-[#252B36]">
                    {breakdown.percentage}%
                  </div>
                  <div className="font-mono text-[11px] tabular-nums text-[#64748B]">
                    {breakdown.correct} / {breakdown.total} correct
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Score Breakdown Tiles */}
          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-[#E8EBF0] pt-4 text-xs">
            <div className="rounded-md border border-[#E8EBF0] bg-[#F7F8FA] p-3">
              <div className="text-[#64748B]">Score</div>
              <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#456FE8]">
                {breakdown.percentage}%
              </div>
            </div>
            <div className="rounded-md border border-[#16A085]/25 bg-[#ECFDF8] p-3">
              <div className="text-[#117A65]">Correct answers</div>
              <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#117A65]">
                {breakdown.correct}
              </div>
            </div>
            <div className="rounded-md border border-[#DC626B]/25 bg-[#FEF2F3] p-3">
              <div className="text-[#BE3B46]">Incorrect answers</div>
              <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#BE3B46]">
                {incorrectQuestions.length}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E8EBF0] pt-4">
            {incorrectQuestions.length > 0 && (
              <button
                onClick={retryIncorrectQuestions}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#456FE8] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#355DD0]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.6} />
                <span>Retry {incorrectQuestions.length} incorrect</span>
              </button>
            )}
            <button
              onClick={() => startQuiz()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#D9DEE7] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#252B36] transition-colors hover:bg-[#F1F3F6]"
            >
              <Shuffle className="h-3.5 w-3.5 text-[#456FE8]" strokeWidth={1.6} />
              <span>Retry full quiz (new order)</span>
            </button>
            <button
              onClick={resetToSetup}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E8EBF0] bg-[#F7F8FA] px-3 text-xs text-[#64748B] hover:text-[#252B36]"
            >
              Change settings
            </button>
          </div>
        </SurfacePanel>

        {/* Answer Review List */}
        <SurfacePanel className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8EBF0] pb-2.5">
            <h2 className="text-xs font-semibold text-[#252B36]">
              Answer review ({displayedReview.length})
            </h2>
            <div className="flex items-center rounded-md border border-[#E8EBF0] bg-[#F1F3F6] p-0.5 text-[11px]">
              <button
                onClick={() => setReviewFilter('incorrect')}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  reviewFilter === 'incorrect'
                    ? 'bg-[#FFFFFF] text-[#BE3B46] shadow-xs'
                    : 'text-[#64748B] hover:text-[#252B36]'
                }`}
              >
                Incorrect ({incorrectQuestions.length})
              </button>
              <button
                onClick={() => setReviewFilter('all')}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  reviewFilter === 'all'
                    ? 'bg-[#FFFFFF] text-[#456FE8] shadow-xs'
                    : 'text-[#64748B] hover:text-[#252B36]'
                }`}
              >
                All ({session.questions.length})
              </button>
            </div>
          </div>

          {displayedReview.length === 0 ? (
            <div className="rounded-md border border-[#16A085]/30 bg-[#ECFDF8] p-3 text-xs text-[#117A65]">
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
                    className="space-y-1.5 rounded-md border border-[#E8EBF0] bg-[#F7F8FA] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-[#64748B]">
                        {q.topic} · {q.difficulty}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          right ? 'text-[#117A65]' : 'text-[#BE3B46]'
                        }`}
                      >
                        {right ? (
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" strokeWidth={1.6} />
                        )}
                        {right ? 'Correct' : 'Incorrect'}
                      </span>
                    </div>
                    <div className="font-medium text-[#252B36]">{q.question}</div>
                    {!right && (
                      <div className="text-[#BE3B46]">
                        Your answer:{' '}
                        {chosen !== undefined ? q.options[chosen] : 'Unanswered'}
                      </div>
                    )}
                    <div className="text-[#117A65]">
                      Correct answer: {q.options[q.correctIndex]}
                    </div>
                    <p className="text-[#64748B]">{q.explanation}</p>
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
    <div className="mx-auto max-w-[960px] space-y-4 p-4 sm:p-6">
      {/* Progress Header */}
      <SurfacePanel className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <StatusBadge tone="info">{session.difficulty}</StatusBadge>
            <span className="font-mono text-xs tabular-nums text-[#252B36]">
              Question {session.currentIndex + 1} of {session.questions.length}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs tabular-nums text-[#64748B]">
              Score{' '}
              <strong className="text-[#16A085]">{breakdown.correct}</strong> /{' '}
              {breakdown.answered} answered
            </span>
            <button
              onClick={() => startQuiz()}
              title="Restart with freshly shuffled questions"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-[#D9DEE7] bg-[#FFFFFF] px-2.5 text-xs text-[#64748B] hover:bg-[#F1F3F6] hover:text-[#252B36]"
            >
              <RotateCcw className="h-3 w-3" strokeWidth={1.6} />
              <span>Restart</span>
            </button>
            <button
              onClick={resetToSetup}
              className="h-7 rounded-md border border-[#E8EBF0] bg-[#F7F8FA] px-2.5 text-xs text-[#64748B] hover:text-[#252B36]"
            >
              Setup
            </button>
          </div>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded bg-[#E8EBF0]">
          <div
            className="h-full bg-[#456FE8] transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </SurfacePanel>

      {/* Active Question Card */}
      {currentQuestion && (
        <SurfacePanel className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <StatusBadge tone="neutral">{currentQuestion.topic}</StatusBadge>
            <span className="font-mono text-[11px] tabular-nums text-[#94A3B8]">
              #{session.currentIndex + 1}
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
                'border-[#E8EBF0] bg-[#F7F8FA] text-[#252B36] hover:border-[#D9DEE7] hover:bg-[#F1F3F6]';
              if (isAnswered) {
                if (idx === currentQuestion.correctIndex) {
                  cls = 'border-[#16A085] bg-[#ECFDF8] font-medium text-[#117A65]';
                } else if (selected) {
                  cls = 'border-[#DC626B] bg-[#FEF2F3] font-medium text-[#BE3B46]';
                } else {
                  cls = 'border-[#E8EBF0] bg-[#F7F8FA] text-[#94A3B8]';
                }
              }

              return (
                <button
                  key={`${currentQuestion.id}-${idx}`}
                  disabled={isAnswered}
                  onClick={() => selectAnswer(currentQuestion.id, idx)}
                  className={`flex w-full items-start gap-2.5 rounded-md border p-3 text-left text-xs transition-colors ${cls}`}
                >
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-current/20 font-mono text-[11px] font-semibold">
                    {letter}
                  </span>
                  <span className="leading-relaxed">{opt}</span>
                </button>
              );
            })}
          </div>

          {isAnswered && (
            <div
              className={`flex items-start gap-2 rounded-md border p-3 text-xs ${
                isCurrentCorrect
                  ? 'border-[#16A085]/35 bg-[#ECFDF8] text-[#117A65]'
                  : 'border-[#DC626B]/35 bg-[#FEF2F3] text-[#BE3B46]'
              }`}
            >
              {isCurrentCorrect ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0"
                  strokeWidth={1.6}
                />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} />
              )}
              <div>
                <div className="font-medium">
                  {isCurrentCorrect ? 'Correct answer' : 'Incorrect answer'}
                </div>
                <p className="mt-0.5 leading-relaxed text-[#252B36]">
                  {currentQuestion.explanation}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EBF0] pt-3">
            <button
              onClick={() =>
                setSession((prev) => ({
                  ...prev,
                  currentIndex: Math.max(0, prev.currentIndex - 1),
                }))
              }
              disabled={session.currentIndex === 0}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-[#D9DEE7] bg-[#FFFFFF] px-3 text-xs text-[#64748B] hover:bg-[#F1F3F6] hover:text-[#252B36] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.6} />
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
                  className="inline-flex h-8 items-center gap-1 rounded-md bg-[#456FE8] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#355DD0] disabled:opacity-40"
                >
                  <span>Next question</span>
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.6} />
                </button>
              ) : (
                <button
                  onClick={finishQuiz}
                  disabled={!isAnswered}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#16A085] px-4 text-xs font-medium text-white transition-colors hover:bg-[#117A65] disabled:opacity-40"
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
