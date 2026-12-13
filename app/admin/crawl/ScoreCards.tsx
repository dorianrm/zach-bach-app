'use client';

import { useActionState, useState } from 'react';
import { useToast } from '@/components/Toast';
import type { ChallengeView } from '@/lib/crawl';
import type { ScoreEntry } from '@/lib/score-groups';
import { award, placement, undoAward, type AwardResult } from './actions';
import { GiveControls } from './AwardControls';
import { Spinner } from './ConfirmAction';

type Team = { id: string; name: string };
type Action = (prev: AwardResult, form: FormData) => Promise<AwardResult>;

// Every answer shows as a toast. `onOk` runs after a save, for example to close a panel.
function useToastAction(action: Action, onOk?: () => void) {
  const toast = useToast();
  return useActionState(async (prev: AwardResult, form: FormData) => {
    const result = await action(prev, form);
    if (result.message) onOk?.();
    toast(result);
    return result;
  }, {});
}

// The awards one challenge (or the bonus list) holds, each with Remove, then Yes. Remove
// marks the rows undone, like Undo on Live, so totals follow and the rows stay readable.
export function ScoreEntries({ entries, final, empty = 'No points yet.' }: { entries: ScoreEntry[]; final: boolean; empty?: string }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [, remove, pending] = useToastAction(undoAward, () => setAsking(null));
  if (entries.length === 0) return <p className="py-1 text-[15px] text-muted">{empty}</p>;
  return (
    <ul aria-label="Points given" className="flex flex-col">
      {entries.map((e) => (
        <li key={e.id} aria-label={e.lines.join(', ')} className="flex flex-col gap-2 border-b border-line py-2 last:border-b-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 font-mono text-[13px] text-text">
              {e.lines.map((l) => (
                <p key={l}>{l}</p>
              ))}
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
  );
}

// "Give points" for one challenge on Scores: the same buttons as Live. The panel closes after
// a save, so a second tap cannot give the points twice by accident.
export function GivePanel({ challenge, teams, scored, hasPlacement }: { challenge: ChallengeView; teams: Team[]; scored: Record<string, number>; hasPlacement: boolean }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const [, awardAction, awardPending] = useToastAction(award, close);
  const [, placeAction, placePending] = useToastAction(placement, close);
  // One placement per challenge: a second would give 3/2/1 twice.
  if (challenge.kind === 'placement' && hasPlacement) {
    return <p className="text-sm text-muted">To change the placement, remove it, then enter it again.</p>;
  }
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="flex flex-col">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-link">Give points</summary>
      <div className="flex flex-col gap-3 pt-2">
        <GiveControls
          challenge={challenge}
          teams={teams}
          scored={scored}
          awardAction={awardAction}
          awardPending={awardPending}
          placeAction={placeAction}
          placePending={placePending}
        />
      </div>
    </details>
  );
}
