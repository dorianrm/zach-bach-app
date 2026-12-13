// Test-only settings for the Playwright suite. Nothing here is used by the deployed site.
// The suite talks to a test database: the local Supabase stack, or the hosted test project.

import { execSync } from 'node:child_process';
import { scryptSync } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { devices } from '@playwright/test';
import type { Challenge, Stop } from '../content/crawl';

// Which test database. Local by default: the Supabase CLI stacks on this Mac (`npm run db:start`).
// E2E_DB=hosted uses the hosted test project from .env.test.local, for PRs that change a
// migration or Storage (npm run e2e:hosted).
export const HOSTED = process.env.E2E_DB === 'hosted';

// Local runs use two workers, each with its own stack and server, so tests never share a
// database. The hosted test project is only one database, so hosted runs use one worker.
export const WORKERS = HOSTED ? 1 : 2;
// Playwright sets TEST_PARALLEL_INDEX (0 to WORKERS - 1) in each worker. The config and the
// global setup also run outside the workers, where this is slot 0.
export const SLOT = Number(process.env.TEST_PARALLEL_INDEX ?? 0);
export const portFor = (slot: number) => 3020 + slot;
export const baseUrlFor = (slot: number) => `http://localhost:${portFor(slot)}`;
export const BASE_URL = baseUrlFor(SLOT);
export const EVENT_CODE = 'e2e-event-code';
export const ADMIN_PIN = '135790';

export const DEVICES = { iphone: devices['iPhone 16'], android: devices['Pixel 9'] };

// Fixture guests, loaded into the test database before each run.
export const TEAMS = [
  { id: 'red', name: 'Red Team', color: '#ff6b5e', sort: 0 },
  { id: 'gray', name: 'Gray Team', color: '#c3cad6', sort: 1 },
];
export const GUESTS = [
  { name: 'Dorian Raboy', team_id: 'red', is_admin: true, is_groom: false },
  { name: 'Alex Weirth', team_id: 'red', is_admin: false, is_groom: false },
  { name: 'Benjamin Burton', team_id: 'gray', is_admin: false, is_groom: false },
  { name: 'Chris Acosta', team_id: 'gray', is_admin: false, is_groom: false },
  // Zach plays on a team like everyone. Only his tile text differs (zachTiles).
  { name: 'Zach Luis', team_id: 'gray', is_admin: false, is_groom: true },
  // A guest with no team, like every guest before the teams are picked.
  { name: 'Pat Quinn', team_id: null, is_admin: false, is_groom: false },
];

// Fixture route, loaded like content/crawl.ts.
export const STOPS: Stop[] = [
  {
    id: 'stop-a',
    name: 'Test Stop A',
    address: '1 Main St, Portland, OR',
    note: 'A test bar with darts.',
    challenges: [
      { id: 'a-photo', title: 'Photo with the bartender', kind: 'award', points: 2, category: 'bar_game' },
      { id: 'a-darts', title: 'Darts', kind: 'placement', category: 'bar_game', items: ['Shamrock', 'Celtic knot'] },
    ],
  },
  {
    id: 'stop-b',
    name: 'Test Stop B',
    address: '2 Main St, Portland, OR',
    challenges: [
      { id: 'b-toast', title: 'Best toast', kind: 'award', points: 3, category: 'bar_game' },
      { id: 'b-drink', title: 'House drink', kind: 'per_member', max: 3, category: 'drink' },
    ],
  },
];
export const ANYTIME: Challenge[] = [
  { id: 'any-chant', title: 'Team chant', kind: 'award', points: 1, category: 'all_night' },
  { id: 'any-first', title: 'Stranger buys Zach a drink', kind: 'first', points: 3, category: 'all_night' },
];

function readEnvFile(path: string): Record<string, string> {
  if (!existsSync(path)) return {};
  return Object.fromEntries(
    readFileSync(path, 'utf8')
      .split('\n')
      .map((line) => line.match(/^([A-Z_]+)=(.*)$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => [m[1], m[2]]),
  );
}

// The e2e lock (scripts/e2e-lock.sh). scripts/e2e.sh takes it before Playwright starts, and
// playwright.config.ts calls this first, so a run that skipped the lock stops before it builds,
// starts servers or resets a stack. Another run may be using the shared stacks and ports.
export function assertE2eLock() {
  const dir = process.env.E2E_LOCK_DIR;
  const pid = process.env.E2E_LOCK_PID;
  const owner = dir && existsSync(`${dir}/pid`) ? readFileSync(`${dir}/pid`, 'utf8').trim() : '';
  if (!pid || owner !== pid) {
    throw new Error(
      'Run the suite with `npm run e2e` or `npm run e2e:hosted`, not `npx playwright test`. They take a lock, so two runs never share the local stacks. Pass Playwright arguments after --: `npm run e2e -- e2e/crawl.spec.ts --project=iphone`.',
    );
  }
}

// The Supabase CLI folder of each local stack. scripts/e2e-stack-dir.sh makes stack 2.
export const stackDir = (slot: number) => (slot === 0 ? '.' : `.e2e-stack-${slot + 1}`);

const stacks = new Map<number, Record<string, string>>();
function localStack(slot: number): Record<string, string> {
  if (!stacks.has(slot)) stacks.set(slot, readStack(slot));
  return stacks.get(slot)!;
}

function readStack(slot: number): Record<string, string> {
  // The stacks run once per Mac, so a worktree that never ran `npm run db:start` has no
  // stack 2 folder, and the CLI cannot find the running stack without it.
  if (slot > 0 && !existsSync(`${stackDir(slot)}/supabase/config.jsonc`)) execSync('sh scripts/e2e-stack-dir.sh');
  try {
    return Object.fromEntries(
      execSync(`supabase status --workdir ${stackDir(slot)} -o env`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
        .split('\n')
        .map((line) => line.match(/^([A-Z_]+)="?([^"]*)"?$/))
        .filter((m): m is RegExpMatchArray => m !== null)
        .map((m) => [m[1], m[2]]),
    );
  } catch {
    return {};
  }
}

// The test database. Refuses to run against the real one, because the suite wipes guests.
export function testDb(slot = SLOT): { url: string; key: string } {
  if (!HOSTED) {
    const { API_URL: url, SERVICE_ROLE_KEY: key } = localStack(slot);
    if (!url || !key) throw new Error(`Local Supabase stack ${slot + 1} is not running. Run \`colima start\`, then \`npm run db:start\`.`);
    // Only this Mac: a local run never touches a hosted database.
    if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw new Error(`The local stack URL is not on this Mac: ${url}`);
    return { url, key };
  }
  const test = readEnvFile('.env.test.local');
  const real = readEnvFile('.env.local');
  const url = test.SUPABASE_URL;
  const key = test.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('Create .env.test.local with SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY of the test project');
  }
  if (real.SUPABASE_URL && new URL(url).host === new URL(real.SUPABASE_URL).host) {
    throw new Error('.env.test.local points at the real database. The e2e suite only runs against the test project.');
  }
  return { url, key };
}

// Same format as lib/pin.ts hashAdminPin(), made synchronously for the config file.
// Fixed salt, so tests can sign their own session cookies for the server under test.
function hashAdminPin(pin: string): string {
  const salt = Buffer.alloc(16, 7);
  const hash = scryptSync(pin, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return ['scrypt', 2 ** 15, 8, 1, salt.toString('base64'), hash.toString('base64')].join(':');
}

// Test-only values. A fixed session secret lets a test sign a cookie, for example an
// organizer session whose 12-hour admin window has already passed.
export const SESSION_SECRET = Buffer.alloc(32, 1).toString('base64');
export const ADMIN_PIN_HASH = hashAdminPin(ADMIN_PIN);
// Fixed, so a test can store an encrypted guest PIN and sign that guest in. See signIn().
export const PIN_ENCRYPTION_KEY = Buffer.alloc(32, 2).toString('base64');

// Env for the server under test. Process env wins over .env.local in Next.js,
// so these values replace the real ones for this server only.
export function serverEnv(slot = SLOT): Record<string, string> {
  const { url, key } = testDb(slot);
  return {
    SUPABASE_URL: url,
    SUPABASE_SERVICE_ROLE_KEY: key,
    EVENT_CODE,
    SESSION_SECRET,
    PIN_ENCRYPTION_KEY,
    ADMIN_PIN_HASH,
    E2E_INSECURE_COOKIES: '1',
    // Tests write to the database and read the result right away, which the 2 s poll cache
    // (lib/poll-cache.ts) would hide.
    E2E_NO_POLL_CACHE: '1',
    // Guest phones poll every 0.5 s instead of 5 s, so live-update tests wait less.
    NEXT_PUBLIC_POLL_MS: '500',
  };
}
