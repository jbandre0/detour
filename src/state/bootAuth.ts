// Pure: what to do at startup when the login may not be confirmable (no connection).
// Supabase's getSession() returns "no session" when the access token has expired and it cannot reach the
// server to refresh it (about an hour after the last visit). The login itself is still saved on the device,
// so offline we start from it with the cached data instead of showing the sign-in screen.

/** localStorage key of the saved Supabase login (see supabase.ts). Internal name, kept from the app's old name. */
export const AUTH_STORAGE_KEY = 'detour.auth';

export interface SavedUser {
  id: string;
  email: string | null;
}

/** The user inside the saved login, or null if there is none or it is unreadable. */
export function savedUser(raw: string | null): SavedUser | null {
  if (!raw) return null;
  try {
    const u = (JSON.parse(raw) as { user?: { id?: unknown; email?: unknown } } | null)?.user;
    if (!u || typeof u.id !== 'string' || !u.id) return null;
    return { id: u.id, email: typeof u.email === 'string' ? u.email : null };
  } catch {
    return null;
  }
}

/** Did supabase-js fail only because the network was unreachable (so the saved login may still be good)? */
export const isNetworkAuthError = (e: { name?: string } | null | undefined) => e?.name === 'AuthRetryableFetchError';

/**
 * supabase-js keeps retrying a failed token refresh for ~30 s before it gives up, and getSession() waits for it:
 * without a limit an offline launch would sit on a blank screen for half a minute. With a saved login we wait
 * at most this long, then start from the saved login and the cached data (syncing resumes by itself).
 */
export const SESSION_WAIT_MS = 3000;

export type Boot = { kind: 'session' } | { kind: 'offline'; user: SavedUser } | { kind: 'signin' };

export function chooseBoot(o: { hasSession: boolean; saved: SavedUser | null; offline: boolean }): Boot {
  if (o.hasSession) return { kind: 'session' };
  if (o.offline && o.saved) return { kind: 'offline', user: o.saved };
  return { kind: 'signin' };
}

type SessionResult<S> = { data: { session: S | null }; error: { name?: string } | null };

/**
 * Work out how to start. `getSession` is supabase-js's; `saved` the login on this device (or null); `onLine`
 * navigator.onLine. Returns the decision plus the session when there is one.
 */
export async function resolveBoot<S>(o: {
  getSession: () => Promise<SessionResult<S>>;
  saved: SavedUser | null;
  onLine: boolean;
  waitMs?: number;
  sleep?: (ms: number) => Promise<void>;
}): Promise<{ boot: Boot; session: S | null }> {
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  // Known offline with a saved login: there is nothing to wait for.
  if (!o.onLine && o.saved) return { boot: chooseBoot({ hasSession: false, saved: o.saved, offline: true }), session: null };
  const SLOW = Symbol('slow');
  const got = await Promise.race([o.getSession(), o.saved ? sleep(o.waitMs ?? SESSION_WAIT_MS).then(() => SLOW) : new Promise<never>(() => {})]);
  if (got === SLOW) return { boot: chooseBoot({ hasSession: false, saved: o.saved, offline: true }), session: null };
  const r = got as SessionResult<S>;
  const session = r.data.session;
  return { boot: chooseBoot({ hasSession: !!session, saved: o.saved, offline: !o.onLine || isNetworkAuthError(r.error) }), session };
}
