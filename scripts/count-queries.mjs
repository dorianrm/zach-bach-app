// Counts the Supabase requests each guest page and poll makes, on a local server against
// local stack 1 (npm run measure:local, see docs/performance.md). Started by
// scripts/count-queries.sh, which holds the e2e lock and starts the server on port 3040.
//
// Postgres counts them: PostgREST runs one set_config() per request, so the calls of that
// statement in pg_stat_statements are the requests the app sent. Only test values are used:
// the e2e event code and session secret (e2e/env.ts), and a fixture guest.

import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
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

// 3. Many guests polling at once: what the two polls cost Supabase per poll.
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
