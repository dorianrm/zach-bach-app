import { AdminGroup } from '@/components/AdminGroup';
import { TeamChip } from '@/components/TeamChip';
import { TeamHistory } from '@/components/TeamHistory';
import { crawlFinal, loadStandings } from '@/lib/crawl';
import { db } from '@/lib/db';
import { PointsForm } from './PointsForm';
import { Roster } from './Roster';
import { TeamRules } from './TeamRules';

// Rosters and totals, with a move for each player and +/- points for each team. Dorian sees
// them before the reveal too, to check them. Moving a player keeps the points the team
// already has: awards belong to teams.
export async function TeamsTab() {
  const [teams, guests, final] = await Promise.all([
    loadStandings(),
    db().from('guests').select('id, name, team_id').order('name'),
    crawlFinal(),
  ]);
  if (guests.error) throw guests.error;
  const players = (teamId: string | null) =>
    (guests.data ?? []).filter((g) => g.team_id === teamId).map((g) => ({ id: g.id as string, name: g.name as string }));
  const pick = teams.map((t) => ({ id: t.id, name: t.name, color: t.color }));
  const noTeam = players(null);

  return (
    <AdminGroup title="Teams">
      <TeamRules />
      <p className="text-[15px] text-body">Moving a player changes their team from now on. Points already won stay with the old team.</p>
      <ul className="flex flex-col gap-3">
        {teams.map((team) => (
          <li key={team.id} aria-label={team.name} className="flex flex-col gap-2 rounded-xl bg-card p-[18px]">
            <div className="flex items-center justify-between gap-3">
              <TeamChip name={team.name} color={team.color} />
              <span className="font-mono text-xl font-medium text-highlight">{team.total}</span>
            </div>
            <Roster teamId={team.id} players={players(team.id)} teams={pick} />
            <TeamHistory team={team.name} history={team.history} />
            {!final && (
              <details className="rounded-xl border border-line">
                <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-semibold text-link">+/- points</summary>
                <PointsForm team={{ id: team.id, name: team.name }} title={`+/- points for ${team.name}`} />
              </details>
            )}
          </li>
        ))}
      </ul>
      {noTeam.length > 0 && (
        <section aria-label="No team" className="flex flex-col gap-2 rounded-xl bg-card p-[18px]">
          <h4 className="text-base font-semibold text-body">No team</h4>
          <Roster teamId={null} players={noTeam} teams={pick} />
        </section>
      )}
    </AdminGroup>
  );
}
