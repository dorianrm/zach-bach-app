import { Suspense } from 'react';
import { PageShell } from '@/components/PageShell';
import { TeamChip } from '@/components/TeamChip';
import { TeamHistory } from '@/components/TeamHistory';
import { requireAdmin } from '@/lib/auth';
import { AdminGroup, GuestsSee } from '@/components/AdminGroup';
import { Banner } from '@/components/Banner';
import { ToastProvider } from '@/components/Toast';
import { crawlFinal, loadRoute, loadStandings, recentUndoable, teamsRevealed, toCrawlMode } from '@/lib/crawl';
import { hideLastStop, resetCrawl, revealNextStop } from './actions';
import { AwardControls } from './AwardControls';
import { ConfirmAction } from './ConfirmAction';
import { CrawlSwitch } from './CrawlSwitch';

export default function AdminCrawlPage() {
  return (
    <PageShell active="more">
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.16em] text-muted">Crawl admin</h2>
          <a href="/admin" className="text-sm text-link">
            Admin
          </a>
        </div>
        <Suspense fallback={<p className="text-[15px] text-muted">Loading…</p>}>
          <CrawlAdmin />
        </Suspense>
      </section>
    </PageShell>
  );
}

async function CrawlAdmin() {
  await requireAdmin('/admin/crawl');
  const [revealed, teams, recent, route, final] = await Promise.all([
    teamsRevealed(),
    loadStandings(),
    recentUndoable(),
    loadRoute(),
    crawlFinal(),
  ]);
  const shown = route.stops.filter((s) => s.revealed);
  const current = shown.at(-1);
  const next = route.stops.find((s) => !s.revealed);
  // Award picks: the current stop first, then anytime, then earlier stops.
  const groups = [
    ...(current ? [{ label: current.name, challenges: current.challenges }] : []),
    { label: 'Anytime', challenges: route.anytime },
    ...shown
      .slice(0, -1)
      .reverse()
      .map((s) => ({ label: s.name, challenges: s.challenges })),
  ].filter((g) => g.challenges.length > 0);
  // Live points per challenge and team, for "Taken by" and "2 of 3" on the award buttons.
  const scored: Record<string, Record<string, number>> = {};
  for (const t of teams) {
    for (const h of t.history) {
      if (!h.challengeId) continue;
      const row = (scored[h.challengeId] ??= {});
      row[t.id] = (row[t.id] ?? 0) + h.points;
    }
  }

  return (
    <ToastProvider>
      <GuestsSee>
        {/* One tap, like the Bingo and Photos switches. Locked is refused on a tie. */}
        <CrawlSwitch current={toCrawlMode(revealed, final)} />
        {final && <Banner>Final: {teams[0]?.name} wins with {teams[0]?.total} points.</Banner>}
      </GuestsSee>

      <AdminGroup title="Stops">
        <ol className="flex flex-col gap-1 rounded-xl bg-card p-[18px] text-[15px]">
          {route.stops.map((s) => (
            <li key={s.id} className={s.revealed ? 'text-text' : 'text-muted'}>
              {s.name} · {s === current ? 'Current' : s.revealed ? 'Done' : 'Hidden'}
            </li>
          ))}
          {route.stops.length === 0 && <li className="text-muted">No stops yet. Run the seed.</li>}
        </ol>
        {/* Keyed by stop, so the panel opens closed again after each reveal. */}
        {/* Guests get no stops until the teams are revealed, so a stop revealed earlier
            would show on no phone. */}
        {next && !revealed && (
          <p className="rounded-xl bg-card p-[18px] text-[15px] text-muted">Set the crawl to Open first. Then you can reveal stops.</p>
        )}
        {next && revealed && (
          <ConfirmAction
            key={`reveal-${next.id}`}
            summary={`Reveal next stop: ${next.name}`}
            body="Every phone shows this stop, its address and its challenges within a few seconds."
            button="Yes, reveal the stop"
            done={`${next.name} revealed.`}
            action={revealNextStop}
          />
        )}
        {current && (
          <ConfirmAction
            key={`hide-${current.id}`}
            summary={`Hide last stop: ${current.name}`}
            body="Phones stop showing it within a few seconds. Points already given stay."
            button="Yes, hide the stop"
            done={`${current.name} hidden.`}
            action={hideLastStop}
          />
        )}
      </AdminGroup>

      <AdminGroup title="Points">
        <AwardControls
          teams={teams.map((t) => ({ id: t.id, name: t.name }))}
          groups={groups}
          scored={scored}
          undoText={recent[0]?.text ?? null}
          recent={recent}
          final={final}
        />
      </AdminGroup>

      <AdminGroup title="Teams">
        {/* Dorian sees the rosters before the reveal, to check them. */}
        <ul className="flex flex-col gap-3">
          {teams.map((team) => (
            <li key={team.id} className="flex flex-col gap-2 rounded-xl bg-card p-[18px]">
              <div className="flex items-center justify-between gap-3">
                <TeamChip name={team.name} color={team.color} />
                <span className="font-mono text-xl font-medium text-highlight">{team.total}</span>
              </div>
              <p className="text-[15px] text-body">{team.members.length > 0 ? team.members.join(', ') : 'No one yet'}</p>
              <TeamHistory team={team.name} history={team.history} />
            </li>
          ))}
        </ul>
      </AdminGroup>

      <AdminGroup title="Reset">
        {/* Last on the page and two taps, so it is hard to hit by accident in a bar. */}
        <ConfirmAction
          key="reset"
          summary="Reset crawl"
          body="Hides the teams and every stop, clears the final and takes back every award, so all totals go to 0. Bingo head starts stay. Use it after a test run, not during the crawl."
          button="Yes, reset the crawl"
          done="Crawl reset. Every total is 0."
          action={resetCrawl}
        />
      </AdminGroup>
    </ToastProvider>
  );
}
