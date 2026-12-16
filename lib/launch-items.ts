// The launch checklist on /admin: the steps Dorian ticks by hand. The live checks (what the app
// can read about itself) are in lib/launch.ts. Ticks are stored in settings.launch_checklist, a list of
// ids, so the list survives a reload and shows on every phone. Never reuse an id for another step.

export const LAUNCH_KEY = 'launch_checklist';

export type LaunchStep = { id: string; title: string; detail: string; href?: string };
export type LaunchSection = { title: string; steps: LaunchStep[] };

export const launchSections: LaunchSection[] = [
  {
    title: 'Before Friday, at a computer',
    steps: [
      {
        id: 'seed',
        title: 'Run the seed after the last content edit',
        detail: 'npm run seed. It loads stops, challenges and guests from content/. It deletes rows that left content, so read what changed first.',
      },
      {
        id: 'deploy',
        title: 'Latest main is deployed',
        detail: 'Vercel production shows the last merge, and this page loads on the live site. Env var changes only apply to a new build.',
      },
      {
        id: 'hosted-e2e',
        title: 'npm run e2e:hosted passed once',
        detail: 'The final hosted check before the weekend. Never run it during the weekend.',
      },
      {
        id: 'admin-pin',
        title: 'Fresh admin PIN is live',
        detail: 'npm run hash-admin-pin in your own terminal, paste the hash in Vercel as ADMIN_PIN_HASH, redeploy, then sign in on your phone.',
      },
      {
        id: 'unlock-snippet',
        title: 'Unlock SQL snippet is saved in Supabase',
        detail: 'It clears failed_attempts, locked_until, admin_failed_attempts and admin_locked_until. Open it once from your phone.',
      },
      {
        id: 'cron',
        title: 'Health cron is running',
        detail: 'Vercel shows /api/health running daily. It keeps the database awake.',
      },
      {
        id: 'roster',
        title: 'The guest list and teams are final',
        detail: 'Check Drew and Aiden. The plan doc says both are out. content/guests.ts has Drew on Orange and Aiden with no team.',
        href: '/admin/crawl',
      },
      {
        id: 'bingo-checks',
        title: 'Bingo tile checks with Fogo are done',
        detail: 'Malagueta peppers, the Feijoada bar and the mocktail menu. Edit the tile text if one fails (never reorder).',
      },
      {
        id: 'prize',
        title: 'Prizes are decided',
        detail: 'The crawl winners and the bingo places. Guests see "winning team wins a prize" with no prize named.',
      },
      {
        id: 'venue-calls',
        title: 'Venue calls are made',
        detail:
          'Ground Kontrol (Dec 16 or 17): Killer Queen and Pac-Man working, exit-only time. Kells, Shanghai Tunnel and Hallway (Dec 18): room for the group, Shanghai upstairs without a ticket, Hallway song queue.',
      },
      {
        id: 'paper',
        title: 'Paper fallbacks are printed',
        detail: 'Bingo cards, crawl passports and a tally sheet, in case a phone or the site fails.',
      },
    ],
  },
  {
    title: 'Check on real phones',
    steps: [
      {
        id: 'phones-browsers',
        title: 'Open the site on iPhone Safari, Android Chrome and the group chat in-app browser',
        detail: 'Join, switch tabs, and read every screen once at phone size.',
      },
      {
        id: 'phones-join',
        title: 'Join on a second phone with a guest PIN',
        detail: 'The same PIN signs in as the same guest. Wrong PINs lock a name for 10 minutes.',
      },
      {
        id: 'phones-upload',
        title: 'Upload photos on cell data, with one iPhone HEIC',
        detail: 'Do this while uploads are open, then use Delete all photos on Photos admin.',
        href: '/admin/photos',
      },
      {
        id: 'phones-calendar',
        title: 'The calendar file opens on iPhone and Android',
        detail: 'Plan has Add to calendar.',
      },
      {
        id: 'phones-zach',
        title: "Zach's surprise looks right on a phone",
        detail: 'Sign in as Zach: only Plan and Me, vague titles, real times. Then sign out.',
        href: '/admin/plan',
      },
    ],
  },
  {
    title: 'Send the link',
    steps: [
      {
        id: 'link-sent',
        title: 'The event link is in the group chat',
        detail: 'Send it after the live checks above are green. Anyone with the link can see the plan, so never post it publicly.',
      },
      {
        id: 'reminders',
        title: 'Guests know the basics',
        detail: 'Bring ID and a charged phone to dinner. Topgolf is at 12:30 PM on Saturday. Set a 4-digit PIN on first sign-in.',
      },
      {
        id: 'pins-set',
        title: 'Every guest has set a PIN before dinner',
        detail: 'See who has not on Guest PINs. Help them at dinner.',
        href: '/admin/pins',
      },
    ],
  },
  {
    title: 'Friday Dec 18',
    steps: [
      {
        id: 'fri-photos',
        title: '6:00 PM: set Photos to Open',
        detail: 'On Photos admin. Until then guests see "Photos open when the weekend starts."',
        href: '/admin/photos',
      },
      {
        id: 'fri-plan-live',
        title: '7:00 PM at dinner: set Plan to Live',
        detail: 'On Plan admin. Nothing follows the clock, so guests see the live view and the Now card only after you tap Live. It also opens Zach\'s tabs.',
        href: '/admin/plan',
      },
      {
        id: 'fri-bingo',
        title: '7:00 PM at dinner: set Bingo to Open',
        detail: 'On Bingo admin. Confirm each line as guests call bingo, and give places in order.',
        href: '/admin/bingo',
      },
      {
        id: 'fri-reveal',
        title: 'Before leaving Fogo: set Crawl to Open',
        detail: 'On Crawl admin. This reveals the teams. Do it just before the walk, at about 9:00 PM. Then give wristbands.',
        href: '/admin/crawl',
      },
      {
        id: 'fri-stop-1',
        title: 'At the first bar: Reveal next stop',
        detail: 'Kells first. If it is full, use the Route tab to reorder or turn stops on and off (the plan has Plan B).',
        href: '/admin/crawl',
      },
      {
        id: 'fri-lock',
        title: 'At the crowning: set Crawl to Locked',
        detail: 'Locked ends the crawl and shows the recap. A tie for 1st refuses, so settle it first with a bonus.',
        href: '/admin/crawl',
      },
      {
        id: 'fri-battery',
        title: 'Your phone is charged and you have a battery pack',
        detail: 'The whole night runs from your phone.',
      },
    ],
  },
  {
    title: 'After the weekend',
    steps: [
      {
        id: 'after-plan',
        title: 'Sat Dec 19, after airsoft: set Plan back to Itinerary',
        detail: 'On Plan admin. Until you do, guests keep the live view.',
        href: '/admin/plan',
      },
      {
        id: 'after-photos',
        title: 'Lock uploads on Dec 27',
        detail: 'Photos admin, then Locked. The gallery stays up.',
        href: '/admin/photos',
      },
      {
        id: 'after-download',
        title: 'Download the photo bucket for Zach',
        detail: 'Use the Supabase CLI, then put the photos in a shared Google Photos album.',
      },
    ],
  },
];

export const launchStepIds: string[] = launchSections.flatMap((s) => s.steps.map((step) => step.id));

// The stored ticks, or none when the row is missing or malformed. Unknown ids are dropped, so a
// step that left this list never counts.
export function parseTicks(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return launchStepIds.filter((id) => value.includes(id));
}

// The list after one tap: the id added or taken out.
export function withTick(ticks: string[], id: string, on: boolean): string[] {
  const rest = ticks.filter((t) => t !== id);
  return on ? [...rest, id] : rest;
}
