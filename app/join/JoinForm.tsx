'use client';

import { useActionState, useEffect, useState } from 'react';
import { Button } from '@/components/Button';
import { joinAsGuest, type JoinState } from './actions';
import type { JoinOption as Option } from './options';

export const pinInput =
  'h-14 w-full rounded-xl border border-line bg-card text-center font-mono text-2xl tracking-[0.5em] text-text focus-visible:outline-2 focus-visible:outline-link';

export function JoinForm({ guests, next }: { guests: Option[]; next: string }) {
  const [picked, setPicked] = useState<Option | null>(null);

  if (!picked) {
    return (
      // Three columns, so all 16 names fit on one phone screen without scrolling. A name alone
      // on the last row (the groom, see options.ts) sits in the middle column.
      <ul className="grid grid-cols-3 gap-3">
        {guests.map((g, i) => (
          <li key={g.id} className={i === guests.length - 1 && guests.length % 3 === 1 ? 'col-start-2' : undefined}>
            <button
              type="button"
              onClick={() => setPicked(g)}
              className="min-h-14 w-full rounded-xl bg-card px-2 text-center text-base font-semibold text-text focus-visible:outline-2 focus-visible:outline-link"
            >
              {g.name}
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return <PinEntry picked={picked} next={next} onBack={() => setPicked(null)} />;
}

// Its own component, so the answer (a wrong PIN, a lock) belongs to one name. Back unmounts
// it, and the next name starts with no message.
function PinEntry({ picked, next, onBack }: { picked: Option; next: string; onBack: () => void }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(joinAsGuest, {});
  // Signed in: a full page load, never a client navigation (see signIn in actions.ts).
  useEffect(() => {
    if (state.done) window.location.replace(state.done);
  }, [state.done]);

  const settingUp = !picked.hasPin;
  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl bg-card p-4">
      <input type="hidden" name="guestId" value={picked.id} />
      <input type="hidden" name="next" value={next} />
      <h3 className="text-xl font-semibold text-text">{picked.name}</h3>

      {settingUp && (
        <p className="text-[15px] leading-normal text-body">Pick a PIN for your profile.</p>
      )}

      {/* Side by side when setting up, so the submit button fits above the tab bar on a phone. */}
      <div className={settingUp ? 'grid grid-cols-2 gap-3' : 'flex flex-col'}>
        <label className="flex min-w-0 flex-col gap-2 text-sm text-body">
          {settingUp ? 'New 4-digit PIN' : 'Your PIN'}
          <input
            name="pin"
            type="password"
            inputMode="numeric"
            // Entry takes 4 to 6 digits for every name, so the organizer's 6-digit PIN fits
            // without the form looking different.
            pattern={settingUp ? '\\d{4}' : '\\d{4,6}'}
            maxLength={settingUp ? 4 : 6}
            autoComplete="off"
            required
            autoFocus
            className={pinInput}
          />
        </label>

        {settingUp && (
          <label className="flex min-w-0 flex-col gap-2 text-sm text-body">
            Type it again
            <input
              name="confirm"
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              autoComplete="off"
              required
              className={pinInput}
            />
          </label>
        )}
      </div>

      {/* One line: the error, or with none the PIN hint, so a guest reads "ask Dorian" before a
          lock and the form keeps its height (the submit button stays above the tab bar). */}
      <div className="min-h-5 text-sm">
        <p aria-live="polite" className="font-semibold text-highlight">
          {state.error}
        </p>
        {!state.error && (
          <p className="text-muted">{settingUp ? 'Remember it. You need it to sign in again.' : 'Forgot it? Ask Dorian to reset it.'}</p>
        )}
      </div>

      <div className="flex gap-3">
        <Button variant="secondary" onClick={onBack} className="flex-1">
          Back
        </Button>
        <Button type="submit" disabled={pending || !!state.done} className="flex-1">
          {pending || state.done ? 'Checking…' : settingUp ? 'Set PIN' : 'Sign in'}
        </Button>
      </div>
    </form>
  );
}
