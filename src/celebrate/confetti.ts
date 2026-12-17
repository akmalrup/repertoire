import confetti from 'canvas-confetti';
import { store } from '../progress/store';

const COLORS = ['#81B64C', '#A3D16A', '#FFFFFF', '#DCE7EF', '#7DA2C1', '#F2B84B'];

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const celebrationLevel = () => (reduced() ? 'subtle' : store.get().settings.celebrations);

export function burstFrom(el: Element | null, big = false) {
  const lvl = celebrationLevel();
  if (lvl !== 'full' || !el) return;
  const r = el.getBoundingClientRect();
  const x = (r.left + r.width / 2) / window.innerWidth;
  const y = (r.top + r.height / 2) / window.innerHeight;
  confetti({
    particleCount: big ? 160 : 70,
    spread: big ? 100 : 70,
    startVelocity: big ? 42 : 30,
    gravity: 1.05,
    ticks: big ? 260 : 170,
    scalar: big ? 0.95 : 0.8,
    origin: { x, y },
    colors: COLORS,
    disableForReducedMotion: true,
    zIndex: 50,
  });
  if (big) {
    setTimeout(() => {
      confetti({ particleCount: 60, angle: 60, spread: 60, origin: { x: 0, y: 0.75 }, colors: COLORS, zIndex: 50, disableForReducedMotion: true });
      confetti({ particleCount: 60, angle: 120, spread: 60, origin: { x: 1, y: 0.75 }, colors: COLORS, zIndex: 50, disableForReducedMotion: true });
    }, 180);
  }
}
