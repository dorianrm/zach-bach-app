import 'server-only';
import { setting } from './settings';
import { parseBlocked, parseUploadMode, type UploadMode } from './photos';

// The upload switch lives in settings.uploads_mode. No row means 'hidden'.
export async function uploadMode(): Promise<UploadMode> {
  return parseUploadMode(await setting('uploads_mode'));
}

export async function uploadStatus(): Promise<{ mode: UploadMode; open: boolean }> {
  const mode = await uploadMode();
  return { mode, open: mode === 'open' };
}

// Guests the organizer stopped from uploading (settings.uploads_blocked). No row means nobody.
export async function blockedGuests(): Promise<string[]> {
  return parseBlocked(await setting('uploads_blocked'));
}

export async function isBlocked(guestId: string): Promise<boolean> {
  return (await blockedGuests()).includes(guestId);
}
