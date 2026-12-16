# Zach Bach Weekend Site: Implementation

Last updated: Wed Nov 25, 2026 (rev 4). Owner: Dorian.
This file is the source of truth. Scope lives in `docs/tech-spec.md`. Claude owns design and build choices. Dorian reviews and deploys. The visual design lives in the Design section.

## How this doc is organized

- **Milestones** are dated checkpoints tied to Dec 18. Each one has a go/no-go: if it is not working by its date, that feature falls back to paper.
- **Steel threads** are the thin, end-to-end slices inside each milestone: phone UI, server action, database, deployed. Each thread fits one code-tab session: build, deploy, check on a phone, commit.
- Each thread adds only the schema, routes, and env vars it needs. Nothing is built ahead of the thread that uses it.
- If time runs out, stop after the last finished thread. The site still works.

## Plan at a glance

| Milestone | Date | Threads | If missed |
| --- | --- | --- | --- |
| M1: Link goes out | Dec 1 | T1 Deploy + itinerary | Send the itinerary as a group chat message |
| M2: Crawl ready | Dec 6 | T2 Join with name + PIN · T3 Reveal teams + scoreboard · T4 Award + undo · T5 Stops, placements, bonus, final | Paper passports and Zach's tally |
| M3: Bingo ready | Dec 10 | T6 Card + mark · T7 Win + head start | Printed bingo cards |
| M4: Gallery ready | Dec 14 | T8 Upload + view · T9 Tags, filter, delete, hide | Shared Google Photos album |
| Freeze | Dec 16 | T10 Testing and dry run | Ship what passed, cut the rest |

### Progress

Update this table when a thread's PR merges.

| Thread | Status | PR |
| --- | --- | --- |
| T1 Deploy + itinerary | Live | #1 |
| T2 Join with name + PIN | Live | #2 |
| Calendar picker (extra, T1 area) | Live | #3 |
| T3 Reveal teams + scoreboard | Live. Real teams not set yet. | #5 |
| T4 Award + undo | Live | #7 |
| T5 Stops, placements, bonus, final | Live. Placeholder stops, real ones not set yet. | #9 |
| T6 Card + mark | Live. Final 24 tiles set. Booking manager checks still owed. | #8 |
| T7 Win + head start | Live | #11 |
| Bingo blackout (extra, T7 area) | Live | #31 |
| Itinerary edits on Plan admin (extra, T1 area) | Live | #37 |
| Bingo call order + hand-given places (extra, T7 area) | In progress | #35 |
| Crawl admin redesign (extra, T5 area) | In progress | |
| Crawl recap after Locked (extra, T5 area) | Live | #66 |
| T8 Upload + view | Live. Uploads open Dec 18 to 27 (Photos admin switch). | #10 |
| T9 Tags, filter, delete, hide | Live. Includes a per-guest upload block (Photos admin). | #12, #18 |
| T10 Testing and dry run | Not started | |

### Parallel tracks

After T3, the remaining threads form three tracks that can be built at the same time, one agent session per track, each in its own git worktree and branch:

| Track | Threads, in order | Needs | Migrations |
| --- | --- | --- | --- |
| Crawl | T4, then T5 | T3 | T5: `0005`, challenge types: `0017`, tab redesign (stop note, hunt items): `0018`, admin redesign (seed keeps admin edits): `0019`, stop on/off switch: `0020`, challenge on/off switch: `0021` |
| Bingo | T6, then T7 | T2. T7 also writes `awards` (T3). | T6: `0006`, T7: `0008`, blackout: `0009`, call order: `0010`, place shift: `0011`, Zach plays: `0012`, drop plays_bingo: `0013` |
| Gallery | T8, then T9 | T2 | T8: `0007` |
| Fixes | Bug fixes after the tracks | | PIN try lock: `0014`, photo counts: `0015`, blackout take-back: `0016` |

T10 runs last, after all three tracks merge.

- Migration numbers are reserved above, so tracks never pick the same number. A track that needs another migration takes the next free number and adds it here in the same PR.
- Files more than one track touches: `components/TabBar.tsx` (each track flips its own `ready` flag), `lib/organizer.ts`, `app/api/state/route.ts` and `lib/crawl.ts` (state fields), `e2e/db.ts` (fixtures and resets), `docs/edge-cases.md`, this file. Keep edits there small, and rebase on `main` before merging.
- Each track merges one thread at a time. After any merge, the other tracks rebase on `main`.

Why this order:

- T1 proves the whole path (repo, Vercel, Supabase, a real page) before any feature logic.
- T2 sits in M2 because the crawl admin is the first thing that needs identity.
- The crawl ships before bingo because bingo writes into the scoreboard.
- The gallery ships last because nothing depends on it and uploads open only on Dec 18.

## Conventions

Rules every thread follows. No schema lives here.

### Stack

| Area | Choice | Why |
| --- | --- | --- |
| Framework | Next.js (App Router), TypeScript | Server components for reads, server actions for writes |
| Styling | Tailwind CSS | Tokens and components in the Design section |
| Database | Supabase Postgres | SQL migrations in the repo |
| Files | Supabase Storage, private bucket | Signed URLs, no public access |
| Sessions | Signed JWT in an httpOnly cookie (`jose`) | No auth provider needed |
| Crypto | Node `crypto` | AES-256-GCM for guest PINs, `scrypt` for the admin PIN |
| Tests | Vitest, Playwright | Vitest for logic that can fail quietly. Playwright e2e on iPhone (WebKit) and Android (Chromium) against a local Supabase stack (Docker), or the hosted test project with `npm run e2e:hosted` |
| Hosting | Vercel Hobby, deploy on push to `main` | Preview URL for every branch |

### Repo layout

```text
app/
  gate/            "Ask Dorian for the link"   (T2)
  join/            name picker + PIN            (T2)
  more/            links to join, admin and organizer pages
  (guest)/         itinerary, crawl, bingo, photos
  admin/           admin login and controls     (T2+)
  api/             state, calendar.ics, health
proxy.ts           event-code gate on every page
components/        base components from the Design section
content/           files only Dorian edits: itinerary, crawl, tiles, guests
lib/               db, session, pin, time helpers
scripts/           one-off tools, e.g. hash-admin-pin
supabase/
  migrations/      one migration per thread that adds schema
  seed.ts          loads content/ into the database
e2e/               Playwright specs, fixtures, test-only env
docs/
  tech-spec.md
  implementation.md
  edge-cases.md    every known edge case and how it is tested
CLAUDE.md          how to work in this repo (secrets, migrations, tests)
```

### Rules

- The browser never talks to the database. All reads and writes go through server code with the service role key. Photo upload uses short-lived signed upload URLs (T8).
- Row Level Security is on for every table, with no policies. The anon key can read nothing.
- Content that only Dorian edits lives in `content/`. Edit, push, deploy. Rows that other rows point at (guests, teams, stops, challenges) are seeded from `content/`.
- Every server action calls `requireGuest()` or `requireAdmin()` first (from T2 on).
- **Phone-first admin.** During the weekend Dorian has only a phone: no code changes, no SQL, no Vercel env edits. Anything he might need to change or fix on the night is an admin page control (a switch, an edit, an undo, a reset), not a content edit, a migration or an env var. Each thread asks "what would Dorian need to change here on Dec 18-19?" and builds that into its admin page.
- All times render in `America/Los_Angeles`, whatever the phone's time zone.
- Live data reaches guests by polling `GET /api/state` every 5 s while the tab is visible (from T3 on). Admin actions return the new state, so the admin screen updates at once.
- Each thread ends with: migration applied, deployed to Vercel, checked on a real phone, committed.

## Design

Palette "Dusk", picked Nov 29 after trying it on a preview, from the directions canvas (https://claude.ai/artifact/VNGoYeuRyiQULPnJC351uv). It replaced "Twilight" (Nov 28). The first palette, "Cobalt night" (Nov 25), is on the earlier canvas (https://claude.ai/artifact/Gc77KtHiRPGu1FttjEFmUR).

### Direction

- **Name:** "Zachelor Luis" (Zach Luis + bachelor), picked Nov 28. Subtitle "Zach's bachelor weekend." Before that the site was "Zach Attack", from his handle.
- **Dark theme for night use, on the lighter side.** Deep indigo, not black. Bright text and vivid accents so nothing is hard to read in a bar.
- **Header:** deep indigo with a strong violet and blue glow that drifts slowly. The full header (title, dates, countdown) is on Plan and the gate only. Every other page gets a compact header, so content starts higher.
- **Two accents, two jobs.** Cobalt is for things you tap (links, map addresses, the active tab). Yellow is for what matters now: times, "Now", your team's score, marked bingo squares. Primary buttons are a blue-to-violet gradient with white text (`bg-primary text-hero-text`). Section labels stay quiet in muted lavender-gray.
- **Crawl points pills.** On Crawl, a pill's color says how a challenge scores: cobalt `3·2·1` for team vs team, yellow `+1` for open points, red `1st +3` for first-to bounties. Only the pills carry these colors. Section titles stay muted, icons that do nothing on tap stay muted, and map buttons on a hero card are soft white (`bg-hero-text/15`), like Plan's Directions. Mid-crawl, the stop card, Team vs team and Open points here form one block (12 px gaps inside, the page's 32 px around it), so a stop reads as one unit.
- **Raised cards.** Rounder corners (20px), a thin outline, a faint top light and a soft violet shadow, so cards separate from the page.
- **Plan has two states.** Before the weekend: countdown tiles, Add to calendar, and the full itinerary as a timeline (big day headings, a dot per event). From the first start to the last end, by the phone's clock: a live view with a big Now card (or Next up between events), Up next, the guest's tiles (team, bingo, latest photo), a short weekend timeline, and the full plan one tap away. After the weekend it goes back to the itinerary. On Plan admin (`/admin/plan`), Dorian can force either view (Live, Itinerary) or leave it on Auto (`settings.plan_view`, no row means Auto). Plan admin also edits each event's start, end, place and address (`settings.itinerary_edits`, keyed by card tag, on top of `content/itinerary.ts`). Plan, the live window, the live dot, the calendar file and the photo tag guess all follow. Reset puts back the content's values.
- **Mature, lightly themed.** Airsoft is the "Final round." Teams are "teams." No game UI chrome, no "OBJ" or "Operation" language.
- **Palette source:** Zach's colorway (cobalt, from his Tacoma and a custom controller), warmed toward indigo and violet for a night out.

### Tokens

Defined once in `app/globals.css` with a Tailwind `@theme` block. Pages use token names only, never raw hex.

| Token | Value | Use |
| --- | --- | --- |
| `--color-hero` | `#2f2a7a` | Header, top of the fade |
| `--color-hero-deep` | `#241f62` | Header, bottom of the fade |
| `--color-hero-light` | `#5b7cff` | Blue light drifting on the header |
| `--color-glow` | `#8b5cf6` | Violet glow on the header and card shadows |
| `--color-hero-text` | `#ffffff` | Title on the header |
| `--color-hero-muted` | `#e2ddff` | Date and updated stamp on the header |
| `--color-bg` | `#1c1b3a` | Page background |
| `--color-card` | `#2a2850` | Event cards and panels |
| `--color-bar` | `#19183a` | Tab bar |
| `--color-line` | `#3e3c68` | Dividers, card outlines, outline buttons |
| `--color-text` | `#f7f5ff` | Headings |
| `--color-body` | `#dedbf2` | Body text, other teams' scores |
| `--color-muted` | `#b0acd0` | Section labels, small details, inactive tabs |
| `--color-link` | `#a9bdff` | Links, active tab |
| `--color-primary-from` | `#4a63f0` | Primary button gradient, start |
| `--color-primary-to` | `#7b45e0` | Primary button gradient, end (white text on both passes 4.5:1) |
| `--color-highlight` | `#ffd84d` | Times, "Now", your team's score, marked bingo squares, toasts |
| `--color-on-highlight` | `#14161a` | Text on yellow |
| `--color-live` | `#ff6b6b` | The LIVE badge on Plan during the weekend, live dots on Crawl, first-to bounty pills |

`--radius-xl` is 20px, so every `rounded-xl` card and photo thumbnail matches. All text pairs pass 4.5:1 contrast.

Team colors are data in the `teams` table, not tokens.

### Type

Fonts load with `next/font/google`, so there is no layout shift.

| Role | Font | Size / weight |
| --- | --- | --- |
| Site title | Archivo, 75% width | 48px / 700, uppercase (32px in the compact header) |
| Event time | Archivo, 75% width | 34px / 700, `--color-highlight` |
| Event title | Archivo | 20px / 600 |
| Body | Archivo | 15px / 400, line height 1.5 |
| Meta (cost, address) | Archivo | 13-14px |
| Section label | Archivo | 13px / 600, uppercase, 0.16em tracking |
| Numbers, updated stamp | JetBrains Mono | 12px / 500 |

### Shape and spacing

- Cards: 12px radius, 18px padding, no border. 12px gap between cards.
- The "Now" card: 2px `--color-highlight` border.
- Buttons and tags: fully rounded.
- Page side padding: 24px. Tap targets: 44px minimum.

### Components

Build these first in T1, then build every page from them.

| Component | What it is |
| --- | --- |
| `PageShell` | Header band, content area, and `TabBar` |
| `ModeSwitch` | An admin switch in one row: one tap per state, the current one in yellow, and one line under it for what that state means. Bingo, Crawl and Photos all use Hidden, Open, Locked. Plan uses Auto, Live, Itinerary, because it picks a view by the clock. Crawl's answers show as a toast, because Locked can be refused on a tie. Short labels only, so three fit at 375 points. |
| `SoonCard` | What Crawl, Bingo and Photos show before Dorian opens them: one card with the "soon" line in bold and a one-line hint of the event under it. Each hint is a `teaser` in its content file (`content/crawl.ts`, `content/bingo-tiles.ts`, `content/photos.ts`). |
| `GuestsSee`, `AdminGroup` | Admin page layout (`components/AdminGroup.tsx`). `GuestsSee` is a darker tray with a border around the page switch: what every guest sees. `AdminGroup` puts a small uppercase heading over each group of organizer tools. Every admin page with a switch uses the tray, except Crawl admin's Live tab: there the switch stands alone and quiet (`ModeSwitch quiet`, the line under it for screen readers only), so the current stop stays on the first screen. Bingo admin: Check cards, Reset. Crawl admin Live: Give points, then More (+/- points, Reset, Full reset). Photos admin: Uploaders, Gallery, Reset. Plan admin: Times and places (the itinerary editor). |
| `TabBar` | Plan, Bingo, Crawl, Photos, Me (the order of the night: dinner bingo, then the crawl). Active tab in `--color-link`. A yellow "Soon" pill sits on each tab Dorian has not opened yet: Crawl while it is Hidden, Bingo while it is Hidden, Photos while it is Hidden (`TabBarLoader`, one settings read per page load). Me (`/more`, id `more`) shows the name grid when signed out, "Change PIN" (not for Dorian), "Switch guest" and "Sign out" when signed in and, for Dorian, an Organizer section with one link per admin page, in tab bar order (`lib/organizer.ts`). |
| `DayHeading` | Yellow uppercase section label |
| `EventCard` | Time column plus body. `now` variant adds the yellow border and a "Now" tag. |
| `Button` | `primary` (yellow, dark text) and `secondary` (outline in `--color-line`) |
| `Tag` | Small rounded label, such as "Now" or "Final round" |
| `TeamChip` | Team color dot plus team name. Color comes from the database. |
| `Banner` | Full-width notice, such as bingo winners |
| `Recap` | The Crawl tab after Locked (`app/(guest)/crawl/Recap.tsx`, stats from `lib/recap.ts`). The winner in a hero card in the team color, a podium (2nd, 1st, 3rd), the race (running totals at Start and after each stop), the night in numbers, awards, and one folded card per team (the guest's own starts open). The points feed follows. |

### Rules

- No raw hex in pages or components. Tokens only.
- Every text and background pair passes 4.5:1 contrast. Check new pairs before adding them.
- Yellow is never used for links. Cobalt is never used for highlights.
- Dark only in v1. No light theme.
- No game franchise names, logos, or lookalike fonts. No employer names.

## M1: Link goes out (Dec 1)

If missed: send the itinerary as a group chat message.

### T1: Deploy + itinerary

**Slice:** a static itinerary page, deployed on Vercel, plus a health route that reads Supabase.

**Adds**

- Next.js app with Tailwind, pushed to the repo
- Design tokens, fonts, and the base components from the Design section, built before any page
- Vercel project connected to `main`
- Supabase project. Migration `0001`: a `settings` table (`key`, `value` jsonb), with RLS on.
- `lib/db.ts` with the server-only Supabase client
- `GET /api/health`: reads one `settings` row and returns ok
- Daily Vercel cron on `/api/health`. A free Supabase project pauses after 1 week without traffic, so this keeps it awake while guests still upload after the weekend.
- `content/itinerary.ts` and the `/` page
- `GET /api/calendar.ics`, with `?events=` to keep only picked cards (by tag)
- Env vars: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`

**Itinerary content shape**

```ts
type Card = {
  day: 'fri' | 'sat';
  title: string;
  start?: string;      // '2026-12-18T19:00', Pacific. Omit for TBD.
  end?: string;
  endApprox?: boolean; // shows the end as '~1:00 AM'
  timeHint?: string;   // shown under 'TBD', e.g. 'afternoon'
  label?: string;      // highlighted next to the number, e.g. 'Final round'
  place?: string;
  address?: string;    // map link is built from this
  description?: string;
  gettingThere?: string;
  bring?: string;
  cost?: string;       // shown with '(estimate)'
  arriveEarly?: string;
  notes?: string[];    // ID, waivers, shoes
  tag: string;         // gallery tag, e.g. 'Dinner' (used in T9)
};
```

**Behavior**

- Cards grouped by day. A card shows only the fields that are filled in.
- "Happening now": the client compares Pacific time to each card's start and end. A card with no end is "now" until the next card starts.
- Map link: `https://maps.google.com/?q=` plus the encoded address.
- Link preview: title, description, and a static image through Next.js `metadata`.
- "Last updated": a `lastUpdated` constant in `content/itinerary.ts`. Bump it on every edit.
- Calendar file: every card with a start time. TBD cards are left out.
- Add to calendar: one button opens a sheet. The guest ticks the events they attend, then picks a calendar. Apple Calendar: one file holds every ticked event. Google Calendar: a Google link holds one event, so the button opens the ticked events one at a time ("1 of 2").
- The crawl card lists no stops. The crawl hub owns them (T5).
- No login in this thread. Until T2, anyone with the link can see the page. The risk is low: times and addresses only.

**Done when**

- The itinerary loads on a phone from the Vercel URL and matches board E of the mockup
- `/api/health` returns ok from Supabase
- The calendar file opens on iPhone and Android
- The link is ready for the group chat

**Thickens later:** T2 puts the page behind the event code.

## M2: Crawl ready (Dec 6)

If missed: paper passports for the route and challenges, and Zach's tally sheet for scores.

### T2: Join with name + PIN

**Slice:** a guest picks their name, sets a PIN, and stays logged in. Dorian logs in as admin.

**Adds**

- Migration `0002`: `teams` (`id`, `name`, `color`, `sort`) and `guests` (`id`, `name` unique, `team_id`, `pin_enc`, `failed_attempts`, `locked_until`, `is_admin`, `plays_bingo`, dropped in `0013`)
- `content/guests.ts` and `supabase/seed.ts` for guests and teams. Placeholder names until the real list arrives.
- Migration `0003`: `admin_failed_attempts` and `admin_locked_until` on `guests`, for the organizer's admin re-prompt
- `lib/session.ts`, `lib/pin.ts`
- Middleware: no `event` cookie means an "Ask Dorian for the link" page
- `/join`, `/admin` login, `/admin/pins`
- Env vars: `EVENT_CODE`, `SESSION_SECRET`, `PIN_ENCRYPTION_KEY`, `ADMIN_PIN_HASH`

**Flow**

1. `EVENT_CODE` in the link (`/?c=...`) sets an `event` cookie.
2. `/join`: the guest picks their name. First time: they set a 4-digit PIN. Later, on any device: they enter it. Dorian enters the 6-digit admin PIN instead.
3. A server action checks the PIN, updates `failed_attempts` and `locked_until`, then sets the `session` cookie for 30 days. For Dorian, the session also opens a 12-hour admin window.
4. `/admin`: a PIN prompt only. After 12 hours, Dorian enters the admin PIN again on the same phone. It is checked against `ADMIN_PIN_HASH` and opens a new 12-hour window.

**Rules**

- Guest PINs are stored with AES-256-GCM using `PIN_ENCRYPTION_KEY`. Only `/admin/pins` decrypts them.
- The PIN setup screen says: "Pick a PIN for your profile."
- 5 wrong tries set `locked_until` to 10 minutes from now. Dorian gets 10 tries.
- Dorian has two lock counters. Wrong tries at `/join` (anyone with the link) never block the `/admin` re-prompt on a phone already signed in as Dorian. To clear a lock from a phone, run a saved SQL snippet in Supabase.
- Admin reset clears `pin_enc`, so the guest sets a new PIN.
- A phone signed in as someone can switch only to names that have a PIN. It cannot claim a new name. A private tab gets around this, so Reset is the fix for a taken name.
- The admin PIN is never in the database. Only its hash, in Vercel. A new hash signs Dorian out on every device.

**Done when**

- A guest logs in on a phone, then on a second browser with the same PIN
- A wrong PIN 5 times locks the name
- Dorian signs in with the admin PIN, views a guest PIN, and resets it
- 10 wrong tries at `/join` lock Dorian's name, but not the re-prompt on Dorian's signed-in phone
- A tampered session cookie is rejected (Vitest)

**Thickens later:** T3 shows the guest their team.

### T3: Reveal teams + scoreboard

**Slice:** Dorian taps Live on the Crawl switch. Guest phones show rosters and a scoreboard at 0 points.

**Adds**

- Migration `0004`: `awards` (`id`, `team_id`, `challenge_id`, `points`, `source`, `note`, `created_at`, `undone_at`). `challenge_id` stays null until T5.
- `GET /api/state`: `teamsRevealed`, rosters, and scores
- Client polling hook, 5 s, paused when the tab is hidden
- `/crawl` guest page (joined guests only) and `/admin/crawl`, linked from the Organizer section on More
- `settings.teams_revealed` row, `false` until the reveal
- Server action `setCrawlMode()` (the Crawl switch, see T5): Hidden sets `settings.teams_revealed` to `false`, Live and Final set it to `true`

**Score query**

```sql
select t.id, t.name, t.color, coalesce(sum(a.points), 0) as total
from teams t
left join awards a on a.team_id = t.id and a.undone_at is null
group by t.id
order by total desc, t.sort;
```

Scores are always computed from `awards`, never stored. Undo and history then work with no extra code. The app sums live rows in `lib/scores.ts` (same result as the query above), so the rule is unit tested.

**Behavior**

- Before the reveal: `/crawl` shows "Teams are revealed after Friday dinner." `/api/state` sends no rosters or scores.
- Dorian sees the rosters on `/admin/crawl` before the reveal. The Crawl switch (Hidden, Open, Locked, one row at the top) reveals with one tap on Open. Hidden takes the rosters back, for a reveal tapped too early.
- After: rosters with team colors, the guest's own team highlighted, and team totals.

**Done when**

- A guest phone shows "Teams are revealed after Friday dinner"
- Dorian taps reveal, and the guest phone shows rosters and 0 points within ~5 s

**Thickens later:** T4 adds points.

### T4: Award + undo

**Slice:** Dorian gives a team points and takes them back. Guest phones follow.

**Adds**

- Server actions `bonus(teamId, points, note)` and `undoLast()`
- Admin buttons: "+N for team" and "Undo last"
- Team history view: tap a team to see its live award rows, newest first

**Rules**

- Undo never deletes. It sets `undone_at` on the newest live row, so history stays readable.
- Undo skips `source = 'bingo'` rows (T7). Those come from guests, not from Dorian.
- After every action, the admin page shows a toast, such as "+2 Red: groom's choice."

**Done when**

- Dorian awards +2, a guest phone shows it within ~5 s, Dorian undoes it, and the guest phone drops back
- The score query ignores undone rows (Vitest)

**Thickens later:** T5 adds stops and challenges, so awards are 2 taps.

### T5: Stops, placements, bonus, final

**Slice:** a full mock crawl: reveal stops, award challenges, rank head-to-head games, end the crawl.

**Adds**

- Migration `0005`: `stops` (`id`, `sort`, `name`, `address`, `revealed_at`) and `challenges` (`id`, `stop_id`, `title`, `points`, `kind`). A null `stop_id` means an anytime challenge.
- `content/crawl.ts`: stops, challenges, rules text. Seeded.
- Server actions:

| Action | Writes |
| --- | --- |
| `revealNextStop()` | `revealed_at` on the lowest unrevealed stop |
| `hideLastStop()` | Clears `revealed_at` on the newest revealed stop |
| `award(challengeId, teamId)` | One `awards` row with the challenge's points |
| `placement(challengeId, [first, second, third])` | Three rows: 3, 2, 1 |
| `setCrawlMode(mode)` | Hidden: `teams_revealed` and `crawl_final` false. Open: revealed, not final. Locked: both true. |

- `/api/state` adds revealed stops, their challenges, and `crawlFinal`

**Behavior**

- Guests see the rules, the current stop with a map link and its challenges, anytime challenges, and past stops collapsed.
- Upcoming stops are never sent to the browser.
- Admin award buttons show the current stop's challenges first, then anytime challenges. Award = pick the challenge, then the team.
- Locked on the Crawl switch ends the crawl (`crawl_final`). If the top two totals tie, a toast warns and the switch stays on Open. Zach picks a tiebreaker game. Dorian enters it as a +1 bonus, then taps Locked.
- After Locked, every phone shows the recap in place of the live page: the winner, the podium, the race, the night in numbers, awards and each team's points by stop. Award controls are disabled. Open reopens the crawl with points as they are, and the live page comes back.
- Recap rules: a stop's challenge counts at its stop, even when given later from Scores. Bingo counts at Start. Other points with no stop count toward the stop that was current when Dorian gave them (`revealedAt` on each stop). Points of a deleted challenge show under Bonus points. Teams on the same most share an award, and an award nobody scored is hidden. Per-person stats are not possible: awards go to teams.
- A route change on the night: edit `content/crawl.ts`, push, re-run the seed. The paper passport is the fallback.

**Done when**

- A mock crawl with 2 stops runs end to end on Dorian's phone with a guest phone watching: reveal teams, reveal stop, award, placement, bonus, undo, final

**Thickens later:** T7 adds bingo head-start rows.

## M3: Bingo ready (Dec 10)

If missed: printed bingo cards, scored on paper at dessert.

### T6: Card + mark

**Slice:** a guest opens `/bingo`, gets a shuffled card, and taps tiles. Marks survive a reload.

**Adds**

- Migration `0006`: `bingo_cards` (`guest_id` PK, `tile_order` int[24], `marks` bool[25], `place` int unique, `won_at`), and `set_bingo_mark(guest, position, marked)`, which sets one array element in place
- `content/bingo-tiles.ts`: 24 tiles
- `/bingo` page
- Server action `setMark(position, marked)`. It sends the new value, not a flip, so a retried request cannot undo itself. It writes one element, so quick taps never overwrite each other.

**Rules**

- First visit: the server shuffles the 24 tile indexes and saves `tile_order`.
- Position 12 (the center) is the free square, always marked.
- Every guest plays, Zach included (`is_groom`, `0012`: his card shows `zachTiles`). `plays_bingo` was dropped in `0013`.
- `tile_order` stores indexes. After cards exist, edit tile text only, never the order or count.
- Long tile text: small font, up to 4 lines per tile. Tune while building.
- Every card uses the same 24 tiles. A larger pool (24 of N per card) was simulated and did not change the pace or pileups, and it would leave the best tiles off some cards.
- Tiles are dares. Each tile has a type, a gate (8 instant, 14 service, 2 slow), a difficulty tag (14 easy, 8 medium, 2 hard) and a witness Dorian can ask before he confirms. List and pace: `docs/bingo-tiles.md`.
- 1 line wins (1st to 3rd). The first blackout is a 4th award (see "Blackout" under T7).

**Done when**

- Two test guests get different card layouts
- Marks survive a reload and a second browser

**Thickens later:** T7 detects a win.

### T7: Win + head start

**Slice:** three test guests finish lines, and Dorian checks each card and confirms it. Every phone shows 1st, 2nd, 3rd, and the scoreboard shows the head start.

**Adds**

- Line check (`hasLine`): 5 rows, 5 columns, 2 diagonals
- Migration `0008`: Postgres function `claim_bingo_place(guest_id)` (number reserved for the bingo track)
- `/api/state` adds `bingoWinners`
- Winners banner on `/bingo`

**Winner order**

- A line never wins on its own. Guests may try the card out, so a line only puts the guest at the top of the admin board, and their card says "Find Dorian to check your card."
- Dorian checks the card with the guest, then taps confirm. Places go in the order he confirms. The board lists the cards to check in the order lines were made (`0010`), so he can confirm in that order. The confirm checks the line again, in case a tile was unmarked since the page loaded.
- `claim_bingo_place` locks the table and gives the lowest free place (1 to 3). Since `0010`: before that it gave `max(place) + 1`, which a 3rd given by hand would have blocked.
- A unique index on `place` is the backstop. Two taps at the same moment cannot both be 1st.
- In the same transaction it inserts an `awards` row for the guest's team: 3, 2, or 1 points, `source = 'bingo'`, note "Bingo 1st: <name>."
- Unmarking a tile after a confirmed win does not remove the place.
- A guest with no team still gets a place, but no award row. Dorian can add points by hand.
- Bingo rows exist before the reveal but stay hidden until T3's reveal.

**Admin (`/admin/bingo`, in More's Organizer section)**

Dorian has only his phone on the weekend, so every bingo fix is a control here, not SQL.

- Player board: lines to check first (an outlined "Check line" tag, with the card, its marked tiles, and the 5 squares of the line outlined), then winners, then the rest. A count at the top says how many lines wait. It updates on reload.
- "Confirm bingo" (a filled button, two taps) gives the next place. "Not a bingo" (an outlined button, two taps) clears the card, so the guest leaves the top of the list.
- Remove a win ("None" in "Change place", see below): clears the place, undoes the head start (`undone_at`, never deleted), and clears that guest's marks. Without the clear, their next tap would win the place back. Every winner below moves up one place with their points (migration `0011`, `remove_bingo_place(guest)`: one step under the table lock, each moved guest's award undone and a new one added for the new place). Open phones toast each move. A gap Dorian makes by hand (3rd given while 1st is free) is not closed: only a taken-back place shifts. The next confirm gets the lowest free place.
- "Clear all bingo" (two taps): deletes every card, place and bingo award, and hides bingo again. For the reset after preview checks, before Dec 18.

**Done when**

- Three test guests are confirmed in order, and the banner shows on every phone
- After the reveal, the scoreboard history shows "Bingo 1st: +3" and the others
- Line detection covers all 12 lines and near misses (Vitest)
- 5 concurrent `claim_bingo_place` calls give exactly places 1, 2, and 3 (Playwright, against the test database: Vitest has no database)

**Call order and hand-given places (extra)**

- Migration `0010`: `bingo_cards.line_at` and `full_at`. `set_bingo_mark` sets them in the same update as the tap, under a row lock. A tap that breaks the line (or the full card) clears the time, so finishing it again is a new call, at the back. The SQL line check matches `LINES` in `lib/bingo-lines.ts`.
- `/admin/bingo` lists the cards to check by call time (the earlier of the line and the full card). Cards with no time (written straight to the database) come after, by name. "Not a bingo", "Not a blackout" and the removes clear both times.
- "Change place" (two taps: open, then Save), on every player, also while a card waits for a check: a 1st, 2nd, 3rd or None picker set to the guest's place, and a Blackout switch. A line under them says what Save will do, and who loses what. Save (`changeBingoPlace`) changes only what differs from the card. It replaces the four rows "Remove win", "Remove blackout" and the two "by hand" rows.
- A place given here works for any bingo player, with or without a line or a card (a dead phone, a paper card). `assign_bingo_place(guest, place)` does it in one step: whoever holds the place loses it and its head start (undone) and keeps their marks. A guest moved from another place frees it. The blackout switch does the same with `assign_bingo_blackout(guest)`.
- None, or the blackout switched off, takes it back the way the old remove rows did: award undone, marks cleared. None also moves the winners below up one place, and the line under the picker names who moves.

**Blackout (extra)**

Lines are the early icebreaker, and the 3rd line comes at about 7:31. The blackout keeps the card alive for the rest of dinner. Simulation and reasons: `docs/bingo-tiles.md`.

- The first guest to mark all 24 tiles, once Dorian confirms it, gets +3 for their team (the same as 1st line). There is one blackout only.
- A line winner can also win the blackout. The fastest players are the ones most likely to chase it.
- Migration `0009`: `bingo_cards.blackout_at`, a unique index so only one card can hold it, `'blackout'` added to the `awards.source` check, and `claim_bingo_blackout(guest_id)`. It locks the table, gives the blackout only if no one holds it, and inserts the award (note "Bingo blackout: <name>").
- The award has its own source, not `'bingo'`. Removing 1st place undoes the live `'bingo'` row worth 3 points. With the same source, it would also take back the blackout.
- `hasBlackout(marks)` in `lib/bingo.ts`: all 25 squares marked.
- The guest card says "Blackout! Find Dorian to check your card." The winners banner adds "Blackout: <name>".
- `/admin/bingo`: a full card waits at the top with "Check blackout" and the full card. Dorian checks the board itself: every guest has the same 24 tiles, so a witness spot-check adds nothing. "Confirm blackout" (a filled button), "Not a blackout" (an outlined button, clears the marks, keeps any line place) and the blackout switch in "Change place" (off undoes the award, clears the marks, keeps any line place). Each takes two taps.
- "Clear all bingo" also clears the blackout. "Reset crawl", "Full reset" and the crawl undo leave it alone, the same as the line head starts.
- The confirm checks the card again, in case a tile was unmarked since the page loaded. Unmarking after the confirm keeps the blackout.
- A guest with no team gets the blackout, but no award row.

**Bingo switch (extra)**

Bingo stays hidden until Dorian opens it, so no guest marks tiles before dinner. When bingo is done, he locks it: the cards and winners stay up, but no mark changes.

- `settings.bingo_mode`: `hidden`, `open` or `locked` (`parseBingoMode` in `lib/bingo.ts`). No row or an unknown value means `hidden`, so a fresh database starts hidden.
- Hidden: `/bingo` shows only "Bingo opens at Friday dinner." No card is made, and no winners or "Who is close" show. `/api/bingo` sends `{ mode: 'hidden' }` with empty lists, so the network tab shows no names.
- Open: guests mark their cards.
- Locked: the card, the podium and "Who is close" stay up. Tiles are disabled, "1 away!" and the dashed hints go away, and the card says "Bingo is over. Cards are locked." Zach's view says "Bingo is over."
- `setMark` refuses taps unless bingo is open, so a card left open from before cannot keep marking.
- Dorian's confirms and removes on `/admin/bingo` still work while locked, so he can lock first and confirm the last cards after.
- Phones follow the switch on their next poll (about 5 s), without a reload.
- `/admin/bingo`: Hidden, Open and Locked in one row at the top (`ModeSwitch`), one tap each, with one line under it that says what the current state means. It keeps the player board near the top of the screen. Every mode keeps every card and mark.
- "Clear all bingo" sets it back to Hidden, so a test that opened it does not give guests an early start.

**Thickens later:** v2 adds a "who's close" board.

## M4: Gallery ready (Dec 14)

If missed: a shared Google Photos album link in the group chat.

### T8: Upload + view

**Slice:** a guest uploads one photo from an iPhone, and it appears in the grid.

**Adds**

- Supabase Storage private bucket `photos` (JPEG only, 5 MB per file), created by migration `0007`
- Migration `0007`: `photos` (`id`, `guest_id`, `path`, `thumb_path`, `caption`, `taken_at`, `tag`, `hidden`, `created_at`)
- Client library `exifr` (reads the time taken). Resizing is a canvas draw in `app/(guest)/photos/prepare.ts`, so `browser-image-compression` is not needed.
- Server actions `createUploadUrls(count)` and `savePhoto(...)`
- `/photos` page

**Upload pipeline**

1. The guest picks one or more photos.
2. The client reads the original timestamp with `exifr`, before resizing strips it.
3. The client resizes: full size at max 2000 px (~500 KB JPEG) and a 400 px thumbnail. This also converts HEIC.
4. `createUploadUrls` checks the session and that the upload switch is Open, then returns two signed upload URLs per photo.
5. The client uploads both files straight to the bucket, one photo at a time, with progress.
6. `savePhoto` inserts the row with caption and `taken_at`.

**Viewing**

- The grid uses signed thumbnail URLs that last 1 hour. Tap a photo for a signed full-size URL.
- Plain `<img>` tags, not `next/image`. Photos are already resized, and this avoids Vercel's image optimization quota.
- Each photo shows the uploader's name and caption. No polling. Guests pull to refresh.
- Upload switch on `/admin/photos` (`settings.uploads_mode`): Hidden (before the weekend, "Soon" on the tab), Open (Dorian taps it Fri Dec 18 at 6:00 PM, or earlier for testing), Locked (stops uploads, the gallery stays). The same three words as Bingo and Crawl. No row means Hidden, and the old values `auto` and `closed` read as Hidden and Locked. There is no timer: Dorian chose one switch model over an automatic open. It replaced an `UPLOADS_OPEN` env var, so no redeploy is needed.

**Done when**

- An iPhone HEIC photo and an Android photo upload on cell data and show in the grid

**Thickens later:** T9 adds tags and moderation.

### T9: Tags, filter, delete, hide

**Slice:** the full gallery rules.

**Adds**

- Tag picker at upload, pre-selected from the itinerary card that matches `taken_at`
- `?tag=` filter on `/photos`
- Server actions `deletePhoto(id)`, `setHidden(id, bool)`, `setTag(id, tag)`
- Admin controls on each photo, in its full view on `/photos`: tag picker, Hide or Unhide, Delete
- "Delete all photos" on `/admin/photos` (two taps), to clear test photos before Dec 18 with no SQL. Vercel previews use the real database, so phone checks leave photos there.
- "Block a guest from uploading" on `/admin/photos`: one Block or Allow tap per guest, stored in `settings.uploads_blocked` (a list of guest ids). Added after T9 merged, in its own PR.

**Rules**

- Tags come from the itinerary cards' `tag` field: `Dinner`, `Crawl`, `Topgolf`, `Pub`, `Airsoft`.
- No timestamp: the current card's tag is pre-selected. Taken outside the weekend, or between cards: no tag. TBD cards (no times) are never pre-selected, so guests pick Topgolf and Pub by hand until those cards get times.
- No free-text tags.
- Delete: owner or admin. It removes the row and both files.
- Hide and edit tag: admin only. Hidden photos are left out for guests.
- Block: admin only. It stops new uploads (both the upload URLs and the save) for that guest. Their photos stay up. Organizers are not in the list.

**Done when**

- Tag pre-select matches card times (Vitest)
- A guest deletes their own photo but cannot delete someone else's
- Dorian hides a photo and changes a tag

**After the weekend:** download the bucket with the Supabase CLI and upload it to a Google Photos album for Zach.

## Freeze (Dec 16)

### T10: Testing and dry run

**Slice:** the whole site, tested on real phones and run once with friends.

**Manual, on real phones**

- [ ] iPhone Safari, Android Chrome, and the group chat app's in-app browser
- [ ] Join on two browsers with the same PIN
- [ ] Upload 5 photos on cell data, including an iPhone HEIC
- [ ] Bingo: three test guests finish lines, and Dorian confirms each on `/admin/bingo`. Their phones show the places. The head start shows after the reveal. Then "Clear all bingo".
- [ ] Crawl: reveal, award, placement, bonus, undo, final, with a guest phone watching
- [ ] Calendar file opens on iPhone and Android

**Dry run (Dec 14-16)**

- [ ] 2-3 friends play a 15-minute version: join, a bingo line, one stop with awards
- [ ] Reset the database to a clean seed afterward

**Launch**

- [ ] Real guest names and teams in `content/guests.ts`, then seed
- [ ] Real Vercel env vars, including a fresh `ADMIN_PIN_HASH`
- [ ] Bingo, Crawl and Photos admin all set to Hidden, so the three tabs show "Soon", and no guest left blocked from uploading
- [ ] On Fri Dec 18 at 6:00 PM: tap Open on Photos admin
- [ ] Health cron confirmed running
- [ ] Paper fallbacks printed: bingo cards, crawl passports, tally sheet
- [ ] Code freeze

**If missed:** ship every thread that passed. Cut the rest to its paper fallback.

## Open questions

- [ ] Guest list with team assignments. Needed for T7 testing by Dec 10.
- [ ] Crawl stops, challenges, points and rules. Needed for T5 by Dec 6. T5 ships with placeholders in `content/crawl.ts`.
- [ ] Team names and colors. T3 shipped with placeholders (Red, Gray, Gold Team). Needed before the reveal.
- [ ] Bingo tiles: the final 24 are in `content/bingo-tiles.ts`. Owed: booking manager checks (Malagueta peppers, Feijoada Bar, mocktail menu). Tile text may change after them.
- [ ] Bingo prize
- [ ] Saturday start times and pub name for the itinerary
- [x] Edit the itinerary from a phone. Decided Dec 1: Plan admin edits each event's start, end, place and address (not titles, descriptions, or adding and removing events, which stay in `content/itinerary.ts`).
- [x] Repo host: `dorianrm/zach-bach-app`, Dorian's personal GitHub
