import Link from 'next/link';
import { AdminGroup } from '@/components/AdminGroup';
import { Banner } from '@/components/Banner';
import { crawlFinal, lastUndoable, loadRoute, loadStandings, teamsRevealed, toCrawlMode } from '@/lib/crawl';
import { fullResetCrawl, resetCrawl } from './actions';
import { AwardControls } from './AwardControls';
import { ConfirmAction } from './ConfirmAction';
import { CrawlSwitch } from './CrawlSwitch';
import { NowCard } from './NowCard';
import { PointsForm } from './PointsForm';
import { ScoreStrip } from './ScoreStrip';
import { tabHref } from './CrawlTabs';
import { UndoLast } from './UndoLast';

// The night-of screen, in the order Dorian needs it: the switch, the scores, the current stop,
// then its challenges. Rare tools (undo, +/- points, reset) fold under More.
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
  // Live points per challenge and team, for "Taken by" and "2 of 3" on the award buttons.
  const scored: Record<string, Record<string, number>> = {};
  for (const t of teams) {
    for (const h of t.history) {
      if (!h.challengeId) continue;
      const row = (scored[h.challengeId] ??= {});
      row[t.id] = (row[t.id] ?? 0) + h.points;
    }
  }

  const teamList = teams.map((t) => ({ id: t.id, name: t.name }));

  return (
    <>
      {/* One tap, like the Bingo and Photos switches. Locked is refused on a tie. Quiet: the
          labels say enough, and the tray and the line under it pushed the stop off the screen. */}
      <CrawlSwitch current={toCrawlMode(revealed, final)} />
      {final && <Banner>Final: {teams[0]?.name} wins with {teams[0]?.total} points.</Banner>}

      <ScoreStrip teams={teams} />

      <NowCard
        key={`${current?.id ?? ''}-${next?.id ?? ''}`}
        shown={shown.length}
        total={route.stops.filter((s) => !s.skipped).length}
        current={current ? { id: current.id, name: current.name } : null}
        next={next ? { id: next.id, name: next.name } : null}
        teamsRevealed={revealed}
        final={final}
      />

      <AdminGroup title="Give points">
        <AwardControls teams={teamList} current={(current?.challenges ?? []).filter((c) => !c.skipped)} anytime={route.anytime.filter((c) => !c.skipped)} scored={scored} final={final} />
        {shown.length > 1 && (
          <Link href={tabHref('scores')} className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-link">
            Earlier stops are on Scores
          </Link>
        )}
      </AdminGroup>

      {/* Folded: needed a few times a night at most. Reset stays two taps inside it. */}
      <details className="group rounded-xl bg-card">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-[18px] text-[15px] font-semibold text-link">
          More: undo, +/- points, reset
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 rotate-90 text-muted transition group-open:-rotate-90" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 5l5 5-5 5" />
          </svg>
        </summary>
        <div className="flex flex-col gap-3 px-2 pb-2">
          {!final && <UndoLast undoText={last?.text ?? null} />}
          {!final && <PointsForm teams={teamList} title="+/- points" />}
          <ConfirmAction
            key="reset"
            summary="Reset crawl"
            body="Hides the teams and every stop, clears the final and takes back every award, so all totals go to 0. Bingo head starts stay. Use it after a test run, not during the crawl."
            button="Yes, reset the crawl"
            done="Crawl reset. Every total is 0."
            action={resetCrawl}
          />
          <ConfirmAction
            key="full-reset"
            summary="Full reset"
            body="Does everything Reset crawl does, then puts the route and teams back to the plan in content: stops and challenges added here are deleted, edited or deleted ones come back as planned, and every player goes back to their first team. Route edits made here are lost. Use it after a test run, not during the crawl."
            button="Yes, do a full reset"
            done="Full reset. Route and teams are back to the plan."
            action={fullResetCrawl}
          />
        </div>
      </details>
    </>
  );
}
