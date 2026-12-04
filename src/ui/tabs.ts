import { html, nothing, render } from 'lit-html';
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
import { ICONS } from './icons';

export const TABS: [string, string][] = [
  ['map', 'Map'], ['places', 'Places'], ['log', 'Log'], ['trips', 'Trips'], ['rank', 'Rank'], ['stats', 'Stats'], ['config', 'Settings'],
];

let tab = 'map';
/** Sub-route within a tab, e.g. a place id for #places/<id>. */
let sub = '';
export const route = () => ({ tab, sub });

/** "#places/<id>" -> ['places', '<id>'] if the tab exists. */
function parse(h: string): [string, string] | null {
  const [t, s] = h.replace(/^#/, '').split('/');
  return TABS.some((x) => x[0] === t) ? [t, s ? decodeURIComponent(s) : ''] : null;
}

export function setInitialTab() {
  const r = parse(location.hash);
  if (r) [tab, sub] = r;
}

/** Switch tab (replaces the history entry). */
export function go(t: string) {
  tab = t;
  sub = '';
  try {
    history.replaceState(null, '', '#' + t);
  } catch {
    location.hash = t;
  }
  renderAll();
}

/** Open a sub-page (adds a history entry, so Back returns to the list). */
export function goSub(t: string, s: string) {
  location.hash = t + '/' + encodeURIComponent(s);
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
    html`${TABS.map(
      (t) =>
        html`<button class="rbtn ${t[0] === tab ? 'on' : ''}" data-tour=${'nav-' + t[0]} title=${t[1]} aria-label=${t[1]} aria-current=${t[0] === tab ? 'page' : nothing} @click=${() => go(t[0])}><span class="medal">${ICONS[t[0]]}</span><span class="rl">${t[1]}</span></button>`,
    )}`,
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

/** Where we were before the latest hash change (so a place page can go back to the list it was opened from). */
let prev: [string, string] | null = null;

/** "← Places" on a place page: back to National parks or the Bucket list if that is where it was opened from, else Places. */
export function backToPlaces() {
  if (prev && prev[0] === 'places' && (prev[1] === 'parks' || prev[1] === 'bucket')) history.back();
  else go('places');
}

export function initTabs() {
  window.addEventListener('hashchange', () => {
    const r = parse(location.hash);
    if (r && (r[0] !== tab || r[1] !== sub)) {
      prev = [tab, sub];
      [tab, sub] = r;
      renderAll();
      $('#v-' + tab)?.scrollTo(0, 0);
    }
  });
}
