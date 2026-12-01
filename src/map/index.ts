import * as d3 from 'd3';
import { Geo, loadGeo } from './geo';
import { maxZoom } from './chart';
import { click, move } from './hit';
import { M } from './mapState';
import { legend, initSearch, panelRefresh } from './panel';
import { draw, gesture, hooks, resize, sched } from './render';
import { loadView, renderView, setParks } from './viewbar';
import { loadParchment, buildPaper } from './decor';
import { seedSea, startFx } from './fx';
import { $ } from '../utils/dom';

export { Geo, loadGeo, resize, draw, legend, panelRefresh, sched };

/** Wire up the chart: zoom/pan on the container, pointer events, resize, fonts, parchment. */
export function initMap() {
  const box = $('#mapbox');
  M.ctx = $<HTMLCanvasElement>('#map').getContext('2d');
  M.fctx = $<HTMLCanvasElement>('#fx').getContext('2d');
  M.zoom = d3.zoom<HTMLCanvasElement, unknown>().scaleExtent([1, 800]).on('zoom', (e) => {
    M.t = e.transform;
    if (e.sourceEvent) M.moved = true;
    gesture();
  });
  d3.select(box as unknown as HTMLCanvasElement).call(M.zoom).on('dblclick.zoom', null);
  const pos = (e: MouseEvent) => {
    const r = box.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  let down: [number, number] | null = null;
  box.addEventListener('pointerdown', (e) => {
    down = [e.clientX, e.clientY];
    box.classList.add('drag');
  });
  window.addEventListener('pointerup', () => box.classList.remove('drag'));
  box.addEventListener('click', (e) => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    click(...pos(e));
  });
  box.addEventListener('mousemove', (e) => move(...pos(e)));
  box.addEventListener('mouseleave', () => {
    $('#tip').classList.remove('on');
    M.hover = null;
  });
  new ResizeObserver(() => {
    clearTimeout(M.rt);
    M.rt = setTimeout(() => resize(), 120);
  }).observe(box);
  hooks.afterResize = seedSea;
  // Redraw once the chart fonts and the parchment photo are in (both load asynchronously).
  document.fonts?.load('16px "IM Fell English SC"').then(() => draw(), () => {});
  document.fonts?.load('italic 16px "IM Fell English"').then(() => draw(), () => {});
  loadParchment(() => {
    if (M.W) buildPaper(M.W, M.H, M.dpr);
    draw();
  });
  const zoomBy = (f: number) => d3.select(box as unknown as HTMLCanvasElement).transition().duration(450).call(M.zoom!.scaleBy, f);
  $('#zin').addEventListener('click', () => zoomBy(1.8));
  $('#zout').addEventListener('click', () => zoomBy(1 / 1.8));
  $('#zfind').addEventListener('click', () => {
    const open = $('#msearch').classList.toggle('open');
    if (open) $<HTMLInputElement>('#msq').focus();
  });
  $('#zhome').addEventListener('click', () => d3.select(box as unknown as HTMLCanvasElement).transition().duration(900).call(M.zoom!.transform, d3.zoomIdentity));
  $('#zparks').addEventListener('click', () => setParks(!M.view.parks));
  loadView();
  renderView();
  initSearch();
  startFx();
}

export const mapReady = () => Geo.ready;
