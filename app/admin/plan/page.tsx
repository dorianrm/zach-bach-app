import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { Tag } from '@/components/Tag';
import { cards as contentCards } from '@/content/itinerary';
import { requireAdmin } from '@/lib/auth';
import { DAY_DATES, timeRange, type PlanView, weekendWindow } from '@/lib/itinerary';
import { loadItinerary } from '@/lib/itinerary-edits';
import { planView } from '@/lib/plan-view';
import { formatInstant } from '@/lib/time';
import { setPlanView } from './actions';
import { EventEditForm } from './EventEditForm';

const fmt = (ms: number) => formatInstant(new Date(ms).toISOString());

// The Auto line shows the live window with the itinerary edits, so it moves with them.
function choices(window: { startMs: number; endMs: number }): { view: PlanView; label: string; detail: string }[] {
  return [
    {
      view: 'auto',
      label: 'Auto',
      detail: `The itinerary until Fri ${fmt(window.startMs)}, the live view until Sat ${fmt(window.endMs)}, then the itinerary again.`,
    },
    { view: 'live', label: 'Live view now', detail: 'For testing on your phone before the weekend. Set back to Auto after.' },
    { view: 'before', label: 'Itinerary only', detail: 'Shows the full itinerary all weekend, with no live view.' },
  ];
}

// Phone-first: Dorian picks what Plan shows every guest, with no code or SQL.
export default function AdminPlanPage() {
  return (
    <PageShell active="more">
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.16em] text-muted">Plan admin</h2>
          <a href="/admin" className="text-sm text-link">
            Admin
          </a>
        </div>
        <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
          <PlanAdmin />
        </Suspense>
      </section>
    </PageShell>
  );
}

async function PlanAdmin() {
  await requireAdmin('/admin/plan');
  const [view, { cards, edits }] = await Promise.all([planView(), loadItinerary()]);
  return (
    <>
      <p className="text-[15px] text-body">What the Plan tab shows every guest. Phones pick up a change on their next load.</p>
      <ul className="flex flex-col gap-3">
        {choices(weekendWindow(cards)).map((c) => {
          const current = c.view === view;
          return (
            <li key={c.view}>
              <form action={setPlanView}>
                <input type="hidden" name="view" value={c.view} />
                <button
                  type="submit"
                  aria-pressed={current}
                  aria-label={c.label}
                  aria-describedby={`view-${c.view}`}
                  className={`flex min-h-14 w-full flex-col gap-1 rounded-xl bg-card px-[18px] py-3 text-left ${
                    current ? 'border-2 border-highlight' : ''
                  }`}
                >
                  <span className="flex items-center gap-2.5 text-base font-semibold text-link">
                    {c.label}
                    {current && <Tag>Current</Tag>}
                  </span>
                  <span id={`view-${c.view}`} className="text-[14px] text-body">
                    {c.detail}
                  </span>
                </button>
              </form>
            </li>
          );
        })}
      </ul>
      <h3 className="pt-4 text-[13px] font-semibold uppercase tracking-[0.16em] text-muted">Times and places</h3>
      <p className="text-[15px] text-body">
        Move an event or change where it is. Plan, the calendar file and the live view all follow. Reset puts back the
        original, so a TBD event goes back to TBD.
      </p>
      <ul className="flex flex-col gap-3">
        {cards.map((card, i) => {
          const original = contentCards[i];
          const edited = card.tag in edits.cards;
          return (
            <li key={card.tag}>
              <details className="rounded-xl bg-card px-[18px] py-3">
                <summary className="flex min-h-11 cursor-pointer flex-col justify-center gap-0.5">
                  <span className="flex items-center gap-2.5 text-base font-semibold text-link">
                    {card.title}
                    {edited && <Tag>Edited</Tag>}
                  </span>
                  <span className="text-[14px] text-body">
                    {card.day === 'fri' ? 'Fri' : 'Sat'} · {timeRange(card)}
                    {card.place && ` · ${card.place}`}
                  </span>
                </summary>
                {edited && (
                  <p className="pt-2 text-[13px] text-muted">
                    Original: {timeRange(original)}
                    {(original.place ?? original.address) && ` · ${original.place ?? original.address}`}
                  </p>
                )}
                <EventEditForm
                  tag={card.tag}
                  dayDate={DAY_DATES[card.day]}
                  edited={edited}
                  values={{
                    start: card.start ?? '',
                    end: card.end ?? '',
                    place: card.place ?? '',
                    address: card.address ?? '',
                  }}
                />
              </details>
            </li>
          );
        })}
      </ul>
    </>
  );
}
