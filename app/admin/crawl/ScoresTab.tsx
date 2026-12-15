import Link from 'next/link';
import { crawlFinal, loadRoute, loadStandings } from '@/lib/crawl';
import { db } from '@/lib/db';
import { scoreFeed, type AwardRow, type ChallengeHome } from '@/lib/score-groups';
import { formatInstant } from '@/lib/time';
import { ScoreList, type Filter, type ListEntry } from './ScoreList';
import { ScoreStrip } from './ScoreStrip';

// Fix points after the fact: every award, newest first, each with Remove. Chips narrow the list
// to one stop, Bonus or Anytime, and a stop's chip gives points there. Bingo is read-only.
// After the final, everything is read-only.
export async function ScoresTab() {
  const [route, final, standings, awardsRes] = await Promise.all([
    loadRoute(),
    crawlFinal(),
    loadStandings(),
    db().from('awards').select('id, team_id, points, source, note, challenge_id, created_at').is('undone_at', null),
  ]);
  if (awardsRes.error) throw awardsRes.error;
  const rows = (awardsRes.data ?? []) as AwardRow[];
  const teams = standings.map((t) => ({ id: t.id, name: t.name }));
  const names = Object.fromEntries(standings.map((t) => [t.id, t.name]));
  const colors = Object.fromEntries(standings.map((t) => [t.id, t.color]));

  const home: ChallengeHome = {};
  for (const s of route.stops) for (const c of s.challenges) home[c.id] = { title: c.title, group: s.id };
  for (const c of route.anytime) home[c.id] = { title: c.title, group: 'anytime' };
  const feed = scoreFeed(rows, names, home);

  // Live points per challenge and team, for "Taken by" and "2 of 3" on the give buttons.
  const scored: Record<string, Record<string, number>> = {};
  for (const r of rows) {
    if (!r.challenge_id) continue;
    const row = (scored[r.challenge_id] ??= {});
    row[r.team_id] = (row[r.team_id] ?? 0) + r.points;
  }

  // Revealed stops in route order, plus any hidden stop that still has points. Then Bonus
  // (Dorian reaches for it more than Anytime), Anytime, and deleted challenges if any.
  const has = (group: string) => feed.entries.some((e) => e.group === group);
  const stops: Filter[] = route.stops
    .filter((s) => s.revealed || has(s.id))
    .map((s) => ({ id: s.id, label: s.name, give: s.revealed ? s.challenges.filter((c) => !c.skipped) : null }));
  const filters: Filter[] = [
    { id: 'bonus', label: 'Bonus', give: null },
    { id: 'anytime', label: 'Anytime', give: route.anytime.filter((c) => !c.skipped) },
    ...(has('deleted') ? [{ id: 'deleted', label: 'Deleted challenges', give: null }] : []),
  ];
  const groupName = Object.fromEntries([...stops, ...filters].map((f) => [f.id, f.label]));
  const entries: ListEntry[] = feed.entries.map((e) => ({
    id: e.id,
    title: e.title,
    sub: [e.label, groupName[e.group], formatInstant(e.at)].filter(Boolean).join(' · '),
    color: colors[e.teamId] ?? 'currentColor',
    group: e.group,
  }));
  const bingo = standings.filter((t) => feed.bingo[t.id]);

  return (
    <>
      <ScoreStrip teams={standings} />
      {final && <p className="rounded-xl bg-card p-[18px] text-[15px] text-body">The crawl is final. Points are locked.</p>}
      <ScoreList entries={entries} stops={stops} filters={filters} teams={teams} scored={scored} final={final} />
      <section aria-label="Bingo">
        <p className="text-sm text-muted">
        {bingo.length > 0 ? `Bingo: ${bingo.map((t) => `${t.name} +${feed.bingo[t.id]}`).join(', ')}. ` : 'No bingo points yet. '}
        Guests earn these from their cards. Fix them on{' '}
        <Link href="/admin/bingo" className="font-semibold text-link">
          Bingo admin
        </Link>
          .
        </p>
      </section>
    </>
  );
}
