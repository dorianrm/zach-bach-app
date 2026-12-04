// Forwards every request to local Supabase after DELAY_MS (npm run measure:local). With a fixed
// delay per call, a request's time shows how many Supabase calls it waits for in a row: calls
// made in parallel share one delay. Local calls take about 1 ms, which hides that.
// Usage: node scripts/slow-proxy.mjs <port> <target origin>

import http from 'node:http';

const [port, target] = process.argv.slice(2);
const DELAY_MS = Number(process.env.DELAY_MS ?? 50);
// TRACE=1 prints when each call arrives, in ms since the first one, to see which calls wait.
const TRACE = process.env.TRACE === '1';
let first = 0;

http
  .createServer((req, res) => {
    if (TRACE) {
      const now = Date.now();
      if (!first || now - first > 1500) first = now; // A new request after a quiet gap.
      console.error(`${String(now - first).padStart(5)} ms  ${decodeURIComponent(req.url).slice(0, 110)}`);
    }
    setTimeout(() => {
      const upstream = http.request(new URL(req.url, target), { method: req.method, headers: req.headers }, (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
      });
      upstream.on('error', () => res.writeHead(502).end());
      req.pipe(upstream);
    }, DELAY_MS);
  })
  .listen(Number(port), '127.0.0.1');
