'use client';

import { useActionState, useState } from 'react';
import { useToast } from '@/components/Toast';
import { movePlayer, type AwardResult } from './actions';
import { Spinner } from './ConfirmAction';

type Team = { id: string; name: string; color: string };
type Player = { id: string; name: string };

// One team's players (or the players with no team), each with Move. Move opens the other
// teams and "No team" in place. One player asks at a time.
export function Roster({ teamId, players, teams }: { teamId: string | null; players: Player[]; teams: Team[] }) {
  const toast = useToast();
  const [moving, setMoving] = useState<string | null>(null);
  const [, action, pending] = useActionState(async (prev: AwardResult, form: FormData) => {
    const result = await movePlayer(prev, form);
    setMoving(null);
    toast(result);
    return result;
  }, {});
  const targets = [...teams.filter((t) => t.id !== teamId), ...(teamId === null ? [] : [{ id: '', name: 'No team', color: '' }])];

  if (players.length === 0) return <p className="text-[15px] text-muted">No one yet</p>;
  return (
    <ul aria-label={teamId === null ? 'No team' : 'Players'} className="flex flex-col divide-y divide-line">
      {players.map((p) => (
        <li key={p.id} aria-label={p.name} className="flex flex-col py-1">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <span className="text-[15px] text-text">{p.name}</span>
            {moving === p.id ? (
              <button type="button" onClick={() => setMoving(null)} className="min-h-11 text-sm font-semibold text-link">
                Cancel
              </button>
            ) : (
              <button type="button" onClick={() => setMoving(p.id)} className="min-h-11 text-sm font-semibold text-link">
                {teamId === null ? 'Add to team' : 'Move'}
              </button>
            )}
          </div>
          {moving === p.id && (
            <fieldset className="flex flex-col gap-2 pb-2">
              <legend className="pb-2 text-sm text-body">Move {p.name} to</legend>
              <div className="flex flex-wrap gap-2">
                {targets.map((t) => (
                  <form key={t.id || 'none'} action={action}>
                    <input type="hidden" name="guestId" value={p.id} />
                    <input type="hidden" name="teamId" value={t.id} />
                    <button
                      type="submit"
                      disabled={pending}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold text-text transition active:scale-95 disabled:opacity-60"
                    >
                      {pending ? <Spinner /> : t.color && <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: t.color }} />}
                      {t.name}
                    </button>
                  </form>
                ))}
              </div>
            </fieldset>
          )}
        </li>
      ))}
    </ul>
  );
}
