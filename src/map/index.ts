import * as d3 from 'd3';
import { Geo, loadGeo } from './geo';
import { click, move } from './hit';
import { M } from './mapState';
import { legend, initSearch, panelRefresh } from './panel';
import { draw, readColors, resize, sched } from './render';
import { loadView, renderView } from './viewbar';
import { $ } from '../utils/dom';

export { Geo, loadGeo, resize, draw, legend, panelRefresh };

/** Wire up the canvas: zoom, pointer events, resize, dark-mode colors, view bar, search. */
export function initMap() {
  const cv = $<HTMLCanvasElement>('#map');
  M.ctx = cv.getContext('2d');
  M.zoom = d3.zoom<HTMLCanvasElement, unknown>().scaleExtent([1, 160]).on('zoom', (e) => {
    M.t = e.transform;
    sched();
  });
  d3.select(cv).call(M.zoom).on('dblclick.zoom', null);
  let down: [number, number] | null = null;
  cv.addEventListener('pointerdown', (e) => {
    down = [e.clientX, e.clientY];
  });
  cv.addEventListener('click', (e) => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const r = cv.getBoundingClientRect();
    click(e.clientX - r.left, e.clientY - r.top);
  });
  cv.addEventListener('mousemove', (e) => {
    const r = cv.getBoundingClientRect();
    move(e.clientX - r.left, e.clientY - r.top);
  });
  cv.addEventListener('mouseleave', () => {
    $('#tip').style.display = 'none';
  });
  new ResizeObserver(() => {
    clearTimeout(M.rt);
    M.rt = setTimeout(() => resize(), 120);
  }).observe($('#mapbox'));
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => {
    readColors();
    draw();
  });
  readColors();
  loadView();
  renderView();
  initSearch();
}

export const mapReady = () => Geo.ready;
