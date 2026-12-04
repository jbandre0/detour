import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AUTH_STORAGE_KEY } from './state/bootAuth';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/**
 * The Supabase client, or null when the env vars are missing (then the app runs in Local mode).
 * Sign-in is email and password, so nothing comes back through the URL.
 */
export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: { detectSessionInUrl: false, persistSession: true, autoRefreshToken: true, storageKey: AUTH_STORAGE_KEY },
      })
    : null;
