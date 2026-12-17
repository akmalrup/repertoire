import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { OPENINGS } from '../src/data/openings';
import type { AnnMove, Side } from '../src/data/types';

function checkSeq(seq: AnnMove[], side: Side, where: string, isMain: boolean, errors: string[]) {
  for (const m of seq) {
    const c = new Chess(m.fenBefore);
    for (const [san, why] of Object.entries(m.wrong)) {
      if (!why.trim()) errors.push(`${where}: empty %wrong text for ${san}`);
      let ok = true;
      try { const mv = c.move(san); if (mv.san === m.san) errors.push(`${where}: %wrong ${san} equals the book move`); c.undo(); }
      catch { ok = false; }
      if (!ok) errors.push(`${where} ply ${m.ply + 1}: %wrong move "${san}" is illegal`);
      if (m.color !== side && isMain) errors.push(`${where}: %wrong on opponent move ${m.san}`);
    }
    if (isMain && m.color === side && !m.comment) errors.push(`${where}: missing comment on ${Math.floor(m.ply / 2) + 1}${m.color === 'white' ? '.' : '…'}${m.san}`);
    m.variations.forEach((v, i) => checkSeq(v, side, `${where} [sideline ${i + 1} at ${m.san}]`, false, errors));
  }
}

describe('opening data integrity', () => {
  it('has 20 openings, 10 per side', () => {
    expect(OPENINGS.filter((o) => o.side === 'white').length).toBe(10);
    expect(OPENINGS.filter((o) => o.side === 'black').length).toBe(10);
  });

  for (const o of OPENINGS) {
    it(`${o.id}: variations are legal, annotated and deep enough`, () => {
      const errors: string[] = [];
      const expected = o.id === 'caro-kann' ? 6 : 5;
      if (o.variations.length < expected) errors.push(`${o.id}: only ${o.variations.length} variations`);
      const ids = new Set<string>();
      for (const v of o.variations) {
        const where = `${o.id}/${v.id}`;
        if (ids.has(v.id)) errors.push(`${where}: duplicate id`);
        ids.add(v.id);
        const min = o.side === 'white' ? 19 : 20;
        if (v.moves.length < min) errors.push(`${where}: mainline only ${v.moves.length} plies (need ≥ ${min})`);
        if (o.side === 'black' && v.moves.length % 2 === 1) errors.push(`${where}: mainline should end on a Black move`);
        if (o.side === 'white' && v.moves.length % 2 === 0) errors.push(`${where}: mainline should end on a White move`);
        checkSeq(v.moves, o.side, where, true, errors);
      }
      expect(errors).toEqual([]);
    });
  }
});
