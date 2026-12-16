'use client';

import type { ReactNode } from 'react';
import type { Card } from '@/content/itinerary';
import { bringLines, cardStatuses, mapUrl, timeRange, type CardStatus } from '@/lib/itinerary';
import { useNow } from '@/lib/now';
import type { OrganizerPage } from '@/lib/organizer';
import { formatClock, pacificToUtc, startsIn } from '@/lib/time';
import { AdminLink } from './AdminLink';
import { Itinerary } from './Itinerary';
import { PinIcon } from './PinIcon';
import { Tag } from './Tag';

// The tab that goes with an event, for the big button on the Now card. While Bingo is Hidden,
// dinner gets Directions instead, because the Bingo tab only says "Soon".
const ACTIONS: Record<string, { href: string; label: string }> = {
  Crawl: { href: '/crawl', label: 'Open the crawl' },
  Dinner: { href: '/bingo', label: 'Open bingo' },
};
const NIGHT: Record<Card['day'], string> = { fri: 'Friday · Night 1', sat: 'Saturday · Night 2' };

const dot: Record<CardStatus, string> = {
  done: 'size-3.5 bg-line',
  now: 'size-4 bg-highlight shadow-[0_0_0_5px_color-mix(in_srgb,var(--color-highlight)_20%,transparent)]',
  upcoming: 'size-3.5 shadow-[inset_0_0_0_2px_var(--color-line)]',
};

// Plan while the weekend is live: what is on now (or next), what comes after, the guest's
// tiles, and the weekend as a short timeline. The full itinerary stays one tap away.
// `admin`: the organizer's gear to Plan admin, on the big card (or on "The weekend" when no
// event is left).
export function LiveNow({
  cards,
  tiles,
  bingoHidden,
  admin,
  groom,
}: {
  cards: Card[];
  tiles: ReactNode;
  bingoHidden: boolean;
  admin?: OrganizerPage;
  // Zach's surprise: only the big card. No "Up next", no timeline, no full plan.
  groom?: boolean;
}) {
  const now = useNow();
  if (now === null) return null;
  const statuses = cardStatuses(cards, now);
  const nowIndex = statuses.indexOf('now');
  const firstUpcoming = statuses.indexOf('upcoming');
  // Between events (Saturday morning), the big card shows what is next.
  const heroIndex = nowIndex >= 0 ? nowIndex : firstUpcoming;
  const nextIndex = nowIndex >= 0 ? firstUpcoming : statuses.indexOf('upcoming', firstUpcoming + 1);
  const hero = heroIndex >= 0 ? cards[heroIndex] : null;
  const next = nextIndex >= 0 ? cards[nextIndex] : null;
  const action = hero && !(hero.tag === 'Dinner' && bingoHidden) ? ACTIONS[hero.tag] : undefined;

  return (
    <div className="flex flex-col gap-3.5">
      {hero && (
        <section
          aria-label={nowIndex >= 0 ? 'Happening now' : 'Next up'}
          className="flex flex-col gap-3 overflow-hidden rounded-[26px] bg-hero bg-[radial-gradient(90%_80%_at_100%_0%,color-mix(in_srgb,var(--color-glow)_90%,transparent),transparent_60%),radial-gradient(90%_90%_at_0%_100%,color-mix(in_srgb,var(--color-hero-light)_80%,transparent),transparent_60%)] px-5 pt-5 pb-5 text-hero-text shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-hero-text)_12%,transparent),0_24px_48px_-20px_var(--color-glow)]"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <Tag>{nowIndex >= 0 ? 'Now' : 'Next up'}</Tag>
              <span className="font-mono text-xs text-hero-muted">{timeRange(hero)}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="flex items-center gap-1.5 rounded-full border border-live/40 bg-live/15 px-2.5 py-1 font-mono text-[11px] font-bold tracking-[0.1em] text-live">
                <span aria-hidden="true" className="size-[7px] animate-blink rounded-full bg-live" />
                LIVE
              </span>
              {/* Negative margin: the 44-point gear does not make the row taller. */}
              {admin && (
                <span className="-my-2.5">
                  <AdminLink page={admin} />
                </span>
              )}
            </span>
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-highlight">{NIGHT[hero.day]}</p>
          {/* Poster size for short names ("Bar crawl"), smaller for long ones so they fit two lines. */}
          <h2
            className={`${hero.title.length > 12 ? 'text-[40px]' : 'text-[56px]'} leading-[0.88] font-bold font-stretch-condensed uppercase`}
          >
            {hero.title}
          </h2>
          {(hero.place ?? hero.address) && <p className="text-[15px] text-hero-muted">{hero.place ?? hero.address}</p>}
          {hero.arriveEarly && <p className="text-[13px] font-semibold text-highlight">{hero.arriveEarly}</p>}
          {/* Same fields as the full card, so "Bring: ID" is on screen at dinner, not one tap away. */}
          {bringLines(hero).map((item) => (
            <p key={item} className="text-[13px] font-semibold text-highlight">
              Bring: {item}
            </p>
          ))}
          {hero.notes && hero.notes.length > 0 && (
            <ul className="list-disc pl-4 text-[13px] text-hero-muted">
              {hero.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
          {(action || hero.address) && (
            <div className="flex gap-2.5 pt-1">
              {action && (
                <a
                  href={action.href}
                  className="flex min-h-[46px] flex-1 items-center justify-center rounded-full bg-hero-text text-[15px] font-bold text-hero-deep no-underline"
                >
                  {action.label}
                </a>
              )}
              {hero.address && (
                <a
                  href={mapUrl(hero.address)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Directions to ${hero.place ?? hero.address}`}
                  className={`flex min-h-[46px] items-center justify-center rounded-full bg-hero-text/15 text-hero-text no-underline ${
                    action ? 'w-[46px]' : 'flex-1 gap-2 text-[15px] font-bold'
                  }`}
                >
                  <PinIcon className="size-5" />
                  {!action && 'Directions'}
                </a>
              )}
            </div>
          )}
        </section>
      )}

      {next && !groom && (
        <section aria-label="Up next" className="flex items-center justify-between gap-3 rounded-xl bg-card px-4 py-3.5">
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Up next{next.day !== hero?.day ? ` · ${next.day === 'sat' ? 'Sat' : 'Fri'}` : ''}
            </span>
            <span className="truncate text-base font-semibold text-text">{next.title}</span>
          </span>
          <span className="shrink-0 font-mono text-base font-bold text-highlight">
            {next.start ? startsIn(now, pacificToUtc(next.start)) : (next.timeHint ?? 'TBD')}
          </span>
        </section>
      )}

      {tiles}

      {!groom && (
      <section aria-label="The weekend" className="rounded-xl bg-card px-4 pt-4 pb-1.5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">The weekend</h2>
          {!hero && (
            <span className="-my-2.5">
              <AdminLink page={admin} />
            </span>
          )}
        </div>
        <ol className="flex flex-col">
          {cards.map((card, i) => (
            <li key={i} className="grid grid-cols-[22px_minmax(0,1fr)_auto] items-start gap-x-3 pb-4">
              <span aria-hidden="true" className={`mt-1 rounded-full ${dot[statuses[i]]}`} />
              <span
                className={`text-[15px] ${
                  statuses[i] === 'done' ? 'text-muted line-through' : statuses[i] === 'now' ? 'font-bold text-text' : 'text-body'
                }`}
              >
                {card.title}
                {card.label && (
                  <span className="ml-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-highlight">{card.label}</span>
                )}
                {statuses[i] === 'done' && <span className="sr-only"> (done)</span>}
              </span>
              <span className={`font-mono text-xs ${statuses[i] === 'now' ? 'text-highlight' : 'text-muted'}`}>
                {/* The day only for cards on another day than the big card. */}
                {hero && card.day !== hero.day ? (card.day === 'sat' ? 'Sat ' : 'Fri ') : ''}
                {card.start ? formatClock(card.start).clock : (card.timeHint ?? 'TBD')}
              </span>
            </li>
          ))}
        </ol>
      </section>
      )}

      {!groom && (
      <details className="group rounded-xl bg-card px-4 py-3.5 [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-[15px] font-semibold text-link">
          See the full plan
          <span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <div className="flex flex-col gap-8 pt-4 pb-2">
          <Itinerary cards={cards} />
        </div>
      </details>
      )}
    </div>
  );
}
