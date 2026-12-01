import { describe, expect, it } from 'vitest';
import { bingoTiles } from '@/content/bingo-tiles';
import { bestLine, finishedLines, finishingSquares } from './bingo-lines';
import { cardSquares, emptyMarks, parseBingoMode, FREE, hasBlackout, hasLine, isMarkable, LINES, shuffleTiles, SIZE, spotCheck, TILE_COUNT } from './bingo';

describe('bingo tiles', () => {
  it('has exactly 24 tiles, all different', () => {
    expect(bingoTiles).toHaveLength(TILE_COUNT);
    expect(new Set(bingoTiles).size).toBe(TILE_COUNT);
  });
});

describe('shuffleTiles', () => {
  it('uses every tile index once', () => {
    for (let run = 0; run < 50; run++) {
      expect([...shuffleTiles()].sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, i) => i));
    }
  });

  it('gives different layouts to different guests', () => {
    const layouts = new Set(Array.from({ length: 20 }, () => shuffleTiles().join(',')));
    expect(layouts.size).toBe(20);
  });

  it('is a fair Fisher-Yates swap from the end', () => {
    // pick always 0: each step swaps i with 0.
    expect(shuffleTiles(() => 0)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0]);
    // pick the top of the range: nothing moves.
    expect(shuffleTiles((n) => n - 1)).toEqual(Array.from({ length: 24 }, (_, i) => i));
  });
});

describe('cardSquares', () => {
  it('puts the free square in the center and fills the rest in tile_order', () => {
    const tiles = Array.from({ length: 24 }, (_, i) => `t${i}`);
    const order = [...Array(24).keys()].reverse();
    const squares = cardSquares(order, tiles);
    expect(squares).toHaveLength(25);
    expect(squares[FREE]).toBeNull();
    expect(squares[0]).toBe('t23');
    expect(squares[11]).toBe('t12');
    expect(squares[13]).toBe('t11');
    expect(squares[24]).toBe('t0');
  });
});

describe('emptyMarks', () => {
  it('marks only the free center', () => {
    const marks = emptyMarks();
    expect(marks).toHaveLength(25);
    expect(marks.filter(Boolean)).toHaveLength(1);
    expect(marks[FREE]).toBe(true);
  });
});

describe('isMarkable', () => {
  it('takes 0 to 24 except the center', () => {
    expect(isMarkable(0)).toBe(true);
    expect(isMarkable(24)).toBe(true);
    expect(isMarkable(FREE)).toBe(false);
    expect(isMarkable(-1)).toBe(false);
    expect(isMarkable(25)).toBe(false);
    expect(isMarkable(1.5)).toBe(false);
    expect(isMarkable('3')).toBe(false);
  });
});

const marked = (...positions: number[]) => {
  const marks = emptyMarks();
  for (const p of positions) marks[p] = true;
  return marks;
};

describe('LINES', () => {
  it('has 5 rows, 5 columns and 2 diagonals, all different', () => {
    expect(LINES).toHaveLength(12);
    expect(new Set(LINES.map((l) => [...l].sort((a, b) => a - b).join(','))).size).toBe(12);
    expect(LINES).toContainEqual([0, 6, 12, 18, 24]);
    expect(LINES).toContainEqual([4, 8, 12, 16, 20]);
  });
});

describe('hasLine', () => {
  it('finds each of the 12 lines', () => {
    for (const line of LINES) expect(hasLine(marked(...line))).toBe(true);
  });

  it('counts the free center in its row, column and both diagonals', () => {
    expect(hasLine(marked(10, 11, 13, 14))).toBe(true);
    expect(hasLine(marked(2, 7, 17, 22))).toBe(true);
    expect(hasLine(marked(0, 6, 18, 24))).toBe(true);
    expect(hasLine(marked(4, 8, 16, 20))).toBe(true);
  });

  it('is false for a fresh card', () => {
    expect(hasLine(emptyMarks())).toBe(false);
  });

  it('is false for every line missing one square', () => {
    for (const line of LINES) {
      for (const gap of line) {
        if (gap === FREE) continue;
        expect(hasLine(marked(...line.filter((p) => p !== gap)))).toBe(false);
      }
    }
  });

  it('does not wrap around the edge of a row', () => {
    expect(hasLine(marked(3, 4, 5, 6, 7))).toBe(false);
  });

  it('is false for a busy card with no full line', () => {
    // Blank: 0, 8, 14, 16, 22. One per row, one per column, and one on each diagonal.
    const blank = [0, 8, 14, 16, 22];
    expect(hasLine(marked(...Array.from({ length: 25 }, (_, i) => i).filter((p) => !blank.includes(p))))).toBe(false);
  });
});

describe('finishedLines', () => {
  it('finds no line on an empty card', () => {
    expect(finishedLines(emptyMarks())).toEqual([]);
  });

  it('finds every finished line, crossing lines included', () => {
    const marks = emptyMarks();
    for (const p of [0, 1, 2, 3, 4, 2, 7, 17, 22]) marks[p] = true;
    expect(finishedLines(marks)).toEqual([
      [0, 1, 2, 3, 4],
      [2, 7, 12, 17, 22],
    ]);
  });
});

describe('bestLine', () => {
  it('counts the free center on a fresh card', () => {
    expect(bestLine(emptyMarks())).toBe(1);
  });

  it('finds the line closest to done', () => {
    const marks = emptyMarks();
    for (const p of [0, 1, 2, 3, 7]) marks[p] = true;
    expect(bestLine(marks)).toBe(4);
    marks[4] = true;
    expect(bestLine(marks)).toBe(5);
  });
});

describe('finishingSquares', () => {
  it('finds nothing on a fresh card', () => {
    expect(finishingSquares(emptyMarks())).toEqual([]);
  });

  it('finds the one open square of each line that is 4 of 5, once each', () => {
    const marks = emptyMarks();
    // Top row 0 to 3 (open: 4), and the middle column 2, 7, 17 with the free center (open: 22).
    for (const p of [0, 1, 2, 3, 7, 17]) marks[p] = true;
    expect(finishingSquares(marks)).toEqual([4, 22]);
    // 4 also finishes the right column once 9, 14 and 19 are marked, and is listed once.
    for (const p of [9, 14, 19, 24]) marks[p] = true;
    expect(finishingSquares(marks)).toEqual([4, 22]);
  });

  it('skips finished lines', () => {
    const marks = emptyMarks();
    for (const p of [10, 11, 13, 14]) marks[p] = true;
    expect(finishingSquares(marks)).toEqual([]);
  });
});

describe('hasBlackout', () => {
  const all = Array.from({ length: SIZE }, (_, i) => i);

  it('is true when all 24 tiles are marked', () => {
    expect(hasBlackout(marked(...all.filter((p) => p !== FREE)))).toBe(true);
  });

  it('is false for a fresh card', () => {
    expect(hasBlackout(emptyMarks())).toBe(false);
  });

  it('is false with any one tile unmarked', () => {
    for (const gap of all) {
      if (gap === FREE) continue;
      expect(hasBlackout(marked(...all.filter((p) => p !== FREE && p !== gap)))).toBe(false);
    }
  });

  it('is false for a card with every line but one tile short of a blackout', () => {
    // 23 tiles leave one gap. Lines can still be finished, a blackout cannot.
    const marks = marked(...all.filter((p) => p !== 0));
    expect(hasLine(marks)).toBe(true);
    expect(hasBlackout(marks)).toBe(false);
  });
});

describe('spotCheck', () => {
  const full = marked(...Array.from({ length: SIZE }, (_, i) => i));

  it('picks 3 different marked tiles, never the free center', () => {
    for (let run = 0; run < 200; run++) {
      const picks = spotCheck(full);
      expect(picks).toHaveLength(3);
      expect(new Set(picks).size).toBe(3);
      for (const p of picks) {
        expect(p).not.toBe(FREE);
        expect(full[p]).toBe(true);
      }
    }
  });

  it('can pick any of the 24 tiles', () => {
    const seen = new Set<number>();
    for (let run = 0; run < 500; run++) for (const p of spotCheck(full)) seen.add(p);
    expect(seen.size).toBe(TILE_COUNT);
  });

  it('picks only marked tiles on a card that is not full', () => {
    const marks = marked(0, 1, 2, 3);
    for (let run = 0; run < 50; run++) for (const p of spotCheck(marks)) expect(marks[p]).toBe(true);
  });

  it('returns fewer than 3 when fewer are marked', () => {
    expect(spotCheck(marked(5))).toEqual([5]);
    expect(spotCheck(emptyMarks())).toEqual([]);
  });

  it('returns positions in card order, so the admin page lists them top to bottom', () => {
    const picks = spotCheck(full, (n) => n - 1);
    expect(picks).toEqual([...picks].sort((a, b) => a - b));
  });
});

describe('parseBingoMode', () => {
  it("reads a missing or unknown setting as 'hidden'", () => {
    expect(parseBingoMode(undefined)).toBe('hidden');
    expect(parseBingoMode(true)).toBe('hidden');
    expect(parseBingoMode('Open')).toBe('hidden');
  });

  it('keeps a known mode', () => {
    expect(parseBingoMode('open')).toBe('open');
    expect(parseBingoMode('locked')).toBe('locked');
  });
});
