import { $ } from '../utils/dom';

let timer: ReturnType<typeof setTimeout> | undefined;
export function toast(m: string) {
  const t = $('#toast');
  t.textContent = m;
  t.style.display = 'block';
  clearTimeout(timer);
  timer = setTimeout(() => (t.style.display = 'none'), 2800);
}
