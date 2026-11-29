import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseStore } from '../src/state/supabaseStore';
import type { AppState, Place } from '../src/types';

/** Minimal stand-in for the Supabase client: records writes, answers with a chosen error. */
function fakeDb(answer: (table: string, row: Record<string, unknown>) => { code: string; message: string } | null) {
  const written: Record<string, Record<string, unknown>[]> = {};
  const respond = (table: string, rows: Record<string, unknown>[]) => {
    const err = rows.map((r) => answer(table, r)).find(Boolean) || null;
    if (!err) (written[table] ||= []).push(...rows);
    return { data: err ? null : rows.map((r) => ({ id: r.id })), error: err };
  };
  const db = {
    from: (table: string) => ({
      // Reads: whatever has been written so far (enough for refresh()).
      select: () => ({ order: () => ({ range: async () => ({ data: (written[table === 'detour_place_summary' ? 'detour_places' : table] || []).map((r) => ({ ...r })), error: null }) }) }),
      upsert: (payload: Record<string, unknown> | Record<string, unknown>[]) => {
        const rows = Array.isArray(payload) ? payload : [payload];
        const res = respond(table, rows);
        return { select: async () => res, then: (f: (x: typeof res) => unknown) => Promise.resolve(res).then(f) };
      },
    }),
  };
  return { db: db as unknown as SupabaseClient, written };
}

const place = (id: string, name: string): Place => ({
  id, type: 'place', name, country: 'SWE', regionKey: '', regionName: '', lon: null, lat: null, wishlist: false, tier: '', firstVisit: '', lastVisit: '', nights: '',
  ratings: {}, notes: '', tags: [], elo: 1500, matches: 0,
});
const U = '00000000-0000-4000-8000-000000000001';
const P1 = '10000000-0000-4000-8000-000000000001';
const P2 = '10000000-0000-4000-8000-000000000002';

function setup(answer: Parameters<typeof fakeDb>[0]) {
  const S = { places: [place(P1, 'Oslo'), place(P2, 'Bergen')], visits: [], exps: [], trips: [], marks: { id: 'marks', type: 'marks', countries: {}, regions: {} }, cfg: { id: 'cfg', type: 'cfg', axes: [], currency: 'USD' } } as unknown as AppState;
  const f = fakeDb(answer);
  const store = new SupabaseStore(f.db, U, 'me@example.com', () => S);
  return { S, store, ...f };
}

afterEach(() => vi.useRealTimers());

describe('pushing changes: never drop what the server refuses', () => {
  it('a permission error keeps every change queued and is reported (the "Saved" bug)', async () => {
    vi.useFakeTimers();
    let allowed = false;
    const { S, store, written } = setup(() => (allowed ? null : { code: '42501', message: 'permission denied for table detour_places' }));
    S.places.forEach((p) => store.put(p, { skipMirror: true }));
    await store.pushNow();
    expect(store.pending).toBe(2); // still queued, not dropped
    expect(store.error).toMatch(/permission denied/);
    expect(written.detour_places).toBeUndefined();

    allowed = true; // grants fixed
    await store.pushNow();
    expect(store.pending).toBe(0);
    expect(store.error).toBeNull();
    expect(written.detour_places.map((r) => r.name).sort()).toEqual(['Bergen', 'Oslo']);
  });

  it('one refused row stays queued while the others are saved', async () => {
    vi.useFakeTimers();
    const { S, store, written } = setup((_t, r) => (r.name === 'Bergen' ? { code: '23514', message: 'check constraint' } : null));
    S.places.forEach((p) => store.put(p, { skipMirror: true }));
    await store.pushNow();
    expect(written.detour_places.map((r) => r.name)).toEqual(['Oslo']);
    expect(store.pending).toBe(1);
    expect(store.error).toMatch(/still queued.*check constraint/);
  });

  it('normal edits do not send legacy_id (imports stay matchable)', async () => {
    vi.useFakeTimers();
    const { S, store, written } = setup(() => null);
    store.put(S.places[0], { skipMirror: true });
    await store.pushNow();
    expect(written.detour_places[0]).not.toHaveProperty('legacy_id');
  });

  it('server empty but device has data: asks instead of wiping, then uploads on request', async () => {
    vi.useFakeTimers();
    const { S, store, written } = setup(() => null);
    const shown: Partial<AppState>[] = [];
    store.subscribe((snap) => shown.push(snap));
    await store.refresh();
    expect(store.rescue).toMatchObject({ places: 2 });
    expect(shown).toHaveLength(0); // nothing replaced the device copy
    expect(S.places).toHaveLength(2);

    await store.rescueUpload();
    expect(written.detour_places.map((r) => r.name).sort()).toEqual(['Bergen', 'Oslo']);
    expect(store.rescue).toBeNull();
    expect(store.pending).toBe(0);
  });
});
