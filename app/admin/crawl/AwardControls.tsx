'use client';

import { startTransition, useActionState, useState } from 'react';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { BONUS_CHIPS } from '@/lib/awards';
import type { ChallengeView } from '@/lib/crawl';
import { award, bonus, finalize, placement, undoLast, type AwardResult } from './actions';
import { Spinner } from './ConfirmAction';

type Team = { id: string; name: string };
type Group = { label: string; challenges: ChallengeView[] };
type Props = { teams: Team[]; groups: Group[]; undoText: string | null; final: boolean };

const PLACES = ['1st', '2nd', '3rd'];

// Award, placement, bonus, undo and final. After each tap a toast says what changed, so
// Dorian can check it without reading the scoreboard. After the final, points are locked.
export function AwardControls({ teams, groups, undoText, final }: Props) {
  const [picked, setPicked] = useState<ChallengeView | null>(null);
  const toast = useToast();
  const [bonusTeam, setBonusTeam] = useState(teams[0]?.id ?? '');
  const [bonusPoints, setBonusPoints] = useState(String(BONUS_CHIPS[0]));
  const [note, setNote] = useState('');
  type Action = (prev: AwardResult, form: FormData) => Promise<AwardResult>;
  // Every answer shows as a toast. A saved award also clears the pick, so the next tap on a
  // squad cannot repeat it by accident.
  const withToast =
    (action: Action, clearPick = false): Action =>
    async (prev, form) => {
      const result = await action(prev, form);
      if (clearPick && result.message) setPicked(null);
      toast(result);
      return result;
    };
  const [, awardAction, awardPending] = useActionState(withToast(award, true), {});
  const [, placeAction, placePending] = useActionState(withToast(placement, true), {});
  const [, bonusAction, bonusPending] = useActionState(withToast(bonus), {});
  const [, undoAction, undoPending] = useActionState(withToast(undoLast), {});
  const [, finalAction, finalPending] = useActionState(withToast(finalize), {});

  if (final) {
    return (
      <>
        <p className="rounded-xl bg-card p-[18px] text-[15px] text-body">The crawl is final. Points are locked.</p>
      </>
    );
  }

  return (
    <>
      {/* The challenge pick is page state. Each squad button and the placement have their
          own form, so the request always carries the challenge and the squad. */}
      <div className="flex flex-col gap-4 rounded-xl bg-card p-[18px]">
        <h3 className="text-base font-semibold text-text">Award a challenge</h3>
        {groups.length === 0 && <p className="text-[15px] text-muted">No challenges yet. Reveal a stop or run the seed.</p>}
        {groups.map((g) => (
          <fieldset key={g.label} className="flex flex-col gap-2">
            <legend className="pb-2 text-sm text-body">{g.label}</legend>
            <div className="flex flex-wrap gap-2">
              {g.challenges.map((c) => (
                <label
                  key={c.id}
                  className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line px-4 py-2 text-sm font-semibold text-text has-checked:border-highlight has-checked:bg-highlight has-checked:text-on-highlight has-focus-visible:outline-2 has-focus-visible:outline-link transition active:scale-95"
                >
                  <input
                    type="radio"
                    name="challengeId"
                    value={c.id}
                    checked={picked?.id === c.id}
                    onChange={() => setPicked(c)}
                    className="sr-only"
                  />
                  {c.title} · {c.kind === 'placement' ? '3/2/1' : `+${c.points}`}
                </label>
              ))}
            </div>
          </fieldset>
        ))}

        {picked?.kind === 'award' && (
          <fieldset className="flex flex-col gap-2">
            <legend className="pb-2 text-sm text-body">Tap the squad that won</legend>
            <div className="flex flex-col gap-2">
              {teams.map((t) => (
                <form key={t.id} action={awardAction} className="flex flex-col">
                  <input type="hidden" name="challengeId" value={picked.id} />
                  <input type="hidden" name="teamId" value={t.id} />
                  <button
                    type="submit"
                    disabled={awardPending}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-highlight px-[18px] text-sm font-semibold text-on-highlight transition active:scale-[0.97] disabled:opacity-60"
                  >
                    {awardPending && <Spinner />}+{picked.points} {t.name}
                  </button>
                </form>
              ))}
            </div>
          </fieldset>
        )}

        {picked?.kind === 'placement' && (
          <form action={placeAction} className="flex flex-col gap-4">
            <input type="hidden" name="challengeId" value={picked.id} />
            {PLACES.slice(0, Math.min(3, teams.length)).map((place, i) => (
              <fieldset key={place} className="flex flex-col gap-2">
                <legend className="pb-2 text-sm text-body">
                  {place} (+{3 - i}){i === 2 ? ', optional' : ''}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {teams.map((t) => (
                    <Chip key={t.id} name={['first', 'second', 'third'][i]} value={t.id} label={t.name} defaultChecked={false} />
                  ))}
                </div>
              </fieldset>
            ))}
            <button
              type="submit"
              disabled={placePending}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-highlight px-[18px] text-sm font-semibold text-on-highlight transition active:scale-[0.97] disabled:opacity-60"
            >
              {placePending && <Spinner />}
              {placePending ? 'Saving…' : 'Save placement'}
            </button>
          </form>
        )}
      </div>

      {/* Sent by hand, not with `action`: React resets an action form when the action
          lands, and that can be after Dorian has picked the next squad, switching it back.
          The squad and points stay picked after an award. The note clears on submit. */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setNote('');
          startTransition(() => bonusAction(form));
        }}
        className="flex flex-col gap-4 rounded-xl bg-card p-[18px]"
      >
        <h3 className="text-base font-semibold text-text">Bonus points</h3>
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-2 text-sm text-body">Squad</legend>
          <div className="flex flex-wrap gap-2">
            {teams.map((t) => (
              <Chip key={t.id} name="teamId" value={t.id} label={t.name} checked={bonusTeam === t.id} onPick={setBonusTeam} />
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-2 text-sm text-body">Points</legend>
          <div className="flex flex-wrap gap-2">
            {BONUS_CHIPS.map((n) => (
              <Chip
                key={n}
                name="points"
                value={String(n)}
                label={`+${n}`}
                checked={bonusPoints === String(n)}
                onPick={setBonusPoints}
              />
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-2 text-sm text-body">
          Note (optional)
          <input
            name="note"
            maxLength={60}
            autoComplete="off"
            placeholder="Groom's choice"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-11 rounded-xl border border-line bg-bg px-3 text-[15px] text-text placeholder:text-muted focus-visible:outline-2 focus-visible:outline-link"
          />
        </label>
        <Button type="submit" disabled={bonusPending}>
          {bonusPending && <Spinner />}
          {bonusPending ? 'Saving…' : 'Give points'}
        </Button>
      </form>

      <form action={undoAction} className="flex flex-col gap-3 rounded-xl bg-card p-[18px]">
        <p className="text-[15px] text-body">{undoText ? `Last award: ${undoText}` : 'No awards to undo.'}</p>
        <Button type="submit" variant="secondary" disabled={undoPending || !undoText}>
          {undoPending && <Spinner />}
          {undoPending ? 'Undoing…' : 'Undo last'}
        </Button>
      </form>

      <details className="rounded-xl bg-card p-[18px]">
        <summary className="cursor-pointer text-base font-semibold text-link">Final</summary>
        <form action={finalAction} className="flex flex-col gap-3 pt-3">
          <p className="text-[15px] text-body">
            Every phone shows the winning squad, and points lock. A tie at the top is refused.
          </p>
          <Button type="submit" disabled={finalPending}>
            {finalPending && <Spinner />}
            {finalPending ? 'Checking…' : 'Yes, end the crawl'}
          </Button>
        </form>
      </details>
    </>
  );
}

// A radio styled as a rounded chip, 44px tall. Controlled when given `checked`.
type ChipProps = { name: string; value: string; label: string } & (
  | { checked: boolean; onPick: (value: string) => void }
  | { defaultChecked: boolean }
);

function Chip(props: ChipProps) {
  const control =
    'checked' in props
      ? { checked: props.checked, onChange: () => props.onPick(props.value) }
      : { defaultChecked: props.defaultChecked };
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line px-4 text-sm font-semibold text-text has-checked:border-highlight has-checked:bg-highlight has-checked:text-on-highlight has-focus-visible:outline-2 has-focus-visible:outline-link transition active:scale-95">
      <input type="radio" name={props.name} value={props.value} {...control} className="sr-only" />
      {props.label}
    </label>
  );
}
