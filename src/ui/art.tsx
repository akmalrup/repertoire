// Illustrated icons drawn as inline SVG so they look the same on every platform.
import { useId, useLayoutEffect, useRef } from 'react';

export function Flame({ size = 18, lit = true, className = '' }: { size?: number; lit?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={`art flame ${lit ? 'lit' : 'unlit'} ${className}`} width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id={`fo${id}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ff4d1a" />
          <stop offset=".55" stopColor="#ff7a1a" />
          <stop offset="1" stopColor="#ffb52e" />
        </linearGradient>
        <linearGradient id={`fi${id}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ffd84a" />
          <stop offset="1" stopColor="#fff7c9" />
        </linearGradient>
      </defs>
      <path d="M16 2.5C18.6 7 24.6 10.2 25.6 17c1 7-4 12.5-9.6 12.5-5.6 0-10.6-4-9.9-10.7.5-4.3 3.3-6.8 4.3-9.8 1.3 2.5 2.3 3.8 3.3 4.2-.2-3.7.6-7.7 2.3-10.7Z"
        fill={`url(#fo${id})`} stroke="#5c1806" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M16 29.5c5.6 0 10.6-5.5 9.6-12.5-.5-3.4-2.1-5.8-3.9-7.8 1.4 3.8 1.8 8.3.2 12.3-1.4 3.7-3.6 6.5-5.9 8Z" fill="#d93a12" opacity=".55" />
      <path d="M16 14c2.2 3 5 5 4.6 9-.4 3.2-2.4 4.6-4.6 4.6-2.4 0-4.4-1.8-4.2-4.4.2-2.4 1.8-3.4 2.4-5.6.8 1.2 1.4 1.6 2 1.6-.4-1.8-.6-3.4-.2-5.2Z"
        fill={`url(#fi${id})`} stroke="#c2410c" strokeWidth=".9" strokeLinejoin="round" />
      <path d="M10.4 19c-.1-2.2.8-3.8 1.7-4.8" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".85" />
      <circle cx="13.2" cy="11.6" r=".9" fill="#fff" opacity=".85" />
      <circle cx="14.8" cy="22.4" r=".7" fill="#fff" />
    </svg>
  );
}

const STAR = 'M16 4.5l3.4 7 7.6 1.1-5.5 5.4 1.3 7.6L16 22l-6.8 3.6 1.3-7.6L5 12.6l7.6-1.1Z';

export function Star({ size = 18 }: { size?: number }) {
  return (
    <svg className="art" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <path d={STAR} fill="#ffcc33" stroke="#7a4a00" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M16 4.5l3.4 7 7.6 1.1-5.5 5.4 1.3 7.6L16 22Z" fill="#f0a500" opacity=".55" />
      <path d="M12.8 12.4 14.6 9" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" opacity=".9" />
    </svg>
  );
}

const MEDAL: Record<number, { face: string; rim: string; shade: string; ribbonA: string; ribbonB: string }> = {
  25: { face: '#e59a5c', rim: '#a5582a', shade: '#c9763c', ribbonA: '#4f7fc9', ribbonB: '#3a64a8' },
  50: { face: '#eef3f8', rim: '#8ea3b8', shade: '#c7d3df', ribbonA: '#7a5fc9', ribbonB: '#5d45a3' },
  75: { face: '#ffd23f', rim: '#b67d00', shade: '#f0aa10', ribbonA: '#e25c4b', ribbonB: '#b8402f' },
};

export function BadgeArt({ milestone, size = 28 }: { milestone: number; size?: number }) {
  if (milestone >= 100) return <Crown size={size} />;
  const c = MEDAL[milestone] ?? MEDAL[25];
  return (
    <svg className="art" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <path d="M9 2.5h5.5l3.5 9h-5.5Z" fill={c.ribbonA} stroke="#1d1b18" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M23 2.5h-5.5l-3.5 9h5.5Z" fill={c.ribbonB} stroke="#1d1b18" strokeWidth="1.3" strokeLinejoin="round" />
      <circle cx="16" cy="20" r="9.5" fill={c.face} stroke={c.rim} strokeWidth="2" />
      <path d="M16 29.5a9.5 9.5 0 0 0 9.5-9.5h-3a6.5 6.5 0 0 1-6.5 6.5Z" fill={c.shade} />
      <circle cx="16" cy="20" r="6.3" fill="none" stroke={c.rim} strokeWidth="1" opacity=".6" />
      <path d="M16 15.6l1.4 2.9 3.1.4-2.3 2.2.6 3.1-2.8-1.5-2.8 1.5.6-3.1-2.3-2.2 3.1-.4Z" fill={c.rim} />
      <path d="M10 17.5a6.8 6.8 0 0 1 3.4-4" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" opacity=".85" />
    </svg>
  );
}

export function Crown({ size = 28 }: { size?: number }) {
  return (
    <svg className="art" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <path d="M5 11l5.5 5L16 7l5.5 9L27 11l-2.2 13H7.2Z" fill="#ffcc33" stroke="#6b4200" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M16 7l5.5 9L27 11l-2.2 13H16Z" fill="#f0a500" opacity=".5" />
      <rect x="7" y="23.5" width="18" height="4" rx="1.2" fill="#f0a500" stroke="#6b4200" strokeWidth="1.6" />
      <circle cx="16" cy="18.5" r="2" fill="#e25c4b" stroke="#6b4200" strokeWidth="1" />
      <circle cx="10.5" cy="20" r="1.4" fill="#4f9fe0" stroke="#6b4200" strokeWidth=".9" />
      <circle cx="21.5" cy="20" r="1.4" fill="#4f9fe0" stroke="#6b4200" strokeWidth=".9" />
      {[[5, 11], [16, 7], [27, 11]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.8" fill="#fff3c4" stroke="#6b4200" strokeWidth="1.1" />)}
      <path d="M9 15.5 10.2 21" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity=".8" />
    </svg>
  );
}

/**
 * A piece image from the board's piece set. Chessground styles pieces through a custom
 * <piece> element, which React warns about, so the element is created directly.
 */
export function PieceIcon({ role, color, size = 26 }: { role: 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn'; color: 'white' | 'black'; size?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const piece = document.createElement('piece');
    piece.className = `${role} ${color}`;
    ref.current?.replaceChildren(piece);
  }, [role, color]);
  return <span ref={ref} className="cg-wrap piece-icon" style={{ width: size, height: size }} aria-hidden />;
}
