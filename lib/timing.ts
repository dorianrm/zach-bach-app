import { AsyncLocalStorage } from 'node:async_hooks';

// Database timing for one API request, sent back in a Server-Timing header so each speed change
// can be measured on the live site (docs/performance.md). Browser dev tools show it under Timing.
// No server-only import, so the unit test can load it. Nothing here reads secrets.

type Tally = { calls: number; ms: number };

const current = new AsyncLocalStorage<Tally>();

// The fetch the Supabase client uses (lib/db.ts). Inside withTiming() it counts each call and
// its time until the response headers arrive. Outside it (pages, actions), it is plain fetch.
export const timedFetch: typeof fetch = async (input, init) => {
  const tally = current.getStore();
  if (!tally) return fetch(input, init);
  const start = performance.now();
  try {
    return await fetch(input, init);
  } finally {
    tally.calls += 1;
    tally.ms += performance.now() - start;
  }
};

// Runs a route handler and adds `Server-Timing: db;dur=<ms>;desc="<n> calls", total;dur=<ms>`.
// db is the sum of every Supabase call, so calls made in parallel add up to more than their
// wall time. total is the whole handler. A gap between the two is time spent outside the database.
// Calls inside a `use cache` function (lib/poll-cache.ts) run in their own context and are not
// counted, even on a miss: a slow total is the sign of one. npm run measure:local counts them.
export async function withTiming(handler: () => Promise<Response>): Promise<Response> {
  const tally: Tally = { calls: 0, ms: 0 };
  const start = performance.now();
  const response = await current.run(tally, handler);
  const total = performance.now() - start;
  response.headers.append(
    'Server-Timing',
    `db;dur=${tally.ms.toFixed(1)};desc="${tally.calls} calls", total;dur=${total.toFixed(1)}`,
  );
  return response;
}
