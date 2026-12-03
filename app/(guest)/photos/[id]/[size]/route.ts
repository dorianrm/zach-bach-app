import type { NextRequest } from 'next/server';
import { currentGuest } from '@/lib/auth';
import { db } from '@/lib/db';
import { BUCKET, isPhotoId, isPhotoSize } from '@/lib/photos';
import { uploadMode } from '@/lib/uploads';

// One photo file (photoUrl in lib/photos), behind the event cookie (proxy.ts) and a joined guest.
// Signed Storage URLs change on every page load, so phones downloaded every thumbnail again on
// each visit and used up the Supabase egress quota. This URL never changes, so each phone downloads
// a file once. `private`: only the phone keeps it, never a shared cache. Files are never overwritten.
const KEEP = 'private, max-age=31536000, immutable';

const refuse = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

// The same rules as the gallery: nothing while Photos is Hidden, and hidden photos only for Dorian.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string; size: string }> }) {
  const me = await currentGuest();
  if (!me) return refuse(401);
  const { id, size } = await params;
  if (!isPhotoId(id) || !isPhotoSize(size) || (await uploadMode()) === 'hidden') return refuse(404);

  const { data, error } = await db().from('photos').select('path, thumb_path, hidden').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data || (data.hidden && !me.isAdmin)) return refuse(404);

  const file = await db().storage.from(BUCKET).download(size === 'thumb' ? data.thumb_path : data.path);
  if (file.error) throw file.error;
  return new Response(file.data, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': KEEP } });
}
