import type { ReactNode } from 'react';

// Quiet on purpose: yellow is kept for times, "Now" and buttons.
export function DayHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{children}</h2>
  );
}
