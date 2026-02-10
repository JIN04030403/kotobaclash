import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View as RNView,
} from 'react-native';

import { Text, View } from '@/components/Themed';
import { supabase } from '@/lib/supabase';
import type { Level, Question, ShuffledQuestion } from '@/types/questions';
import { shuffleQuestion, getInstruction } from '@/types/questions';
import type { PvpEventPayload, PvpStartPayload, PvpAnswerPayload } from '@/types/pvp';

const QUESTIONS_PER_MATCH = 5;
const TIME_LIMIT_SEC = 20;

type Params = {
  roomId: string;
  role?: 'host' | 'guest';
  level?: Level;
};

type PlayerAnswers = {
  [qIndex: number]: {
    selectedIndex: number | null;
    tMs: number;
  };
};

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

export default function FriendPvpMatchScreen() {
  const { roomId, role, level } = useLocalSearchParams<Params>();
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [opponentLeft, setOpponentLeft] = useState<boolean>(false);

  const [channelJoined, setChannelJoined] = useState<boolean>(false);
  const [participants, setParticipants] = useState<string[]>([]);
  const [matchConfig, setMatchConfig] = useState<PvpStartPayload | null>(null);
  const [questions, setQuestions] = useState<ShuffledQuestion[]>([]);

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [timeRemaining, setTimeRemaining] = useState<number>(TIME_LIMIT_SEC);
  const [userAnswerIndex, setUserAnswerIndex] = useState<number | null>(null);
  const [isLocked, setIsLocked] = useState<boolean>(false);

  const [myAnswers, setMyAnswers] = useState<PlayerAnswers>({});
  const [opponentAnswers, setOpponentAnswers] = useState<PlayerAnswers>({});

  const playerIdRef = useRef<string>(
    `player_${Math.random().toString(36).slice(2, 10)}`,
  );
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const questionStartTimeRef = useRef<number>(Date.now());
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const hasStartedRef = useRef<boolean>(false);

  const isHost = role === 'host';

  const effectiveLevel: Level | null = useMemo(() => {
    if (matchConfig) return matchConfig.level;
    if (isHost && level) return level;
    return null;
  }, [matchConfig, isHost, level]);

  useEffect(() => {
    if (!supabase) {
      setError('Supabase is not configured. Please set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.');
      setLoading(false);
      return;
    }

    if (!roomId) {
      setError('Missing roomId');
      setLoading(false);
      return;
    }

    const channel = supabase.channel(`room:${roomId}`, {
      config: { presence: { key: playerIdRef.current } },
    });
    channelRef.current = channel;

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const memberIds = Object.keys(state);
        setParticipants(memberIds);

        if (__DEV__) {
          console.log('[PvP] Presence sync', memberIds);
        }

        if (memberIds.length < 2 && hasStartedRef.current) {
          setOpponentLeft(true);
        }
      })
      .on('broadcast', { event: 'pvp' }, ({ payload }) => {
        const data = payload as PvpEventPayload;
        if (data.type === 'start') {
          const startPayload = data as PvpStartPayload;
          if (__DEV__) {
            console.log('[PvP] Received start', startPayload);
          }
          hasStartedRef.current = true;
          setMatchConfig(startPayload);
          loadQuestionsForMatch(startPayload).catch((e) => {
            console.error('Error loading questions for match:', e);
            setError('Failed to load questions for match.');
          });
        } else if (data.type === 'answer') {
          const answerPayload = data as PvpAnswerPayload;
          if (answerPayload.playerId === playerIdRef.current) return;
          setOpponentAnswers((prev) => ({
            ...prev,
            [answerPayload.qIndex]: {
              selectedIndex: answerPayload.selectedIndex,
              tMs: answerPayload.tMs,
            },
          }));
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          setChannelJoined(true);
          await channel.track({ joinedAt: new Date().toISOString() });
          setLoading(false);
        }
      });

    return () => {
      if (channelRef.current) {
        channelRef.current.unsubscribe();
      }
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  useEffect(() => {
    if (
      !hasStartedRef.current &&
      isHost &&
      channelJoined &&
      participants.length === 2 &&
      !matchConfig &&
      effectiveLevel
    ) {
      // Host auto-starts when 2 players are present
      void hostStartMatch(effectiveLevel);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelJoined, participants, isHost, effectiveLevel, matchConfig]);

  async function hostStartMatch(levelToUse: Level) {
    try {
      if (!supabase) return;

      // Load manifest and level file to pick 5 question IDs
      const manifestRes = await fetch('/data/manifest.json');
      if (!manifestRes.ok) {
        throw new Error('Failed to load manifest');
      }
      const manifest = await manifestRes.json();
      const levelInfo = manifest.levels?.[levelToUse];
      if (!levelInfo) throw new Error(`No data found for level ${levelToUse}`);

      const questionsRes = await fetch(`/data/${levelInfo.file}`);
      if (!questionsRes.ok) throw new Error('Failed to load questions');
      const allQuestions = (await questionsRes.json()) as Question[];

      const selected = [...allQuestions]
        .sort(() => Math.random() - 0.5)
        .slice(0, QUESTIONS_PER_MATCH);
      const questionIds = selected.map((q) => q.id);

      const seed = Math.random().toString(36).slice(2, 10);
      const payload: PvpStartPayload = {
        type: 'start',
        level: levelToUse,
        questionIds,
        seed,
      };

      hasStartedRef.current = true;
      setMatchConfig(payload);
      await loadQuestionsForMatch(payload);

      channelRef.current?.send({
        type: 'broadcast',
        event: 'pvp',
        payload,
      });
    } catch (e: any) {
      console.error('[PvP] hostStartMatch error', e);
      setError(e.message || 'Failed to start match');
    }
  }

  async function loadQuestionsForMatch(config: PvpStartPayload) {
    const manifestRes = await fetch('/data/manifest.json');
    if (!manifestRes.ok) {
      throw new Error('Failed to load manifest');
    }
    const manifest = await manifestRes.json();
    const levelInfo = manifest.levels?.[config.level];
    if (!levelInfo) throw new Error(`No data found for level ${config.level}`);

    const questionsRes = await fetch(`/data/${levelInfo.file}`);
    if (!questionsRes.ok) throw new Error('Failed to load questions');
    const allQuestions = (await questionsRes.json()) as Question[];

    const byId = new Map<string, Question>();
    allQuestions.forEach((q) => byId.set(q.id, q));

    const selected: ShuffledQuestion[] = [];
    config.questionIds.forEach((id) => {
      const q = byId.get(id);
      if (q) {
        selected.push(shuffleQuestion(q));
      }
    });

    if (selected.length !== QUESTIONS_PER_MATCH) {
      throw new Error('Could not load all questions for match');
    }

    setQuestions(selected);
    resetTimerForQuestion(0);
  }

  function resetTimerForQuestion(qIndex: number) {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
    }

    setCurrentQuestionIndex(qIndex);
    setTimeRemaining(TIME_LIMIT_SEC);
    setUserAnswerIndex(null);
    setIsLocked(false);
    questionStartTimeRef.current = Date.now();

    timerIntervalRef.current = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          handleSelectAnswer(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  function handleSelectAnswer(index: number | null) {
    if (isLocked || !questions[currentQuestionIndex]) return;

    setIsLocked(true);
    const answerTimeMs = Date.now() - questionStartTimeRef.current;
    if (index !== null) {
      setUserAnswerIndex(index);
    }

    // Update local myAnswers
    setMyAnswers((prev) => ({
      ...prev,
      [currentQuestionIndex]: {
        selectedIndex: index,
        tMs: answerTimeMs,
      },
    }));

    // Broadcast answer
    const payload: PvpAnswerPayload = {
      type: 'answer',
      qIndex: currentQuestionIndex,
      selectedIndex: index,
      tMs: answerTimeMs,
      playerId: playerIdRef.current,
    };
    channelRef.current?.send({
      type: 'broadcast',
      event: 'pvp',
      payload,
    });

    setTimeout(() => {
      const nextIndex = currentQuestionIndex + 1;
      if (nextIndex < questions.length) {
        resetTimerForQuestion(nextIndex);
      } else {
        finishMatch();
      }
    }, 1200);
  }

  function finishMatch() {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
    }

    const resultsPayload = buildResults();
    router.push({
      pathname: '/result',
      params: {
        results: JSON.stringify(resultsPayload),
        level: effectiveLevel || 'N5',
      },
    });
  }

  function buildResults() {
    // Reuse AnswerResult shape: treat opponent as "AI"
    const results = questions.map((q, idx) => {
      const my = myAnswers[idx] || { selectedIndex: -1, tMs: 0 };
      const opp = opponentAnswers[idx] || { selectedIndex: -1, tMs: 0 };

      const isUserCorrect =
        my.selectedIndex !== null &&
        my.selectedIndex === q.shuffledCorrectIndex;
      const isAiCorrect =
        opp.selectedIndex !== null &&
        opp.selectedIndex === q.shuffledCorrectIndex;

      return {
        questionId: q.id,
        question: q,
        userAnswerIndex: my.selectedIndex ?? -1,
        userAnswerTimeMs: my.tMs,
        aiAnswerIndex: opp.selectedIndex ?? -1,
        aiAnswerTimeMs: opp.tMs,
        isUserCorrect,
        isAiCorrect,
      };
    });

    if (__DEV__) {
      console.log('[PvP] Final results', results);
    }

    return results;
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
        <Text style={styles.loadingText}>Connecting to room…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error}</Text>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>Back</Text>
        </Pressable>
      </View>
    );
  }

  if (opponentLeft) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>Opponent left the room.</Text>
        <Pressable onPress={() => router.push('/match/friend')} style={styles.backButton}>
          <Text style={styles.backButtonText}>Back to Friend Match</Text>
        </Pressable>
      </View>
    );
  }

  if (!matchConfig || questions.length === 0) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
        <Text style={styles.loadingText}>Waiting for match to start…</Text>
        <Text style={styles.subText}>
          Room: {roomId} — Players: {participants.length}/2
        </Text>
      </View>
    );
  }

  const q = questions[currentQuestionIndex];
  const showFeedback = isLocked && userAnswerIndex !== null;
  const isUserCorrect =
    showFeedback && userAnswerIndex === q.shuffledCorrectIndex;

  return (
    <View style={styles.container}>
      <RNView style={styles.header}>
        <Text style={styles.roomLabel}>Room {roomId}</Text>
        <Text style={styles.levelLabel}>{matchConfig.level}</Text>
      </RNView>

      <RNView style={styles.timerRow}>
        <Text style={[styles.timer, timeRemaining <= 5 && styles.timerUrgent]}>
          {timeRemaining}s
        </Text>
        <Text style={styles.questionNumber}>
          Question {currentQuestionIndex + 1} of {QUESTIONS_PER_MATCH}
        </Text>
      </RNView>

      <Text style={styles.instruction}>{getInstruction(q.type)}</Text>

      <SentenceWithHighlight sentence={q.sentence_jp} target={q.target_text} />

      <RNView style={styles.optionsContainer}>
        {q.shuffledOptions.map((option, index) => {
          const isSelected = userAnswerIndex === index;
          const isCorrect = index === q.shuffledCorrectIndex;
          const showCorrect = showFeedback && isCorrect;
          const showWrong = showFeedback && isSelected && !isCorrect;

          return (
            <Pressable
              key={index}
              onPress={() => handleSelectAnswer(index)}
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    gap: 16,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  loadingText: {
    marginTop: 8,
    textAlign: 'center',
  },
  subText: {
    fontSize: 14,
    opacity: 0.7,
    textAlign: 'center',
  },
  errorText: {
    color: '#dc2626',
    textAlign: 'center',
    marginBottom: 8,
  },
  backButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#2563eb',
  },
  backButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  roomLabel: {
    fontSize: 14,
    opacity: 0.8,
  },
  levelLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  timerRow: {
    alignItems: 'center',
    gap: 4,
  },
  timer: {
    fontSize: 26,
    fontWeight: 'bold',
  },
  timerUrgent: {
    color: '#dc2626',
  },
  questionNumber: {
    fontSize: 14,
    opacity: 0.7,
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
});

