#!/bin/sh
# Runs the Playwright suite while holding the e2e lock (npm run e2e, npm run e2e:hosted).
# The lock is taken here, not in the global setup, because Playwright builds and starts the
# servers on ports 3020 and 3021 before the global setup runs. playwright.config.ts refuses
# to load without the lock, so `npx playwright test` cannot skip it.
# Arguments go to Playwright: npm run e2e -- e2e/crawl.spec.ts --project=iphone
set -e
. scripts/e2e-lock.sh
e2e_lock "npm run e2e${E2E_DB:+ (E2E_DB=$E2E_DB)}"
npx playwright test "$@"
