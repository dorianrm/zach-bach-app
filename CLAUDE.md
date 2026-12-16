# Zachelor Luis: working in this repo

@AGENTS.md

Bachelor-weekend site for Dec 18-19, 2026. Dorian builds it with an agent and runs it from a phone.

- **What to build:** `docs/implementation.md` is the source of truth (one thread per slice, T1 to T10). `docs/tech-spec.md` is the scope. Read the thread's section before you start.
- **Crawl plan:** `docs/crawl-plan.md`: stops, challenges, points and backups for the Friday crawl. Source for `content/crawl.ts`.
- **Edge cases:** `docs/edge-cases.md`. Add a row for every new edge case, and update the status when a test lands.
- **Status:** the Progress table in `docs/implementation.md` (T1 to T9 are live at `https://zach-bach-app.vercel.app`). Update it when a thread merges.
- **Inputs still owed by Dorian:** the Open questions list at the end of `docs/implementation.md` (real squads, crawl stops, bingo tiles). Build with placeholders and say so in the PR.

## Secrets

- Never print values from `.env.local` or `.env.test.local`. Check them by key name or format only (grep, or node printing lengths).
- Never put the real `EVENT_CODE` in a URL, a command or a browser navigation. For local checks, run a server with a throwaway code (the e2e suite uses `e2e-event-code`).
- Dorian types the admin PIN. Never ask for it or type it. `npm run hash-admin-pin` reads it from stdin in Dorian's own terminal.
- Vercel env vars apply only to new builds. Redeploy after a change.

## Database

- Two hosted Supabase projects: the real one (`.env.local`, also used by Vercel previews) and a test one (`.env.test.local`, used only by `npm run e2e:hosted`). Plain `npm run e2e` uses a local Supabase stack on this Mac instead. See "Tests".
- This project turns off automatic API grants. Every new table needs RLS on, no policies, and `grant select, insert, update, delete ... to service_role`. Every new function needs `revoke execute ... from public, anon, authenticated` and `grant execute ... to service_role`. The local stack has the same rule (`auto_expose_new_tables: false`), so a missing grant fails the local suite with "permission denied".
- `npm run seed` loads `content/guests.ts` into the real database. It deletes rows that are no longer in content, so ask before running it.
- To unlock Dorian from a phone, Dorian runs a saved SQL snippet in Supabase (clears `failed_attempts`, `locked_until`, `admin_failed_attempts`, `admin_locked_until`).

### Migrations

The agent can run DDL on the local stack, never on the hosted projects.

1. Write the migration in `supabase/migrations/NNNN_name.sql` (your track's reserved number).
2. Apply it locally: `supabase migration up`. If you edit a migration that already ran locally, reset both stacks instead (`supabase db reset`, then `supabase db reset --workdir .e2e-stack-2`): `migration up` skips migrations it has applied, so the local database would keep the old version.
3. If it changes a table that has rows, rehearse it on data: `supabase db reset --version <previous>`, add rows with SQL (`docker exec supabase_db_zach-bach-app psql -U postgres -c "insert ..."`), then `supabase migration up`. Do not use `npm run e2e` to add the rows: its setup applies the new migration first. An empty table hides errors like a new `not null` column.
4. Run the full local suite.
5. Ask Dorian to paste it into the SQL editor of **both** hosted projects. Check it landed with a read through supabase-js.
6. Run `npm run e2e:hosted` once (see "When to run the hosted suite").

## Tests

| Command | What | Time |
|---|---|---|
| `npm test` | Vitest, `lib/**/*.test.ts` only | about 1 s |
| `npm run e2e` | Playwright, full suite, two local Supabase stacks, two workers. The default. | about 2 min |
| `npm run e2e:hosted` | Same suite against the hosted test project | about 10 min |

Both e2e commands run on iPhone 16 (WebKit) and Pixel 9 (Chromium). They build once and start one server per worker (ports 3020 and 3021 locally, 3020 only for hosted) with test-only env (`e2e/env.ts`), and load fixtures into each test database.

### When to run what

- Before each push: `npx tsc --noEmit`, `npx eslint` on the changed files and `npm test`.
- When a PR is about to merge: `npm run e2e`, the full suite on both devices, after a rebase on `main`.
- A quick e2e check, only when Dorian asks: one file on one device, `npm run e2e -- e2e/crawl.spec.ts --project=iphone`. It skips the other files, so shared code (`proxy.ts`, `lib/`, `e2e/helpers.ts`) can break a page it never opens.

### The local stack (default)

- The Supabase CLI runs Postgres, PostgREST, Storage and Auth in Docker (Colima). Config: `supabase/config.jsonc`. Database calls take a few ms instead of about 300 ms to the hosted project.
- Two stacks, one per Playwright worker: stack 1 from `supabase/` (ports 543xx) and stack 2 from `.e2e-stack-2/` (ports 544xx, gitignored). `npm run db:start` rebuilds stack 2's folder from `supabase/` on every start: same config, pins and migrations. Each worker uses only its own stack and server (`TEST_PARALLEL_INDEX`), so tests never share data and two files run at a time. Hosted runs use one worker, because the hosted test project is one database.
- To run a Supabase CLI command on stack 2, add `--workdir .e2e-stack-2`. The e2e setup applies new migrations to both stacks. `supabase db reset` after editing a migration resets only stack 1: run `supabase db reset --workdir .e2e-stack-2` too.
- Before a run: `colima start`, then `npm run db:start` (about 20 s for both stacks). After: `colima stop` stops everything. If a stack is not running, the suite stops and says which one.
- Always start with `npm run db:start` (`scripts/db-start.sh`), not plain `supabase start`. It first creates each stack's Docker network bound to `127.0.0.1`, so the databases are not reachable from the local network. Plain `supabase start` listens on every interface, and does not start stack 2.
- The suite accepts only a `127.0.0.1` or `localhost` URL, so a local run never touches a hosted database.
- The e2e setup runs `supabase migration up` before it loads fixtures, so new migration files are applied by themselves.
- The two stacks are per Mac. Every worktree shares them, so a migration from one branch stays applied when another branch runs. If a stack has a migration this branch lacks, `migration up` fails with `MigrationMissingLocalError`, and the e2e setup resets that stack to this branch's migrations (`supabase db reset`). The other branch's next run applies its migration again. Together the stacks use about 2 to 4 GB of RAM.
- One lock per Mac guards the stacks and ports 3020 and 3021: `/tmp/zach-bach-app-e2e.lock` (`scripts/e2e-lock.sh`). `npm run e2e`, `npm run e2e:hosted` and `npm run db:start` take it, and release it on exit, also on Ctrl-C or a failure. `playwright.config.ts` refuses to load without it, so always go through npm, never `npx playwright test`.
- A worktree that never ran `npm run db:start` has no `.e2e-stack-2/` folder. The e2e setup writes it (`scripts/e2e-stack-dir.sh`), so the CLI finds the running stack 2.
- PostgREST and Storage are pinned to the hosted test project's versions in `supabase/.temp/rest-version` and `supabase/.temp/storage-version`. Postgres follows `db.major_version` in `supabase/config.jsonc`. When Supabase upgrades the hosted project (Dashboard > Settings > Infrastructure), update the pins. After `brew upgrade supabase`, run the full local suite once.
- One-time setup per Mac: `brew install supabase/tap/supabase colima docker`, then `network.hostAddresses: true` in `~/.colima/default/colima.yaml`.

### When to run the hosted suite

`npm run e2e:hosted` runs only by hand, and only in these cases. It is not part of a normal merge.

- The PR adds or changes a migration. Run it after Dorian pastes the migration into the hosted test project. It catches settings and data that exist only on hosted.
- The PR changes Storage: the bucket, uploads or signed URLs (`lib/uploads.ts`, `lib/photos.ts`, `app/(guest)/photos/`, `app/admin/photos/`). Hosted Storage has its own CORS, TLS and limits.
- The PR upgrades `@supabase/supabase-js`, or changes how the app connects (`lib/db.ts`).
- A test passes locally but the bug shows on the deployed site, or the two setups disagree.
- Once before the weekend (Dec 18-19), as a final check.

It refuses to run if `.env.test.local` points at the real database. Put the run in the PR's "Before merge" checklist.

### What the local stack cannot catch

- Hosted-only behavior: Storage CORS and TLS, network delay, settings changed by hand in the dashboard. The hosted suite covers these.
- Races that only show on a slow network: local calls are fast. Real phones on cell data are slower than both setups.
- The deployed Vercel build (previews sit behind Vercel login and use the real database) and other phone apps (Calendar). Those are Dorian's phone checks.

### Writing e2e tests

- Tag a test `{ tag: '@one-device' }` when it checks a server rule and only opens pages (access checks, the gate, `/api/state`, database-only tests). It then runs on iPhone only. Anything that taps, uploads, polls, checks layout or takes a screenshot runs on both devices.
- New tables need fixture and reset updates in `e2e/db.ts`.
- `E2E_INSECURE_COOKIES=1` exists only for the test server, because WebKit refuses `Secure` cookies on `http://localhost`. Never set it in Vercel.
- Wait for a server action's POST before the next step (`submitAction` in `e2e/helpers.ts`), or the navigation aborts it.
- Screenshots go to `test-results/screens/`. Take viewport shots, not full-page (full-page misplaces the fixed tab bar).

## Next.js 16 quirks

- Cache Components is on. `export const dynamic` is not allowed: call `await connection()` instead. Dynamic reads (cookies, database) go inside `<Suspense>`.
- Middleware is `proxy.ts` (Node runtime). It gates every page behind the `event` cookie, except `/api/health`, the link-preview image and build assets.
- `refresh()` comes from `next/cache`. `PageProps<'/route'>` types are generated by the build.
- After switching branches, stale `.next/types` break `tsc`. Run `rm -rf .next && npm run build`.
- Next.js expands `$NAME` in `.env` files, so stored hashes use `:` separators.

## UI conventions

- Tokens only (`app/globals.css`), never raw hex in components. The default Tailwind palette is removed.
- **Phone-first admin.** On Dec 18-19 Dorian has only a phone, so code, SQL and env changes are out of reach. Put every control he might need on the night on an admin page (switches, edits, undo, resets), not in `content/`, a migration or an env var. See "Phone-first admin" in `docs/implementation.md`.
- The Me tab (`/more`, tab id `more`, shown as "Me") shows the name grid when signed out. Signed in, it has guest links, then an "Organizer" section (only for `is_admin`) with one link per admin page. Add every new admin page to `lib/organizer.ts`: the Me tab lists from it. `/admin` is only the PIN prompt and lists nothing. Admin pages call `requireAdmin('/admin/...')`, so the 12-hour PIN prompt returns there. Pages reached from More use `<PageShell active="more">`.
- Check new screens at phone size (375 to 393 points wide). The fixed tab bar must never hide a primary button.

## Parallel sessions

The remaining threads run as three tracks (Crawl, Bingo, Gallery). See "Parallel tracks" in `docs/implementation.md` for the order, the reserved migration numbers and the shared files.

- One session per track, each in its own worktree and branch. `.worktreeinclude` copies `.env.local` and `.env.test.local` into new worktrees. If a worktree has no env files, stop and say so.
- Use only your track's reserved migration number. Do not edit another track's files beyond the shared ones listed there.
- **One e2e run at a time.** All tracks share the two local stacks, the hosted test project and ports 3020 and 3021, and the suite wipes the test guests. The e2e lock enforces this (see "The local stack"). If another run holds it, `npm run e2e` stops at once and names that run's worktree and start time. Wait for it to finish, then run again. A lock left by a killed run is removed by the next run, because its PID is dead.
- A run with dozens of fast failures across unrelated files usually means a stack was reset mid-run. Rerun before you debug.
- A manual `supabase db reset` does not take the lock. Before one, check that `/tmp/zach-bach-app-e2e.lock` does not exist.
- Before merging, rebase on `main` and run `npm run e2e` once more.
- Migrations still need Dorian to paste them into both hosted projects. Batch them: tell Dorian as soon as a migration file is final.

## Git and PRs

- Repo: `dorianrm/zach-bach-app` (Dorian's personal GitHub). The local git config holds the noreply email. Never use a work email.
- One branch and one draft PR per thread. Conventional, atomic commits. Never push to `main`.
- Ask before committing, pushing, editing a PR description or merging.
- Every PR adds one entry to `CHANGELOG.md` in the same PR. The rules are at the top of that file. After a rebase, move the entry to the merge date if it changed.
- The PR description ends with a "Before merge" checklist (migrations applied, `npm run e2e:hosted` if the PR needs it, env vars, phone checks, `CHANGELOG.md` entry).
- PRs merge with a merge commit. Vercel deploys `main` to production.
