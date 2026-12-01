#!/bin/sh
# Writes .e2e-stack-2/, the Supabase CLI folder of local stack 2: the same config, pins and
# migrations as supabase/, with ports 544xx. Called by scripts/db-start.sh, and by e2e/env.ts
# in a worktree that has no folder yet (the stacks run once per Mac, so a second worktree
# never ran db-start.sh).
set -e

dir=.e2e-stack-2
mkdir -p "$dir/supabase/.temp"
sed -E -e 's/"project_id": "zach-bach-app"/"project_id": "zach-bach-app-2"/' \
  -e 's/"(port|shadow_port)": 543/"\1": 544/' supabase/config.jsonc > "$dir/supabase/config.jsonc"
cp supabase/.temp/rest-version supabase/.temp/storage-version "$dir/supabase/.temp/"
ln -sfn ../../supabase/migrations "$dir/supabase/migrations"
