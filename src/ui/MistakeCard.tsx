import { useEffect, useState } from 'react';
import type { AnnMove, Side } from '../data/types';
import type { WrongMove } from '../trainer/machine';
import { explainWrong, type Explanation } from '../explain/rules';
import { evalLoss } from '../explain/engine';
import { Board } from '../board/Board';
import { Fig, moveNumber } from './notation';
import { Icon } from './bits';

interface Props {
  wrong: WrongMove;
  book: AnnMove;
  side: Side;
  revealed: boolean;
  onReveal: () => void;
  strikes: number;
  maxStrikes: number;
}

export function MistakeCard({ wrong, book, side, revealed, onReveal, strikes, maxStrikes }: Props) {
  const hand = book.wrong[wrong.san];
  const [rule, setRule] = useState<Explanation | null>(null);
  const [engine, setEngine] = useState<number | null | 'pending'>('pending');

  useEffect(() => {
    setRule(explainWrong(book.fenBefore, wrong.san, book.san));
    setEngine('pending');
    let alive = true;
    evalLoss(wrong.fenAfter, book.fenAfter).then((v) => alive && setEngine(v)).catch(() => alive && setEngine(null));
    return () => { alive = false; };
  }, [wrong.san, wrong.ply, wrong.fenAfter]);

  const text = hand ?? rule?.text;
  const threat = rule && rule.rule !== 'offbook' && !hand ? rule.threat : rule?.threat;
  const num = moveNumber({ ply: wrong.ply, color: side }, true);

  return (
    <div className="mistake" key={wrong.san + wrong.ply}>
      <div className="mk-head">
        <span className="mk-x"><Icon name="x" size={14} /></span>
        <span>
          <b>{num}<Fig san={wrong.san} /></b> isn't the move here
        </span>
        <span className="mk-strikes">{Array.from({ length: maxStrikes }, (_, i) => <i key={i} className={i < strikes ? 'on' : ''} />)}</span>
      </div>
      <div className="mk-body">
        <div className="mk-text">
          <div className="mk-label">Why it's worse</div>
          <p>{text}</p>
          {engine === 'pending' && <p className="mk-engine muted">Engine is thinking…</p>}
          {typeof engine === 'number' && (
            <p className="mk-engine">
              {engine >= 0.3
                ? <>Engine: this costs about <b>{engine > 50 ? 'the game' : `${engine.toFixed(1)} pawns`}</b> compared with the book move.</>
                : <>Engine: playable, but not part of this repertoire. Stick to the line you're learning.</>}
            </p>
          )}
        </div>
        <div className="mk-mini">
          <Board fen={wrong.fenAfter} orientation={side} size={112} coordinates={false} viewOnly
            lastMove={[wrong.from, wrong.to]}
            shapes={threat ? [{ orig: threat.from as any, dest: threat.to as any, brush: 'red' }] : []} />
        </div>
      </div>
      {revealed ? (
        <div className="mk-right">
          <div className="mk-label">The right idea · <Fig san={book.san} /></div>
          <p>{book.comment}</p>
        </div>
      ) : (
        <button className="btn ghost sm" onClick={onReveal}>Show the right idea</button>
      )}
    </div>
  );
}
