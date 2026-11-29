// Kept apart from bingo.ts, which imports node:crypto, so the bingo card in the browser can
// use it too.

// The 12 ways to win: 5 rows, 5 columns, 2 diagonals. Positions 0 to 24 row by row.
const range = Array.from({ length: 5 }, (_, i) => i);
export const LINES: number[][] = [
  ...range.map((r) => range.map((c) => r * 5 + c)),
  ...range.map((c) => range.map((r) => r * 5 + c)),
  range.map((i) => i * 6),
  range.map((i) => (i + 1) * 4),
];

// All 25 squares marked: the 24 tiles plus the free center.
export function hasBlackout(marks: boolean[]): boolean {
  return marks.length === 25 && marks.every(Boolean);
}

// Every line that is fully marked.
export function finishedLines(marks: boolean[]): number[][] {
  return LINES.filter((line) => line.every((p) => marks[p]));
}

// The most squares marked in any one line, 0 to 5. 5 means a bingo.
export function bestLine(marks: boolean[]): number {
  return Math.max(...LINES.map((line) => line.filter((p) => marks[p]).length));
}

// Unmarked squares that would finish a line with one more tap. Empty when no line is 4 of 5.
export function finishingSquares(marks: boolean[]): number[] {
  const squares = LINES.flatMap((line) => {
    const open = line.filter((p) => !marks[p]);
    return open.length === 1 ? open : [];
  });
  return [...new Set(squares)].sort((a, b) => a - b);
}
