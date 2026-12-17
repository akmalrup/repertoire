import { useMemo, useState } from 'react';
import { OPENINGS, openingById } from '../data/openings';
import type { Opening, Side } from '../data/types';
import { Board } from '../board/Board';
import { useStore } from '../progress/store';
import { variationScore, openingScore, dueCount, BADGE, dayStreak, buildQueue } from '../progress/mastery';
import { Icon, LevelDot } from './bits';
import { Flame, BadgeArt, PieceIcon } from './art';

interface Props {
  onOpen: (openingId: string, variationId?: string) => void;
  onReview: () => void;
  onSettings: () => void;
}

function keyFen(o: Opening) {
  const v = o.variations[0];
  const ply = Math.min(o.keyPly ?? 4, v.moves.length) - 1;
  return v.moves[ply].fenAfter;
}

export function Home({ onOpen, onReview, onSettings }: Props) {
  const s = useStore((x) => x);
  const [tab, setTab] = useState<Side>(() => (s.last ? openingById(s.last.openingId)?.side ?? 'white' : 'white'));
  const [q, setQ] = useState('');
  const list = OPENINGS.filter((o) => o.side === tab && (o.name + ' ' + o.variations.map((v) => v.name).join(' ')).toLowerCase().includes(q.toLowerCase()));
  const totalDue = useMemo(() => buildQueue(OPENINGS).length, [s.cards]);
  const last = s.last ? openingById(s.last.openingId) : undefined;
  const lastVar = last?.variations.find((v) => v.id === s.last?.variationId);
  const lineCount = OPENINGS.reduce((n, o) => n + o.variations.length, 0);
  const masteredCount = OPENINGS.reduce((n, o) => n + o.variations.filter((v) => variationScore(s, o, v).level === 'mastered').length, 0);

  return (
    <div className="home">
      <header className="home-head">
        <div className="brand"><span className="brand-mark" />Repertoire</div>
        <div className="home-stats">
          <span className="stat"><Flame size={20} lit={dayStreak(s) > 0} /> <b>{dayStreak(s)}</b> day streak</span>
          <button className={`btn ${totalDue ? 'primary' : 'ghost'}`} onClick={onReview}>Review{totalDue ? ` · ${totalDue} due` : ''}</button>
          <button className="btn ghost settings-btn" onClick={onSettings}><Icon name="gear" size={18} /> Settings</button>
        </div>
      </header>

      <section className="hero">
        <div className="kicker">Opening repertoire / {OPENINGS.length} openings / {lineCount} lines</div>
        <h1 className="hero-title">Know your lines<br />before the clock starts.</h1>
        <div className="hero-stats">
          <div><span className="hs-label">Mastered</span><b>{masteredCount}<small>/{lineCount}</small></b></div>
          <div><span className="hs-label">Due for review</span><b>{totalDue}</b></div>
          <div><span className="hs-label">Day streak</span><b>{dayStreak(s)}</b></div>
        </div>
      </section>

      {last && lastVar && (
        <button className="continue" onClick={() => onOpen(last.id, lastVar.id)}>
          <div>
            <div className="cont-label">Continue where you left off</div>
            <div className="cont-title">{last.name} · {lastVar.name}</div>
          </div>
          <span className="btn primary">Continue</span>
        </button>
      )}

      <div className="home-bar">
        <div className="tabs">
          <button className={tab === 'white' ? 'on' : ''} onClick={() => setTab('white')}><PieceIcon role="king" color="white" size={22} /> Play as White</button>
          <button className={tab === 'black' ? 'on' : ''} onClick={() => setTab('black')}><PieceIcon role="king" color="black" size={22} /> Play as Black</button>
        </div>
        <label className="search">
          <Icon name="search" size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search openings and variations" />
        </label>
      </div>

      <div className="grid">
        {list.map((o, i) => {
          const pct = openingScore(s, o);
          const badge = s.badges[o.id] ? BADGE[s.badges[o.id]] : undefined;
          const due = dueCount(s, o);
          return (
            <button key={o.id} className="card" onClick={() => onOpen(o.id)}>
              <div className="card-board">
                <Board fen={keyFen(o)} orientation={o.side} size={232} coordinates={false} viewOnly />
                {due > 0 && <span className="card-due">{due} due</span>}
              </div>
              <div className="card-body">
                <div className="card-index">{String(i + 1).padStart(2, '0')} / {o.eco}</div>
                <div className="card-title"><span>{o.name}</span>{badge && <span className="card-badge" title={`${badge.name} badge`}><BadgeArt milestone={s.badges[o.id]} size={26} /></span>}</div>
                <div className="card-sub">{o.variations.length} variations</div>
                <div className="card-dots">
                  {o.variations.map((v) => <LevelDot key={v.id} level={variationScore(s, o, v).level} />)}
                </div>
                <div className="mbar"><i style={{ width: `${Math.round(pct * 100)}%` }} /></div>
                <div className="card-pct">{Math.round(pct * 100)}% mastered</div>
              </div>
            </button>
          );
        })}
        {list.length === 0 && <p className="muted">No openings match "{q}".</p>}
      </div>
    </div>
  );
}
