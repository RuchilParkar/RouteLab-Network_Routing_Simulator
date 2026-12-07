export type QuizDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type QuizTopic =
  | 'Graph Theory'
  | 'Dijkstra'
  | 'Bellman-Ford'
  | 'BFS'
  | 'DFS'
  | 'Shortest Paths'
  | 'Network Routing'
  | 'Complexity';

export interface QuizQuestion {
  id: string;
  topic: QuizTopic;
  difficulty: QuizDifficulty;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface PreparedQuizQuestion {
  id: string;
  topic: QuizTopic;
  difficulty: QuizDifficulty;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuizBreakdown {
  total: number;
  answered: number;
  correct: number;
  incorrect: number;
  percentage: number;
}

const VALID_DIFFICULTIES = new Set<QuizDifficulty>([
  'Beginner',
  'Intermediate',
  'Advanced',
]);

/** Validates that a question is a complete 4-option MCQ with exactly one valid answer. */
export function validateQuizQuestion(q: QuizQuestion): boolean {
  if (!q || typeof q !== 'object') return false;
  if (typeof q.id !== 'string' || q.id.trim().length === 0) return false;
  if (!VALID_DIFFICULTIES.has(q.difficulty)) return false;
  if (typeof q.question !== 'string' || q.question.trim().length === 0) return false;
  if (typeof q.explanation !== 'string' || q.explanation.trim().length === 0) return false;
  if (!Array.isArray(q.options) || q.options.length !== 4) return false;

  const normalized = new Set<string>();
  for (const opt of q.options) {
    if (typeof opt !== 'string' || opt.trim().length === 0) return false;
    const key = opt.trim().toLowerCase();
    if (normalized.has(key)) return false;
    normalized.add(key);
  }

  if (
    typeof q.correctIndex !== 'number' ||
    !Number.isInteger(q.correctIndex) ||
    q.correctIndex < 0 ||
    q.correctIndex > 3
  ) {
    return false;
  }

  return true;
}

export function shuffleArray<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Shuffles a question's 4 options and remaps correctIndex accurately without mutating source data. */
export function shuffleQuestionOptions(
  q: QuizQuestion,
  rng: () => number = Math.random
): PreparedQuizQuestion {
  const tagged = q.options.map((text, idx) => ({
    text,
    isCorrect: idx === q.correctIndex,
  }));
  const shuffled = shuffleArray(tagged, rng);
  const newCorrectIndex = shuffled.findIndex((item) => item.isCorrect);
  return {
    id: q.id,
    topic: q.topic,
    difficulty: q.difficulty,
    question: q.question,
    options: shuffled.map((item) => item.text),
    correctIndex: newCorrectIndex,
    explanation: q.explanation,
  };
}

/** Filters valid questions by difficulty, deduplicates, shuffles order and options, and slices requested count. */
export function buildQuizQuestions(
  bank: readonly QuizQuestion[],
  difficulty: QuizDifficulty,
  count: number,
  rng: () => number = Math.random
): PreparedQuizQuestion[] {
  const seenIds = new Set<string>();
  const seenPrompts = new Set<string>();

  const validFiltered: QuizQuestion[] = [];
  for (const q of bank) {
    if (!validateQuizQuestion(q)) continue;
    if (q.difficulty !== difficulty) continue;
    const idKey = q.id.trim();
    const promptKey = q.question.trim().toLowerCase();
    if (seenIds.has(idKey) || seenPrompts.has(promptKey)) continue;
    seenIds.add(idKey);
    seenPrompts.add(promptKey);
    validFiltered.push(q);
  }

  const targetCount = Math.max(1, Math.min(count, validFiltered.length));
  const picked = shuffleArray(validFiltered, rng).slice(0, targetCount);
  return picked.map((q) => shuffleQuestionOptions(q, rng));
}

export function computeQuizBreakdown(
  questions: readonly PreparedQuizQuestion[],
  answers: Record<string, number>
): QuizBreakdown {
  const total = questions.length;
  let answered = 0;
  let correct = 0;

  for (const q of questions) {
    const chosen = answers[q.id];
    if (typeof chosen === 'number' && Number.isInteger(chosen)) {
      answered++;
      if (chosen === q.correctIndex) {
        correct++;
      }
    }
  }

  const incorrect = answered - correct;
  const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { total, answered, correct, incorrect, percentage };
}
