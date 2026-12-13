'use client';

import { days, type Card, type Day } from '@/content/itinerary';
import { cardStatuses } from '@/lib/itinerary';
import { useNow } from '@/lib/now';
import type { OrganizerPage } from '@/lib/organizer';
import { AdminLink } from './AdminLink';
import { EventCard } from './EventCard';

// The timeline dot beside each card: filled for a set time, hollow for TBD, glowing for the
// Final round.
function dotClass(card: Card) {
  if (card.label) return 'size-4 -left-[29px] top-[22px] bg-highlight shadow-[0_0_0_4px_var(--color-bg),0_0_14px_var(--color-highlight)]';
  if (!card.start) return 'size-3.5 -left-[28px] top-[23px] bg-bg shadow-[inset_0_0_0_2px_var(--color-muted),0_0_0_4px_var(--color-bg)]';
  return 'size-3.5 -left-[28px] top-[23px] bg-highlight shadow-[0_0_0_4px_var(--color-bg)]';
}

// `admin`: the organizer's gear to Plan admin, beside the first day's name.
export function Itinerary({ cards, admin }: { cards: Card[]; admin?: OrganizerPage }) {
  // The one card to go to: the one happening now, else the next one. None after the weekend.
  // `now` is null on the server, so the mark appears once the page script runs.
  const now = useNow();
  const statuses = now === null ? null : cardStatuses(cards, now);
  const nowIndex = statuses ? statuses.indexOf('now') : -1;
  const markIndex = statuses ? (nowIndex >= 0 ? nowIndex : statuses.indexOf('upcoming')) : -1;

  const groups = (Object.keys(days) as Day[])
    .map((day) => ({ day, items: cards.map((card, index) => ({ card, index })).filter((c) => c.card.day === day) }))
    .filter((g) => g.items.length > 0);

  return groups.map(({ day, items }, i) => {
    // 'Friday, Dec 18': the weekday big, the date small. The label keeps the heading reading
    // "Friday, Dec 18" (flex spacing would read it as "Friday , Dec 18").
    const [weekday, date] = days[day].split(', ');
    return (
      <section key={day} className="flex flex-col gap-3">
        <h2 aria-label={days[day]} className="flex items-baseline justify-between gap-3">
          <span className="flex items-center gap-1.5">
            <span className="text-[34px] leading-[0.9] font-bold font-stretch-condensed uppercase text-text">{weekday}</span>
            {i === 0 && <AdminLink page={admin} />}
          </span>
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{date}</span>
        </h2>
        <ol className="ml-2 flex flex-col gap-2.5 border-l-2 border-line pl-[18px]">
          {items.map(({ card, index }) => (
            <li key={index} className="relative">
              <span aria-hidden="true" className={`absolute rounded-full ${dotClass(card)}`} />
              <EventCard card={card} mark={index === markIndex ? (index === nowIndex ? 'now' : 'next') : undefined} />
            </li>
          ))}
        </ol>
      </section>
    );
  });
}
