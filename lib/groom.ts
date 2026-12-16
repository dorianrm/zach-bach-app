import 'server-only';
import { redirect } from 'next/navigation';
import type { Guest } from './auth';
import type { Card } from '../content/itinerary';
import { weekendWindow } from './itinerary';
import { loadItinerary } from './itinerary-edits';
import { planView } from './plan-view';
import { setting } from './settings';
import { liveCards, surprisePhase, type SurprisePhase } from './surprise';

// The settings row for Plan admin's switch. Missing means on.
export const SURPRISE_KEY = 'groom_surprise';

// Zach's surprise phase right now, by the server's clock, or null when none applies: another
// guest, the switch is off, or the weekend is over. 'hidden' is before the weekend, 'live' is
// during it. Pages and routes use this to decide what Zach may see.
export async function surpriseOf(me: Guest | null): Promise<Exclude<SurprisePhase, 'open'> | null> {
  if (!me?.isGroom) return null;
  const [on, view, { cards }] = await Promise.all([setting(SURPRISE_KEY), planView(), loadItinerary()]);
  if (on === false) return null;
  const phase = surprisePhase(view, Date.now(), weekendWindow(cards));
  return phase === 'open' ? null : phase;
}

// Zach's cards while the weekend is live, by the server's clock.
export const liveCardsFor = (cards: Card[]): Card[] => liveCards(cards, Date.now());

// For the Bingo, Crawl and Photos pages: before the weekend Zach has no access, so he goes back
// to Plan. These tabs are not even on his tab bar then.
export async function keepGroomOut(me: Guest): Promise<void> {
  if ((await surpriseOf(me)) === 'hidden') redirect('/');
}
