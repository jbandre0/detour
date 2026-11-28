import { nothing, render, type TemplateResult } from 'lit-html';
import { $ } from '../utils/dom';

/** Show a modal. `mount` runs after the content is in the DOM, to wire up inputs. */
export function modal(tpl: TemplateResult, mount?: (box: HTMLElement) => void) {
  const box = $('#mbox');
  render(tpl, box);
  $('#modal').classList.add('on');
  if (mount) mount(box);
}

export function closeModal() {
  render(nothing, $('#mbox'));
  $('#modal').classList.remove('on');
}

export function initModal() {
  $('#modal').addEventListener('mousedown', (e) => {
    if ((e.target as HTMLElement).id === 'modal') closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
}

/** "Tap again to confirm" delete button: first tap arms it, second runs `fn`. */
export function tapAgain(btn: HTMLElement, fn: () => void) {
  if (btn.dataset.sure) fn();
  else {
    btn.dataset.sure = '1';
    btn.textContent = 'Tap again to delete';
  }
}
