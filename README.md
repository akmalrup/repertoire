# Repertoire

A local chess opening trainer.

Learn the main lines of 20 openings (10 for White, 10 for Black), 5 to 6 variations each. Off-book moves are rejected, and the sidebar explains why each one is worse.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5199. Everything runs locally; progress is saved in your browser's localStorage.

Other commands: `npm test` checks that every line is legal and annotated and runs the logic tests. `npm run build` builds a static `dist/` (serve it with `npm run preview`).

## How it works

- **Learn**: each line is split into parts of a few moves. New moves are shown with an arrow, then you replay the line from the start without help. A mistake shows the right move and the run starts over, so you only move on after a clean run. Each finished part is added to what you already know until the whole line is in place.
- **Practice**: play the whole line from memory. A wrong move is rejected and explained, then the part you got wrong replays.
- **Review**: spaced repetition. Each of your moves is a card. You master a variation by recalling it correctly on 3 spaced reviews.
- Settings can switch mistakes to "Retry the move" (stay in place, no restarts) and change the part size.
- Keys: ← → step through moves, **H** hint, **R** restart, **F** flip the board.

## Why the drill works this way

- Recalling a move beats rereading it (the testing effect), so arrows only appear the first time a move is seen.
- A mistake is corrected right away. Errors followed by the right answer are remembered better than errors left alone.
- Short parts that are chained together keep each step within working memory, and replaying from the start ties every new part to the moves before it.
- Review mode spaces each position out over days, which matters more for long-term retention than how the line is split up.

## Adding or editing lines

Each variation is an annotated PGN in `src/data/openings/<opening>/<variation>.pgn`, listed in that folder's `index.json`.

- `{comments}` explain moves.
- `(sidelines)` show as indented notes in the sidebar.
- Add an explanation for a tempting wrong move inside the book move's comment:

```
5. Be2 c5 {Strike the base of d4. [%wrong Nd7 "Slower. ...c5 at once challenges the center."]}
```

Run `npm test` after editing. It fails on any illegal move, a missing comment or a line that's too short.
