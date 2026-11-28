import * as d3 from 'd3';
import { VIEW_TIERS } from '../constants';
import type { Status } from '../types';
import type { GFeature } from './geo';

export type ViewMode = 'regions' | 'countries';

export interface Selection {
  /** selected country feature */
  c: GFeature | null;
  /** selected region feature */
  r: GFeature | null;
  /** clicked lon/lat */
  pt: [number, number] | null;
}

export interface Colors {
  ocean: string;
  land: string;
  partial: string;
  border: string;
  want: string;
  wantline: string;
  accent: string;
  ink: string;
  muted: string;
  panel: string;
  /** indexed by rank 1..4 */
  tier: (string | null)[];
}

/** Mutable map state shared by the map modules. */
export const M = {
  W: 0,
  H: 0,
  dpr: 1,
  t: d3.zoomIdentity as d3.ZoomTransform,
  proj: null as d3.GeoProjection | null,
  sel: { c: null, r: null, pt: null } as Selection,
  hover: null as GFeature | null,
  raf: 0,
  mv: 0,
  rt: undefined as ReturnType<typeof setTimeout> | undefined,
  view: { mode: 'regions' as ViewMode, tiers: new Set<Status>(VIEW_TIERS) },
  C: {} as Colors,
  zoom: null as d3.ZoomBehavior<HTMLCanvasElement, unknown> | null,
  ctx: null as CanvasRenderingContext2D | null,
};

export const clearSel = () => {
  M.sel = { c: null, r: null, pt: null };
};
