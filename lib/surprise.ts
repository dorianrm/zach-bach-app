import type { Card } from '../content/itinerary';
import { showsLive, type PlanView } from './itinerary';

// Zach's surprise mode. Before the weekend he sees each card with its real time and a vague
// title and city (content/itinerary.ts `hidden`). Once Plan is live he gets the same live view
// as everyone, with the same vague text, and the other tabs open. After the weekend he sees everything.

// A card with no `hidden` text fails closed: it shows as 'Surprise', with no place.
export function hideCard(card: Card): Card {
  const hidden = card.hidden;
  return {
    day: card.day,
    title: hidden?.title ?? 'Surprise',
    start: card.start,
    end: card.end,
    endApprox: card.endApprox,
    timeHint: card.timeHint,
    place: hidden?.place,
    address: hidden ? `${hidden.place}, OR` : undefined, // A map of the city, nothing more.
    bring: hidden?.bring,
    tag: '', // The tag names the event.
  };
}

export const hideCards = (cards: Card[]): Card[] => cards.map(hideCard);

// 'hidden': before the weekend. 'live': the weekend is on. 'open': it is over.
// The Plan view switch wins: Live forces 'live', Before forces 'hidden'. On Auto it follows the clock.
export type SurprisePhase = 'hidden' | 'live' | 'open';

export function surprisePhase(view: PlanView, nowMs: number, window: { startMs: number; endMs: number }): SurprisePhase {
  if (showsLive(view, nowMs, window)) return 'live';
  return view === 'auto' && nowMs >= window.endMs ? 'open' : 'hidden';
}
