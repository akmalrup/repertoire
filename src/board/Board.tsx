import { useEffect, useLayoutEffect, useRef } from 'react';
import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Key, Dests, Color } from 'chessground/types';
import type { DrawShape } from 'chessground/draw';
import { Chess, type Square } from 'chess.js';
import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.cburnett.css';

export interface BoardProps {
  fen: string;
  orientation: Color;
  size: number;
  /** The side the user plays. Moves outside their turn are queued as premoves. Undefined locks the board. */
  movable?: Color;
  lastMove?: [string, string];
  shapes?: DrawShape[];
  custom?: Record<string, string>; // square -> css class
  onMove?: (from: string, to: string) => void;
  coordinates?: boolean;
  viewOnly?: boolean;
}

export function destsFor(fen: string): Dests {
  const c = new Chess(fen);
  const d: Dests = new Map();
  for (const m of c.moves({ verbose: true })) {
    const arr = d.get(m.from as Key) ?? [];
    arr.push(m.to as Key);
    d.set(m.from as Key, arr);
  }
  return d;
}

const FILES = 'abcdefgh';

export function Board(p: BoardProps) {
  const el = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const onMove = useRef(p.onMove);
  onMove.current = p.onMove;

  useEffect(() => {
    api.current = Chessground(el.current!, {
      coordinates: false,
      viewOnly: p.viewOnly,
      animation: { enabled: true, duration: 160 },
      highlight: { lastMove: true, check: true },
      movable: { free: false, showDests: true, rookCastle: false, events: { after: (o, d) => onMove.current?.(o, d) } },
      premovable: { enabled: true, showDests: true },
      draggable: { showGhost: true },
      drawable: { enabled: true, visible: true, defaultSnapToValidMove: true },
      addPieceZIndex: false,
    });
    return () => api.current?.destroy();
  }, []);

  // Layout effect so a position restored with flushSync is live before chessground sees the same pointer event.
  useLayoutEffect(() => {
    const a = api.current;
    if (!a) return;
    const c = new Chess(p.fen);
    const turn: Color = c.turn() === 'w' ? 'white' : 'black';
    const custom = new Map<Key, string>(Object.entries(p.custom ?? {}) as [Key, string][]);
    a.set({
      fen: p.fen,
      orientation: p.orientation,
      turnColor: turn,
      lastMove: p.lastMove as Key[] | undefined,
      check: c.inCheck() ? turn : false,
      movable: { color: p.movable, dests: p.movable === turn ? destsFor(p.fen) : new Map() },
      highlight: { custom },
    });
    if (!p.movable) a.cancelPremove();
    else if (p.movable === turn) a.playPremove();
    const shapes = p.shapes ?? [];
    a.setAutoShapes(shapes);
    const r = requestAnimationFrame(() => a.setAutoShapes([...shapes]));
    return () => cancelAnimationFrame(r);
  }, [p.fen, p.orientation, p.movable, p.lastMove?.[0], p.lastMove?.[1], JSON.stringify(p.shapes), JSON.stringify(p.custom)]);

  useEffect(() => { api.current?.redrawAll(); }, [p.size]);

  const coords = p.coordinates !== false;
  const sq = p.size / 8;
  const white = p.orientation === 'white';
  return (
    <div className="board-frame" style={{ width: p.size, height: p.size }}>
      <div ref={el} className="board-cg" style={{ width: p.size, height: p.size }} />
      {coords && (
        <div className="coords" style={{ fontSize: Math.max(9, sq * 0.17) }}>
          {Array.from({ length: 8 }, (_, row) => {
            const rank = white ? 8 - row : row + 1;
            const file = white ? 0 : 7;
            const dark = (file + rank) % 2 === 1;
            return <span key={'r' + row} className={dark ? 'on-dark' : 'on-light'} style={{ top: row * sq + sq * 0.05, left: sq * 0.07 }}>{rank}</span>;
          })}
          {Array.from({ length: 8 }, (_, col) => {
            const fileIdx = white ? col : 7 - col;
            const rank = white ? 1 : 8;
            const dark = (fileIdx + rank) % 2 === 1;
            return <span key={'f' + col} className={dark ? 'on-dark' : 'on-light'} style={{ left: col * sq + sq - sq * 0.2, top: p.size - sq * 0.27 }}>{FILES[fileIdx]}</span>;
          })}
        </div>
      )}
    </div>
  );
}

export function sanFor(fen: string, from: string, to: string): { san: string; fenAfter: string; captured: boolean; check: boolean } | null {
  const c = new Chess(fen);
  try {
    const m = c.move({ from: from as Square, to: to as Square, promotion: 'q' });
    return { san: m.san, fenAfter: c.fen(), captured: !!m.captured, check: c.inCheck() };
  } catch {
    return null;
  }
}
