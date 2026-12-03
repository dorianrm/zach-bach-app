// Edited by Dorian only. Bump lastUpdated on every edit, then push.
// On the night, Plan admin can change each card's start, end, place and address without a
// deploy (settings.itinerary_edits, keyed by tag). Keep every tag different.
// All times are Pacific wall-clock time: 'YYYY-MM-DDTHH:mm'.

export type Day = 'fri' | 'sat';

export type Card = {
  day: Day;
  title: string;
  start?: string; // Omit for TBD.
  end?: string;
  endApprox?: boolean; // Shows the end as '~1:00 AM'.
  timeHint?: string; // Shown under 'TBD', e.g. 'afternoon'.
  label?: string; // Highlighted next to the number, e.g. 'Final round'.
  place?: string;
  address?: string; // Map link is built from this.
  description?: string;
  gettingThere?: string;
  bring?: string;
  cost?: string; // Shown with '(estimate)'.
  arriveEarly?: string;
  notes?: string[]; // ID, waivers, shoes.
  tag: string; // Gallery tag (T9).
};

export const lastUpdated = '2026-12-02T12:00';

export const days: Record<Day, string> = {
  fri: 'Friday, Dec 18',
  sat: 'Saturday, Dec 19',
};

export const cards: Card[] = [
  {
    day: 'fri',
    title: 'Dinner at Fogo de Chao',
    start: '2026-12-18T19:00',
    end: '2026-12-18T21:00',
    address: '930 SW 6th Ave, Portland, OR',
    description: 'All-you-can-eat churrasco in the main dining room. Bingo cards are on your phone.',
    tag: 'Dinner',
  },
  {
    day: 'fri',
    title: 'Bar crawl',
    start: '2026-12-18T21:15',
    end: '2026-12-19T01:00',
    endApprox: true,
    place: 'Old Town Portland',
    description: 'Teams, points at every stop. The next stop appears on the Crawl tab.',
    tag: 'Crawl',
  },
  {
    day: 'sat',
    title: 'Topgolf',
    start: '2026-12-19T12:30',
    end: '2026-12-19T14:30',
    place: 'Topgolf Hillsboro',
    address: 'Topgolf Hillsboro, OR',
    description: 'Lunch included: a Cantina Kitchen buffet (chicken tinga, fajita beef, rice, beans, chips and salsa) with fountain drinks. Bar drinks are extra.',
    tag: 'Topgolf',
  },
  {
    day: 'sat',
    title: 'Dinner and drinks',
    start: '2026-12-19T18:00',
    end: '2026-12-19T20:00',
    place: 'Steeplejack Brewing, Hillsboro',
    address: '5834 NE Pinefarm Ct, Hillsboro, OR 97124',
    description: 'Keep drinks light before airsoft.',
    tag: 'Pub',
  },
  {
    day: 'sat',
    title: 'Airsoft',
    start: '2026-12-19T20:30',
    end: '2026-12-19T22:30',
    place: 'Oregon Airsoft Arena, Hillsboro',
    address: '1600 NE 25th Ave, Hillsboro, OR',
    description: 'Team vs team, arena to ourselves.',
    arriveEarly: 'Arrive 15-30 min early.',
    tag: 'Airsoft',
  },
];
