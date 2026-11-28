import { store } from '../state/state';
import { $ } from '../utils/dom';

export function status() {
  const el = $('#status');
  let t = '';
  let w = false;
  if (store.mode === 'cloud') t = store.pending ? 'Saving…' : 'Saved';
  else if (store.mode === 'slow') {
    t = 'Storage is slow, showing cached data';
    w = true;
  } else if (store.mode === 'local') {
    t = 'Local mode: saved in this browser only';
    w = true;
  }
  el.textContent = t;
  el.className = w ? 'warn' : '';
}
