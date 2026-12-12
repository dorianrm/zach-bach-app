'use client';

import { startTransition, useActionState, useState } from 'react';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { BONUS_CHIPS } from '@/lib/awards';
import type { ChallengeView, Undoable } from '@/lib/crawl';
import { award, bonus, placement, undoAward, undoLast, type AwardResult } from './actions';
import { Spinner } from './ConfirmAction';

type Team = { id: string; name: string };
type Group = { label: string; challenges: ChallengeView[] };
// scored: live points per challenge id, then per team id.
type Props = {
  teams: Team[];
  groups: Group[];
  scored: Record<string, Record<string, number>>;
  undoText: string | null;
  recent: Undoable[];
  final: boolean;
};

const PLACES = ['1st', '2nd', '3rd'];

// What a challenge pick says after its title.
function badge(c: ChallengeView): string {
  if (c.kind === 'placement') return '3/2/1';
  if (c.kind === 'first') return `First +${c.points}`;
  if (c.kind === 'per_member') return `+1 each, max ${c.max}`;
  return `+${c.points}`;
}

const teamButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-[18px] text-sm font-semibold text-hero-text transition active:scale-[0.97] disabled:opacity-60';

// Award, placement, bonus and undo. Locked on the Crawl switch above ends the crawl. After each tap a toast says what changed, so
// Dorian can check it without reading the scoreboard. After the final, points are locked.
export function AwardControls({ teams, groups, scored, undoText, recent, final }: Props) {
  const [picked, setPicked] = useState<ChallengeView | null>(null);
  const toast = useToast();
  const [bonusTeam, setBonusTeam] = useState(teams[0]?.id ?? '');
  const [bonusPoints, setBonusPoints] = useState(String(BONUS_CHIPS[0]));
  const [note, setNote] = useState('');
  type Action = (prev: AwardResult, form: FormData) => Promise<AwardResult>;
  // Every answer shows as a toast. A saved award also clears the pick, so the next tap on a
  // team cannot repeat it by accident.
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
  // The recent list asks before it undoes: tap Undo, then Yes. One row asks at a time.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [, undoOneAction, undoOnePending] = useActionState(
    async (prev: AwardResult, form: FormData) => {
      const result = await undoAward(prev, form);
      setConfirming(null);
      toast(result);
      return result;
    },
    {},
  );

  if (final) {
    return (
      <>
        <p className="rounded-xl bg-card p-[18px] text-[15px] text-body">The crawl is final. Points are locked.</p>
      </>
    );
  }

  return (
    <>
      {/* The challenge pick is page state. Each team button and the placement have their
          own form, so the request always carries the challenge and the team. */}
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
                  {c.title} · {badge(c)}
                </label>
              ))}
            </div>
          </fieldset>
        ))}

        {picked?.kind === 'award' && (
          <fieldset className="flex flex-col gap-2">
            <legend className="pb-2 text-sm text-body">Tap the team that won</legend>
            <div className="flex flex-col gap-2">
              {teams.map((t) => (
                <form key={t.id} action={awardAction} className="flex flex-col">
                  <input type="hidden" name="challengeId" value={picked.id} />
                  <input type="hidden" name="teamId" value={t.id} />
                  <button
                    type="submit"
                    disabled={awardPending}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-[18px] text-sm font-semibold text-hero-text transition active:scale-[0.97] disabled:opacity-60"
                  >
                    {awardPending && <Spinner />}+{picked.points} {t.name}
                  </button>
                </form>
              ))}
            </div>
          </fieldset>
        )}

        {picked?.kind === 'first' && <FirstTo challenge={picked} teams={teams} scored={scored[picked.id] ?? {}} action={awardAction} pending={awardPending} />}

        {picked?.kind === 'per_member' && (
          <PerMember challenge={picked} teams={teams} scored={scored[picked.id] ?? {}} action={awardAction} pending={awardPending} />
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
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-[18px] text-sm font-semibold text-hero-text transition active:scale-[0.97] disabled:opacity-60"
            >
              {placePending && <Spinner />}
              {placePending ? 'Saving…' : 'Save placement'}
            </button>
          </form>
        )}
      </div>

      {/* Sent by hand, not with `action`: React resets an action form when the action
          lands, and that can be after Dorian has picked the next team, switching it back.
          The team and points stay picked after an award. The note clears on submit. */}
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
          <legend className="pb-2 text-sm text-body">Team</legend>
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

      {recent.length > 0 && (
        <section className="flex flex-col rounded-xl bg-card px-[18px] pt-3.5 pb-1.5">
          <h3 className="mb-1 text-base font-semibold text-text">Recent awards</h3>
          <p className="mb-1 text-sm text-body">Fix a mistake that is not the newest one. Bingo points are not listed.</p>
          <ol aria-label="Recent awards">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 border-b border-line py-2.5 last:border-b-0">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 text-[15px] text-text">{r.text}</p>
                  <p className="shrink-0 font-mono text-xs text-muted">{r.time}</p>
                </div>
                {confirming === r.id ? (
                  <form action={undoOneAction} className="flex gap-2">
                    <input type="hidden" name="awardId" value={r.id} />
                    <button type="submit" disabled={undoOnePending} className={`${teamButton} flex-1`}>
                      {undoOnePending && <Spinner />}
                      {undoOnePending ? 'Undoing…' : 'Yes, undo'}
                    </button>
                    <button type="button" onClick={() => setConfirming(null)} className="min-h-11 flex-1 rounded-full border border-line text-sm font-semibold text-text">
                      Keep
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirming(r.id)}
                    className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-link"
                  >
                    Undo
                  </button>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

    </>
  );
}

type PickProps = {
  challenge: ChallengeView;
  teams: Team[];
  scored: Record<string, number>;
  action: (form: FormData) => void;
  pending: boolean;
};

// First to: one team takes it. Once taken, no buttons: undo frees it again.
function FirstTo({ challenge, teams, scored, action, pending }: PickProps) {
  const holder = teams.find((t) => (scored[t.id] ?? 0) > 0);
  if (holder) {
    return <p className="text-[15px] text-body">Taken by {holder.name}. Undo that award to free it.</p>;
  }
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-2 text-sm text-body">Tap the first team to do it</legend>
      <div className="flex flex-col gap-2">
        {teams.map((t) => (
          <form key={t.id} action={action} className="flex flex-col">
            <input type="hidden" name="challengeId" value={challenge.id} />
            <input type="hidden" name="teamId" value={t.id} />
            <button type="submit" disabled={pending} className={teamButton}>
              {pending && <Spinner />}+{challenge.points} {t.name}
            </button>
          </form>
        ))}
      </div>
    </fieldset>
  );
}

// +1 per member, up to the cap per team. One row per team: what it has, then one button
// per count still allowed, so a tap never passes the cap.
function PerMember({ challenge, teams, scored, action, pending }: PickProps) {
  const max = challenge.max ?? 0;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-2 text-sm text-body">Tap how many members did it</legend>
      <ul className="flex flex-col">
        {teams.map((t) => {
          const has = scored[t.id] ?? 0;
          const left = Math.max(0, max - has);
          return (
            <li key={t.id} aria-label={t.name} className="flex flex-col gap-2 border-b border-line py-2.5 last:border-b-0">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[15px] text-text">{t.name}</p>
                <p className={`font-mono text-[13px] font-bold ${left === 0 ? 'text-highlight' : 'text-body'}`}>
                  {has} of {max}
                </p>
              </div>
              {left > 0 && (
                <div className="flex gap-2">
                  {Array.from({ length: left }, (_, i) => i + 1).map((n) => (
                    <form key={n} action={action} className="flex flex-1">
                      <input type="hidden" name="challengeId" value={challenge.id} />
                      <input type="hidden" name="teamId" value={t.id} />
                      <input type="hidden" name="count" value={n} />
                      <button type="submit" disabled={pending} aria-label={`+${n} ${t.name}`} className={`${teamButton} flex-1`}>
                        +{n}
                      </button>
                    </form>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </fieldset>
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
