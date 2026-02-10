import { useState } from 'react';
import { router } from 'expo-router';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View as RNView,
  Platform,
} from 'react-native';

import { Text, View } from '@/components/Themed';
import type { Level } from '@/types/questions';

const LEVELS: Level[] = ['N6', 'N5', 'N4', 'N3', 'N2', 'N1'];

function generateRoomCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export default function FriendMatchScreen() {
  const [roomCode, setRoomCode] = useState<string>(generateRoomCode());
  const [joinCode, setJoinCode] = useState<string>('');
  const [selectedLevel, setSelectedLevel] = useState<Level>('N5');

  const normalizedJoinCode = joinCode.trim().toUpperCase();

  const handleCreateRoom = () => {
    router.push({
      pathname: '/match/pvp/[roomId]',
      params: { roomId: roomCode, role: 'host', level: selectedLevel },
    });
  };

  const handleJoinRoom = () => {
    if (normalizedJoinCode.length !== 8) return;
    router.push({
      pathname: '/match/pvp/[roomId]',
      params: { roomId: normalizedJoinCode, role: 'guest' },
    });
  };

  const handleCopy = async () => {
    try {
      if (navigator && 'clipboard' in navigator) {
        // Web clipboard
        // @ts-expect-error: navigator.clipboard is available on web
        await navigator.clipboard.writeText(roomCode);
      }
    } catch (e) {
      console.warn('Failed to copy room code:', e);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Friend PvP</Text>

      <RNView style={styles.section}>
        <Text style={styles.sectionTitle}>Create Room</Text>

        <RNView style={styles.levelRow}>
          {LEVELS.map((lvl) => {
            const isSelected = lvl === selectedLevel;
            return (
              <Pressable
                key={lvl}
                onPress={() => setSelectedLevel(lvl)}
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
                  {lvl}
                </Text>
              </Pressable>
            );
          })}
        </RNView>

        <RNView style={styles.roomCodeRow}>
          <Text style={styles.roomCodeLabel}>Room code</Text>
          <RNView style={styles.roomCodeBox}>
            <Text style={styles.roomCodeText}>{roomCode}</Text>
            <Pressable
              onPress={handleCopy}
              style={styles.copyButton}
            >
              <Text style={styles.copyButtonText}>Copy</Text>
            </Pressable>
          </RNView>
        </RNView>

        <Pressable
          onPress={handleCreateRoom}
          style={styles.primaryButton}
        >
          <Text style={styles.primaryButtonText}>Create Room & Start</Text>
        </Pressable>
      </RNView>

      <RNView style={styles.section}>
        <Text style={styles.sectionTitle}>Join Room</Text>

        <TextInput
          value={joinCode}
          onChangeText={(t) => setJoinCode(t.toUpperCase())}
          placeholder="Enter 8-char code"
          autoCapitalize="characters"
          maxLength={8}
          style={styles.input}
        />

        <Pressable
          onPress={handleJoinRoom}
          disabled={normalizedJoinCode.length !== 8}
          style={({ pressed }) => [
            styles.secondaryButton,
            (pressed || normalizedJoinCode.length !== 8) &&
              styles.secondaryButtonDisabled,
          ]}
        >
          <Text style={styles.secondaryButtonText}>Join Room</Text>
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
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  section: {
    padding: 16,
    borderRadius: 12,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  levelRow: {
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
  roomCodeRow: {
    gap: 8,
  },
  roomCodeLabel: {
    fontSize: 14,
    opacity: 0.8,
  },
  roomCodeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  roomCodeText: {
    fontSize: 20,
    letterSpacing: 4,
    fontWeight: '600',
  },
  copyButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  copyButtonText: {
    fontSize: 12,
    fontWeight: '600',
  },
  primaryButton: {
    marginTop: 8,
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: 'center',
    backgroundColor: '#16a34a',
  },
  primaryButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: Platform.OS === 'web' ? 8 : 10,
    paddingHorizontal: 12,
    fontSize: 16,
    letterSpacing: 2,
  },
  secondaryButton: {
    marginTop: 8,
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: 'center',
    borderWidth: 1,
  },
  secondaryButtonDisabled: {
    opacity: 0.5,
  },
  secondaryButtonText: {
    fontWeight: '600',
    fontSize: 16,
  },
});

