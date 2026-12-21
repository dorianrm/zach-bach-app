# Changelog

What changed on the live site (`main`, deployed by Vercel on every merge), newest first.

## How to add an entry

- Every PR adds one bullet in the same PR, under the date it merges (Pacific). Add the date heading if it is missing.
- Pick one section: **Added** (new feature or control), **Changed** (existing behavior or look), **Fixed** (bug), **Internal** (tests, docs, tooling, nothing a guest or Dorian sees).
- Format: `- **Area:** what changed, in one or two short sentences. (#48)`. Areas: Plan, Join, Me, Crawl, Bingo, Photos, Admin, UI, Tests, Docs.
- Say what a guest or Dorian notices, not how the code does it. Name a migration (`0009`) when there is one, because it must be pasted into both hosted projects.

## 2026-12-21

### Internal

- **Docs:** `docs/weekend-traffic.md` reviews how the live app handled the weekend on Vercel and Supabase (no errors, every quota well under its limit) and what we learned from it. (#83)

## 2026-12-17

### Added

- **Admin:** Crawl admin, Teams has a folded "Team rules" card at the top, with the six rules used to pick the teams and four short notes (rowdiest, introverts, who skips the crawl, who is not drinking). It is reference only. No migration. (#81)

### Changed

- **Admin:** on Crawl admin, the sheet that gives points for a challenge shows its rules under the title, tiebreak included, so a close game is settled without switching to the Crawl tab. No migration. (#82)

## 2026-12-16

### Changed

- **Crawl:** Scott is on Orange and Chris is on Pink in `content/guests.ts`, so Chris and Nic are on different teams. The live teams change on Crawl admin, Teams: the seed does not move existing guests. Guest PINs are not touched. (#80)

### Internal

- **Docs:** `docs/team-rules.md` lists the rules used to pick the teams, with a check of the current teams. (#80)

## 2026-12-15

### Added

- **Admin:** a Launch checklist, a folded card at the bottom of the Organizer section on Me, with its count on the summary. It asks for the admin PIN first when the 12-hour window has ended. "Check now" rows read the live site: env vars, seed, Crawl, Bingo and Photos Hidden, no test awards, cards or photos, no blocked uploader, Plan on Auto, Zach's surprise On, no leftover itinerary edits. The groups below are steps you tick: before Friday, real-phone checks, sending the link, Friday night and after the weekend. No migration.
- **Join:** the PIN box takes 4 digits for a guest and 6 for Dorian, instead of 4 to 6 for every name.
- **Crawl:** Shanghai Tunnel Bar has a Hydration round (+1: every member finishes a glass of water), like River Pool, Life of Riley, The Downbeat and Teardrop. Needs `npm run seed`.
- **Plan:** the Dinner card tells every guest to bring a charged phone, next to the ID.
- **Plan:** Zach's surprise. Before the weekend Zach sees each event with its real time but a vague title and city ("Mystery activity", "Hillsboro"), and his tab bar has only Plan and Me. Bingo, Crawl and Photos, their links and their data are closed to him. Once Plan is live he gets every tab and the same live view as everyone (now, up next, the weekend timeline), with every event name and place still vague. After the weekend he sees everything. A visitor who has not signed in gets the same vague plan, since it could be Zach, with a link to sign in. Every other signed-in guest is unchanged. The tab bar remembers this between pages, so a switch between tabs shows no flash of the hidden ones.
- **Admin:** Plan admin has a Zach's surprise On/Off switch. Off gives Zach the plain site. The vague text for each event is `hidden` in `content/itinerary.ts`.

### Changed

- **Crawl:** the teaser before the teams are revealed ends "and the top team wins a prize."
- **Crawl:** every stop's description now says what the bar is and what points it offers. No stop is called a backup or the finale. Needs `npm run seed`.
- **Admin:** `/admin` is only the PIN prompt now. Once unlocked it opens Me, and each admin page links back to Me instead of `/admin`.
- **Plan:** Plan admin has Itinerary and Live only. Auto is gone: nothing follows the clock, so tap Live when dinner starts and Itinerary after the weekend. Zach's tabs open when Plan goes Live. A stored `auto` reads as Itinerary.
- **Plan:** the Dinner card reads "A charged phone." with a capital A.
- **UI:** mid-crawl, the Crawl tab shows the current stop and its challenges right under the route, with a one-line score strip (your team outlined), then the all-night bounties, the standings and the feed. A player Dorian moves sees the new team with the next poll, not only after a reload. Steps that wipe data (Reset crawl, Full reset, Clear all bingo, Not a bingo, Not a blackout, Delete all photos) have a red confirm button, and Reset on Guest PINs and Sign out on Me now ask first. The Now card on Plan shows "Bring: …" and the notes. The PIN button says Sign in, and the form says "Forgot it? Ask Dorian to reset it." before a lock. Crawl challenge texts are clearer after an audit (champion and round robin rules, at least one member for the Kells slammer and the Hallway jello shots, eyes closed instead of a blindfold), the Hallway jello shot challenge is now "Jello shots", and Killer pool is gone from Life of Riley. Needs `npm run seed`. (#75)

### Fixed

- **Plan:** when you are not signed in, switching from Me to Plan no longer flashes the Add to calendar button at the top.
- **Me:** Switch guest no longer lists the guest who is signed in on that phone.
- **Crawl:** on "How tonight works", the Bounties pills no longer run into the title. Each rule's pills stack in a column.
- **Admin:** a refused Plan edit (for example an end before the start) keeps what Dorian typed instead of putting back the saved times. After the crawl is Locked, Reveal and Hide are gone from Crawl admin and refused, so the recap cannot change by mistake. A broken `next=` link on Join or the organizer PIN page now goes to the home page instead of an error page. (#74)

### Internal

- **Docs:** the crawl plan now says 15 are playing, Drew is in and the squads are 5/5/5.

## 2026-12-14

### Added

- **Admin:** each challenge on the Route tab has a Turn off / Turn on button, like a stop. A challenge that is off is hidden from guests and from the award lists. A challenge with points on it cannot be turned off. Life of Riley now has Shuffleboard showdown, Darts 3x3 and Killer pool (starts off) instead of Game 1 and Game 2. Needs migration `0021`. (#68)
- **Admin:** Crawl admin's Route tab ends with a folded Route notes card: the ideal route, the planned swaps and why the order works, as short bullets for Dorian on the night. (#69)
- **Admin:** Crawl admin's Live tab has Full reset under More, next to Reset crawl. It does everything Reset crawl does, then puts the route and the teams back to the plan in `content/`: stops and challenges added on the admin page go, edited or deleted ones come back as planned, and every player goes back to their first team. Route edits made on the admin page are lost. (#67)
- **Crawl:** when Dorian locks the crawl, the Crawl tab turns into a recap for everyone. It shows the winning team with its players, a podium, a chart of the race stop by stop, the night in numbers, awards (head-to-head kings, best stop, comeback, thirstiest, bounty hunters) and a card per team with every point by stop, then the points feed. Open brings the live page back. (#66)

### Changed

- **UI:** the tabs look more alike. Me opens with the same big title as Bingo, Crawl and Photos ("Your account" over "Me"). Section labels are one size on every page. Bingo's podium and "Who is close" line up with the page edge. Crawl and Photos show their title while they load, like Bingo. "Bingo is over" and "Uploads are paused" use the same card as the "opens soon" notices, and cards on the tabs share one padding. (#71)
- **Crawl:** the all-night list is now five challenges: a stranger buys Zach a drink, photo with another Zach or Zachary, an Old Town landmark trio (any 3 of 4, +3 per squad, with a checklist) a Voodoo bite (+1 for every squad) and a Santa hat / ugly sweater sighting (+2 for every squad). The drink and Zach photo stay first team only, shown on their rows. The Live feed now sits under the standings, showing the latest 3 awards. The bachelorette, bartender and cheers challenges are gone, and so are the two walk challenges (Voodoo Doughnut photo, Santa hat photo). Needs `npm run seed`. (#70)
- **Admin:** Crawl admin's Live and Scores tabs are calmer on a phone. On Live each challenge is a row: tap it, then the team in a sheet over the page. Anytime folds into one row, and Undo (with the last award in it), +/- points and Reset fold under More. A placed challenge no longer takes a second placement on Live. Scores is one list of every award, newest first, with chips for Bonus and Anytime, a stop menu that fits all 9 bars, and Remove on each award. Picking a stop gives points there. (#64)

### Fixed

- **UI:** a button or field that scrolls into view now stops above the tab bar, not under it. On Photos the tag chips sit right under the title, so the Add photos button no longer covers them. Join and Change PIN open with the same big title as the tabs ("Sign in", "Change PIN"). (#73)

### Internal

- **Tests:** the Route edit test in `e2e/crawl-admin.spec.ts` now closes its guest phone. Left open, it kept polling until the worker ended, and slowed the iPhone browser so much that the Scores test in `e2e/crawl.spec.ts` ran out of time at random. (#72)
- **Tests:** the photo morph test in `e2e/motion.spec.ts` opens uploads itself. It failed at random when an earlier file on the same worker left Photos Hidden, so the gallery never showed. (#65)

## 2026-12-13

### Added

- **Admin:** Bingo, Crawl and Photos show Dorian a gear beside the page title that opens that tab's admin page, and Plan shows one beside Friday (on the Now card during the weekend), so he no longer goes through Me. Guests see nothing new. The links on Me stay. (#61)
- **Crawl:** the last two stops, Shanghai Tunnel and Hallway, with their challenges, plus the backup bars (River Pool, Life of Riley, The Downbeat, Teardrop, Rialto). Kells gets a Guinness round and an Irish slammer, and the all-night list gets three more bounties. The backup bars show as stops after Hallway until Dorian removes them on Crawl admin. (#59)
- **Admin:** each hidden stop on the Crawl Route tab has Turn off and Turn on. An off stop is skipped by "Reveal next stop", sits below the on stops and is dimmed. Revealed stops cannot be switched. The five backup bars start off. Migration `0020`. (#60)

### Changed

- **Admin:** on the Crawl Route tab, each stop card and the Anytime card fold and unfold when Dorian taps the header. They start folded. (#63)
- **Crawl:** the Crawl tab now looks like the other tabs. Section titles are quiet gray labels, the stop's map button is soft white like Plan's Directions, icons you cannot tap are gray, and the folded rows are link blue with a ⌄ like "See the full plan". The stop card, "Team vs team" and "Open points here" now sit closer together as one block. The points pills keep their colors. Card labels on Crawl and Bingo use the same weight as Plan's, and the map pin is the same icon on Plan and Crawl. (#57)
- **Admin:** Crawl admin is redesigned as four tabs. Live has the Crawl switch, score tiles, the current stop with Reveal and Hide, points for the current stop and Anytime, and Undo. Route adds, edits, deletes and reorders stops and challenges (title, subtitle, type, how it scores, points, checklist). Teams moves players between teams and gives or takes points with a reason. Scores lists every revealed stop's points by challenge, to give or remove points after a stop is past. A re-seed keeps these edits. Migration `0019`. (#58)

### Fixed

- **Admin:** on Crawl admin's Scores tab, Remove on a placement whose challenge or stop was deleted on Route no longer shows a server error. It takes back the whole placement. (#62)

## 2026-12-12

### Changed

- **Crawl:** the Crawl tab is redesigned. After dinner it shows your team big, "How tonight works" in 7 steps, and the other teams. Mid-crawl it shows standings as bars, a smaller stop card, then "Team vs team" and "Open points here", with "Scored" and member dots for your team. The scavenger hunt is a checklist that stays on your phone. Bounties, the live feed, and folded Teams, Past stops (who scored what) and How tonight works follow. The route no longer shows how many stops are left. Migration `0018`. (#56)

### Added

- **Crawl:** the real first two stops, Kells and Ground Kontrol, with their challenges, plus two all-night challenges. Challenges can now be first-to (only the first team scores) or +1 per member up to a cap, and each has a category and a one-line rule. On Crawl admin, Dorian awards those with one tap per team or per member count, and can undo any of the last 10 awards, not only the newest. The guest Crawl tab shows the standings as a podium like Bingo's, a Teams card, and one card per category with what your team has. Migration `0017`. (#54)

### Changed

- **Crawl:** every guest except Aiden is on a team: Blue (Zach), Orange or Pink, five each. Teams are renamed from the Red, Gray and Gold placeholders. (#55)
- **Join:** Drew is back on the guest list. Zachelor is now the last name in the name grid, centered on his own row, so 16 names still fill the 3 columns evenly. (#53)

## 2026-12-06

### Changed

- **Photos:** the newest photo card is shorter, 60% of its old height, so the tag chips and the first row of the wall fit on the first screen. Tall photos are cropped a little more at the top and bottom. (#52)

## 2026-12-05

### Fixed

- **Photos:** the gallery shows the newest 60 photos in a 3-column grid of square tiles, with "Show older photos" for the next 60, so it no longer stops at 1000 photos and opens faster. The header and tag counts still count every photo. An upload that loses signal before it starts now says so instead of doing nothing, and Upload again reuses the same files instead of leaving extra ones in Storage. "Delete all photos" now removes every file, also past 1000 in one guest's folder. Also fixed: taking back a blackout at the same moment as another guest's blackout confirm can no longer undo the new winner's +3. Migrations `0015` and `0016`. (#51)

## 2026-12-04

### Fixed

- **Join:** a burst of parallel PIN tries can no longer get past the 5-try lock, and a crafted `/join?next=` link can no longer send a guest to another site after sign-in. Also fixed: a wrong-PIN or lock message no longer shows under the next name picked after Back, a guest's open Bingo card now drops its marks when Dorian clears it, bingo confirms no longer change points once the crawl is Locked, and a `;` in a Plan place no longer breaks the calendar file. Migration `0014`. (#50)
- **Join:** after joining from a tab such as Crawl, tapping a tab seen while signed out, such as Bingo, opens it on the first tap instead of going back to sign-in. (#48)

### Internal

- **Tests:** `npm run e2e` no longer fails now and then on a sign-in step, a side effect of the sign-in fix in #48. It runs 164 tests instead of 173 and takes 2.8 min instead of 3.1: 3 tests that repeated others are removed or merged, 4 server-only tests run on iPhone only, and the join tab test waits for its prefetches instead of pausing (3 s instead of 7.5 s). (#49)
- **Tests:** the API routes report their database calls and time in a `Server-Timing` header, `npm run measure` times the live site, and `docs/performance.md` logs each speed change before and after. (#48)

### Changed

- **Crawl:** guest phones share one copy of the crawl and bingo poll data, at most 2 s old, so the weekend's polls use about a third of the Supabase requests. A change from Dorian can reach some phones up to 2 s later. (#48)
- **UI:** every page reads Dorian's switches in one database call instead of one per switch, so Plan makes 7 database calls instead of 13. (#48)
- **UI:** Plan and Bingo load in about half the time, and the live polls answer sooner: database reads that waited for each other now run together. A return visit to Bingo no longer writes to the database. (#48)
- **UI:** tapping a tab swaps the page in place instead of loading a new one, so the next tab shows in about a third of the time. The pill still slides to the new tab. (#48)
- **Join:** the name list shows 3 names per row, so every guest fits on one phone screen. Signed out, the Me tab asks "Who are you?". (#47)

## 2026-12-03

### Added

- **Bingo:** Zach plays bingo on his team, like every guest. His card has his own text for the 8 tiles about Zach, such as "Hug someone from every team" for "Give Zach a hug", and Bingo admin shows the same text when Dorian checks his card. Every guest plays while bingo is open: the watch-only view is gone. John G. and Drew are off the guest list. Migrations `0012` and `0013` (paste `0013` into the real project only after this deploys). (#46)
- **Admin:** Bingo admin lists the cards to check in the order guests called bingo, outlines the line to check, and has one "Change place" panel per player to give or take back 1st to 3rd and the blackout. Confirm now gives the lowest free place, and the 3-tile witness spot-check is gone. Taking back a place moves the winners below up one place. Migrations `0010` and `0011`. (#35)

### Changed

- **Plan:** Airsoft starts at 8:15 PM, so guests arrive before the 8:30 games, and the "Arrive 15-30 min early" line is gone. Saturday dinner is now "Pre-game at Steeplejack". (#44)

### Fixed

- **Photos:** a phone downloads each photo only once. Opening the gallery again, tapping a tag or refreshing no longer downloads every thumbnail again, so a busy weekend stays inside the free Supabase data limit. (#45)

## 2026-12-02

### Changed

- **Plan:** the live tiles follow the admin switches. A team or bingo tile alone in its row takes the full width, and a wide bingo tile puts its ring beside the text. Locked shows "Final" on the team tile and "Bingo is over" on the bingo tile. While Photos is Hidden the tile says "Photos open soon." While Bingo is Hidden, dinner's big button gives directions in place of "Open bingo". (#43)
- **Plan:** final times: Fogo de Chao 7:00 to 9:00 PM, the bar crawl from 9:15 PM to about 1:00 AM, and Topgolf 12:30 to 2:30 PM with a Cantina Kitchen lunch. Saturday dinner before airsoft is at Steeplejack Brewing in Hillsboro, 6:00 to 8:00 PM. "Private airsoft" is now "Airsoft", with no "Final round" badge. Topgolf and Saturday dinner are now in the calendar file. Every card has a new description. Fogo de Chao reminds guests to bring ID for the crawl, and Airsoft says all gear is provided. The Bring line is yellow and bold, like Arrive early. Saturday dinner says it is optional. (#42)

### Fixed

- **UI:** the title on the compact header sits in the middle, next to Zach's face, not low against the date. (#41)

## 2026-12-01

### Added

- **Admin:** Plan admin edits each event's start, end, place and address, with no deploy. Plan, the live view, the calendar file and the photo tag guess follow on the next load. A start that would put events out of order is refused. Reset puts back the original. (#37)
- **Admin:** one-tap Hidden, Open, Locked switches on Bingo, Crawl and Photos admin, so bingo starts hidden and Photos opens when Dorian taps Open, with no timer. A yellow "Soon" pill marks each tab until it opens, and each admin page keeps its switch in a "Guests see" panel. (#36)

### Changed

- **UI:** A cutout of Zach's face sits in the header on every page. (#39)
- **Plan:** the calendar sheet has an Apple and Google switch. Apple keeps the checkboxes and one file. Google shows one button per event, with its time and name, instead of one button that stepped through them. A tapped button turns to "Opened". (#40)
- **UI:** before Dorian opens Crawl, Bingo or Photos, each shows when it opens and a one-line hint of the event, with no rules or gallery yet. The site now says "team" everywhere instead of "squad". (#38)
- **Bingo:** the final 24 dare tiles, a face photo on the free square and bigger winner names, with a toast on every open Bingo tab when Dorian confirms a win. The Bingo tab now sits before Crawl. (#32)

### Internal

- **Tests:** `npm run e2e` and `npm run e2e:hosted` take a per-Mac lock, so two worktrees can no longer run the suite at once and reset each other's stacks. (#33)

## 2026-11-30

### Added

- **Bingo:** blackout. The first full card Dorian confirms wins +3 for the squad. Admin gets a 3-tile spot-check, confirm, reject and remove. Migration `0009`. (#31)

### Changed

- **Bingo:** tab redesign. Dauber stamps, "1 away!" badge, a live "Who is close" list and a podium. New `/api/bingo`. (#27)
- **Crawl:** tab redesign as "The race". Route strip, ranked standings with a crown, challenge cards and a live feed. (#25)
- **Photos:** one hero card with the newest photo and its upload time, above a wall with every photo. Replaces the swipe row. (#28)

### Fixed

- **Tests:** the e2e setup recovers the shared local stacks (missing stack 2 folder, another branch's migration). (#30)

### Internal

- **Tests:** e2e runs against two local Supabase stacks in Docker, about 5x faster (10.5 to 2 min). The hosted run stays as `npm run e2e:hosted`. (#29)

## 2026-11-29

### Changed

- **Plan:** redesign with a live weekend view. Countdown, timeline itinerary, and a "Next" or "Now" card. (#24)
- **Photos:** tab redesign as "The roll". Swipe cards, a two-column wall, tag counts and a floating "Add photos" button. (#26)
- **UI:** Dusk palette replaces Twilight. Gradient primary buttons, yellow kept for times, scores and stamps. (#23)
- **Join:** the guest Zach is now "Zachelor". The database row was renamed in place, so his PIN and photos stay. (#22)

## 2026-11-28

### Added

- **Bingo:** win and head start (T7). Dorian confirms the first three lines on `/admin/bingo`. 1st, 2nd and 3rd give the squad 3, 2 and 1 crawl points. Migration `0008`. (#11)
- **Photos:** tags, filter, delete and hide (T9). Tag at upload, filter chips, owner or organizer delete, organizer hide, "Delete all photos". (#12)
- **Crawl:** stops, placements, bonus and final (T5). Reveal or hide stops, award in 2 taps, end the crawl. Placeholder stops. Migration `0005`. (#9)
- **Photos:** Dorian can block one guest from uploading, from Photos admin. (#18)
- **Admin:** "Reopen crawl" and "Reset crawl" on Crawl admin, and every crawl action shows that it ran. (#13)
- **Me:** the More tab is now "Me". It shows the name grid when signed out, plus sign out and change PIN. (#19)

### Changed

- **UI:** Twilight palette, compact header outside Plan, and the site is renamed "Zachelor Luis". (#21)
- **UI:** motion and depth. Tab cross-fades, a sliding tab pill, rising cards. Off under Reduce Motion. (#17)

### Internal

- **Docs:** bingo tile draft with the 12 easy, 8 medium, 4 hard mix. (#20)
- **Docs:** spec and dry run describe the bingo confirm flow (a line never wins on its own). (#16)
- **Tests:** e2e suite about 30% faster, then 13% more by seeding PINs and lockouts. (#14, #15)

## 2026-11-27

### Added

- **Crawl:** award and undo (T4). Bonus points, "Undo last", toasts and point history per squad. (#7)
- **Photos:** upload and gallery (T8). Resized on the phone, uploaded straight to Storage, open Dec 18 to 27 by an admin switch. Migration `0007`. (#10)
- **Bingo:** card and mark (T6). Each guest gets a shuffled card, and marks survive a reload and a second phone. Placeholder tiles. Migration `0006`. (#8)
- **Crawl:** reveal teams and the scoreboard (T3). Scores are summed from award rows. Migration `0004`. (#5)
- **Plan:** pick events to add to Apple or Google Calendar. (#3)
- **Join:** guests pick their name and set a PIN. Dorian's admin PIN unlocks admin. Wrong PINs lock a name. Migrations `0002`, `0003`. (#2)

### Internal

- **Docs:** progress table and the three parallel tracks (Crawl, Bingo, Gallery) with reserved migration numbers. (#6)
- **Docs:** `CLAUDE.md` for agent sessions. (#4)

## 2026-11-26

### Added

- **Plan:** first deploy. Itinerary page, calendar file, health route and the design system (tokens, fonts, base components). (#1)
