import type { AnnMove, Side } from '../data/types';

export type Mode = 'learn' | 'practice' | 'review';
export type Pass = 'intro' | 'recall';
export type MistakePolicy = 'restart' | 'retry';
export type Status = 'idle' | 'opponentToMove' | 'awaitingUser' | 'showingMistake' | 'restarting' | 'complete';

export interface WrongMove {
  san: string;
  from: string;
  to: string;
  fenAfter: string;
  ply: number;
}

export type TrainerEvent =
  | { kind: 'none'; seq: number }
  | { kind: 'opponent'; seq: number }
  | { kind: 'correct'; seq: number; xp: number; firstTry: boolean }
  | { kind: 'wrong'; seq: number }
  | { kind: 'restart'; seq: number; from: number }
  | { kind: 'recall'; seq: number; move?: MoveResult }
  | { kind: 'sectionCleared'; seq: number; section: number; move?: MoveResult }
  | { kind: 'complete'; seq: number; move?: MoveResult };

/** The user move that triggered a phase change, so the UI can still reward it. */
export interface MoveResult { xp: number; firstTry: boolean }

export interface TrainerState {
  mode: Mode;
  side: Side;
  moves: AnnMove[];
  startPly: number;
  endPly: number; // exclusive
  ply: number; // index of the next mainline move
  status: Status;
  policy: MistakePolicy;
  maxStrikes: number;
  sectionSize: number;

  /**
   * Exclusive end ply of each section. The line is learned cumulatively:
   * section k is introduced with arrows, then the line is recalled from the start
   * through section k before section k+1 is introduced.
   */
  sections: number[];
  section: number;
  pass: Pass;
  attempt: number; // restarts within the current pass
  restartAt: number | null; // set after a mistake; the restart happens once the correction is played

  strikes: number;
  revealed: boolean;
  hint: 0 | 1 | 2;
  results: Record<number, boolean>; // user ply -> correct on first unassisted attempt
  streak: number;
  bestStreak: number;
  xp: number;
  wrong?: WrongMove;
  startedAt: number;
  finishedAt?: number;
  event: TrainerEvent;
}

export interface StartOptions {
  moves: AnnMove[];
  side: Side;
  mode: Mode;
  startPly?: number;
  endPly?: number;
  maxStrikes: number;
  policy: MistakePolicy;
  sectionSize: number; // user moves per section; 0 = automatic
  now: number;
}

export type Action =
  | ({ type: 'start' } & StartOptions)
  | { type: 'opponentMoved'; now: number }
  | { type: 'userMove'; san: string; from: string; to: string; fenAfter: string; now: number }
  | { type: 'mistakeShown' }
  | { type: 'restartNow' }
  | { type: 'hint' }
  | { type: 'reveal' }
  | { type: 'restart'; now: number };

export const XP_FIRST_TRY = 10;
export const XP_RETRY = 4;
export const XP_LINE = 50;

export const initialTrainer: TrainerState = {
  mode: 'learn', side: 'white', moves: [], startPly: 0, endPly: 0, ply: 0, status: 'idle', policy: 'restart',
  maxStrikes: 3, sectionSize: 0, sections: [0], section: 0, pass: 'intro', attempt: 0, restartAt: null, strikes: 0,
  revealed: false, hint: 0, results: {}, streak: 0, bestStreak: 0, xp: 0, startedAt: 0, event: { kind: 'none', seq: 0 },
};

/** Roughly thirds, 3–5 moves each, so a section fits comfortably in working memory. */
export function autoSectionSize(userMoves: number): number {
  if (userMoves <= 5) return userMoves;
  return Math.min(5, Math.max(3, Math.ceil(userMoves / 3)));
}

export function computeSections(moves: AnnMove[], side: Side, startPly: number, endPly: number, size: number): number[] {
  const userPlies = moves.slice(startPly, endPly).filter((m) => m.color === side).map((m) => m.ply);
  const n = userPlies.length;
  const per = size > 0 ? size : autoSectionSize(n);
  const ends: number[] = [];
  for (let i = per; i < n; i += per) ends.push(userPlies[i - 1] + 1);
  // Avoid a trailing section of a single move.
  if (ends.length && n - (Math.floor((n - 1) / per) * per) < 2) ends.pop();
  ends.push(endPly);
  return ends;
}

export const sectionStart = (s: TrainerState, i: number) => (i === 0 ? s.startPly : s.sections[i - 1]);
export const sectionOf = (s: TrainerState, ply: number) => {
  const i = s.sections.findIndex((end) => ply < end);
  return i === -1 ? s.sections.length - 1 : i;
};
const passEnd = (s: TrainerState) => (s.mode === 'learn' ? s.sections[s.section] : s.endPly);

/** True when the next user move is being introduced with an arrow (Learn mode, new section). */
export function isIntroMove(s: TrainerState, ply = s.ply): boolean {
  return s.mode === 'learn' && s.pass === 'intro' && ply >= sectionStart(s, s.section);
}

/** Whether the board and sidebar should show the book move for the current position. */
export function showsAnswer(s: TrainerState): boolean {
  if (s.status !== 'awaitingUser' && s.status !== 'showingMistake') return false;
  return s.revealed || s.hint === 2 || isIntroMove(s);
}

function toMove(s: TrainerState, ply: number): Status {
  return s.moves[ply].color === s.side ? 'awaitingUser' : 'opponentToMove';
}

function resetMoveState(s: TrainerState): TrainerState {
  return { ...s, strikes: 0, hint: 0, revealed: false, wrong: undefined };
}

function advanceTo(s: TrainerState, ply: number, now: number, move?: MoveResult): TrainerState {
  if (ply < passEnd(s)) return { ...s, ply, status: toMove(s, ply) };

  if (s.mode === 'learn' && s.pass === 'intro' && s.policy === 'restart') {
    const next = { ...resetMoveState(s), ply: s.startPly, pass: 'recall' as const, attempt: 0 };
    return { ...next, status: toMove(next, next.ply), event: { kind: 'recall', seq: s.event.seq + 1, move } };
  }
  if (s.mode === 'learn' && s.section < s.sections.length - 1) {
    const next = { ...resetMoveState(s), ply: s.startPly, pass: 'intro' as const, section: s.section + 1, attempt: 0 };
    return { ...next, status: toMove(next, next.ply), event: { kind: 'sectionCleared', seq: s.event.seq + 1, section: s.section, move } };
  }
  return { ...s, ply, xp: s.xp + XP_LINE, status: 'complete', finishedAt: now, event: { kind: 'complete', seq: s.event.seq + 1, move } };
}

export function trainerReducer(s: TrainerState, a: Action): TrainerState {
  switch (a.type) {
    case 'start': {
      const startPly = a.startPly ?? 0;
      const endPly = a.endPly ?? a.moves.length;
      const base: TrainerState = {
        ...initialTrainer,
        mode: a.mode, side: a.side, moves: a.moves, startPly, endPly, ply: startPly, maxStrikes: a.maxStrikes,
        policy: a.mode === 'review' ? 'retry' : a.policy, sectionSize: a.sectionSize,
        sections: a.mode !== 'review' && a.policy === 'restart' ? computeSections(a.moves, a.side, startPly, endPly, a.sectionSize) : [endPly],
        startedAt: a.now,
        event: { kind: 'none', seq: s.event.seq + 1 },
      };
      return { ...base, status: toMove(base, startPly) };
    }

    case 'restart':
      return trainerReducer(s, {
        type: 'start', moves: s.moves, side: s.side, mode: s.mode, startPly: s.startPly, endPly: s.endPly,
        maxStrikes: s.maxStrikes, policy: s.policy, sectionSize: s.sectionSize, now: a.now,
      });

    case 'opponentMoved': {
      if (s.status !== 'opponentToMove') return s;
      const next = { ...resetMoveState(s), event: { kind: 'opponent' as const, seq: s.event.seq + 1 } };
      return advanceTo(next, s.ply + 1, a.now);
    }

    case 'userMove': {
      if (s.status !== 'awaitingUser') return s;
      const book = s.moves[s.ply];
      const intro = isIntroMove(s);

      if (a.san === book.san) {
        const assisted = s.hint > 0 || s.revealed;
        const firstTry = s.strikes === 0 && (intro || !assisted);
        const gained = firstTry ? XP_FIRST_TRY : XP_RETRY;
        const streak = firstTry ? s.streak + 1 : 1;
        const results = intro || book.ply in s.results ? s.results : { ...s.results, [book.ply]: firstTry };
        const next: TrainerState = {
          ...s, streak, bestStreak: Math.max(s.bestStreak, streak), xp: s.xp + gained, results,
          event: { kind: 'correct', seq: s.event.seq + 1, xp: gained, firstTry },
        };
        if (s.restartAt !== null) return { ...next, ply: s.ply + 1, status: 'restarting' };
        return advanceTo(resetMoveState(next), s.ply + 1, a.now, { xp: gained, firstTry });
      }

      const strikes = s.strikes + 1;
      const restartable = s.policy === 'restart' && !intro;
      const restartAt = restartable ? (s.mode === 'learn' ? s.startPly : sectionStart(s, sectionOf(s, book.ply))) : null;
      return {
        ...s, strikes, streak: 0, status: 'showingMistake', restartAt,
        revealed: s.revealed || restartable || strikes >= s.maxStrikes,
        results: intro ? s.results : { ...s.results, [book.ply]: false },
        wrong: { san: a.san, from: a.from, to: a.to, fenAfter: a.fenAfter, ply: book.ply },
        event: { kind: 'wrong', seq: s.event.seq + 1 },
      };
    }

    case 'mistakeShown':
      return s.status === 'showingMistake' ? { ...s, status: 'awaitingUser' } : s;

    case 'restartNow': {
      if (s.status !== 'restarting' || s.restartAt === null) return s;
      const from = s.restartAt;
      const next = { ...resetMoveState(s), ply: from, restartAt: null, attempt: s.attempt + 1 };
      return { ...next, status: toMove(next, from), event: { kind: 'restart', seq: s.event.seq + 1, from } };
    }

    case 'hint':
      return s.status === 'awaitingUser' ? { ...s, hint: s.hint === 0 ? 1 : 2 } : s;

    case 'reveal':
      return { ...s, revealed: true };
  }
}

export const accuracy = (s: TrainerState) => {
  const vals = Object.values(s.results);
  return vals.length ? vals.filter(Boolean).length / vals.length : 1;
};
