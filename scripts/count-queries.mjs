// Counts the Supabase requests each guest page and poll makes, on a local server against
// local stack 1 (npm run measure:local, see docs/performance.md). Started by
// scripts/count-queries.sh, which holds the e2e lock and starts the server on port 3040.
//
// Postgres counts them: PostgREST runs one set_config() per request, so the calls of that
// statement in pg_stat_statements are the requests the app sent. Only test values are used:
// the e2e event code and session secret (e2e/env.ts), and a fixture guest.

import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { devices, chromium, webkit } from '@playwright/test';
import { SignJWT } from 'jose';

const BASE = 'http://localhost:3040';
const SLOW = 'http://localhost:3042'; // The same app, with 50 ms added to every Supabase call.
const SECRET = new Uint8Array(Buffer.alloc(32, 1)); // SESSION_SECRET in e2e/env.ts
const GUEST = 'Alex Weirth';
const PIN = 'count-queries'; // Any stored value works: the session only carries its fingerprint.

const sql = (query) =>
  execSync('docker exec -i supabase_db_zach-bach-app psql -U postgres -tAq -v ON_ERROR_STOP=1', { input: query })
    .toString()
    .trim();
const digest = (text) => createHash('sha256').update(text).digest('base64url');
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const resetCount = () => sql('select pg_stat_statements_reset();');
// VERBOSE=1 lists the queries behind each count: table and filter, by how often they ran.
const breakdown = () =>
  sql(`select calls || 'x ' || regexp_replace(regexp_replace(query, '\\s+', ' ', 'g'), '^WITH pgrst_source AS \\( (.{0,140}).*$', '\\1')
       from pg_stat_statements where query like '%pgrst%' or query like '%rpc%' order by calls desc, query;`)
    .split('\n')
    .filter(Boolean)
    .map((line) => `      ${line}`)
    .join('\n');
const requestCount = () =>
  Number(sql("select coalesce(sum(calls), 0) from pg_stat_statements where query like 'select set_config(''search_path''%';"));

// The weekend at its busiest: teams revealed, bingo and uploads open.
const id = sql(`update guests set pin_enc = '${PIN}' where name = '${GUEST}' returning id;`);
if (!id) throw new Error(`No guest "${GUEST}" in stack 1. Run npm run e2e once to load the fixtures.`);
sql(`insert into settings (key, value) values ('teams_revealed', 'true'), ('bingo_mode', '"open"'), ('uploads_mode', '"open"')
     on conflict (key) do update set value = excluded.value;`);

const sign = (claims, subject) => {
  const jwt = new SignJWT(claims).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h');
  return (subject ? jwt.setSubject(subject) : jwt).sign(SECRET);
};
const event = await sign({ typ: 'event', code: digest('e2e-event-code') });
const session = await sign({ typ: 'session', pv: digest(PIN).slice(0, 16), adm: null }, id);
const headers = { Cookie: `event=${event}; session=${session}` };

async function get(path, base = BASE) {
  const res = await fetch(base + path, { headers });
  await res.text(); // A page streams its Suspense parts: wait for all of them.
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
}

// 1. One request at a time, each after a quiet second, so each count is that request alone.
console.log('Supabase requests per request (one at a time):');
// PATHS=/,/bingo measures only those.
const PATHS = process.env.PATHS?.split(',') ?? ['/', '/bingo', '/crawl', '/photos', '/more', '/api/state', '/api/bingo'];
for (const path of PATHS) {
  await get(path); // Warm-up: a first render compiles and fills caches.
  await sleep(2500); // Past the poll cache's 2 s, so the next poll is a miss.
  resetCount();
  await get(path);
  await sleep(300); // Background refreshes finish.
  console.log(`  ${path.padEnd(12)} ${requestCount()}`);
  if (process.env.VERBOSE === '1') console.log(breakdown());
}

// 2. Time per request with 50 ms added to every Supabase call. Calls in a row add up, calls in
// parallel do not, so this shows how many calls a request waits for one after another.
// Median of 5, each a poll cache miss.
console.log('\nTime per request with 50 ms per Supabase call (median of 5):');
for (const path of PATHS) {
  await get(path, SLOW); // Warm-up.
  const times = [];
  for (let i = 0; i < 5; i++) {
    await sleep(2500); // Past the poll cache's 2 s.
    const start = performance.now();
    await get(path, SLOW);
    times.push(performance.now() - start);
  }
  const median = times.sort((a, b) => a - b)[2];
  console.log(`  ${path.padEnd(12)} ${String(Math.round(median)).padStart(4)} ms  (about ${Math.round(median / 50)} calls in a row)`);
}

// 3. Switching tabs in a real browser, with 50 ms per Supabase call. Two times from the tap:
// - shell: the new page is on screen, its tab marked current (a full page load has to fetch
//   and start a new document first).
// - content: no "Loading…" left. React holds a fallback on screen for about 300 ms before it
//   shows the content, so this has a floor near 350 ms however fast the data is.
// Median of 5 rounds through every tab. NAV=0 skips this part.
if (process.env.NAV !== '0') {
  console.log('\nTab switch from the tap, shell / content, with 50 ms per Supabase call (median of 5 rounds):');
  const TABS = [
    ['Bingo', '/bingo'],
    ['Crawl', '/crawl'],
    ['Photos', '/photos'],
    ['Me', '/more'],
    ['Plan', '/'],
  ];
  for (const [label, browserType, device] of [
    ['iPhone (WebKit)', webkit, devices['iPhone 16']],
    ['Pixel (Chromium)', chromium, devices['Pixel 9']],
  ]) {
    const browser = await browserType.launch();
    const context = await browser.newContext({ ...device, reducedMotion: 'reduce' });
    await context.addCookies([
      { name: 'event', value: event, url: SLOW },
      { name: 'session', value: session, url: SLOW },
    ]);
    const page = await context.newPage();
    await page.goto(SLOW + '/');
    // What one page view costs the server beyond the page: Link prefetches of the other tabs.
    // Counted on the direct server (3040), on Me, which does not poll.
    {
      const counter = await browser.newContext({ ...device, reducedMotion: 'reduce' });
      await counter.addCookies([
        { name: 'event', value: event, url: BASE },
        { name: 'session', value: session, url: BASE },
      ]);
      const probe = await counter.newPage();
      const requests = [];
      probe.on('request', (r) => {
        if (r.url().startsWith(BASE)) requests.push(r);
      });
      await probe.goto(BASE + '/more');
      await sleep(500);
      requests.length = 0;
      resetCount();
      await probe.reload();
      await sleep(4000);
      const prefetches = requests.filter((r) => r.headers()['next-router-prefetch'] || r.url().includes('_rsc=')).length;
      const assets = requests.filter((r) => r.url().includes('/_next/static/')).length;
      console.log(
        `  ${label.padEnd(17)} one view of Me: ${requests.length} requests to the app ` +
          `(${prefetches} prefetch, ${assets} static assets), ${requestCount()} Supabase requests`,
      );
      await counter.close();
    }
    const shell = Object.fromEntries(TABS.map(([name]) => [name, []]));
    const content = Object.fromEntries(TABS.map(([name]) => [name, []]));
    for (let round = 0; round < 6; round++) {
      for (const [name, path] of TABS) {
        await page.waitForTimeout(2500); // Past the poll cache, and time for prefetches.
        const start = Date.now();
        // noWaitAfter: the clock runs in this script, not in Playwright's wait for the load event.
        await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true }).click({ noWaitAfter: true });
        await page.waitForFunction(
          ([name, path]) =>
            location.pathname === path &&
            document.querySelector('nav[aria-label="Main"] [aria-current="page"]')?.textContent?.includes(name),
          [name, path],
          { polling: 'raf' },
        );
        const shellAt = Date.now() - start;
        await page.waitForFunction(() => ![...document.querySelectorAll('main p')].some((p) => p.textContent === 'Loading…'), null, {
          polling: 'raf',
        });
        if (round > 0) {
          // Round 0 is the warm-up.
          shell[name].push(shellAt);
          content[name].push(Date.now() - start);
        }
      }
    }
    const median = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
    console.log(`  ${label.padEnd(17)} ${TABS.map(([name]) => `${name} ${median(shell[name])} / ${median(content[name])}`).join(', ')} ms`);
    await browser.close();
  }
}

// 4. Many guests polling at once: what the two polls cost Supabase per poll.
const GUESTS = 20;
const SECONDS = 15;
const INTERVAL = 5_000; // lib/poll.ts
console.log(`\n${GUESTS} guests polling /api/state and /api/bingo every 5 s for ${SECONDS} s:`);
resetCount();
let polls = 0;
await Promise.all(
  Array.from({ length: GUESTS }, async (_, guest) => {
    await sleep((guest * INTERVAL) / GUESTS); // Spread out, like real phones.
    const end = Date.now() + SECONDS * 1000;
    while (Date.now() < end) {
      await Promise.all([get('/api/state'), get('/api/bingo')]);
      polls += 2;
      await sleep(INTERVAL);
    }
  }),
);
await sleep(300);
const total = requestCount();
console.log(`  ${polls} polls, ${total} Supabase requests, ${(total / polls).toFixed(2)} per poll`);
