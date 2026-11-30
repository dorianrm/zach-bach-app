import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { Tag } from '@/components/Tag';
import { cards } from '@/content/itinerary';
import { requireAdmin } from '@/lib/auth';
import { type PlanView, weekendWindow } from '@/lib/itinerary';
import { planView } from '@/lib/plan-view';
import { formatInstant } from '@/lib/time';
import { setPlanView } from './actions';

const { startMs, endMs } = weekendWindow(cards);
const fmt = (ms: number) => formatInstant(new Date(ms).toISOString());

const choices: { view: PlanView; label: string; detail: string }[] = [
  {
    view: 'auto',
    label: 'Auto',
    detail: `The itinerary until Fri ${fmt(startMs)}, the live view until Sat ${fmt(endMs)}, then the itinerary again.`,
  },
  { view: 'live', label: 'Live view now', detail: 'For testing on your phone before the weekend. Set back to Auto after.' },
  { view: 'before', label: 'Itinerary only', detail: 'Shows the full itinerary all weekend, with no live view.' },
];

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
  const view = await planView();
  return (
    <>
      <p className="text-[15px] text-body">What the Plan tab shows every guest. Phones pick up a change on their next load.</p>
      <ul className="flex flex-col gap-3">
        {choices.map((c) => {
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
    </>
  );
}
