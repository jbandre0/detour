import './style.css';
import './fonts';
import type { User } from '@supabase/supabase-js';
import { Geo, initMap, legend, loadGeo, panelRefresh, resize, draw } from './map';
import { locate } from './map/geo';
import { changed, derive, onChange, S, setState, setStore, store } from './state/state';
import { AUTH_STORAGE_KEY, resolveBoot, savedUser } from './state/bootAuth';
import { SupabaseStore } from './state/supabaseStore';
import { supabase } from './supabase';
import { registerOffline } from './offline';
import { hideSignIn, showSignIn } from './ui/auth';
import { initModal } from './ui/modal';
import { initSearchAll } from './ui/searchAll';
import { status } from './ui/status';
import { initTabs, renderAll, renderTab, setInitialTab } from './ui/tabs';
import { autoTour, setTourUser } from './ui/tour';
import { $ } from './utils/dom';

initModal();
initTabs();
initSearchAll();
setInitialTab();

// After every state change: redraw the map (if loaded), then the active tab.
onChange(() => {
  if (Geo.ready) {
    draw();
    panelRefresh();
    legend();
  }
  renderTab();
});

let started: string | null = null;

/** Load the map and render the app with whatever the store has. */
async function startApp() {
  const saved = store.load();
  if (saved) setState(saved);
  store.onStatus(status);
  store.subscribe((snap) => {
    setState(snap);
    changed();
  });
  status();
  try {
    await loadGeo();
    initMap();
  } catch (e) {
    console.error(e);
    const d = document.createElement('div');
    d.className = 'empty';
    d.style.cssText = 'position:relative;z-index:3';
    d.textContent = 'Map failed to load: ' + ((e as Error)?.message || e);
    $('#v-map').prepend(d);
  }
  derive();
  renderAll();
  resize();
  legend();
  status();
}

function startSignedIn(user: User) {
  if (started) return;
  started = user.id;
  hideSignIn();
  const s = new SupabaseStore(supabase!, user.id, user.email ?? null, () => S);
  setStore(s);
  setTourUser(user.id);
  // The tour waits for the first sync, so it never sits on top of a question about this device's data. On a very slow
  // connection it stops waiting (and stands aside if such a question turns up later).
  void startApp().then(() => Promise.race([s.start(), new Promise((r) => setTimeout(r, 8000))])).then(autoTour);
}

(async function boot() {
  if (!supabase) {
    // No Supabase configured (tests, offline dev): Local mode.
    void startApp().then(autoTour);
    return;
  }
  // No session can also mean "the login expired and there is no connection to refresh it": then start from the
  // saved login with the cached data (offline), not the sign-in screen, and without a long wait. See state/bootAuth.ts.
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(AUTH_STORAGE_KEY);
  } catch {
    /* storage blocked: no saved login */
  }
  const { boot, session } = await resolveBoot({ getSession: () => supabase!.auth.getSession(), saved: savedUser(raw), onLine: navigator.onLine });
  if (boot.kind === 'session') startSignedIn(session!.user);
  else if (boot.kind === 'offline') startSignedIn({ id: boot.user.id, email: boot.user.email } as User);
  else showSignIn();

  supabase.auth.onAuthStateChange((event, session) => {
    // Signed in on the sign-in screen, here or in another tab: start.
    if (event === 'SIGNED_IN' && session && !started) startSignedIn(session.user);
    // Signed out, or a different account: start clean.
    else if ((event === 'SIGNED_OUT' && started) || (session && started && session.user.id !== started)) location.reload();
  });
})();

registerOffline();

// Handy in the console while developing.
Object.assign(window, { wayfarer: { S, changed, Geo, locate } });
