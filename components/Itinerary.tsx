'use client';

import { days, type Card, type Day } from '@/content/itinerary';
import { currentCardIndex } from '@/lib/itinerary';
import { useNow } from '@/lib/now';
import { DayHeading } from './DayHeading';
import { EventCard } from './EventCard';

export function Itinerary({ cards }: { cards: Card[] }) {
  // Null on the server, so it renders no "now" card.
  const now = useNow();
  const nowIndex = now === null ? -1 : currentCardIndex(cards, now);

  const groups = (Object.keys(days) as Day[])
    .map((day) => ({ day, items: cards.map((card, index) => ({ card, index })).filter((c) => c.card.day === day) }))
    .filter((g) => g.items.length > 0);

  return groups.map(({ day, items }) => (
    <section key={day} className="flex flex-col gap-3">
      <DayHeading>{days[day]}</DayHeading>
      {items.map(({ card, index }) => (
        <EventCard key={index} card={card} number={index + 1} now={index === nowIndex} />
      ))}
    </section>
  ));
}
