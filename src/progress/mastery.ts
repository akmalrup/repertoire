import type { Opening, Variation } from '../data/types';
import type { Persisted } from './store';
import { store } from './store';
import { grade, newCard, isDue } from './srs';

export type Level = 'new' | 'learning' | 'familiar' | 'mastered';
export const LEVEL_LABEL: Record<Level, string> = { new: 'New', learning: 'Learning', familiar: 'Familiar', mastered: 'Mastered' };
export const MASTERY_REPS = 3;

export const vKey = (oid: string, vid: string) => `${oid}/${vid}`;
export const cKey = (oid: string, vid: string, ply: number) => `${oid}/${vid}/${ply}`;
export const today = (now = Date.now()) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function userPlies(o: Opening, v: Variation): number[] {
  return v.moves.filter((m) => m.color === o.side).map((m) => m.ply);
}

export function variationScore(s: Persisted, o: Opening, v: Variation): { level: Level; score: number } {
  const vp = s.variations[vKey(o.id, v.id)];
  const plies = userPlies(o, v);
  const reps = plies.map((p) => Math.min(MASTERY_REPS, s.cards[cKey(o.id, v.id, p)]?.reps ?? 0));
  const repFrac = reps.length ? reps.reduce((a, b) => a + b, 0) / (reps.length * MASTERY_REPS) : 0;
  const learned = !!vp?.learned;
  const familiar = (vp?.practiceBest ?? 0) >= 0.9;
  const mastered = familiar && reps.every((r) => r >= MASTERY_REPS);
  const score = (learned ? 0.25 : 0) + (familiar ? 0.25 : 0) + 0.5 * repFrac;
  const level: Level = mastered ? 'mastered' : familiar ? 'familiar' : learned ? 'learning' : 'new';
  return { level, score: mastered ? 1 : Math.min(0.99, score) };
}

export function openingScore(s: Persisted, o: Opening): number {
  const scores = o.variations.map((v) => variationScore(s, o, v).score);
  return scores.reduce((a, b) => a + b, 0) / scores.length;
}

export function dueCount(s: Persisted, o: Opening, now = Date.now()): number {
  let n = 0;
  for (const v of o.variations) for (const p of userPlies(o, v)) {
    const c = s.cards[cKey(o.id, v.id, p)];
    if (c && c.reps > 0 && isDue(c, now)) n++;
  }
  return n;
}

export const MILESTONES = [25, 50, 75, 100];
export const BADGE: Record<number, { name: string }> = {
  25: { name: 'Bronze' },
  50: { name: 'Silver' },
  75: { name: 'Gold' },
  100: { name: 'Crown' },
};

export function dayStreak(s: Persisted, now = Date.now()): number {
  let n = 0;
  let t = now;
  if (!s.days[today(t)]?.correct) t -= 86_400_000; // today not started yet: count from yesterday
  while (s.days[today(t)]?.correct) { n++; t -= 86_400_000; }
  return n;
}

// ---- mutations ----
export function recordCorrect(xp: number) {
  store.set((s) => {
    const d = today();
    return { ...s, xp: s.xp + xp, days: { ...s.days, [d]: { correct: (s.days[d]?.correct ?? 0) + 1 } } };
  });
}
export function addXp(xp: number) {
  store.set((s) => ({ ...s, xp: s.xp + xp }));
}

/** Grade the user's cards for a run. results: ply -> first try? */
export function gradeCards(o: Opening, v: Variation, results: Record<number, boolean>) {
  const now = Date.now();
  store.set((s) => {
    const cards = { ...s.cards };
    for (const [plyS, ok] of Object.entries(results)) {
      const k = cKey(o.id, v.id, Number(plyS));
      cards[k] = grade(cards[k] ?? newCard(now), ok, now);
    }
    return { ...s, cards };
  });
}

/** Returns the milestone newly reached, if any. */
export function finishVariation(o: Opening, v: Variation, mode: 'learn' | 'practice', accuracy: number): { milestone?: number; becameMastered: boolean } {
  const before = variationScore(store.get(), o, v).level;
  store.set((s) => {
    const k = vKey(o.id, v.id);
    const vp = s.variations[k] ?? { learned: false, practiceBest: 0, completions: 0 };
    return {
      ...s,
      last: { openingId: o.id, variationId: v.id },
      variations: {
        ...s.variations,
        [k]: { learned: true, completions: vp.completions + 1, practiceBest: mode === 'practice' ? Math.max(vp.practiceBest, accuracy) : vp.practiceBest },
      },
    };
  });
  const after = variationScore(store.get(), o, v).level;
  return { ...checkMilestone(o), becameMastered: before !== 'mastered' && after === 'mastered' };
}

export function checkMilestone(o: Opening): { milestone?: number } {
  const s = store.get();
  const pct = openingScore(s, o) * 100;
  const prev = s.badges[o.id] ?? 0;
  const reached = MILESTONES.filter((m) => pct >= m - 1e-9).pop() ?? 0;
  if (reached > prev) {
    store.set((st) => ({ ...st, badges: { ...st.badges, [o.id]: reached } }));
    return { milestone: reached };
  }
  return {};
}

/** Make sure every user move of a variation has a card (created after the first Learn run). */
export function ensureCards(o: Opening, v: Variation) {
  const now = Date.now();
  store.set((s) => {
    const cards = { ...s.cards };
    for (const p of userPlies(o, v)) {
      const k = cKey(o.id, v.id, p);
      if (!cards[k]) cards[k] = newCard(now);
    }
    return { ...s, cards };
  });
}

export interface ReviewCardRef { openingId: string; variationId: string; ply: number }

export function buildQueue(openings: Opening[], now = Date.now()): ReviewCardRef[] {
  const s = store.get();
  const out: (ReviewCardRef & { due: number })[] = [];
  for (const o of openings) for (const v of o.variations) for (const p of userPlies(o, v)) {
    const c = s.cards[cKey(o.id, v.id, p)];
    if (c && c.reps > 0 && isDue(c, now)) out.push({ openingId: o.id, variationId: v.id, ply: p, due: c.due });
  }
  out.sort((a, b) => a.due - b.due);
  return out.map(({ due: _d, ...r }) => r);
}
