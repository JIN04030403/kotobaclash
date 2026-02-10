import { useState } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { ScrollView, StyleSheet, Pressable, View as RNView } from 'react-native';

import { Text, View } from '@/components/Themed';
import { AnswerResult, getInstruction } from '@/types/questions';

type ExplanationLanguage = 'EN' | 'FR';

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

export default function ExplanationsScreen() {
  const { results, level } = useLocalSearchParams<{
    results: string;
    level: string;
  }>();

  const [language, setLanguage] = useState<ExplanationLanguage>('EN');

  if (!results) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>No results data found</Text>
        <Pressable onPress={() => router.back()} style={styles.button}>
          <Text style={styles.buttonText}>Back</Text>
        </Pressable>
      </View>
    );
  }

  const answerResults: AnswerResult[] = JSON.parse(results);

  return (
    <View style={styles.container}>
      <RNView style={styles.header}>
        <Text style={styles.title}>Answers & Explanations</Text>
        <Pressable
          onPress={() => setLanguage(language === 'EN' ? 'FR' : 'EN')}
          style={styles.languageToggle}
        >
          <Text style={styles.languageToggleText}>{language}</Text>
        </Pressable>
      </RNView>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {answerResults.map((result, index) => {
          const question = result.question;
          const meaning =
            language === 'FR'
              ? question.meaning_fr || question.meaning_en || '—'
              : question.meaning_en || '—';
          const takeaway =
            language === 'FR'
              ? question.takeaway_fr || question.takeaway_en || '—'
              : question.takeaway_en || '—';
          const example =
            language === 'FR'
              ? question.example_fr || question.example_en || '—'
              : question.example_en || '—';

          return (
            <RNView key={result.questionId} style={styles.questionCard}>
              <Text style={styles.questionNumber}>Question {index + 1}</Text>
              <Text style={styles.instruction}>{getInstruction(question.type)}</Text>

              <SentenceWithHighlight
                sentence={question.sentence_jp}
                target={question.target_text}
              />

              <RNView style={styles.optionsContainer}>
                {question.shuffledOptions.map((option, optIndex) => {
                  const isCorrect = optIndex === question.shuffledCorrectIndex;
                  const isUserAnswer = result.userAnswerIndex === optIndex;

                  return (
                    <RNView
                      key={optIndex}
                      style={[
                        styles.optionRow,
                        isCorrect && styles.optionRowCorrect,
                        isUserAnswer && !isCorrect && styles.optionRowWrong,
                      ]}
                    >
                      <Text style={styles.optionLabel}>{optIndex + 1}.</Text>
                      <Text
                        style={[
                          styles.optionText,
                          isCorrect && styles.optionTextCorrect,
                          isUserAnswer && !isCorrect && styles.optionTextWrong,
                        ]}
                      >
                        {option}
                      </Text>
                      {isCorrect && <Text style={styles.correctBadge}>✓ Correct</Text>}
                    </RNView>
                  );
                })}
              </RNView>

              <RNView style={styles.explanationSection}>
                <Text style={styles.explanationLabel}>Meaning:</Text>
                <Text style={styles.explanationText}>{meaning || '—'}</Text>

                <Text style={styles.explanationLabel}>Takeaway:</Text>
                <Text style={styles.explanationText}>{takeaway || '—'}</Text>

                {example && (
                  <>
                    <Text style={styles.explanationLabel}>Example:</Text>
                    <Text style={styles.explanationText}>{example}</Text>
                  </>
                )}
              </RNView>
            </RNView>
          );
        })}
      </ScrollView>

      <RNView style={styles.footer}>
        <Pressable onPress={() => router.back()} style={styles.button}>
          <Text style={styles.buttonText}>Back</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            router.push({
              pathname: '/match/ai',
              params: { level: level || 'N5' },
            });
          }}
          style={[styles.button, styles.buttonPrimary]}
        >
          <Text style={styles.buttonText}>Next Match</Text>
        </Pressable>
      </RNView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  errorText: {
    color: '#dc2626',
    textAlign: 'center',
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    paddingBottom: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  languageToggle: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#d1d5db',
  },
  languageToggleText: {
    fontSize: 14,
    fontWeight: '600',
  },
  scrollContent: {
    padding: 16,
    gap: 24,
    paddingBottom: 80,
  },
  questionCard: {
    gap: 12,
    padding: 16,
    borderRadius: 12,
  },
  questionNumber: {
    fontSize: 14,
    opacity: 0.7,
    fontWeight: '600',
  },
  instruction: {
    fontSize: 16,
    fontWeight: '500',
  },
  sentence: {
    fontSize: 18,
    marginTop: 8,
  },
  sentenceHighlight: {
    textDecorationLine: 'underline',
    fontWeight: '600',
  },
  optionsContainer: {
    marginTop: 12,
    gap: 8,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d1d5db',
    gap: 8,
  },
  optionRowCorrect: {
    borderColor: '#16a34a',
    backgroundColor: '#dcfce7',
  },
  optionRowWrong: {
    borderColor: '#dc2626',
    backgroundColor: '#fee2e2',
  },
  optionLabel: {
    width: 24,
    fontSize: 16,
    fontWeight: '500',
  },
  optionText: {
    flex: 1,
    fontSize: 16,
  },
  optionTextCorrect: {
    fontWeight: '600',
    color: '#16a34a',
  },
  optionTextWrong: {
    fontWeight: '600',
    color: '#dc2626',
  },
  correctBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: '#16a34a',
  },
  explanationSection: {
    marginTop: 16,
    gap: 8,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  explanationLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 4,
  },
  explanationText: {
    fontSize: 15,
    lineHeight: 22,
  },
  footer: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    backgroundColor: 'transparent',
  },
  button: {
    flex: 1,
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
