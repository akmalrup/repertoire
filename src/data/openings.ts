import type { Opening, OpeningIndex, Variation } from './types';
import { parseAnnotatedPgn } from './pgn';

const indexFiles = import.meta.glob('./openings/*/index.json', { eager: true, import: 'default' }) as Record<string, OpeningIndex>;
const pgnFiles = import.meta.glob('./openings/*/*.pgn', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

export const ORDER_WHITE = ['ruy-lopez', 'italian', 'scotch', 'vienna', 'queens-gambit', 'london', 'catalan', 'english', 'kia', 'reti'];
export const ORDER_BLACK = ['caro-kann', 'sicilian-najdorf', 'french-winawer', 'scandinavian', 'e5-repertoire', 'qgd', 'slav', 'nimzo-indian', 'kings-indian', 'grunfeld'];

function load(): Opening[] {
  const list: Opening[] = [];
  for (const [path, idx] of Object.entries(indexFiles)) {
    const id = path.split('/')[2];
    const variations: Variation[] = idx.variations.map((vid) => {
      const raw = pgnFiles[`./openings/${id}/${vid}.pgn`];
      if (raw === undefined) throw new Error(`Missing PGN ${id}/${vid}.pgn`);
      const parsed = parseAnnotatedPgn(raw, `${id}/${vid}.pgn`);
      return {
        id: vid,
        openingId: id,
        name: parsed.headers.get('Variation') ?? vid,
        intro: parsed.intro,
        moves: parsed.moves,
      };
    });
    list.push({ ...idx, id, variations });
  }
  const order = [...ORDER_WHITE, ...ORDER_BLACK];
  list.sort((a, b) => (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99));
  return list;
}

export const OPENINGS: Opening[] = load();
export const openingById = (id: string) => OPENINGS.find((o) => o.id === id);
export const variationById = (oid: string, vid: string) => openingById(oid)?.variations.find((v) => v.id === vid);
export const pgnSources = pgnFiles;
export const indexSources = indexFiles;
