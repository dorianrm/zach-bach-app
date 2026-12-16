'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import { PageTitle } from '@/components/PageTitle';
import { PinIcon } from '@/components/PinIcon';
import { SoonCard } from '@/components/SoonCard';
import type { PointsRule, Rules } from '@/content/crawl';
import type { ChallengeView, CrawlState, StopView } from '@/lib/crawl';
import { mapUrl } from '@/lib/itinerary';
import { ordinal } from '@/lib/ordinal';
import type { OrganizerPage } from '@/lib/organizer';
import { useNow } from '@/lib/now';
import { usePolled } from '@/lib/poll';
import { feed, maxPoints, pointsFor, raceRows, scorers, ticker, type FeedLine, type RaceRow, type Ticker } from '@/lib/race';
import type { Standing } from '@/lib/scores';
import { ago } from '@/lib/time';
import { Recap } from './Recap';

type Props = {
  initial: CrawlState;
  // The guest's own name. Their team is looked up in each poll's rosters, so a move on Crawl
  // admin reaches this phone with the next poll, not only after a reload.
  myName: string;
  rules: Rules;
  teaser: string;
  hours: string | null;
  admin?: OrganizerPage; // The organizer's shortcut to Crawl admin, beside the title.
};

// The feed shows this many awards. The rest are one tap away.
const FEED_SIZE = 3;

export function CrawlView({ initial, myName, rules, teaser, hours, admin }: Props) {
  const state = usePolled('/api/state', initial);

  if (!state.teamsRevealed) {
    return (
      <>
        <CrawlTitle admin={admin} />
        {/* A hint of the night for guests who look early. Teams, stops and rules come with the reveal. */}
        <SoonCard title="Teams are revealed after Friday dinner." hint={teaser} />
      </>
    );
  }

  // Names are unique (content/guests.ts). A guest with no team is in no roster.
  const myTeamId = state.standings.find((t) => t.members.includes(myName))?.id ?? null;
  const final = state.crawlFinal;
  const mine = state.standings.find((t) => t.id === myTeamId);
  const others = state.standings.filter((t) => t.id !== myTeamId);
  const standings = <Standings rows={raceRows(state.standings)} myTeamId={myTeamId} ticker={ticker(state.standings)} />;

  // Right after dinner, before Stop 1: who is on your team and how the night works.
  if (state.stops.length === 0 && !final) {
    return (
      <>
        <CrawlTitle progress={hours ?? undefined} admin={admin} />
        {mine && <YourTeam team={mine} />}
        <HowItWorks rules={rules} />
        {standings}
        <Teams rows={others} myTeamId={null} title={mine ? 'Other teams' : 'Teams'} />
      </>
    );
  }

  // After Locked: the recap, then every point, newest first.
  if (final) {
    const n = state.stops.length;
    return (
      <>
        <CrawlTitle progress={`Final · ${n} ${n === 1 ? 'stop' : 'stops'}`} admin={admin} />
        <Recap standings={state.standings} stops={state.stops} anytime={state.anytime} myTeamId={myTeamId} />
        <Feed lines={feed(state.standings)} final />
      </>
    );
  }

  const current = state.stops.at(-1);
  const past = state.stops.slice(0, -1);
  const ctx: Ctx = { standings: state.standings, mine };

  return (
    <>
      <section className="flex flex-col gap-3.5">
        <CrawlTitle progress={`Stop ${state.stops.length}`} admin={admin} />
        <Route stops={state.stops} />
        <ScoreStrip rows={state.standings} myTeamId={myTeamId} />
      </section>

      {/* The stop comes first: at every bar the question is "what do we do here". One block per
          stop: tighter gaps inside, the page's gap around it, so the challenges read as part of it. */}
      {current && (
        <section aria-label={`Stop ${state.stops.length}`} className="flex flex-col gap-3">
          <CurrentStop stop={current} number={state.stops.length} />
          <TeamVsTeam challenges={current.challenges.filter((c) => c.kind === 'placement')} ctx={ctx} />
          <OpenPoints challenges={current.challenges.filter((c) => c.kind !== 'placement')} ctx={ctx} />
        </section>
      )}

      {/* Also something to score now, so it sits with the stop. The strip above covers the race. */}
      {state.anytime.length > 0 && <Bounties challenges={state.anytime} ctx={ctx} />}

      {standings}

      {/* The latest 3 awards, the rest folded under "Show all". */}
      <Feed lines={feed(state.standings)} final={false} />


      {/* Reference, folded away: who is on which team, what happened earlier, the rules. */}
      <div className="flex flex-col rounded-xl bg-card px-4">
        <Fold title="Teams" meta={<TeamDots rows={state.standings} />}>
          <TeamList rows={state.standings} myTeamId={myTeamId} />
        </Fold>
        {past.length > 0 && (
          <Fold title="Past stops" meta={pastMeta(past, mine)}>
            <PastStops stops={past} ctx={ctx} />
          </Fold>
        )}
        <Fold title="How tonight works">
          <div className="pt-1 pb-4">
            <RuleList rules={rules} />
          </div>
        </Fold>
      </div>
    </>
  );
}

// What every challenge row needs: the scores and the guest's own team (none for a guest with
// no team).
type Ctx = { standings: Standing[]; mine: Standing | undefined };

// Also the loading state on page.tsx, so the title never pops in.
export function CrawlTitle({ progress, admin }: { progress?: string; admin?: OrganizerPage }) {
  return (
    // The stop count sits on the yellow line's row, so "Bar crawl" keeps one line on a 375-point phone.
    <PageTitle
      eyebrow="Old Town PDX"
      title="Bar crawl"
      aside={progress && <p className="font-mono text-xs whitespace-nowrap text-muted">{progress}</p>}
      admin={admin}
    />
  );
}

type StopStatus = 'done' | 'here' | 'next';

const dot: Record<StopStatus, string> = {
  done: 'size-[26px] bg-highlight text-xs font-extrabold text-on-highlight',
  here: '-mt-0.5 size-[30px] bg-highlight text-[13px] font-black text-on-highlight shadow-[0_0_0_6px_color-mix(in_srgb,var(--color-highlight)_22%,transparent),0_0_18px_var(--color-highlight)]',
  next: 'size-[26px] bg-bg text-xs font-bold text-muted shadow-[inset_0_0_0_2px_color-mix(in_srgb,var(--color-muted)_45%,transparent)]',
};

// Revealed stops as dots on a line: done ones filled with their name, the current one
// glowing, then one hollow "?" for the next. How many stops are left never reaches the phone,
// so the route ends at "Next". After Locked the recap shows instead.
function Route({ stops }: { stops: StopView[] }) {
  const points: { key: string; status: StopStatus; label: string; aria: string }[] = stops.map((s, i) => {
    const here = i === stops.length - 1;
    return {
      key: s.id,
      status: here ? 'here' : 'done',
      label: here ? 'Here' : s.name,
      aria: `Stop ${i + 1}: ${here ? 'you are here' : 'done'}`,
    };
  });
  points.push({ key: 'next', status: 'next', label: 'Next', aria: 'Next stop: not revealed yet' });

  return (
    <ol aria-label="Route" className="grid justify-items-center" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
      {points.map((p, i) => {
        const after = points[i + 1];
        return (
          <li key={p.key} aria-label={p.aria} className="relative flex w-full min-w-0 flex-col items-center gap-1.5">
            {/* The line to the next dot: solid to a revealed stop, dashed to the unknown one. */}
            {after && (
              <span
                aria-hidden="true"
                className={`absolute top-[11.5px] left-1/2 w-full ${after.status === 'next' ? 'border-t-[3px] border-dashed border-line' : 'h-[3px] rounded-full bg-highlight'}`}
              />
            )}
            <span aria-hidden="true" className={`relative flex items-center justify-center rounded-full ${dot[p.status]}`}>
              {p.status === 'done' ? '✓' : p.status === 'here' ? i + 1 : '?'}
            </span>
            <span aria-hidden="true" className={`max-w-full truncate px-1 text-[11px] ${p.status === 'here' ? 'font-bold text-highlight' : 'text-muted'}`}>
              {p.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// Card titles, quiet like Bingo's.
const LABEL = 'text-[11px] font-semibold uppercase tracking-[0.14em] text-muted';

// "Orange Team" fits the bar row as "Orange".
const short = (name: string) => name.replace(/ Team$/, '');

// The guest's own team, big, in its color: the first thing they look for after dinner.
function YourTeam({ team }: { team: Standing }) {
  // Team colors come from the teams table, so they are data, not tokens.
  const tint = `color-mix(in srgb, ${team.color} 15%, transparent)`;
  return (
    <section
      aria-label="Your team"
      className="flex flex-col gap-2.5 rounded-[20px] bg-hero p-4"
      style={{ boxShadow: `0 0 0 2px ${team.color}, 0 0 24px color-mix(in srgb, ${team.color} 35%, transparent)` }}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-highlight">You are on</p>
      <h2 className="text-[44px] leading-[0.95] font-black font-stretch-condensed uppercase" style={{ color: team.color }}>
        {team.name}
      </h2>
      <ul aria-label="Your teammates" className="flex flex-wrap gap-1.5">
        {team.members.map((m) => (
          <li key={m} className="rounded-full px-2.5 py-1.5 text-[13px] text-text" style={{ backgroundColor: tint }}>
            {m}
          </li>
        ))}
      </ul>
    </section>
  );
}

// The points pills next to a rule, the same ones the challenge rows use.
const RULE_PILLS: Record<PointsRule['kind'], { text: string; tone: string }[]> = {
  placement: [{ text: '3·2·1', tone: 'bg-link/15 text-link' }],
  open: [
    { text: '+1', tone: 'bg-highlight/15 text-highlight' },
    { text: '+2', tone: 'bg-highlight/15 text-highlight' },
  ],
  bounty: [
    { text: '1st +3', tone: 'bg-live/15 text-live' },
    { text: '+1 to +3', tone: 'bg-highlight/15 text-highlight' },
  ],
};

// The card after dinner. Mid-crawl the same steps sit in a collapsed row at the bottom.
function HowItWorks({ rules }: { rules: Rules }) {
  return (
    <section aria-labelledby="how-it-works" className="flex flex-col gap-3.5 rounded-xl bg-card p-4">
      <h2 id="how-it-works" className={LABEL}>
        How tonight works
      </h2>
      <RuleList rules={rules} />
    </section>
  );
}

// Three parts split by a line: the crawl (icons), the kinds of points (a pills column, so the
// three line up) and the numbered steps after a team scores.
function RuleList({ rules }: { rules: Rules }) {
  const part = 'flex flex-col gap-3';
  const partTitle = 'text-xs font-bold text-body';
  return (
    <div className="flex flex-col gap-4 [&>section+section]:border-t [&>section+section]:border-line [&>section+section]:pt-4">
      <section aria-label="The crawl" className={part}>
        <h3 className={partTitle}>The crawl</h3>
        <ul className="flex flex-col gap-3.5">
          {rules.crawl.map((r) => (
            <li key={r.title} className="flex gap-3">
              <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-line text-highlight">
                <Icon name={r.icon} size={16} />
              </span>
              <RuleText title={r.title} text={r.text} />
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Points" className={part}>
        <h3 className={partTitle}>Points</h3>
        <ul className="flex flex-col gap-3.5">
          {rules.points.map((r) => (
            <li key={r.title} className="grid grid-cols-[72px_1fr] gap-x-3">
              <span className="flex flex-col items-start gap-1 pt-0.5">
                {RULE_PILLS[r.kind].map((p) => (
                  <span key={p.text} className={`self-start rounded-full px-1.5 py-px font-mono text-[11px] font-bold whitespace-nowrap ${p.tone}`}>
                    {p.text}
                  </span>
                ))}
              </span>
              <RuleText title={r.title} text={r.text} />
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="When you score" className={part}>
        <h3 className={partTitle}>When you score</h3>
        <ol className="flex flex-col gap-2.5">
          {rules.whenYouScore.map((step, i) => (
            <li key={step} className="flex gap-2.5">
              <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center rounded-full bg-line font-mono text-[11px] font-bold text-highlight">
                {i + 1}
              </span>
              <p className="text-xs leading-[1.4] text-body">{step}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function RuleText({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-[3px]">
      <p className="text-[15px] font-bold text-text">{title}</p>
      <p className="text-xs leading-[1.4] text-muted">{text}</p>
    </div>
  );
}

// Every team's total on one line under the route, so the race stays in view above the stop.
// The full Standings below say the same, so screen readers skip this line.
function ScoreStrip({ rows, myTeamId }: { rows: Standing[]; myTeamId: string | null }) {
  return (
    <div aria-hidden="true" className="flex items-center justify-between gap-2 rounded-xl bg-card px-4 py-2.5">
      {rows.map((t) => (
        <span
          key={t.id}
          className={`flex min-w-0 items-center gap-1.5 text-sm font-semibold text-text ${t.id === myTeamId ? '-mx-1.5 rounded-full px-1.5 shadow-[0_0_0_2px_var(--color-highlight)]' : ''}`}
        >
          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: t.color }} />
          <span className="truncate">{short(t.name)}</span>
          <span className="font-mono font-bold text-highlight">{t.total}</span>
        </span>
      ))}
    </div>
  );
}

// What happened last, next to the Standings title.
function TickerLine({ ticker }: { ticker: Ticker }) {
  if (ticker.kind === 'none') return <p className="text-xs text-muted">No points yet</p>;
  return (
    <p className="flex min-w-0 items-center gap-1.5 text-xs text-body">
      <span aria-hidden="true" className="size-[7px] shrink-0 rounded-full bg-live shadow-[0_0_8px_var(--color-live)]" />
      {ticker.kind === 'bingo' ? (
        'Bingo head starts'
      ) : (
        <span className="truncate">
          Latest:{' '}
          <span className="font-mono font-bold text-highlight">
            {ticker.line.points >= 0 ? '+' : ''}
            {ticker.line.points}
          </span>{' '}
          {short(ticker.line.team)} · {ticker.line.label}
        </span>
      )}
    </p>
  );
}

// One bar per team, highest first, each sized against the leader. The guest's own team is
// outlined. Teams on the same total in 1st all get the crown.
function Standings({ rows, myTeamId, ticker }: { rows: RaceRow[]; myTeamId: string | null; ticker: Ticker }) {
  return (
    <section aria-label="Standings" className="flex flex-col gap-3 rounded-xl bg-card px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className={`${LABEL} shrink-0`}>Standings</h2>
        <TickerLine ticker={ticker} />
      </div>
      <ol className="flex flex-col gap-2.5">
        {rows.map((row) => {
          const mine = row.id === myTeamId;
          return (
            <li
              key={row.id}
              aria-label={`${row.name}: ${row.total} points${mine ? ', your team' : ''}`}
              className={`flex items-center gap-2.5 ${mine ? '-mx-1.5 -my-1 rounded-[12px] px-1.5 py-1 shadow-[0_0_0_2px_var(--color-highlight)]' : ''}`}
            >
              <span className="flex w-[76px] shrink-0 items-baseline gap-1 text-sm font-bold text-text">
                <span className="truncate">{short(row.name)}</span>
                {row.crown && (
                  <span aria-hidden="true" className="text-[13px] text-highlight">
                    ♛
                  </span>
                )}
                {mine && <span className="text-[11px] text-highlight">You</span>}
              </span>
              {/* The fill slides in from the left. Only transform animates. */}
              <div aria-hidden="true" className="h-[18px] flex-1 overflow-hidden rounded-full bg-bg shadow-[inset_0_0_0_1px_var(--color-line)]">
                <div
                  className="h-full rounded-full transition-transform duration-500"
                  style={{
                    transform: `translateX(${row.bar - 100}%)`,
                    backgroundColor: row.color,
                    boxShadow: row.crown ? `0 0 12px color-mix(in srgb, ${row.color} 50%, transparent)` : undefined,
                  }}
                />
              </div>
              <span className="w-7 shrink-0 text-right font-mono text-lg font-bold text-text">{row.total}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// Who is on each team, in rows like Bingo's "Who is close". The guest's own team is first.
function Teams({ rows, myTeamId, title }: { rows: Standing[]; myTeamId: string | null; title: string }) {
  return (
    <section className="flex flex-col rounded-xl bg-card px-4 pt-3.5 pb-1.5">
      <h2 className={`mb-1 ${LABEL}`}>{title}</h2>
      <TeamList rows={rows} myTeamId={myTeamId} />
    </section>
  );
}

function TeamList({ rows, myTeamId }: { rows: Standing[]; myTeamId: string | null }) {
  const sorted = [...rows].sort((a, b) => Number(b.id === myTeamId) - Number(a.id === myTeamId));
  return (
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
  );
}

// The stop the group is at: its name, what it is about, the most points on offer and a map.
function CurrentStop({ stop, number }: { stop: StopView; number: number }) {
  return (
    <section
      aria-label="Current stop"
      className="flex flex-col gap-1.5 rounded-[20px] bg-hero px-4 py-3.5 shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-highlight)_50%,transparent),0_0_22px_color-mix(in_srgb,var(--color-highlight)_28%,transparent)]"
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-highlight">Now · Stop {number}</p>
        <p className="font-mono text-[11px] text-hero-muted">Up to {maxPoints(stop.challenges)} pts</p>
      </div>
      {/* The map button sits beside the name, so the card stays short. Its label is the address. */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 className="text-[30px] leading-none font-black font-stretch-condensed uppercase">{stop.name}</h2>
          {stop.note && <p className="text-[13px] leading-[1.35] text-hero-muted">{stop.note}</p>}
        </div>
        <a
          href={mapUrl(stop.address)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={stop.address}
          // Soft white like Plan's Directions button: yellow is for what matters now, not for taps.
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-hero-text/15 text-hero-text"
        >
          <PinIcon className="size-5" />
        </a>
      </div>
    </section>
  );
}

// A section title, quiet like the card labels. The points pills carry the color.
function SectionTitle({ id, title, hint }: { id: string; title: string; hint: string }) {
  return (
    <div className="-mb-1 flex items-baseline justify-between gap-3 pt-1.5">
      <h2 id={id} className={`shrink-0 whitespace-nowrap ${LABEL}`}>
        {title}
      </h2>
      <p className="min-w-0 truncate font-mono text-[11px] text-muted">{hint}</p>
    </div>
  );
}

// A placement's points as the place: 3 is 1st, 1 is 3rd. Other points show as "+N".
const place = (points: number) => (points >= 1 && points <= 3 ? ordinal(4 - points) : `+${points}`);

// Head-to-head games, one card each. Once Dorian places the teams, the card lists 1st to 3rd.
function TeamVsTeam({ challenges, ctx }: { challenges: ChallengeView[]; ctx: Ctx }) {
  if (challenges.length === 0) return null;
  return (
    <>
      <SectionTitle id="team-vs-team" title="Team vs team" hint="1st 3 · 2nd 2 · 3rd 1" />
      <ul aria-labelledby="team-vs-team" className="flex flex-col gap-3">
        {challenges.map((c) => {
          const placed = scorers(ctx.standings, c.id);
          return (
            <li key={c.id} className={`flex flex-col gap-2.5 rounded-xl bg-card px-4 py-3.5 ${placed.length > 0 ? 'opacity-90' : ''}`}>
              <div className="flex items-center gap-3.5">
                <span aria-hidden="true" className={`flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-line text-muted`}>
                  <Icon name="trophy" size={22} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                  <p className="text-base font-bold text-text">{c.title}</p>
                  {c.details && <p className="text-xs leading-[1.35] text-muted">{c.details}</p>}
                </div>
                {placed.length > 0 ? (
                  <ol aria-label="Places" className="flex shrink-0 flex-col items-end gap-[3px] font-mono text-xs font-bold">
                    {placed.map((p, i) => (
                      <li
                        key={p.id}
                        aria-label={`${place(p.points)} ${p.name}`}
                        className={`flex items-center gap-[5px] ${p.id === ctx.mine?.id ? 'text-highlight' : i === 0 ? 'text-text' : 'text-muted'}`}
                      >
                        <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: p.color }} />
                        {place(p.points)}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <span className="shrink-0 font-mono text-xs font-bold text-highlight">3·2·1</span>
                )}
              </div>
              {c.items && <Hunt id={c.id} items={c.items} color={ctx.mine?.color} />}
            </li>
          );
        })}
      </ul>
    </>
  );
}

// Ticks for a hunt, kept on this phone only (localStorage). Dorian scores what the team
// shows him, so the ticks never reach the server.
const huntKey = (id: string) => `crawl-hunt:${id}`;
const huntListeners = new Set<() => void>();

function subscribeHunt(onChange: () => void) {
  huntListeners.add(onChange);
  window.addEventListener('storage', onChange);
  return () => {
    huntListeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}

function readHunt(id: string): string {
  try {
    return localStorage.getItem(huntKey(id)) ?? '[]';
  } catch {
    return '[]';
  }
}

function parseHunt(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function Hunt({ id, items, color }: { id: string; items: string[]; color: string | undefined }) {
  // The server has no phone storage, so the first render shows no ticks.
  const raw = useSyncExternalStore(subscribeHunt, () => readHunt(id), () => '[]');
  const checked = parseHunt(raw).filter((item) => items.includes(item));
  const toggle = (item: string, on: boolean) => {
    const next = on ? [...checked, item] : checked.filter((c) => c !== item);
    try {
      localStorage.setItem(huntKey(id), JSON.stringify(next));
    } catch {
      // Storage is full or blocked: the tick just does not stick.
    }
    huntListeners.forEach((l) => l());
  };
  const accent = color ?? 'var(--color-highlight)';

  return (
    <>
      <div className="grid grid-cols-2 gap-x-2.5 border-t border-line pt-2.5">
        {items.map((item) => {
          const on = checked.includes(item);
          return (
            <label key={item} className={`flex min-h-8 items-center gap-2 text-xs ${on ? 'text-muted' : 'text-body'}`}>
              <input
                type="checkbox"
                checked={on}
                onChange={(e) => toggle(item, e.target.checked)}
                className="size-[18px] shrink-0"
                style={{ accentColor: accent }}
              />
              {item}
            </label>
          );
        })}
      </div>
      <p className="text-[11px] leading-[1.4] text-muted">
        <span className="font-mono font-bold" style={{ color: accent }}>
          {checked.length}/{items.length}
        </span>{' '}
        · Checks stay on your phone. Show Dorian your finds to score.
      </p>
    </>
  );
}

// Points any team can take while at the stop, in one list. The guest's own team sees what it
// already has: "Scored", or dots for a per-member challenge.
function OpenPoints({ challenges, ctx }: { challenges: ChallengeView[]; ctx: Ctx }) {
  if (challenges.length === 0) return null;
  return (
    <>
      <SectionTitle id="open-points" title="Open points here" hint="Any time at this stop" />
      <ul aria-labelledby="open-points" className="flex flex-col overflow-hidden rounded-xl bg-card px-4">
        {challenges.map((c) => (
          <OpenRow key={c.id} c={c} ctx={ctx} />
        ))}
      </ul>
    </>
  );
}

function OpenRow({ c, ctx }: { c: ChallengeView; ctx: Ctx }) {
  const has = pointsFor(ctx.mine, c.id);
  const color = ctx.mine?.color;
  const scored = c.kind !== 'per_member' && has > 0 && color !== undefined;
  const value = c.kind === 'per_member' ? '+1 ea' : `+${c.points}`;
  return (
    <li
      className="-mx-4 flex items-center gap-3 border-b border-line px-4 py-[11px] last:border-b-0"
      style={scored ? { backgroundColor: `color-mix(in srgb, ${color} 9%, transparent)` } : undefined}
    >
      {scored ? (
        <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full text-[13px] font-black text-on-highlight" style={{ backgroundColor: color }}>
          ✓
        </span>
      ) : (
        <span aria-hidden="true" className="mx-0.5 shrink-0 text-muted">
          <Icon name={iconFor(c)} size={20} />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-[15px] font-semibold text-text">{c.title}</p>
        {c.details && <p className="text-xs leading-[1.35] text-muted">{c.details}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="font-mono text-[13px] font-bold text-highlight" style={scored ? { color } : undefined}>
          {value}
        </span>
        {scored && (
          <span className="text-[11px] font-bold" style={{ color }}>
            Scored
          </span>
        )}
        {c.kind === 'per_member' && c.max !== null && color && <Pips has={has} max={c.max} color={color} />}
      </div>
    </li>
  );
}

// "1/3" for a per-member challenge: one dot per member up to the cap, filled in the team color.
function Pips({ has, max, color }: { has: number; max: number; color: string }) {
  return (
    <span className="flex items-center gap-1.5" aria-label={`${has} of ${max} scored`}>
      <span aria-hidden="true" className="flex gap-[3px]">
        {Array.from({ length: max }, (_, i) => (
          <span key={i} className="h-1.5 w-2.5 rounded-[3px] bg-line" style={i < has ? { backgroundColor: color } : undefined} />
        ))}
      </span>
      <span aria-hidden="true" className={`font-mono text-[11px] font-bold ${has > 0 ? '' : 'text-muted'}`} style={has > 0 ? { color } : undefined}>
        {has}/{max}
      </span>
    </span>
  );
}

// Challenges open all night. A first-to one is struck through once taken, with who took it.
// Any other kind stays open for every team: the guest's own team sees "Scored".
function Bounties({ challenges, ctx }: { challenges: ChallengeView[]; ctx: Ctx }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-xl bg-card px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className={LABEL}>All night bounties</h2>
      </div>
      <ul aria-label="All night" className="flex flex-col gap-2.5">
        {challenges.map((c) => {
          const taker = c.kind === 'first' ? scorers(ctx.standings, c.id)[0] : undefined;
          const scored = c.kind !== 'first' && pointsFor(ctx.mine, c.id) > 0;
          return (
            <li key={c.id} className="flex items-center gap-3">
              <span
                className={`min-w-10 shrink-0 rounded-[10px] py-1 text-center font-mono text-sm font-bold ${taker ? 'bg-line text-muted' : c.kind === 'first' ? 'bg-live/15 text-live' : 'bg-highlight/15 text-highlight'}`}
              >
                {c.kind === 'per_member' ? '+1 ea' : `+${c.points}`}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className={`text-sm ${taker ? 'text-muted line-through' : 'text-text'}`}>{c.title}</p>
                {c.kind === 'first' && !taker && <p className="text-[11px] font-bold text-live">First team only</p>}
                {c.details && !taker && <p className="text-xs leading-[1.35] text-muted">{c.details}</p>}
                {c.items && !taker && <Hunt id={c.id} items={c.items} color={ctx.mine?.color} />}
              </div>
              {taker ? (
                <span className="flex shrink-0 items-center gap-[5px] text-[11px] text-body">
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: taker.color }} />
                  {short(taker.name)}
                </span>
              ) : scored ? (
                <span className="shrink-0 text-[11px] font-bold" style={{ color: ctx.mine?.color }}>
                  Scored
                </span>
              ) : (
                <span className="shrink-0 text-[11px] text-muted">Open</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// One row of the folded reference card. Closed by default, so the page stays short. Link blue
// with a ⌄, like Plan's "See the full plan".
function Fold({ title, meta, children }: { title: string; meta?: ReactNode; children: ReactNode }) {
  return (
    <details className="group border-b border-line last:border-b-0 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3">
        <span className="text-[15px] font-semibold text-link">{title}</span>
        <span className="flex items-center gap-2 text-xs text-muted">
          {meta}
          <span aria-hidden="true" className="transition-transform group-open:rotate-180">
            ⌄
          </span>
        </span>
      </summary>
      {children}
    </details>
  );
}

function TeamDots({ rows }: { rows: Standing[] }) {
  return (
    <span aria-hidden="true" className="flex gap-[3px]">
      {rows.map((t) => (
        <span key={t.id} className="size-2 rounded-full" style={{ backgroundColor: t.color }} />
      ))}
    </span>
  );
}

// "Kells · you +9" for one past stop, "2 stops · you +13" for more.
function pastMeta(stops: StopView[], mine: Standing | undefined): string {
  const head = stops.length === 1 ? stops[0].name.split(' ')[0] : `${stops.length} stops`;
  if (!mine) return head;
  const total = stops.flatMap((s) => s.challenges).reduce((n, c) => n + pointsFor(mine, c.id), 0);
  return `${head} · you +${total}`;
}

// The points pill next to a challenge title: its color says how the challenge scores.
function pill(c: ChallengeView): { text: string; tone: string } {
  if (c.kind === 'placement') return { text: '3·2·1', tone: 'bg-link/15 text-link' };
  if (c.kind === 'first') return { text: `1st +${c.points}`, tone: 'bg-live/15 text-live' };
  if (c.kind === 'per_member') return { text: '+1 ea', tone: 'bg-highlight/15 text-highlight' };
  return { text: `+${c.points}`, tone: 'bg-highlight/15 text-highlight' };
}

// Every past stop in route order, and who scored what there. The guest's own team is outlined.
function PastStops({ stops, ctx }: { stops: StopView[]; ctx: Ctx }) {
  return (
    <div className="flex flex-col pb-1.5">
      {stops.map((s, i) => (
        <section key={s.id} aria-label={s.name}>
          <div className="flex items-baseline justify-between gap-3 pt-3 pb-1">
            <h3 className="text-[15px] font-bold text-text">
              {i + 1}. {s.name}
            </h3>
            <a href={mapUrl(s.address)} target="_blank" rel="noopener noreferrer" aria-label={`Map: ${s.address}`} className="text-xs text-link">
              Map
            </a>
          </div>
          <ul>
            {s.challenges.map((c) => {
              const p = pill(c);
              const who = scorers(ctx.standings, c.id);
              return (
                <li key={c.id} className="flex flex-col gap-[7px] border-b border-line py-2.5 last:border-b-0">
                  <p className="flex items-center gap-2 text-sm font-semibold text-text">
                    {c.title}
                    <span className={`rounded-full px-1.5 py-px font-mono text-[11px] font-bold ${p.tone}`}>{p.text}</span>
                  </p>
                  {who.length === 0 ? (
                    <p className="text-xs text-muted">No points</p>
                  ) : (
                    <ul aria-label={`${c.title} points`} className="flex flex-wrap gap-1.5">
                      {who.map((t) => (
                        <li
                          key={t.id}
                          className={`inline-flex items-center gap-[5px] rounded-full bg-bg px-[9px] py-1 text-xs text-text ${t.id === ctx.mine?.id ? 'shadow-[inset_0_0_0_1.5px_var(--color-highlight)]' : ''}`}
                        >
                          <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: t.color }} />
                          {short(t.name)}
                          <span className="font-mono font-bold text-highlight">+{t.points}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

type IconName = 'trophy' | 'camera' | 'glass' | 'walk' | 'star';

// A photo challenge says so in its rules line ("Post to Photos, captioned X.").
function iconFor(c: ChallengeView): IconName {
  if (c.category === 'walk') return 'walk';
  if (c.category === 'drink') return 'glass';
  if (c.details?.includes('Post to Photos')) return 'camera';
  return 'star';
}

const ICON_PATHS: Record<IconName, ReactNode> = {
  trophy: <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" />,
  camera: (
    <>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  glass: <path d="M5 4h14l-7 8zM12 12v8M8 20h8" />,
  walk: (
    <>
      <circle cx="13" cy="4" r="2" />
      <path d="M7 21l3-6 3 2v4M10 15l1-6 4 3 3 1M9 9l-3 3" />
    </>
  ),
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
};

function Icon({ name, size }: { name: IconName; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {ICON_PATHS[name]}
    </svg>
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
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className={`flex items-center gap-2 ${LABEL}`}>
          {!final && (
            <span aria-hidden="true" className="size-[7px] animate-blink rounded-full bg-live shadow-[0_0_8px_var(--color-live)]" />
          )}
          {final ? 'Points' : 'Live feed'}
        </h2>
        <p className="text-[11px] text-muted">Newest first</p>
      </div>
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
