# Weekend traffic (Dec 18-19, 2026)

How the live app performed over the weekend, from Vercel and Supabase. Measured on Dec 21, 2026. Times are Pacific (America/Los_Angeles), because the crawl was in Portland.

**Summary:** the load was very small. There were no errors and every free-tier quota had a lot of room. The lessons are about how guests and the admin used the app, not about speed.

## Sources

- **Vercel:** the account Usage page (Hobby plan), range Dec 18 12:00 to Dec 20 12:00 UTC. Observability keeps only 12 hours on Hobby, and Web Analytics and Speed Insights were off. So there is no per-route, latency or error-page history for the weekend.
- **Supabase:** read-only SQL on the real project (table timestamps, `pg_stat_statements` since Nov 26, `storage.objects`), and the org Usage page (billing cycle Nov 26 to Dec 26, both projects).

## Vercel

| Metric | Weekend (48 h) | Last 30 days | Hobby limit |
|---|---|---|---|
| Function invocations | 17.7K, 100% success | 40.3K | 1M |
| Function errors / throttles | 0 / 0 | | |
| CDN requests | 11.1K | 33K | 1M |
| ISR reads | 272 | 3.6K | 1M |
| Fast Data Transfer | 215 MB | 427 MB | 100 GB |
| Fast Origin Transfer | 222 MB | 356 MB | 10 GB |
| Fluid Active CPU | 11m 46s | 53m 17s | 4 h |
| Fluid Provisioned Memory | 1.1 GB-h | 2.3 GB-h | 360 GB-h |

Almost all invocations came on Dec 19 UTC, which is Friday 4pm to Saturday 4pm Pacific.

## Supabase

| Metric | Value |
|---|---|
| Statements since Nov 26 | 171K, 108 s total execution time |
| Mean query time | under 1 ms (slowest single query 224 ms) |
| Egress (both projects, cycle) | 0.88 of 5 GB |
| Cached egress | 0.18 of 5 GB |
| Log ingestion (both projects) | 0.63 of 1 GB, the highest share of any quota |
| Database size | 27 MB (real), 28 MB (test), limit 0.5 GB each |
| Storage | 166 objects, 52 MB |

Most read statements, by count:

| Read | Calls |
|---|---|
| All of `settings` | 9.4K |
| `guests` (full row) | 8.0K |
| `bingo_cards` with guests | 4.8K |
| `guests` (name, team) | 3.6K |
| `teams` | 3.6K |
| `awards` | 3.5K |
| `stops` | 2.7K |
| One `settings` key | 2.5K |
| `challenges` | 2.4K |

PostgREST ran about 58K `set_config()` calls, one per request, so the app made about 58K Supabase requests in the month.

## Activity

| Hour (Pacific) | Awards | Undos | Photos | Other |
|---|---|---|---|---|
| Fri 7pm | 2 | | 10 | 2 bingo lines |
| Fri 8pm | 1 | | 1 | 4 bingo lines |
| Fri 9pm | 17 | 5 | 6 | Kells revealed 21:12 |
| Fri 10pm | 11 | 1 | 19 | Ground Kontrol revealed 22:20 |
| Fri 11pm | 16 | 1 | 6 | Shanghai Tunnel revealed 23:27 |
| Sat 12am to 2am | 2 | | 4 | |
| Sat 1pm to 2pm | | | 13 | |
| Sat 4pm | 1 | | | |
| Mon Dec 21, 10am | | | 24 | one guest, in 3 minutes |

- All 15 bingo cards had marks. Six got a line. None got a full card.
- 83 photos from 10 of 16 guests. None hidden. 28 uploaded more than a day after they were taken.
- 61 awards: 33 challenge, 21 placement, 4 bonus, 3 bingo.
- 0 failed PIN attempts and 0 lockouts.

## What we learned

1. **Polling is almost all the traffic.** Each open tab polls every 5 s (`lib/poll.ts`). Even with the poll cache, `settings` was read in full 9.4K times and `guests` 8K times, while the data barely changed. Function invocations (17.7K) were more than CDN requests (11.1K), and only 272 were ISR reads. At 16 guests this costs nothing. On a smaller quota or a bigger group, polling is the first thing to hit a limit.
2. **The database was never the bottleneck.** 108 s of query time in a month, under 1 ms per query. Time on a phone is the trips from Vercel `iad1` to Supabase, not the queries (see `docs/performance.md`).
3. **Admin undos were high.** About 7 of 49 awards on Friday were undone, 5 of them in the first hour at Kells. Find out if the award sheet makes mis-taps easy or if it was first-night confusion. The undo control was worth having.
4. **Photo uploads come late.** Only 10 of 16 guests uploaded. One guest uploaded 24 photos on Monday. Keep uploads open for some days after an event.
5. **Some safety nets were never used.** PIN lockout and the full-card bingo prize never triggered. Keep them, but they were not where the use was.
6. **Vercel Hobby keeps no usable history.** Turn on Web Analytics and Speed Insights (both free on Hobby) before an event, or export logs during it. Without them there are no page views, latency or error pages after the fact. Supabase kept data only because `pg_stat_statements` keeps running totals.
7. **Log ingestion is the quota to watch.** 63% of the Supabase free 1 GB, across both projects. The hosted test suite is the likely main cause (not checked).
