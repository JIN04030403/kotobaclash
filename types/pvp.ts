import type { Level } from './questions';

export type RoomId = string;

export type PlayerRole = 'host' | 'guest';

export type PvpStartPayload = {
  type: 'start';
  level: Level;
  questionIds: string[];
  seed: string;
};

export type PvpAnswerPayload = {
  type: 'answer';
  qIndex: number;
  selectedIndex: number | null;
  tMs: number;
  playerId: string;
};

export type PvpEventPayload = PvpStartPayload | PvpAnswerPayload;

