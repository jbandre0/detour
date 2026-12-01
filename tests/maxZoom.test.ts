import { describe, expect, it } from 'vitest';
import { MAX_ZOOM, maxZoom } from '../src/map/chart';

describe('maxZoom', () => {
  it('is MAX_ZOOM at the reference desktop width and never below it', () => {
    expect(maxZoom(138)).toBe(MAX_ZOOM);
    expect(maxZoom(300)).toBe(MAX_ZOOM);
    expect(maxZoom(1000)).toBe(MAX_ZOOM);
  });
  it('goes deeper on narrower charts (phones), in proportion', () => {
    expect(maxZoom(69)).toBe(1600);
    expect(maxZoom(110)).toBe(1004);
  });
  it('is capped at 2000 and survives bad input', () => {
    expect(maxZoom(43.5)).toBe(2000);
    expect(maxZoom(5)).toBe(2000);
    expect(maxZoom(0)).toBe(2000);
    expect(maxZoom(-3)).toBe(2000);
  });
});
