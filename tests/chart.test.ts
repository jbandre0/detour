import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as topojson from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import { colorGraph, degLabel, fitChart, hash, LAT_N, LAT_S, mercY, principalAxis } from '../src/map/chart';

describe('chart projection', () => {
  it('fits 360° by 84°N..72°S into the box, centred', () => {
    const box = { x: 10, y: 20, w: 1000, h: 600 };
    const f = fitChart(box);
    const w = f.neat.x1 - f.neat.x0;
    const h = f.neat.y1 - f.neat.y0;
    expect(w <= box.w + 1e-6 && h <= box.h + 1e-6).toBe(true);
    expect(Math.abs(w - box.w) < 1e-6 || Math.abs(h - box.h) < 1e-6).toBe(true); // touches one side
    expect((f.neat.x0 + f.neat.x1) / 2).toBeCloseTo(510);
    expect((f.neat.y0 + f.neat.y1) / 2).toBeCloseTo(320);
    // d3.geoMercator: y = ty - k * mercY(lat)
    expect(f.translate[1] - f.scale * mercY(LAT_N)).toBeCloseTo(f.neat.y0);
    expect(f.translate[1] - f.scale * mercY(LAT_S)).toBeCloseTo(f.neat.y1);
  });
  it('degree labels', () => {
    expect(degLabel(-30, 'lon')).toBe('30°W');
    expect(degLabel(0, 'lat')).toBe('0°');
    expect(degLabel(45, 'lat')).toBe('45°N');
  });
});

describe('atlas colouring', () => {
  it('never gives neighbouring countries the same colour (real map data)', () => {
    const t = JSON.parse(readFileSync(new URL('../public/data/a0.topo.json', import.meta.url), 'utf8')) as Topology;
    const obj = t.objects[Object.keys(t.objects)[0]] as GeometryCollection;
    const nb = topojson.neighbors(obj.geometries as never);
    const col = colorGraph(nb, 6, (i) => hash(String(i)));
    let clashes = 0;
    nb.forEach((list, i) => list.forEach((j) => { if (col[i] === col[j]) clashes++; }));
    expect(clashes).toBe(0);
    // balanced: no colour used for more than 30% of countries
    const counts = new Array(6).fill(0);
    col.forEach((c) => counts[c]++);
    expect(Math.max(...counts) / col.length).toBeLessThan(0.3);
  });
  it('is deterministic', () => {
    const nb = [[1, 2], [0, 2], [0, 1], []];
    expect(colorGraph(nb, 6, (i) => i)).toEqual(colorGraph(nb, 6, (i) => i));
  });
});

describe('label axis', () => {
  it('finds the long axis of a tall thin shape', () => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 20; i++) pts.push([0, i * 10], [3, i * 10]);
    const a = principalAxis(pts);
    expect(Math.abs(Math.abs(a.angle) - Math.PI / 2)).toBeLessThan(0.01);
    expect(a.aspect).toBeGreaterThan(20);
  });
});
