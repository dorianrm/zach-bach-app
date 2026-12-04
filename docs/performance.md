# Performance log

One row per speed change, measured before and after it lands.

## How to measure

Two measures. Record both for each change.

### 1. Supabase requests (local, exact)

`npm run measure:local` (`scripts/count-queries.sh`) builds the app, starts it on port 3040 against local stack 1 with test-only env, and counts the Supabase requests Postgres sees (`pg_stat_statements`: PostgREST runs one `set_config()` per request). It holds the e2e lock. It needs the stacks running and their fixtures loaded (`npm run e2e` once).

- **Per request:** each guest page and poll, one at a time, as a signed-in guest, in the busiest state (teams revealed, bingo and uploads open). A poll here always misses the poll cache.
- **Time with 50 ms per call:** the same requests through `scripts/slow-proxy.mjs`, which adds 50 ms to every Supabase call. Calls in a row add up and calls in parallel do not, so the time shows how many calls a request waits for one after another. Local calls take about 1 ms, which hides that. `TRACE=1` prints when each call starts, and `PATHS=/,/bingo` measures only those pages.
- **Per poll under load:** 20 guests polling `/api/state` and `/api/bingo` every 5 s for 15 s.

`POLL_CACHE=off npm run measure:local` measures without the poll cache. To measure code from before a change, run the two `scripts/count-queries.*` files in a worktree of the old commit.

The counts do not depend on the network, so they are the numbers to compare. On Vercel each request is a trip from `iad1` to Supabase in `us-east-1`.

### 2. Server time on the live site (network, noisy)

`npm run measure` (`scripts/measure-latency.sh`) times public URLs, 20 requests each, after one warm-up:

- `/`: the gate page. Vercel serves it from its edge cache near the phone (`x-vercel-cache: HIT`, region `pdx1` only). No function, no database.
- `/api/health`: a function in `iad1` that runs one Supabase query.
- `/api/health db`: the `db` part of its `Server-Timing` header (`lib/timing.ts`), the time in Supabase alone.

Server time is time to first byte minus the TLS handshake, so the distance from the phone to the Vercel edge drops out. Run it twice and keep the second run if the first looks noisy.

`/api/state` and `/api/bingo` send `Server-Timing` too. To read it on the live site, open the site on a laptop with the group link, sign in, and look at the request in the browser's network panel (Timing tab). Its call count leaves out reads inside the poll cache, even on a miss: a slow `total` is the sign of a miss.

## Where the app runs

- Vercel functions: `iad1` (Washington DC), the Vercel default.
- Supabase (real project): `us-east-1` (N. Virginia), confirmed by Dorian on 2026-12-04.

They sit in the same area, so a database call from a function is short. Moving the functions west (`pdx1`) would put every database call on a cross-country trip. Pages chain 3 to 5 calls, so it would be slower, not faster. Moving Supabase west would mean a new project and a data move: not worth it before the weekend.

## Results

### Supabase requests (`npm run measure:local`)

| Date | Change | `/` | `/bingo` | `/crawl` | `/photos` | `/more` | `/api/state` | `/api/bingo` | Per poll, 20 guests |
|---|---|---|---|---|---|---|---|---|---|
| 2026-12-04 | Baseline (`595f647`) | 13 | 11 | 11 | 7 | 4 | 9 | 6 | 7.50 |
| 2026-12-04 | 2. Shared poll cache (2 s) | 13 | 11 | 11 | 7 | 4 | 9 | 6 | 2.48 (-67%) |
| 2026-12-04 | 3. One settings read per request | 7 (-46%) | 8 (-27%) | 7 (-36%) | 3 (-57%) | 2 (-50%) | 8 | 6 | 2.30 |
| 2026-12-04 | 4. Fewer waits | 7 | 7 | 7 | 3 | 2 | 8 | 6 | 2.40 |

The per-poll number moves by about 0.1 between runs, so 2.30 and 2.40 are the same.

### Time with 50 ms per Supabase call (`npm run measure:local`)

| Date | Change | `/` | `/bingo` | `/crawl` | `/photos` | `/more` | `/api/state` | `/api/bingo` |
|---|---|---|---|---|---|---|---|---|
| 2026-12-04 | After step 3 | 280 ms | 281 ms | 155 ms | 148 ms | 85 ms | 205 ms | 200 ms |
| 2026-12-04 | 4. Fewer waits | 156 ms (-44%) | 154 ms (-45%) | 156 ms | 150 ms | 83 ms | 147 ms (-28%) | 129 ms (-36%) |

About 50 ms of each time is the app itself, so 150 ms is about 2 calls in a row.

Step 4 starts reads as soon as nothing they need is missing:

- **Plan:** the live tiles sit in a Suspense boundary inside the Plan content, so their guest read started only after the settings read. `preloadGuest()` starts it with the page. The latest photo waited for the squad and bingo reads, and now waits only for the uploads switch.
- **Bingo:** a visit was guest, mode, insert, read, then winners, in a row. Now the guest and the mode go together, then the card, winners, "Who is close" and the blackout. Only a first visit inserts the card and reads "Who is close" again. A returning visit no longer writes, so it makes one request fewer.
- **Polls:** the guest check runs alongside the data instead of before it. Nothing is sent without a guest.
- **Crawl and Photos** stay at 2 calls in a row: their data waits for the switch that hides it (teams revealed, uploads open). The guest check already ran alongside that.

`VERBOSE=1 npm run measure:local` lists the queries behind each count.

Step 2 does not change a single request: a poll that misses the cache makes the same calls as before. It changes what many guests cost together. Of the 2.48, 1 is each guest's own sign-in check, which is never shared. The rest is about one refresh of each copy per second, whatever the number of guests, so the share drops further with all 37 guests.

Step 3 reads every row of `settings` once per page render (`lib/settings.ts`), instead of one read per key. Before it, `/` read `settings` 7 times: the tab bar, the Plan view switch, the itinerary edits, bingo, and the live tiles' crawl, bingo and uploads switches. On Vercel each saved read is one trip from `iad1` to Supabase. Most of them ran in parallel, so the page gets faster by less than the count drops, but the Supabase load drops by the full count.

### Live server time (`npm run measure`)

| Date | Change | Regions | `/` median | `/api/health` median | `/api/health` p90 | Outcome |
|---|---|---|---|---|---|---|
| 2026-12-04 | Baseline | pdx1::iad1 | 78 ms | 160 ms | 187 ms | |
| 2026-12-04 | 1. Match function region to Supabase | pdx1::iad1 | | | | Dropped: already matched (both in N. Virginia) |
| | 2. Shared poll cache | | | | | To measure after deploy: `/api/state` `total` on a laptop |
