'use client';

import { useActionState, useState } from 'react';
import { useToast } from '@/components/Toast';
import type { ChallengeView } from '@/lib/crawl';
import { undoAward, type AwardResult } from './actions';
import { AwardControls } from './AwardControls';
import { Spinner } from './ConfirmAction';

type Team = { id: string; name: string };
// One award as the list shows it: `sub` is its challenge, stop and time, built on the server.
export type ListEntry = { id: string; title: string; sub: string; color: string; group: string };
// A filter chip. `give` holds the challenges Dorian can give points for under that chip.
export type Filter = { id: string; label: string; give: ChallengeView[] | null };

type Props = {
  entries: ListEntry[];
  // Stops go in one menu, so 9 bars still fit on one row. The rest are chips.
  stops: Filter[];
  filters: Filter[];
  teams: Team[];
  scored: Record<string, Record<string, number>>;
  final: boolean;
};

// Every award, newest first, with a stop menu and chips to narrow it to one stop, Bonus or
// Anytime. Each award has Remove, then Yes. Picking a stop also opens its challenges, to give
// points there late.
export function ScoreList({ entries, stops, filters, teams, scored, final }: Props) {
  const [filter, setFilter] = useState('all');
  const [asking, setAsking] = useState<string | null>(null);
  const toast = useToast();
  // Remove marks the rows undone, like Undo on Live, so totals follow and the rows stay readable.
  const [, remove, pending] = useActionState(async (prev: AwardResult, form: FormData) => {
    const result = await undoAward(prev, form);
    if (result.message) setAsking(null);
    toast(result);
    return result;
  }, {});
  const shown = filter === 'all' ? entries : entries.filter((e) => e.group === filter);
  const picked = [...stops, ...filters].find((f) => f.id === filter);
  const stopPicked = stops.some((s) => s.id === filter);
  const look = (on: boolean) => (on ? 'border-highlight bg-highlight text-on-highlight' : 'border-line bg-transparent text-text');
  const chip = (f: { id: string; label: string }) => (
    <button
      key={f.id}
      type="button"
      aria-pressed={filter === f.id}
      onClick={() => setFilter(f.id)}
      className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold whitespace-nowrap transition active:scale-95 ${look(filter === f.id)}`}
    >
      {f.label}
    </button>
  );

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        {chip({ id: 'all', label: 'All' })}
        {filters.map(chip)}
        {stops.length > 0 && (
          // A native select on its own row: iPhone opens its own menu, which fits any number of
          // stops, and the full width fits a long bar name.
          <div className="relative basis-full">
            <select
              aria-label="Stop"
              value={stopPicked ? filter : ''}
              onChange={(e) => setFilter(e.target.value)}
              className={`min-h-11 w-full appearance-none truncate rounded-full border pr-10 pl-4 text-sm font-semibold ${look(stopPicked)}`}
            >
              <option value="" disabled hidden>
                Pick a stop
              </option>
              {stops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <svg aria-hidden="true" viewBox="0 0 12 12" className={`pointer-events-none absolute top-1/2 right-4 size-3 -translate-y-1/2 ${stopPicked ? 'text-on-highlight' : 'text-text'}`} fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M2 4l4 4 4-4" />
            </svg>
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="py-2 text-[15px] text-muted">No points yet.</p>
      ) : (
        <ul aria-label="Points given" className="flex flex-col">
          {shown.map((e) => (
            <li key={e.id} aria-label={e.title} className="flex flex-col gap-2 border-b border-line py-2.5">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: e.color }} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="text-[15px] font-semibold text-text">{e.title}</p>
                  <p className="text-[13px] text-muted">{e.sub}</p>
                </div>
                {!final && asking !== e.id && (
                  <button type="button" onClick={() => setAsking(e.id)} className="min-h-11 shrink-0 text-sm font-semibold text-live">
                    Remove
                  </button>
                )}
              </div>
              {asking === e.id && (
                <form action={remove} className="flex gap-2">
                  <input type="hidden" name="awardId" value={e.id} />
                  <button type="submit" disabled={pending} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-live px-4 text-sm font-semibold text-on-highlight disabled:opacity-60">
                    {pending && <Spinner />}Yes, remove
                  </button>
                  <button type="button" onClick={() => setAsking(null)} className="min-h-11 flex-1 rounded-full border border-line text-sm font-semibold text-text">
                    Keep
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {!final &&
        (picked?.give ? (
          // Keyed by filter, so each stop opens folded.
          <details key={picked.id} className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center rounded-full border border-line text-sm font-semibold text-text">
              Give points at {picked.label}
            </summary>
            <div className="pt-2">
              <AwardControls teams={teams} current={picked.give} anytime={[]} scored={scored} final={false} />
            </div>
          </details>
        ) : filter === 'all' ? (
          <p className="text-sm text-muted">To give points at an earlier stop, pick it above.</p>
        ) : null)}
    </div>
  );
}
