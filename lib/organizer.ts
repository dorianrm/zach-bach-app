// Every organizer page, in the order of the tab bar (Plan, Bingo, Crawl, Photos), then Guest PINs.
// More lists them in its Organizer section, and /admin lists them after the PIN. Add each new admin page here.
export const organizerPages = [
  { href: '/admin/plan', label: 'Plan admin' },
  { href: '/admin/bingo', label: 'Bingo admin' },
  { href: '/admin/crawl', label: 'Crawl admin' },
  { href: '/admin/photos', label: 'Photos admin' },
  { href: '/admin/pins', label: 'Guest PINs' },
];
