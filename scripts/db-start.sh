#!/bin/sh
# Starts the local Supabase stacks for e2e, one per Playwright worker (npm run db:start).
# Each stack's Docker network is created first, bound to 127.0.0.1, so the databases are not
# reachable from the local network. Plain `supabase start` would listen on every interface.
set -e

start() { # $1 = workdir, $2 = project id
  docker network create -o com.docker.network.bridge.host_binding_ipv4=127.0.0.1 "supabase_network_$2" >/dev/null 2>&1 || true
  supabase start --workdir "$1"
}

# Stack 1: supabase/ (ports 543xx).
start . zach-bach-app

# Stack 2: the same config, pins and migrations, with ports 544xx. Rebuilt on every start, so it
# always follows supabase/.
dir=.e2e-stack-2
mkdir -p "$dir/supabase/.temp"
sed -E -e 's/"project_id": "zach-bach-app"/"project_id": "zach-bach-app-2"/' \
  -e 's/"(port|shadow_port)": 543/"\1": 544/' supabase/config.jsonc > "$dir/supabase/config.jsonc"
cp supabase/.temp/rest-version supabase/.temp/storage-version "$dir/supabase/.temp/"
ln -sfn ../../supabase/migrations "$dir/supabase/migrations"
start "$dir" zach-bach-app-2
