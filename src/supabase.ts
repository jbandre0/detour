import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AUTH_STORAGE_KEY } from './state/bootAuth';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/**
 * The Supabase client, or null when the env vars are missing (then the app runs in Local mode).
 * PKCE flow: the magic link comes back as ?code=... so it never collides with the #tab hash.
 */
export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true, storageKey: AUTH_STORAGE_KEY },
      })
    : null;

/** Where the magic link sends you back: this origin + the Vite base path (/<repo>/). */
export const redirectUrl = () => location.origin + import.meta.env.BASE_URL;

/** Read an auth error from the URL (e.g. an expired link), then strip auth params, keeping the #tab. */
export function takeAuthUrlError(): string | null {
  const q = new URLSearchParams(location.search);
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  const err = q.get('error_description') || h.get('error_description');
  const authKeys = ['code', 'error', 'error_code', 'error_description', 'type'];
  if (authKeys.some((k) => q.has(k)) || h.has('error')) {
    authKeys.forEach((k) => q.delete(k));
    const qs = q.toString();
    const hash = h.has('error') ? '' : location.hash;
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + hash);
  }
  return err ? err.replace(/\+/g, ' ') : null;
}
