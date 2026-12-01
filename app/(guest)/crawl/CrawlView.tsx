'use client';

import { Banner } from '@/components/Banner';
import { DayHeading } from '@/components/DayHeading';
import type { ChallengeView, CrawlState, StopView } from '@/lib/crawl';
import { mapUrl } from '@/lib/itinerary';
import { useNow } from '@/lib/now';
import { usePolled } from '@/lib/poll';
import { feed, raceRows, winners, type FeedLine, type RaceRow } from '@/lib/race';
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
        {/* A hint of the night for guests who look early. Squads, stops and rules come with the reveal. */}
        <p className="text-[15px] text-body">{teaser}</p>
        <section className="flex flex-col gap-3">
          <DayHeading>Squads</DayHeading>
          <p className="rounded-xl bg-card p-[18px] text-[15px] text-body">Teams revealed soon.</p>
        </section>
        {/* No rules before the reveal either, like Bingo before it opens. They show with the squads. */}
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

      <section aria-label="Standings">
        <ol className="flex flex-col gap-2.5">
          {raceRows(state.standings).map((row) => (
            <RaceCard key={row.id} row={row} mine={row.id === myTeamId} />
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-3">
        <DayHeading>At this stop</DayHeading>
        {current ? (
          <>
            <StopTitle stop={current} />
            <Challenges label="Challenges at this stop" challenges={current.challenges} standings={state.standings} final={state.crawlFinal} />
          </>
        ) : (
          <p className="rounded-xl bg-card p-[18px] text-[15px] text-body">First stop revealed soon.</p>
        )}
      </section>

      {state.anytime.length > 0 && (
        <section className="flex flex-col gap-3">
          <DayHeading>Anytime</DayHeading>
          <Challenges label="Anytime challenges" challenges={state.anytime} standings={state.standings} final={state.crawlFinal} />
        </section>
      )}

      <Feed lines={feed(state.standings)} final={state.crawlFinal} />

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
                <Challenges label={`${s.name} challenges`} challenges={s.challenges} standings={state.standings} final={state.crawlFinal} />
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
    <div className="flex items-end justify-between gap-3">
      <div className="flex flex-col gap-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-highlight">Bar crawl</p>
        <h2 className="text-[52px] leading-[0.9] font-black font-stretch-condensed uppercase">The race</h2>
      </div>
      {progress && <p className="pb-1.5 font-mono text-xs text-muted">{progress}</p>}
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

// One squad in the race: place, name, total, and a bar in its color against the leader.
function RaceCard({ row, mine }: { row: RaceRow; mine: boolean }) {
  let status: string | null = null;
  if (row.crown) status = row.tiedFirst ? 'Tied for 1st' : 'Leading';
  else if (row.behind > 0) status = `${row.behind} behind`;
  const sub = [mine ? 'You' : null, status, row.members.length > 0 ? row.members.join(', ') : 'No one yet'].filter(Boolean).join(' · ');
  const big = row.crown ? 'text-[40px]' : 'text-[34px]';

  return (
    <li
      aria-label={`${row.name}: ${row.total} points${mine ? ', your squad' : ''}`}
      className={`grid grid-cols-[34px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 rounded-xl bg-card ${
        mine ? 'border-2 border-highlight p-3.5' : 'p-4'
      }`}
      // Team colors come from the teams table, so they are data, not tokens.
      style={
        row.crown
          ? { backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${row.color} 28%, transparent), transparent)` }
          : undefined
      }
    >
      <span className={`${big} leading-[0.9] font-black font-stretch-condensed ${row.place === 1 ? 'text-highlight' : 'text-muted'}`}>
        {row.place}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="flex items-center gap-1.5 text-[17px] font-bold text-text">
          {row.crown && (
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px] shrink-0 fill-highlight">
              <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" />
            </svg>
          )}
          <span className="truncate">{row.name}</span>
        </p>
        <p className={`text-xs leading-snug ${mine ? 'text-body' : 'text-muted'}`}>{sub}</p>
      </div>
      <span className={`${big} leading-[0.9] font-black font-stretch-condensed ${row.crown ? 'text-text' : 'text-body'}`}>{row.total}</span>
      <div aria-hidden="true" className={`col-span-full overflow-hidden rounded-full bg-text/10 ${row.crown ? 'h-2.5' : 'h-2'}`}>
        <div
          className="h-full origin-left rounded-full transition-transform duration-500"
          style={{
            backgroundColor: row.color,
            transform: `scaleX(${row.bar / 100})`,
            boxShadow: row.crown ? `0 0 14px ${row.color}` : undefined,
          }}
        />
      </div>
    </li>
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

// Challenge cards with a point badge, and who took each one so far. After the final, one
// nobody took says Closed, because points are locked.
function Challenges({
  label,
  challenges,
  standings,
  final,
}: {
  label: string;
  challenges: ChallengeView[];
  standings: Standing[];
  final: boolean;
}) {
  return (
    <ul aria-label={label} className="grid grid-cols-2 gap-2.5">
      {challenges.map((c) => {
        const placement = c.kind === 'placement';
        const won = winners(standings, c.id, c.kind);
        return (
          <li key={c.id} className="flex flex-col gap-2 rounded-xl bg-card p-3.5">
            <span
              className={`self-start rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                placement ? 'bg-link/15 text-link' : 'bg-highlight/15 text-highlight'
              }`}
            >
              {placement ? '3 · 2 · 1' : `+${c.points}`}
            </span>
            <p className="text-[15px] leading-tight font-semibold text-text">{c.title}</p>
            {won.length > 0 ? (
              <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-body">
                {placement ? '1st:' : 'Won by'}
                {won.map((w, i) => (
                  <span key={w.name} className="inline-flex items-center gap-1">
                    <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: w.color }} />
                    {w.name}
                    {i < won.length - 1 ? ',' : ''}
                  </span>
                ))}
              </p>
            ) : (
              <p className="text-xs text-muted">{final ? 'Closed' : 'Open'}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// The newest awards across every squad. Undone awards are already left out.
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
