import { describe, expect, it } from 'vitest';
import { ordinal } from './ordinal';

describe('ordinal', () => {
  it('names the podium places', () => {
    expect([1, 2, 3].map(ordinal)).toEqual(['1st', '2nd', '3rd']);
  });

  it('uses th after 3rd', () => {
    expect(ordinal(4)).toBe('4th');
  });
});
