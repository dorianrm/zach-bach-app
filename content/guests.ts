// Edited by Dorian only. After an edit, re-run the seed: npm run seed
// First names only. A shared first name adds the last initial, like 'John C.'
// Teams are picked (Dec 12). Aiden has no team: he skips Friday.
// `team` applies only when a guest is first seeded. After that, move players on Crawl admin (Teams).

export type Team = { id: string; name: string; color: string };

export type Guest = {
  name: string;
  team?: string; // Team id. Omit for no team.
  isAdmin?: boolean;
  isGroom?: boolean; // Zach only. His bingo card shows zachTiles. Everything else is the same as any guest.
};

// Order here is the display order. Colors are data, not tokens.
export const teams: Team[] = [
  { id: 'orange', name: 'Orange Team', color: '#ff9a3d' },
  { id: 'blue', name: 'Blue Team', color: '#4da3ff' },
  { id: 'pink', name: 'Pink Team', color: '#ff8fc7' },
];

export const guests: Guest[] = [
  { name: 'Zachelor', team: 'blue', isGroom: true },
  { name: 'Dorian', team: 'pink', isAdmin: true },
  { name: 'Benjamin', team: 'orange' },
  { name: 'Justus', team: 'pink' },
  { name: 'Drew', team: 'orange' },
  { name: 'John C.', team: 'blue' },
  { name: 'Miguel', team: 'blue' },
  { name: 'Scott', team: 'pink' },
  { name: 'Chiron', team: 'pink' },
  { name: 'Patrick', team: 'pink' },
  { name: 'Nic', team: 'orange' },
  { name: 'Chris', team: 'orange' },
  { name: 'Alex', team: 'blue' },
  { name: 'Aiden' },
  { name: 'Cade', team: 'blue' },
  { name: 'Jonathan', team: 'orange' },
];
