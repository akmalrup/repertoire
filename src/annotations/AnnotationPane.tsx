import { useEffect, useMemo, useRef } from 'react';
import type { AnnMove, Variation } from '../data/types';
import { showsAnswer, type TrainerState } from '../trainer/machine';
import { Icon } from '../ui/bits';
import { describeMove } from '../explain/ideas';
import { Fig, moveNumber } from '../ui/notation';

export interface Preview { fen: string; lastMove?: [string, string] }

interface Props {
  variation: Variation;
  s: TrainerState;
  onPreview: (p: Preview | null) => void;
  onJump: (p: Preview) => void;
  /** Plies shown on the board while reviewing history; the card shows the move that led there. */
  cursor: number | null;
  onSelect: (ply: number) => void;
  onHint: () => void;
}

function IdeaCard({ move }: { move: AnnMove }) {
  const idea = useMemo(() => describeMove(move), [move]);
  return (
    <div className="idea-card">
      <span className="idea-label">Idea</span>
      <div className="idea-tags">
        {idea.tags.map((t) => <span key={t} className="idea-tag">{t}</span>)}
      </div>
      {!move.comment && idea.summary && <p className="idea-summary">{idea.summary}</p>}
    </div>
  );
}

function Sideline({ seq, depth, onPreview, onJump }: { seq: AnnMove[]; depth: number; onPreview: Props['onPreview']; onJump: Props['onJump'] }) {
  return (
    <div className={`sideline d${Math.min(depth, 3)}`}>
      {seq.map((m, i) => (
        <span key={m.ply + m.san + i} className="sl-item">
          <button
            className="sl-move"
            onMouseEnter={() => onPreview({ fen: m.fenAfter, lastMove: [m.from, m.to] })}
            onMouseLeave={() => onPreview(null)}
            onClick={() => onJump({ fen: m.fenAfter, lastMove: [m.from, m.to] })}
          >
            <span className="num">{moveNumber(m, i === 0)}</span>
            <Fig san={m.san} />
            {m.nags && <span className={`nag ${m.nags.includes('?') ? 'bad' : 'good'}`}>{m.nags}</span>}
          </button>
          {m.comment && <span className="sl-comment"> {m.comment} </span>}{' '}
          {m.variations.map((v, j) => <Sideline key={j} seq={v} depth={depth + 1} onPreview={onPreview} onJump={onJump} />)}
        </span>
      ))}
    </div>
  );
}

export function AnnotationPane({ variation, s, onPreview, onJump, onHint, cursor, onSelect }: Props) {
  const end = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLDivElement>(null);
  const selected = cursor !== null && cursor > s.startPly ? cursor - 1 : null;
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [s.ply, s.status, s.revealed, s.hint]);
  useEffect(() => {
    if (selected !== null) selectedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selected]);

  const played = s.moves.slice(s.startPly, s.ply);
  const next = s.status === 'awaitingUser' || s.status === 'showingMistake' ? s.moves[s.ply] : undefined;
  const showNext = next && showsAnswer(s);

  return (
    <div className="ann">
      {s.mode !== 'review' && s.startPly === 0 && variation.intro && <p className="ann-intro">{variation.intro}</p>}
      {s.mode === 'review' && <p className="ann-intro">Review: play the book move in this position.</p>}
      {played.map((m, i) => {
        const current = i === played.length - 1;
        const mine = m.color === s.side;
        const res = s.results[m.ply];
        return (
          <div key={m.ply} ref={selected === m.ply ? selectedRef : undefined} className={`mv-block ${current ? 'current' : 'past'} ${selected === m.ply ? 'selected' : ''}`}>
            <div className="mv-line">
              <button className={`chip ${mine ? 'mine' : ''} ${selected === m.ply ? 'on' : ''}`} title="Show the idea behind this move"
                onMouseEnter={() => onPreview({ fen: m.fenAfter, lastMove: [m.from, m.to] })} onMouseLeave={() => onPreview(null)} onClick={() => onSelect(m.ply)}>
                <span className="num">{moveNumber(m, true)}</span>
                <Fig san={m.san} />
                {m.nags && <span className="nag good">{m.nags}</span>}
              </button>
              {mine && res !== undefined && <span className={`res ${res ? 'ok' : 'retry'}`}><Icon name={res ? 'check' : 'retry'} size={13} /></span>}
            </div>
            {selected === m.ply && <IdeaCard move={m} />}
            {m.comment && <p className="mv-comment">{m.comment}</p>}
            {m.variations.map((v, j) => <Sideline key={j} seq={v} depth={1} onPreview={onPreview} onJump={onJump} />)}
          </div>
        );
      })}
      {next && (
        <div className={`your-move ${showNext ? 'revealed' : ''}`}>
          <div className="ym-label">{showNext ? 'Book move' : 'Your move'}</div>
          {showNext ? (
            <>
              <div className="mv-line">
                <span className="chip ghost"><span className="num">{moveNumber(next, true)}</span><Fig san={next.san} /></span>
              </div>
              {next.comment && <p className="mv-comment">{next.comment}</p>}
            </>
          ) : (
            <div className="ym-ask">
              <p className="mv-comment muted">What's the book move here?</p>
              <button className={`hint-btn ${s.hint === 1 ? 'step2' : ''}`} onClick={onHint} title="Hint (H)">
                <Icon name="bulb" size={16} />
                {s.hint === 0 ? 'Hint' : 'Show move'}
              </button>
            </div>
          )}
        </div>
      )}
      {s.status === 'complete' && <div className="line-done"><Icon name="check" size={16} /> Line complete</div>}
      <div ref={end} style={{ height: 1 }} />
    </div>
  );
}
