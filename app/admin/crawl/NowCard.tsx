'use client';

import { useActionState, useState } from 'react';
import { useToast } from '@/components/Toast';
import { hideLastStop, revealNextStop } from './actions';
import { teamButton } from './AwardControls';
import { Spinner } from './ConfirmAction';

type Stop = { id: string; name: string };
type Props = { shown: number; total: number; current: Stop | null; next: Stop | null; teamsRevealed: boolean; final: boolean };

const STEPS = {
  reveal: { body: 'Every phone shows this stop, its address and its challenges within a few seconds.', yes: 'Yes, reveal', run: revealNextStop },
  hide: { body: 'Phones stop showing it within a few seconds. Points already given stay.', yes: 'Yes, hide', run: hideLastStop },
};

// The current stop with Reveal and Hide in one card. Each is two taps (the button, then Yes),
// because every phone sees it. LiveTab keys this card by stop, so it opens closed after each change.
export function NowCard({ shown, total, current, next, teamsRevealed, final }: Props) {
  const toast = useToast();
  const [asking, setAsking] = useState<'reveal' | 'hide' | null>(null);
  const [, run, pending] = useActionState(async () => {
    if (!asking) return null;
    const name = asking === 'reveal' ? next?.name : current?.name;
    await STEPS[asking].run();
    setAsking(null);
    toast({ message: `${name} ${asking === 'reveal' ? 'revealed' : 'hidden'}.`, at: Date.now() });
    return null;
  }, null);

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-card p-[18px]">
      <div className="flex flex-col gap-1">
        <p className="font-mono text-xs font-medium text-muted">{total === 0 ? 'No stops yet' : `Stop ${shown} of ${total}`}</p>
        <p className="text-xl font-semibold text-text">{current?.name ?? 'No stop revealed yet'}</p>
        {next && <p className="text-sm text-muted">Next up: {next.name}</p>}
      </div>
      {/* Guests get no stops until the teams are revealed, so a stop revealed earlier would show on no phone. */}
      {next && !teamsRevealed && <p className="text-[15px] text-muted">Set the crawl to Open first. Then you can reveal stops.</p>}

      {/* The recap is built from the revealed stops, so they stay as they are after the final. */}
      {final ? (
        <p className="text-[15px] text-muted">The crawl is final. Stops are locked.</p>
      ) : asking ? (
        <form action={run} className="flex flex-col gap-3 border-t border-line pt-3">
          <p className="text-[15px] text-body">{STEPS[asking].body}</p>
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className={`${teamButton} flex-1`}>
              {pending && <Spinner />}
              {pending ? 'Working…' : STEPS[asking].yes}
            </button>
            <button type="button" onClick={() => setAsking(null)} className="min-h-11 flex-1 rounded-full border border-line text-sm font-semibold text-text">
              Keep
            </button>
          </div>
        </form>
      ) : (
        (next && teamsRevealed) || current ? (
          <div className="flex gap-2">
            {next && teamsRevealed && (
              <button type="button" onClick={() => setAsking('reveal')} className={`${teamButton} min-w-0 flex-1`}>
                <span className="truncate">Reveal {next.name}</span>
              </button>
            )}
            {current && (
              <button
                type="button"
                onClick={() => setAsking('hide')}
                aria-label={`Hide ${current.name}`}
                className="min-h-11 shrink-0 rounded-full border border-line px-[18px] text-sm font-semibold text-text"
              >
                Hide
              </button>
            )}
          </div>
        ) : null
      )}
    </div>
  );
}
