import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type { AnnMove } from '../data/types';

/** Short, scannable reasons for a book move, derived from the position. */
export interface MoveIdea {
  tags: string[];
  summary: string;
}

const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const CENTER = new Set<Square>(['d4', 'd5', 'e4', 'e5']);
const MAX_TAGS = 3;

function attackedBy(c: Chess, from: Square): Square[] {
  const piece = c.get(from);
  if (!piece) return [];
  const out: Square[] = [];
  for (const f of 'abcdefgh') {
    for (let r = 1; r <= 8; r++) {
      const sq = `${f}${r}` as Square;
      if (sq !== from && c.attackers(sq, piece.color).includes(from)) out.push(sq);
    }
  }
  return out;
}

function firstSentence(text: string): string {
  const m = text.match(/^.*?[.!?](?=\s|$)/);
  return (m ? m[0] : text).trim();
}

export function describeMove(m: AnnMove): MoveIdea {
  const before = new Chess(m.fenBefore);
  const after = new Chess(m.fenAfter);
  const move = new Chess(m.fenBefore).move(m.san);
  const me: Color = move.color;
  const them: Color = me === 'w' ? 'b' : 'w';
  const backRank = me === 'w' ? '1' : '8';
  const tags: string[] = [];

  if (move.isKingsideCastle() || move.isQueensideCastle()) tags.push('Castles to safety', 'Brings the rook toward the center');
  if (move.captured) tags.push(`Takes the ${NAME[move.captured]}`);
  if (after.inCheck()) tags.push('Check');

  if ((move.piece === 'n' || move.piece === 'b') && move.from.endsWith(backRank)) tags.push(`Develops the ${NAME[move.piece]}`);

  if (move.piece === 'p') {
    if (CENTER.has(move.to)) tags.push('Claims the center');
    const strikes = attackedBy(after, move.to).filter((sq) => after.get(sq)?.color === them && after.get(sq)?.type === 'p');
    if (strikes.length && !move.captured) tags.push(`Challenges ${strikes[0]}`);
    const opened = (['b', 'q'] as PieceSymbol[]).find((t) =>
      after.findPiece({ type: t, color: me }).some((sq) => attackedBy(after, sq).length > attackedBy(before, sq).length + 1));
    if (opened) tags.push(`Opens the ${NAME[opened]}`);
  }

  const targets = attackedBy(after, move.to)
    .map((sq) => ({ sq, p: after.get(sq) }))
    .filter((t) => t.p && t.p.color === them && t.p.type !== 'k' && (t.p.type !== 'p' || move.piece !== 'p'))
    .sort((a, b) => VALUE[b.p!.type] - VALUE[a.p!.type]);
  if (targets.length) {
    const t = targets[0];
    tags.push(t.p!.type === 'p' ? `Eyes ${t.sq}` : `Hits the ${NAME[t.p!.type]}`);
  }

  const supports = attackedBy(after, move.to).filter((sq) => {
    const p = after.get(sq);
    return p && p.color === me && p.type === 'p' && CENTER.has(sq) && !attackedBy(before, move.from).includes(sq);
  });
  if (supports.length) tags.push(`Supports ${supports[0]}`);

  const kingSq = after.findPiece({ type: 'k', color: me })[0];
  if (kingSq === (me === 'w' ? 'e1' : 'e8') && move.from.endsWith(backRank) && move.piece !== 'k') {
    const between = me === 'w' ? ['f1', 'g1'] : ['f8', 'g8'];
    if (between.every((sq) => !after.get(sq as Square)) && between.some((sq) => !!before.get(sq as Square))) tags.push('Prepares to castle');
  }

  if (!tags.length) tags.push(move.piece === 'p' ? 'Gains space' : `Improves the ${NAME[move.piece]}`);

  return { tags: [...new Set(tags)].slice(0, MAX_TAGS), summary: m.comment ? firstSentence(m.comment) : '' };
}
