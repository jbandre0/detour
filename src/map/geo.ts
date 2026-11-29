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

/** Region (admin-1) of country `c` that contains the point, if any. */
export function regionFor(lon: number, lat: number, c: string): GFeature | null {
  const list = Geo.a1ByC.get(c) || [];
  const pt: [number, number] = [lon, lat];
  for (const f of list) {
    const b = f._geo!;
    if (lon < b[0][0] || lon > b[1][0] || lat < b[0][1] || lat > b[1][1]) continue;
    if (d3.geoContains(f, pt)) return f;
  }
  return null;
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
