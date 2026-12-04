import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type { AnyDoc, AppState, Backup, Kind, Settings, Status } from '../types';
import { newId } from '../utils/format';
import { mapBackup, type Existing, type IdIndex } from './importer';
import {
  TABLE,
  countryMarkRow,
  expToRow,
  placeToRow,
  regionMarkRow,
  rowToExp,
  rowToPlace,
  rowToSettings,
  rowToTrip,
  rowToVisit,
  rowsToMarks,
  settingsToRow,
  tripToRow,
  visitToRow,
  type CountryMarkRow,
  type ExpRow,
  type PlaceRow,
  type PlaceSummaryRow,
  type RegionMarkRow,
  type SettingsRow,
  type TripRow,
  type VisitRow,
} from './rows';
import type { ImportResult, Store, StoreMode } from './store';
import { copyMarks, diffRecord, isProtected, key, mergeDocs, mergeRecord, type Protect } from './sync';

type DocKind = Kind;
/** One queued change. Doc and settings payloads are read from the app state at push time. */
type Op =
  | { t: 'doc'; kind: DocKind; id: string; del?: boolean }
  | { t: 'cfg' }
  | { t: 'mc'; k: string; v: Status | null }
  | { t: 'mr'; k: string; v: Status | null };
interface Entry {
  op: Op;
  seq: number;
  at: number;
}

const KIND_OF_TYPE: Record<string, DocKind> = { place: 'places', visit: 'visits', trip: 'trips', exp: 'exps' };
const CHUNK = 500;
const PAGE = 1000;

class NetworkError extends Error {}
/** A request Supabase answered with an error (permissions, missing table...). */
class SyncError extends Error {}
/** No code = the request never reached PostgREST. PGRST3xx = auth (expired JWT): retry later too. */
const retryable = (e: PostgrestError) => !e.code || e.code.startsWith('PGRST3');
/** The server refuses this kind of request outright (missing grant, RLS): nothing can be written. */
const denied = (e: PostgrestError) => e.code === '42501' || e.code === 'PGRST301' || e.code === '401' || e.code === '403';
const stripLegacy = (r: object): Record<string, unknown> => {
  const { legacy_id: _drop, ...rest } = r as Record<string, unknown>;
  return rest;
};
const chunks = <T>(a: T[], n = CHUNK) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/**
 * Supabase-backed store.
 * - load() returns this user's offline cache synchronously; start() fetches and emits fresh data.
 * - put()/delete() update nothing remote directly: they queue into a persistent outbox that is
 *   pushed in batches (debounced) and retried with backoff when offline.
 * - Fetches are merged with the protect rule in sync.ts (local edits beat stale server snapshots).
 * - Rows from the client library are always mapped into new objects (rows.ts), never mutated.
 */
export class SupabaseStore implements Store {
  mode: StoreMode = 'cloud';
  /** Last failed fetch / push (permissions, missing table...). */
  private syncError: string | null = null;
  /** Queued changes the server refused, by outbox key. They stay queued: never dropped silently. */
  private rejected = new Map<string, string>();
  /**
   * Set when the server has no Wayfarer data at all but this device does (changes that never reached
   * the server). The app asks before merging, instead of wiping the device's copy.
   */
  rescue: { places: number; visits: number; trips: number; exps: number; marks: number } | null = null;
  private rescueAnswered = false;

  get error(): string | null {
    if (this.syncError) return this.syncError;
    if (!this.rejected.size) return null;
    const first = [...this.rejected.values()][0];
    return `${this.rejected.size} change(s) could not be saved to the server and are still queued on this device. First error: ${first}`;
  }
  busy = true; // until the first fetch finishes

  private outbox = new Map<string, Entry>();
  private touched = new Map<string, number>();
  private marksShadow = copyMarks({ id: 'marks', type: 'marks', countries: {}, regions: {} });
  private seq = 0;
  private pushTimer: ReturnType<typeof setTimeout> | undefined;
  private cacheTimer: ReturnType<typeof setTimeout> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private retryDelay = 5000;
  private pushing: Promise<void> | null = null;
  private pushAgain = false;
  private needRefresh = false;
  private lastFetch = 0;
  private subs = new Set<(s: Partial<AppState>) => void>();
  private statusSubs = new Set<() => void>();

  constructor(
    private db: SupabaseClient,
    private userId: string,
    readonly user: string | null,
    private getState: () => AppState,
  ) {}

  get pending() {
    return this.outbox.size;
  }

  private get cacheKey() {
    return 'detour.cache.' + this.userId;
  }
  private get outboxKey() {
    return 'detour.outbox.' + this.userId;
  }

  // ---- Store interface ------------------------------------------------------------------------

  load(): Partial<AppState> | null {
    try {
      const ob = JSON.parse(localStorage.getItem(this.outboxKey) || '[]') as [string, Entry][];
      for (const [k, e] of ob) this.outbox.set(k, e);
      this.seq = Math.max(0, ...ob.map(([, e]) => e.seq));
    } catch {
      /* ignore a broken outbox */
    }
    try {
      const j = JSON.parse(localStorage.getItem(this.cacheKey) || 'null') as Partial<AppState> | null;
      // Caches from before visits existed are dropped: the first fetch rebuilds everything.
      if (j && Array.isArray(j.places) && Array.isArray(j.visits)) {
        if (j.marks) this.marksShadow = copyMarks(j.marks as AppState['marks']);
        return j;
      }
    } catch {
      /* no usable cache */
    }
    return null;
  }

  put(doc: AnyDoc, opts?: { skipMirror?: boolean }) {
    const now = Date.now();
    doc._t = now;
    if (doc.type === 'marks') {
      const c = diffRecord(this.marksShadow.countries, doc.countries);
      const r = diffRecord(this.marksShadow.regions, doc.regions);
      c.put.forEach(([k, v]) => this.enqueue(key.country(k), { t: 'mc', k, v }, now));
      c.del.forEach((k) => this.enqueue(key.country(k), { t: 'mc', k, v: null }, now));
      r.put.forEach(([k, v]) => this.enqueue(key.region(k), { t: 'mr', k, v }, now));
      r.del.forEach((k) => this.enqueue(key.region(k), { t: 'mr', k, v: null }, now));
      this.marksShadow = copyMarks(doc);
    } else if (doc.type === 'cfg') {
      this.enqueue(key.cfg, { t: 'cfg' }, now);
    } else {
      const kind = KIND_OF_TYPE[doc.type];
      this.enqueue(key.doc(kind, doc.id), { t: 'doc', kind, id: doc.id }, now);
    }
    if (!opts?.skipMirror) this.schedule();
  }

  delete(id: string, kind: Kind) {
    this.enqueue(key.doc(kind, id), { t: 'doc', kind, id, del: true }, Date.now());
    this.schedule();
  }

  flush() {
    this.saveCache(true);
    clearTimeout(this.pushTimer);
    void this.push();
  }

  subscribe(fn: (s: Partial<AppState>) => void) {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  }

  onStatus(fn: () => void) {
    this.statusSubs.add(fn);
  }

  // ---- lifecycle --------------------------------------------------------------------------------

  /** First fetch, then keep in sync: refetch on focus / reconnect, push queued writes. Resolves after that first sync. */
  start(): Promise<void> {
    window.addEventListener('online', () => {
      this.retryDelay = 5000;
      void this.push().then(() => this.refresh());
    });
    window.addEventListener('offline', () => this.setMode('offline'));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - this.lastFetch > 15000) void this.refresh();
      if (document.visibilityState === 'hidden') this.flush();
    });
    // Known offline at launch: say so now and wait for the 'online' event above. A sync cannot succeed, and with an
    // expired login supabase-js would keep retrying for ~30 s before reporting anything.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.setMode('offline');
      return Promise.resolve();
    }
    return this.push().then(() => this.refresh());
  }

  /** Forget this user's local cache and queue (sign out). */
  clearLocal() {
    clearTimeout(this.cacheTimer);
    clearTimeout(this.pushTimer);
    try {
      localStorage.removeItem(this.cacheKey);
      localStorage.removeItem(this.outboxKey);
    } catch {
      /* ignore */
    }
  }

  /** Rescue: upload everything this device has to the (empty) account. */
  async rescueUpload() {
    const S = this.getState();
    this.rescue = null;
    this.rescueAnswered = true;
    for (const d of [...S.places, ...S.trips, ...S.visits, ...S.exps]) this.put(d, { skipMirror: true });
    this.put(S.cfg, { skipMirror: true });
    this.marksShadow = copyMarks({ id: 'marks', type: 'marks', countries: {}, regions: {} });
    this.put(S.marks, { skipMirror: true });
    this.persistOutbox();
    await this.pushNow();
    await this.refresh();
  }

  /** Rescue declined: show what the server has (nothing). */
  async rescueDiscard() {
    this.rescue = null;
    this.rescueAnswered = true;
    await this.refresh();
  }

  /** Throw away everything queued on this device and reload from the server. */
  async discardPending() {
    this.outbox.clear();
    this.rejected.clear();
    this.touched.clear();
    this.persistOutbox();
    this.emitStatus();
    await this.refresh();
  }

  /** Push whatever is queued now and wait for it. Resolves even on failure; check `pending`. */
  async pushNow() {
    clearTimeout(this.pushTimer);
    await this.push();
    if (this.pushing) await this.pushing;
  }

  // ---- fetch ------------------------------------------------------------------------------------

  private async selectAll<T>(table: string, cols = '*', orderBy = 'id'): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await this.db.from(table).select(cols).order(orderBy).range(from, from + PAGE - 1);
      if (error) throw retryable(error) ? new NetworkError(error.message) : new SyncError(table + ': ' + error.message + (error.code ? ' (' + error.code + ')' : ''));
      out.push(...((data || []) as T[]));
      if (!data || data.length < PAGE) return out;
    }
  }

  /** Fetch everything and merge it into the app state (local edits protected). */
  async refresh(): Promise<void> {
    const fetchStartedAt = Date.now();
    this.lastFetch = fetchStartedAt;
    this.busy = true;
    this.emitStatus();
    try {
      const [places, visits, trips, exps, cfgRows, mc, mr] = await Promise.all([
        this.selectAll<PlaceSummaryRow>(TABLE.placeSummary),
        this.selectAll<VisitRow>(TABLE.visits),
        this.selectAll<TripRow>(TABLE.trips),
        this.selectAll<ExpRow>(TABLE.exps),
        this.selectAll<SettingsRow>(TABLE.settings, '*', 'user_id'),
        this.selectAll<CountryMarkRow>(TABLE.countryMarks, '*', 'country_code'),
        this.selectAll<RegionMarkRow>(TABLE.regionMarks, '*', 'region_key'),
      ]);
      const S = this.getState();
      // Server empty, device not: never wipe the device copy without asking (see `rescue`).
      const remoteEmpty = !places.length && !visits.length && !trips.length && !exps.length && !mc.length && !mr.length;
      const marksHere = Object.keys(S.marks.countries).length + Object.keys(S.marks.regions).length;
      if (remoteEmpty && !this.rescueAnswered && S.places.length + S.visits.length + S.trips.length + S.exps.length + marksHere > 0) {
        this.rescue = { places: S.places.length, visits: S.visits.length, trips: S.trips.length, exps: S.exps.length, marks: marksHere };
        this.busy = false;
        this.emitStatus();
        return;
      }
      const p: Protect = { pending: new Set(this.outbox.keys()), touched: this.touched, fetchStartedAt };

      // Settings row is created lazily (no trigger on auth.users in a shared project).
      let cfg: Settings;
      if (cfgRows[0]) cfg = isProtected(key.cfg, p) ? S.cfg : rowToSettings(cfgRows[0]);
      else {
        cfg = S.cfg;
        const { error } = await this.db.from(TABLE.settings).upsert(settingsToRow(S.cfg, this.userId), { onConflict: 'user_id', ignoreDuplicates: true });
        if (error) console.warn('Wayfarer: could not create settings row', error.message);
      }

      const remoteMarks = rowsToMarks(mc, mr);
      const marks = {
        id: 'marks' as const,
        type: 'marks' as const,
        countries: mergeRecord(S.marks.countries, remoteMarks.countries, key.country, p),
        regions: mergeRecord(S.marks.regions, remoteMarks.regions, key.region, p),
      };
      this.marksShadow = copyMarks(marks);

      const snapshot: Partial<AppState> = {
        places: mergeDocs(S.places, places.map(rowToPlace), (id) => key.doc('places', id), p),
        visits: mergeDocs(S.visits, visits.map(rowToVisit), (id) => key.doc('visits', id), p),
        trips: mergeDocs(S.trips, trips.map(rowToTrip), (id) => key.doc('trips', id), p),
        exps: mergeDocs(S.exps, exps.map(rowToExp), (id) => key.doc('exps', id), p),
        marks,
        cfg,
      };
      this.syncError = null;
      this.setMode('cloud', false);
      this.busy = false;
      // A failure while redrawing is not a sync failure: report it as what it is.
      try {
        this.subs.forEach((f) => f(snapshot));
      } catch (e) {
        console.error('Wayfarer: synced fine, but showing the data failed', e);
        this.saveCache(true);
        this.syncError = 'Synced, but showing the data failed: ' + ((e as Error)?.stack || (e as Error)?.message || String(e));
        this.emitStatus();
        return;
      }
      this.saveCache(true);
    } catch (e) {
      this.busy = false;
      this.fail(e);
    }
    this.emitStatus();
  }

  // ---- push -------------------------------------------------------------------------------------

  private enqueue(k: string, op: Op, at: number) {
    this.touched.set(k, at);
    this.outbox.set(k, { op, seq: ++this.seq, at });
  }

  private schedule() {
    this.saveCache();
    this.emitStatus();
    clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => void this.push(), 400);
  }

  private push(): Promise<void> {
    if (this.pushing) {
      this.pushAgain = true;
      return this.pushing;
    }
    if (!this.outbox.size) return Promise.resolve();
    this.pushing = this.pushBatch().finally(() => {
      this.pushing = null;
      this.persistOutbox();
      this.emitStatus();
      if (this.pushAgain) {
        this.pushAgain = false;
        void this.push();
      } else if (this.needRefresh && !this.outbox.size) {
        this.needRefresh = false;
        void this.refresh();
      }
    });
    this.emitStatus();
    return this.pushing;
  }

  private async pushBatch() {
    const S = this.getState();
    const batch = [...this.outbox.entries()];
    const done = (keys: string[]) => {
      for (const k of keys) {
        const e = batch.find(([bk]) => bk === k)?.[1];
        // Only drop the entry if it was not re-queued while this push was in flight.
        if (e && this.outbox.get(k)?.seq === e.seq) this.outbox.delete(k);
        this.rejected.delete(k);
      }
    };
    const byId = {
      places: new Map(S.places.map((d) => [d.id, d])),
      visits: new Map(S.visits.map((d) => [d.id, d])),
      trips: new Map(S.trips.map((d) => [d.id, d])),
      exps: new Map(S.exps.map((d) => [d.id, d])),
    };
    const ups: Record<DocKind, [string, PlaceRow | VisitRow | TripRow | ExpRow][]> = { places: [], visits: [], trips: [], exps: [] };
    const dels: Record<DocKind, [string, string][]> = { places: [], visits: [], trips: [], exps: [] };
    const mcUp: [string, CountryMarkRow][] = [];
    const mrUp: [string, RegionMarkRow][] = [];
    const mcDel: [string, string][] = [];
    const mrDel: [string, string][] = [];
    let cfgKey: string | null = null;
    const stale: string[] = [];

    for (const [k, { op, at }] of batch) {
      if (op.t === 'cfg') cfgKey = k;
      else if (op.t === 'mc') op.v ? mcUp.push([k, countryMarkRow(op.k, op.v, this.userId, at)]) : mcDel.push([k, op.k]);
      else if (op.t === 'mr') op.v ? mrUp.push([k, regionMarkRow(op.k, op.v, this.userId, at)]) : mrDel.push([k, op.k]);
      else if (op.del) dels[op.kind].push([k, op.id]);
      else {
        const d = byId[op.kind].get(op.id);
        if (!d) stale.push(k); // removed since: nothing to write
        else if (op.kind === 'places') ups.places.push([k, placeToRow(d as AppState['places'][number], this.userId)]);
        else if (op.kind === 'trips') ups.trips.push([k, tripToRow(d as AppState['trips'][number], this.userId)]);
        else if (op.kind === 'visits') ups.visits.push([k, visitToRow(d as AppState['visits'][number], this.userId)]);
        else ups.exps.push([k, expToRow(d as AppState['exps'][number], this.userId)]);
      }
    }
    done(stale);

    try {
      if (cfgKey) {
        await this.write([[cfgKey, settingsToRow(S.cfg, this.userId)]], TABLE.settings, 'user_id');
        done([cfgKey]);
      }
      // Parents before children (experiences reference places), children deleted first.
      done(await this.write(ups.places, TABLE.places, 'id'));
      done(await this.write(ups.trips, TABLE.trips, 'id'));
      done(await this.write(ups.visits, TABLE.visits, 'id'));
      done(await this.write(ups.exps, TABLE.exps, 'id'));
      done(await this.write(mcUp, TABLE.countryMarks, 'user_id,country_code', 'country_code'));
      done(await this.write(mrUp, TABLE.regionMarks, 'user_id,region_key', 'region_key'));
      done(await this.remove(dels.exps, TABLE.exps, 'id'));
      done(await this.remove(dels.visits, TABLE.visits, 'id'));
      done(await this.remove(dels.trips, TABLE.trips, 'id'));
      done(await this.remove(dels.places, TABLE.places, 'id'));
      done(await this.remove(mcDel, TABLE.countryMarks, 'country_code'));
      done(await this.remove(mrDel, TABLE.regionMarks, 'region_key'));
      this.syncError = null;
      this.setMode('cloud', false);
      clearTimeout(this.retryTimer);
      if (this.rejected.size) {
        // Refused rows stay queued: try again later (maybe a permission gets fixed meanwhile).
        this.retryTimer = setTimeout(() => void this.push(), this.retryDelay);
        this.retryDelay = Math.min(this.retryDelay * 2, 60000);
      } else this.retryDelay = 5000;
    } catch (e) {
      this.fail(e);
    }
  }

  /**
   * Upsert rows. Returns the keys that are finished (written, or rejected for good).
   * A row the server skipped (older than what it has: last write wins) comes back missing from
   * the result, so the next refresh brings the newer server version in.
   */
  private async write<R extends object>(items: [string, R][], table: string, onConflict: string, idCol = onConflict): Promise<string[]> {
    const finished: string[] = [];
    for (const part of chunks(items)) {
      // Normal edits never send legacy_id, so the id an import matched on is kept.
      const payload = part.map(([, r]) => stripLegacy(r));
      const { data, error } = await this.db.from(table).upsert(payload, { onConflict }).select(idCol);
      if (!error) {
        if ((data || []).length < part.length) this.needRefresh = true;
        finished.push(...part.map(([k]) => k));
        continue;
      }
      if (retryable(error)) throw new NetworkError(error.message);
      if (denied(error)) throw new SyncError(table + ': ' + error.message + ' (' + error.code + ')');
      // One bad row should not block the rest: retry one by one. A row the server refuses stays
      // queued (shown as a sync problem) instead of being dropped.
      for (const [k, r] of part) {
        const one = await this.db.from(table).upsert(stripLegacy(r), { onConflict });
        if (one.error && retryable(one.error)) throw new NetworkError(one.error.message);
        if (one.error && denied(one.error)) throw new SyncError(table + ': ' + one.error.message + ' (' + one.error.code + ')');
        if (one.error) {
          console.error('Wayfarer: server refused a change (kept queued)', table, one.error, r);
          this.rejected.set(k, table + ': ' + one.error.message + (one.error.code ? ' (' + one.error.code + ')' : ''));
          continue;
        }
        finished.push(k);
      }
    }
    return finished;
  }

  private async remove(items: [string, string][], table: string, col: string): Promise<string[]> {
    const finished: string[] = [];
    for (const part of chunks(items, 100)) {
      let q = this.db.from(table).delete().in(col, part.map(([, v]) => v));
      if (col !== 'id') q = q.eq('user_id', this.userId);
      const { error } = await q;
      if (error && retryable(error)) throw new NetworkError(error.message);
      if (error && denied(error)) throw new SyncError(table + ': ' + error.message + ' (' + error.code + ')');
      if (error) {
        console.error('Wayfarer: server refused a delete (kept queued)', table, error);
        for (const [k] of part) this.rejected.set(k, table + ' delete: ' + error.message);
        continue;
      }
      finished.push(...part.map(([k]) => k));
    }
    return finished;
  }

  // ---- import -----------------------------------------------------------------------------------

  async importBackup(b: Backup, replace: boolean): Promise<ImportResult> {
    await this.pushNow();
    if (this.outbox.size) throw new Error('You have changes that are not synced yet. Try again when you are online.');

    const index = async (table: string): Promise<IdIndex> =>
      new Map((await this.selectAll<{ id: string; legacy_id: string | null }>(table, 'id,legacy_id')).map((r) => [r.id, r.legacy_id]));
    const existing: Existing = {
      places: await index(TABLE.places),
      visits: await index(TABLE.visits),
      trips: await index(TABLE.trips),
      exps: await index(TABLE.exps),
    };
    const rows = mapBackup(b, existing, { userId: this.userId, replace, newId });

    const up = async (table: string, items: object[], onConflict: string) => {
      for (const part of chunks(items)) {
        const { error } = await this.db.from(table).upsert(part, { onConflict });
        if (error) throw new Error(error.message);
      }
    };
    // Write first, delete after: a failure halfway never leaves you with less than you had.
    if (rows.settings) await up(TABLE.settings, [rows.settings], 'user_id');
    await up(TABLE.places, rows.places, 'id');
    await up(TABLE.trips, rows.trips, 'id');
    await up(TABLE.visits, rows.visits, 'id');
    await up(TABLE.exps, rows.exps, 'id');
    await up(TABLE.countryMarks, rows.countryMarks, 'user_id,country_code');
    await up(TABLE.regionMarks, rows.regionMarks, 'user_id,region_key');

    if (replace) {
      const del = async (table: string, col: string, vals: string[]) => {
        for (const part of chunks(vals, 100)) {
          const { error } = await this.db.from(table).delete().eq('user_id', this.userId).in(col, part);
          if (error) throw new Error(error.message);
        }
      };
      const keep = (rs: { id: string }[]) => new Set(rs.map((r) => r.id));
      const gone = (idx: IdIndex, k: Set<string>) => [...idx.keys()].filter((id) => !k.has(id));
      await del(TABLE.exps, 'id', gone(existing.exps, keep(rows.exps)));
      await del(TABLE.visits, 'id', gone(existing.visits, keep(rows.visits)));
      await del(TABLE.trips, 'id', gone(existing.trips, keep(rows.trips)));
      await del(TABLE.places, 'id', gone(existing.places, keep(rows.places)));
      const mcKeep = new Set(rows.countryMarks.map((r) => r.country_code));
      const mrKeep = new Set(rows.regionMarks.map((r) => r.region_key));
      const mc = await this.selectAll<{ country_code: string }>(TABLE.countryMarks, 'country_code', 'country_code');
      const mr = await this.selectAll<{ region_key: string }>(TABLE.regionMarks, 'region_key', 'region_key');
      await del(TABLE.countryMarks, 'country_code', mc.map((r) => r.country_code).filter((k) => !mcKeep.has(k)));
      await del(TABLE.regionMarks, 'region_key', mr.map((r) => r.region_key).filter((k) => !mrKeep.has(k)));
    }

    await this.refresh();
    return {
      places: rows.places.length,
      visits: rows.visits.length,
      trips: rows.trips.length,
      exps: rows.exps.length,
      created: rows.created.places + rows.created.visits + rows.created.trips + rows.created.exps,
    };
  }

  // ---- helpers ----------------------------------------------------------------------------------

  private fail(e: unknown) {
    const msg = (e as Error)?.message || String(e);
    const offline = e instanceof NetworkError || (typeof navigator !== 'undefined' && navigator.onLine === false);
    this.syncError = offline ? null : msg;
    if (offline) this.setMode('offline', false);
    console.error('Wayfarer sync:', e);
    if (!offline) this.syncError = (e as Error)?.stack && !(e instanceof NetworkError) && !(e instanceof SyncError) ? (e as Error).stack! : msg;
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(async () => {
      await this.push();
      if (this.mode === 'offline') await this.refresh();
    }, this.retryDelay);
    this.retryDelay = Math.min(this.retryDelay * 2, 60000);
  }

  private setMode(m: StoreMode, emit = true) {
    this.mode = m;
    if (emit) this.emitStatus();
  }

  private emitStatus() {
    this.statusSubs.forEach((f) => f());
  }

  private persistOutbox() {
    try {
      localStorage.setItem(this.outboxKey, JSON.stringify([...this.outbox.entries()]));
    } catch {
      /* quota: the queue stays in memory */
    }
  }

  private saveCache(now = false) {
    clearTimeout(this.cacheTimer);
    const save = () => {
      this.persistOutbox();
      try {
        localStorage.setItem(this.cacheKey, JSON.stringify(this.getState()));
      } catch {
        /* quota: fine, the server has it */
      }
    };
    if (now) save();
    else this.cacheTimer = setTimeout(save, 300);
  }
}
