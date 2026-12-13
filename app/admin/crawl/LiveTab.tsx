import Link from 'next/link';
import { AdminGroup, GuestsSee } from '@/components/AdminGroup';
import { Banner } from '@/components/Banner';
import { TeamChip } from '@/components/TeamChip';
import { crawlFinal, lastUndoable, loadRoute, loadStandings, teamsRevealed, toCrawlMode } from '@/lib/crawl';
import { resetCrawl } from './actions';
import { AwardControls } from './AwardControls';
import { ConfirmAction } from './ConfirmAction';
import { CrawlSwitch } from './CrawlSwitch';
import { NowCard } from './NowCard';
import { tabHref } from './CrawlTabs';

// The night-of screen: what guests see, the scores, the current stop and points for it.
export async function LiveTab() {
  const [revealed, teams, last, route, final] = await Promise.all([
    teamsRevealed(),
    loadStandings(),
    lastUndoable(),
    loadRoute(),
    crawlFinal(),
  ]);
  const shown = route.stops.filter((s) => s.revealed);
  const current = shown.at(-1);
  const next = route.stops.find((s) => !s.revealed && !s.skipped);
  // Award picks: the current stop, then anytime. Earlier stops are on Scores.
  const groups = [
    ...(current ? [{ label: current.name, challenges: current.challenges }] : []),
    { label: 'Anytime', challenges: route.anytime },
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
    <>
      <GuestsSee>
        {/* One tap, like the Bingo and Photos switches. Locked is refused on a tie. */}
        <CrawlSwitch current={toCrawlMode(revealed, final)} />
        {final && <Banner>Final: {teams[0]?.name} wins with {teams[0]?.total} points.</Banner>}
      </GuestsSee>

      <ul aria-label="Scores" className="grid grid-flow-col auto-cols-fr gap-2">
        {teams.map((t) => (
          <li key={t.id} aria-label={`${t.name}: ${t.total} points`} className="flex flex-col gap-1 rounded-xl bg-card p-3">
            <TeamChip name={t.name.replace(/ Team$/, '')} color={t.color} />
            <span className="font-mono text-2xl font-medium text-highlight">{t.total}</span>
          </li>
        ))}
      </ul>

      <AdminGroup title="Now">
        <NowCard
          key={`${current?.id ?? ''}-${next?.id ?? ''}`}
          shown={shown.length}
          total={route.stops.filter((s) => !s.skipped).length}
          current={current ? { id: current.id, name: current.name } : null}
          next={next ? { id: next.id, name: next.name } : null}
          teamsRevealed={revealed}
        />
      </AdminGroup>

      <AdminGroup title="Points">
        <AwardControls
          teams={teams.map((t) => ({ id: t.id, name: t.name }))}
          groups={groups}
          scored={scored}
          undoText={last?.text ?? null}
          final={final}
        />
        {shown.length > 1 && (
          <Link href={tabHref('scores')} className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-link">
            Earlier stops are on Scores
          </Link>
        )}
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
    </>
  );
}
