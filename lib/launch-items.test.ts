import { describe, expect, it } from 'vitest';
import { launchStepIds, parseTicks, withTick } from './launch-items';

describe('launch steps', () => {
  it('has a different id for every step', () => {
    expect(new Set(launchStepIds).size).toBe(launchStepIds.length);
  });
});

describe('parseTicks', () => {
  it('keeps known ids in list order and drops the rest', () => {
    expect(parseTicks([launchStepIds[2], 'gone', launchStepIds[0]])).toEqual([launchStepIds[0], launchStepIds[2]]);
  });

  it('reads a missing or malformed row as nothing ticked', () => {
    expect(parseTicks(undefined)).toEqual([]);
    expect(parseTicks('seed')).toEqual([]);
  });
});

describe('withTick', () => {
  it('adds an id once and takes it out', () => {
    const on = withTick(['a'], 'b', true);
    expect(withTick(on, 'b', true)).toEqual(['a', 'b']);
    expect(withTick(on, 'b', false)).toEqual(['a']);
  });
});
