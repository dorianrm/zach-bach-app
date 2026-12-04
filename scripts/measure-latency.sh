#!/bin/sh
# Server time of the live site, for docs/performance.md (npm run measure).
# Two public URLs, so no cookie or event code is needed:
# - /            the gate page, served from the Vercel edge cache near the phone. No function.
# - /api/health  a function in iad1 with one Supabase query.
# The gap between them is the trip from the edge to iad1, the function and one query.
# Server time = time to first byte minus the TLS handshake, so the phone-to-Vercel distance
# drops out. Prints the median and the 90th percentile of N requests, and the Vercel regions.
# /api/health also sends Server-Timing (lib/timing.ts): the time spent in Supabase alone.
set -e

BASE=${1:-https://zach-bach-app.vercel.app}
N=${N:-20}

stats() { # $1 = label. Reads one number per line.
  sort -n | awk -v label="$1" '
    { v[NR] = $1 }
    END {
      if (NR == 0) { printf "%-16s no data\n", label; exit }
      printf "%-16s median %5.1f ms   p90 %5.1f ms   (n=%d)\n", label, v[int((NR + 1) / 2)], v[int(NR * 0.9)], NR
    }'
}

measure() { # $1 = path
  # One warm-up request, so a cold start does not count.
  curl -s -o /dev/null "$BASE$1"
  i=0
  while [ "$i" -lt "$N" ]; do
    curl -s -o /dev/null -w '%{time_appconnect} %{time_starttransfer}\n' "$BASE$1"
    i=$((i + 1))
  done | awk '{ print ($2 - $1) * 1000 }' | stats "$1"
}

# The db part of the Server-Timing header of /api/health.
health_db() {
  i=0
  while [ "$i" -lt "$N" ]; do
    curl -s -o /dev/null -D - "$BASE/api/health" | tr -d '\r' | awk -F': ' 'tolower($1) == "server-timing" { print $2 }'
    i=$((i + 1))
  done | sed -n 's/.*db;dur=\([0-9.]*\).*/\1/p' | stats "/api/health db"
}

echo "$BASE, $(date '+%Y-%m-%d %H:%M %Z')"
echo "regions: $(curl -s -o /dev/null -D - "$BASE/api/health" | tr -d '\r' | awk -F': ' 'tolower($1) == "x-vercel-id" { print $2 }' | sed 's/::[^:]*$//')"
measure /
measure /api/health
# Empty until lib/timing.ts is deployed.
health_db
