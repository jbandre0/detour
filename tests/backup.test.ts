import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyBackup, exportData, parseBackup } from '../src/state/backup';
import { fixS, S } from '../src/state/state';
import type { Backup } from '../src/types';

const real = readFileSync(new URL('./fixtures/sample-backup.json', import.meta.url), 'utf8');

function reset() {
  S.places = [];
  S.visits = [];
  S.exps = [];
  S.trips = [];
  S.marks = { id: 'marks', type: 'marks', countries: {}, regions: {} };
  fixS();
}

describe('backup', () => {
  beforeEach(reset);

  it('rejects bad files', () => {
    expect(parseBackup('not json')).toEqual({ error: 'That file is not valid JSON' });
    expect(parseBackup('{"x":1}')).toEqual({ error: 'Not a Wayfarer backup' });
  });

  it('imports a legacy-format backup (replace)', () => {
    const p = parseBackup(real);
    if ('error' in p) throw new Error(p.error);
    applyBackup(p.backup, true);
    expect(S.places).toHaveLength(3);
    expect(S.marks.countries.SWE).toBe('live');
    expect(S.places.every((x) => x.type === 'place')).toBe(true);
  });

  it('round-trips: export then import gives the same data', () => {
    const p = parseBackup(real);
    if ('error' in p) throw new Error(p.error);
    applyBackup(p.backup, true);
    const out = JSON.parse(exportData()) as Backup & { app: string; version: number };
    expect(out.app).toBe('detour');
    expect(out.version).toBe(2);
    expect(out.visits!.length).toBeGreaterThan(0); // v1 places became visits
    // _t is a write timestamp the Store stamps on every put, so it is not part of the data.
    const snap = () => {
      const strip = <T extends { _t?: number }>({ _t, ...x }: T) => x;
      return JSON.stringify({ p: S.places.map(strip), v: S.visits.map(strip), m: strip(S.marks), c: strip(S.cfg) });
    };
    const before = snap();
    reset();
    applyBackup(out, true);
    expect(snap()).toBe(before);
  });

  it('merge keeps existing items and overlays by id', () => {
    const p = parseBackup(real);
    if ('error' in p) throw new Error(p.error);
    applyBackup(p.backup, true);
    const n = S.places.length;
    S.marks.countries.NOR = 'day';
    applyBackup(p.backup, false);
    expect(S.places).toHaveLength(n); // same ids, no duplicates
    expect(S.marks.countries.NOR).toBe('day'); // merge does not drop existing marks
  });
});
