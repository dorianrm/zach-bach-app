'use client';

import { useActionState, useState } from 'react';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import type { ChallengeView } from '@/lib/crawl';
import { award, placement, undoLast, type AwardResult } from './actions';
import { Spinner } from './ConfirmAction';
import { badge } from '@/lib/route-edit';
import { Chip } from './Chip';
import { PointsForm } from './PointsForm';

type Team = { id: string; name: string };
type Group = { label: string; challenges: ChallengeView[] };
// scored: live points per challenge id, then per team id.
type Props = {
  teams: Team[];
  groups: Group[];
  scored: Record<string, Record<string, number>>;
  undoText: string | null;
  final: boolean;
};

const PLACES = ['1st', '2nd', '3rd'];

export const teamButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-[18px] text-sm font-semibold text-hero-text transition active:scale-[0.97] disabled:opacity-60';

type Action = (prev: AwardResult, form: FormData) => Promise<AwardResult>;

// Award, placement, bonus and undo. One award card for the current stop and one for Anytime.
// Locked on the Crawl switch above ends the crawl. After each tap a toast says what changed, so
// Dorian can check it without reading the scoreboard. After the final, points are locked.
export function AwardControls({ teams, groups, scored, undoText, final }: Props) {
  const toast = useToast();
  const [, undoAction, undoPending] = useActionState(async (): Promise<AwardResult> => {
    const result = await undoLast();
    toast(result);
    return result;
  }, {});
  if (final) {
    return <p className="rounded-xl bg-card p-[18px] text-[15px] text-body">The crawl is final. Points are locked.</p>;
  }

  return (
    <>
      {groups.length === 0 && <p className="rounded-xl bg-card p-[18px] text-[15px] text-muted">No challenges yet. Reveal a stop or run the seed.</p>}
      {groups.map((g) => (
        <AwardCard key={g.label} group={g} teams={teams} scored={scored} />
      ))}

      <PointsForm teams={teams} title="+/- points" />

      <form action={undoAction} className="flex flex-col gap-3 rounded-xl bg-card p-[18px]">
        <p className="text-[15px] text-body">{undoText ? `Last award: ${undoText}` : 'No awards to undo.'}</p>
        <Button type="submit" variant="secondary" disabled={undoPending || !undoText}>
          {undoPending && <Spinner />}
          {undoPending ? 'Undoing…' : 'Undo last'}
        </Button>
      </form>
    </>
  );
}

// One group's challenges: pick one, then tap the team. The pick is card state. Each team button
// and the placement have their own form, so the request always carries the challenge and the team.
function AwardCard({ group, teams, scored }: { group: Group; teams: Team[]; scored: Props['scored'] }) {
  const [picked, setPicked] = useState<ChallengeView | null>(null);
  const toast = useToast();
  // Every answer shows as a toast. A saved award also clears the pick, so the next tap on a
  // team cannot repeat it by accident.
  const withToast =
    (action: Action): Action =>
    async (prev, form) => {
      const result = await action(prev, form);
      if (result.message) setPicked(null);
      toast(result);
      return result;
    };
  const [, awardAction, awardPending] = useActionState(withToast(award), {});
  const [, placeAction, placePending] = useActionState(withToast(placement), {});

  return (
    <section aria-label={group.label} className="flex flex-col gap-4 rounded-xl bg-card p-[18px]">
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-3 text-base font-semibold text-text">{group.label}</legend>
        <div className="flex flex-wrap gap-2">
          {group.challenges.map((c) => (
            <label
              key={c.id}
              className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line px-4 py-2 text-sm font-semibold text-text has-checked:border-highlight has-checked:bg-highlight has-checked:text-on-highlight has-focus-visible:outline-2 has-focus-visible:outline-link transition active:scale-95"
            >
              <input
                type="radio"
                name={`challenge-${group.label}`}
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

      {picked && (
        <GiveControls
          challenge={picked}
          teams={teams}
          scored={scored[picked.id] ?? {}}
          awardAction={awardAction}
          awardPending={awardPending}
          placeAction={placeAction}
          placePending={placePending}
        />
      )}
    </section>
  );
}

type GiveProps = {
  challenge: ChallengeView;
  teams: Team[];
  scored: Record<string, number>;
  awardAction: (form: FormData) => void;
  awardPending: boolean;
  placeAction: (form: FormData) => void;
  placePending: boolean;
};

// The buttons that give one challenge's points, by how it scores. Live and Scores both use them.
export function GiveControls({ challenge, teams, scored, awardAction, awardPending, placeAction, placePending }: GiveProps) {
  if (challenge.kind === 'first') return <FirstTo challenge={challenge} teams={teams} scored={scored} action={awardAction} pending={awardPending} />;
  if (challenge.kind === 'per_member') return <PerMember challenge={challenge} teams={teams} scored={scored} action={awardAction} pending={awardPending} />;
  if (challenge.kind === 'placement') {
    return (
      <form action={placeAction} className="flex flex-col gap-4">
        <input type="hidden" name="challengeId" value={challenge.id} />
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
        <button type="submit" disabled={placePending} className={teamButton}>
          {placePending && <Spinner />}
          {placePending ? 'Saving…' : 'Save placement'}
        </button>
      </form>
    );
  }
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-2 text-sm text-body">Tap the team that won</legend>
      <div className="flex flex-col gap-2">
        {teams.map((t) => (
          <form key={t.id} action={awardAction} className="flex flex-col">
            <input type="hidden" name="challengeId" value={challenge.id} />
            <input type="hidden" name="teamId" value={t.id} />
            <button type="submit" disabled={awardPending} className={teamButton}>
              {awardPending && <Spinner />}+{challenge.points} {t.name}
            </button>
          </form>
        ))}
      </div>
    </fieldset>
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
    return <p className="text-[15px] text-body">Taken by {holder.name}. Remove that award to free it.</p>;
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
