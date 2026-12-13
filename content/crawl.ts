// Edited by Dorian only. After an edit, re-run the seed: npm run seed
// Steel thread: stops 1 and 2 (Kells, Ground Kontrol) from the crawl plan. Stops 3 and 4 and
// the backup bars come later.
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
// - `details`: one line of rules under the title. For a photo, end with "Post to Photos, captioned X."
// - `items`: a checklist under the title, for a hunt. Guests tick items on their own phone.
// - A stop's `note`: one line under its name, what the stop is about.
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
  details?: string;
  items?: string[];
};
export type Stop = { id: string; name: string; address: string; note?: string; challenges: Challenge[] };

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
    { kind: 'bounty', title: 'Bounties', text: 'Open all night. Only the first team to do it scores.' },
  ],
  whenYouScore: [
    'Photo challenge? Post it to Photos with the challenge name as the caption.',
    "Tell Dorian, and he'll mark it.",
  ],
};

// What guests see on the Crawl tab before Dorian reveals the teams: what the crawl is, with no
// teams, stops or rules yet. Read on every page load, so an edit needs no seed.
export const teaser =
  'We split into teams for an Old Town bar crawl. Teams score points for challenges at each stop, and the top team wins.';

export const stops: Stop[] = [
  {
    id: 'kells',
    name: 'Kells Irish Pub',
    address: '112 SW 2nd Ave, Portland, OR',
    note: 'Live Irish music until 11:30. Head for the floor near the stage.',
    challenges: [
      {
        id: 'kells-split-the-g',
        title: 'Split the G',
        kind: 'placement',
        category: 'drink',
        details: 'One volunteer per team, one sip. Closest to the middle of the G wins.',
      },
      {
        id: 'kells-jig',
        title: 'Dance a jig',
        kind: 'award',
        points: 2,
        category: 'bar_game',
        details: 'Ask the performer first, between songs. Whole team, one fast song.',
      },
      {
        id: 'kells-hunt',
        title: 'Scavenger hunt',
        kind: 'placement',
        category: 'bar_game',
        details: 'The team that finds the most wins. Post to Photos, captioned Hunt.',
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
    ],
  },
  {
    id: 'ground-kontrol',
    name: 'Ground Kontrol',
    address: '115 NW 5th Ave, Portland, OR',
    note: 'Arcade bar. Games first, drinks second.',
    challenges: [
      {
        id: 'walk-voodoo',
        title: 'Voodoo Doughnut photo',
        kind: 'award',
        points: 2,
        category: 'walk',
        details: 'Whole team, on the walk over. Post to Photos, captioned Voodoo.',
      },
      {
        id: 'gk-squad-game',
        title: 'Squad game',
        kind: 'placement',
        category: 'bar_game',
        details: 'Whole team, round robin. Fastest win breaks a tie.',
      },
      {
        id: 'gk-champion-2',
        title: 'Champion game 2',
        kind: 'placement',
        category: 'bar_game',
        details: 'One champion per team, a new one for each game.',
      },
      {
        id: 'gk-champion-3',
        title: 'Champion game 3',
        kind: 'placement',
        category: 'bar_game',
        details: 'One champion per team, a new one for each game.',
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
        details: 'Whole team in a row, fighter poses, at a fighting game. Post to Photos, captioned Select.',
      },
      {
        id: 'gk-action-shot',
        title: 'Action shot',
        kind: 'award',
        points: 1,
        category: 'bar_game',
        details: 'A teammate mid-game, any cabinet. Post to Photos, captioned Action.',
      },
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
    details: 'First team only.',
  },
  {
    id: 'any-photo-zach',
    title: 'Photo with a Zach or Zachary',
    kind: 'first',
    points: 2,
    category: 'all_night',
    details: 'First team only. Post to Photos, captioned Zach.',
  },
];
