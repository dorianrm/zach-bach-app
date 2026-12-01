import { execSync } from 'node:child_process';
import { clientFor, loadFixtures } from './db';
import { HOSTED, stackDir, WORKERS } from './env';

export default async function globalSetup() {
  for (let slot = 0; slot < WORKERS; slot++) {
    // The hosted test project gets migrations from Dorian's paste instead.
    if (!HOSTED) migrate(stackDir(slot));
    await loadFixtures(clientFor(slot));
  }
}

// A migration added since the stack started (on this branch or another) goes in first.
// The stacks are shared by every worktree, so another branch may have applied a migration
// this branch lacks. The CLI then refuses, and only a reset to this branch's migrations
// fixes it. The stack holds only test data, so the reset loses nothing. The e2e lock
// (scripts/e2e.sh, checked in playwright.config.ts) makes sure no other run is using it.
function migrate(dir: string) {
  try {
    execSync(`supabase migration up --workdir ${dir}`, { stdio: 'pipe' });
  } catch (err) {
    const { stdout, stderr } = err as { stdout?: Buffer; stderr?: Buffer };
    const output = `${stdout ?? ''}${stderr ?? ''}`;
    if (!output.includes('MigrationMissingLocalError')) throw new Error(`supabase migration up --workdir ${dir} failed:\n${output}`);
    console.log(`Local stack ${dir} has a migration this branch lacks. Running supabase db reset --workdir ${dir}.`);
    execSync(`supabase db reset --workdir ${dir}`, { stdio: 'pipe' });
  }
}
