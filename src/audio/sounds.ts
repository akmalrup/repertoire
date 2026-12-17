// All sounds are synthesized with the Web Audio API; there are no audio files.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let volume = 0.7;
let muted = false;

export type MoveSound = 'wood' | 'felt' | 'clack' | 'marble';
export type CorrectSound = 'cling' | 'glass' | 'chime' | 'pop' | 'none';
export type WrongSound = 'bonk' | 'buzz' | 'woodblock' | 'thump';

export interface SoundPrefs { move: MoveSound; correct: CorrectSound; wrong: WrongSound }
let prefs: SoundPrefs = { move: 'wood', correct: 'cling', wrong: 'bonk' };

export const SOUND_OPTIONS = {
  move: [
    { id: 'wood', label: 'Wood', hint: 'Warm wooden thud' },
    { id: 'felt', label: 'Felt', hint: 'Soft, weighted, low' },
    { id: 'clack', label: 'Clack', hint: 'Crisp and snappy' },
    { id: 'marble', label: 'Marble', hint: 'Bright stone tap' },
  ],
  correct: [
    { id: 'cling', label: 'Cling', hint: 'Small bell' },
    { id: 'glass', label: 'Glass', hint: 'Soft, airy ting' },
    { id: 'chime', label: 'Chime', hint: 'Two quick notes' },
    { id: 'pop', label: 'Pop', hint: 'Playful bubble' },
    { id: 'none', label: 'Off', hint: 'Move sound only' },
  ],
  wrong: [
    { id: 'bonk', label: 'Bonk', hint: 'Muted two-note drop' },
    { id: 'buzz', label: 'Buzz', hint: 'Short low buzz' },
    { id: 'woodblock', label: 'Woodblock', hint: 'Two falling knocks' },
    { id: 'thump', label: 'Thump', hint: 'Dull, very low' },
  ],
} as const;

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.connect(ctx.destination);
    applyVolume();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function applyVolume() {
  if (master) master.gain.value = muted ? 0 : volume;
}

export function setVolume(v: number, m: boolean) {
  volume = v;
  muted = m;
  applyVolume();
}

export function setSoundPrefs(p: SoundPrefs) {
  prefs = p;
}

export function unlockAudio() {
  ac();
}

const jitter = (amount = 0.04) => 1 + (Math.random() * 2 - 1) * amount;

// ---------- primitives ----------

function noiseBuffer(c: AudioContext, seconds: number) {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  return buf;
}

interface ToneOpts { type?: OscillatorType; to?: number; attack?: number }

function tone(c: AudioContext, freq: number, t: number, dur: number, gain: number, o: ToneOpts = {}) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur * 0.8);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + (o.attack ?? 0.006));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master!);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(c: AudioContext, t: number, dur: number, gain: number, filter: BiquadFilterType, freq: number, q = 0.7) {
  const n = c.createBufferSource();
  n.buffer = noiseBuffer(c, dur);
  const f = c.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(master!);
  n.start(t);
}

// ---------- move sounds ----------

function moveSound(c: AudioContext, t: number, kind: MoveSound, bright = 1, gain = 1) {
  const j = jitter();
  switch (kind) {
    case 'wood':
      tone(c, 150 * j * bright, t, 0.13, 0.85 * gain, { to: 68 * j, attack: 0.004 });
      noise(c, t, 0.035, 0.55 * gain, 'lowpass', 900 * bright * j);
      tone(c, 420 * j * bright, t, 0.05, 0.12 * gain, { type: 'triangle', attack: 0.003 });
      break;
    case 'felt':
      tone(c, 110 * j * bright, t, 0.18, 0.9 * gain, { to: 55 * j, attack: 0.008 });
      noise(c, t, 0.05, 0.35 * gain, 'lowpass', 500 * bright * j);
      break;
    case 'clack':
      noise(c, t, 0.025, 0.9 * gain, 'bandpass', 2400 * bright * j, 1.4);
      tone(c, 220 * j * bright, t, 0.07, 0.45 * gain, { to: 120 * j, attack: 0.002 });
      tone(c, 1250 * j * bright, t, 0.03, 0.1 * gain, { type: 'triangle', attack: 0.001 });
      break;
    case 'marble':
      tone(c, 780 * j * bright, t, 0.09, 0.3 * gain, { attack: 0.001 });
      tone(c, 1960 * j * bright, t, 0.05, 0.12 * gain, { attack: 0.001 });
      tone(c, 160 * j, t, 0.08, 0.5 * gain, { to: 90, attack: 0.002 });
      noise(c, t, 0.02, 0.5 * gain, 'highpass', 3000);
      break;
  }
}

// ---------- correct sounds ----------

/** Bell-like strike: inharmonic partials with a fast attack and a soft tail. */
function bell(c: AudioContext, t: number, base: number, gain: number) {
  const partials: [number, number, number][] = [[1, 1, 0.55], [2.76, 0.42, 0.22], [5.4, 0.18, 0.09], [8.93, 0.07, 0.05]];
  for (const [mult, amp, dur] of partials) tone(c, base * mult, t, dur, gain * amp);
  noise(c, t, 0.015, gain * 0.5, 'highpass', 6000);
}

function correctSound(c: AudioContext, t: number, kind: CorrectSound, gain = 1) {
  switch (kind) {
    case 'cling':
      bell(c, t, 1760, 0.16 * gain);
      break;
    case 'glass':
      tone(c, 2637, t, 0.6, 0.07 * gain, { attack: 0.01 });
      tone(c, 5274, t, 0.25, 0.025 * gain, { attack: 0.01 });
      break;
    case 'chime':
      tone(c, 1318.5, t, 0.3, 0.1 * gain);
      tone(c, 1975.5, t + 0.08, 0.45, 0.1 * gain);
      break;
    case 'pop':
      tone(c, 420, t, 0.09, 0.28 * gain, { to: 980, attack: 0.002 });
      noise(c, t + 0.05, 0.012, 0.25 * gain, 'highpass', 4000);
      break;
    case 'none':
      break;
  }
}

// ---------- wrong sounds ----------

function wrongSound(c: AudioContext, t: number, kind: WrongSound) {
  switch (kind) {
    case 'bonk':
      tone(c, 196, t, 0.18, 0.22, { type: 'triangle' });
      tone(c, 155.6, t + 0.12, 0.26, 0.22, { type: 'triangle' });
      break;
    case 'buzz': {
      const osc = c.createOscillator();
      const f = c.createBiquadFilter();
      const g = c.createGain();
      osc.type = 'square';
      osc.frequency.value = 98;
      f.type = 'lowpass';
      f.frequency.value = 600;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.01);
      g.gain.setValueAtTime(0.09, t + 0.16);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(f).connect(g).connect(master!);
      osc.start(t);
      osc.stop(t + 0.26);
      break;
    }
    case 'woodblock':
      tone(c, 880, t, 0.07, 0.25, { attack: 0.001 });
      noise(c, t, 0.02, 0.2, 'bandpass', 1800, 2);
      tone(c, 587, t + 0.11, 0.09, 0.25, { attack: 0.001 });
      noise(c, t + 0.11, 0.02, 0.2, 'bandpass', 1200, 2);
      break;
    case 'thump':
      tone(c, 90, t, 0.3, 0.6, { to: 45, attack: 0.005 });
      noise(c, t, 0.06, 0.2, 'lowpass', 300);
      break;
  }
}

// ---------- public API ----------

export const sounds = {
  move() {
    const c = ac(); if (!c) return;
    moveSound(c, c.currentTime, prefs.move);
  },
  capture() {
    const c = ac(); if (!c) return;
    moveSound(c, c.currentTime, prefs.move, 1.35);
    moveSound(c, c.currentTime + 0.025, prefs.move, 1.8, 0.35);
  },
  check() {
    const c = ac(); if (!c) return;
    moveSound(c, c.currentTime, prefs.move);
    tone(c, 1760, c.currentTime + 0.02, 0.12, 0.06, { type: 'triangle' });
  },
  correct() {
    const c = ac(); if (!c) return;
    correctSound(c, c.currentTime + 0.05, prefs.correct);
  },
  wrong() {
    const c = ac(); if (!c) return;
    wrongSound(c, c.currentTime + 0.05, prefs.wrong);
  },
  sectionCleared() {
    const c = ac(); if (!c) return;
    const t = c.currentTime + 0.1;
    bell(c, t, 1760, 0.18);
    bell(c, t + 0.13, 2349.3, 0.16);
  },
  lineComplete() {
    const c = ac(); if (!c) return;
    const t = c.currentTime + 0.12;
    bell(c, t, 1760, 0.2);
    bell(c, t + 0.14, 1760, 0.2);
    tone(c, 2637, t + 0.14, 0.9, 0.025);
  },
  milestone() {
    const c = ac(); if (!c) return;
    const t = c.currentTime + 0.1;
    bell(c, t, 1318.5, 0.22);
    bell(c, t + 0.16, 1760, 0.2);
    bell(c, t + 0.32, 2093, 0.18);
  },
  preview(kind: 'move' | 'correct' | 'wrong', id: string) {
    const c = ac(); if (!c) return;
    const t = c.currentTime + 0.02;
    if (kind === 'move') moveSound(c, t, id as MoveSound);
    if (kind === 'correct') { moveSound(c, t, prefs.move); correctSound(c, t + 0.05, id as CorrectSound); }
    if (kind === 'wrong') { moveSound(c, t, prefs.move); wrongSound(c, t + 0.09, id as WrongSound); }
  },
};
