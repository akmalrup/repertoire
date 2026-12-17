import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { explainWrong } from '../src/explain/rules';
import { trainerReducer, initialTrainer, computeSections, XP_FIRST_TRY, XP_RETRY, XP_LINE, type MistakePolicy, type TrainerState } from '../src/trainer/machine';
import { grade, newCard, DAY } from '../src/progress/srs';
import { variationById } from '../src/data/openings';

const fenAfter = (...sans: string[]) => { const c = new Chess(); sans.forEach((s) => c.move(s)); return c.fen(); };

describe('rule-based explainer', () => {
  it('detects allowing mate in one', () => {
    const e = explainWrong(fenAfter('f3', 'e5'), 'g4', 'Nc3');
    expect(e.rule).toBe('mate');
    expect(e.text).toMatch(/Qh4#/);
  });
  it('detects a hanging piece', () => {
    const e = explainWrong(fenAfter('e4', 'e5'), 'Ba6', 'Nf3');
    expect(e.rule).toBe('hangs');
    expect(e.threat?.to).toBe('a6');
  });
  it('flags an early queen sortie', () => {
    expect(explainWrong(fenAfter('e4', 'c6', 'd4'), 'Qb6', 'd5').rule).toBe('queen');
  });
  it('flags a knight on the rim', () => {
    expect(explainWrong(fenAfter('e4', 'c6', 'd4'), 'Na6', 'd5').rule).toBe('rim');
  });
  it('falls back to an off-book explanation', () => {
    expect(explainWrong(fenAfter('e4'), 'e5', 'c6').rule).toBe('offbook');
  });
});

describe('trainer state machine', () => {
  const v = variationById('caro-kann', 'classical')!;
  const start = (mode: 'learn' | 'practice', policy: MistakePolicy = 'retry', sectionSize = 0) =>
    trainerReducer(initialTrainer, { type: 'start', moves: v.moves, side: 'black', mode, maxStrikes: 3, policy, sectionSize, now: 0 });
  const play = (s: TrainerState, san?: string): TrainerState => {
    if (s.status === 'opponentToMove') return trainerReducer(s, { type: 'opponentMoved', now: 1 });
    const m = s.moves[s.ply];
    return trainerReducer(s, { type: 'userMove', san: san ?? m.san, from: m.from, to: m.to, fenAfter: m.fenAfter, now: 2 });
  };

  it('starts with the opponent to move when training Black', () => {
    expect(start('practice').status).toBe('opponentToMove');
  });

  it('rejects a wrong move, then accepts the book move as a retry', () => {
    let s = trainerReducer(start('practice'), { type: 'opponentMoved', now: 1 });
    expect(s.status).toBe('awaitingUser');
    s = trainerReducer(s, { type: 'userMove', san: 'e5', from: 'e7', to: 'e5', fenAfter: '', now: 2 });
    expect(s.status).toBe('showingMistake');
    expect(s.strikes).toBe(1);
    expect(s.ply).toBe(1);
    s = trainerReducer(s, { type: 'mistakeShown' });
    expect(s.status).toBe('awaitingUser');
    s = trainerReducer(s, { type: 'userMove', san: 'c6', from: 'c7', to: 'c6', fenAfter: '', now: 3 });
    expect(s.ply).toBe(2);
    expect(s.results[1]).toBe(false);
    expect(s.xp).toBe(XP_RETRY);
    expect(s.wrong).toBeUndefined();
  });

  it('reveals the move after max strikes', () => {
    let s = trainerReducer(start('practice'), { type: 'opponentMoved', now: 1 });
    for (let i = 0; i < 3; i++) {
      s = trainerReducer(s, { type: 'userMove', san: 'e5', from: 'e7', to: 'e5', fenAfter: '', now: 2 });
      s = trainerReducer(s, { type: 'mistakeShown' });
    }
    expect(s.revealed).toBe(true);
  });

  it('completes a full line with streak and XP', () => {
    let s = start('learn');
    while (s.status !== 'complete') s = play(s);
    const userMoves = v.moves.filter((m) => m.color === 'black').length;
    expect(s.streak).toBe(userMoves);
    expect(s.xp).toBe(userMoves * XP_FIRST_TRY + XP_LINE);
  });
});

describe('section drilling', () => {
  const v = variationById('caro-kann', 'classical')!;
  const start = (mode: 'learn' | 'practice', sectionSize = 3) =>
    trainerReducer(initialTrainer, { type: 'start', moves: v.moves, side: 'black', mode, maxStrikes: 3, policy: 'restart', sectionSize, now: 0 });
  const step = (s: TrainerState, san?: string): TrainerState => {
    if (s.status === 'opponentToMove') return trainerReducer(s, { type: 'opponentMoved', now: 1 });
    const m = s.moves[s.ply];
    return trainerReducer(s, { type: 'userMove', san: san ?? m.san, from: m.from, to: m.to, fenAfter: m.fenAfter, now: 2 });
  };
  const runTo = (s: TrainerState, until: (s: TrainerState) => boolean) => {
    for (let i = 0; i < 500 && !until(s); i++) s = step(s);
    return s;
  };

  it('splits a line into parts that end on the user move', () => {
    const sections = computeSections(v.moves, 'black', 0, v.moves.length, 3);
    expect(sections.at(-1)).toBe(v.moves.length);
    for (const end of sections.slice(0, -1)) expect(v.moves[end - 1].color).toBe('black');
  });

  it('introduces a part, then asks for it from memory from the start of the line', () => {
    let s = start('learn');
    s = runTo(s, (x) => x.event.kind === 'recall');
    expect(s.pass).toBe('recall');
    expect(s.ply).toBe(0);
    expect(s.section).toBe(0);
    s = runTo(s, (x) => x.event.kind === 'sectionCleared');
    expect(s.section).toBe(1);
    expect(s.pass).toBe('intro');
    expect(s.ply).toBe(0);
  });

  it('restarts from the top after a mistake in recall, once the correction is played', () => {
    let s = runTo(start('learn'), (x) => x.event.kind === 'recall');
    s = runTo(s, (x) => x.status === 'awaitingUser' && x.ply > 2);
    const mistakePly = s.ply;
    s = step(s, 'h5');
    expect(s.status).toBe('showingMistake');
    expect(s.revealed).toBe(true);
    s = trainerReducer(s, { type: 'mistakeShown' });
    s = step(s);
    expect(s.status).toBe('restarting');
    s = trainerReducer(s, { type: 'restartNow' });
    expect(s.ply).toBe(0);
    expect(s.attempt).toBe(1);
    expect(s.results[mistakePly]).toBe(false);
  });

  it('restarts practice from the start of the part that went wrong', () => {
    let s = start('practice');
    s = runTo(s, (x) => x.status === 'awaitingUser' && x.ply >= x.sections[0]);
    const partStart = s.sections[0];
    s = step(s, 'h5');
    s = trainerReducer(s, { type: 'mistakeShown' });
    s = step(s);
    s = trainerReducer(s, { type: 'restartNow' });
    expect(s.ply).toBe(partStart);
  });

  it('finishes learn mode after every part is recalled cleanly', () => {
    const s = runTo(start('learn'), (x) => x.status === 'complete');
    expect(s.status).toBe('complete');
    expect(s.section).toBe(s.sections.length - 1);
  });
});

describe('spaced repetition', () => {
  it('only counts a success as a rep when the card is due', () => {
    const now = Date.now();
    let c = grade(newCard(now), true, now);
    expect(c.reps).toBe(1);
    expect(c.due).toBeGreaterThan(now);
    const again = grade(c, true, now + 1000);
    expect(again.reps).toBe(1);
    c = grade(c, true, c.due + 1);
    expect(c.reps).toBe(2);
    expect(c.interval).toBe(3);
  });
  it('resets on a miss', () => {
    const now = Date.now();
    const c = grade(grade(newCard(now), true, now), false, now + 2 * DAY);
    expect(c.reps).toBe(0);
    expect(c.lapses).toBe(1);
  });
});
