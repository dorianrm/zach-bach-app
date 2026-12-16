import type { Tab } from '@/components/TabBar';

// Every organizer page, in the order of the tab bar (Plan, Bingo, Crawl, Photos), then Guest PINs and the Launch checklist.
// Me lists them in its Organizer section. Add each new admin page here.
// `tab`: the guest tab whose page title shows a gear to this admin page for the organizer (AdminLink).
export const organizerPages: { href: string; label: string; tab?: Tab }[] = [
  { href: '/admin/plan', label: 'Plan admin', tab: 'plan' },
  { href: '/admin/bingo', label: 'Bingo admin', tab: 'bingo' },
  { href: '/admin/crawl', label: 'Crawl admin', tab: 'crawl' },
  { href: '/admin/photos', label: 'Photos admin', tab: 'photos' },
  { href: '/admin/pins', label: 'Guest PINs' },
  { href: '/admin/launch', label: 'Launch checklist' },
];

export type OrganizerPage = (typeof organizerPages)[number];

// The admin page for a guest tab, for the organizer only. Pages pass it to their title.
export function adminPageFor(tab: Tab, isAdmin: boolean): OrganizerPage | undefined {
  return isAdmin ? organizerPages.find((p) => p.tab === tab) : undefined;
}
