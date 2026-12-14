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
  filters: Filter[];
  teams: Team[];
  scored: Record<string, Record<string, number>>;
  final: boolean;
};

// Every award, newest first, with chips to narrow it to one stop, Bonus or Anytime. Each award
// has Remove, then Yes. A stop's chip also opens its challenges, to give points there late.
export function ScoreList({ entries, filters, teams, scored, final }: Props) {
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
  const picked = filters.find((f) => f.id === filter);

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Show" className="-mx-6 flex gap-2 overflow-x-auto px-6 pb-1 [scrollbar-width:none]">
        {[{ id: 'all', label: 'All' }, ...filters].map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold whitespace-nowrap transition active:scale-95 ${
              filter === f.id ? 'border-highlight bg-highlight text-on-highlight' : 'border-line text-text'
            }`}
          >
            {f.label}
          </button>
        ))}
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
