import { describe, expect, it } from 'vitest';
import { cards as contentCards, type Card } from '../content/itinerary';
import { hideCard, hideCards, liveCards, surprisePhase } from './surprise';
import { bringLines, weekendWindow } from './itinerary';
import { pacificToUtc } from './time';

const window = weekendWindow(contentCards);
const at = (local: string) => pacificToUtc(local);

describe('hideCards', () => {
  it('keeps the real times and nothing else real', () => {
    const [dinner] = hideCards(contentCards);
    expect(dinner).toMatchObject({ title: 'Dinner', place: 'Downtown Portland', start: contentCards[0].start, end: contentCards[0].end });
    expect(bringLines(dinner)).toEqual(['your ID', 'a charged phone']);
  });

  it('leaks no text of a real card, for every content card', () => {
    for (const card of contentCards) {
      expect(card.hidden, `${card.tag} has no hidden text`).toBeDefined();
      const shown = JSON.stringify(hideCard(card)).toLowerCase();
      // The real strings. The tag is checked apart: 'Dinner' is also the vague title.
      expect(hideCard(card).tag).toBe('');
      const real = [card.title, card.place, card.address, card.description, ...(card.notes ?? [])].filter(Boolean) as string[];
      for (const text of real) expect(shown, `${card.tag} leaks "${text}"`).not.toContain(text.toLowerCase());
    }
  });

  it('fails closed for a card with no hidden text', () => {
    const card: Card = { day: 'sat', title: 'Secret karaoke', place: 'Bar X', start: '2026-12-19T23:00', tag: 'Karaoke' };
    expect(hideCard(card)).toMatchObject({ title: 'Surprise', tag: '', place: undefined, address: undefined, start: card.start });
  });

  it('keeps a TBD card TBD, with its hint', () => {
    const card: Card = { day: 'sat', title: 'X', timeHint: 'afternoon', tag: 'X', hidden: { title: 'Mystery', place: 'Hillsboro' } };
    expect(hideCard(card)).toMatchObject({ start: undefined, timeHint: 'afternoon' });
  });
});

describe('surprisePhase', () => {
  it('on Auto: hidden, then live, then open', () => {
    expect(surprisePhase('auto', at('2026-12-18T18:59'), window)).toBe('hidden');
    expect(surprisePhase('auto', at('2026-12-18T19:00'), window)).toBe('live');
    expect(surprisePhase('auto', window.endMs, window)).toBe('open');
  });

  it('the Plan view switch wins over the clock', () => {
    expect(surprisePhase('live', at('2026-12-10T12:00'), window)).toBe('live');
    expect(surprisePhase('before', at('2026-12-18T20:00'), window)).toBe('hidden');
    expect(surprisePhase('before', window.endMs + 1, window)).toBe('hidden');
  });
});

describe('liveCards', () => {
  it('shows only the event happening now as real', () => {
    const shown = liveCards(contentCards, at('2026-12-19T13:00'));
    expect(shown.map((c) => c.title)).toEqual(['Dinner', 'Night out', 'Topgolf', 'Food and drinks', 'Mystery activity']);
  });

  it('shows no real event between events', () => {
    const shown = liveCards(contentCards, at('2026-12-19T09:00'));
    expect(shown.map((c) => c.title)).not.toContain('Topgolf');
  });
});
