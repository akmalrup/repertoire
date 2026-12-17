import type { AnnMove } from '../data/types';

/** Variation selector that asks for the plain-text form of a glyph rather than an emoji. */
const TEXT_STYLE = '\uFE0E';

const FIG: Record<string, string> = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' };

/** Figurine SAN, e.g. "Nf3" becomes the knight glyph followed by f3. */
export function figurine(san: string): string {
  return san.replace(/^[KQRBN]/, (p) => FIG[p] + TEXT_STYLE).replace(/=([QRBN])/, (_m, p) => '=' + FIG[p] + TEXT_STYLE);
}

export function moveNumber(m: Pick<AnnMove, 'ply' | 'color'>, force = false): string {
  const n = Math.floor(m.ply / 2) + 1;
  if (m.color === 'white') return `${n}.`;
  return force ? `${n}…` : '';
}

export function Fig({ san, className }: { san: string; className?: string }) {
  const m = san.match(/^([KQRBN])(.*)$/);
  if (!m) return <span className={className}>{san}</span>;
  return (
    <span className={className}>
      <span className="fig">{FIG[m[1]]}{TEXT_STYLE}</span>
      {m[2]}
    </span>
  );
}
