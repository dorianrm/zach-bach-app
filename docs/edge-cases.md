# Edge cases

A running list of edge cases found while building, and how each one is covered. Add a row when a new case comes up. Update the status when a test lands.

**Status**

- **Unit:** Vitest, `npm test`
- **E2E:** Playwright on iPhone 16 (WebKit) and Pixel 9 (Chromium), `npm run e2e`. Runs against a local Supabase stack, or the hosted test project with `npm run e2e:hosted`. Never the deployed site.
- **Manual:** checked by hand in a browser (phone size)
- **Phone:** checked by Dorian on a real phone, on the Vercel preview or the live site
- **Not tested:** known, no test yet
- **Accepted:** known limit, left as is on purpose

## Event code gate

| Edge case | Expected | Status |
|---|---|---|
| No cookie, any page | "Ask Dorian for the link" page, no tabs | E2E |
| Wrong `?c=` code | Gate page | E2E |
| Forged `event` cookie | Gate page | E2E |
| Link with the right code | Sets the cookie, removes `?c` from the URL | E2E |
| Next visit without the code | Cookie still works | E2E |
| `EVENT_CODE` rotated | Old cookies stop working | Unit |
| Session token used as an event token | Rejected | Unit |
| `/api/health` and the link-preview image | Public, no cookie needed | E2E |
| Calendar file without the cookie | Gate, not the file | E2E |
| Free-square or header photo (`/bingo-free.png`, `/zach-face.png`) without the cookie | Gate, not the photo. The card and the header use a plain `<img>`, because `/_next/image` is not gated. The file is still public in the GitHub repo. | E2E |
| Env var missing on Vercel | 503 gate page, error in the logs | Not tested |
| Safari private tab | Cookie lasts only until the tab closes. Guest opens the link again. | Accepted |
| Link forwarded outside the group chat | A stranger sees the plan and can claim a name with no PIN. Rotate the code to revoke. | Accepted |

## Join and guest PINs

| Edge case | Expected | Status |
|---|---|---|
| Two PINs typed differently on setup | "The two PINs do not match." | E2E |
| Same PIN on a second phone | Signs in as the same guest | E2E, Phone pending |
| 5 wrong PINs | Name locked 10 minutes, even for the right PIN | E2E |
| A name gets locked or a wrong PIN, then Back and another name | The new name shows no message. The message belongs to the name it was for | E2E |
| A burst of parallel PIN tries for one name (scripted POSTs) | Only 5 get a PIN check (10 for Dorian at `/join` and at the re-prompt). The lock is checked and the try counted in one update before the compare (`claim_pin_try`, migration 0014) | E2E (database) |
| Supabase clock a few seconds ahead | Lock message never says "11 minutes" | E2E |
| Two people set up the same new name at once | Only the first gets it. The second sees "This name just got a PIN." | Not tested |
| Admin resets a PIN | Guest is signed out on every phone | E2E |
| Signed-in phone opens "Switch guest" | Only names with a PIN show | E2E |
| Setup form opened before signing in, sent after | Server refuses: "Only a phone that is not signed in can set up a new name." | E2E |
| Private tab to claim another name | Works. Reset fixes a taken name. | Accepted |
| Set PIN button on a small iPhone | Above the tab bar, no scroll | E2E |
| `/join?next=//evil.example` | Goes to `/`, never off site | E2E |
| `/join?next=/%09/evil.example` (a browser drops the tab and reads `//evil.example`) | Goes to `/`, never off site | E2E |
| `/join?next=//%25` or `/admin?next=//[` (not a valid URL, so parsing it throws) | Goes to `/`, no error page. After the PIN, also no error | E2E (`/join`) |
| `/join?next=/more` | Returns to `/more` | E2E |
| Signed-out guest opens the Me tab | Name grid shows there. After joining, stays on Me. | E2E |
| Tab tapped while signed out (sent to join), then tapped again after joining | Opens the tab. Joining ends with a full page load, so the hidden copy of the signed-out tab (its redirect to join) is gone. | E2E |
| Sign out on Me | Session cleared, event cookie kept, name grid shows | E2E |
| Name count leaves one name alone on the last row of the 3-column grid (16 guests, or a signed-in phone that sees 4) | The groom is always last, and the lone last name sits in the middle column | E2E |
| Change PIN with a wrong current PIN | "Wrong current PIN." Counts toward the 5-try lock | E2E |
| Change PIN, new PINs differ | "The two new PINs do not match." | E2E |
| Change PIN succeeds | This phone stays signed in. Other phones of that guest are signed out. | E2E |
| Admin resets the PIN while the guest changes it | Reset wins: "Your PIN was just reset. Sign in again." | Not tested |
| Organizer on Me | No Change PIN (the admin PIN is a Vercel env hash) | E2E |
| Guest removed from `content/guests.ts` while signed in | Signed out, the Me tab shows the name grid again | Not tested |
| Guest renamed (Zach to Zachelor) | Rename the row first (`update guests set name = ...`), then `content/guests.ts`. The seed upserts by name and deletes names missing from content, so content first would delete the row (PIN, photos, sign-in) and add an empty one. Same row id keeps everything. | Not tested |
| Tampered, re-signed, `alg: none`, expired or wrong-type session cookie | Rejected | Unit |
| Session without a PIN fingerprint | Rejected | Unit |
| Same digits set again after a reset | New fingerprint, old sessions stay signed out | Unit |

## Admin (Dorian)

| Edge case | Expected | Status |
|---|---|---|
| Guest opens `/admin` or any page in `lib/organizer.ts` | "This page is for the organizer only." or sent back to `/admin` | E2E |
| Organizer section on Me | Shows only for Dorian, one link per admin page | E2E |
| Admin gear on Plan, Bingo, Crawl and Photos | Dorian sees a gear beside the page title to that tab's admin page. Plan: beside Friday, on the Now card while live, on "The weekend" when no event is left. Guests see none. | E2E |
| Admin window ended, Dorian opens an organizer page | PIN prompt, then back to that page | E2E |
| Dorian on `/join` | Same label ("Your PIN") and messages as any guest | E2E |
| PIN box length at `/join` | 4 digits for a guest (setting up or signing in), 6 for Dorian. Only the length marks the organizer | E2E |
| Wrong admin PIN at `/join` | "Wrong PIN." | E2E |
| 10 wrong tries at `/join` on Dorian | Locked 10 minutes | E2E |
| Troll locks Dorian at `/join` | Admin re-prompt on Dorian's signed-in phone still unlocks | E2E |
| 12-hour admin window ends | `/admin` asks for the admin PIN again, rest of the site stays signed in | E2E |
| 10 wrong tries at the admin re-prompt | Re-prompt locked 10 minutes. Clear with the saved SQL snippet. | Not tested |
| New `ADMIN_PIN_HASH` in Vercel | Dorian signed out on every device | Not tested |
| `$` in the hash read from `.env` | Hash uses `:` separators, so Next.js does not expand it | Unit (hash format) |
| Dorian on the Guest PINs page | Not listed | E2E |
| `/admin` while the admin window is open | Goes to Me (or to `?next=`). It never lists pages. `?next=/admin` also goes to Me, never in a loop. | E2E (`/admin`) |
| Launch checklist (a folded card on Me, under Organizer) | The live rows read the app's own state and turn ready by themselves. Hand steps stay ticked after a reload, on every phone (`settings.launch_checklist`). Unknown ids in the row are ignored. | Unit, E2E |
| Launch checklist reads a table or setting that is missing | The page fails to load, so Dorian sees the error before the weekend, not during it | Accepted |

## Crawl

| Edge case | Expected | Status |
|---|---|---|
| Visitor opens `/crawl` without joining | Sent to `/join?next=/crawl` | E2E |
| Guest reads `/api/state` before the reveal | `{ teamsRevealed: false }`, no rosters or scores | E2E |
| `/api/state` without a session | 401 | E2E |
| Guest opens `/admin/crawl` | Sent back to `/admin` | E2E |
| Dorian reveals, guest phone not reloaded | Rosters and 0 points within ~5 s, own team highlighted | E2E |
| Stray tap on Open (Crawl switch) | One tap reveals, like Bingo and Photos. Dorian chose this over a confirm step. Hidden takes it back. | E2E |
| Crawl Hidden | Guests see "Teams are revealed after Friday dinner." and a one-line hint in one card (`teaser` in `content/crawl.ts`), no rules. "How tonight works" shows with the teams, with no reload. | E2E |
| Reveal tapped too early | Hidden on the Crawl switch sends phones back to "Teams are revealed after Friday dinner." within ~5 s. Anyone who already looked has seen the teams. | E2E |
| Locked picked while Hidden (Crawl) | Reveals the teams and ends the crawl in one step (no tie) | None |
| Undone award | Left out of the totals | Unit |
| Dorian awards +2, guest phone not reloaded | New total within ~5 s, and a line in the Live feed | E2E |
| Dorian undoes it | Guest total drops back within ~5 s. The row stays in the database with `undone_at` set. | E2E |
| Undone award in team history | Left out of the history | Unit, E2E |
| The scoreboard before anyone scores | Every team shares 1st, no crown, empty bars (no divide by zero) | Unit |
| Two teams tied at the top | Both show 1 and a crown, "Tied for 1st" | Unit |
| Team below the leader | "N behind" and a bar sized against the leader | Unit, E2E |
| Negative total | Bar stays empty, never negative | Unit |
| Live feed | Every team's live awards, newest first. A placement's 1st comes before its 2nd. Five show, the rest behind "Show all". | Unit, E2E |
| Feed times | "now", then "2m", then the Pacific clock from an hour on. Before the phone clock loads, the clock time. | Unit |
| Challenge card after an award | "Won by" each team that got it. A placement shows 1st only. Undo turns it back to "Open". | Unit, E2E |
| Newest award is a bingo row (T7) | "Undo last" skips it and takes back the newest award Dorian gave | E2E |
| Nothing left to undo | "No awards to undo.", button disabled. A stale page gets "Nothing to undo." | E2E |
| Two undo taps race | The second one finds the row already undone and says so, never undoes two rows | Not tested |
| Bonus with no team, points outside 1 to 10, or a note over 60 characters | Toast with the reason, nothing saved | Unit |
| Blank note | History and toast say "Bonus" | Unit |
| Award times | History shows Pacific time, whatever the phone's time zone | Unit |
| After "Give points" | Team and points stay picked, the note clears. React's form reset is not used: it could land after the next pick and switch it back. | E2E |
| Two teams tied | Content order (`teams.sort`) | Unit |
| Guest with no team | Not on any roster, no "Your team" | Unit |
| Guest reads `/api/state` after a stop reveal | Only revealed stops. Upcoming stops never leave the server. | E2E |
| Route strip | Done stops filled with a check and their name, the current one glowing ("Here"), then one hollow "?" for "Next". Upcoming stops never reach the phone, not even how many there are (`totalStops` is gone from `/api/state`). | E2E |
| Route after the final | Every revealed stop is done, no "Next", and the title says "Final". There is no current stop card: every stop is a past one. | E2E |
| Teams revealed, no stop yet | The after-dinner view: the crawl's hours (from the Plan card, with Plan admin edits), "You are on X Team" with the teammates, How tonight works, standings and the other teams. No route. | E2E |
| A guest with no team after the reveal | No team card. The teams card is titled "Teams" and lists every team. Open points show no "Scored" or dots. | E2E (reveal view) |
| Long stop names on the route (4 or more stops) | Each column takes an equal share of the width. A name too long for its column is cut with "…". | Manual (2 stops) |
| Hunt ticks (a challenge with `items`) | Stay on that phone only (localStorage), keep after a reload, and never reach the server or the score. Another teammate's phone has its own ticks. Blocked storage: the tick works until the page reloads. | E2E |
| Hunt item renamed in content after a guest ticked it | The old tick drops out of the count: only items still in the list are counted. | Not tested |
| Stop revealed, guest phone not reloaded | New current stop with a map link within ~5 s. The previous stop moves to "Past stops". | E2E |
| Dorian reveals a stop before the teams | Not possible: "Set the crawl to Open first." replaces the stop panel, and the server refuses. Guests get no stops before the teams reveal. | E2E |
| A stop is turned off on the Route tab | "Reveal next stop" skips it. It drops below every on stop, with an "Off" label and a Turn on button. Live counts only on stops. Guests never see it. | E2E |
| Turn on a stop | It joins the end of the on stops, so it can never land before a revealed stop. | E2E |
| Turn off or on a revealed stop | Refused: "Hide it on Live first." Move arrows work only between on stops that are not revealed. | E2E |
| A challenge is turned off on the Route tab | Guests never get it (`/api/state` drops it), and it leaves the Live and Scores award lists. The row shows "Off" and a Turn on button. A refused award on it says "Pick a challenge." | E2E |
| A challenge with live points is turned off | Refused: "Remove them on Scores, then turn it off." Otherwise those points would lose their row on every phone | E2E |
| Seed after a challenge was turned off | The switch marks it `admin_managed`, so the seed leaves it as it is. Full reset puts it back to content (`off` in `content/crawl.ts`) | Unit (`off` to `skipped`) |
| Every unrevealed stop is off | Live shows no Reveal button. Turn one on to continue. | Not tested |
| Stop revealed too early | Hide on the Now card (Hide, then "Yes, hide") takes it off phones. Points already given stay. | E2E |
| Every stop revealed | No Reveal button on the Now card, only Hide | Not tested |
| Award a head-to-head challenge with one tap | Server refuses: "That one is head to head. Enter the placement." | Not tested |
| Placement with one team picked twice, or no 2nd | "A team can only place once." or "Pick 1st and 2nd." | Unit |
| Placement with only 2 teams | 3rd is optional, so 3 and 2 points | Unit |
| Undo right after a placement | Takes back all of its rows at once (one insert, same `created_at`) | E2E |
| Award saved | The challenge pick clears, so a second team tap cannot repeat it | Manual |
| Locked with the top two tied (Crawl) | Refused with a toast naming the tied teams. The switch stays on Open. | Unit, E2E |
| After the final | Every phone shows the recap in place of the live page: the winner, podium, race, numbers, awards and team cards. No stop, route or challenge list. Award, bonus and undo are gone and the server refuses them. | E2E |
| Final reopened with Open | The live page comes back within ~5 s, points as they were | E2E |
| Recap stats | Winner and margin, running totals at Start and after each stop, lead changes, points, challenges played, drink rounds, head-to-head games, five awards, each team's points by kind and by stop | Unit, E2E |
| Points with no stop in the recap (bonus, bounty) | Count toward the stop that was current when Dorian gave them | Unit, E2E |
| Stop challenge given later from Scores | Counts at its own stop in the race and the team card, not the stop current then | Unit |
| Bingo head starts in the recap race | Always at Start, whenever given | Unit |
| Teams tied for 1st after Locked (points changed after a reopen) | "Co-champions", both names, no margin and no "took the lead" line | Unit |
| Two teams tied for an award | Both are listed on it | Unit |
| An award nobody scored (no bounty taken, no drink rounds) | Hidden | Unit |
| Locked with no stop revealed | The recap shows with no race chart | Unit |
| Points of a deleted challenge in the recap | Under "Bonus points" with their saved label | Unit |
| A stop hidden again after points were given, then Locked | The recap knows only revealed stops, so those points show under "Bonus points" with their challenge names, and count toward no stop or award. Accepted: Hide is for a reveal tapped too early, and a hidden stop's name never reaches phones | Accepted |
| Reveal or Hide tapped after Locked (a stale tab, or a tap before Open) | Gone from the Now card ("The crawl is final. Stops are locked."), and the server refuses both, so the recap cannot change. Open brings them back | E2E (buttons gone after Locked, back after Open) |
| Guest with no team views the recap | Every team card starts folded, no "You" | Not tested |
| Bingo confirm, Change place or Clear all bingo after the crawl is Locked | Refused: "The crawl is final. Points are locked." Bingo places and the blackout are crawl points, so the winner cannot change | E2E (confirms) |
| Final tapped by mistake | Live on the Crawl switch clears the final. Award controls come back, points stay. | E2E |
| Test run before the crawl | "Reset crawl" (two taps, last on the page) hides teams and stops, clears the final, takes back every award | E2E |
| Reset crawl after bingo head starts (T7) | Bingo rows stay. Other awards are marked undone, not deleted, so SQL can bring them back. | E2E |
| Full reset after route edits and player moves | Does Reset crawl, then the route and rosters follow `content/`: added stops and challenges are deleted, edited and deleted ones are written back, nothing stays `admin_managed` or in `route_removed`, every guest is on their content team | E2E (route), Unit (rosters: the test database has fixture guests) |
| Full reset fails halfway | Each step can run again, so a second tap finishes it | Not tested |
| Full reset tapped during the crawl | Route edits made on the night are lost. The confirm says so and says to use it after a test run | Accepted |
| Challenge removed from `content/crawl.ts` after it was awarded | Re-seed deletes it, unless Dorian edited it on Crawl admin. Its awards keep their points and lose the link. | Not tested |
| Re-seed after Dorian edits on Crawl admin | Stops and challenges he added or edited keep his version (`admin_managed`). Ones he deleted stay deleted (`route_removed`). Players he moved keep their team: the seed sets `team` only for new guests. | Unit (plan), checked by hand (seed rehearsal) |
| A content stop deleted on Crawl admin | Its challenges are marked removed too, so a re-seed does not bring them back on their own | Unit (plan) |
| Dorian moves a player to another team | Their phone shows the new team from the next poll. Points already won stay with the old team. "No team" is a choice too. Allowed after Locked. The phone finds its team by the guest's name in each poll's rosters. | E2E (admin, database and an open guest phone). After Locked not tested. |
| Team rules card on Crawl admin, Teams | Folded by default, at the top of the tab. Opens to the 6 team rules and 4 short notes (rowdiest, introverts, who skips the crawl, who is not drinking). Reference only: it reads and changes no data. | E2E (iPhone only) |
| Dorian takes points away on Teams or Live | Needs a reason ("Say why you take points away."), stored as a negative bonus with the reason, shown in the team's history. Up to 10. | Unit, E2E |
| Dorian adds a stop | It goes last, hidden, so "Reveal next" reaches it after the content stops | E2E |
| Dorian deletes or moves a revealed stop | Refused: "{name} is revealed. Hide it on Live first." Only hidden stops show Move and Delete. A hidden stop never moves above a revealed one. | E2E |
| Dorian edits a revealed stop or challenge | Guest phones show the new text on the next poll | E2E |
| Dorian changes how a challenge scores after points were given | Refused: "{title} already has points. Remove them on Scores, then change how it scores." Title, points and text can still change. | Not tested |
| Anytime challenge with a type | Anytime is always all night. Type is hidden for it, and a stop's challenge cannot be all night | Unit |
| Duplicate id or an award challenge with no points in `content/crawl.ts` | Seed stops before any write | Unit |
| A 'first' challenge with no points, a 'per_member' one with no max or with points, or a max on any other kind | Seed stops before any write. The database refuses a max on any kind but 'per_member' too. | Unit |
| 'all_night' on a stop's challenge, or another category on an anytime one | Seed stops before any write | Unit |
| Two teams awarded the same first-to challenge at once (two taps, two phones) | One lands. The other gets "Orange Team already took …". `award_challenge` takes a table lock. | E2E (database) |
| First-to award undone | The challenge is free again for any team | E2E (database) |
| Per-member award that would pass the cap (2 of 3 already, +2 tapped) | Refused with "Red Team has 2 of 3. Only 1 left." Nothing is stored. Two taps at once for the last member: one lands. | Unit (count), E2E (database) |
| Dorian opens a first-to challenge that a team already took | "Taken by Red Team. Remove that award to free it." and no team buttons | E2E |
| Dorian opens a per-member challenge | Each team shows "2 of 3" and only the counts it has left. A full team shows no buttons. | E2E |
| A mistake that is not the newest award | Crawl admin, Scores tab: one list of every award, newest first, each with its challenge, stop and time. Chips narrow it to a stop, Bonus or Anytime. Remove, then "Yes, remove" takes one back. A placement is one entry and removes whole. | Unit (feed), E2E |
| Points at a stop that is no longer current | Live shows only the current stop and Anytime, with "Earlier stops are on Scores". Scores has "Give points" on every challenge of every revealed stop. | E2E |
| Changing a placement, on Live or Scores | The sheet says "Placed. To change it, remove it on Scores, then enter it again." and has no Save, so 3/2/1 is never given twice | E2E |
| Award sheet open on Crawl admin | The page behind cannot be tapped. Any answer, saved or refused, closes the sheet and shows the toast, so a second tap never gives the points twice | E2E |
| Bingo points on Scores | Read-only totals per team, with a link to Bingo admin, where places are taken back | E2E |
| Points of a challenge deleted on Route | They stay, listed under "Deleted challenges" on Scores with Remove | Unit (grouping) |
| Scores after Locked | Read-only: no Remove, no Give points, and "The crawl is final. Points are locked." | Not tested |
| Remove a placement whose challenge (or stop) was deleted on Route | Its rows show in the Scores list under the Bonus chip. Remove on any of them takes back the whole placement. | E2E |
| Undo tapped on a stale list (the award was already undone, on another phone) | "Already undone. Check the scores." The server finds the award again by id, so it never undoes half a placement or a bingo row. | Not tested |
| Crawl tab standings | One bar per team, highest first, sized against the leader. The leader has a crown and a glow. The guest's own team is outlined in yellow with "You". | Unit (race rows), E2E (two teams) |
| Two teams tied for 1st | Both get the crown | Unit (race rows) |
| The line next to Standings | "No points yet", then "Bingo head starts" while every point is a bingo place or the blackout, then "Latest: +3 Orange · Squad game" | Unit, E2E |
| A guest's view of the current stop | A stop card (name, note, "Up to N pts", map), then "Team vs team" (placements) and "Open points here" (the rest). A placed game lists 1st to 3rd with team dots, the guest's team in yellow. Before that it says 3·2·1. After the final the recap shows instead. | Unit, E2E |
| An open point the guest's team scored | The row is tinted in the team color, with a check and "Scored". Other teams' scores are not shown on the row (the feed has them). | E2E |
| A per-member challenge on the guest view | One dot per member up to the cap, filled in the team color, and "1/3". | E2E |
| All-night challenges | A first-to bounty is struck through once taken, with the team that took it. Any other kind stays open for every team and shows "Scored" for the guest's team. "Closed" after the final. | E2E |
| Past stops | Folded at the bottom with "Kells · you +9" (or "2 stops · you +13"). Opened: every challenge with the teams that scored and their points, the guest's team outlined, or "No points". | E2E |
| Phone tab in the background | Polling stops, and fetches once on return | Not tested |
| Phone offline for a moment | Keeps the last scores, retries on the next tick | Not tested |

## Photos

| Edge case | Expected | Status |
|---|---|---|
| Visitor opens `/photos` without joining | Sent to `/join?next=/photos` | E2E |
| Upload while Photos is Hidden (before Dorian opens it) | Upload form replaced by "Photos open when the weekend starts." `createUploadUrls` refuses too. | E2E |
| Upload switch missing or an unknown value | Read as Auto (the window) | Unit |
| Dorian sets uploads to Locked | Guests see "Uploads are paused.", no picker | E2E |
| Dorian sets uploads to Open before the weekend (testing) | Picker shows any day. Set it back to Hidden after. | E2E |
| Dorian forgets to tap Open on Fri Dec 18 | No uploads until he does. The launch checklist has the step. | None |
| Old stored value `auto` or `closed` | Read as Hidden or Locked | Unit |
| Guest opens `/admin/photos` | Sent to `/admin` for the PIN | E2E |
| E2E run during Dec 18-27 | The Auto check expects closed, so it fails inside the window | Accepted |
| 12 MP camera photo | Resized on the phone to 2000 px (under 1 MB) plus a 400 px thumbnail | E2E |
| EXIF time taken | Read as Pacific wall clock, whatever zone the phone is in | Unit, E2E |
| No EXIF, or a `0000:00:00` date | `taken_at` is null | Unit |
| Caption with line breaks, extra spaces or over 140 characters | One trimmed line, cut at 140 | Unit, E2E |
| Guest saves files from another guest's folder, or a mismatched thumbnail | "That upload is not yours." | Unit |
| `savePhoto` before both files are in the bucket | "The upload did not finish. Try again." | Not tested |
| Same photo saved twice (retry after a dropped answer) | One row | Not tested |
| More than 20 photos picked | First 20 kept, "Up to 20 photos at a time." | Not tested |
| Signal drops mid-upload | Saved photos leave the list, the rest stay, "Upload stopped." Tap Upload again. Each photo keeps its upload URLs until it is saved, and they overwrite (upsert), so the retry writes the same two files and the bucket keeps no file without a photo | E2E (thumbnail dropped) |
| Retry more than 2 hours later | The bucket refuses the old URL, so the phone drops it and the next tap gets a new one. A file from the first try can stay behind | Accepted |
| Second tap on Upload while it starts | The button is off from the first tap to the end, so one upload runs | Not tested |
| Signal drops before the upload starts (the request for upload URLs) | "Upload stopped." The photos stay, and Upload again works | E2E |
| More than 60 photos | The newest 60 show. "Show older photos" adds 60 more per tap, and goes away at the end. The header and chip counts cover every photo (`photo_counts`, migration 0015) | E2E |
| Photos saved in the same instant, across a page break | The next page starts by id, so none is skipped or shown twice | E2E, Unit |
| A tag chip on, with more than 60 photos of that tag | The filter runs in the database, so older photos of that tag are found too, and "Show older" keeps the tag | Not tested |
| A new upload while older pages are open | The first page loads again, the older pages stay, and nothing shows twice | Unit |
| Delete, hide or re-tag a photo from an older page | It changes on screen at once, and the counts follow | E2E (delete) |
| "Show older photos" with no signal | "Not loaded. Check your signal and tap again." The photos shown stay | Not tested |
| File URL without a signature | Refused, the bucket is private | E2E |
| Gallery left open over 1 hour | Signed URLs expire. Pull to refresh. | Accepted |
| iPhone HEIC photo | Safari opens it and the canvas converts it to JPEG | Phone pending |
| HEIC on Android Chrome | Chrome cannot open HEIC: "This photo could not be opened on this phone." | Accepted |
| Tapped photo | Full size over the tab bar, with name, caption and Close | E2E |
| Guest opens the gallery again (or taps a tag chip, or refreshes) | Same photo URLs (`/photos/<id>/thumb`), so the phone uses the files it already has. Signed Storage URLs changed on every load and downloaded every thumbnail again, which could use up the 5 GB Supabase egress quota | E2E (same URL after reload, cache header) |
| Photo file URL without joining, with an unknown id or size, or while Photos is Hidden | 401 or 404, never kept by the phone | E2E |
| Photo file URL for a hidden photo | 404 for guests, the photo for Dorian | E2E |
| Photo hidden or deleted after a phone loaded it | That phone keeps its copy (kept for a year), but the gallery no longer lists it, so it is not shown. New phones get 404 | Accepted |
| Photo taken during a timed card | That card's tag pre-selected (Dinner, Crawl, Airsoft) | Unit, E2E |
| Photo with no time taken | Tag of the card happening at upload time | Unit |
| Taken outside the weekend or between cards | No tag pre-selected | Unit |
| TBD cards (none in content now, an admin edit can clear a start) | Never pre-selected. Guest picks them by hand. | Unit |
| Tag not in the list (typo, old tag, free text) | "Pick a tag from the list." on save and on retag | Unit |
| `?tag=` unknown | Shows every photo | E2E |
| Filter with no matches | "No Topgolf photos yet." | E2E |
| Guest opens someone else's photo | No Delete, no organizer controls | E2E |
| Guest deletes their own photo | Row and both files gone, two taps | E2E |
| Guest calls delete on someone else's photo | Sent to the admin PIN prompt, nothing deleted | Not tested |
| Photo deleted on another phone first | Delete does nothing, no error | Not tested |
| Dorian hides a photo | Gone for guests, still shown to Dorian as "Hidden" so he can unhide it | E2E |
| Dorian changes a tag | Saved at once, the photo moves to that filter | E2E |
| Admin window ended, Dorian taps Hide | PIN prompt, then back to `/photos` | Not tested |
| Tag select on iPhone | 44 points tall (WebKit ignores `min-height` on `<select>`) | E2E (screenshot) |
| Test photos left from phone checks | "Delete all photos" on Photos admin, two taps, also removes stray files | E2E |
| "Delete all photos" with more than 1000 files in one guest folder (500+ photos) | Storage lists 1000 names per call, so the folder is read and emptied 1000 at a time until nothing is left | E2E (1003 files) |
| Dorian blocks a guest from uploading | Guest sees "Uploads are paused." (the same as Locked, so they are not singled out), no picker. While Hidden they see "Photos open when the weekend starts." like everyone. Their photos stay up. Others still upload | E2E |
| Dorian unblocks the guest | Picker back on their next load | E2E |
| Guest blocked mid-upload | `savePhoto` refuses, the photo is not added (files stay as strays, cleared by "Delete all photos") | Not tested |
| Dorian tries to block himself | Organizers are not in the list, and the action ignores them | E2E (list only) |
| Guest removed from `content/guests.ts` | Their photo rows go with them (files stay in the bucket for the export) | Accepted |
| Newest photo, however old | Always the big card, with its upload time ("Fri 9:42 PM"). The same photo is on the wall | E2E |
| Upload time on a page left open | A clock time never goes stale, unlike "5 min ago" (Photos does not refresh on its own) | Unit |
| Same photo open from the card or the wall | The view grows from, and shrinks back to, the one tapped | E2E (both open and close) |
| Tag filter on the roll | No big card, only that tag on the wall. The header and chip counts stay for the whole roll | E2E |
| Tag with no photos | Chip shows no count | Not tested |
| Header count for Dorian | Includes hidden photos, the same set he sees | Not tested |
| Floating "Add photos" at 375 and 393 points | Ends above the tab bar, inside the screen | E2E |
| Last row of the wall | Scrolls clear of the floating button | E2E |
| Photo viewer open | Covers the floating button | Not tested |
| Picked photos | Captions, tags and Upload open in a sheet over the tab bar | E2E |
| Sheet closed (×, Clear, backdrop or Escape) before uploading | Picked photos are dropped. Closing is off during an upload | Not tested |
| Upload finished | Sheet closes, "Photo added." shows above the button for 4 s | E2E |
| Big card on a 3x phone | Uses the 400 px thumbnail, so it is a little soft. Tap for full size | Accepted |

## Bingo

| Edge case | Expected | Status |
|---|---|---|
| Visitor opens `/bingo` without joining | Sent to `/join?next=/bingo` | E2E |
| Two guests | Different layouts, same 24 tiles | E2E, Unit |
| Reload, or the same guest on a second phone | Same layout and marks | E2E |
| Two first visits at once (two phones) | One card saved. The second insert is ignored, both read the same card. | Not tested |
| Quick taps in a row | Every mark saves. Only the last server answer replaces the card on screen. | E2E |
| Tap undone on a second phone | First phone shows it after a reload | E2E |
| Save fails (no signal) | The tap is undone on screen, "Not saved. Check your signal and tap again." | Not tested |
| Free center | Always marked, not a button. The server and the database refuse to change it. | E2E, Unit |
| Position out of range or not a number | Refused by the server action | Unit |
| Zach plays (`is_groom`) | Same as any guest, on his own team. His card shows `zachTiles`: his own text for the 8 Zach tiles, at the same indexes. Dorian's card check shows the same text. | E2E |
| Zach's line or blackout | Points go to his own team, like any guest | E2E |
| Zach's tiles at phone size | No tile text spills out of its square, "Deep bow to thank someone for coming" (36 characters) included | E2E |
| A second guest marked `is_groom` | The database refuses it (unique index `guests_one_groom`), so the seed fails | Manual (local SQL) |
| `is_groom` set after Zach already has a card | The card stores indexes, and the text is picked when the page renders, so his card switches to his tiles with the same layout and marks | Not tested |
| Guest finishes a line | No place yet. "Find Dorian to check your card." Shows at the top of the admin board with "Check line", and the line's squares outlined. | E2E |
| Guests try the card out and make a fake line | Dorian taps "Not a bingo": card cleared, guest leaves the list | E2E |
| Guest's Bingo tab is open when Dorian clears the card ("Not a bingo", "Not a blackout", a removed place) | The phone drops the marks and "Find Dorian" on its next poll, without a reload. The poll's best line for the guest drops below the card's, so the page loads again. Tested for "Not a bingo" | E2E |
| Dorian confirms three lines | 1st, 2nd, 3rd in confirm order on every phone within ~5 s, no reload | E2E |
| Guest unmarks a tile after Dorian loaded the page, then he confirms | "No line anymore. Nothing given." | E2E |
| 4th line | "The three places were already taken.", no points, no "Check line" | E2E |
| Two lines finished at the same moment | Table lock gives one place each. Unique index on `place` is the backstop. | E2E (5 claims at once) |
| Unmark after a confirmed win | Place and points stay. Honor system. | E2E |
| Second line, or the same line again | Same place, no second award | E2E |
| Winner with no team | Place, no award row. Dorian adds points by hand. | E2E |
| Bingo win before the team reveal | Award row saved. Names show on the podium, scores stay hidden until the reveal. | E2E |
| Head start after the reveal | Team totals include 3, 2, 1 | E2E |
| Line patterns | 12 lines, free center counts, no wrap across rows, near misses | Unit |
| Wrong or troll win | Dorian removes it on `/admin/bingo`: place and points taken back, marks cleared, other places kept. The next confirm gets the lowest free place. | E2E |
| Removed place is the last one taken | The next confirm gets it | E2E |
| Removed place is not the last one taken | Every winner below moves up one place, with their points. The last place opens for the next confirm. | E2E |
| Place taken back while a gap made by hand is above a winner (1st and 3rd held, 1st removed) | 3rd moves up to 2nd only. 1st stays free for the next confirm. | Not tested |
| Guest moved up by a removal, with a phone open | Toast "<name> got 2nd!" and the podium updates on the next poll | Not tested |
| Guest with a line while 3rd is held and a lower place is free | "Find Dorian to check your card.", not "places taken". The card counts held places, not the highest one. | E2E |
| Double tap on Save with None | Undoes one award only. The second save says "Nothing changed." | Not tested |
| Admin taps a bingo control below the fold | Panel closes, and a message right under it says what changed. The list that changed may be off screen. | E2E |
| "Clear all bingo" with nothing to clear | "Nothing to clear. No one has a card yet." | E2E |
| Test data from preview checks | "Clear all bingo" on `/admin/bingo` deletes every card and bingo point | E2E |
| Guest opens `/admin/bingo` | Sent to `/admin` | E2E |
| Guest removed from content after winning | Card deleted with the guest. Their place stays empty, the next line never reuses it. | Accepted |
| Long tile text on a 375-point phone | Fits the square, last row clears the tab bar | E2E (screenshot) |
| No winners yet | Podium shows 1st, 2nd and 3rd as "Open" | E2E |
| A line is one tap from done, before the guest's first line | "1 away!" badge by the title, the finishing square gets a dashed outline | E2E |
| One square finishes two lines | Outlined once | Unit |
| Guest already has a line | No badge and no dashed squares. A second line wins nothing. | E2E |
| "Who is close" | Every player's best line (x/5) to every guest, "You" first, then closest to done. Names only, so safe before the team reveal. | E2E |
| Player never opened the Bingo tab | Left out of "Who is close" (no card yet) | Not tested |
| Another player marks a tile | Their "Who is close" row updates within ~5 s, no reload. Your own row updates on the tap. | E2E |
| Long winner name on the podium | Wraps to a second line in its column, never cut. The step grows to fit. | Not tested |
| Dorian confirms a line or a blackout | Every phone with the Bingo tab open shows a toast within ~5 s: "<name> got 1st!", "You got 1st!" on the winner's phone, "<name> got the blackout!" | E2E |
| Wins already confirmed when the Bingo tab opens | No toast. The podium shows them. | E2E |
| Several wins in one 5 s poll | One toast, naming the last of them. The podium shows all. | Not tested |
| Guest on another tab when a win is confirmed | No toast there (only the Bingo tab polls). The podium shows it on the next visit. | Accepted |
| Tile text edited after cards exist | Cards show the new text. Reordering or adding tiles would scramble cards. | Accepted |
| Guest marks all 24 tiles | No blackout yet. "Blackout! Find Dorian to check your card." Shows at the top of the admin board with "Check blackout" and the full card. | E2E |
| Dorian confirms a blackout | "Blackout: <name>" in a full-width row under the podium on every phone within ~5 s. +3 for the team, source `blackout`. | E2E |
| Full card after someone else got the blackout | "Blackout! Someone already got the blackout." | E2E |
| Blackout winner whose line is not confirmed yet | Sees both "Bingo! Find Dorian to check your card." and "Blackout! You got the blackout." Both are true. | Accepted |
| Line winner blacks out | Keeps the line place and also gets the blackout | E2E |
| Second full card after a confirmed blackout | No "Check blackout", no points | E2E |
| Two blackout confirms at the same moment | Table lock gives it to one. Unique index on `blackout_at` is the backstop. | E2E (4 claims at once) |
| Dorian takes back a blackout while another full card is confirmed at the same moment | The take-back clears the blackout and undoes its +3 in one locked step (`remove_bingo_blackout`, migration `0016`). The live +3 always belongs to whoever holds the blackout, never to the guest who lost it | E2E (10 rounds) |
| Guest unmarks a tile after Dorian loaded the page, then he confirms the blackout | "No blackout anymore. Nothing given." | E2E |
| Fake blackout | "Not a blackout" clears the marks. A line place stays. | E2E |
| Wrong blackout | Blackout switched off in "Change place": award undone, marks cleared, a line place stays. The next full card can win it. | E2E |
| Dorian removes 1st place while a blackout stands | Only the 1st-place +3 is undone. The blackout +3 stays (different source). | E2E |
| Blackout winner with no team | Blackout, no award row | E2E |
| "Clear all bingo" after a blackout | Blackout and its award deleted too | E2E |
| "Reset crawl" or the crawl undo after a blackout | The blackout award stays, the same as the line head starts | E2E |
| Blackout pattern | All 25 squares, the free center counts, 24 of 24 needed | Unit |
| Several lines waiting on `/admin/bingo` | Listed in the order guests finished them (`line_at`, `full_at`), not by name | E2E |
| Guest breaks a waiting line, then finishes it again | Loses the spot: a new call, at the back of the list | E2E |
| Quick taps on one card at the same moment | `set_bingo_mark` locks the row, so the call times always match the saved marks | Not tested |
| "Not a bingo", "Not a blackout" or a remove | Also clears the call times, so the card leaves the list until the guest finishes a line again | Not tested |
| Card written straight to the database (fixtures, cards from before 0010) | No call time: waits after the timed cards, then by name | Accepted |
| Dorian gives a place by hand to a guest with no card or no line | Card made, place and head start given | E2E |
| Hand-given place someone holds | The holder loses it and its points in the same step, keeps their marks, and waits for a check again if the line is still there | E2E |
| Guest moved from one place to another by hand | The old place is freed and its head start undone | E2E |
| 3rd given by hand while 1st and 2nd are free | The next confirm gets 1st (lowest free place) | E2E |
| Blackout given by hand while someone holds it | The holder loses it and its +3, keeps their card | E2E |
| Hand-given place to a guest with no team | Place, no award row (same as a confirm) | Not tested |
| Guest has more than one finished line | Only the first one is outlined | Not tested |
| Save in "Change place" with nothing changed | "Nothing changed." No award moves | E2E |
| One save changes the place and the blackout | Both change, and the answer names both | Not tested |
| Double tap on Save with the blackout off | Undoes one award only | Not tested |
| Guest opens `/bingo` while bingo is Hidden | "Bingo opens at Friday dinner." and a one-line hint in one card (`teaser` in `content/bingo-tiles.ts`). No card made, no winners, no "Who is close" | E2E |
| Guest opens `/photos` while uploads are Hidden | "Photos open when the weekend starts." and a one-line hint in one card (`content/photos.ts`). No gallery, tags or counts, and no photo leaves the server | E2E |
| Guest reads `/api/bingo` while bingo is Hidden | `{ mode: 'hidden' }`, empty lists, no names | E2E |
| No `bingo_mode` row, or an unknown value | Hidden | Unit |
| Dorian opens bingo while a guest watches | Card shows on the next poll, no reload | E2E |
| Dorian locks bingo while a guest has the card open | Card locks on the next poll: marks, podium and "Who is close" stay, tiles disabled, "Bingo is over. Cards are locked." | E2E |
| Guest taps a tile on a locked card from an old page | `setMark` refuses it, nothing saved | E2E (hidden), Not tested (locked) |
| Locked card one tap from a line | No "1 away!" and no dashed hints | Not tested |
| Locked notice on a phone | Sits above the card, so the tab bar never covers it (it was under the card and hidden) | E2E (screenshot) |
| Dorian confirms a line after locking | Works: admin actions ignore the switch | Not tested |
| Dorian hides bingo while a guest has the card open | Tap is refused and not saved. Page goes back to "opens soon" on the next poll | E2E |
| "Clear all bingo" after Dorian opened it to test | Bingo is Hidden again | E2E |
| Bingo switch on a 375 to 412 point phone | Hidden, Open and Locked in one row | E2E |
| Guest who already has a card, after Dorian hides bingo | Plan hides the bingo ring, like the Bingo tab | Not tested |

## Tab bar

| Edge case | Expected | Status |
|---|---|---|
| Before the reveal, with bingo Hidden | "Soon" pill on Crawl and Bingo. Screen readers hear "Crawl, opens soon" | E2E |
| Dorian reveals teams and opens bingo | Pills gone on the next page load | E2E |
| Bingo Locked | No "Soon" on Bingo | Not tested |
| Photos Hidden | "Soon" on Photos | E2E |
| Photos Open | No "Soon" on Photos | E2E |
| Photos Locked (a pause or after the weekend) | No "Soon" on Photos (it would be wrong) | E2E |
| "Soon" pill on a 375 to 412 point phone | Stays inside its own tab | E2E |

## Calendar

| Edge case | Expected | Status |
|---|---|---|
| TBD cards (none in content now, an admin edit can clear a start) | Left out of the file and the picker | Unit |
| Times across PST and PDT | Correct UTC times | Unit |
| Commas and long lines in the file | Escaped, folded at 75 octets | Unit |
| A semicolon in a place or title (typed on /admin/plan) | Escaped as `\;`, so strict calendar apps keep the whole value | Unit |
| iPhone taps the calendar file | Apple Calendar offers to add the events | Phone |
| Only some events ticked | File holds only those | Unit, Manual |
| Unknown tag in `?events=` | Ignored | Unit |
| Old `/api/calendar.ics` link with no `?events` | Every event | Unit |
| Nothing ticked (Apple) | "Pick at least one event.", no Apple button | Manual, E2E |
| Google: several events from one tap | Phones block extra tabs, so every event gets its own Google button with its time, in time order. No checkboxes on Google: the tap is the pick | E2E, Phone pending |
| Apple or Google | A switch at the top of the sheet picks one. Apple shows the checkboxes and the one-file button, Google shows the per-event buttons. The pick stays when the sheet reopens. Apple ticks do not change the Google buttons | E2E |
| Google button tapped | It turns to "Opened" and still opens again. Reopening the sheet clears "Opened" | E2E |
| Card with no end time in Google | One hour long | Unit |
| Times change after a guest added events | Their calendar keeps the old times. Post a note in the group chat. | Accepted |

## Itinerary

| Edge case | Expected | Status |
|---|---|---|
| Phone set to another time zone | "Happening now" uses Pacific time | Unit |
| Card with no end | "Now" until the next card starts | Unit |
| TBD card | Never marked "now" | Unit |
| TBD card with a time hint | Shows the hint big ("afternoon") and "time TBD" | Not tested (no content card has a hint since Dec 2) |
| Card with an arrive-early note | A yellow line with a clock icon, on the card and the Now card | Not tested (no content card has one since Dec 3) |
| Before the weekend | The next event gets the yellow border and a "Next" badge. No other card has the border | E2E |
| During the weekend | The yellow border and a "Now" badge move to the event happening now | E2E |
| Final round card | Keeps its badge and violet glow, never the border on its own | E2E |
| Countdown, a minute or more left | Three tiles: days, hours, minutes. Screen readers hear one line ("Starts in 4h 12m") | Unit, E2E |
| Weekend live (Dorian set Plan to Live) | Plan shows the Now card, Up next, tiles and a short timeline. The header is compact | E2E |
| Between events (Saturday morning) | The big card shows the next event as "Next up" | E2E |
| After the weekend | Plan goes back to the full itinerary, with no countdown | E2E |
| Visitor not signed in, during the weekend | One tile asks them to sign in | E2E |
| Teams not revealed, or guest with no team | No team tile. The bingo tile takes the full row, so there is no gap | E2E (not revealed), Not tested (no team) |
| No bingo card yet (Bingo tab never opened) | No bingo tile. Plan never creates a card | Not tested |
| Crawl Locked (final) | The team tile says "Your team · Final", and screen readers hear "finished 1st" | E2E |
| Bingo Locked | The bingo tile says "Bingo is over" in place of "N to go". "Bingo!" stays for a guest with a line | E2E |
| Photos Hidden | The photos tile says "Photos open soon." and shows no photo, like the closed gallery | E2E |
| Bingo Hidden at Friday dinner | The Now card has a Directions button, not "Open bingo" (the Bingo tab only says "Soon") | E2E |
| First load while Plan is Live | The page shows the itinerary for a moment, then the live view once the page script runs | Accepted |
| Plan view set to Live | Every phone shows the live view, even before or after the weekend (Next up before it starts). It is the only way in: the clock never turns it on | E2E |
| Plan view set to Itinerary | Every phone shows the itinerary, even during the weekend | E2E |
| The clock reaches the weekend and Plan is on Itinerary | Nothing changes: the itinerary stays, no Now card and no live dot. Dorian must tap Live | E2E |
| Old stored value `auto` or no row | Read as Itinerary | Unit |
| Plan view changed while a guest has Plan open | The guest sees it on their next load | Accepted |
| A guest opens /admin/plan | "This page is for the organizer only." | E2E |
| An event time or place changes during the weekend | Dorian edits it on Plan admin. Guests see it on their next load, with an "Edited" tag and the original on the admin row | E2E |
| Edit with the end before the start | Refused with "The end must come after the start." Nothing is saved | Unit, E2E |
| A refused edit | The fields keep what Dorian typed, so he fixes one field instead of all. React's form reset is not used, because it also runs when the action returns an error | E2E |
| Edit that moves an event past its neighbor (Dinner to 10 PM, after the 9:15 crawl) | Refused with "This would start after Bar crawl (9:15 PM). Move that one first." Plan lists events in content order, so the start must stay between the timed events around it. Equal starts and TBD events in between are fine | Unit, E2E |
| Edit with a start on another day | The phone's picker keeps the start on the event's day. The server refuses it too | Unit |
| Edit with an end and no start | Refused with "Add a start time, or clear the end." | Unit |
| Put a TBD event back to TBD from a phone | Reset puts back the original, TBD included. A phone's time picker cannot always be cleared, so there is no TBD switch | E2E (resets to a timed original: no content card is TBD now) |
| Give a TBD event a time (Saturday's dinner, made TBD by an edit) | It shows its time and place, and joins the calendar file. A blank start keeps it TBD, so a place can come first | Unit, E2E |
| Save an event with its original values | Counts as a reset, so it is not marked "Edited" | Unit |
| Edited last end later than the content's | Plan stays live and the live dot stays on until the edited end | Unit, E2E |
| Calendar file after an edit | New times, same UID as before the edit (from the content start), so a calendar app can match it | Unit, E2E |
| A content TBD event that gets a time from an edit | Fixed UID `tbd-<tag>`, so it stays one event in the calendar app | Not tested (no content card is TBD since Dec 2) |
| Event already added to a phone calendar, then edited | The phone keeps the old time until the guest adds it again. A calendar file is imported once, not followed | Accepted |
| Photo uploaded during an edited event | The tag guess uses the edited times | Not tested |
| Malformed `settings.itinerary_edits` row | Ignored entry by entry, Plan shows the content | Unit |
| Live dot on the Plan tab | Shows on every tab while Plan shows the live view (clock or switch). Hidden otherwise. Static with Reduce Motion on | E2E |

## Zach's surprise

| Edge case | Expected | Status |
|---|---|---|
| Zach opens Plan before the weekend | Real times, vague titles and cities ("Mystery activity"), no tags, no description, no calendar button. Only the vague text is sent to his phone | E2E |
| A card has no `hidden` text | Shows as "Surprise" with no place | Unit |
| Any real title, place, address, description or note | Never in a censored card (checked for every content card) | Unit |
| Zach's tab bar before the weekend | Plan and Me only. No Bingo, Crawl or Photos, no icon, no title | E2E |
| Zach opens `/bingo`, `/crawl` or `/photos` by URL before the weekend | Sent back to Plan | E2E |
| Zach calls `/api/state`, `/api/bingo` or `/api/calendar.ics` before the weekend | 403, nothing sent | E2E |
| Plan goes live (the Live switch) | Tabs appear and follow Dorian's Hidden/Open/Locked switches. Plan is the same live view as every guest (Now, Up next, timeline, full plan), but every event keeps its vague title and city, also the one happening now | E2E |
| The phone is open while an event starts or ends, or the weekend ends | The page reloads its server data at each of those times, and when the phone wakes up | Not tested (clock) |
| Weekend over (Plan on Itinerary, after the last end) | Zach sees everything, like any guest | Unit |
| Plan is Live after the last end | Zach keeps the live view until Dorian sets Itinerary, then sees everything | Unit |
| Dorian turns "Zach's surprise" Off in Plan admin | Zach sees the real plan and every tab on his next load | E2E |
| A visitor who has not signed in (could be Zach) | The same surprise: vague plan, a "Sign in to see the full plan." link, Plan and Me only, no calendar button or file | E2E |
| That visitor signs in as another guest | Real plan and every tab, also on the same phone that stored the hidden tabs | E2E |
| Another guest | Full plan and every tab, unchanged | E2E |
| Zach switches tabs (client-side) while the bar loads | The fallback bar uses the last answer, kept in `localStorage`, so no hidden tab flashes | E2E |
| Zach reloads the page | A script in `<head>` reads the same answer and hides the tabs with CSS before the first paint | E2E |
| Zach's very first page load on a phone (nothing stored yet) | The full bar shows for a moment, then shrinks to two tabs | Accepted |

## Motion

| Edge case | Expected | Status |
|---|---|---|
| Phone has Reduce Motion on | No fades, flips, glow pulse, confetti or photo morph. Everything still works | E2E (the suite runs with Reduce Motion on) |
| Browser without view transitions (iOS before 18.2) | Hard cut between tabs, photo opens without the morph | Accepted |
| Tab tap with motion on | Client navigation (`next/link`): the pill slides to the new tab (`<ViewTransition name="tab-pill" default="none">`) | Checked by hand (probe: the pill animation runs on a tab switch) |
| Bingo tap, poll or other in-page update with motion on | No page-wide view transition. Only the tab pill has a name, and `default="none"` keeps it still unless it moves to another page | E2E (confetti test, 18 runs), Checked by hand (probe: 0 view transitions from 3 taps, was 3) |
| A page's streamed content appears after the fallback | One soft cross-fade, once per page | Accepted |
| Each full page load | Prefetches the other tabs' shells (8 requests, no Supabase call), each one through `proxy.ts` | Checked by hand (`npm run measure:local`) |
| Countdown before the page's script runs | The tiles show dashes at the same size, so the header does not jump | Not tested |
| Countdown once the first card starts | Line is gone | E2E |
| Bingo tap that finishes a new line | Line glows, one confetti burst, then it clears | E2E |
| Bingo tap that does not finish a line, or a card loaded with a line already | No confetti | E2E (tap), Not tested (load) |
| Tiles marked before the page loads | Do not flip on load. Only tapped tiles flip | Not tested |
| Photo opened then closed with motion on | Thumbnail grows to full size and shrinks back | E2E |

## Operations

| Edge case | Expected | Status |
|---|---|---|
| Free Supabase project idle for 1 week | Daily cron on `/api/health` keeps it awake | Phone (cron active in Vercel) |
| E2E run with `.env.test.local` pointing at the real database | Suite refuses to run | Not tested (guard in `e2e/env.ts`) |
| E2E run with the local stack stopped | Suite refuses to run and says to run `npm run db:start` | Not tested (guard in `e2e/env.ts`) |
| Local stack URL not on this Mac | Suite refuses to run | Not tested (guard in `e2e/env.ts`) |
| Someone on the same network tries the local database | Ports listen on `127.0.0.1` only (`npm run db:start`) | Checked by hand (`lsof`, and the LAN address refuses) |
| Two e2e workers run at the same time | Each uses only its own stack and server, so neither sees the other's data | E2E (full suite passes with 2 workers) |
| Two e2e runs at once (two worktrees, or `db:start` during a run) | The second one stops at once and names the first run's worktree. A lock left by a killed run is removed by the next run. | Checked by hand (second run blocked, `kill -9` lock taken over) |
| `npx playwright test` without the lock | Config refuses to load and says to use `npm run e2e` | Checked by hand |
| Local stack 2 not running | Suite refuses to run and names the stack | Not tested (guard in `e2e/env.ts`) |
| Migration forgets a grant | Local suite fails with "permission denied", like hosted | Checked by hand in the spike |
| Traffic flood | Vercel blocks basic floods. Hobby pauses, never bills. | Accepted |
| Many guests poll at once | One shared copy of the crawl and bingo poll data per Vercel instance, at most 2 s old (`lib/poll-cache.ts`). Supabase requests per poll stay about flat as guests join | Checked by hand (`npm run measure:local`: 7.5 to 2.5 requests per poll with 20 guests) |
| Dorian awards points or changes bingo, and the poll lands on another Vercel instance | That instance still has the old copy: the change shows up to 2 s later than on the instance that ran the action | Accepted |
| A guest's first visit to Bingo makes their card | "Who is close" on other phones shows them up to 2 s later. The page itself is not cached, so their own tab shows it at once | Accepted |
| A copy older than 2 s | Never sent. The poll waits for a fresh read | Checked by hand (direct database write seen on the next poll, 0.9 s later) |
| Dorian flips a switch and the admin page reloads after the action | The page shows the new value: the settings read is shared within one page render only (`lib/settings.ts`), and actions read fresh | E2E (admin crawl, bingo, photos and Plan view tests) |
| A signed-out phone polls `/api/state` or `/api/bingo` | 401, nothing sent. The data read starts alongside the guest check and is dropped | E2E (`the polled API routes report their database calls`) |
| Two phones open Bingo for the first time at once | One card: the card is read first, and only a missing one is inserted, with the second insert ignored | Not tested (race) |
| E2E tests write to the database and read right after | `E2E_NO_POLL_CACHE=1` turns the poll cache off for the test server only | E2E (full suite) |
