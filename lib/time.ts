// Every time on the site is Pacific, whatever the phone's time zone.
export const TIME_ZONE = 'America/Los_Angeles';

const offsetFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  timeZoneName: 'longOffset',
});

// Pacific UTC offset in minutes at a given instant, e.g. -480 for PST.
function pacificOffsetMinutes(utcMs: number): number {
  const name = offsetFormat.formatToParts(utcMs).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
  if (!match) return 0;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === '-' ? -minutes : minutes;
}

// '2026-12-18T19:00' (Pacific wall clock) to epoch ms.
export function pacificToUtc(local: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!match) throw new Error(`Bad Pacific time: ${local}`);
  const [, y, mo, d, h, mi] = match.map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi);
  return asUtc - pacificOffsetMinutes(asUtc) * 60_000;
}

const localFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

// Epoch ms to a Pacific wall clock: '2026-12-18T19:00'. The reverse of pacificToUtc.
export function utcToPacific(utcMs: number): string {
  const parts = localFormat.formatToParts(utcMs);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

const clockFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

// { clock: '7:00', period: 'PM' }
export function formatClock(local: string): { clock: string; period: string } {
  const parts = clockFormat.formatToParts(pacificToUtc(local));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { clock: `${get('hour')}:${get('minute')}`, period: get('dayPeriod') };
}

const stampFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

// 'Nov 25, 9:00 PM'
export function formatStamp(local: string): string {
  return stampFormat.format(pacificToUtc(local)).replace(' at ', ', ');
}

// A database timestamp as a Pacific clock: '9:14 PM'
export function formatInstant(iso: string): string {
  return clockFormat.format(new Date(iso));
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// Time left until the weekend starts, split for the countdown tiles. Null once it has started.
export function countdownParts(nowMs: number, startMs: number): { days: number; hours: number; minutes: number } | null {
  const left = startMs - nowMs;
  if (left <= 0) return null;
  return {
    days: Math.floor(left / DAY),
    hours: Math.floor((left % DAY) / HOUR),
    minutes: Math.floor((left % HOUR) / 60_000),
  };
}

// Time left until the weekend starts: '20 days to go', 'Starts in 5h 12m', 'Starts in 8 min'.
// Null once it has started.
export function countdown(nowMs: number, startMs: number): string | null {
  const left = startMs - nowMs;
  if (left <= 0) return null;
  const days = Math.floor(left / DAY);
  if (days >= 1) return `${days} ${days === 1 ? 'day' : 'days'} to go`;
  const hours = Math.floor(left / HOUR);
  const minutes = Math.floor((left % HOUR) / 60_000);
  // Under a minute still reads as 1 min, never 0.
  return hours >= 1 ? `Starts in ${hours}h ${minutes}m` : `Starts in ${Math.max(1, minutes)} min`;
}

// How long until a later start, short: 'in 2h 05m', 'in 12 min'. 'now' once it has started.
export function startsIn(nowMs: number, startMs: number): string {
  const left = startMs - nowMs;
  if (left <= 0) return 'now';
  const hours = Math.floor(left / HOUR);
  const minutes = Math.floor((left % HOUR) / 60_000);
  return hours >= 1 ? `in ${hours}h ${String(minutes).padStart(2, '0')}m` : `in ${Math.max(1, minutes)} min`;
}

// How long ago an award landed, short: 'now', '2m', '31m'. An hour or more shows the clock.
export function ago(nowMs: number, iso: string): string {
  const minutes = Math.floor((nowMs - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'now';
  return minutes < 60 ? `${minutes}m` : formatInstant(iso);
}
