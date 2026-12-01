'use client';

import { useNow } from '@/lib/now';
import { useLiveWindow } from '@/lib/plan-view-store';
import { countdown, countdownParts } from '@/lib/time';

const pad = (n: number) => String(n).padStart(2, '0');

// Days, hours and minutes until the weekend starts, as three tiles on the header. Gone once it
// starts. The server does not know the phone's clock, so it renders the tiles with dashes, at
// the same size: the header does not jump when the numbers arrive.
export function Countdown() {
  const now = useNow();
  const { startMs } = useLiveWindow();
  const parts = now === null ? null : countdownParts(now, startMs);
  if (now !== null && parts === null) return null;

  const tiles = [
    { label: 'Days', value: parts ? String(parts.days) : '--', hot: true },
    { label: 'Hours', value: parts ? pad(parts.hours) : '--', hot: false },
    { label: 'Min', value: parts ? pad(parts.minutes) : '--', hot: false },
  ];
  return (
    <div
      role="timer"
      aria-label={now === null ? 'Countdown to the weekend' : (countdown(now, startMs) ?? undefined)}
      className="grid grid-cols-3 gap-2 pt-1"
    >
      {tiles.map((t) => (
        <div
          key={t.label}
          className="flex flex-col items-center gap-0.5 rounded-2xl bg-bar/40 pt-3 pb-2.5 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-hero-text)_12%,transparent)]"
        >
          <span aria-hidden="true" className={`font-mono text-[34px] leading-none font-bold ${t.hot ? 'text-highlight' : 'text-hero-text'}`}>
            {t.value}
          </span>
          <span aria-hidden="true" className="text-[10px] font-semibold uppercase tracking-[0.14em] text-hero-muted">
            {t.label}
          </span>
        </div>
      ))}
    </div>
  );
}
