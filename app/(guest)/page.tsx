import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { CalendarPicker, type CalendarEvent } from '@/components/CalendarPicker';
import { Countdown } from '@/components/Countdown';
import { Itinerary } from '@/components/Itinerary';
import { LiveNow } from '@/components/LiveNow';
import { PageShell } from '@/components/PageShell';
import { RefreshAt } from '@/components/RefreshAt';
import { PhaseSwitch } from '@/components/PhaseSwitch';
import { TonightTiles } from '@/components/TonightTiles';
import type { Card } from '@/content/itinerary';
import { currentGuest } from '@/lib/auth';
import { bingoMode } from '@/lib/bingo-card';
import { surpriseOf } from '@/lib/groom';
import { googleCalendarUrl } from '@/lib/ics';
import { weekendWindow } from '@/lib/itinerary';
import { loadItinerary } from '@/lib/itinerary-edits';
import { adminPageFor } from '@/lib/organizer';
import { hideCards } from '@/lib/surprise';
import { loadTonight } from '@/lib/tonight';
import { formatClock, formatStamp } from '@/lib/time';

// TBD cards have no time yet, so they cannot go in a calendar.
function calendarEvents(cards: Card[]): CalendarEvent[] {
  return cards.flatMap((card) => {
    const googleUrl = googleCalendarUrl(card);
    if (!card.start || !googleUrl) return [];
    const { clock, period } = formatClock(card.start);
    const day = card.day === 'fri' ? 'Fri' : 'Sat';
    return [{ tag: card.tag, title: card.title, when: `${day} ${clock} ${period}`, googleUrl }];
  });
}

// The times come from content/itinerary.ts with the organizer's edits on top, so the content
// and the calendar button read the database. The countdown and the header follow the live
// window from PageShell's loader.
export default function PlanPage() {
  return (
    <PageShell
      active="plan"
      header="full"
      headerNote={<Countdown />}
      headerAside={
        // An empty box of the button's size until we know who is looking, so the header never
        // jumps. Not the button: signed-out visitors get Zach's surprise and have none, and
        // the button must not flash for them while the page loads.
        <Suspense fallback={<div aria-hidden className="h-12 w-full" />}>
          <PlanCalendar />
        </Suspense>
      }
      compactWhenLive
    >
      <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
        <PlanContent />
      </Suspense>
    </PageShell>
  );
}

async function PlanCalendar() {
  const [{ cards }, me] = await Promise.all([loadItinerary(), currentGuest()]);
  // A calendar entry names the event, so Zach has none until the weekend is over.
  if (await surpriseOf(me)) return null;
  return <CalendarPicker events={calendarEvents(cards)} variant="primary" />;
}

async function PlanContent() {
  // The guest read is shared with the live tiles below (React cache).
  const [{ cards: real, lastUpdated }, bingo, me] = await Promise.all([loadItinerary(), bingoMode(), currentGuest()]);
  const admin = adminPageFor('plan', me?.isAdmin ?? false);
  // Zach's surprise: the same Plan as everyone, with every event vague. The page reloads when
  // the weekend starts and ends, so his tabs follow (the server decides those).
  const surprise = await surpriseOf(me);
  const cards = surprise ? hideCards(real) : real;
  const { endMs } = weekendWindow(real);
  // Before (and after) the weekend: the full itinerary. During it: the live view.
  return (
    <>
      {surprise && !me && (
        <Link href="/join?next=%2F" className="rounded-xl bg-card p-4 text-[15px] font-semibold text-text no-underline">
          Sign in to see the full plan.
        </Link>
      )}
      <PhaseSwitch
        before={
          <>
            <Itinerary cards={cards} admin={admin} />
            <p className="text-center font-mono text-[11px] text-muted">Updated {formatStamp(lastUpdated)}</p>
          </>
        }
        during={
          <LiveNow
            cards={cards}
            bingoHidden={bingo === 'hidden'}
            admin={admin}
            tiles={
              <Suspense fallback={null}>
                <Tiles />
              </Suspense>
            }
          />
        }
      />
      {surprise && <RefreshAt times={[endMs]} />}
    </>
  );
}

// The guest's live tiles. Shown only while the weekend is live, by the phone's clock.
async function Tiles() {
  await connection();
  const me = await currentGuest();
  return <TonightTiles tonight={me ? await loadTonight(me) : null} />;
}
