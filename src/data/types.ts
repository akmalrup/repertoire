export type Side = 'white' | 'black';

export interface AnnMove {
  san: string;
  uci: string; // e2e4
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  ply: number; // 0-based half-move index from the start position
  color: Side; // side that plays this move
  comment: string;
  nags: string; // "!", "?!" ...
  wrong: Record<string, string>; // tempting wrong SAN -> why it's worse
  variations: AnnMove[][]; // alternatives to THIS move (each a sequence)
}

export interface Variation {
  id: string;
  name: string;
  openingId: string;
  intro: string;
  moves: AnnMove[];
}

export interface OpeningIndex {
  name: string;
  side: Side;
  eco: string;
  summary: string;
  keyPly?: number;
  variations: string[]; // variation ids in display order
}

export interface Opening extends Omit<OpeningIndex, 'variations'> {
  id: string;
  variations: Variation[];
}
