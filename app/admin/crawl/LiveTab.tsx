import Link from 'next/link';
import { AdminGroup } from '@/components/AdminGroup';
import { Banner } from '@/components/Banner';
import { crawlFinal, lastUndoable, loadRoute, loadStandings, teamsRevealed, toCrawlMode } from '@/lib/crawl';
import { resetCrawl } from './actions';
import { AwardControls } from './AwardControls';
import { ConfirmAction } from './ConfirmAction';
import { CrawlSwitch } from './CrawlSwitch';
import { NowCard } from './NowCard';
import { PointsForm } from './PointsForm';
import { ScoreStrip } from './ScoreStrip';
import { tabHref } from './CrawlTabs';
import { UndoBar } from './UndoBar';

// The night-of screen, in the order Dorian needs it: the switch, the scores, the current stop,
// then its challenges. Rare tools (+/- points, reset) fold under More. Undo stays on screen.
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
      />

      <AdminGroup title="Give points">
        <AwardControls teams={teamList} current={current?.challenges ?? []} anytime={route.anytime} scored={scored} final={final} />
        {shown.length > 1 && (
          <Link href={tabHref('scores')} className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-link">
            Earlier stops are on Scores
          </Link>
        )}
      </AdminGroup>

      {/* Folded: needed a few times a night at most. Reset stays two taps inside it. */}
      <details className="group rounded-xl bg-card">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-[18px] text-[15px] font-semibold text-link">
          More: +/- points, reset
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 rotate-90 text-muted transition group-open:-rotate-90" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 5l5 5-5 5" />
          </svg>
        </summary>
        <div className="flex flex-col gap-3 px-2 pb-2">
          {!final && <PointsForm teams={teamList} title="+/- points" />}
          <ConfirmAction
            key="reset"
            summary="Reset crawl"
            body="Hides the teams and every stop, clears the final and takes back every award, so all totals go to 0. Bingo head starts stay. Use it after a test run, not during the crawl."
            button="Yes, reset the crawl"
            done="Crawl reset. Every total is 0."
            action={resetCrawl}
          />
        </div>
      </details>

      {!final && (
        <>
          {/* Room under the last card, so the fixed Undo bar never covers it. */}
          <div aria-hidden="true" className="h-12" />
          <UndoBar undoText={last?.text ?? null} />
        </>
      )}
    </>
  );
}
