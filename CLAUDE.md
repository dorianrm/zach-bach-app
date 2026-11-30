# Zachelor Luis: working in this repo

@AGENTS.md

Bachelor-weekend site for Dec 18-19, 2026. Dorian builds it with an agent and runs it from a phone.

- **What to build:** `docs/implementation.md` is the source of truth (one thread per slice, T1 to T10). `docs/tech-spec.md` is the scope. Read the thread's section before you start.
- **Edge cases:** `docs/edge-cases.md`. Add a row for every new edge case, and update the status when a test lands.
- **Status:** the Progress table in `docs/implementation.md` (T1 to T9 are live at `https://zach-bach-app.vercel.app`). Update it when a thread merges.
- **Inputs still owed by Dorian:** the Open questions list at the end of `docs/implementation.md` (real squads, crawl stops, bingo tiles). Build with placeholders and say so in the PR.

## Secrets

- Never print values from `.env.local` or `.env.test.local`. Check them by key name or format only (grep, or node printing lengths).
- Never put the real `EVENT_CODE` in a URL, a command or a browser navigation. For local checks, run a server with a throwaway code (the e2e suite uses `e2e-event-code`).
- Dorian types the admin PIN. Never ask for it or type it. `npm run hash-admin-pin` reads it from stdin in Dorian's own terminal.
- Vercel env vars apply only to new builds. Redeploy after a change.

## Database

- Two Supabase projects: the real one (`.env.local`, also used by Vercel previews) and a test one (`.env.test.local`, used by `npm run e2e:hosted`). Plain `npm run e2e` uses a local Supabase stack in Docker (`supabase/config.jsonc`).
- The agent cannot run DDL on the hosted projects. Write the migration in `supabase/migrations/NNNN_name.sql` and test it on the local stack first: `supabase migration up`. For a change to a table that has rows, rehearse it on data: `supabase db reset --version <previous>`, add rows, then `supabase migration up`.
- After editing a migration that already ran locally, run `supabase db reset`. `supabase migration up` (also run by the e2e setup) skips migrations it has applied, so the local database would keep the old version.
- Then ask Dorian to paste it into the SQL editor of **both** hosted projects. Check it landed with a read through supabase-js.
- This project turns off automatic API grants. Every new table needs RLS on, no policies, and `grant select, insert, update, delete ... to service_role`. Every new function needs `revoke execute ... from public, anon, authenticated` and `grant execute ... to service_role`.
- `npm run seed` loads `content/guests.ts` into the real database. It deletes rows that are no longer in content, so ask before running it.
- To unlock Dorian from a phone, Dorian runs a saved SQL snippet in Supabase (clears `failed_attempts`, `locked_until`, `admin_failed_attempts`, `admin_locked_until`).

## Tests

- `npm test`: Vitest, `lib/**/*.test.ts` only.
- `npm run e2e`: Playwright on iPhone 16 (WebKit) and Pixel 9 (Chromium). It builds and starts its own server on port 3020 with test-only env (`e2e/env.ts`), applies new migrations to the local stack and loads fixtures. About 4 minutes.
- Start the local stack first: `colima start`, then `supabase start` (about 12 s). `colima stop` stops both. The stack accepts only `127.0.0.1` or `localhost`, so a local run never touches a hosted database.
- `npm run e2e:hosted` runs against the hosted test project instead (about 10 minutes). Run it once before merging a PR that changes a migration or Storage, after Dorian pastes the migration. It refuses to run if `.env.test.local` points at the real database.
- The local stack matches the hosted projects: no automatic API grants (`auto_expose_new_tables: false`), so a missing grant fails locally too. PostgREST and Storage are pinned to the hosted versions in `supabase/.temp/rest-version` and `storage-version`. Update them when Supabase upgrades the hosted project.
- Run e2e only when a PR is about to merge: the full suite on both devices, after a rebase on `main` (about 4 minutes locally). Before each push, run `npx tsc --noEmit`, `npx eslint` on the changed files and `npm test`.
- Run a quick e2e check only when Dorian asks: one file on one device, `npx playwright test e2e/crawl.spec.ts --project=iphone`. It skips the other files, so shared code (`proxy.ts`, `lib/`, `e2e/helpers.ts`) can break a page it never opens.
- Tag a test `{ tag: '@one-device' }` when it checks a server rule and only opens pages (access checks, the gate, `/api/state`, database-only tests). It then runs on iPhone only. Anything that taps, uploads, polls, checks layout or takes a screenshot runs on both devices.
- New tables need fixture and reset updates in `e2e/db.ts`.
- `E2E_INSECURE_COOKIES=1` exists only for the test server, because WebKit refuses `Secure` cookies on `http://localhost`. Never set it in Vercel.
- Wait for a server action's POST before the next step (`submitAction` in `e2e/helpers.ts`), or the navigation aborts it.
- Screenshots go to `test-results/screens/`. Take viewport shots, not full-page (full-page misplaces the fixed tab bar).
- What tests cannot cover: the deployed Vercel build (previews sit behind Vercel login and use the real database) and other phone apps (Calendar). Those are Dorian's phone checks.

## Next.js 16 quirks

- Cache Components is on. `export const dynamic` is not allowed: call `await connection()` instead. Dynamic reads (cookies, database) go inside `<Suspense>`.
- Middleware is `proxy.ts` (Node runtime). It gates every page behind the `event` cookie, except `/api/health`, the link-preview image and build assets.
- `refresh()` comes from `next/cache`. `PageProps<'/route'>` types are generated by the build.
- After switching branches, stale `.next/types` break `tsc`. Run `rm -rf .next && npm run build`.
- Next.js expands `$NAME` in `.env` files, so stored hashes use `:` separators.

## UI conventions

- Tokens only (`app/globals.css`), never raw hex in components. The default Tailwind palette is removed.
- **Phone-first admin.** On Dec 18-19 Dorian has only a phone, so code, SQL and env changes are out of reach. Put every control he might need on the night on an admin page (switches, edits, undo, resets), not in `content/`, a migration or an env var. See "Phone-first admin" in `docs/implementation.md`.
- The Me tab (`/more`, tab id `more`, shown as "Me") shows the name grid when signed out. Signed in, it has guest links, then an "Organizer" section (only for `is_admin`) with one link per admin page. Add every new admin page to `lib/organizer.ts`: More and `/admin` both list from it. Admin pages call `requireAdmin('/admin/...')`, so the 12-hour PIN prompt returns there. Pages reached from More use `<PageShell active="more">`.
- Check new screens at phone size (375 to 393 points wide). The fixed tab bar must never hide a primary button.

## Parallel sessions

The remaining threads run as three tracks (Crawl, Bingo, Gallery). See "Parallel tracks" in `docs/implementation.md` for the order, the reserved migration numbers and the shared files.

- One session per track, each in its own worktree and branch. `.worktreeinclude` copies `.env.local` and `.env.test.local` into new worktrees. If a worktree has no env files, stop and say so.
- Use only your track's reserved migration number. Do not edit another track's files beyond the shared ones listed there.
- **One e2e run at a time.** All tracks share the local stack (one per Mac), the hosted test project and port 3020, and the suite wipes the test guests. Before `npm run e2e`, check that no other run is going (`pgrep -f "playwright test"`). If one is, wait for it to finish.
- Before merging, rebase on `main` and run the full e2e suite once more.
- Migrations still need Dorian to paste them into both projects. Batch them: tell Dorian as soon as a migration file is final.

## Git and PRs

- Repo: `dorianrm/zach-bach-app` (Dorian's personal GitHub). The local git config holds the noreply email. Never use a work email.
- One branch and one draft PR per thread. Conventional, atomic commits. Never push to `main`.
- Ask before committing, pushing, editing a PR description or merging.
- The PR description ends with a "Before merge" checklist (migrations applied, env vars, phone checks).
- PRs merge with a merge commit. Vercel deploys `main` to production.
