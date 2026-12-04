'use client';

import { useState } from 'react';

type Props = {
  name: string;
  place: number | null;
  blackout: boolean;
  // Who holds each place now, by place number.
  holders: Record<number, string>;
  blackoutHolder?: string;
};

const ordinal = (place: number) => ['1st', '2nd', '3rd'][place - 1];

const chip =
  'flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-full px-1 text-sm font-semibold text-link transition active:scale-[0.97] has-checked:bg-highlight has-checked:text-on-highlight has-focus-visible:outline-2 has-focus-visible:outline-link';

// The inputs of a player's Change place panel: one place (or None) and the blackout, set to
// what the card has now. The line below says what Save will do, before Dorian taps it.
export function PlacePicker({ name, place, blackout, holders, blackoutHolder }: Props) {
  const [pick, setPick] = useState(place);
  const [black, setBlack] = useState(blackout);

  const effects: string[] = [];
  if (pick !== place) {
    if (pick === null) {
      // Every holder below moves up one place, with their points (0011).
      const up = [2, 3].filter((n) => n > place! && holders[n]).map((n) => `${holders[n]} moves up to ${ordinal(n - 1)}.`);
      effects.push(`Takes back ${ordinal(place!)} and its points, and clears ${name}'s marks.${up.length ? ` ${up.join(' ')}` : ''}`);
    } else {
      const holder = holders[pick];
      effects.push(
        `Gives ${ordinal(pick)} and the team's head start.${holder ? ` ${holder} loses it and its points, and keeps their card.` : ''}`,
      );
    }
  }
  if (black !== blackout) {
    effects.push(
      black
        ? `Gives the blackout and +3.${blackoutHolder ? ` ${blackoutHolder} loses it and its +3, and keeps their card.` : ''}`
        : `Takes back the blackout and its +3, and clears ${name}'s marks.`,
    );
  }

  return (
    <>
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-2 text-sm text-body">Place</legend>
        <div className="grid grid-cols-4 gap-1 rounded-full bg-bg p-1">
          {[1, 2, 3, null].map((n) => (
            <label key={n ?? 'none'} className={chip}>
              <input
                type="radio"
                name="place"
                value={n ?? 'none'}
                checked={pick === n}
                onChange={() => setPick(n)}
                className="sr-only"
              />
              {n ? ordinal(n) : 'None'}
              {n && (
                <span className="max-w-full truncate text-[11px] font-medium opacity-80">
                  {holders[n] ? holders[n].split(' ')[0] : 'free'}
                </span>
              )}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-[15px] text-text">
        <span>
          Blackout <span className="text-sm text-muted">+3</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          name="blackout"
          checked={black}
          onChange={(e) => setBlack(e.target.checked)}
          className="relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-line transition checked:bg-highlight before:absolute before:top-1 before:left-1 before:size-5 before:rounded-full before:bg-text before:transition checked:before:translate-x-5 checked:before:bg-on-highlight focus-visible:outline-2 focus-visible:outline-link"
        />
      </label>
      <p aria-live="polite" className="text-sm text-body">
        {effects.length ? effects.join(' ') : 'Pick a place or switch the blackout, then save.'}
      </p>
    </>
  );
}
