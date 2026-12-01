import { describe, expect, it } from 'vitest';
import { parseCoords } from '../src/utils/coords';

describe('parseCoords: Google degrees-minutes-seconds', () => {
  it("reads the format Google gives: 33°31′20″N, 5°06′42″W", () => {
    expect(parseCoords('33°31′20″N, 5°06′42″W')).toEqual({ lat: 33.52222, lon: -5.11167 });
  });
  it('accepts plain quotes and no comma', () => {
    expect(parseCoords(`33°31'20"N 5°06'42"W`)).toEqual({ lat: 33.52222, lon: -5.11167 });
    expect(parseCoords('33° 31′ 20″ N   5° 06′ 42″ W')).toEqual({ lat: 33.52222, lon: -5.11167 });
  });
  it('accepts decimal seconds and the Google "20.5″" style', () => {
    expect(parseCoords('48°51′23.8″N, 2°21′7.9″E')).toEqual({ lat: 48.85661, lon: 2.35219 });
  });
  it('handles all four hemispheres', () => {
    expect(parseCoords('33°52′04″S, 151°12′36″E')).toEqual({ lat: -33.86778, lon: 151.21 });
    expect(parseCoords('40°42′46″N, 74°00′22″W')).toEqual({ lat: 40.71278, lon: -74.00611 });
    expect(parseCoords('34°36′12″S, 58°22′54″W')).toEqual({ lat: -34.60333, lon: -58.38167 });
  });
  it('reads degrees and decimal minutes, and whole degrees', () => {
    expect(parseCoords('33°31.333′N, 5°06.7′W')).toEqual({ lat: 33.52222, lon: -5.11167 });
    expect(parseCoords('33°N, 5°W')).toEqual({ lat: 33, lon: -5 });
  });
  it('lets hemisphere letters set the order (longitude first is fine)', () => {
    expect(parseCoords('5°06′42″W, 33°31′20″N')).toEqual({ lat: 33.52222, lon: -5.11167 });
    expect(parseCoords('N 33°31′20″, W 5°06′42″')).toEqual({ lat: 33.52222, lon: -5.11167 });
  });
});

describe('parseCoords: decimal degrees', () => {
  it('reads what a right-click on the map copies', () => {
    expect(parseCoords('33.5222, -5.1117')).toEqual({ lat: 33.5222, lon: -5.1117 });
    expect(parseCoords('33.5222 -5.1117')).toEqual({ lat: 33.5222, lon: -5.1117 });
    expect(parseCoords('  -33.8688,151.2093\n')).toEqual({ lat: -33.8688, lon: 151.2093 });
  });
  it('reads decimals with letters and degree signs', () => {
    expect(parseCoords('33.5222°N, 5.1117°W')).toEqual({ lat: 33.5222, lon: -5.1117 });
    expect(parseCoords('5.1117°W 33.5222°N')).toEqual({ lat: 33.5222, lon: -5.1117 });
  });
  it('takes the first number as the latitude when there are no letters', () => {
    expect(parseCoords('-5.1117, 33.5222')).toEqual({ lat: -5.1117, lon: 33.5222 });
  });
  it('rounds to about a metre', () => {
    expect(parseCoords('33.123456789, -5.987654321')).toEqual({ lat: 33.12346, lon: -5.98765 });
  });
});

describe('parseCoords: rejects what it cannot trust', () => {
  it('rejects nothing, text and a single number', () => {
    for (const bad of ['', '   ', null, undefined, 'Marrakesh', 'abc, def', '33.5222', '33°31′20″N']) expect(parseCoords(bad as string)).toBeNull();
  });
  it('rejects out-of-range values', () => {
    expect(parseCoords('91, 10')).toBeNull();
    expect(parseCoords('10, 181')).toBeNull();
    expect(parseCoords('95°N, 10°E')).toBeNull();
    expect(parseCoords('10°N, 190°E')).toBeNull();
  });
  it('rejects minutes or seconds of 60 or more', () => {
    expect(parseCoords('33°60′00″N, 5°00′00″W')).toBeNull();
    expect(parseCoords('33°10′60″N, 5°00′00″W')).toBeNull();
  });
  it('rejects two latitudes, two longitudes and one lonely letter', () => {
    expect(parseCoords('33°N, 5°S')).toBeNull();
    expect(parseCoords('33°E, 5°W')).toBeNull();
    expect(parseCoords('33°N, 5')).toBeNull();
  });
  it('rejects a sign that contradicts the letter, and stray text', () => {
    expect(parseCoords('-33°S, 5°W')).toBeNull();
    expect(parseCoords('33.5, -5.1 Morocco')).toBeNull();
    expect(parseCoords('33.5, -5.1, 120')).toBeNull();
  });
  it('does not mistake a date or a phone number for coordinates', () => {
    expect(parseCoords('2026-07-10')).toBeNull();
    expect(parseCoords('+46 70 123 45 67')).toBeNull();
  });
});
