import { Chess, type Square, type PieceSymbol, type Color } from 'chess.js';

export interface Explanation {
  text: string;
  rule: string;
  threat?: { from: string; to: string };
}

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const START: Record<string, string[]> = {
  wn: ['b1', 'g1'], wb: ['c1', 'f1'], wq: ['d1'], wr: ['a1', 'h1'], wk: ['e1'],
  bn: ['b8', 'g8'], bb: ['c8', 'f8'], bq: ['d8'], br: ['a8', 'h8'], bk: ['e8'],
};

/** Best material swing available to the side to move in `c` via a single capture. */
function bestCapture(c: Chess) {
  let best: { gain: number; from: string; to: string; san: string; victim: PieceSymbol } | null = null;
  const me = c.turn();
  for (const m of c.moves({ verbose: true })) {
    if (!m.captured) continue;
    const victimVal = VALUE[m.captured];
    c.move(m.san);
    const recapturable = c.isAttacked(m.to as Square, me === 'w' ? 'b' : 'w');
    c.undo();
    const gain = victimVal - (recapturable ? VALUE[m.piece] : 0);
    if (gain >= 1 && (!best || gain > best.gain)) best = { gain, from: m.from, to: m.to, san: m.san, victim: m.captured };
  }
  return best;
}

function mateInOne(c: Chess) {
  for (const m of c.moves({ verbose: true })) {
    c.move(m.san);
    const mate = c.isCheckmate();
    c.undo();
    if (mate) return m;
  }
  return null;
}

/**
 * Rule-based explanation of why `wrongSan` is worse than the book move, from the
 * position `fen`. The first rule that fires wins.
 */
export function explainWrong(fen: string, wrongSan: string, bookSan: string): Explanation {
  const c = new Chess(fen);
  const me: Color = c.turn();
  const fullmove = Number(fen.split(' ')[5]);
  const before = bestCapture(new Chess(fen)); // captures the mover had available before the move
  const mv = c.move(wrongSan);

  // 1. Allows mate in one
  const mate = mateInOne(c);
  if (mate) return { rule: 'mate', text: `This allows checkmate: ${mate.san} ends the game on the spot.`, threat: { from: mate.from, to: mate.to } };

  // 2. Hangs material
  const cap = bestCapture(c);
  if (cap && cap.gain >= 1) {
    const sq = cap.to;
    const what = cap.victim === 'p' ? 'a pawn' : `your ${NAME[cap.victim]} on ${sq}`;
    const verb = cap.victim === 'p' ? 'drops' : 'leaves';
    const tail = cap.victim === 'p' ? `and ${cap.san} simply wins it.` : `hanging: ${cap.san} wins material.`;
    return { rule: 'hangs', text: `${wrongSan} ${verb} ${what} ${tail}`, threat: { from: cap.from, to: cap.to } };
  }

  // 3. Missed a free capture the book move takes? (book move is a capture and wrong isn't)
  if (bookSan.includes('x') && !mv.captured && before && before.gain >= 1) {
    return { rule: 'recapture', text: `You need to recapture here, otherwise you're simply down material. The book move takes back on ${before.to}.` };
  }

  // 4. King walk / losing castling rights
  if (mv.piece === 'k' && !mv.san.startsWith('O-O') && fullmove <= 20) {
    return { rule: 'king', text: 'Moving the king gives up the right to castle and leaves it stuck in the center while the position opens up.' };
  }

  // 5. Early queen sortie
  if (mv.piece === 'q' && fullmove <= 6 && !mv.captured) {
    return { rule: 'queen', text: 'Bringing the queen out this early lets your opponent gain time by attacking her with developing moves.' };
  }

  // 6. Knight on the rim
  if (mv.piece === 'n' && (mv.to[0] === 'a' || mv.to[0] === 'h') && fullmove <= 12) {
    return { rule: 'rim', text: 'A knight on the edge controls only half as many squares. As the saying goes, "a knight on the rim is dim".' };
  }

  // 7. Same piece twice in the opening
  const key = me + mv.piece;
  if (mv.piece !== 'p' && START[key] && !START[key].includes(mv.from) && fullmove <= 10 && !mv.captured) {
    const undeveloped = (['n', 'b'] as PieceSymbol[]).some((p) =>
      START[me + p].some((sq) => { const pc = new Chess(fen).get(sq as Square); return pc && pc.type === p && pc.color === me; }));
    if (undeveloped) return { rule: 'tempo', text: `This moves the same ${NAME[mv.piece]} twice while other pieces are still at home, so you fall behind in development.` };
  }

  // 8. Blocking a central pawn
  const blockSq: Record<string, string> = me === 'w' ? { d3: 'd2', e3: 'e2' } : { d6: 'd7', e6: 'e7' };
  const pawnSq = blockSq[mv.to];
  if ((mv.piece === 'b' || mv.piece === 'n') && pawnSq) {
    const p = c.get(pawnSq as Square);
    if (p && p.type === 'p' && p.color === me) return { rule: 'block', text: `The ${NAME[mv.piece]} on ${mv.to} blocks your ${pawnSq[0]}-pawn, making it hard to free your position.` };
  }

  // 9. Weakening the castled king
  const kingSq = c.findPiece({ type: 'k', color: me })[0];
  if (mv.piece === 'p' && kingSq && ['f', 'g', 'h'].includes(mv.from[0]) && ['f', 'g', 'h'].includes(kingSq[0]) && kingSq !== (me === 'w' ? 'e1' : 'e8')) {
    return { rule: 'weaken', text: 'This pawn move loosens the shelter in front of your king and creates permanent weaknesses.' };
  }

  // 10. Flank pawn moves early
  if (mv.piece === 'p' && ['a', 'h'].includes(mv.from[0]) && fullmove <= 8) {
    return { rule: 'flank', text: 'A rook-pawn move this early does nothing for the center or development and hands your opponent a free tempo.' };
  }

  return { rule: 'offbook', text: `${wrongSan} isn't a blunder, but it isn't part of this line. The book move fits the plan you're learning, so keep the repertoire consistent.` };
}
