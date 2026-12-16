// Edited by Dorian only. After an edit, re-run the seed: npm run seed
// The four crawl stops from docs/crawl-plan.md, then the backup bars.
//
// - Stops show to guests one at a time, in this order, when Dorian taps "Reveal next stop".
// - A challenge with no stop is an anytime challenge, shown all night.
// - Kinds:
//   - 'award': Dorian gives `points` to each team that does it.
//   - 'placement': head to head. 1st gets 3, 2nd gets 2, 3rd gets 1.
//   - 'first': only the first team to do it gets `points`.
//   - 'per_member': +1 for each team member who does it, up to `max` per team.
// - Category: 'bar_game', 'drink' or 'walk' at a stop. 'all_night' for anytime challenges.
//   A walk challenge goes on the stop the group walks to, so it shows when that stop does.
// - A challenge with `off: true` starts off: guests do not see it until Dorian turns it on, on the Route tab.
// - `details`: one line of rules under the title. For a photo, end with "Post to Photos, captioned X."
// - `items`: a checklist under the title, for a hunt or the landmark trio. Guests tick items on their own phone.
// - A stop's `note`: one line under its name, what the stop is about.
// - A stop with `off: true` starts off: "Reveal next stop" skips it until Dorian turns it on, on the Route tab.
// - Ids are slugs. Keep an id when you edit a stop or a challenge, so its awards stay linked.
// - Never put the Kells performer's name here: it is a hunt item.

export type ChallengeKind = 'award' | 'placement' | 'first' | 'per_member';
export type Category = 'bar_game' | 'drink' | 'walk' | 'all_night';
export type Challenge = {
  id: string;
  title: string;
  kind: ChallengeKind;
  category: Category;
  points?: number;
  max?: number;
  off?: boolean;
  details?: string;
  items?: string[];
};
export type Stop = { id: string; name: string; address: string; note?: string; off?: boolean; challenges: Challenge[] };

// "How tonight works" on the Crawl tab, one card in three parts, each in this order. Read on
// every page load, so an edit needs no seed. A crawl rule gets an icon, a points rule gets the
// points pills that the challenge rows use, and the scoring steps are numbered.
export type CrawlRule = { title: string; text: string; icon: 'walk' | 'glass' };
export type PointsRule = { title: string; text: string; kind: 'placement' | 'open' | 'bounty' };
export type Rules = { crawl: CrawlRule[]; points: PointsRule[]; whenYouScore: string[] };
export const rules: Rules = {
  crawl: [
    { icon: 'walk', title: 'Crawl Old Town with your team', text: 'Score points with your team at each bar. The winning team wins a prize.' },
    { icon: 'glass', title: 'Drinks are optional', text: 'Drinking challenges are volunteer only. Non-alcoholic drinks count the same.' },
  ],
  points: [
    { kind: 'placement', title: 'Team vs team', text: 'Head-to-head games at each stop. 1st gets 3, 2nd gets 2, 3rd gets 1.' },
    { kind: 'open', title: 'Open points', text: 'Points your team can do any time at a stop.' },
    { kind: 'bounty', title: 'Bounties', text: 'Open all night. Some are first team only, and the row says so.' },
  ],
  whenYouScore: [
    'Photo challenge? Post it to Photos with the challenge name as the caption.',
    "Tell Dorian, and he'll mark it.",
  ],
};

// What guests see on the Crawl tab before Dorian reveals the teams: what the crawl is, with no
// teams, stops or rules yet. Read on every page load, so an edit needs no seed.
export const teaser =
  'We split into teams for an Old Town bar crawl. Teams score points for challenges at each stop, and the top team wins a prize.';

export const stops: Stop[] = [
  {
    id: 'kells',
    name: 'Kells Irish Pub',
    address: '112 SW 2nd Ave, Portland, OR',
    note: 'Irish pub with live Irish music. Irish-themed points.',
    challenges: [
      {
        id: 'kells-split-the-g',
        title: 'Split the G',
        kind: 'placement',
        category: 'drink',
        details: 'One champion per team, one sip. Closest to the middle of the G wins.',
      },
      {
        id: 'kells-jig',
        title: 'Dance a jig',
        kind: 'award',
        points: 2,
        category: 'bar_game',
        details: 'Dance a jig during one of the songs.',
      },
      {
        id: 'kells-hunt',
        title: 'Scavenger hunt',
        kind: 'placement',
        category: 'bar_game',
        details: 'The team that finds the most wins. Post finds to Photos or tell Dorian.',
        items: [
          "Guinness item, not a glass",
          'Shamrock',
          'Irish flag',
          'Stranger in green',
          'Celtic knot',
          'Team photo with the performer',
          "Bartender's name",
          "Performer's name",
        ],
      },
      {
        id: 'kells-guinness',
        title: 'Guinness round',
        kind: 'per_member',
        max: 3,
        category: 'drink',
        details: 'Guinness/Guinness 0.0 consumed per team member, up to 3.',
      },
      {
        id: 'kells-slammer',
        title: 'Irish slammer',
        kind: 'award',
        points: 1,
        category: 'drink',
        details: 'One team member orders and drinks an Irish slammer. Limit 1.',
      },
    ],
  },
  {
    id: 'ground-kontrol',
    name: 'Ground Kontrol',
    address: '115 NW 5th Ave, Portland, OR',
    note: 'Barcade with classic arcade games and game-named cocktails. Points for games and drinks.',
    challenges: [
      {
        id: 'gk-squad-game',
        title: 'Killer Queen',
        kind: 'placement',
        category: 'bar_game',
        details: '5v5 round robin of single games. Fastest win breaks a tie.',
      },
      {
        id: 'gk-champion-2',
        title: 'Pac-Man Battle Royale',
        kind: 'placement',
        category: 'bar_game',
        details: 'One champion per team, 3 rounds, one game. Last Pac-Man left wins a round. Total score breaks a tie.',
      },
      {
        id: 'gk-champion-3',
        title: 'Mario Kart Arcade GP 2',
        kind: 'placement',
        category: 'bar_game',
        details: 'One champion per team, one race, first across the finish line wins.',
      },
      {
        id: 'gk-game-drink',
        title: 'Game-named drink',
        kind: 'per_member',
        max: 3,
        category: 'drink',
        details: 'An arcade cocktail or mocktail. +1 per member, up to 3.',
      },
      {
        id: 'gk-character-select',
        title: 'Character select',
        kind: 'award',
        points: 2,
        category: 'bar_game',
        details: 'Whole team in a row, fighter poses, at a fighting game. Post to Photos, captioned Character select.',
      },
      {
        id: 'gk-action-shot',
        title: 'Action shot',
        kind: 'award',
        points: 1,
        category: 'bar_game',
        details: 'A teammate mid-game, any cabinet. Post to Photos, captioned Action shot.',
      },
    ],
  },
  {
    id: 'shanghai-tunnel',
    name: 'Shanghai Tunnel Bar',
    address: '211 SW Ankeny St, Portland, OR',
    note: 'Old Town dive bar with a sailor-and-tunnels legend, tap cocktails and jello shots.',
    challenges: [
      {
        id: 'st-castaway',
        title: 'Castaway round',
        kind: 'per_member',
        max: 3,
        category: 'drink',
        details: 'Order a Castaway (or NA Cock and Bull ginger beer). +1 per member, up to 3.',
      },
      {
        id: 'st-jello-showdown',
        title: 'Jello shot showdown',
        kind: 'placement',
        category: 'drink',
        details: 'One champion per team, one shot each. On "go", finish the shot and flip the empty cup upside down. First cup down wins.',
      },
      {
        id: 'st-mystery-tap',
        title: 'Mystery tap cocktail',
        kind: 'award',
        points: 1,
        category: 'drink',
        details: 'One member orders the tap cocktail without knowing what it is.',
      },
      {
        id: 'st-hydration',
        title: 'Hydration round',
        kind: 'award',
        points: 1,
        category: 'drink',
        details: 'Every member finishes a glass of water.',
      },
      {
        id: 'st-shanghaied',
        title: 'Shanghai a stranger',
        kind: 'award',
        points: 2,
        category: 'bar_game',
        details:
          "Portland legend says sailors were 'shanghaied' (tricked onto ships) through tunnels under Old Town bars like this one. Recruit a stranger into your crew photo. They must say yes. Post to Photos, captioned Shanghaied.",
      },
    ],
  },
  {
    id: 'hallway',
    name: 'Hallway PDX',
    address: '20 NW 3rd Ave, Portland, OR',
    note: 'Karaoke in a Shining-themed corridor. Points for songs, cocktails and photos.',
    challenges: [
      {
        id: 'hw-shining-cocktail',
        title: 'Shining cocktail round',
        kind: 'per_member',
        max: 3,
        category: 'drink',
        details: 'A Shining cocktail or mocktail. +1 per member, up to 3.',
      },
      {
        id: 'hw-squad-song',
        title: 'Team song',
        kind: 'award',
        points: 2,
        category: 'bar_game',
        details: 'One to all members sing.',
      },
      {
        id: 'hw-johnny',
        title: "Here's Johnny",
        kind: 'award',
        points: 1,
        category: 'bar_game',
        details: 'A member peeks through a door gap, Jack Nicholson face. Post to Photos, captioned Johnny.',
      },
      {
        id: 'hw-talking-tony',
        title: 'Jello shots',
        kind: 'award',
        points: 1,
        category: 'drink',
        details: 'At least one team member takes a jello shot. The rest are optional.',
      },
    ],
  },
  {
    id: 'river-pool',
    name: 'River Pool and Sports Bar',
    address: '19 NW 5th Ave, Portland, OR',
    note: 'Mellow sports bar with free pool tables, pinball and arcade games. Points for pool, a pint chug and photos.',
    off: true,
    challenges: [
      {
        id: 'rp-pool',
        title: 'Pool point',
        kind: 'placement',
        category: 'bar_game',
        details: 'Team vs team round robin of single games. A different member plays each game. Most games won wins. A tie gets one more game.',
      },
      {
        id: 'rp-chug',
        title: 'Pint chug',
        kind: 'placement',
        category: 'drink',
        details: 'One volunteer per team. Fastest to finish wins. A soda pint counts.',
      },
      {
        id: 'rp-buck-hunter',
        title: 'Buck Hunter showdown',
        kind: 'placement',
        category: 'bar_game',
        details: 'One champion per team, one round each. If it is gone, pinball.',
      },
      {
        id: 'rp-hydration',
        title: 'Hydration round',
        kind: 'award',
        points: 1,
        category: 'drink',
        details: 'Every member finishes a glass of water.',
      },
      {
        id: 'rp-money-shot',
        title: 'Money shot',
        kind: 'award',
        points: 1,
        category: 'bar_game',
        details: 'Photo of a teammate lining up or taking a pool shot. Post to Photos, captioned Called.',
      },
    ],
  },
  {
    id: 'life-of-riley',
    name: 'Life of Riley Tavern',
    address: '300 NW 10th Ave, Portland, OR',
    note: 'Basement tavern with shuffleboard, darts and a long draft list. Points for games, drafts and photos.',
    off: true,
    challenges: [
      {
        id: 'lor-shuffleboard',
        title: 'Shuffleboard showdown',
        kind: 'placement',
        category: 'bar_game',
        details: 'One champion per team, 3 pucks each, taking turns. Score by zone after all 9. A tie: one more puck each, closest to the end wins.',
      },
      {
        id: 'lor-darts',
        title: 'Darts 3x3',
        kind: 'placement',
        category: 'bar_game',
        details: '3 players per team, 3 darts each. Highest team total wins. A tie: one dart each, closest to the bull wins.',
      },
      {
        id: 'lor-draft-roulette',
        title: 'Draft roulette',
        kind: 'per_member',
        max: 3,
        category: 'drink',
        details: 'Order a draft no teammate ordered. +1 per member, up to 3.',
      },
      {
        id: 'lor-photo',
        title: 'Life of Riley photo',
        kind: 'award',
        points: 2,
        category: 'bar_game',
        details: 'Team lounges like royalty around Zach. Post to Photos, captioned Riley.',
      },
      {
        id: 'lor-bullseye',
        title: 'Action shot',
        kind: 'award',
        points: 1,
        category: 'bar_game',
        details: 'A teammate playing darts. Post to Photos, captioned Action shot.',
      },
      {
        id: 'lor-hydration',
        title: 'Hydration round',
        kind: 'award',
        points: 1,
        category: 'drink',
        details: 'Every member finishes a glass of water.',
      },
    ],
  },
  {
    id: 'the-downbeat',
    name: 'The Downbeat',
    address: '433 NW 4th Ave, Portland, OR',
    note: 'Music bar with a stage and song-named cocktails. Points for name that tune, dancing and cocktails. Order on separate tabs.',
    off: true,
    challenges: [
      {
        id: 'db-cocktail',
        title: 'Song-title cocktail round',
        kind: 'per_member',
        max: 3,
        category: 'drink',
        details: 'A house cocktail or mocktail. +1 per member, up to 3.',
      },
      {
        id: 'db-name-that-tune',
        title: 'Name that tune',
        kind: 'placement',
        category: 'bar_game',
        details: 'First team to tell Dorian artist and title wins the song. Best of 3, no Shazam.',
      },
      {
        id: 'db-dance-floor',
        title: 'Dance floor',
        kind: 'award',
        points: 2,
        category: 'bar_game',
        details: 'Whole team dances one full song.',
      },
      {
        id: 'db-album-cover',
        title: 'Album cover photo',
        kind: 'award',
        points: 2,
        category: 'bar_game',
        details: 'Recreate a famous cover, outside or upstairs. Post to Photos, captioned Album.',
      },
      {
        id: 'db-hydration',
        title: 'Hydration round',
        kind: 'award',
        points: 1,
        category: 'drink',
        details: 'Every member finishes a glass of water.',
      },
    ],
  },
  {
    id: 'teardrop-lounge',
    name: 'Teardrop Lounge',
    address: '1015 NW Everett, Portland, OR',
    note: 'Calm craft cocktail bar with a menu by flavor. Points for cocktails, naming the spirit and a mob boss photo.',
    off: true,
    challenges: [
      {
        id: 'td-flavor-flight',
        title: 'Flavor flight',
        kind: 'per_member',
        max: 3,
        category: 'drink',
        details: 'Each member orders from a different flavor section of the menu. A mocktail counts. +1 per member, up to 3.',
      },
      {
        id: 'td-describe-groom',
        title: 'Custom groom cocktail',
        kind: 'award',
        points: 1,
        category: 'drink',
        details: 'Give the bartender 3 words about Zach and order what they make. Zach tastes.',
      },
      {
        id: 'td-name-spirit',
        title: 'Name the spirit',
        kind: 'award',
        points: 2,
        category: 'bar_game',
        details: "A member with eyes closed names the base spirit of a teammate's cocktail. Only if right.",
      },
      {
        id: 'td-family-meeting',
        title: 'The family meeting',
        kind: 'award',
        points: 2,
        category: 'bar_game',
        details: 'Mob boss photo, a teammate as the don, on a sofa or in a booth. Post to Photos, captioned Family.',
      },
      {
        id: 'td-hydration',
        title: 'Hydration round',
        kind: 'award',
        points: 1,
        category: 'drink',
        details: 'Every member finishes a glass of water.',
      },
    ],
  },
  {
    id: 'rialto',
    name: 'Rialto Pool Room',
    address: '529 SW 4th Ave, Portland, OR',
    note: 'Pool hall and bar. No challenges planned yet.',
    off: true,
    challenges: [
    ],
  },
];

export const anytime: Challenge[] = [
  {
    id: 'any-stranger-drink',
    title: 'A stranger buys Zach a drink',
    kind: 'first',
    points: 3,
    category: 'all_night',
    details: 'Get a stranger to buy Zach a drink.',
  },
  {
    id: 'any-photo-zach',
    title: 'Photo with another Zach or Zachary',
    kind: 'first',
    points: 2,
    category: 'all_night',
    details: 'A stranger named Zach or Zachary, not the groom. Post to Photos.',
  },
  {
    id: 'any-landmark-trio',
    title: 'Old Town landmark trio',
    kind: 'award',
    points: 3,
    category: 'all_night',
    details: 'Any 3 of 4. Whole team in each photo. Shoot them while passing, no detours. Post to Photos, captioned Landmarks.',
    items: ['Skidmore Fountain', 'Voodoo Doughnut', 'Keep Portland Weird sign', 'Chinatown Gateway'],
  },
  {
    id: 'any-voodoo-bite',
    title: 'Voodoo bite',
    kind: 'award',
    points: 1,
    category: 'all_night',
    details: 'One team member eats a Voodoo doughnut. Post to Photos, captioned Voodoo.',
  },
  {
    id: 'any-photo-santa',
    title: 'Santa hat / ugly sweater sighting',
    kind: 'award',
    points: 2,
    category: 'all_night',
    details: 'Photo with a stranger in a Santa hat or ugly sweater. Post to Photos, captioned Santa.',
  },
];
