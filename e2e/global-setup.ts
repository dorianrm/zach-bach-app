import { execSync } from 'node:child_process';
import { loadFixtures } from './db';
import { HOSTED } from './env';

export default async function globalSetup() {
  // A migration added since the stack started (on this branch or another) goes in first.
  // The hosted test project gets migrations from Dorian's paste instead.
  if (!HOSTED) execSync('supabase migration up', { stdio: 'ignore' });
  await loadFixtures();
}
