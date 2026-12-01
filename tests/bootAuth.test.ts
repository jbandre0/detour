import { describe, expect, it } from 'vitest';
import { chooseBoot, isNetworkAuthError, resolveBoot, savedUser } from '../src/state/bootAuth';

const login = (user: unknown) => JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_at: 1, user });

describe('savedUser', () => {
  it('reads the user out of the saved login', () => {
    expect(savedUser(login({ id: 'u1', email: 'a@b.c' }))).toEqual({ id: 'u1', email: 'a@b.c' });
  });
  it('allows a missing email', () => {
    expect(savedUser(login({ id: 'u1' }))).toEqual({ id: 'u1', email: null });
  });
  it('returns null for nothing, junk, or a login without a user id', () => {
    expect(savedUser(null)).toBeNull();
    expect(savedUser('')).toBeNull();
    expect(savedUser('{not json')).toBeNull();
    expect(savedUser('null')).toBeNull();
    expect(savedUser(login(undefined))).toBeNull();
    expect(savedUser(login({ id: '' }))).toBeNull();
    expect(savedUser(login({ id: 42 }))).toBeNull();
  });
});

describe('chooseBoot', () => {
  const saved = { id: 'u1', email: 'a@b.c' };
  it('uses a live session first', () => {
    expect(chooseBoot({ hasSession: true, saved, offline: true })).toEqual({ kind: 'session' });
    expect(chooseBoot({ hasSession: true, saved: null, offline: false })).toEqual({ kind: 'session' });
  });
  it('offline with a saved login starts from the saved user, not the sign-in screen', () => {
    expect(chooseBoot({ hasSession: false, saved, offline: true })).toEqual({ kind: 'offline', user: saved });
  });
  it('online with no session shows sign-in, even if a stale login is saved', () => {
    expect(chooseBoot({ hasSession: false, saved, offline: false })).toEqual({ kind: 'signin' });
  });
  it('offline with no saved login shows sign-in', () => {
    expect(chooseBoot({ hasSession: false, saved: null, offline: true })).toEqual({ kind: 'signin' });
  });
});

describe('isNetworkAuthError', () => {
  it('only matches supabase-js network failures', () => {
    expect(isNetworkAuthError({ name: 'AuthRetryableFetchError' })).toBe(true);
    expect(isNetworkAuthError({ name: 'AuthApiError' })).toBe(false);
    expect(isNetworkAuthError(null)).toBe(false);
    expect(isNetworkAuthError(undefined)).toBe(false);
  });
});

describe('resolveBoot', () => {
  const saved = { id: 'u1', email: 'a@b.c' };
  const instant = () => Promise.resolve();
  const never = () => new Promise<never>(() => {});

  it('uses the session when supabase answers in time', async () => {
    const r = await resolveBoot({ getSession: async () => ({ data: { session: { user: 'x' } }, error: null }), saved, onLine: true, sleep: never });
    expect(r.boot).toEqual({ kind: 'session' });
    expect(r.session).toEqual({ user: 'x' });
  });
  it('does not wait at all when known offline with a saved login', async () => {
    let called = false;
    const r = await resolveBoot({ getSession: () => ((called = true), never()), saved, onLine: false });
    expect(r.boot).toEqual({ kind: 'offline', user: saved });
    expect(called).toBe(false);
  });
  it('gives up waiting on a slow refresh and starts from the saved login', async () => {
    const r = await resolveBoot({ getSession: never, saved, onLine: true, sleep: instant });
    expect(r.boot).toEqual({ kind: 'offline', user: saved });
  });
  it('treats a network failure from supabase as offline', async () => {
    const r = await resolveBoot({ getSession: async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError' } }), saved, onLine: true, sleep: never });
    expect(r.boot).toEqual({ kind: 'offline', user: saved });
  });
  it('shows sign-in when online and the login is really gone', async () => {
    const r = await resolveBoot({ getSession: async () => ({ data: { session: null }, error: { name: 'AuthApiError' } }), saved, onLine: true, sleep: never });
    expect(r.boot).toEqual({ kind: 'signin' });
  });
  it('without a saved login it waits for supabase (no timeout) and shows sign-in', async () => {
    type R = { data: { session: null }; error: null };
    let resolve!: (v: R) => void;
    const p = resolveBoot({ getSession: () => new Promise<R>((r) => (resolve = r)), saved: null, onLine: true, sleep: instant });
    resolve({ data: { session: null }, error: null });
    expect((await p).boot).toEqual({ kind: 'signin' });
  });
  it('offline with no saved login shows sign-in', async () => {
    const r = await resolveBoot({ getSession: async () => ({ data: { session: null }, error: null }), saved: null, onLine: false, sleep: never });
    expect(r.boot).toEqual({ kind: 'signin' });
  });
});
