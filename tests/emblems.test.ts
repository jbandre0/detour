import { describe, expect, it } from 'vitest';
import { baseSize, DOT_SIZE, layoutEmblems, MIN_SIZE, nearestDistances } from '../src/map/emblems';

describe('baseSize', () => {
  it('grows with zoom, within limits', () => {
    expect(baseSize(1)).toBe(28);
    expect(baseSize(0.2)).toBe(28);
    expect(baseSize(8)).toBeCloseTo(46);
    expect(baseSize(1e9)).toBe(72);
  });
});

describe('nearestDistances', () => {
  it('finds each point\'s nearest neighbour', () => {
    expect(nearestDistances([[0, 0], [3, 4], [103, 4]])).toEqual([5, 5, 100]);
    expect(nearestDistances([[0, 0]])).toEqual([Infinity]);
  });
});

describe('layoutEmblems', () => {
  it('draws a lone park at the base size', () => {
    const [a] = layoutEmblems([{ id: 'a', x: 50, y: 50, nn: Infinity }], 8);
    expect(a).toMatchObject({ dot: false, size: baseSize(8) });
  });
  it('shrinks a crowded emblem to fit its nearest neighbour', () => {
    const out = layoutEmblems([{ id: 'a', x: 0, y: 0, nn: 30 }, { id: 'b', x: 30, y: 0, nn: 30 }], 8);
    expect(out.every((o) => !o.dot)).toBe(true);
    expect(out[0].size).toBeCloseTo(27.6);
    // the two boxes do not overlap
    expect(Math.abs(out[0].x - out[1].x)).toBeGreaterThanOrEqual((out[0].size + out[1].size) / 2 - 1e-9);
  });
  it('turns a very crowded park into a dot, never hides it', () => {
    const out = layoutEmblems([{ id: 'a', x: 0, y: 0, nn: 10 }, { id: 'b', x: 10, y: 0, nn: 10 }], 8);
    expect(out).toHaveLength(2);
    expect(out.every((o) => o.dot && o.size === DOT_SIZE)).toBe(true);
    expect(MIN_SIZE).toBeGreaterThan(DOT_SIZE);
  });
  it('falls back to a dot when squeezed emblems still collide (a third neighbour)', () => {
    const out = layoutEmblems([{ id: 'a', x: 0, y: 0, nn: 40 }, { id: 'b', x: 40, y: 0, nn: 40 }, { id: 'c', x: 20, y: 8, nn: 21 }], 8);
    expect(out).toHaveLength(3);
    expect(out[2].dot).toBe(true);
  });
  it('keeps priority order: the first listed keeps its emblem in a clash', () => {
    const out = layoutEmblems([{ id: 'first', x: 0, y: 0, nn: 40 }, { id: 'second', x: 25, y: 0, nn: 40 }], 8);
    expect(out[0].dot).toBe(false);
    expect(out[1].dot).toBe(true);
  });
});
