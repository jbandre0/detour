import { html, nothing, render } from 'lit-html';
import { Geo, locate } from '../map/geo';
import { parkHooks } from '../map/parkLayer';
import { setParks } from '../map/viewbar';
import { findExistingForPark, isBarePlace, parkPlace, parkProgress, parkStatuses, type ParkStatus } from '../state/parks';
import { removeItem, S, upsert } from '../state/state';
import type { Park } from '../data/parks';
import { medallion, stamp } from '../ui/stamp';
import { go, goSub } from '../ui/tabs';
import { toast } from '../ui/toast';
import { $ } from '../utils/dom';
import { uid } from '../utils/format';
import { openPlace } from './place';

// Clicking an emblem on the map: open that park's page, or the checklist (where it can be added).
parkHooks.pick = (code) => {
  const s = parkStatuses(S.places).find((x) => x.park.code === code);
  if (s?.place) openPlace(s.place.id);
  else goSub('places', 'parks');
};

type Filter = 'all' | 'been' | 'togo';
let filter: Filter = 'all';

/**
 * Add a park as a place (wishlist, pinned at the park). A place you already have for it ("Yosemite National Park")
 * is linked instead, so there is never a twin. Returns the place id.
 */
function addPark(park: Park): string {
  // A place for this park that is no longer on your list (you un-ticked the wishlist): put it back, no twin.
  const had = parkStatuses(S.places).find((x) => x.park.code === park.code)?.place;
  if (had) {
    upsert('places', { ...had, wishlist: true });
    toast('Added ' + had.name);
    return had.id;
  }
  const mine = findExistingForPark(S.places, park);
  if (mine) {
    upsert('places', { ...mine, parkCode: park.code });
    toast(`Linked your "${mine.name}" to ${park.name}`);
    return mine.id;
  }
  const at = locate(park.lon, park.lat);
  const regionName = at?.regionKey ? Geo.a1ByK.get(at.regionKey)?.properties.n ?? '' : '';
  const p = parkPlace(park, uid(), { country: at?.country || 'USA', regionKey: at?.regionKey || '', regionName });
  upsert('places', p);
  toast('Added ' + p.name);
  return p.id;
}

/** Take a park off your list: deleted if nothing of yours is on it, otherwise just un-wishlisted (visits, ratings and notes stay). */
function unlist(s: ParkStatus) {
  const p = s.place!;
  const linked = {
    visits: S.visits.filter((v) => v.placeId === p.id).length,
    exps: S.exps.filter((x) => x.placeId === p.id).length,
    trips: S.trips.filter((t) => (t.placeIds || []).includes(p.id)).length,
  };
  if (isBarePlace(p, linked)) {
    removeItem('places', p.id);
    toast('Removed ' + s.park.name);
  } else {
    upsert('places', { ...p, wishlist: false });
    toast('Taken off your list');
  }
}

/** The National Parks checklist, at #places/parks. */
export function renderParks() {
  const all = parkStatuses(S.places);
  const { been, total } = parkProgress(S.places);
  const shown = all.filter((s) => (filter === 'all' ? true : filter === 'been' ? s.been : !s.been));
  const chip = (f: Filter, label: string) => html`<button class="chip ${filter === f ? 'on' : ''}" @click=${() => { filter = f; renderParks(); }}>${label}</button>`;

  render(
    html`<div class="bar"><button class="btn ghost sm" @click=${() => go('places')}>← Places</button><h2>National parks</h2><span class="sp" style="flex:1"></span><button class="btn ghost sm" @click=${() => { go('map'); requestAnimationFrame(() => setParks(true)); }}>See on the map</button></div>
      <div class="np-head"><b class="mono">${been}</b><span>of ${total} national parks</span></div>
      <div class="np-bar" role="progressbar" aria-valuemin="0" aria-valuemax=${total} aria-valuenow=${been}><i style="width:${(100 * been) / total}%"></i></div>
      <div class="chips" style="margin:12px 0">${chip('all', `All ${total}`)}${chip('been', `Been (${been})`)}${chip('togo', `To go (${total - been})`)}</div>
      ${shown.length
        ? html`<div class="np-grid">${shown.map(
            (s) => html`<div class="np-card ${s.been ? 'been' : ''}">
              ${s.place
                ? html`<button class="np-open" @click=${() => openPlace(s.place!.id)} aria-label=${'Open ' + s.park.name}>${s.been ? medallion(s.park.code, s.park.name, s.firstYear) : stamp(s.park.name, s.park.states, '', false)}</button>`
                : stamp(s.park.name, s.park.states, '', false)}
              <div class="np-name">${s.park.name}</div>
              <div class="np-sub">${s.been ? (s.firstYear ? 'First visit ' + s.firstYear : 'Visited') : s.listed ? 'On your list' : 'Est. ' + s.park.est}</div>
              ${s.been ? nothing : s.listed
                ? html`<button class="btn ghost sm" @click=${() => unlist(s)}>Remove</button>`
                : html`<button class="btn ghost sm" @click=${() => { openPlace(addPark(s.park)); }}>Add</button>`}
            </div>`,
          )}</div>`
        : html`<div class="empty">${filter === 'been' ? 'No parks visited yet. Add one, then add a visit on its page.' : 'You have been to all of them. Wow.'}</div>`}`,
    $('#c-places'),
  );
}
