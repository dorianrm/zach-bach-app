'use client';

import Link from 'next/link';
import { ViewTransition, type ReactNode } from 'react';
import { useHiddenTabs } from '@/lib/hidden-tabs-store';
import { LiveDot } from './LiveDot';

export type Tab = 'plan' | 'crawl' | 'bingo' | 'photos' | 'more';

const icon = (path: ReactNode) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
    {path}
  </svg>
);

// `ready` flips to true as each tab's thread ships (T3, T6, T8).
const tabs: { id: Tab; label: string; href: string; ready: boolean; icon: ReactNode }[] = [
  {
    id: 'plan',
    label: 'Plan',
    href: '/',
    ready: true,
    icon: icon(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>),
  },
  // Bingo before Crawl: the tabs follow the night, dinner bingo first, then the crawl.
  {
    id: 'bingo',
    label: 'Bingo',
    href: '/bingo',
    ready: true,
    icon: icon(<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M9 3v18M15 3v18M3 9h18M3 15h18" /></>),
  },
  { id: 'crawl', label: 'Crawl', href: '/crawl', ready: true, icon: icon(<path d="M5 21V4M5 4h11l-2 4 2 4H5" />) },
  {
    id: 'photos',
    label: 'Photos',
    href: '/photos',
    ready: true,
    icon: icon(<><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="12" cy="12" r="3.5" /></>),
  },
  // Sign-in and organizer pages (/join, /admin) live behind this tab. It shows as "Me", but
  // the id and URL stay `more` so open branches that use them keep working.
  {
    id: 'more',
    label: 'Me',
    href: '/more',
    ready: true,
    icon: icon(<><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" /></>),
  },
];

// `soon` lists the tabs Dorian has not opened yet (see TabBarLoader). Each gets a small
// "Soon" pill on its icon. The tab still opens: its page says what is coming.
// `hide` removes tabs from the bar altogether (Zach's surprise: no title, no icon). Left out (the
// fallback, before the server answers), it uses what the last page said.
export function TabBar({ active, soon = [], hide }: { active: Tab; soon?: Tab[]; hide?: Tab[] }) {
  const remembered = useHiddenTabs();
  const hidden = hide ?? remembered;
  const shown = tabs.filter((tab) => !hidden.includes(tab.id));
  return (
    <nav
      aria-label="Main"
      // Frosted glass: page content shows faintly through the bar as it scrolls under.
      className="fixed inset-x-0 bottom-0 border-t border-line bg-bar/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg"
    >
      <div className="mx-auto grid h-[72px] max-w-xl" style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}>
        {shown.map((tab) => {
          const className = `relative flex flex-col items-center justify-center gap-1 text-xs font-semibold no-underline transition-transform duration-150 active:scale-90 ${
            tab.id === active ? 'text-link' : 'text-muted'
          }`;
          if (!tab.ready) {
            return (
              <span key={tab.id} aria-disabled="true" className={className}>
                {tab.icon}
                {tab.label}
              </span>
            );
          }
          // A Link, so a tap swaps the page in place: the app shell shows at once and the data
          // streams in, instead of loading a whole new document.
          return (
            <Link
              key={tab.id}
              href={tab.href}
              aria-current={tab.id === active ? 'page' : undefined}
              aria-label={soon.includes(tab.id) ? `${tab.label}, opens soon` : undefined}
              className={className}
            >
              {/* One pill per page with the same transition name, so it slides to the new tab.
                  default="none": only that slide. Without it, every transition on the page (a
                  bingo tap, a poll) would run a page-wide view transition. */}
              {tab.id === active && (
                <ViewTransition name="tab-pill" share="auto" default="none">
                  <span aria-hidden="true" className="absolute inset-x-2 inset-y-2 -z-10 rounded-2xl bg-link/15" />
                </ViewTransition>
              )}
              <span className="relative">
                {tab.icon}
                {tab.id === 'plan' && <LiveDot />}
                {soon.includes(tab.id) && (
                  <span
                    aria-hidden="true"
                    data-testid="soon-badge"
                    className="absolute -top-2 left-1/2 -ml-1 rounded-full bg-highlight px-1 py-[2px] text-[10px] leading-none font-bold text-on-highlight shadow-[0_0_0_2px_var(--color-bar)]"
                  >
                    Soon
                  </span>
                )}
              </span>
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
