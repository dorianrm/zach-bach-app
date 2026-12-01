import { Suspense, type ReactNode } from 'react';
import { PhaseSwitch } from './PhaseSwitch';
import { PlanViewLoader } from './PlanViewLoader';
import { TabBar, type Tab } from './TabBar';
import { TabBarLoader } from './TabBarLoader';

type Props = {
  active?: Tab; // Omit to hide the tab bar (gate and join pages).
  headerNote?: ReactNode; // A line under the dates, e.g. the countdown.
  headerAside?: ReactNode; // Bottom row of the header, e.g. updated stamp + Venmo.
  // The full header is for the first screens a guest sees (Plan, gate). Every other page
  // gets the compact one, so its content starts higher on a phone.
  header?: 'full' | 'compact';
  // With a full header: while Plan shows the live view, the header turns compact.
  compactWhenLive?: boolean;
  children: ReactNode;
};

export function PageShell({ active, headerNote, headerAside, header = 'compact', compactWhenLive, children }: Props) {
  const fullBody = (
    <div className="mx-auto flex max-w-xl flex-col gap-3.5 px-6 pt-9 pb-7">
      <p className="text-[13px] font-medium uppercase tracking-[0.16em] text-highlight">Zach&apos;s bachelor weekend</p>
      <h1 className="text-[48px] leading-[0.95] font-bold font-stretch-condensed uppercase tracking-[0.01em]">Zachelor Luis</h1>
      <p className="text-[15px] text-hero-muted">Dec 18-19 · Portland and Hillsboro</p>
      {headerNote}
      {headerAside && <div className="flex items-center justify-between gap-3 pt-2">{headerAside}</div>}
    </div>
  );
  const compactBody = (
    <div className="mx-auto flex max-w-xl items-end justify-between gap-3 px-6 pt-7 pb-4">
      <div className="flex flex-col gap-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-highlight">Zach&apos;s bachelor weekend</p>
        <h1 className="text-[32px] leading-none font-bold font-stretch-condensed uppercase tracking-[0.01em]">Zachelor Luis</h1>
      </div>
      <p className="pb-0.5 text-[13px] text-hero-muted">Dec 18-19</p>
    </div>
  );
  let body = compactBody;
  if (header === 'full') body = compactWhenLive ? <PhaseSwitch before={fullBody} during={compactBody} /> : fullBody;
  return (
    <>
      <header className="relative isolate overflow-hidden border-b border-line bg-[linear-gradient(180deg,var(--color-hero),var(--color-hero-deep))] text-hero-text">
        {/* A violet glow and a cobalt light that drift slowly across the header. Moves by transform only. */}
        <div
          aria-hidden="true"
          className="absolute -inset-1/2 -z-10 animate-drift bg-[radial-gradient(circle_at_70%_30%,color-mix(in_srgb,var(--color-glow)_60%,transparent),transparent_40%),radial-gradient(circle_at_25%_75%,color-mix(in_srgb,var(--color-hero-light)_80%,transparent),transparent_45%)]"
        />
        {body}
      </header>
      {/* Bottom padding clears the fixed tab bar. */}
      <main
        className={`mx-auto flex max-w-xl flex-col gap-8 px-6 pt-7 ${
          active ? 'pb-[calc(72px+28px+env(safe-area-inset-bottom))]' : 'pb-10'
        }`}
      >
        {children}
      </main>
      {active && (
        <>
          {/* The badges need the database, so the bar shows at once and they appear after. */}
          <Suspense fallback={<TabBar active={active} />}>
            <TabBarLoader active={active} />
          </Suspense>
          {/* The Plan view switch, for Plan's content and the live dot on its tab. */}
          <Suspense fallback={null}>
            <PlanViewLoader />
          </Suspense>
        </>
      )}
    </>
  );
}
