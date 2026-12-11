import { node } from '../app/dom.js';

export class CandidateAnnouncer {
  #region;
  #caption;
  #count = 0;

  constructor(host) {
    this.#region = node('p', {
      id: 'candidate-announcement',
      className: 'sr-only',
      attrs: { 'aria-live': 'polite', 'aria-atomic': 'true' }
    });
    this.#caption = node('span', { id: 'announcement-count', className: 'counter' });
    host.append(this.#region, this.#caption);
    this.renderCount();
  }

  publish(candidate, sectionTitle = '') {
    const owner = sectionTitle ? ' · ' + sectionTitle : '';
    this.#region.textContent = candidate
      ? (candidate.text ? '候选 ' + candidate.text + owner : '开始输入候选' + owner)
      : '候选输入结束';
    this.#count += 1;
    this.renderCount();
  }

  renderCount() {
    this.#caption.textContent = '朗读状态更新 ' + this.#count + ' 次';
  }

  reset() {
    this.#count = 0;
    this.#region.textContent = '';
    this.renderCount();
  }
}

export function bindDeskKeys(root, actions) {
  root.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.repeat) return;
    const command = keyCommand(event);
    if (command && actions[command]()) event.preventDefault();
  });
}

export function preserveEditorFocus(root, editor, selectors) {
  const focusSafe = selectors.join(',');
  root.addEventListener('mousedown', (event) => {
    if (event.button !== 0 || document.activeElement !== editor) return;
    if (event.target.closest(focusSafe)) event.preventDefault();
  });
}

export function keyCommand(event) {
  if (event.altKey && event.key === 'ArrowDown') return 'mark';
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return '';
  switch (event.key.toLowerCase()) {
    case 'z':
      return event.shiftKey ? 'redo' : 'undo';
    case 'y':
      return 'redo';
    case 's':
      return 'save';
    default:
      return '';
  }
}
