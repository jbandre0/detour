import * as d3 from 'd3';
import * as topojson from 'topojson-client';
import type { Feature, Geometry, MultiLineString } from 'geojson';
import { colorGraph, hash, TINTS } from './chart';
import type { GeometryCollection, Topology } from 'topojson-specification';

/** Feature props from public/data. See CLAUDE.md. */
export interface GeoProps {
  /** name */
  n: string;
  /** ADM0_A3 */
  c: string;
  /** continent (countries) */
  ct?: string;
  /** 1 if sovereign (countries) */
  s?: number;
  /** region key (regions) */
  k?: string;
}

type Bounds = [[number, number], [number, number]];

/** Feature plus the caches the map builds on it. */
export type GFeature = Feature<Geometry, GeoProps> & {
  /** lon/lat bounds, for point-in-region tests */
  _geo?: Bounds;
  /** largest polygon, for label placement */
  _main?: GFeature;
  /** projected path, rebuilt on resize */
  _p?: Path2D;
  /** projected bounds of the whole feature / of its main polygon */
  _b?: Bounds;
  _bm?: Bounds;
  /** projected centroid of the main polygon */
  _c?: [number, number];
  /** country label: projected anchor, angle, length along the long axis, aspect (rebuilt on resize) */
  _lab?: { x: number; y: number; angle: number; major: number; width: number; aspect: number; height?: number };
};

/** Per country (ADM0_A3), from public/data/atlas.json (scripts/build-atlas.mjs). */
export interface AtlasEntry {
  /** flag file: public/flags/<f>.png */
  f?: string;
  /** capital [name, lon, lat] */
  cap?: [string, number, number];
  /** Natural Earth label point [lon, lat] */
  lab?: [number, number];
}

/** [name, ADM0_A3, admin1Name, lon, lat, pop] */
export type City = [string, string, string, number, number, number];

export const Geo = {
  a0: [] as GFeature[],
  a1: [] as GFeature[],
  a0ByC: new Map<string, GFeature>(),
  a1ByC: new Map<string, GFeature[]>(),
  a1ByK: new Map<string, GFeature>(),
  cname: new Map<string, string>(),
  cities: [] as City[],
  ready: false,
  /** count of sovereign countries */
  sov: 0,
  atlas: {} as Record<string, AtlasEntry>,
  /** Atlas colour (index into TINTS) per country; neighbours always differ. */
  tint: new Map<string, number>(),
  /** Lines for inking, so shared borders are drawn once: coastlines, country borders, region borders. */
  coast: null as MultiLineString | null,
  borders: null as MultiLineString | null,
  inner: null as MultiLineString | null,
};

/** Country name from ADM0_A3, falling back to the code. */
export const cn = (c: string | undefined) => (c && Geo.cname.get(c)) || c || '';

export function mainPoly(f: GFeature): GFeature {
  const g = f.geometry;
  if (g.type === 'Polygon') return f;
  if (g.type !== 'MultiPolygon') return f;
  let best: number[][][] | null = null;
  let ba = -1;
  g.coordinates.forEach((c) => {
    const a = d3.geoArea({ type: 'Polygon', coordinates: c });
    if (a > ba) {
      ba = a;
      best = c;
    }
  });
  return { type: 'Feature', properties: f.properties, geometry: { type: 'Polygon', coordinates: best! } };
}

/** Is the point inside a d3.geoBounds box? A box that crosses the antimeridian has west > east (Russia, Fiji...). */
const inBounds = (b: Bounds, lon: number, lat: number) =>
  lat >= b[0][1] && lat <= b[1][1] && (b[0][0] <= b[1][0] ? lon >= b[0][0] && lon <= b[1][0] : lon >= b[0][0] || lon <= b[1][0]);

/** Region (admin-1) of country `c` that contains the point, if any. */
export function regionFor(lon: number, lat: number, c: string): GFeature | null {
  const list = Geo.a1ByC.get(c) || [];
  const pt: [number, number] = [lon, lat];
  for (const f of list) {
    if (!inBounds(f._geo!, lon, lat)) continue;
    if (d3.geoContains(f, pt)) return f;
  }
  return null;
}

/**
 * The country (ADM0_A3) and region key a point is in, or null if it is nowhere (open sea).
 * The borders are simplified, so a spot on a coast or a lagoon can fall just outside a polygon. Then:
 * probe a ring of points around it (about 2, 4 and 11 km), then the nearest city (within 60 km). A region that
 * is still unknown comes from the nearest city of the same country within 25 km.
 */
export function locate(lon: number, lat: number): { country: string; regionKey: string } | null {
  const countryAt = (lo: number, la: number): string => {
    const wrapped = ((((lo + 180) % 360) + 360) % 360) - 180;
    for (const f of Geo.a0) if (inBounds(f._geo!, wrapped, la) && d3.geoContains(f, [wrapped, la])) return f.properties.c;
    return '';
  };
  const nearest = (maxKm: number, country?: string): City | undefined => {
    let best = maxKm / 6371; // radians on a unit sphere
    let found: City | undefined;
    for (const c of Geo.cities) {
      if (country && c[1] !== country) continue;
      const d = d3.geoDistance([lon, lat], [c[3], c[4]]);
      if (d < best) {
        best = d;
        found = c;
      }
    }
    return found;
  };
  let at: [number, number] = [lon, lat]; // where we found land
  let country = countryAt(lon, lat);
  for (const r of country ? [] : [0.015, 0.04, 0.1]) {
    for (let k = 0; k < 8 && !country; k++) {
      const a = (k * Math.PI) / 4;
      const lo = lon + (r * Math.cos(a)) / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
      const la = lat + r * Math.sin(a);
      country = countryAt(lo, la);
      if (country) at = [lo, la];
    }
    if (country) break;
  }
  let near: City | undefined;
  if (!country) {
    near = nearest(60);
    if (!near) return null;
    country = near[1];
  }
  let f = regionFor(at[0], at[1], country);
  if (!f) {
    near = near && near[1] === country ? near : nearest(25, country);
    if (near) f = regionFor(near[3], near[4], country) || (Geo.a1ByC.get(country) || []).find((x) => x.properties.n === near!![2]) || null;
  }
  return { country, regionKey: f ? f.properties.k! : '' };
}

/** Load countries, regions and cities from public/data. */
export async function loadGeo() {
  const base = import.meta.env.BASE_URL;
  const get = <T>(f: string): Promise<T> =>
    fetch(base + 'data/' + f).then((r) => {
      if (!r.ok) throw new Error(f + ' ' + r.status);
      return r.json();
    });
  const [t0, t1, cities, atlas] = await Promise.all([
    get<Topology>('a0.topo.json'),
    get<Topology>('a1.topo.json'),
    get<City[]>('cities.json'),
    get<Record<string, AtlasEntry>>('atlas.json').catch(() => ({})),
  ]);
  Geo.atlas = atlas;
  const o0 = t0.objects[Object.keys(t0.objects)[0]] as GeometryCollection;
  const o1 = t1.objects[Object.keys(t1.objects)[0]] as GeometryCollection;
  Geo.coast = topojson.mesh(t0, o0 as never, (a, b) => a === b);
  Geo.borders = topojson.mesh(t0, o0 as never, (a, b) => a !== b);
  Geo.inner = topojson.mesh(t1, o1 as never, (a, b) => a !== b);
  // Atlas colours: neighbours (shared arcs) never share a tint.
  const nb = topojson.neighbors(o0.geometries as never);
  const codesByIdx = o0.geometries.map((g) => ((g as { properties?: GeoProps }).properties?.c ?? ''));
  const col = colorGraph(nb, TINTS.length, (i) => hash(codesByIdx[i]));
  codesByIdx.forEach((c, i) => {
    if (c && !Geo.tint.has(c)) Geo.tint.set(c, col[i]);
  });
  const feats = (t: Topology) =>
    (topojson.feature(t, t.objects[Object.keys(t.objects)[0]]) as unknown as { features: GFeature[] }).features;
  // Natural Earth has features with null geometry and null names: filter / default them.
  // Antarctica is included: it is not sovereign (s = 0), so it never counts toward the 204.
  Geo.a0 = feats(t0).filter((f) => f.geometry);
  Geo.a1 = feats(t1).filter((f) => f.geometry);
  Geo.cities = cities;
  Geo.a0.concat(Geo.a1).forEach((f) => {
    if (!f.properties.n) f.properties.n = f.properties.k || 'Unnamed';
  });
  Geo.a0.forEach((f) => {
    Geo.a0ByC.set(f.properties.c, f);
    Geo.cname.set(f.properties.c, f.properties.n);
    if (f.properties.s) Geo.sov++;
  });
  Geo.a1.forEach((f) => {
    const c = f.properties.c;
    if (!Geo.a1ByC.has(c)) Geo.a1ByC.set(c, []);
    Geo.a1ByC.get(c)!.push(f);
    if (!Geo.a1ByK.has(f.properties.k!)) Geo.a1ByK.set(f.properties.k!, f);
  });
  // d3 treats the wrong ring winding as "everything except this shape" (area > a hemisphere).
  // Such a feature would cover the whole map in hit-tests and fills, so flip its rings back.
  Geo.a0.concat(Geo.a1).forEach((f) => {
    if (d3.geoArea(f) <= 2 * Math.PI) return;
    const g = f.geometry;
    if (g.type === 'Polygon') g.coordinates = g.coordinates.map((r) => r.slice().reverse());
    else if (g.type === 'MultiPolygon') g.coordinates = g.coordinates.map((p) => p.map((r) => r.slice().reverse()));
  });
  Geo.a0.concat(Geo.a1).forEach((f) => {
    f._geo = d3.geoBounds(f);
    f._main = mainPoly(f);
  });
  Geo.ready = true;
}
