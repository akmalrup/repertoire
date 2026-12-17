import { forwardRef } from 'react';
import type { Opening } from '../data/types';
import { sectionOf, type TrainerState } from '../trainer/machine';
import { LevelDot } from './bits';
import { Flame } from './art';
import type { Level } from '../progress/mastery';

interface Props {
  opening: Opening;
  levels: Level[];
  currentIdx: number;
  s: TrainerState;
  shimmer: boolean;
  floats: { id: number; xp: number }[];
  popDot: number | null;
  openingPct: number;
  action: { label: string; onClick: () => void } | null;
  onPickVariation: (i: number) => void;
  reviewInfo?: string;
}

export const ProgressFooter = forwardRef<HTMLDivElement, Props>(function ProgressFooter(p, barRef) {
  const { s } = p;
  const userPlies = s.moves.slice(s.startPly, s.endPly).filter((m) => m.color === s.side).map((m) => m.ply);
  const learned = p.levels.filter((l) => l !== 'new').length;
  const nextUser = s.status === 'complete' ? -1 : s.moves.slice(s.ply, s.endPly).find((m) => m.color === s.side)?.ply;
  return (
    <footer className="sb-foot">
      <div className="foot-row">
        <div>
          <div className="foot-title">{p.reviewInfo ?? 'Your progress'}</div>
          <div className="dots">
            {p.levels.map((l, i) => (
              <button key={i} className={`dot-btn ${i === p.currentIdx ? 'cur' : ''}`} title={p.opening.variations[i].name} onClick={() => p.onPickVariation(i)}>
                <LevelDot level={l} pop={p.popDot === i} />
              </button>
            ))}
            <span className="dots-count">{learned}/{p.levels.length}</span>
          </div>
        </div>
        {p.action && <button className="btn primary" onClick={p.action.onClick}>{p.action.label}</button>}
      </div>
      <div className="seg-row">
        <div ref={barRef} className={`segbar ${p.shimmer ? 'shimmer' : ''} ${s.status === 'complete' ? 'done' : ''}`}>
          {userPlies.map((ply, i) => {
            const r = s.results[ply];
            const filled = ply < s.ply;
            const part = sectionOf(s, ply);
            const locked = s.mode === 'learn' && part > s.section;
            const cls = filled ? (r === false ? 'retry' : 'ok') : ply === nextUser ? 'next' : locked ? 'locked' : '';
            const partStart = i > 0 && sectionOf(s, userPlies[i - 1]) !== part;
            return <span key={ply} className={`seg ${cls} ${partStart ? 'part-start' : ''}`} />;
          })}
        </div>
        <div className={`streak ${s.streak >= 3 ? 'on' : ''}`} key={s.streak >= 3 ? s.streak : 'off'}>
          <Flame size={18} lit={s.streak >= 3} /> {s.streak}
        </div>
        <div className="xp-total">{s.xp} XP</div>
        {p.floats.map((f) => <span key={f.id} className="xp-float">+{f.xp} XP</span>)}
      </div>
      <div className="opening-mastery">
        <span>Opening mastery</span>
        <div className="mbar"><i style={{ width: `${Math.round(p.openingPct * 100)}%` }} /></div>
        <span>{Math.round(p.openingPct * 100)}%</span>
      </div>
    </footer>
  );
});
