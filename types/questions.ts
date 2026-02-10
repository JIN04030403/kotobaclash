export type Level = 'N6' | 'N5' | 'N4' | 'N3' | 'N2' | 'N1';

export type QuestionType =
  | 'reading'
  | 'meaning'
  | 'paraphrase'
  | 'fill_word'
  | 'fill_particle'
  | 'kanji';

export type Question = {
  id: string;
  level: Level;
  type: QuestionType;
  sentence_jp?: string;
  target_text?: string;
  target_occurrence?: string | number;
  choice1?: string;
  choice2?: string;
  choice3?: string;
  choice4?: string;
  correct_index?: string | number;
  meaning_en?: string;
  meaning_fr?: string;
  takeaway_en?: string;
  takeaway_fr?: string;
  example_jp?: string;
  example_en?: string;
  example_fr?: string;
  more_en_1?: string;
  more_fr_1?: string;
  more_en_2?: string;
  more_fr_2?: string;
  tags?: string;
};

export type ShuffledQuestion = Question & {
  shuffledOptions: string[];
  shuffledCorrectIndex: number;
};

export type AnswerResult = {
  questionId: string;
  question: ShuffledQuestion;
  userAnswerIndex: number;
  userAnswerTimeMs: number;
  aiAnswerIndex: number;
  aiAnswerTimeMs: number;
  isUserCorrect: boolean;
  isAiCorrect: boolean;
};

export function getInstruction(type: QuestionType | string | undefined): string {
  switch (type) {
    case 'reading':
      return 'Choose the best reading for the underlined word.';
    case 'meaning':
      return 'Choose the closest meaning.';
    case 'paraphrase':
      return 'Choose the sentence with the same meaning.';
    case 'fill_word':
      return 'Choose the best word to fill the blank.';
    case 'fill_particle':
      return 'Choose the best particle to fill the blank.';
    case 'kanji':
      return 'Choose the best kanji spelling.';
    default:
      return 'Choose the best answer.';
  }
}

/**
 * Normalizes correct_index to 0-based (0-3).
 * Handles both current format (0-3) and legacy format (1-4).
 * Throws error if out of valid range.
 */
export function normalizeCorrectIndex(
  correctIndex: string | number | undefined | null,
): number {
  if (correctIndex === undefined || correctIndex === null || correctIndex === '') {
    throw new Error('correct_index is missing');
  }

  const num = typeof correctIndex === 'string' ? parseInt(correctIndex, 10) : correctIndex;

  if (isNaN(num)) {
    throw new Error(`Invalid correct_index: ${correctIndex} (not a number)`);
  }

  // Handle legacy format (1-4) by converting to 0-3
  if (num >= 1 && num <= 4) {
    return num - 1;
  }

  // Handle current format (0-3)
  if (num >= 0 && num <= 3) {
    return num;
  }

  // Out of range
  throw new Error(`Invalid correct_index: ${num} (must be 0-3 or 1-4)`);
}

/**
 * Fisher-Yates shuffle algorithm for unbiased random shuffling
 */
function fisherYatesShuffle<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function shuffleQuestion(question: Question): ShuffledQuestion {
  // Build original options array (filter empty)
  const choices = [
    question.choice1,
    question.choice2,
    question.choice3,
    question.choice4,
  ].filter((opt): opt is string => !!opt && opt.length > 0);

  if (choices.length === 0) {
    throw new Error('Question has no valid choices');
  }

  // Normalize correct_index first (handles 0-3 and 1-4 legacy)
  const correctIndex = normalizeCorrectIndex(question.correct_index);

  // Validate correctIndex is within bounds
  if (correctIndex >= choices.length) {
    throw new Error(
      `Invalid correct_index ${correctIndex}: only ${choices.length} choices available`,
    );
  }

  // Store the correct option text BEFORE shuffling
  const correctText = choices[correctIndex];

  // Shuffle a copy of the options using Fisher-Yates
  const shuffledOptions = fisherYatesShuffle(choices);

  // Recompute the correct index after shuffle
  const shuffledCorrectIndex = shuffledOptions.indexOf(correctText);

  if (shuffledCorrectIndex < 0) {
    throw new Error('Failed to find correct answer in shuffled array');
  }

  return {
    ...question,
    shuffledOptions,
    shuffledCorrectIndex,
  };
}

export function simulateAiAnswer(
  question: ShuffledQuestion,
  level: Level,
): { answerIndex: number; answerTimeMs: number } {
  // AI accuracy ranges per level
  const accuracyRanges: Record<Level, [number, number]> = {
    N6: [0.55, 0.7],
    N5: [0.65, 0.8],
    N4: [0.7, 0.85],
    N3: [0.75, 0.9],
    N2: [0.8, 0.93],
    N1: [0.85, 0.97],
  };

  // AI reaction time ranges per level (in seconds, converted to ms)
  // Slower, more human-like reaction times
  const timeLimitMs = 20 * 1000; // 20 seconds
  const timeRanges: Record<Level, [number, number]> = {
    N6: [2.5, Math.min(5.5, (timeLimitMs - 300) / 1000)],
    N5: [2.0, Math.min(5.0, (timeLimitMs - 300) / 1000)],
    N4: [1.8, Math.min(4.5, (timeLimitMs - 300) / 1000)],
    N3: [1.5, Math.min(4.0, (timeLimitMs - 300) / 1000)],
    N2: [1.2, Math.min(3.5, (timeLimitMs - 300) / 1000)],
    N1: [1.0, Math.min(3.0, (timeLimitMs - 300) / 1000)],
  };

  const [minAcc, maxAcc] = accuracyRanges[level];
  const [minTime, maxTime] = timeRanges[level];

  // Random accuracy and time within range
  const accuracy = minAcc + Math.random() * (maxAcc - minAcc);
  let answerTimeMs = Math.floor((minTime + Math.random() * (maxTime - minTime)) * 1000);
  
  // Cap at (timeLimitMs - 300)
  answerTimeMs = Math.min(answerTimeMs, timeLimitMs - 300);

  // Determine if AI is correct
  const isCorrect = Math.random() < accuracy;

  if (isCorrect) {
    return {
      answerIndex: question.shuffledCorrectIndex,
      answerTimeMs,
    };
  } else {
    // Choose a wrong option
    const wrongOptions = question.shuffledOptions
      .map((_, idx) => idx)
      .filter((idx) => idx !== question.shuffledCorrectIndex);
    const randomWrongIndex = wrongOptions[Math.floor(Math.random() * wrongOptions.length)];
    return {
      answerIndex: randomWrongIndex,
      answerTimeMs,
    };
  }
}
