import { CountUp, Ring } from './bits';
import { Flame } from './art';

interface Props {
  title: string;
  accuracy: number;
  firstTry: number;
  total: number;
  bestStreak: number;
  xp: number;
  seconds: number;
  extra?: string;
  actions: { label: string; onClick: () => void; primary?: boolean }[];
}

export function Summary(p: Props) {
  return (
    <div className="summary-wrap">
      <div className="summary">
        <div className="sum-top">
          <Ring value={p.accuracy} size={86} stroke={7}>
            <span className="sum-acc"><CountUp to={Math.round(p.accuracy * 100)} />%</span>
          </Ring>
          <div>
            <div className="sum-title">{p.title}</div>
            {p.extra && <div className="sum-extra">{p.extra}</div>}
            <div className="sum-xp">+<CountUp to={p.xp} ms={1200} /> XP</div>
          </div>
        </div>
        <div className="sum-stats">
          <div><b>{p.firstTry}/{p.total}</b><span>first try</span></div>
          <div><b className="with-art"><Flame size={18} lit={p.bestStreak >= 3} /> {p.bestStreak}</b><span>best streak</span></div>
          <div><b>{Math.floor(p.seconds / 60)}:{String(p.seconds % 60).padStart(2, '0')}</b><span>time</span></div>
        </div>
        <div className="sum-actions">
          {p.actions.map((a) => <button key={a.label} className={`btn ${a.primary ? 'primary' : 'ghost'}`} onClick={a.onClick}>{a.label}</button>)}
        </div>
      </div>
    </div>
  );
}
