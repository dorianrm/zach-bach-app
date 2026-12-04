import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { timedFetch } from './timing';

let client: SupabaseClient | undefined;

// Server-only client with the service role key. The browser never talks to the database.
export function db(): SupabaseClient {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
    // timedFetch counts the calls of API routes wrapped in withTiming() (Server-Timing header).
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: timedFetch },
    });
  }
  return client;
}
