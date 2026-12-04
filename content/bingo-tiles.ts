// Edited by Dorian only. Dinner bingo tiles, exactly 24 (the center is the free square).
// The final 24 from docs/bingo-tiles.md, where each tile's type, gate, difficulty and witness live.
// Once guests have cards, edit the text only. Never reorder, add or remove tiles:
// each card stores indexes into this list.

// What guests see on the Bingo tab before Dorian opens bingo. Edit freely, no seed needed.
export const teaser = 'A bingo card of Zach and Fogo de Chao challenges, to score points for your team before the crawl.';

export const bingoTiles: string[] = [
  'Give Zach a hug',
  'Toast Zach with a memory',
  'Take a selfie with Zach, post to Photos',
  'Post an old Zach photo to Photos',
  'Zach picks your next cut of meat',
  'Get a stranger to toast Zach',
  'Ask for honey on the pork belly',
  'Ask for just burnt bits',
  'Ask for the thinnest slice',
  'Make a cheese bread slider',
  'Get a gaucho to explain a cut',
  'Eat feijoada with farofa',
  'Eat beef, pork, lamb and chicken',
  'Eat a whole side dish, then reorder',
  'Ask for just the picanha fat cap',
  'Try 5 cuts',
  'Try 10 cuts',
  'Eat a Malagueta pepper',
  'Cheers with 5 guests',
  'Order a caipirinha or mocktail',
  'Shot / mocktail with 3+ guests',
  'Order a drink Zach suggests',
  'Learn how a guest met Zach',
  'Pick a cut for a guest',
];

// Zach's card: the same 24 tiles, but the 8 that are about Zach get his own text, at the same
// index. Keys are indexes into bingoTiles (0-based, so tile 1 in docs/bingo-tiles.md is 0).
// Same rule as above: once cards exist, edit the text only.
const zachSwaps: Record<number, string> = {
  0: 'Hug someone from every team', // Give Zach a hug
  1: 'Deep bow to thank someone for coming', // Toast Zach with a memory
  2: 'Take a selfie with the entire table', // Take a selfie with Zach, post to Photos
  3: 'Post an old pic with a guest to Photos', // Post an old Zach photo to Photos
  4: 'A guest picks your next cut', // Zach picks your next cut of meat
  5: 'Get a stranger to guess the groom', // Get a stranger to toast Zach
  21: 'Order a drink someone suggests', // Order a drink Zach suggests
  22: 'Ask a guest for marriage advice', // Learn how a guest met Zach
};

export const zachTiles: string[] = bingoTiles.map((tile, i) => zachSwaps[i] ?? tile);
