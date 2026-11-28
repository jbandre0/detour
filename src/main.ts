import './style.css';
import { Geo, initMap, legend, loadGeo, panelRefresh, resize, draw } from './map';
import { changed, derive, onChange, S, setState, store } from './state/state';
import { initModal } from './ui/modal';
import { status } from './ui/status';
import { initTabs, renderAll, renderTab, setInitialTab } from './ui/tabs';
import { $ } from './utils/dom';

initModal();
initTabs();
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

(async function boot() {
  const saved = store.load();
  if (saved) setState(saved);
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
})();

// Handy in the console while developing.
Object.assign(window, { detour: { S, changed } });
