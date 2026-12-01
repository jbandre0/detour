import * as d3 from 'd3';
import { html, render } from 'lit-html';
import { TIERS } from '../constants';
import { D } from '../state/state';
import { cn, Geo, type GFeature } from './geo';
import { maxZoom } from './chart';
import { M, clearSel } from './mapState';
import { $ } from '../utils/dom';
import { draw, sched } from './render';
import { panel } from './panel';
import { parkAt, parkHooks, parkInfo } from './parkLayer';

export interface Hit {
  reg?: GFeature | null;
  cty?: GFeature | null;
  ll?: [number, number];
}

/** Hit-testing uses isPointInPath with an identity transform and inverted coords, bbox-culled first. */
export function hit(px: number, py: number): Hit {
  if (!M.proj) return {};
  const [bx, by] = M.t.invert([px, py]);
  const ctx = M.ctx!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  let reg: GFeature | null = null;
  let cty: GFeature | null = null;
  const inb = (f: GFeature) => {
    const b = f._b!;
    return bx >= b[0][0] && bx <= b[1][0] && by >= b[0][1] && by <= b[1][1];
  };
  for (const f of Geo.a0) {
    if (inb(f) && ctx.isPointInPath(f._p!, bx, by)) {
      cty = f;
      break;
    }
  }
  if (M.t.k >= 2.2) {
    for (const f of Geo.a1) {
      if (inb(f) && ctx.isPointInPath(f._p!, bx, by)) {
        reg = f;
        break;
      }
    }
  }
  if (reg && !cty) cty = Geo.a0ByC.get(reg.properties.c) || null;
  if (!cty && !reg) {
    /* tiny countries: nearest region */
    if (M.t.k < 2.2) {
      for (const f of Geo.a1) {
        if (inb(f) && ctx.isPointInPath(f._p!, bx, by)) {
          reg = f;
          cty = Geo.a0ByC.get(f.properties.c) || null;
          break;
        }
      }
    }
  }
  const ll = M.proj.invert!([bx, by]) as [number, number];
  return { reg, cty, ll };
}

export function move(px: number, py: number) {
  if (M.mv) return;
  M.mv = requestAnimationFrame(() => {
    M.mv = 0;
    const tip = $('#tip');
    const pc = M.view.parks ? parkAt(px, py) : null;
    const pi = pc ? parkInfo(pc) : null;
    if (pi) {
      M.hover = null;
      render(html`${pi.name} National Park<i>${pi.states} · ${pi.been ? 'Been' : pi.added ? 'On your list' : 'Not yet'}</i>`, tip);
      tip.classList.add('on');
      tip.style.left = Math.min(px + 16, M.W - 220) + 'px';
      tip.style.top = py + 16 + 'px';
      return;
    }
    const h = hit(px, py);
    const f = h.reg || h.cty;
    if (f !== M.hover) {
      M.hover = f || null;
      sched();
    }
    if (f) {
      const c = h.reg ? h.reg.properties.c : f.properties.c;
      const st = D.cty[c];
      const sub = h.reg ? cn(c) : st && st.rank ? 'Visited · ' + TIERS[st.rank - 1].label : st && st.want ? 'On your wishlist' : 'Not yet visited';
      render(html`${h.reg ? h.reg.properties.n : f.properties.n}<i>${sub}</i>`, tip);
      tip.classList.add('on');
      tip.style.left = Math.min(px + 16, M.W - 220) + 'px';
      tip.style.top = py + 16 + 'px';
    } else tip.classList.remove('on');
  });
}

export function click(px: number, py: number) {
  const pc = M.view.parks ? parkAt(px, py) : null;
  if (pc) {
    parkHooks.pick(pc);
    return;
  }
  const h = hit(px, py);
  if (!h.cty && !h.reg) {
    clearSel();
    $('#panel').classList.remove('on');
    draw();
    return;
  }
  M.sel = { c: h.cty || null, r: h.reg || null, pt: h.ll || null };
  panel();
  draw();
}

export function select(cf: GFeature, rf?: GFeature | null) {
  M.sel = { c: cf, r: rf || null, pt: null };
  panel();
  draw();
}

export function zoomTo(f: GFeature) {
  const b = f._bm || f._b;
  if (!b) return;
  const [x0, y0] = b[0], [x1, y1] = b[1];
  const k = Math.max(1, Math.min(maxZoom(M.pk), 0.8 / Math.max((x1 - x0) / M.W, (y1 - y0) / M.H)));
  const tr = d3.zoomIdentity.translate(M.W / 2 - (k * (x0 + x1)) / 2, M.H / 2 - (k * (y0 + y1)) / 2).scale(k);
  d3.select($('#mapbox') as unknown as HTMLCanvasElement).transition().duration(900).call(M.zoom!.transform, tr);
}
