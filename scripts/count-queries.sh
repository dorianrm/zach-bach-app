#!/bin/sh
# Counts the Supabase requests of each guest page and poll (npm run measure:local). Builds the
# app, starts it on port 3040 against local stack 1 with test-only env, and runs
# scripts/count-queries.mjs. Pass POLL_CACHE=off to measure without the poll cache.
# Needs the local stacks (npm run db:start) and their fixtures (npm run e2e once).
set -e

# Holds the e2e lock: it writes to stack 1, like a test run.
. scripts/e2e-lock.sh
e2e_lock "npm run measure:local"

eval "$(supabase status -o env 2>/dev/null | grep -E '^(API_URL|SERVICE_ROLE_KEY)=')"
case "$API_URL" in
  http://127.0.0.1:*|http://localhost:*) ;;
  *) echo "Local stack 1 is not running. Run npm run db:start." >&2; exit 1 ;;
esac

# Test-only values, the same as e2e/env.ts, for the build and the server. Process env wins over
# .env.local in Next.js, so the real values are never used.
export SUPABASE_URL="$API_URL"
export SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY"
export EVENT_CODE=e2e-event-code
export SESSION_SECRET="$(node -e 'process.stdout.write(Buffer.alloc(32, 1).toString("base64"))')"
export PIN_ENCRYPTION_KEY="$(node -e 'process.stdout.write(Buffer.alloc(32, 2).toString("base64"))')"
export ADMIN_PIN_HASH=unused
export E2E_INSECURE_COOKIES=1
export E2E_NO_POLL_CACHE="$([ "$POLL_CACHE" = off ] && echo 1 || echo 0)"

npm run -s build > /dev/null

# Two servers on the same build: 3040 talks to Supabase directly (counts), 3042 through a proxy
# on 3041 that adds 50 ms to every call (timing).
node scripts/slow-proxy.mjs 3041 "$API_URL" &
PROXY=$!
npx next start -p 3040 > /dev/null 2>&1 &
SERVER=$!
SUPABASE_URL=http://127.0.0.1:3041 npx next start -p 3042 > /dev/null 2>&1 &
SLOW=$!
# Replaces the lock's own EXIT trap (scripts/e2e-lock.sh), so it removes the lock too.
trap 'kill $SERVER $SLOW $PROXY 2>/dev/null; rm -rf "$E2E_LOCK_DIR"' EXIT

until curl -s -o /dev/null http://localhost:3040/api/health && curl -s -o /dev/null http://localhost:3042/api/health; do sleep 0.5; done
echo "poll cache: ${POLL_CACHE:-on}"
node scripts/count-queries.mjs
