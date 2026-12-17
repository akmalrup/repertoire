import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { OPENINGS, openingById } from '../data/openings';
import type { Opening, Variation } from '../data/types';
import { trainerReducer, initialTrainer, accuracy, showsAnswer, sectionOf, type Mode, type MoveResult, XP_LINE } from './machine';
import { Board, sanFor } from '../board/Board';
import { sounds } from '../audio/sounds';
import { AnnotationPane, type Preview } from '../annotations/AnnotationPane';
import { MistakeCard } from '../ui/MistakeCard';
import { ProgressFooter } from '../ui/ProgressFooter';
import { Summary } from '../ui/Summary';
import { Icon, Ring, LevelDot } from '../ui/bits';
import { useStore, store } from '../progress/store';
import {
  variationScore, openingScore, recordCorrect, addXp, gradeCards, finishVariation, ensureCards, checkMilestone,
  buildQueue, dueCount, BADGE, LEVEL_LABEL, today, dayStreak, type ReviewCardRef,
} from '../progress/mastery';
import { burstFrom, celebrationLevel } from '../celebrate/confetti';
import { Flame, Star, BadgeArt, PieceIcon } from '../ui/art';
import { warmEngine } from '../explain/engine';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import type { TrainerState } from './machine';

export interface TrainerProps {
  openingId?: string; // undefined = global review
  variationId?: string;
  mode: Mode;
  onHome: () => void;
  onSettings: () => void;
}

interface Toast { id: number; icon: 'star' | number; title: string; sub: string }

/** A position held on the board for a moment while the drill moves to its next phase. */
interface Hold { fen: string; lastMove?: [string, string]; title: string; sub: string; tone: 'good' | 'again' }

const HOLD_MS = 1100;
const RESTART_MS = 750;

let floatId = 0;

export function Trainer(props: TrainerProps) {
  const settings = useStore((s) => s.settings);
  const persisted = useStore((s) => s);
  const [mode, setMode] = useState<Mode>(props.mode);
  const [sel, setSel] = useState(() => {
    const o = openingById(props.openingId ?? '') ?? OPENINGS[0];
    const vid = props.variationId ?? firstUnmastered(o);
    return { openingId: o.id, variationId: vid };
  });
  const scope = props.openingId; // review scope; undefined = all openings
  const [queue, setQueue] = useState<ReviewCardRef[]>(() => (props.mode === 'review' ? buildQueue(scopeOpenings(scope)) : []));
  const [qi, setQi] = useState(0);
  const [reviewStats, setReviewStats] = useState({ ok: 0, total: 0, xp: 0, best: 0, started: Date.now() });
  const [runKey, setRunKey] = useState(0);
  const [s, dispatch] = useReducer(trainerReducer, initialTrainer);
  const [orientationFlip, setFlip] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [browse, setBrowse] = useState<Preview | null>(null);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [summary, setSummary] = useState<null | { extra?: string }>(null);
  const [shimmer, setShimmer] = useState(false);
  const [floats, setFloats] = useState<{ id: number; xp: number }[]>([]);
  const [flash, setFlash] = useState<Record<string, string>>({});
  const [popDot, setPopDot] = useState<number | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [hold, setHold] = useState<Hold | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const boardCol = useRef<HTMLDivElement>(null);
  const [boardSize, setBoardSize] = useState(560);

  const card = mode === 'review' ? queue[qi] : undefined;
  const opening: Opening = openingById(card?.openingId ?? sel.openingId)!;
  const variation: Variation = opening.variations.find((v) => v.id === (card?.variationId ?? sel.variationId)) ?? opening.variations[0];
  const vIdx = opening.variations.indexOf(variation);
  const orientation = (orientationFlip ? (opening.side === 'white' ? 'black' : 'white') : opening.side) as 'white' | 'black';

  useEffect(() => { warmEngine(); }, []);

  // ---- board sizing ----
  useEffect(() => {
    const el = boardCol.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth;
      const h = window.innerHeight - 2 * 52 - 56;
      setBoardSize(Math.max(280, Math.floor(Math.min(w, h) / 8) * 8));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener('resize', fit);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, []);

  // ---- start a run ----
  const handled = useRef(-1);
  useEffect(() => {
    if (mode === 'review' && !card) return;
    const startPly = card ? Math.max(0, card.ply - 1) : 0;
    const endPly = card ? card.ply + 1 : variation.moves.length;
    dispatch({
      type: 'start', moves: variation.moves, side: opening.side, mode, startPly, endPly, maxStrikes: settings.strikes,
      policy: settings.mistakePolicy, sectionSize: settings.sectionSize, now: Date.now(),
    });
    setSummary(null); setHold(null); setViewPly(null); setBrowse(null); setPreview(null); setFlash({});
    handled.current = -1;
    store.set((st) => ({ ...st, last: { openingId: opening.id, variationId: variation.id } }));
  }, [opening.id, variation.id, mode, qi, runKey, card?.ply]);

  // ---- opponent auto-play ----
  useEffect(() => {
    if (s.status !== 'opponentToMove' || hold) return;
    const delay = s.ply === s.startPly ? (mode === 'review' ? 450 : 500) : settings.autoplayMs;
    const t = setTimeout(() => dispatch({ type: 'opponentMoved', now: Date.now() }), delay);
    return () => clearTimeout(t);
  }, [s.status, s.ply, s.event.seq, hold]);

  // ---- after a correction in restart mode, go back to the start of the section ----
  useEffect(() => {
    if (s.status !== 'restarting') return;
    const t = setTimeout(() => dispatch({ type: 'restartNow' }), RESTART_MS);
    return () => clearTimeout(t);
  }, [s.status]);

  useEffect(() => {
    if (!hold) return;
    const t = setTimeout(() => setHold(null), HOLD_MS);
    return () => clearTimeout(t);
  }, [hold]);

  // ---- side effects per event ----
  useEffect(() => {
    const e = s.event;
    if (e.kind === 'opponent') {
      playMoveSound(s.moves[s.ply - 1].san);
    } else if (e.kind === 'correct') {
      rewardMove(s.moves[s.ply - 1], e);
    } else if (e.kind === 'recall' || e.kind === 'sectionCleared') {
      const last = s.moves[s.sections[e.kind === 'recall' ? s.section : s.section - 1] - 1];
      if (e.move) rewardMove(last, e.move);
      const total = s.sections.length;
      const done = e.kind === 'sectionCleared' ? e.section + 1 : s.section;
      setHold({
        fen: last.fenAfter, lastMove: [last.from, last.to], tone: 'good',
        title: e.kind === 'recall' ? 'Now from memory' : `Part ${done} of ${total} locked in`,
        sub: e.kind === 'recall'
          ? (s.section === 0 ? 'Play those moves again without arrows.' : 'Play the line from the start, no arrows.')
          : `Next: moves ${partRange(s, s.section)}. New moves get arrows.`,
      });
      if (e.kind === 'sectionCleared') sounds.sectionCleared();
    } else if (e.kind === 'complete') {
      if (e.move) rewardMove(s.moves[s.ply - 1], e.move);
    } else if (e.kind === 'restart') {
      setHold(null);
    } else if (e.kind === 'wrong') {
      sounds.move();
      setTimeout(() => sounds.wrong(), 90);
      const t = setTimeout(() => dispatch({ type: 'mistakeShown' }), 480);
      return () => clearTimeout(t);
    }
  }, [s.event.seq]);

  // ---- completion ----
  useEffect(() => {
    if (s.status !== 'complete' || handled.current === s.event.seq) return;
    handled.current = s.event.seq;
    const acc = accuracy(s);
    const results: Record<number, boolean> = {};
    for (const [k, v] of Object.entries(s.results)) results[Number(k)] = v;
    if (mode === 'review') {
      gradeCards(opening, variation, results);
      const ok = Object.values(results).every(Boolean);
      const mastered = variationScore(store.get(), opening, variation).level === 'mastered';
      const ms = checkMilestone(opening);
      setReviewStats((r) => ({ ...r, ok: r.ok + (ok ? 1 : 0), total: r.total + 1, xp: r.xp + s.xp, best: Math.max(r.best, s.bestStreak) }));
      addXp(XP_LINE);
      if (ok) sounds.correct();
      announce(ms.milestone, mastered && ok ? variation.name : undefined);
      setTimeout(() => {
        if (qi + 1 < queue.length) setQi(qi + 1);
        else { sounds.lineComplete(); setSummary({ extra: 'Review session complete' }); burstFrom(barRef.current); }
      }, 900);
      return;
    }
    if (mode === 'learn') ensureCards(opening, variation);
    else gradeCards(opening, variation, results);
    addXp(XP_LINE);
    const res = finishVariation(opening, variation, mode, acc);
    if (res.becameMastered) addXp(200);
    sounds.lineComplete();
    setShimmer(true);
    setTimeout(() => setShimmer(false), 1300);
    setTimeout(() => burstFrom(barRef.current), 250);
    setPopDot(vIdx);
    setTimeout(() => setPopDot(null), 900);
    announce(res.milestone, res.becameMastered ? variation.name : undefined);
    setTimeout(() => setSummary({}), celebrationLevel() === 'off' ? 0 : 700);
  }, [s.status, s.event.seq]);

  function announce(milestone?: number, masteredName?: string) {
    const push = (t: Omit<Toast, 'id'>) => {
      const id = ++floatId;
      setToasts((x) => [...x, { ...t, id }]);
      setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 4200);
    };
    if (masteredName) push({ icon: 'star', title: `${masteredName} mastered!`, sub: '+200 XP' });
    if (milestone) {
      const b = BADGE[milestone];
      push({ icon: milestone, title: `${b.name} badge: ${opening.name}`, sub: `${milestone}% of the opening mastered` });
      setTimeout(() => { sounds.milestone(); burstFrom(document.querySelector('.board-frame'), true); }, 500);
    }
  }

  function rewardMove(m: { san: string; to: string }, r: MoveResult) {
    playMoveSound(m.san);
    sounds.correct();
    recordCorrect(r.xp);
    const id = ++floatId;
    setFloats((f) => [...f, { id, xp: r.xp }]);
    setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 1100);
    setFlash({ [m.to]: r.firstTry ? 'good-sq' : 'ok-sq' });
    setTimeout(() => setFlash({}), 450);
  }

  function playMoveSound(san: string) {
    if (san.includes('+') || san.includes('#')) sounds.check();
    else if (san.includes('x')) sounds.capture();
    else sounds.move();
  }

  // ---- board ----
  const liveFen = s.status === 'showingMistake' && s.wrong ? s.wrong.fenAfter
    : s.moves.length === 0 ? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' : s.ply > 0 ? s.moves[s.ply - 1].fenAfter : s.moves[0].fenBefore;
  const liveLast: [string, string] | undefined = s.status === 'showingMistake' && s.wrong ? [s.wrong.from, s.wrong.to]
    : s.ply > 0 ? [s.moves[s.ply - 1].from, s.moves[s.ply - 1].to] : undefined;
  const histView = viewPly !== null ? (viewPly > 0 ? { fen: s.moves[viewPly - 1].fenAfter, lastMove: [s.moves[viewPly - 1].from, s.moves[viewPly - 1].to] as [string, string] } : { fen: s.moves[0].fenBefore }) : null;
  const view = preview ?? browse ?? histView ?? hold;
  const book = s.moves[s.ply];
  const canMove = !view && s.status === 'awaitingUser';
  const canPremove = !view && s.status === 'opponentToMove';

  const shapes: DrawShape[] = [];
  if (canMove && book) {
    if (showsAnswer(s)) shapes.push({ orig: book.from as Key, dest: book.to as Key, brush: 'green' });
    else if (s.hint === 1) shapes.push({ orig: book.from as Key, brush: 'yellow' });
  }
  const banner = hold ?? (s.status === 'restarting'
    ? { title: 'Again from the top', sub: s.mode === 'learn' ? 'Run the line cleanly to move on.' : `Replaying part ${sectionOf(s, s.restartAt ?? 0) + 1}.`, tone: 'again' as const }
    : null);
  const custom: Record<string, string> = { ...flash };
  if (s.status === 'showingMistake' && s.wrong) custom[s.wrong.to] = 'wrong-sq';

  const onMove = useCallback((from: string, to: string) => {
    if (s.status !== 'awaitingUser') return;
    const r = sanFor(liveFen, from, to);
    if (!r) return;
    dispatch({ type: 'userMove', san: r.san, from, to, fenAfter: r.fenAfter, now: Date.now() });
  }, [s.status, liveFen]);

  // ---- navigation / keyboard ----
  const stepBack = () => { setBrowse(null); setViewPly((v) => Math.max(s.startPly, (v ?? s.ply) - 1)); };
  const stepFwd = () => { setBrowse(null); setViewPly((v) => (v === null || v + 1 >= s.ply ? null : v + 1)); };
  const restart = () => { setRunKey((k) => k + 1); };
  const hint = () => { setViewPly(null); setBrowse(null); dispatch({ type: 'hint' }); };
  const goVariation = (i: number) => {
    const n = opening.variations.length;
    const v = opening.variations[(i + n) % n];
    if (mode === 'review') setMode('practice');
    setSel({ openingId: opening.id, variationId: v.id });
    setDrawer(false);
  };
  const switchMode = (m: Mode) => {
    if (m === 'review') { setQueue(buildQueue(scopeOpenings(scope ?? opening.id))); setQi(0); setReviewStats({ ok: 0, total: 0, xp: 0, best: 0, started: Date.now() }); }
    setMode(m);
    setRunKey((k) => k + 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft') stepBack();
      else if (e.key === 'ArrowRight') stepFwd();
      else if (e.key === 'h' || e.key === 'H') hint();
      else if (e.key === 'r' || e.key === 'R') restart();
      else if (e.key === 'f' || e.key === 'F') setFlip((f) => !f);
      else if (e.key === 'Escape') { setDrawer(false); setBrowse(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---- derived progress ----
  const levels = opening.variations.map((v) => variationScore(persisted, opening, v).level);
  const openingPct = openingScore(persisted, opening);
  const due = dueCount(persisted, opening);
  const todayCount = persisted.days[today()]?.correct ?? 0;
  const streakDays = dayStreak(persisted);

  const nextVariation = () => goVariation(vIdx + 1);
  let action: { label: string; onClick: () => void } | null = null;
  if (mode === 'review') action = null;
  else if (s.status === 'complete') action = { label: 'Next variation', onClick: nextVariation };
  else if (mode === 'learn') action = { label: 'Practice from memory', onClick: () => switchMode('practice') };
  else action = { label: 'Learn mode', onClick: () => switchMode('learn') };

  const userMoves = Object.values(s.results);
  const firstTry = userMoves.filter(Boolean).length;
  const seconds = Math.round(((s.finishedAt ?? Date.now()) - s.startedAt) / 1000);

  const reviewEmpty = mode === 'review' && queue.length === 0;

  return (
    <div className="trainer">
      <div className="board-col" ref={boardCol}>
        <div className="plate top" style={{ width: boardSize }}>
          <div className="avatar opp"><PieceIcon role="king" color={opening.side === 'white' ? 'black' : 'white'} size={30} /></div>
          <div>
            <div className="plate-name">Book opponent</div>
            <div className="plate-sub">{opening.side === 'white' ? 'Black' : 'White'} · {variation.name}</div>
          </div>
          <div className="plate-right">
            <span className="daily" title={`Daily goal: ${todayCount}/${settings.dailyGoal} correct moves`}>
              <Ring value={todayCount / settings.dailyGoal} size={26} stroke={3} color="#F2B84B" />
              <span>{Math.min(todayCount, settings.dailyGoal)}/{settings.dailyGoal}</span>
            </span>
            <span className="day-streak" title="Day streak"><Flame size={18} lit={streakDays > 0} /> {streakDays}</span>
            <button className="icon-btn" onClick={props.onSettings} title="Settings"><Icon name="gear" /></button>
          </div>
        </div>
        <div className="board-stage" style={{ width: boardSize, height: boardSize }}>
          {reviewEmpty ? (
            <Board fen={opening.variations[0].moves[Math.min(7, opening.variations[0].moves.length - 1)].fenAfter} orientation={orientation} size={boardSize} viewOnly />
          ) : (
            <Board fen={view?.fen ?? liveFen} orientation={orientation} size={boardSize} movable={canMove || canPremove ? opening.side : undefined}
              lastMove={view ? view.lastMove : liveLast} shapes={view ? [] : shapes} custom={view ? {} : custom} onMove={onMove} />
          )}
          {(browse || viewPly !== null) && (
            <button className="back-to-training" onClick={() => { setBrowse(null); setViewPly(null); }}>Back to training</button>
          )}
          {banner && (
            <div className={`drill-banner ${banner.tone}`} key={banner.title + s.event.seq}>
              <b>{banner.title}</b>
              <span>{banner.sub}</span>
            </div>
          )}
          <div className="toasts">
            {toasts.map((t) => (
              <div key={t.id} className="toast"><span className="toast-icon">{t.icon === 'star' ? <Star size={30} /> : <BadgeArt milestone={t.icon} size={32} />}</span><div><b>{t.title}</b><span>{t.sub}</span></div></div>
            ))}
          </div>
        </div>
        <div className="plate bottom" style={{ width: boardSize }}>
          <div className="avatar me"><PieceIcon role="king" color={opening.side} size={30} /></div>
          <div>
            <div className="plate-name">You</div>
            <div className="plate-sub">{opening.side === 'white' ? 'White' : 'Black'} · {LEVEL_LABEL[levels[vIdx]]}</div>
          </div>
          <div className="plate-right controls">
            <button className="icon-btn" onClick={stepBack} title="Back (←)"><Icon name="left" /></button>
            <button className="icon-btn" onClick={stepFwd} title="Forward (→)"><Icon name="right" /></button>
            <button className="icon-btn" onClick={hint} title="Hint (H)"><Icon name="bulb" /></button>
            <button className="icon-btn" onClick={restart} title="Restart (R)"><Icon name="restart" /></button>
            <button className="icon-btn" onClick={() => setFlip((f) => !f)} title="Flip (F)"><Icon name="flip" /></button>
          </div>
        </div>
      </div>

      <aside className="sidebar">
        <header className="sb-head">
          <button className="icon-btn" onClick={props.onHome} title="All openings"><Icon name="back" size={22} /></button>
          <h1>{opening.name} <span className="for">for {opening.side === 'white' ? 'White' : 'Black'}</span></h1>
          <button className="icon-btn" onClick={() => setDrawer((d) => !d)} title="Variations"><Icon name="list" size={22} /></button>
        </header>
        <div className="sb-nav">
          {mode === 'review' ? (
            <div className="sb-nav-title review">{reviewEmpty ? 'Nothing due right now' : `Review ${Math.min(qi + 1, queue.length)} of ${queue.length} · ${variation.name}`}</div>
          ) : (
            <>
              <button className="icon-btn" onClick={() => goVariation(vIdx - 1)}><Icon name="left" /></button>
              <div className="sb-nav-title"><LevelDot level={levels[vIdx]} /> {variation.name}</div>
              <button className="icon-btn" onClick={() => goVariation(vIdx + 1)}><Icon name="right" /></button>
            </>
          )}
        </div>
        <div className="modes">
          {(['learn', 'practice', 'review'] as Mode[]).map((m) => (
            <button key={m} className={`mode ${mode === m ? 'on' : ''}`} onClick={() => switchMode(m)}>
              {m === 'learn' ? 'Learn' : m === 'practice' ? 'Practice' : 'Review'}
              {m === 'review' && due > 0 && <span className="badge">{due}</span>}
            </button>
          ))}
        </div>
        <div className="sb-body">
          {reviewEmpty ? (
            <div className="empty">
              <div className="empty-icon"><Icon name="check" size={28} /></div>
              <h3>All caught up</h3>
              <p>No positions are due for review{scope ? ' in this opening' : ''}. Cards come due as you learn lines and the days pass. Practice a variation to add more.</p>
              <button className="btn primary" onClick={() => switchMode('practice')}>Practice a line</button>
            </div>
          ) : (
            <AnnotationPane variation={variation} s={s} onPreview={setPreview} onJump={(p) => { setBrowse(p); setPreview(null); }} onHint={hint} />
          )}
          {s.wrong && (s.status === 'awaitingUser' || s.status === 'showingMistake') && !summary && (
            <MistakeCard wrong={s.wrong} book={s.moves[s.wrong.ply]} side={s.side} revealed={s.revealed}
              onReveal={() => dispatch({ type: 'reveal' })} strikes={s.strikes} maxStrikes={s.maxStrikes} />
          )}
          {summary && (
            <Summary
              title={mode === 'review' ? 'Review complete' : `${variation.name} complete!`}
              extra={summary.extra ?? `${mode === 'learn' ? 'Learn' : 'Practice'} · ${LEVEL_LABEL[levels[vIdx]]}`}
              accuracy={mode === 'review' ? (reviewStats.total ? reviewStats.ok / reviewStats.total : 1) : accuracy(s)}
              firstTry={mode === 'review' ? reviewStats.ok : firstTry}
              total={mode === 'review' ? reviewStats.total : userMoves.length}
              bestStreak={mode === 'review' ? reviewStats.best : s.bestStreak}
              xp={mode === 'review' ? reviewStats.xp + reviewStats.total * XP_LINE : s.xp}
              seconds={mode === 'review' ? Math.round((Date.now() - reviewStats.started) / 1000) : seconds}
              actions={mode === 'review'
                ? [{ label: 'Back to openings', onClick: props.onHome }, { label: 'Practice a line', onClick: () => switchMode('practice'), primary: true }]
                : [
                    { label: 'Repeat', onClick: restart },
                    ...(mode === 'learn' ? [{ label: 'Practice from memory', onClick: () => switchMode('practice') }] : []),
                    { label: 'Next variation', onClick: nextVariation, primary: true },
                  ]}
            />
          )}
        </div>
        <ProgressFooter ref={barRef} opening={opening} levels={levels} currentIdx={vIdx} s={s} shimmer={shimmer} floats={floats}
          popDot={popDot} openingPct={openingPct} action={action} onPickVariation={goVariation}
          reviewInfo={mode === 'review' ? 'Spaced review' : undefined} />

        {drawer && (
          <div className="drawer" onClick={() => setDrawer(false)}>
            <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
              <div className="drawer-head">Variations <button className="icon-btn" onClick={() => setDrawer(false)}><Icon name="x" /></button></div>
              {opening.variations.map((v, i) => {
                const sc = variationScore(persisted, opening, v);
                return (
                  <button key={v.id} className={`drawer-item ${i === vIdx ? 'cur' : ''}`} onClick={() => goVariation(i)}>
                    <Ring value={sc.score} size={34} stroke={3.5}>{sc.level === 'mastered' ? <Star size={16} /> : ''}</Ring>
                    <div>
                      <div className="di-name">{v.name}</div>
                      <div className="di-sub">{LEVEL_LABEL[sc.level]} · {Math.ceil(v.moves.length / 2)} moves</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

/** Full-move numbers covered by a drill section, e.g. "4-6". */
function partRange(s: TrainerState, i: number): string {
  const from = i === 0 ? s.startPly : s.sections[i - 1];
  const to = s.sections[i] - 1;
  const a = Math.floor(from / 2) + 1;
  const b = Math.floor(to / 2) + 1;
  return a === b ? `${a}` : `${a}-${b}`;
}

function scopeOpenings(id?: string): Opening[] {
  return id ? OPENINGS.filter((o) => o.id === id) : OPENINGS;
}

function firstUnmastered(o: Opening): string {
  const s = store.get();
  return (o.variations.find((v) => variationScore(s, o, v).level !== 'mastered') ?? o.variations[0]).id;
}
