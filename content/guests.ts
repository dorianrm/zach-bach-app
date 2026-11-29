// Edited by Dorian only. After an edit, re-run the seed: npm run seed
// First names only. A shared first name adds the last initial, like 'John C.'
// Teams are still placeholders: guests get a team when the teams are picked (T3).

export type Team = { id: string; name: string; color: string };

export type Guest = {
  name: string;
  team?: string; // Team id. Omit for no team.
  isAdmin?: boolean;
  playsBingo?: boolean; // Defaults to true. Zachelor (Zach) does not play.
};

// Order here is the display order. Colors are data, not tokens.
export const teams: Team[] = [
  { id: 'red', name: 'Red Squad', color: '#ff6b5e' },
  { id: 'gray', name: 'Gray Squad', color: '#c3cad6' },
  { id: 'gold', name: 'Gold Squad', color: '#ffd84d' },
];

export const guests: Guest[] = [
  { name: 'Zachelor', playsBingo: false },
  { name: 'Dorian', isAdmin: true },
  { name: 'Benjamin' },
  { name: 'Justus' },
  { name: 'Drew' },
  { name: 'John C.' },
  { name: 'Miguel' },
  { name: 'Scott' },
  { name: 'John G.' },
  { name: 'Chiron' },
  { name: 'Patrick' },
  { name: 'Nic' },
  { name: 'Chris' },
  { name: 'Alex' },
  { name: 'Aiden' },
  { name: 'Cade' },
  { name: 'Jonathan' },
];
