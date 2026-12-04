# Bingo tiles: brainstorm and decisions

Last updated: Mon Nov 30, 2026. Owner: Dorian.
This file holds the tile brainstorm for T6. The final 24 are in `content/bingo-tiles.ts`, with Zach's versions in `zachTiles` (see "Zach's card"). Edit tile text in both places. Rules for the game itself live in `docs/implementation.md` (T6 and T7).

## Fixed constraints

- Exactly 24 tiles plus the free center square. Every card uses the same 24 tiles in a different shuffled order.
- After guests have cards, edit tile text only. Never reorder, add or remove tiles: each card stores indexes into the list. Run "Clear all bingo" after preview checks, before Dec 18.
- Tile text fits a square on a 375-point phone: up to 4 lines, about 35 characters at most.
- About 15 players, Zach included. Zach's card swaps the 8 Zach tiles for his own text (see "Zach's card"). Dinner is Fri Dec 18, 7:00 to 9:30 PM, at Fogo de Chao, 930 SW 6th Ave, Portland.
- Winning is unchanged: the first 3 lines Dorian confirms win a prize and give the team +3, +2 and +1.
- Tile text changes need a code push. On the night Dorian has only his phone, so every tile must work with no edits.

## Decisions

| Decision | Why |
| --- | --- |
| Keep 24 tiles, no larger pool | A simulation of a 30 or 36 tile pool (each card draws 24) did not change the pace or the pileups. It would also leave the best tiles off a third of the cards. |
| Tag every tile by gate: instant, service, slow | With dares, the pace depends on when a tile can first happen, not on how hard it is. See "Dare simulation" below. Current count: 8 instant, 14 service, 2 slow. |
| Every tile also has a difficulty tag (easy, medium, hard) | The tag shows the effort. The gate shows the timing. Current count: 14 easy, 8 medium, 2 hard. |
| Every tile names a witness | Dorian checks the card with the guest before he confirms a line. Each tile needs someone he can ask: Zach, the guest who took part, a tablemate, or the Photos tab. Tiles that only the guest can know are out. |
| Zach can get mobbed | He is the star of the weekend. Many guests doing the same Zach tile is fine while it stays wholesome. |
| Keep the free space | 4 of the 12 lines go through it, so lines come fast enough for a 2.5 hour dinner. |
| Tiles are dares | You mark a tile only when you did it yourself. No table moments: a moment like a group photo or the bride calling completes the tile for every guest at once. |
| "Table moment" is a note for Dorian only | It never shows in the tile text. Put it in a code comment next to the tile. |
| No "(1)" on drink tiles | Removed by Dorian (Dec 1). It was meant as "one drink is enough", and one drink still completes a drink tile. |
| Types | Wholesome with Zach, involves Zach, eating challenges suited to Fogo, easy to medium drinking challenges, guest mixing. |
| Food tiles use items that are almost sure to be there | Fogo's site marks some Market Table items as seasonal. Those are out. Menus are "specific to each location", so the booking manager confirms the rest. |
| Keep 1 line to win, add a blackout | Lines are the early icebreaker. The blackout keeps the card alive for the rest of dinner. |
| The first blackout gives the team +3 | Same as the 1st line. The median blackout comes only about 30 minutes after the lines, so a bigger prize would make the lines feel small. |
| A line winner can also win the blackout | The fastest line winners are the most likely to chase it. If they cannot win it, their cards are dead after 7:30. |
| A mocktail counts on the drink tiles, and the tile says so | Otherwise a non-drinker can never black out. Tile 22 already says "drink", which covers a mocktail. |

### Every tile can happen up to 15 times

Every guest has every tile, so each dare can happen once per guest. This is fine for "Toast Zach". It is not fine for anything that sends Zach drinks or keeps calling on the staff. Rejected for this reason: "Order Zach a drink", "Take a shot with Zach", "Order a round of shots", "Get a gaucho to toast Zach".

## Pace simulation (first version, before dares)

4,000 simulated dinners per setup: 16 players, 150 minutes, each tile happens once for the whole table and each guest spots it with some chance. Rates are guesses, so read the minutes as rough. The comparison between setups is more reliable than the exact times.

| Easy/Medium/Hard | 1st line | 2nd | 3rd | Fewer than 3 winners by 9:30 |
| --- | --- | --- | --- | --- |
| 17/5/2 | 7:27 | 7:35 | 7:40 | 0% |
| 14/7/3 | 7:31 | 7:40 | 7:47 | 0% |
| **12/8/4** | **7:36** | **7:47** | **7:55** | **2%** |
| 10/10/4 | 7:41 | 7:53 | 8:04 | 5% |
| 8/10/6 | 7:48 | 8:05 | 8:17 | 17% |

Caveat: this version modeled events that just happen. It is replaced by the dare simulation below.

## Dare simulation

**Card check.** 20,000 shuffled cards. Share of cards with a line made only of easy tiles plus the free space:

| Easy/Medium/Hard | Cards with an all-easy line | Of 16 players |
| --- | --- | --- |
| 12/8/4 | 31% | about 5 |
| 10/10/4 | 12% | about 2 |
| 8/10/6 | 4% | about 0.6 |

Same check by number of instant tiles: 4 gives 0%, 5 gives 0.2%, 6 gives 0.7%, 7 gives 1.8%, 8 gives 3.6% of cards.

**Pace.** 3,000 to 4,000 dinners per setup, 16 motivated players. Each tile has an earliest time and a spread per guest. Instant tiles start at 7:05. Toasts go one at a time, 2 minutes each. Drinks and sides start at 7:15, meat at 7:20. Slow tiles start at 7:30 to 7:40 and spread over an hour. Some guests skip some tiles (for example 40% skip shots). The bride call is at 8:15 if Dorian sets it up. The rates are guesses, so compare setups, not exact minutes.

| Setup | 1st | 2nd | 3rd |
| --- | --- | --- | --- |
| Old draft (about 10 instant tiles) | 7:21 | 7:25 | 7:28 |
| **Current 24: 6 instant, 12 service, 6 slow** | **7:26** | **7:30** | **7:34** |
| Current 24, no free space | 7:30 | 7:36 | 7:41 |
| 6 instant, 9 service, 9 slow | 7:30 | 7:36 | 7:42 |
| 4 instant, 8 service, 12 slow | 7:41 | 7:52 | 7:59 |
| Current 24, 2 lines to win | 7:39 | 7:46 | 7:52 |
| 6 instant, 9 service, 9 slow, 2 lines to win | 7:52 | 8:03 | 8:13 |

In every setup, 3 winners came before 9:30. The bride call at 8:15 did not change the times, because it comes after the 3rd winner.

What this shows: with 16 guests who push, the 3 fastest players always finish fast. Capping instant tiles helps a little. Only "2 lines to win" or a mostly slow card moves the 3rd winner past 8:00.

**Decision:** keep 1 line to win, as an early icebreaker, and add a first blackout as the long game. No change to line detection.

**Final 24.** 4,000 dinners, same model:

| Result | Time |
| --- | --- |
| 1st, 2nd, 3rd line | 7:25, 7:28, 7:31 |
| Blackout, nobody chases it | 0.7% of dinners |
| Blackout, 3 guests chase every tile | every dinner, median 7:56 |

8 instant tiles put a line of only instant tiles on about 3.6% of cards. A blackout uses all 24 tiles, so the shuffle does not matter for it. The slowest tiles decide it: "Try 10 cuts" and "Get a stranger to toast Zach". A blackout happens only if someone chases it, so announce it at the start.

## Fogo de Chao context

From the group booking manager's Full Churrasco Experience menu (confirmed), plus web research.

- **Market Table & Feijoada Bar** (self-serve, as often as you like): seasonal salads, exotic fruits, feijoada (black bean stew with sausage and rice), charcuterie, superfoods.
- **Fire-roasted meats**, carved tableside by gaucho chefs: filet mignon, beef ancho (bone-in ribeye), fraldinha (bottom sirloin), picanha (prime part of the top sirloin, the signature cut), lombo (pork), cordeiro (lamb picanha, chops), maminha (spicy steak), costela (beef ribs), medalhões com bacon (bacon-wrapped chicken and steak), torresmo (pork belly), alcatra (top sirloin), linguiça (spicy pork sausage), frango (chicken), bisteca de porco (double bone-in pork chop), seasonal cut. 15 in all.
- **Brazilian side dishes**, served throughout the meal: crispy polenta, pão de queijo (cheese bread), queijo assado (fire-roasted cheese), caramelized bananas, seasonal items.
- **Not on the group menu:** dessert, drinks and premium upgrades. Drinks are likely a separate tab.
- **Fish or cauliflower option:** branzino, salmon or cauliflower steak can replace the meat. The final count is due 48 hours ahead.
- **Card:** each guest gets their own two-sided card. Green means bring meat, red means pause. One source says one card per table, so confirm with the booking manager.
- **From reviews:** gauchos bring picanha often and filet less often. The gaucho asks whether you want honey on the pork belly. Seating delays are a common complaint even with a reservation. The private-party contact is (503) 704-2020.
- **Cheese bread:** the size of the table basket is not published. À la carte orders are 12 pieces.
- **Signature drink and dessert:** caipirinha (cachaça, lime, sugar) and papaya cream (older sources).

## Current 24 (final draft)

Gate: **Instant** (anyone can do it at 7:05), **Service** (waits on drinks, sides or gauchos), **Slow** (takes most of the dinner). Difficulty: E, M, H. Witness: who Dorian asks before he confirms. Notes are for Dorian only and never show on the tile.

| # | Tile | Type | Gate | Diff | Witness | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Give Zach a hug. | Wholesome | Instant | E | Zach |  |
| 2 | Toast Zach with a memory. | Wholesome | Instant | E | Table | Toasts go one at a time, so they spread out. |
| 3 | Take a selfie with Zach, post to Photos. | Involves Zach | Instant | E | Photos tab | Uploads open Dec 18 at 6 PM. |
| 4 | Post an old Zach photo to Photos. | Involves Zach | Instant | E | Photos tab | Taken outside the weekend, so it uploads with no tag. A Throwback tag is a possible later add. Part of Zach's keepsake. |
| 5 | Zach picks your next cut of meat. | Involves Zach | Service | M | Zach | You eat it, not Zach. 15 guests cost Zach 15 answers, not 15 bites. |
| 6 | Get a stranger to toast Zach. | Involves Zach | Slow | H | Zach |  |
| 7 | Ask for honey on the pork belly. | Eating | Service | E | Tablemate | Works even if the gaucho never offers. |
| 8 | Ask for just burnt bits. | Eating | Service | E | Tablemate | The outer edges of each skewer are the most charred. |
| 9 | Ask for the thinnest slice. | Eating | Service | E | Tablemate |  |
| 10 | Make a cheese bread slider. | Eating | Service | E | Tablemate | Split a pão de queijo, put a slice of meat inside. |
| 11 | Get a gaucho to explain a cut. | Eating | Service | M | Tablemate | The animal, where on the animal, how it is cooked. |
| 12 | Eat feijoada with farofa. | Eating | Instant | E | Tablemate | Fogo FAQ: the Feijoada Bar has the stew, white rice and farofa. Guests learn what farofa is. |
| 13 | Eat beef, pork, lamb and chicken. | Eating | Service | M | Tablemate |  |
| 14 | Eat a whole side dish, then reorder. | Eating | Service | M | Tablemate | Any side. The reorder keeps the table fed. |
| 15 | Ask for just the picanha fat cap. | Eating | Service | M | Tablemate |  |
| 16 | Try 5 cuts. | Eating | Service | E | Tablemate |  |
| 17 | Try 10 cuts. | Eating | Slow | H | Tablemate | Was "all 15". The seasonal cut may never come around. |
| 18 | Eat a Malagueta pepper. | Eating | Instant | M | Tablemate | Hot Brazilian chili on the Market Table antipasti (national site). Confirm for Portland, and whether whole or sliced. |
| 19 | Cheers with 5 guests. | Drinking | Instant | E | Those guests | Any drink, water too. |
| 20 | Order a caipirinha or mocktail. | Drinking | Service | E | Tablemate |  |
| 21 | Shot / mocktail with 3+ guests. | Drinking | Service | E | Those guests |  |
| 22 | Order a drink Zach suggests. | Drinking | Service | M | Zach | A mocktail counts. Zach can suggest one. |
| 23 | Learn how a guest met Zach. | Mixing | Instant | E | That guest |  |
| 24 | Pick a cut for a guest. | Mixing | Service | M | That guest |  |

Counts: 2 wholesome, 4 involves Zach, 12 eating, 4 drinking, 2 mixing. 8 instant, 14 service, 2 slow. 14 easy, 8 medium, 2 hard.

## Zach's card

Decided Dec 3: Zach plays. 8 tiles are about Zach, so his card has his own text for them, at the same index. The other 16 are the same as everyone's. Each Zach tile happens only once (only Zach has it), so the "up to 15 times" rule does not apply to them.

| # | Everyone's tile | Zach's tile | Gate | Diff | Witness | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Give Zach a hug. | Hug someone from every team. | Instant | E | Those guests |  |
| 2 | Toast Zach with a memory. | Deep bow to thank someone for coming. | Instant | E | That guest | 36 characters. Check the fit at phone size. |
| 3 | Take a selfie with Zach, post to Photos. | Take a selfie with the entire table. | Instant | M | Table | About 15 people stop for one photo, so medium. Not a table moment: only Zach has it. |
| 4 | Post an old Zach photo to Photos. | Post an old pic with a guest to Photos. | Instant | E | Photos tab | Part of Zach's keepsake. |
| 5 | Zach picks your next cut of meat. | A guest picks your next cut. | Service | M | That guest |  |
| 6 | Get a stranger to toast Zach. | Get a stranger to guess the groom. | Slow | H | Tablemate | Zach must not say he is the groom. |
| 22 | Order a drink Zach suggests. | Order a drink someone suggests. | Service | M | That guest | A mocktail counts. |
| 23 | Learn how a guest met Zach. | Ask a guest for marriage advice. | Instant | E | That guest |  |

Zach's counts: 8 instant, 14 service, 2 slow (same as everyone's). 13 easy, 9 medium, 2 hard (tile 3 moves from easy to medium).

## Open items

- [x] Blackout rules: +3 for the team, and a line winner can also win it. See Decisions.
- [x] Blackout code: detection in `lib/bingo.ts`, a separate confirm with undo on `/admin/bingo`, and points on the scoreboard. Shipped in PR 31 (T7).
- [x] Blackout confirm: spot-check 3 tiles with their witnesses, not all 24. Shipped in PR 31, removed in PR 35: every guest has the same tiles, so Dorian checks the board itself.
- [ ] Booking manager: Malagueta peppers on the Portland Market Table (whole or sliced)? Feijoada Bar with rice and farofa? Are drinks and dessert in the package? Fish or cauliflower option needed? Cheese bread basket size? Is there a mocktail menu?
- [x] Non-drinkers: a mocktail counts on tiles 20, 21 and 22. See Decisions.
- [x] Fit at phone size (e2e screenshots, Nov 30). Tile 21 is now "Shot / mocktail with 3+ guests" ("(1)" removed Dec 1): it was 36 characters, and "Shot/mocktail" broke mid-word on Pixel 9. Tiles 6 and 10 were shortened, because they took 5 lines.
- [ ] Bingo prize.

## Rejected ideas

| Idea | Why |
| --- | --- |
| Zach's catchphrase | Dorian was unsure about it |
| How Zach proposed, Zach rates the picanha, Zach tries the feijoada, Zach flips his card to red, Zach eats a plate of salad, learn something new about Zach | Dorian didn't like them |
| Order Zach a drink, take a shot with Zach | Up to 15 drinks for Zach |
| Order or buy the table a round of shots | 16 shots costs well over $100, and up to 15 rounds before the crawl |
| Take a shot with the whole table | Removed by Dorian |
| "Saúde!" toast | Removed by Dorian |
| Flip your card to red, flip back to green | Too easy |
| Eat a cheese bread in one bite, try the caramelized bananas or fire-roasted cheese, try the maminha or lamb picanha | Too easy. Food tiles should be things people usually skip. |
| Chicken at a steakhouse, a plate of just salad, 6 cheese breads, a whole double pork chop | Did not fit the final themes. The pork chop is also a huge meal before the crawl. |
| Papaya cream, staff bring Zach a dessert | Dessert is not on the group menu |
| Learn a gaucho's name | Gauchos may wear name tags, which makes it trivial |
| Ask a gaucho the history of a cut | Gauchos may not know it |
| Gaucho toasts Zach, learn where a gaucho is from | Too much on the staff, or did not fit the themes |
| Zach impression, embarrassing Zach story | Not wholesome enough for the final themes |
| Someone spills a drink | Removed by Dorian |
| Talks about work, "I'm so full", owes Dorian, airsoft strategy, last night of freedom | Not fun as dares, or covered by other tiles |
| Group photo: every guest with Zach | Removed by Dorian. One photo completes it for all 16 guests at once. |
| The bride texts or calls Zach, still on green at 9 PM | Removed by Dorian |
| Give Zach marriage advice, tell Zach why he'll be a great husband, tell Zach a story, thank Zach for something | Removed by Dorian |
| Show Zach an old photo | Now "Post an old Zach photo to Photos", so it is checkable and part of the keepsake |
| Get Zach to try a cut you picked | Up to 15 bites for Zach. Flipped to "Get Zach to pick a cut for you". |
| Get 5 guests to sign a napkin for Zach | Removed by Dorian |
| Learn how every guest met Zach, find 2 who met Zach the same way | Tedious with 16, or depends on the guest mix |
| Cheers with every guest | Removed by Dorian |
| Order a drink you've never had, drink Zach's usual | Too close to "Order a drink Zach suggests" |
| Try a drink a guest ordered | Shared glasses |
| Order your drink in Portuguese | Removed by Dorian |
| Get a slice of filet mignon, ask a gaucho for a cut by name, ask for a rare slice | Overlap the gaucho request tiles |
| Ask for a refill of crispy polenta, eat a bite of every side | Covered by "Eat a whole side dish, then reorder" |
| Go back for seconds on feijoada, eat a bowl of feijoada | Replaced by "Eat feijoada with rice and farofa" |
| Get 2 gauchos at your plate at once | Luck, not a dare |
| Banana and steak in 1 bite, feijoada on cheese bread, stack 3 cuts | Removed by Dorian. Only the slider stayed. |
| Market Table item you can't name, lamb chop by hand, whole linguiça | Removed by Dorian |
| Exotic fruits, seasonal salads | Marked seasonal on Fogo's site |
| A full plate of salad, 3 Market Table salads, heart of palm, what's in cheese bread | Considered for the 24th tile. Malagueta won. |
| Guess your team out loud | Removed by Dorian. Nobody can confirm a guess. |
| Try all 15 cuts | The seasonal cut may never come around. Now "Try 10 cuts". |
| Try a cut you've never had, learn one fact about 3 new people | Nobody else can confirm them |
| Try a Market Table exotic fruit | Open from the moment you sit, so it adds an instant tile |
| Share a favorite Zach memory (on its own) | Merged into the toast tile |
| Tomahawk or wagyu upgrade | Not fair to dare someone to spend that much |

## Sources

- [Fogo de Chão steak menu](https://fogodechao.com/menu/steak)
- [Fogo de Chão Market Table menu](https://fogodechao.com/menu/market-tab)
- [Fogo de Chão FAQ](https://fogodechao.com/faq/)
- [Smithsonian: feijoada](https://www.smithsonianmag.com/arts-culture/Celebrate-Brazil-with-Emerils-Feijoada-180951699)
- [Tasting Table: 14 best items at Fogo](https://www.tastingtable.com/1944145/best-items-fogo-de-chao-brazilian-steakhouse)
- [Mashed: Fogo meats ranked](https://www.mashed.com/1334610/fogo-de-chao-meats-ranked-worst-best)
- [Mashed: best side dishes at Fogo](https://www.mashed.com/1606160/fogo-de-chao-best-side-dishes)
- [Mashed: table cards](https://mashed.com/1690640/brazilian-steakhouses-table-cards)
- [The Takeout: dining mistakes](https://thetakeout.com/1828338/biggest-mistakes-dining-fogo-de-chao-brazilian-steakhouse)
- [Fortune: Rio Olympics Brazilian steakhouse](https://dc.fortune.com/2016/08/06/rio-olympics-brazilian-steakhouse/)
- [Columbus Food Letter: Ohio's first Fogo](https://columbusfoodletter.substack.com/i/163154210/should-you-go-to-fogo)
- [OpenTable: Fogo Portland](https://www.opentable.com/r/fogo-de-chao-brazilian-steakhouse-portland)
- [Yelp: Fogo Jacksonville cheese bread (12)](https://www.yelp.com/menu/fogo-de-chao-jacksonville-3/item/pao-de-queijo-cheese-bread-12-ea)
- [Urban Bliss Life: Fogo Portland](https://urbanblisslife.com/fogo-de-chao-authentic-brazilian-steakhouse-portland/)
