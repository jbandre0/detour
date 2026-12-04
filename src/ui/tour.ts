// The guided tour: dims the screen, rings one button at a time and explains it in a box beside it. It opens on every
// app start until "Don't show this again" is ticked (remembered on this device, per account). Replay: Settings.
import { html, render } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { $, $$ } from '../utils/dom';
import { ICONS } from './icons';
import { go, goSub, route } from './tabs';
import { placeCard, union, type Box } from './tourPlace';

interface Step {
  tab: string;
  /** CSS selector of what to ring; every visible match is included. None: the box sits in the middle. */
  target?: string;
  title: string;
  text: string;
}

const STEPS: Step[] = [
  { tab: 'map', title: 'Welcome to Wayfarer', text: 'Your own chart of where you have been, where you want to go and what happened there. Here is a quick walk round.' },
  { tab: 'map', target: '#dial', title: 'The dial', text: 'The number is how many countries you have been to. The plaque below it (tap the dial if it is closed) switches between Atlas and My travels colours, Regions and Countries, and which kinds of visit are shown.' },
  { tab: 'map', target: '#msearch, #zfind', title: 'Find a country', text: 'Search for a country or province to jump to it, or just click it on the chart. Its ledger opens, where you can mark it or add a place there.' },
  { tab: 'map', target: '#zparks', title: 'National parks', text: 'Shows the 63 U.S. national parks on the map. Each has its own territory, which fills in once you have visited.' },
  { tab: 'places', target: '[data-tour="add-place"]', title: 'Places', text: 'Add a city, a town or any spot. Then open it and add visits: a layover, a day trip, a stay or time lived there. Its status comes from your visits.' },
  { tab: 'places', target: '[data-tour="place-lists"]', title: 'Bucket list and parks', text: 'Plan the places you want to go by priority and year, and tick off national parks.' },
  { tab: 'log', target: '[data-tour="add-exp"]', title: 'Log', text: 'Record things you did: a great meal, a hike, a stranger who changed your day.' },
  { tab: 'trips', target: '[data-tour="add-trip"]', title: 'Trips', text: 'Group places into a route, with dates, a journal, a budget and spending, and a link to your photo album.' },
  { tab: 'rank', target: '[data-tour="nav-rank"]', title: 'Rank', text: 'Pick between two places at a time, and your favourites sort themselves out.' },
  { tab: 'stats', target: '[data-tour="nav-stats"]', title: 'Stats', text: 'Your totals. Once you have dated visits, a Year in review button appears at the top.' },
  { tab: 'stats', target: '#gsearch', title: 'Search everything', text: 'Find any place, experience or trip from anywhere. On a keyboard, just press /.' },
  { tab: 'config', target: '[data-tour="backup"]', title: 'Backups and settings', text: 'Download a copy of your data now and then. Your rating traits and currency are here too, and you can take this tour again.' },
];

const PAD = 6;
let key = 'detour.tour.local';
let open = false;
let step = 0;
let hide = false;
let from = { tab: 'map', sub: '' };
let raf = 0;
let scrolled = -1;

/** Which account's "don't show again" to use. */
export function setTourUser(id: string) {
  key = 'detour.tour.' + id;
}

function hidden() {
  try {
    return localStorage.getItem(key) === 'hide';
  } catch {
    return false;
  }
}

function remember() {
  try {
    if (hide) localStorage.setItem(key, 'hide');
    else localStorage.removeItem(key);
  } catch {
    /* storage blocked: the tour will simply come back */
  }
}

/** At app start: open unless it was dismissed for good. */
export function autoTour() {
  if (!hidden()) startTour();
}

export function startTour() {
  if (open) return;
  open = true;
  step = 0;
  scrolled = -1;
  hide = hidden();
  from = { ...route() };
  const el = document.createElement('div');
  el.id = 'tour';
  document.body.append(el);
  window.addEventListener('keydown', onKey, true);
  show();
  follow();
}

function endTour() {
  if (!open) return;
  open = false;
  remember();
  cancelAnimationFrame(raf);
  window.removeEventListener('keydown', onKey, true);
  block(false);
  $('#tour').remove();
  if (from.sub) {
    go(from.tab);
    goSub(from.tab, from.sub);
  } else go(from.tab);
}

/** Keep the keyboard and screen readers out of the app behind the tour. */
function block(on: boolean) {
  for (const s of ['#rail', 'main']) $(s).inert = on;
}

function move(by: number) {
  const next = step + by;
  if (next < 0) return;
  if (next >= STEPS.length) return endTour();
  step = next;
  show();
}

function show() {
  const s = STEPS[step];
  if (route().tab !== s.tab || route().sub) go(s.tab);
  const last = step === STEPS.length - 1;
  render(
    html`<div class="tshade"></div>
      <div class="thole"></div>
      <div class="tcard slip" role="dialog" aria-modal="true" aria-labelledby="ttitle">
        <i class="tarrow"></i>
        <div class="thead"><span class="medal" aria-hidden="true">${ICONS[s.tab]}</span><h2 id="ttitle">${s.title}</h2></div>
        <p aria-live="polite">${s.text}</p>
        <div class="tstep">${step + 1} of ${STEPS.length}</div>
        <label class="thide"><input type="checkbox" .checked=${live(hide)} @change=${(e: Event) => { hide = (e.target as HTMLInputElement).checked; }}> Don't show this again</label>
        <div class="tacts">
          ${last ? '' : html`<button class="btn ghost sm" @click=${endTour}>Skip tour</button>`}
          <span class="sp"></span>
          ${step ? html`<button class="btn ghost sm" @click=${() => move(-1)}>Back</button>` : ''}
          <button class="btn accent sm tnext" @click=${() => move(1)}>${last ? 'Done' : 'Next'}</button>
        </div>
      </div>`,
    $('#tour'),
  );
  $('#tour .tnext').focus({ preventScroll: true });
}

function visibleBoxes(selector: string): [HTMLElement[], Box[]] {
  const els = $$(selector).filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  return [els, els.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.left, y: r.top, w: r.width, h: r.height }))];
}

/** Every frame, so the ring keeps up with resizing, scrolling and redraws. */
function follow() {
  raf = requestAnimationFrame(follow);
  const root = $('#tour');
  // Another box (such as "save this device's data?") always wins: stand aside until it is closed.
  const aside = $('#modal').classList.contains('on');
  root.hidden = aside;
  block(!aside);
  if (aside) return;
  const s = STEPS[step];
  let [els, boxes] = s.target ? visibleBoxes(s.target) : [[], []];
  if (els.length && scrolled !== step) {
    scrolled = step;
    els[0].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    [els, boxes] = visibleBoxes(s.target!);
  }
  const t = union(boxes);
  const view = { w: window.innerWidth, h: window.innerHeight };
  const card = $('#tour .tcard');
  const p = placeCard(t && { x: t.x - PAD, y: t.y - PAD, w: t.w + 2 * PAD, h: t.h + 2 * PAD }, { w: card.offsetWidth, h: card.offsetHeight }, view);
  const hole = $('#tour .thole');
  hole.classList.toggle('none', !t);
  Object.assign(hole.style, t
    ? { left: t.x - PAD + 'px', top: t.y - PAD + 'px', width: t.w + 2 * PAD + 'px', height: t.h + 2 * PAD + 'px' }
    : { left: '50%', top: '50%', width: '0px', height: '0px' });
  card.style.left = Math.round(p.x) + 'px';
  card.style.top = Math.round(p.y) + 'px';
  card.dataset.side = p.side ?? '';
  card.style.setProperty('--at', Math.round(p.at) + 'px');
}

/** Captured before the app's own shortcuts, which must not fire behind the tour. */
function onKey(e: KeyboardEvent) {
  if ($('#modal').classList.contains('on')) return;
  e.stopPropagation();
  if (e.key === 'Escape') endTour();
  else if (e.key === 'ArrowRight') move(1);
  else if (e.key === 'ArrowLeft') move(-1);
  else if (e.key === '/') e.preventDefault();
}
