import type { Card } from './store';

export const DAY = 86_400_000;

export function newCard(now: number): Card {
  return { ease: 2.5, interval: 0, due: now, reps: 0, lapses: 0, last: 0 };
}

/**
 * SM-2 style update. A success only counts as a repetition when the card was due,
 * so mastery can't be farmed by replaying a line many times in one sitting.
 */
export function grade(card: Card, correctFirstTry: boolean, now: number): Card {
  const isDue = card.due <= now;
  if (!correctFirstTry) {
    return { ...card, ease: Math.max(1.3, card.ease - 0.2), interval: 0, reps: 0, lapses: card.lapses + 1, due: now + 10 * 60_000, last: now };
  }
  if (!isDue) return { ...card, last: now };
  const reps = card.reps + 1;
  const interval = reps === 1 ? 1 : reps === 2 ? 3 : Math.round(card.interval * card.ease);
  const ease = Math.min(3.0, card.ease + 0.05);
  // Due at the start of the target day (local time) so reviews line up with "today".
  const d = new Date(now + interval * DAY);
  d.setHours(4, 0, 0, 0);
  return { ...card, reps, interval, ease, due: d.getTime(), last: now };
}

export const isDue = (c: Card, now: number) => c.due <= now;
