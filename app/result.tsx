import { useLocalSearchParams, router } from 'expo-router';
import { StyleSheet, Pressable, View as RNView } from 'react-native';

import { Text, View } from '@/components/Themed';
import { AnswerResult, Level } from '@/types/questions';

export default function ResultScreen() {
  const { results, level } = useLocalSearchParams<{
    results: string;
    level: string;
  }>();

  if (!results) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>No results data found</Text>
        <Pressable onPress={() => router.push('/(tabs)')} style={styles.button}>
          <Text style={styles.buttonText}>Back to Home</Text>
        </Pressable>
      </View>
    );
  }

  const answerResults: AnswerResult[] = JSON.parse(results);
  const userCorrect = answerResults.filter((r) => r.isUserCorrect).length;
  const aiCorrect = answerResults.filter((r) => r.isAiCorrect).length;
  const userTotalTime = answerResults.reduce((sum, r) => sum + r.userAnswerTimeMs, 0);
  const aiTotalTime = answerResults.reduce((sum, r) => sum + r.aiAnswerTimeMs, 0);

  let result: 'win' | 'lose' | 'draw';
  if (userCorrect > aiCorrect) {
    result = 'win';
  } else if (userCorrect < aiCorrect) {
    result = 'lose';
  } else {
    // Tie - use total time
    if (userTotalTime < aiTotalTime) {
      result = 'win';
    } else if (userTotalTime > aiTotalTime) {
      result = 'lose';
    } else {
      result = 'draw';
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Match Result</Text>

      <RNView style={styles.resultBox}>
        <Text style={[styles.resultText, result === 'win' && styles.resultTextWin]}>
          {result === 'win' ? 'You Win!' : result === 'lose' ? 'You Lose' : "It's a Draw"}
        </Text>
      </RNView>

      <RNView style={styles.statsContainer}>
        <RNView style={styles.statBox}>
          <Text style={styles.statLabel}>You</Text>
          <Text style={styles.statValue}>{userCorrect}/5</Text>
          <Text style={styles.statSubtext}>
            {userTotalTime > 0 ? `${(userTotalTime / 1000).toFixed(1)}s total` : '—'}
          </Text>
        </RNView>

        <RNView style={styles.statBox}>
          <Text style={styles.statLabel}>AI</Text>
          <Text style={styles.statValue}>{aiCorrect}/5</Text>
          <Text style={styles.statSubtext}>
            {aiTotalTime > 0 ? `${(aiTotalTime / 1000).toFixed(1)}s total` : '—'}
          </Text>
        </RNView>
      </RNView>

      {userCorrect === aiCorrect && (
        <RNView style={styles.tieBreakBox}>
          <Text style={styles.tieBreakLabel}>Tie-break (total time)</Text>
          <Text style={styles.tieBreakText}>
            {userTotalTime < aiTotalTime
              ? `You won by ${((aiTotalTime - userTotalTime) / 1000).toFixed(1)}s`
              : userTotalTime > aiTotalTime
                ? `AI won by ${((userTotalTime - aiTotalTime) / 1000).toFixed(1)}s`
                : 'Exact tie'}
          </Text>
        </RNView>
      )}

      <RNView style={styles.buttonsContainer}>
        <Pressable
          onPress={() => {
            router.push({
              pathname: '/explanations',
              params: {
                results,
                level: level || 'N5',
              },
            });
          }}
          style={[styles.button, styles.buttonPrimary]}
        >
          <Text style={styles.buttonText}>View Answers & Explanations</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            router.push({
              pathname: '/match/ai',
              params: { level: level || 'N5' },
            });
          }}
          style={styles.button}
        >
          <Text style={styles.buttonText}>Next Match</Text>
        </Pressable>

        <Pressable onPress={() => router.push('/(tabs)')} style={styles.button}>
          <Text style={styles.buttonText}>Back to Home</Text>
        </Pressable>
      </RNView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    gap: 24,
    justifyContent: 'center',
  },
  errorText: {
    color: '#dc2626',
    textAlign: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  resultBox: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  resultText: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#dc2626',
  },
  resultTextWin: {
    color: '#16a34a',
  },
  statsContainer: {
    flexDirection: 'row',
    gap: 16,
    justifyContent: 'center',
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    gap: 8,
  },
  statLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  statValue: {
    fontSize: 36,
    fontWeight: 'bold',
  },
  statSubtext: {
    fontSize: 12,
    opacity: 0.7,
  },
  tieBreakBox: {
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    gap: 4,
  },
  tieBreakLabel: {
    fontSize: 12,
    opacity: 0.7,
  },
  tieBreakText: {
    fontSize: 14,
    fontWeight: '600',
  },
  buttonsContainer: {
    gap: 12,
  },
  button: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#d1d5db',
    alignItems: 'center',
  },
  buttonPrimary: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
