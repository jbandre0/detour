import { html, render } from 'lit-html';
import { Geo } from '../map/geo';
import { legend, resize, draw } from '../map';
import { M } from '../map/mapState';
import { renderLog } from '../views/log';
import { renderPlaces } from '../views/places';
import { renderRank } from '../views/rank';
import { renderSettings } from '../views/settings';
import { renderStats } from '../views/stats';
import { renderTrips } from '../views/trips';
import { $, $$ } from '../utils/dom';

export const TABS: [string, string][] = [
  ['map', 'Map'], ['places', 'Places'], ['log', 'Log'], ['trips', 'Trips'], ['rank', 'Rank'], ['stats', 'Stats'], ['config', 'Settings'],
];

let tab = 'map';

export function setInitialTab() {
  const h = location.hash.slice(1);
  if (TABS.some((t) => t[0] === h)) tab = h;
}

export function go(t: string) {
  tab = t;
  try {
    history.replaceState(null, '', '#' + t);
  } catch {
    location.hash = t;
  }
  renderAll();
}

/** Re-render the active tab only (called after every state change). */
export function renderTab() {
  if (tab === 'places') renderPlaces();
  else if (tab === 'log') renderLog();
  else if (tab === 'trips') renderTrips();
  else if (tab === 'rank') renderRank();
  else if (tab === 'stats') renderStats();
  else if (tab === 'config') renderSettings();
}

/** Switch views: nav highlight, visible section, map resize, then the tab's content. */
export function renderAll() {
  render(
    html`${TABS.map((t) => html`<button class=${t[0] === tab ? 'on' : ''} @click=${() => go(t[0])}>${t[1]}</button>`)}`,
    $('#nav'),
  );
  $$('.view').forEach((v) => v.classList.toggle('on', v.id === 'v-' + tab));
  if (tab === 'map' && Geo.ready) {
    requestAnimationFrame(() => {
      if (!M.proj || M.W !== $('#mapbox').clientWidth) resize();
      else draw();
    });
    legend();
  }
  renderTab();
}

export function initTabs() {
  window.addEventListener('hashchange', () => {
    const h = location.hash.slice(1);
    if (TABS.some((t) => t[0] === h) && h !== tab) {
      tab = h;
      renderAll();
    }
  });
}
