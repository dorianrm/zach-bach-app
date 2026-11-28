import type { ReactNode } from 'react';
import { TabBar, type Tab } from './TabBar';

type Props = {
  active?: Tab; // Omit to hide the tab bar (gate and join pages).
  headerNote?: ReactNode; // A line under the dates, e.g. the countdown.
  headerAside?: ReactNode; // Bottom row of the header, e.g. updated stamp + Venmo.
  children: ReactNode;
};

export function PageShell({ active, headerNote, headerAside, children }: Props) {
  return (
    <>
      <header className="relative isolate overflow-hidden border-b border-line bg-hero text-hero-text">
        {/* A soft light that drifts slowly across the header. Moves by transform only. */}
        <div
          aria-hidden="true"
          className="absolute -inset-1/2 -z-10 animate-drift bg-[radial-gradient(circle_at_70%_30%,color-mix(in_srgb,var(--color-link)_45%,transparent),transparent_40%),radial-gradient(circle_at_25%_75%,color-mix(in_srgb,var(--color-bar)_50%,transparent),transparent_45%)]"
        />
        <div className="mx-auto flex max-w-xl flex-col gap-3.5 px-6 pt-9 pb-7">
          <p className="text-[13px] font-medium uppercase tracking-[0.16em] text-highlight">The bachelor weekend</p>
          <h1 className="text-[52px] leading-[0.95] font-bold font-stretch-condensed uppercase tracking-[0.01em]">
            Zach Attack
          </h1>
          <p className="text-[15px] text-hero-muted">Dec 18-19 · Portland and Hillsboro</p>
          {headerNote}
          {headerAside && <div className="flex items-center justify-between gap-3 pt-2">{headerAside}</div>}
        </div>
      </header>
      {/* Bottom padding clears the fixed tab bar. */}
      <main
        className={`mx-auto flex max-w-xl flex-col gap-8 px-6 pt-7 ${
          active ? 'pb-[calc(72px+28px+env(safe-area-inset-bottom))]' : 'pb-10'
        }`}
      >
        {children}
      </main>
      {active && <TabBar active={active} />}
    </>
  );
}
