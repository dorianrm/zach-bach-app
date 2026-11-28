# Bingo tiles: brainstorm and decisions

Last updated: Sat Nov 28, 2026. Owner: Dorian.
This file holds the tile brainstorm for T6. The tiles go live in `content/bingo-tiles.ts` once the open items below are settled. Rules for the game itself live in `docs/implementation.md` (T6 and T7).

## Fixed constraints

- Exactly 24 tiles plus the free center square. Every card uses the same 24 tiles in a different shuffled order.
- After guests have cards, edit tile text only. Never reorder, add or remove tiles: each card stores indexes into the list. Run "Clear all bingo" after preview checks, before Dec 18.
- Tile text fits a square on a 375-point phone: up to 4 lines, about 35 characters at most.
- About 16 players (everyone except Zach). Dinner is Fri Dec 18, 7:00 to 9:30 PM, at Fogo de Chao, 930 SW 6th Ave, Portland.
- Winning is unchanged: the first 3 lines Dorian confirms win a prize and give the squad +3, +2 and +1.
- Tile text changes need a code push. On the night Dorian has only his phone, so every tile must work with no edits.

## Decisions

| Decision | Why |
| --- | --- |
| Keep 24 tiles, no larger pool | A simulation of a 30 or 36 tile pool (each card draws 24) did not change the pace or the pileups. It would also leave the best tiles off a third of the cards. |
| Mix: 12 easy, 8 medium, 4 hard | See the simulation below. 14/7/3 ends too early. Harder than 10/10/4 risks no 3rd winner. |
| Keep the free space | 4 of the 12 lines go through it, so lines come fast enough for a 2.5 hour dinner. |
| Tiles are mostly dares | You mark a tile only when you did it yourself. A few "table moments" stay, for things no guest controls. |
| "Table moment" is a note for Dorian only | It never shows in the tile text. Put it in a code comment next to the tile. |
| "(1)" on drink tiles means one is enough | It tells guests one drink completes the tile, so nobody feels pushed to drink more. It does not stop other guests from doing the same tile. |
| Themes | Trying new foods, ordering certain things (a side, a refill), interactions between guests, wholesome moments with Zach. |

### Every tile can happen up to 15 times

Every guest has every tile, so each dare can happen once per guest. This is fine for "Toast Zach". It is not fine for anything that sends Zach drinks or keeps calling on the staff. Rejected for this reason: "Order Zach a drink", "Take a shot with Zach", "Order a round of shots", "Get a gaucho to toast Zach".

## Pace simulation

4,000 simulated dinners per setup: 16 players, 150 minutes, each tile happens once for the whole table and each guest spots it with some chance. Rates are guesses, so read the minutes as rough. The comparison between setups is more reliable than the exact times.

| Easy/Medium/Hard | 1st line | 2nd | 3rd | Fewer than 3 winners by 9:30 |
| --- | --- | --- | --- | --- |
| 17/5/2 | 7:27 | 7:35 | 7:40 | 0% |
| 14/7/3 | 7:31 | 7:40 | 7:47 | 0% |
| **12/8/4** | **7:36** | **7:47** | **7:55** | **2%** |
| 10/10/4 | 7:41 | 7:53 | 8:04 | 5% |
| 8/10/6 | 7:48 | 8:05 | 8:17 | 17% |

Caveat: the simulation modeled events that just happen. Dares done on purpose come faster, so easy dares could all be done in the first 15 minutes. It was not re-run for dares.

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

## Current 24 (draft)

Theme tags: Food (trying new foods), Order (ordering something specific or a refill), Guests (guest interactions), Zach (wholesome moments with Zach).

**Easy (12)**

1. Order a caipirinha (1). Order
2. Ask for a refill of crispy polenta. Order
3. Say yes to honey on the pork belly. Order
4. Try a cut you've never had. Food
5. Cheers with 5 different guests. Guests
6. Do a shot with 3+ guests (1). Guests
7. Learn how a guest met Zach. Guests
8. Guess your squad out loud. Guests (squads stay hidden until the crawl)
9. Toast Zach. Zach
10. Give Zach marriage advice. Zach
11. Give Zach a hug. Zach
12. Post a selfie with Zach to Photos. Zach (uploads open Dec 18 at 6 PM, and dinner photos get the Dinner tag)

**Medium (8)**

13. Drink Zach's usual, a [drink] (1). Order
14. Get a slice of filet mignon. Order (gauchos bring it less often)
15. Get a gaucho to explain a cut. Order (the animal, where on the animal, how it is cooked)
16. Go back for seconds on feijoada. Food
17. Try a Market Table exotic fruit. Food
18. Learn one fact about 3 new people. Guests
19. Share a favorite Zach memory. Zach
20. The bride texts or calls Zach. Zach (table moment)

**Hard (4)**

21. Try all 15 cuts. Food
22. Learn how every guest met Zach. Guests (scales up tile 7)
23. Group photo: every guest with Zach. Zach (scales up tile 12)
24. Get a stranger to congratulate Zach. Zach

## Open items

- [ ] Zach's usual drink for tile 13. If unknown, use "Order a drink you've never had (1)".
- [ ] Tile 18: do some guests not know each other? If everyone already knows each other, use "Learn something new about 3 guests".
- [ ] Booking manager: one green/red card per guest or per table? Are dessert and drinks in the package? Does anyone need the fish or cauliflower option? How big is a cheese bread basket?
- [ ] Non-drinkers: 3 tiles use alcohol (1, 6, 13). A non-drinker's card still works, just a little harder.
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
| Tomahawk or wagyu upgrade | Not fair to dare someone to spend that much |

## Sources

- [Fogo de Chão steak menu](https://fogodechao.com/menu/steak)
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
