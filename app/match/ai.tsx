import { useEffect, useState, useRef } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  View as RNView,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { Text, View } from '@/components/Themed';
import { AVATARS } from '@/constants/avatars';
import {
  Level,
  Question,
  ShuffledQuestion,
  AnswerResult,
  shuffleQuestion,
  simulateAiAnswer,
  getInstruction,
  normalizeCorrectIndex,
} from '@/types/questions';

const QUESTIONS_PER_MATCH = 5;
const TIME_LIMIT_SEC = 20;


function SentenceWithHighlight({
  sentence,
  target,
}: {
  sentence?: string;
  target?: string;
}) {
  if (!sentence || !target) {
    return <Text style={styles.sentence}>{sentence ?? '—'}</Text>;
  }

  const index = sentence.indexOf(target);
  if (index === -1) {
    return <Text style={styles.sentence}>{sentence}</Text>;
  }

  const before = sentence.slice(0, index);
  const match = sentence.slice(index, index + target.length);
  const after = sentence.slice(index + target.length);

  return (
    <Text style={styles.sentence}>
      {before}
      <Text style={styles.sentenceHighlight}>{match}</Text>
      {after}
    </Text>
  );
}

export default function AiMatchScreen() {
  const { level } = useLocalSearchParams<{ level: Level }>();
  const [avatarId, setAvatarId] = useState<string>('inu_01');
  const [questions, setQuestions] = useState<ShuffledQuestion[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [timeRemaining, setTimeRemaining] = useState<number>(TIME_LIMIT_SEC);
  const [userAnswerIndex, setUserAnswerIndex] = useState<number | null>(null);
  const [userAnswerTimeMs, setUserAnswerTimeMs] = useState<number>(0);
  const [aiAnswerIndex, setAiAnswerIndex] = useState<number | null>(null);
  const [aiAnswerTimeMs, setAiAnswerTimeMs] = useState<number>(0);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [results, setResults] = useState<AnswerResult[]>([]);

  const questionStartTimeRef = useRef<number>(Date.now());
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const aiTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const aiResultRef = useRef<{ answerIndex: number; answerTimeMs: number } | null>(null);

  useEffect(() => {
    const loadAvatar = async () => {
      try {
        const stored = await AsyncStorage.getItem('profile.avatarId');
        if (stored) {
          setAvatarId(stored);
        }
      } catch (error) {
        console.warn('Error loading avatar:', error);
      }
    };

    const loadQuestions = async () => {
      try {
        setLoading(true);
        setError(null);

        // Load manifest to get file name
        const manifestResponse = await fetch('/data/manifest.json');
        if (!manifestResponse.ok) {
          throw new Error('Failed to load manifest');
        }
        const manifest = await manifestResponse.json();
        const levelInfo = manifest.levels?.[level as Level];
        if (!levelInfo) {
          throw new Error(`No data found for level ${level}`);
        }

        // Load questions
        const questionsResponse = await fetch(`/data/${levelInfo.file}`);
        if (!questionsResponse.ok) {
          throw new Error('Failed to load questions');
        }
        const allQuestions = (await questionsResponse.json()) as Question[];

        // Pick 5 random questions
        const selectedQuestions = [...allQuestions]
          .sort(() => Math.random() - 0.5)
          .slice(0, QUESTIONS_PER_MATCH);

        // Shuffle each question with constraint: avoid same shuffledCorrectIndex appearing >2 times
        const shuffled: ShuffledQuestion[] = [];
        const correctIndexCounts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };

        for (const q of selectedQuestions) {
          let shuffledQ: ShuffledQuestion | null = null;
          let attempts = 0;
          const maxAttempts = 10;

          // Try to shuffle until constraint is met (or max attempts)
          while (attempts < maxAttempts) {
            shuffledQ = shuffleQuestion(q);
            const correctIdx = shuffledQ.shuffledCorrectIndex;

            // Check if this position would exceed 2 occurrences
            if (correctIndexCounts[correctIdx] < 2) {
              correctIndexCounts[correctIdx]++;
              break;
            }

            attempts++;
            shuffledQ = null;
          }

          // If we couldn't satisfy constraint after max attempts, use the last shuffle anyway
          if (!shuffledQ) {
            shuffledQ = shuffleQuestion(q);
            const correctIdx = shuffledQ.shuffledCorrectIndex;
            correctIndexCounts[correctIdx]++;
          }

          shuffled.push(shuffledQ);
        }

        // Debug log: print shuffled questions info
        if (__DEV__) {
          console.log('=== MATCH QUESTIONS DEBUG ===');
          shuffled.forEach((q, idx) => {
            const originalChoices = [q.choice1, q.choice2, q.choice3, q.choice4].filter(
              (c): c is string => !!c,
            );
            const originalCorrectIdx = normalizeCorrectIndex(q.correct_index);
            console.log(`Q${idx + 1} (${q.id}):`);
            console.log(`  Original: [${originalChoices.join(', ')}]`);
            console.log(`  Original correctIndex: ${originalCorrectIdx} -> "${originalChoices[originalCorrectIdx]}"`);
            console.log(`  Shuffled: [${q.shuffledOptions.join(', ')}]`);
            console.log(`  Shuffled correctIndex: ${q.shuffledCorrectIndex} -> "${q.shuffledOptions[q.shuffledCorrectIndex]}"`);
          });
          console.log('Correct index distribution:', correctIndexCounts);
        }

        setQuestions(shuffled);
      } catch (error: any) {
        setError(error.message || 'Failed to load questions');
        console.error('Error loading questions:', error);
      } finally {
        setLoading(false);
      }
    };

    loadAvatar();
    loadQuestions();
  }, [level]);

  useEffect(() => {
    if (loading || questions.length === 0 || currentQuestionIndex >= questions.length) {
      return;
    }

    // Reset state for new question
    setTimeRemaining(TIME_LIMIT_SEC);
    setUserAnswerIndex(null);
    setUserAnswerTimeMs(0);
    setAiAnswerIndex(null);
    setAiAnswerTimeMs(0);
    setIsLocked(false);
    questionStartTimeRef.current = Date.now();

    // Start timer
    timerIntervalRef.current = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          // Time's up - auto-lock with no answer
          handleAnswer(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    // Simulate AI answer
    const currentQuestion = questions[currentQuestionIndex];
    const aiResult = simulateAiAnswer(currentQuestion, level as Level);
    aiResultRef.current = aiResult; // Store for immediate access
    aiTimeoutRef.current = setTimeout(() => {
      setAiAnswerIndex(aiResult.answerIndex);
      setAiAnswerTimeMs(aiResult.answerTimeMs);
    }, aiResult.answerTimeMs);

    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
      if (aiTimeoutRef.current) {
        clearTimeout(aiTimeoutRef.current);
      }
    };
  }, [currentQuestionIndex, questions, loading, level]);

  const handleAnswer = (selectedIndex: number | null) => {
    if (isLocked) return;

    setIsLocked(true);
    const answerTime = Date.now() - questionStartTimeRef.current;
    setUserAnswerTimeMs(answerTime);

    if (selectedIndex !== null) {
      setUserAnswerIndex(selectedIndex);
    }

    // Wait a moment to show feedback, then move to next question
    // Use ref for AI result to avoid stale closure issues
    setTimeout(() => {
      const currentQuestion = questions[currentQuestionIndex];
      const aiResult = aiResultRef.current;
      const finalAiIndex = aiAnswerIndex ?? aiResult?.answerIndex ?? currentQuestion.shuffledCorrectIndex;
      const finalAiTime = aiAnswerTimeMs || aiResult?.answerTimeMs || 20000;
      
      const isUserCorrect =
        selectedIndex !== null && selectedIndex === currentQuestion.shuffledCorrectIndex;
      const isAiCorrect = finalAiIndex === currentQuestion.shuffledCorrectIndex;

      const result: AnswerResult = {
        questionId: currentQuestion.id,
        question: currentQuestion,
        userAnswerIndex: selectedIndex ?? -1,
        userAnswerTimeMs: answerTime,
        aiAnswerIndex: finalAiIndex,
        aiAnswerTimeMs: finalAiTime,
        isUserCorrect,
        isAiCorrect,
      };

      // Debug log for answer
      if (__DEV__) {
        console.log(`=== Q${currentQuestionIndex + 1} ANSWER ===`);
        console.log(`  User selectedIndex: ${selectedIndex ?? 'null'} -> ${selectedIndex !== null ? currentQuestion.shuffledOptions[selectedIndex] : 'no answer'}`);
        console.log(`  User isCorrect: ${isUserCorrect}`);
        console.log(`  AI selectedIndex: ${finalAiIndex} -> ${currentQuestion.shuffledOptions[finalAiIndex]}`);
        console.log(`  AI isCorrect: ${isAiCorrect}`);
        console.log(`  Correct index: ${currentQuestion.shuffledCorrectIndex} -> "${currentQuestion.shuffledOptions[currentQuestion.shuffledCorrectIndex]}"`);
      }

      const newResults = [...results, result];
      setResults(newResults);

      if (currentQuestionIndex + 1 < questions.length) {
        setCurrentQuestionIndex(currentQuestionIndex + 1);
      } else {
        // All questions done - navigate to result
        router.push({
          pathname: '/result',
          params: {
            results: JSON.stringify(newResults),
            level: level as string,
          },
        });
      }
    }, 1500); // Show feedback for 1.5 seconds
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" />
        <Text style={styles.loadingText}>Loading match...</Text>
      </View>
    );
  }

  if (error || questions.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{error || 'No questions available'}</Text>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>Back to Home</Text>
        </Pressable>
      </View>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];
  const userAvatar = AVATARS.find((a) => a.id === avatarId) ?? AVATARS[3]; // inu_01 default
  const aiAvatar = AVATARS.find((a) => a.id === 'dokuro_01') ?? AVATARS[1];

  const showFeedback = isLocked && userAnswerIndex !== null;
  const isUserCorrect = showFeedback && userAnswerIndex === currentQuestion.shuffledCorrectIndex;

  return (
    <View style={styles.container}>
      <RNView style={styles.header}>
        <RNView style={styles.playerRow}>
          <Image source={userAvatar.src} style={styles.avatarSmall} />
          <Text style={styles.playerLabel}>You</Text>
        </RNView>
        <RNView style={styles.timerContainer}>
          <Text style={[styles.timer, timeRemaining <= 5 && styles.timerUrgent]}>
            {timeRemaining}s
          </Text>
        </RNView>
        <RNView style={styles.playerRow}>
          <Text style={styles.playerLabel}>AI</Text>
          <Image source={aiAvatar.src} style={styles.avatarSmall} />
        </RNView>
      </RNView>

      <RNView style={styles.progressBar}>
        <RNView
          style={[
            styles.progressFill,
            { width: `${((currentQuestionIndex + 1) / QUESTIONS_PER_MATCH) * 100}%` },
          ]}
        />
      </RNView>

      <Text style={styles.questionNumber}>
        Question {currentQuestionIndex + 1} of {QUESTIONS_PER_MATCH}
      </Text>

      <Text style={styles.instruction}>{getInstruction(currentQuestion.type)}</Text>

      <SentenceWithHighlight
        sentence={currentQuestion.sentence_jp}
        target={currentQuestion.target_text}
      />

      <RNView style={styles.optionsContainer}>
        {currentQuestion.shuffledOptions.map((option, index) => {
          const isSelected = userAnswerIndex === index;
          const isCorrect = index === currentQuestion.shuffledCorrectIndex;
          const showCorrect = showFeedback && isCorrect;
          const showWrong = showFeedback && isSelected && !isCorrect;

          return (
            <Pressable
              key={index}
              onPress={() => handleAnswer(index)}
              disabled={isLocked}
              style={[
                styles.optionButton,
                isSelected && styles.optionButtonSelected,
                showCorrect && styles.optionButtonCorrect,
                showWrong && styles.optionButtonWrong,
                isLocked && styles.optionButtonDisabled,
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  isSelected && styles.optionTextSelected,
                  showCorrect && styles.optionTextCorrect,
                  showWrong && styles.optionTextWrong,
                ]}
              >
                {option}
              </Text>
            </Pressable>
          );
        })}
      </RNView>

      {showFeedback && (
        <RNView style={styles.feedbackContainer}>
          <Text style={[styles.feedbackText, isUserCorrect && styles.feedbackTextCorrect]}>
            {isUserCorrect ? 'Correct!' : 'Wrong'}
          </Text>
        </RNView>
      )}

      {aiAnswerIndex !== null && (
        <RNView style={styles.aiStatusContainer}>
          <Text style={styles.aiStatusText}>AI answered</Text>
        </RNView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    gap: 16,
  },
  loadingText: {
    marginTop: 16,
    textAlign: 'center',
  },
  errorText: {
    color: '#dc2626',
    textAlign: 'center',
    marginBottom: 16,
  },
  backButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#2563eb',
    alignSelf: 'center',
  },
  backButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  avatarSmall: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  playerLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  timerContainer: {
    alignItems: 'center',
  },
  timer: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  timerUrgent: {
    color: '#dc2626',
  },
  progressBar: {
    height: 4,
    backgroundColor: '#e5e7eb',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#2563eb',
  },
  questionNumber: {
    fontSize: 14,
    opacity: 0.7,
    textAlign: 'center',
  },
  instruction: {
    fontSize: 16,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 8,
  },
  sentence: {
    fontSize: 20,
    textAlign: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  sentenceHighlight: {
    textDecorationLine: 'underline',
    fontWeight: '600',
  },
  optionsContainer: {
    gap: 12,
    marginTop: 16,
  },
  optionButton: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#d1d5db',
  },
  optionButtonSelected: {
    borderColor: '#2563eb',
    backgroundColor: '#dbeafe',
  },
  optionButtonCorrect: {
    borderColor: '#16a34a',
    backgroundColor: '#dcfce7',
  },
  optionButtonWrong: {
    borderColor: '#dc2626',
    backgroundColor: '#fee2e2',
  },
  optionButtonDisabled: {
    opacity: 0.6,
  },
  optionText: {
    fontSize: 16,
  },
  optionTextSelected: {
    fontWeight: '600',
    color: '#2563eb',
  },
  optionTextCorrect: {
    fontWeight: '600',
    color: '#16a34a',
  },
  optionTextWrong: {
    fontWeight: '600',
    color: '#dc2626',
  },
  feedbackContainer: {
    alignItems: 'center',
    marginTop: 8,
  },
  feedbackText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#dc2626',
  },
  feedbackTextCorrect: {
    color: '#16a34a',
  },
  aiStatusContainer: {
    alignItems: 'center',
    marginTop: 8,
  },
  aiStatusText: {
    fontSize: 12,
    opacity: 0.7,
  },
});
