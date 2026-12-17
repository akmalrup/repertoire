// Thin bridge to Stockfish (lite, single-threaded WASM) running in a Web Worker.
type Score = { cp?: number; mate?: number };

let worker: Worker | null = null;
let ready: Promise<boolean> | null = null;
let busy: Promise<unknown> = Promise.resolve();

function boot(): Promise<boolean> {
  if (ready) return ready;
  ready = new Promise((resolve) => {
    try {
      worker = new Worker('/stockfish/stockfish-19-lite-single.js');
      const t = setTimeout(() => resolve(false), 8000);
      worker.onmessage = (e) => {
        if (String(e.data).includes('uciok')) { clearTimeout(t); resolve(true); }
      };
      worker.onerror = () => { clearTimeout(t); resolve(false); };
      worker.postMessage('uci');
    } catch {
      resolve(false);
    }
  });
  return ready;
}

export function warmEngine() { void boot(); }

function evalOnce(fen: string, ms: number): Promise<Score | null> {
  return new Promise((resolve) => {
    if (!worker) return resolve(null);
    let last: Score | null = null;
    const timeout = setTimeout(() => { worker?.postMessage('stop'); }, ms + 400);
    worker.onmessage = (e) => {
      const line = String(e.data);
      const m = line.match(/score (cp|mate) (-?\d+)/);
      if (m) last = m[1] === 'cp' ? { cp: Number(m[2]) } : { mate: Number(m[2]) };
      if (line.startsWith('bestmove')) { clearTimeout(timeout); resolve(last); }
    };
    worker.postMessage('ucinewgame');
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go depth 14 movetime ${ms}`);
  });
}

const toCp = (s: Score) => (s.mate !== undefined ? Math.sign(s.mate || -1) * (10000 - Math.abs(s.mate) * 10) : s.cp ?? 0);

/**
 * Compare the position after the wrong move with the position after the book move.
 * Returns the loss in pawns from the mover's point of view, or null if unavailable.
 */
export async function evalLoss(fenAfterWrong: string, fenAfterBook: string): Promise<number | null> {
  const ok = await boot();
  if (!ok) return null;
  const job = busy.then(async () => {
    const w = await evalOnce(fenAfterWrong, 450);
    const b = await evalOnce(fenAfterBook, 450);
    if (!w || !b) return null;
    // Scores are from the side to move (the opponent); negate for the mover.
    return (-toCp(b) - -toCp(w)) / 100;
  });
  busy = job.catch(() => null);
  return job;
}
