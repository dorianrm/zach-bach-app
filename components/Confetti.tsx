'use client';

import { useEffect, type CSSProperties } from 'react';

export type ConfettiPiece = { x: number; y: number; r: number; delay: number; color: number; wide: boolean };

const COLORS = ['bg-highlight', 'bg-link', 'bg-hero-text', 'bg-hero-muted'];
const BURST_MS = 1_600;

// The random part of a burst. Made in the tap handler, not during render, so renders stay pure.
export function confettiPieces(count = 40): ConfettiPiece[] {
  return Array.from({ length: count }, () => ({
    x: (Math.random() - 0.5) * 340,
    y: -120 - Math.random() * 200,
    r: (Math.random() - 0.5) * 1080,
    delay: Math.random() * 90,
    color: Math.floor(Math.random() * COLORS.length),
    wide: Math.random() < 0.5,
  }));
}

// A short burst from the middle of the screen. Plain CSS: each piece moves by transform only.
// Taps pass through it. It calls onDone when the last piece has fallen.
export function Confetti({ pieces, onDone }: { pieces: ConfettiPiece[]; onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, BURST_MS);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center overflow-hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className={`absolute animate-confetti rounded-[1px] ${COLORS[p.color]} ${p.wide ? 'h-1.5 w-3' : 'h-3 w-1.5'}`}
          style={{ '--x': `${p.x}px`, '--y': `${p.y}px`, '--r': `${p.r}deg`, animationDelay: `${p.delay}ms` } as CSSProperties}
        />
      ))}
    </div>
  );
}
