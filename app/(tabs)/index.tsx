import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View as RNView,
} from 'react-native';
import { router } from 'expo-router';

import AsyncStorage from '@react-native-async-storage/async-storage';

import { Text, View } from '@/components/Themed';
import { AVATARS, AvatarId } from '@/constants/avatars';

type Level = 'N6' | 'N5' | 'N4' | 'N3' | 'N2' | 'N1';

type QuestionType =
  | 'reading'
  | 'meaning'
  | 'paraphrase'
  | 'fill_word'
  | 'fill_particle'
  | 'kanji';

type ManifestLevelInfo = {
  file: string;
  count: number;
};

type Manifest = {
  dataset_version: string;
  total: number;
  converted_correct_index_1to4_count: number;
  levels: Record<Level, ManifestLevelInfo>;
};

type Question = {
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

function getInstruction(type: QuestionType | string | undefined): string {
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

function getShuffledOptions(question: Question): string[] {
  const options = [
    question.choice1,
    question.choice2,
    question.choice3,
    question.choice4,
  ].filter((opt): opt is string => !!opt && opt.length > 0);

  // Simple, good-enough shuffle for preview/debug UI
  return [...options].sort(() => Math.random() - 0.5);
}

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

export default function TabOneScreen() {
  const [avatarId, setAvatarId] = useState<AvatarId>('inu_01');
  const [avatarLoading, setAvatarLoading] = useState<boolean>(true);

  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [manifestLoading, setManifestLoading] = useState<boolean>(true);
  const [manifestError, setManifestError] = useState<string | null>(null);

  const [selectedLevel, setSelectedLevel] = useState<Level>('N5');

  const [previewQuestion, setPreviewQuestion] = useState<Question | null>(null);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    const loadAvatar = async () => {
      try {
        const stored = await AsyncStorage.getItem('profile.avatarId');
        if (stored) {
          const match = AVATARS.find((avatar) => avatar.id === stored);
          if (match) {
            setAvatarId(match.id);
          }
        }
      } catch (error) {
        // If getItem fails, keep default avatarId and continue rendering
        console.warn('Error loading avatar from storage:', error);
      } finally {
        setAvatarLoading(false);
      }
    };

    const loadManifest = async () => {
      try {
        setManifestLoading(true);
        setManifestError(null);

        const response = await fetch('/data/manifest.json');
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const json = (await response.json()) as Manifest;
        setManifest(json);
      } catch (error: any) {
        setManifestError(
          'Failed to load dataset manifest. Please make sure the data was generated.',
        );
        console.error('Error loading manifest:', error);
      } finally {
        setManifestLoading(false);
      }
    };

    loadAvatar();
    loadManifest();
  }, []);

  const handleSelectAvatar = async (id: AvatarId) => {
    setAvatarId(id);
    try {
      await AsyncStorage.setItem('profile.avatarId', id);
    } catch (error) {
      // If setItem fails, still update UI but do not crash
      console.warn('Error saving avatar to storage:', error);
    }
  };

  const handlePreviewRandomQuestion = async () => {
    if (!manifest) {
      setPreviewError('Manifest not loaded yet.');
      return;
    }

    const levelInfo = manifest.levels?.[selectedLevel];
    if (!levelInfo) {
      setPreviewError(`No data found for level ${selectedLevel}.`);
      return;
    }

    try {
      setPreviewLoading(true);
      setPreviewError(null);

      const response = await fetch(`/data/${levelInfo.file}`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const questions = (await response.json()) as Question[];
      if (!Array.isArray(questions) || questions.length === 0) {
        throw new Error('No questions found in dataset.');
      }

      const randomIndex = Math.floor(Math.random() * questions.length);
      const question = questions[randomIndex];

      setPreviewQuestion(question);
    } catch (error: any) {
      console.error('Error loading preview question:', error);
      setPreviewError(
        'Failed to load a question. Please check the dataset files and try again.',
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const levels: { key: Level; label: string }[] = [
    { key: 'N6', label: 'N6' },
    { key: 'N5', label: 'N5' },
    { key: 'N4', label: 'N4' },
    { key: 'N3', label: 'N3' },
    { key: 'N2', label: 'N2' },
    { key: 'N1', label: 'N1 — ONI MODE' },
  ];

  const selectedAvatar =
    AVATARS.find((avatar) => avatar.id === avatarId) ?? AVATARS[0];

  return (
    <ScrollView contentContainerStyle={styles.scrollContainer}>
      <View style={styles.container}>
        <Text style={styles.title}>KotobaClash</Text>

        <RNView style={styles.profileRow}>
          <RNView style={styles.profileAvatarWrapper}>
            {selectedAvatar && (
              <Image
                source={selectedAvatar.src}
                style={styles.profileAvatarImage}
              />
            )}
          </RNView>
          <RNView style={styles.profileTextColumn}>
            <Text style={styles.profileLabel}>You</Text>
            <Text style={styles.profileValue}>
              {avatarLoading ? 'Loading avatar…' : selectedAvatar.label}
            </Text>
          </RNView>
        </RNView>

        <Text style={styles.sectionTitle}>Choose your avatar</Text>
        <RNView style={styles.avatarGrid}>
          {AVATARS.map((avatar) => {
            const isSelected = avatar.id === avatarId;
            return (
              <Pressable
                key={avatar.id}
                onPress={() => handleSelectAvatar(avatar.id)}
                style={[
                  styles.avatarItem,
                  isSelected && styles.avatarItemSelected,
                ]}
              >
                <RNView style={styles.avatarThumbWrapper}>
                  <Image
                    source={avatar.src}
                    style={[
                      styles.avatarThumbImage,
                      isSelected && styles.avatarThumbImageSelected,
                    ]}
                  />
                </RNView>
                <Text style={styles.avatarItemLabel}>{avatar.label}</Text>
              </Pressable>
            );
          })}
        </RNView>

        <Text style={styles.sectionTitle}>Dataset</Text>

        {manifestLoading ? (
          <RNView style={styles.loadingRow}>
            <ActivityIndicator />
            <Text style={styles.loadingText}>Loading dataset info…</Text>
          </RNView>
        ) : manifestError ? (
          <RNView style={styles.errorBox}>
            <Text style={styles.errorTitle}>Could not load dataset</Text>
            <Text style={styles.errorText}>{manifestError}</Text>
            <Pressable
              onPress={() => {
                // Force re-run of effect by resetting state and calling fetch again
                setManifestLoading(true);
                setManifestError(null);
                setManifest(null);
                // Simple re-trigger by using the same logic inline
                (async () => {
                  try {
                    const response = await fetch('/data/manifest.json');
                    if (!response.ok) {
                      throw new Error(`HTTP ${response.status}`);
                    }
                    const json = (await response.json()) as Manifest;
                    setManifest(json);
                  } catch (error: any) {
                    setManifestError(
                      'Failed to load dataset manifest. Please make sure the data was generated.',
                    );
                    console.error('Error loading manifest (retry):', error);
                  } finally {
                    setManifestLoading(false);
                  }
                })();
              }}
              style={styles.retryButton}
            >
              <Text style={styles.retryButtonText}>Retry loading manifest</Text>
            </Pressable>
          </RNView>
        ) : manifest ? (
          <RNView style={styles.manifestBox}>
            <Text style={styles.manifestLine}>
              <Text style={styles.manifestLabel}>Version: </Text>
              {manifest.dataset_version}
            </Text>
            <Text style={styles.manifestLine}>
              <Text style={styles.manifestLabel}>Total questions: </Text>
              {manifest.total}
            </Text>
            <Text style={styles.manifestLine}>
              <Text style={styles.manifestLabel}>Index conversions (1-4 → 0-3): </Text>
              {manifest.converted_correct_index_1to4_count}
            </Text>

            <Text style={[styles.sectionTitle, styles.levelsHeader]}>
              Counts per level
            </Text>
            <RNView style={styles.levelCountsRow}>
              {levels.map(({ key, label }) => {
                const info = manifest.levels?.[key];
                return (
                  <RNView key={key} style={styles.levelCountItem}>
                    <Text style={styles.levelCountLabel}>{label}</Text>
                    <Text style={styles.levelCountValue}>
                      {info ? info.count : 0}
                    </Text>
                  </RNView>
                );
              })}
            </RNView>
          </RNView>
        ) : null}

        <Text style={styles.sectionTitle}>Level</Text>
        <RNView style={styles.levelSelectorRow}>
          {levels.map(({ key, label }) => {
            const isSelected = key === selectedLevel;
            return (
              <Pressable
                key={key}
                onPress={() => setSelectedLevel(key)}
                style={[
                  styles.levelButton,
                  isSelected && styles.levelButtonSelected,
                ]}
              >
                <Text
                  style={[
                    styles.levelButtonText,
                    isSelected && styles.levelButtonTextSelected,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </RNView>

        <Text style={styles.sectionTitle}>Match</Text>
        <Pressable
          onPress={() => {
            router.push({
              pathname: '/match/ai',
              params: { level: selectedLevel },
            });
          }}
          disabled={!manifest}
          style={({ pressed }) => [
            styles.startMatchButton,
            (!manifest || pressed) && styles.startMatchButtonDisabled,
          ]}
        >
          <Text style={styles.startMatchButtonText}>Start AI Match</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            router.push('/match/friend');
          }}
          style={({ pressed }) => [
            styles.startMatchButton,
            pressed && styles.startMatchButtonDisabled,
          ]}
        >
          <Text style={styles.startMatchButtonText}>Friend PvP (Room)</Text>
        </Pressable>

        <Text style={styles.sectionTitle}>Preview</Text>

        <Pressable
          onPress={handlePreviewRandomQuestion}
          disabled={previewLoading || !manifest}
          style={({ pressed }) => [
            styles.previewButton,
            (previewLoading || !manifest) && styles.previewButtonDisabled,
            pressed && !previewLoading && manifest && styles.previewButtonPressed,
          ]}
        >
          {previewLoading ? (
            <RNView style={styles.previewButtonContent}>
              <ActivityIndicator color="#fff" style={styles.previewButtonSpinner} />
              <Text style={styles.previewButtonText}>Loading question…</Text>
            </RNView>
          ) : (
            <Text style={styles.previewButtonText}>Preview Random Question</Text>
          )}
        </Pressable>

        {previewError ? (
          <RNView style={styles.errorBox}>
            <Text style={styles.errorTitle}>Could not load question</Text>
            <Text style={styles.errorText}>{previewError}</Text>
          </RNView>
        ) : null}

        {previewQuestion && (
          <RNView style={styles.questionCard}>
            <Text style={styles.questionMeta}>
              {previewQuestion.level} · {previewQuestion.type} ·{' '}
              {previewQuestion.id}
            </Text>
            <Text style={styles.instruction}>
              {getInstruction(previewQuestion.type)}
            </Text>

            <SentenceWithHighlight
              sentence={previewQuestion.sentence_jp}
              target={previewQuestion.target_text}
            />

            <RNView style={styles.optionsContainer}>
              {getShuffledOptions(previewQuestion).map((option, index) => (
                <RNView key={`${option}-${index}`} style={styles.optionRow}>
                  <Text style={styles.optionLabel}>{index + 1}.</Text>
                  <Text style={styles.optionText}>{option}</Text>
                </RNView>
              ))}
            </RNView>
          </RNView>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    padding: 16,
    paddingBottom: 32,
  },
  container: {
    flex: 1,
    gap: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 8,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 4,
  },
  profileAvatarWrapper: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: 'hidden',
  },
  profileAvatarImage: {
    width: '100%',
    height: '100%',
  },
  profileTextColumn: {
    flexDirection: 'column',
  },
  profileLabel: {
    fontSize: 14,
    opacity: 0.8,
  },
  profileValue: {
    fontSize: 16,
    fontWeight: '600',
  },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  avatarItem: {
    width: 80,
    alignItems: 'center',
    gap: 4,
  },
  avatarItemSelected: {
    opacity: 1,
  },
  avatarThumbWrapper: {
    width: 60,
    height: 60,
    borderRadius: 30,
    overflow: 'hidden',
  },
  avatarThumbImage: {
    width: '100%',
    height: '100%',
    opacity: 0.85,
  },
  avatarThumbImageSelected: {
    opacity: 1,
  },
  avatarItemLabel: {
    fontSize: 12,
    textAlign: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 8,
    marginBottom: 4,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  loadingText: {
    fontSize: 14,
  },
  errorBox: {
    borderRadius: 8,
    padding: 12,
    marginTop: 4,
  },
  errorTitle: {
    fontWeight: '600',
    marginBottom: 4,
  },
  errorText: {
    fontSize: 14,
  },
  retryButton: {
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#2563eb',
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: '500',
  },
  manifestBox: {
    borderRadius: 8,
    padding: 12,
    gap: 4,
  },
  manifestLine: {
    fontSize: 14,
  },
  manifestLabel: {
    fontWeight: '600',
  },
  levelsHeader: {
    marginTop: 12,
  },
  levelCountsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 4,
  },
  levelCountItem: {
    minWidth: 70,
  },
  levelCountLabel: {
    fontWeight: '600',
    fontSize: 14,
  },
  levelCountValue: {
    fontSize: 16,
  },
  levelSelectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  levelButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  levelButtonSelected: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  levelButtonText: {
    fontSize: 14,
  },
  levelButtonTextSelected: {
    color: '#fff',
    fontWeight: '600',
  },
  startMatchButton: {
    marginTop: 4,
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    backgroundColor: '#2563eb',
  },
  startMatchButtonDisabled: {
    opacity: 0.6,
  },
  startMatchButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
  previewButton: {
    marginTop: 4,
    paddingVertical: 10,
    borderRadius: 999,
    alignItems: 'center',
    backgroundColor: '#16a34a',
  },
  previewButtonPressed: {
    opacity: 0.9,
  },
  previewButtonDisabled: {
    opacity: 0.6,
  },
  previewButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  previewButtonSpinner: {
    marginRight: 8,
  },
  previewButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  questionCard: {
    marginTop: 12,
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  questionMeta: {
    fontSize: 12,
    opacity: 0.8,
  },
  instruction: {
    fontSize: 15,
    fontWeight: '500',
  },
  sentence: {
    fontSize: 18,
    marginTop: 4,
  },
  sentenceHighlight: {
    textDecorationLine: 'underline',
    fontWeight: '600',
  },
  optionsContainer: {
    marginTop: 8,
    gap: 4,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  optionLabel: {
    width: 20,
    fontSize: 16,
    fontWeight: '500',
  },
  optionText: {
    fontSize: 16,
  },
});
