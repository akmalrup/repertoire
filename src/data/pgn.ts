import { parsePgn, type Node, type ChildNode, type PgnNodeData } from 'chessops/pgn';
import { Chess } from 'chess.js';
import type { AnnMove, Side } from './types';

const NAG: Record<number, string> = { 1: '!', 2: '?', 3: '!!', 4: '??', 5: '!?', 6: '?!' };
const WRONG_RE = /\[%wrong\s+(\S+)\s+"([^"]*)"\]/g;

export class PgnError extends Error {}

export function cleanComment(raw: string[] | undefined): { text: string; wrong: Record<string, string> } {
  const wrong: Record<string, string> = {};
  let text = (raw ?? []).join(' ');
  text = text.replace(WRONG_RE, (_m, san: string, why: string) => {
    wrong[san] = why;
    return '';
  });
  text = text.replace(/\[%[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
  return { text, wrong };
}

function playSan(fen: string, san: string, where: string) {
  const c = new Chess(fen);
  let mv;
  try {
    mv = c.move(san, { strict: false });
  } catch {
    throw new PgnError(`Illegal move "${san}" ${where} (position ${fen})`);
  }
  return { mv, fenAfter: c.fen() };
}

/** Walk a sequence beginning with `first` and following children[0]. */
function walkSeq(first: ChildNode<PgnNodeData>, fen: string, ply: number, where: string): AnnMove[] {
  const out: AnnMove[] = [];
  let node: ChildNode<PgnNodeData> | undefined = first;
  let alts: ChildNode<PgnNodeData>[] = [];
  let curFen = fen;
  let curPly = ply;
  while (node) {
    const d: PgnNodeData = node.data;
    const { mv, fenAfter } = playSan(curFen, d.san, `${where}, ply ${curPly + 1}`);
    const { text, wrong } = cleanComment(d.comments);
    const startC = cleanComment(d.startingComments);
    const move: AnnMove = {
      san: mv.san,
      uci: mv.from + mv.to + (mv.promotion ?? ''),
      from: mv.from,
      to: mv.to,
      fenBefore: curFen,
      fenAfter,
      ply: curPly,
      color: mv.color === 'w' ? 'white' : 'black',
      comment: [startC.text, text].filter(Boolean).join(' '),
      nags: (d.nags ?? []).map((n) => NAG[n] ?? '').join(''),
      wrong: { ...startC.wrong, ...wrong },
      variations: alts.map((a) => walkSeq(a, curFen, curPly, `${where} (sideline)`)),
    };
    out.push(move);
    curFen = fenAfter;
    curPly++;
    const kids: ChildNode<PgnNodeData>[] = node.children;
    node = kids[0];
    alts = kids.slice(1);
  }
  return out;
}

export interface ParsedPgn {
  headers: Map<string, string>;
  intro: string;
  moves: AnnMove[];
}

export function parseAnnotatedPgn(text: string, where = 'pgn'): ParsedPgn {
  const games = parsePgn(text);
  if (games.length === 0) throw new PgnError(`No game found in ${where}`);
  const g = games[0];
  const root: Node<PgnNodeData> = g.moves;
  const start = new Chess().fen();
  const intro = cleanComment(g.comments).text;
  if (root.children.length === 0) return { headers: g.headers, intro, moves: [] };
  // Root alternatives (e.g. "1. e4 (1. d4)") attach to the first move.
  const main = root.children[0];
  const moves = walkSeq(main, start, 0, where);
  const rootAlts = root.children.slice(1);
  if (rootAlts.length) moves[0].variations.push(...rootAlts.map((a) => walkSeq(a, start, 0, where)));
  return { headers: g.headers, intro, moves };
}

export function sideOfPly(ply: number): Side {
  return ply % 2 === 0 ? 'white' : 'black';
}
