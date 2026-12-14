'use client';

import type { ChallengeView, StopView } from '@/lib/crawl';
import { ordinal } from '@/lib/ordinal';
import { raceRows } from '@/lib/race';
import { recap, type Award, type KindTotal, type Race, type TeamRecap } from '@/lib/recap';
import type { Standing } from '@/lib/scores';

// The Crawl tab after Locked: the winner first, then how the night went, then each team's
// points. Everything comes from the polled state, so an undo after Open and Locked again shows.
type Props = { standings: Standing[]; stops: StopView[]; anytime: ChallengeView[]; myTeamId: string | null };

const LABEL = 'text-[11px] font-semibold uppercase tracking-[0.14em] text-muted';
const short = (name: string) => name.replace(/ Team$/, '');

export function Recap({ standings, stops, anytime, myTeamId }: Props) {
  const r = recap(standings, stops, anytime);
  return (
    <>
      <Champions winners={r.winners} margin={r.margin} />
      {standings.length > 1 && <Podium standings={standings} myTeamId={myTeamId} />}
      {r.race && <RaceChart race={r.race} stops={stops} />}
      <Numbers numbers={r.numbers} />
      {r.awards.length > 0 && <Awards awards={r.awards} />}
      <section aria-labelledby="points-by-team" className="flex flex-col gap-2.5">
        <h2 id="points-by-team" className={LABEL}>
          Points by team
        </h2>
        {r.teams.map((t) => (
          <TeamCard key={t.id} team={t} mine={t.id === myTeamId} />
        ))}
      </section>
    </>
  );
}

// The winning team, big, in its color. Teams on the same total share it.
function Champions({ winners, margin }: { winners: Standing[]; margin: number | null }) {
  if (winners.length === 0) return null;
  const color = winners[0].color;
  const shared = winners.length > 1;
  const members = winners.flatMap((w) => w.members);
  return (
    <section
      aria-label="Winner"
      className="flex flex-col gap-2 rounded-[20px] bg-hero p-4"
      // Team colors come from the teams table, so they are data, not tokens.
      style={{ boxShadow: `0 0 0 2px ${color}, 0 0 24px color-mix(in srgb, ${color} 35%, transparent)` }}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-highlight">{shared ? 'Co-champions' : 'Crawl champions'}</p>
        <span aria-hidden="true" className="text-[40px] leading-[0.8] text-highlight">
          ♛
        </span>
      </div>
      <h2 className="text-[44px] leading-[0.95] font-black font-stretch-condensed uppercase">
        {winners.map((w, i) => (
          <span key={w.id}>
            {i > 0 && <span className="text-hero-muted"> & </span>}
            <span style={{ color: w.color }}>{shared ? short(w.name) : w.name}</span>
          </span>
        ))}
      </h2>
      <p className="flex items-baseline gap-2">
        <span className="font-mono text-[28px] font-extrabold">{winners[0].total}</span>
        <span className="text-[13px] text-hero-muted">
          points{shared ? ' each' : ''}
          {margin !== null && margin > 0 && ` · won by ${margin}`}
        </span>
      </p>
      {members.length > 0 && (
        <ul aria-label="Winning team" className="flex flex-wrap gap-1.5">
          {members.map((m) => (
            <li key={m} className="rounded-full px-2.5 py-1.5 text-[13px] text-text" style={{ backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}>
              {m}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// The top three as steps: 2nd, 1st, 3rd from left to right. Every team is in the cards below.
function Podium({ standings, myTeamId }: { standings: Standing[]; myTeamId: string | null }) {
  const rows = raceRows(standings).slice(0, 3);
  const order = rows.length === 3 ? [rows[1], rows[0], rows[2]] : [rows[1], rows[0]];
  const heights = [96, 72, 60]; // By place, so tied teams stand on the same step.
  return (
    <section aria-labelledby="final-standings" className="flex flex-col gap-3 rounded-xl bg-card px-4 py-3.5">
      <h2 id="final-standings" className={LABEL}>
        Final standings
      </h2>
      <ol className="flex items-end gap-2.5">
        {order.map((row) => {
          const mine = row.id === myTeamId;
          return (
            <li key={row.id} aria-label={`${ordinal(row.place)}: ${row.name}, ${row.total} points${mine ? ', your team' : ''}`} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span aria-hidden="true" className={`font-mono text-lg font-extrabold ${row.place === 1 ? 'text-highlight' : 'text-text'}`}>
                {row.total}
              </span>
              <span
                aria-hidden="true"
                className="flex w-full justify-center rounded-t-[12px] rounded-b-[4px] pt-1.5 text-sm font-extrabold text-on-highlight"
                style={{ height: heights[row.place - 1] ?? 48, backgroundColor: row.color }}
              >
                {ordinal(row.place)}
              </span>
              <span aria-hidden="true" className={`max-w-full truncate text-[13px] ${mine ? 'font-bold' : ''}`}>
                {short(row.name)}
                {mine && <span className="text-highlight"> · You</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// Running totals after each stop, one line per team. Drawn in a fixed box that scales with the
// card, so the labels stay readable at 375 points.
function RaceChart({ race, stops }: { race: Race; stops: StopView[] }) {
  const W = 330;
  const H = 120;
  const top = 10;
  const bottom = 98;
  const left = 14;
  const right = W - 14;
  const values = race.series.flatMap((s) => s.points);
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const x = (i: number) => left + (i * (right - left)) / Math.max(1, race.labels.length - 1);
  const y = (v: number) => bottom - ((v - min) / (max - min)) * (bottom - top);
  const winner = race.leadFrom === null ? undefined : race.series[0];
  const caption =
    winner === undefined
      ? null
      : race.leadFrom === 0
        ? `${short(winner.name)} led from the start.`
        : `${short(winner.name)} took the lead for good at ${stops[race.leadFrom! - 1].name}.`;
  const changes = `${race.leadChanges} lead ${race.leadChanges === 1 ? 'change' : 'changes'}.`;
  // Back to front, so the leader's line is drawn on top.
  const lines = [...race.series].reverse();

  return (
    <section aria-labelledby="the-race" className="flex flex-col gap-2 rounded-xl bg-card px-4 py-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="the-race" className={LABEL}>
          The race
        </h2>
        <p className="text-[11px] text-muted">Points after each stop</p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Points after each stop. ${changes} ${caption ?? ''}`}>
        <line x1={left} y1={y(0)} x2={right} y2={y(0)} className="stroke-line" />
        {lines.map((s) => (
          <polyline
            key={s.id}
            fill="none"
            stroke={s.color}
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={s.points.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
          />
        ))}
        {race.series.map((s) => (
          <circle key={s.id} cx={x(s.points.length - 1)} cy={y(s.points.at(-1) ?? 0)} r={4} fill={s.color} />
        ))}
        {race.labels.map((label, i) => (
          <text
            key={i}
            x={x(i)}
            y={H - 4}
            textAnchor={i === 0 ? 'start' : i === race.labels.length - 1 ? 'end' : 'middle'}
            className="fill-muted text-[11px]"
          >
            {label}
          </text>
        ))}
      </svg>
      <p className="text-xs text-body">
        {changes}
        {caption && ` ${caption}`}
      </p>
    </section>
  );
}

function Numbers({ numbers }: { numbers: { points: number; challenges: number; drinkRounds: number; games: number } }) {
  const tiles = [
    [numbers.points, 'points scored'],
    [numbers.challenges, 'challenges played'],
    [numbers.drinkRounds, 'drink rounds done'],
    [numbers.games, 'head-to-head games'],
  ] as const;
  return (
    <section aria-labelledby="in-numbers" className="flex flex-col gap-3 rounded-xl bg-card px-4 py-3.5">
      <h2 id="in-numbers" className={LABEL}>
        The night in numbers
      </h2>
      <ul className="grid grid-cols-2 gap-2">
        {tiles.map(([value, label]) => (
          <li key={label} className="flex flex-col gap-0.5 rounded-[12px] bg-bg px-3 py-2.5">
            <span className="font-mono text-[26px] leading-tight font-extrabold">{value}</span>
            <span className="text-xs text-muted">{label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const AWARD_ICONS: Record<Award['id'], string> = {
  kings: '♛',
  'best-stop': '↯',
  comeback: '↗',
  thirstiest: '◍',
  bounties: '◎',
};

function Awards({ awards }: { awards: Award[] }) {
  return (
    <section aria-labelledby="awards" className="flex flex-col rounded-xl bg-card px-4 pt-3.5 pb-1">
      <h2 id="awards" className={LABEL}>
        Awards
      </h2>
      <ul>
        {awards.map((a) => (
          <li key={a.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-line text-base text-highlight">
              {AWARD_ICONS[a.id]}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="text-[15px] font-bold text-text">{a.title}</p>
              <p className="text-xs text-muted">{a.detail}</p>
            </div>
            <ul aria-label="Won by" className="flex shrink-0 flex-col items-end gap-1">
              {a.teams.map((t) => (
                <li key={t.id} className="flex items-center gap-1.5 text-[13px] text-body">
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: t.color }} />
                  {short(t.name)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

// The same colors as the points pills on the live tab.
const KIND_STYLE: Record<KindTotal['kind'], { label: string; bar: string; text: string }> = {
  placement: { label: 'Team vs team', bar: 'bg-link', text: 'text-link' },
  open: { label: 'Open', bar: 'bg-highlight', text: 'text-highlight' },
  bounty: { label: 'Bounties', bar: 'bg-live', text: 'text-live' },
  bingo: { label: 'Bingo', bar: 'bg-muted', text: 'text-muted' },
  bonus: { label: 'Bonus', bar: 'bg-body', text: 'text-body' },
};

const TAG_TONE = (tag: string) => (tag === 'Bounty' ? 'bg-live/15 text-live' : 'bg-link/15 text-link');
const signed = (n: number) => `${n >= 0 ? '+' : ''}${n}`;

// One card per team, folded, except the guest's own. Opened: who is on it, points by kind, then
// every point by stop.
function TeamCard({ team, mine }: { team: TeamRecap; mine: boolean }) {
  const positive = team.kinds.filter((k) => k.points > 0);
  return (
    <details
      open={mine}
      aria-label={`${team.name}: ${ordinal(team.place)}, ${team.total} points${mine ? ', your team' : ''}`}
      className={`group rounded-xl bg-card px-4 [&_summary::-webkit-details-marker]:hidden ${mine ? 'shadow-[0_0_0_2px_var(--color-highlight)]' : ''}`}
    >
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-2.5">
        <span className={`w-8 shrink-0 font-mono text-sm font-extrabold ${team.place === 1 ? 'text-highlight' : 'text-muted'}`}>{ordinal(team.place)}</span>
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: team.color }} />
        <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-text">
          {team.name}
          {mine && <span className="text-xs text-highlight"> · You</span>}
        </span>
        <span className="font-mono text-lg font-extrabold text-text">{team.total}</span>
        <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-180">
          ⌄
        </span>
      </summary>
      <div className="flex flex-col gap-2.5 pb-3.5">
        {team.members.length > 0 && <p className="text-xs leading-snug text-body">{team.members.join(', ')}</p>}
        {positive.length > 0 && (
          <div aria-hidden="true" className="flex h-2 gap-0.5 overflow-hidden rounded-full">
            {positive.map((k) => (
              <span key={k.kind} className={KIND_STYLE[k.kind].bar} style={{ flexGrow: k.points }} />
            ))}
          </div>
        )}
        {team.kinds.length > 0 && (
          <ul aria-label="Points by kind" className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-body">
            {team.kinds.map((k) => (
              <li key={k.kind}>
                <span aria-hidden="true" className={KIND_STYLE[k.kind].text}>
                  ■{' '}
                </span>
                {KIND_STYLE[k.kind].label} {k.points}
              </li>
            ))}
          </ul>
        )}
        {team.groups.length === 0 ? (
          <p className="text-sm text-muted">No points.</p>
        ) : (
          <div className="flex flex-col border-t border-line pt-1">
            {team.groups.map((g) => (
              <section key={g.id} aria-label={g.title}>
                <h3 className="flex justify-between gap-3 pt-2.5 pb-0.5 text-sm font-bold text-text">
                  <span>{g.title}</span>
                  <span className="font-mono">{signed(g.points)}</span>
                </h3>
                <ul>
                  {g.lines.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-3 py-1 text-[13px] text-body">
                      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
                        {l.title}
                        {l.count && <span className="text-muted">· {l.count}</span>}
                        {l.tag && <span className={`rounded-full px-1.5 py-px font-mono text-[11px] font-bold ${TAG_TONE(l.tag)}`}>{l.tag}</span>}
                      </span>
                      <span className={`shrink-0 font-mono font-bold ${l.points < 0 ? 'text-live' : 'text-highlight'}`}>{signed(l.points)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}
