'use client';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Anon client for the browser.
 *
 * The evidence pages read Supabase directly through this, which is what lets them survive
 * a backend crash — if the Node process dies, a judge can still see every transcript,
 * quote and recording. Only the live-run button degrades.
 */
let cached: SupabaseClient | null = null;

export function createBrowserClient(): SupabaseClient {
  if (cached) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are required');
  }

  cached = createClient(url, key, { auth: { persistSession: false } });
  return cached;
}
