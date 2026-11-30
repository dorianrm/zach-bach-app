import { execSync } from 'node:child_process';
import { clientFor, loadFixtures } from './db';
import { HOSTED, stackDir, WORKERS } from './env';

export default async function globalSetup() {
  for (let slot = 0; slot < WORKERS; slot++) {
    // A migration added since the stack started (on this branch or another) goes in first.
    // The hosted test project gets migrations from Dorian's paste instead.
    if (!HOSTED) execSync(`supabase migration up --workdir ${stackDir(slot)}`, { stdio: 'ignore' });
    await loadFixtures(clientFor(slot));
  }
}
