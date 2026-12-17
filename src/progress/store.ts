import { useSyncExternalStore } from 'react';
import type { SoundPrefs } from '../audio/sounds';
import type { MistakePolicy } from '../trainer/machine';

export interface Card {
  ease: number;
  interval: number; // days
  due: number; // epoch ms
  reps: number; // successful spaced repetitions
  lapses: number;
  last: number;
}

export interface VariationProgress {
  learned: boolean; // completed once (any mode)
  practiceBest: number; // best first-try accuracy in Practice (0..1)
  completions: number;
}

export interface Settings {
  volume: number;
  muted: boolean;
  celebrations: 'full' | 'subtle' | 'off';
  strikes: number;
  autoplayMs: number;
  pieceSet: 'cburnett' | 'custom';
  mistakePolicy: MistakePolicy;
  sectionSize: number;
  sounds: SoundPrefs;
}

export const AUTOPLAY_SPEEDS = [150, 350, 700] as const;

export interface Persisted {
  days: Record<string, { correct: number }>;
  cards: Record<string, Card>; // key: opening/variation/ply
  variations: Record<string, VariationProgress>; // key: opening/variation
  badges: Record<string, number>; // opening -> highest milestone reached (0,25,50,75,100)
  last?: { openingId: string; variationId: string };
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  volume: 0.7,
  muted: false,
  celebrations: 'full',
  strikes: 3,
  autoplayMs: 350,
  pieceSet: 'cburnett',
  mistakePolicy: 'restart',
  sectionSize: 0,
  sounds: { move: 'wood', correct: 'cling', wrong: 'bonk' },
};

const KEY = 'repertoire:v1';

function initial(): Persisted {
  return { days: {}, cards: {}, variations: {}, badges: {}, settings: { ...DEFAULT_SETTINGS } };
}

function read(): Persisted {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (!raw) return initial();
    const p = JSON.parse(raw) as Persisted;
    const settings = { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) };
    settings.sounds = { ...DEFAULT_SETTINGS.sounds, ...(p.settings?.sounds ?? {}) };
    if (!(AUTOPLAY_SPEEDS as readonly number[]).includes(settings.autoplayMs)) settings.autoplayMs = DEFAULT_SETTINGS.autoplayMs;
    const { xp: _xp, ...rest } = p as Persisted & { xp?: number };
    return { ...initial(), ...rest, settings };
  } catch {
    return initial();
  }
}

let state: Persisted = read();
const listeners = new Set<() => void>();

export const store = {
  get: () => state,
  set(fn: (s: Persisted) => Persisted) {
    state = fn(state);
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  reset() { store.set(() => initial()); },
};

export function useStore<T>(sel: (s: Persisted) => T): T {
  return useSyncExternalStore(store.subscribe, () => sel(state), () => sel(state));
}
