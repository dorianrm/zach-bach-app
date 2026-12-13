'use client';

import { startTransition, useActionState, useState } from 'react';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { BONUS_CHIPS } from '@/lib/awards';
import { bonus } from './actions';
import { Chip } from './Chip';
import { Spinner } from './ConfirmAction';

type Team = { id: string; name: string };
type Props = { teams: Team[]; title: string } | { team: Team; title: string };

const input =
  'h-11 rounded-xl border border-line bg-bg px-3 text-[15px] text-text placeholder:text-muted focus-visible:outline-2 focus-visible:outline-link';

// Add points to a team or take them away, for any reason. Given `team`, the form is for that
// team only (Teams tab), else Dorian picks one (Live tab). Taking away needs a reason.
export function PointsForm(props: Props) {
  const toast = useToast();
  const teams = 'teams' in props ? props.teams : [props.team];
  const [teamId, setTeamId] = useState(teams[0]?.id ?? '');
  const [direction, setDirection] = useState<'add' | 'take'>('add');
  const [points, setPoints] = useState(String(BONUS_CHIPS[0]));
  const [other, setOther] = useState('');
  const [note, setNote] = useState('');
  const [, action, pending] = useActionState(async (prev: Parameters<typeof bonus>[0], form: FormData) => {
    const result = await bonus(prev, form);
    toast(result);
    return result;
  }, {});
  const take = direction === 'take';
  const amount = other.trim() === '' ? points : other.trim();
  const team = teams.find((t) => t.id === teamId);

  return (
    // Sent by hand, not with `action`: React resets an action form when the action lands,
    // and that can be after Dorian has picked the next team, switching it back. The team,
    // direction and points stay picked after a save. The note and the other amount clear.
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        form.set('points', amount);
        setNote('');
        setOther('');
        startTransition(() => action(form));
      }}
      aria-label={props.title}
      className="flex flex-col gap-4 rounded-xl bg-card p-[18px]"
    >
      {/* On the Teams tab the form opens from a "+/- points" summary, so no second heading. */}
      {'teams' in props && <h3 className="text-base font-semibold text-text">{props.title}</h3>}
      {'teams' in props ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-2 text-sm text-body">Team</legend>
          <div className="flex flex-wrap gap-2">
            {teams.map((t) => (
              <Chip key={t.id} name="teamId" value={t.id} label={t.name} checked={teamId === t.id} onPick={setTeamId} />
            ))}
          </div>
        </fieldset>
      ) : (
        <input type="hidden" name="teamId" value={props.team.id} />
      )}
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Add or take away</legend>
        <div className="grid grid-cols-2 gap-1 rounded-full bg-bg p-1">
          {(['add', 'take'] as const).map((d) => (
            <label
              key={d}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full text-sm font-semibold text-link has-checked:bg-highlight has-checked:text-on-highlight has-focus-visible:outline-2 has-focus-visible:outline-link"
            >
              <input type="radio" name="direction" value={d} checked={direction === d} onChange={() => setDirection(d)} className="sr-only" />
              {d === 'add' ? 'Add' : 'Take away'}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-2 text-sm text-body">Points</legend>
        <div className="flex flex-wrap items-center gap-2">
          {BONUS_CHIPS.map((n) => (
            <Chip
              key={n}
              name="points"
              value={String(n)}
              label={`${take ? '−' : '+'}${n}`}
              checked={other.trim() === '' && points === String(n)}
              onPick={(v) => {
                setPoints(v);
                setOther('');
              }}
            />
          ))}
          <input
            aria-label="Other amount"
            inputMode="numeric"
            placeholder="Other"
            value={other}
            onChange={(e) => setOther(e.target.value.replace(/\D/g, ''))}
            className={`${input} w-24`}
          />
        </div>
      </fieldset>
      <label className="flex flex-col gap-2 text-sm text-body">
        {take ? 'Reason' : 'Note (optional)'}
        <input
          name="note"
          maxLength={60}
          autoComplete="off"
          placeholder={take ? 'Skipped the walk challenge' : "Groom's choice"}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={input}
        />
      </label>
      <Button type="submit" disabled={pending}>
        {pending && <Spinner />}
        {pending ? 'Saving…' : take ? `Take ${amount} from ${team?.name ?? 'team'}` : 'Give points'}
      </Button>
    </form>
  );
}
