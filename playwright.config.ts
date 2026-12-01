import { defineConfig } from '@playwright/test';
import { assertE2eLock, BASE_URL, baseUrlFor, DEVICES, portFor, serverEnv, WORKERS } from './e2e/env';

// Before anything touches the stacks or ports 3020 and 3021. See scripts/e2e.sh.
assertE2eLock();

// End-to-end tests on phone-sized WebKit (Safari engine) and Chromium (Android).
// Run: npm run e2e (local Supabase stacks) or npm run e2e:hosted (the hosted test project).
// Never the real database.
export default defineConfig({
  testDir: 'e2e',
  // One worker per test database (see WORKERS in e2e/env.ts). Each worker runs one file at a
  // time against its own database and server, so tests never share data.
  fullyParallel: false,
  workers: WORKERS,
  timeout: 20_000,
  reporter: [['list']],
  globalSetup: './e2e/global-setup.ts',
  // BASE_URL is this worker's own server: the config loads again in each worker.
  // Reduced motion turns off the rise-in and page fades, so screenshots never catch a half-faded card.
  use: { baseURL: BASE_URL, trace: 'retain-on-failure', contextOptions: { reducedMotion: 'reduce' } },
  // Tests tagged @one-device check a server rule and only open pages, so the browser engine
  // cannot change the result. They run on iPhone only. Anything that taps, uploads, polls,
  // checks layout or takes a screenshot runs on both.
  projects: Object.entries(DEVICES).map(([name, device]) => ({
    name,
    use: { ...device },
    ...(name === 'android' && { grepInvert: /@one-device/ }),
  })),
  // One server per worker. Playwright starts them in order, so only the first one builds.
  webServer: Array.from({ length: WORKERS }, (_, slot) => ({
    command: `${slot === 0 ? 'npm run build && ' : ''}npx next start -p ${portFor(slot)}`,
    url: `${baseUrlFor(slot)}/api/health`,
    env: serverEnv(slot),
    reuseExistingServer: false,
    timeout: 240_000,
  })),
});
