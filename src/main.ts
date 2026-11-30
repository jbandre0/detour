import './style.css';
import type { User } from '@supabase/supabase-js';
import { Geo, initMap, legend, loadGeo, panelRefresh, resize, draw } from './map';
import { changed, derive, onChange, S, setState, setStore, store } from './state/state';
import { SupabaseStore } from './state/supabaseStore';
import { supabase, takeAuthUrlError } from './supabase';
import { hideSignIn, showSignIn } from './ui/auth';
import { initModal } from './ui/modal';
import { initSearchAll } from './ui/searchAll';
import { status } from './ui/status';
import { initTabs, renderAll, renderTab, setInitialTab } from './ui/tabs';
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
  void startApp().then(() => s.start());
}

(async function boot() {
  if (!supabase) {
    // No Supabase configured (tests, offline dev): Local mode.
    void startApp();
    return;
  }
  // getSession() waits for the client to finish exchanging a ?code= from a magic link.
  const { data } = await supabase.auth.getSession();
  const urlError = takeAuthUrlError();
  if (data.session) startSignedIn(data.session.user);
  else showSignIn(urlError ? 'That sign-in link did not work (' + urlError + '). Request a new one.' : null);

  supabase.auth.onAuthStateChange((event, session) => {
    // Signed in from another tab (the magic link opened there): start here too.
    if (event === 'SIGNED_IN' && session && !started) startSignedIn(session.user);
    // Signed out, or a different account: start clean.
    else if ((event === 'SIGNED_OUT' && started) || (session && started && session.user.id !== started)) location.reload();
  });
})();

// Handy in the console while developing.
Object.assign(window, { wayfarer: { S, changed } });
