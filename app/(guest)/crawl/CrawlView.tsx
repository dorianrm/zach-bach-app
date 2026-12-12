'use client';

import { Banner } from '@/components/Banner';
import { DayHeading } from '@/components/DayHeading';
import { SoonCard } from '@/components/SoonCard';
import type { Category } from '@/content/crawl';
import type { ChallengeView, CrawlState, StopView } from '@/lib/crawl';
import { mapUrl } from '@/lib/itinerary';
import { useNow } from '@/lib/now';
import { usePolled } from '@/lib/poll';
import { challengeStatus, feed, raceRows, type ChallengeStatus, type FeedLine, type RaceRow } from '@/lib/race';
import type { Standing } from '@/lib/scores';
import { ago } from '@/lib/time';

type Props = { initial: CrawlState; myTeamId: string | null; rules: string[]; teaser: string };

// The feed shows this many awards. The rest are one tap away.
const FEED_SIZE = 5;

export function CrawlView({ initial, myTeamId, rules, teaser }: Props) {
  const state = usePolled('/api/state', initial);

  if (!state.teamsRevealed) {
    return (
      <>
        <Title />
        {/* A hint of the night for guests who look early. Teams, stops and rules come with the reveal. */}
        <SoonCard title="Teams are revealed after Friday dinner." hint={teaser} />
        {/* No rules before the reveal either, like Bingo before it opens. They show with the teams. */}
      </>
    );
  }

  const current = state.stops.at(-1);
  const past = state.stops.slice(0, -1).reverse();
  const winner = state.crawlFinal ? state.standings[0] : undefined;
  const revealed = state.stops.length;
  let progress = `${state.totalStops} stops`;
  if (state.crawlFinal) progress = 'Final';
  else if (revealed > 0) progress = `Stop ${revealed} / ${state.totalStops}`;

  return (
    <>
      <section className="flex flex-col gap-5">
        <Title progress={progress} />
        {state.totalStops > 0 && <Route revealed={revealed} total={state.totalStops} final={state.crawlFinal} />}
      </section>

      {winner && (
        <Banner>
          Final: {winner.name} wins with {winner.total} points!
        </Banner>
      )}

      <Podium rows={raceRows(state.standings)} myTeamId={myTeamId} />

      <section className="flex flex-col gap-3">
        <DayHeading>At this stop</DayHeading>
        {current ? (
          <>
            <StopTitle stop={current} />
            <Challenges challenges={current.challenges} standings={state.standings} myTeamId={myTeamId} final={state.crawlFinal} />
          </>
        ) : (
          <p className="rounded-xl bg-card p-[18px] text-[15px] text-body">First stop revealed soon.</p>
        )}
      </section>

      {state.anytime.length > 0 && (
        <Challenges challenges={state.anytime} standings={state.standings} myTeamId={myTeamId} final={state.crawlFinal} />
      )}

      <Feed lines={feed(state.standings)} final={state.crawlFinal} />

      <Teams rows={state.standings} myTeamId={myTeamId} />

      {past.length > 0 && (
        <section className="flex flex-col gap-3">
          <DayHeading>Past stops</DayHeading>
          {past.map((s) => (
            <details key={s.id} className="rounded-xl bg-card p-[18px]">
              <summary className="cursor-pointer text-base font-semibold text-text">{s.name}</summary>
              <div className="flex flex-col gap-3 pt-3">
                <a href={mapUrl(s.address)} target="_blank" rel="noopener noreferrer" className="text-sm text-link">
                  {s.address}
                </a>
                <Challenges challenges={s.challenges} standings={state.standings} myTeamId={myTeamId} final={state.crawlFinal} />
              </div>
            </details>
          ))}
        </section>
      )}

      <Rules rules={rules} />
    </>
  );
}

function Title({ progress }: { progress?: string }) {
  return (
    // The stop count sits on the yellow line's row, so "Bar crawl" keeps one line on a 375-point phone.
    <div className="flex flex-col gap-0.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-highlight">Old Town PDX</p>
        {progress && <p className="font-mono text-xs whitespace-nowrap text-muted">{progress}</p>}
      </div>
      <h2 className="text-[52px] leading-[0.9] font-black font-stretch-condensed uppercase">Bar crawl</h2>
    </div>
  );
}

type StopStatus = 'done' | 'here' | 'upcoming';

const dot: Record<StopStatus, string> = {
  done: 'size-[26px] bg-highlight text-xs font-extrabold text-on-highlight',
  here: '-mt-0.5 size-[30px] bg-highlight text-[13px] font-black text-on-highlight shadow-[0_0_0_6px_color-mix(in_srgb,var(--color-highlight)_22%,transparent),0_0_18px_var(--color-highlight)]',
  upcoming: 'size-[26px] bg-bg text-xs font-bold text-muted shadow-[inset_0_0_0_2px_color-mix(in_srgb,var(--color-muted)_45%,transparent)]',
};

// Stops as dots on a line: done ones filled, the current one glowing, the rest hollow.
// Names of upcoming stops never reach the phone, so they show as "?".
function Route({ revealed, total, final }: { revealed: number; total: number; final: boolean }) {
  // After the final there is no current stop: every revealed stop is done.
  const status = (i: number): StopStatus => {
    if (i >= revealed) return 'upcoming';
    return i === revealed - 1 && !final ? 'here' : 'done';
  };
  const label = (i: number) => {
    const s = status(i);
    if (s === 'here') return 'Here';
    if (s === 'done') return `Stop ${i + 1}`;
    return i === total - 1 ? 'Final' : '?';
  };
  // The line runs from the middle of the first column to the middle of the last one.
  const inset = `${50 / total}%`;
  const fill = total > 1 ? Math.max(0, revealed - 1) / (total - 1) : 0;

  return (
    <div className="relative px-1.5">
      <div aria-hidden="true" className="absolute top-[11.5px] h-[3px] rounded-full bg-line" style={{ left: inset, right: inset }}>
        <div className="h-full origin-left rounded-full bg-highlight transition-transform duration-500" style={{ transform: `scaleX(${fill})` }} />
      </div>
      <ol aria-label="Route" className="relative grid justify-items-center" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}>
        {Array.from({ length: total }, (_, i) => {
          const s = status(i);
          return (
            <li key={i} aria-label={`Stop ${i + 1}: ${s === 'here' ? 'you are here' : s}`} className="flex flex-col items-center gap-1.5">
              <span aria-hidden="true" className={`flex items-center justify-center rounded-full ${dot[s]}`}>
                {s === 'done' ? '✓' : i + 1}
              </span>
              <span aria-hidden="true" className={`text-[11px] ${s === 'here' ? 'font-bold text-highlight' : 'text-muted'}`}>
                {label(i)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const ordinal = (place: number) => ['1st', '2nd', '3rd'][place - 1] ?? `${place}th`;

// Step heights by place, like the bingo podium: 1st is the tallest.
const STEP_HEIGHT = ['min-h-[124px]', 'min-h-24', 'min-h-20'];

// The standings as a podium, like Bingo's winners. With three teams, 1st stands in the middle,
// 2nd on the left and 3rd on the right. In the reading order 1st still comes first.
// Teams on the same total share a place.
function Podium({ rows, myTeamId }: { rows: RaceRow[]; myTeamId: string | null }) {
  const order = rows.length === 3 ? ['order-2', 'order-1', 'order-3'] : [];
  return (
    <section aria-label="Standings" className="mx-1.5">
      <ol className="grid items-end gap-2" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }}>
        {rows.map((row, i) => {
          const mine = row.id === myTeamId;
          let status: string | null = null;
          if (row.crown) status = row.tiedFirst ? 'Tied for 1st' : 'Leading';
          else if (row.behind > 0) status = `${row.behind} behind`;
          const sub = [mine ? 'You' : null, status].filter(Boolean).join(' · ');
          return (
            <li
              key={row.id}
              aria-label={`${row.name}: ${row.total} points${mine ? ', your team' : ''}`}
              className={`${order[i] ?? ''} ${STEP_HEIGHT[row.place - 1] ?? STEP_HEIGHT[2]} flex min-w-0 flex-col items-center justify-end gap-1 rounded-t-2xl rounded-b-lg px-1 pt-2.5 pb-2.5 ${
                row.crown
                  ? 'bg-card bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-highlight)_25%,transparent),color-mix(in_srgb,var(--color-highlight)_5%,transparent))] text-highlight shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-highlight)_50%,transparent)]'
                  : 'bg-card text-muted shadow-[0_0_0_1px_var(--color-line)]'
              } ${mine && !row.crown ? 'shadow-[0_0_0_2px_var(--color-highlight)]' : ''}`}
            >
              <span className={`${row.place === 1 ? 'text-[26px]' : 'text-[22px]'} leading-none font-black font-stretch-condensed`}>{ordinal(row.place)}</span>
              <span className="flex w-full items-center justify-center gap-1.5 text-center text-[15px] leading-tight font-bold text-text [overflow-wrap:anywhere]">
                {/* Team colors come from the teams table, so they are data, not tokens. */}
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                {row.name}
              </span>
              <span className={`font-mono font-bold ${row.place === 1 ? 'text-xl text-text' : 'text-base text-body'}`}>{row.total}</span>
              {sub && <span className={`text-center text-[11px] leading-tight ${mine ? 'text-highlight' : 'text-muted'}`}>{sub}</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// Who is on each team, in rows like Bingo's "Who is close". The guest's own team is first.
function Teams({ rows, myTeamId }: { rows: Standing[]; myTeamId: string | null }) {
  const sorted = [...rows].sort((a, b) => Number(b.id === myTeamId) - Number(a.id === myTeamId));
  return (
    <section className="flex flex-col rounded-xl bg-card px-4 pt-3.5 pb-1.5">
      <h2 className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Teams</h2>
      <ul aria-label="Teams">
        {sorted.map((t) => (
          <li key={t.id} aria-label={t.name} className="flex items-start gap-3 border-b border-line py-2.5 last:border-b-0">
            <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: t.color }} />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-[15px] font-semibold text-text">
                {t.name}
                {t.id === myTeamId && <span className="text-highlight"> · You</span>}
              </p>
              <p className="text-xs leading-snug text-body">{t.members.length > 0 ? t.members.join(', ') : 'No one yet'}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function StopTitle({ stop }: { stop: StopView }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-xl font-semibold text-text">{stop.name}</h3>
      <a href={mapUrl(stop.address)} target="_blank" rel="noopener noreferrer" className="self-start text-sm text-link">
        {stop.address}
      </a>
    </div>
  );
}

// Category cards in this order. All night is the anytime list.
const CATEGORIES: { id: Category; title: string }[] = [
  { id: 'bar_game', title: 'Bar games' },
  { id: 'drink', title: 'Drinks' },
  { id: 'walk', title: 'On the walk' },
  { id: 'all_night', title: 'All night' },
];

// The points pill on the left of each row: its color says how the challenge scores.
function pill(c: ChallengeView): { text: string; tone: string } {
  if (c.kind === 'placement') return { text: '3·2·1', tone: 'bg-link/15 text-link' };
  if (c.kind === 'first') return { text: `1st +${c.points}`, tone: 'bg-live/15 text-live' };
  if (c.kind === 'per_member') return { text: '+1 ea', tone: 'bg-highlight/15 text-highlight' };
  return { text: `+${c.points}`, tone: 'bg-highlight/15 text-highlight' };
}

// One card per category, rows like Bingo's "Who is close": the points pill, the title and its
// rules line, then what the guest's team has on the right.
function Challenges({
  challenges,
  standings,
  myTeamId,
  final,
}: {
  challenges: ChallengeView[];
  standings: Standing[];
  myTeamId: string | null;
  final: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      {CATEGORIES.map(({ id, title }) => {
        const rows = challenges.filter((c) => c.category === id);
        if (rows.length === 0) return null;
        return (
          <section key={id} className="flex flex-col rounded-xl bg-card px-4 pt-3.5 pb-1.5">
            <h3 className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">{title}</h3>
            <ul aria-label={title}>
              {rows.map((c) => {
                const p = pill(c);
                return (
                  <li key={c.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
                    <span className={`w-12 shrink-0 rounded-full py-0.5 text-center font-mono text-[11px] font-bold ${p.tone}`}>{p.text}</span>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <p className="text-[15px] leading-tight text-text">{c.title}</p>
                      {c.details && <p className="text-xs leading-snug text-muted">{c.details}</p>}
                    </div>
                    <Status status={challengeStatus(standings, c, myTeamId, final)} />
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Status({ status }: { status: ChallengeStatus }) {
  const base = 'shrink-0 text-right font-mono text-xs font-bold';
  if (status.kind === 'open') return <span className={`${base} text-muted`}>Open</span>;
  if (status.kind === 'closed') return <span className={`${base} text-muted`}>Closed</span>;
  if (status.kind === 'mine') return <span className={`${base} text-highlight`}>{status.text === 'You' ? '✓ You' : status.text}</span>;
  return (
    <span className={`${base} flex max-w-28 flex-wrap justify-end gap-x-1.5 text-body`}>
      {status.prefix && <span>{status.prefix} </span>}
      {status.teams.map((t) => (
        <span key={t.name} className="inline-flex items-center gap-1">
          <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: t.color }} />
          {t.name}
        </span>
      ))}
    </span>
  );
}

// The newest awards across every team. Undone awards are already left out.
function Feed({ lines, final }: { lines: FeedLine[]; final: boolean }) {
  const now = useNow();
  const shown = lines.slice(0, FEED_SIZE);
  const rest = lines.slice(FEED_SIZE);
  const row = (l: FeedLine) => (
    <li key={l.id} className="flex items-center gap-2.5 py-2.5">
      <span className="w-8 shrink-0 font-mono text-[13px] font-bold text-highlight">
        {l.points >= 0 ? '+' : ''}
        {l.points}
      </span>
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: l.color }} />
      <span className="min-w-0 flex-1 text-sm text-body">
        {l.team} · {l.label}
      </span>
      {/* The server has no phone clock, so it shows the Pacific time until the page wakes up. */}
      <span className="shrink-0 text-xs text-muted">{now === null ? l.time : ago(now, l.at)}</span>
    </li>
  );

  return (
    <section className="rounded-xl bg-card px-4 pt-3.5 pb-1.5">
      <h2 className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
        {!final && (
          <span aria-hidden="true" className="size-[7px] animate-blink rounded-full bg-live shadow-[0_0_8px_var(--color-live)]" />
        )}
        {final ? 'Points' : 'Live'}
      </h2>
      {lines.length === 0 ? (
        <p className="py-2.5 text-sm text-muted">No points yet.</p>
      ) : (
        <>
          <ul aria-label="Live feed" className="flex flex-col divide-y divide-line">
            {shown.map(row)}
          </ul>
          {rest.length > 0 && (
            <details className="border-t border-line">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-link">
                Show all ({lines.length})
              </summary>
              <ul aria-label="Earlier points" className="flex flex-col divide-y divide-line">
                {rest.map(row)}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}

function Rules({ rules }: { rules: string[] }) {
  return (
    <section className="flex flex-col gap-3">
      <DayHeading>Rules</DayHeading>
      <ul className="flex list-disc flex-col gap-1.5 rounded-xl bg-card p-[18px] pl-9 text-[15px] text-body">
        {rules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </section>
  );
}
