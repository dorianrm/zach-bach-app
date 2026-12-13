import Link from 'next/link';
import { AdminGroup } from '@/components/AdminGroup';
import { crawlFinal, loadRoute, type ChallengeView } from '@/lib/crawl';
import { db } from '@/lib/db';
import { badge } from '@/lib/route-edit';
import { scoreGroups, type AwardRow, type ScoreEntry } from '@/lib/score-groups';
import { GivePanel, ScoreEntries } from './ScoreCards';

// Fix points after the fact, for any stop already revealed: grouped by stop and challenge,
// each award with Remove, each challenge with Give points. Then bonus rows, bingo totals and
// points from deleted challenges. After the final, everything is read-only.
export async function ScoresTab() {
  const [route, final, teamsRes, awardsRes] = await Promise.all([
    loadRoute(),
    crawlFinal(),
    db().from('teams').select('id, name').order('sort'),
    db().from('awards').select('id, team_id, points, source, note, challenge_id, created_at').is('undone_at', null),
  ]);
  for (const r of [teamsRes, awardsRes]) if (r.error) throw r.error;
  const teams = teamsRes.data ?? [];
  const names = Object.fromEntries(teams.map((t) => [t.id, t.name]));
  const all = [...route.stops.flatMap((s) => s.challenges), ...route.anytime];
  const rows = (awardsRes.data ?? []) as AwardRow[];
  const groups = scoreGroups(rows, names, new Set(all.map((c) => c.id)));

  // Live points per challenge and team, for "Taken by" and "2 of 3" on the give buttons.
  const scored: Record<string, Record<string, number>> = {};
  for (const r of rows) {
    if (!r.challenge_id) continue;
    const row = (scored[r.challenge_id] ??= {});
    row[r.team_id] = (row[r.team_id] ?? 0) + r.points;
  }

  const card = (c: ChallengeView) => {
    const entries: ScoreEntry[] = groups.byChallenge[c.id] ?? [];
    return (
      <li key={c.id} aria-label={c.title} className="flex flex-col gap-1 py-2">
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1 text-[15px] font-semibold text-text">{c.title}</span>
          <span className="shrink-0 rounded-full bg-line px-2 py-0.5 font-mono text-[11px] font-bold text-body">{badge(c)}</span>
        </div>
        <ScoreEntries entries={entries} final={final} />
        {!final && <GivePanel challenge={c} teams={teams} scored={scored[c.id] ?? {}} hasPlacement={entries.length > 0} />}
      </li>
    );
  };
  const section = (label: string, list: ChallengeView[]) => (
    <section key={label} aria-label={label} className="flex flex-col rounded-xl bg-card px-[18px] pt-3.5 pb-1.5">
      <h4 className="text-lg font-semibold text-text">{label}</h4>
      {list.length === 0 ? (
        <p className="py-2 text-[15px] text-muted">No challenges.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">{list.map(card)}</ul>
      )}
    </section>
  );
  const shown = route.stops.filter((s) => s.revealed);
  const bingoTeams = teams.filter((t) => groups.bingo[t.id]);

  return (
    <AdminGroup title="Scores">
      {final && <p className="rounded-xl bg-card p-[18px] text-[15px] text-body">The crawl is final. Points are locked.</p>}
      {shown.length === 0 && <p className="text-[15px] text-muted">No stop revealed yet. Stops show here once they are revealed on Live.</p>}
      {shown.map((s) => section(s.name, s.challenges))}
      {section('Anytime', route.anytime)}

      <section aria-label="Bonus and adjustments" className="flex flex-col rounded-xl bg-card px-[18px] pt-3.5 pb-1.5">
        <h4 className="text-lg font-semibold text-text">Bonus and adjustments</h4>
        <ScoreEntries entries={groups.bonus} final={final} empty="None yet. Give or take points on Live or Teams." />
      </section>

      {groups.orphaned.length > 0 && (
        <section aria-label="Deleted challenges" className="flex flex-col rounded-xl bg-card px-[18px] pt-3.5 pb-1.5">
          <h4 className="text-lg font-semibold text-text">Deleted challenges</h4>
          <p className="text-sm text-body">These challenges left the route. Their points stay until you remove them.</p>
          <ScoreEntries entries={groups.orphaned} final={final} />
        </section>
      )}

      <section aria-label="Bingo" className="flex flex-col gap-1 rounded-xl bg-card p-[18px]">
        <h4 className="text-lg font-semibold text-text">Bingo</h4>
        {bingoTeams.length === 0 ? (
          <p className="text-[15px] text-muted">No bingo points yet.</p>
        ) : (
          <ul className="font-mono text-[13px] text-text">
            {bingoTeams.map((t) => (
              <li key={t.id}>
                {t.name} +{groups.bingo[t.id]}
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-body">
          Guests earn these from their cards. Fix them on{' '}
          <Link href="/admin/bingo" className="font-semibold text-link">
            Bingo admin
          </Link>
          .
        </p>
      </section>
    </AdminGroup>
  );
}
