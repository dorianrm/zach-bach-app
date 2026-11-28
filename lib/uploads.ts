import 'server-only';
import { db } from './db';
import { parseBlocked, parseUploadMode, uploadsOpen, type UploadMode } from './photos';

// The upload switch lives in settings.uploads_mode. No row means 'auto'.
export async function uploadMode(): Promise<UploadMode> {
  const { data, error } = await db().from('settings').select('value').eq('key', 'uploads_mode').maybeSingle();
  if (error) throw error;
  return parseUploadMode(data?.value);
}

export async function uploadStatus(): Promise<{ mode: UploadMode; open: boolean }> {
  const mode = await uploadMode();
  return { mode, open: uploadsOpen(Date.now(), mode) };
}

// Guests the organizer stopped from uploading (settings.uploads_blocked). No row means nobody.
export async function blockedGuests(): Promise<string[]> {
  const { data, error } = await db().from('settings').select('value').eq('key', 'uploads_blocked').maybeSingle();
  if (error) throw error;
  return parseBlocked(data?.value);
}

export async function isBlocked(guestId: string): Promise<boolean> {
  return (await blockedGuests()).includes(guestId);
}
