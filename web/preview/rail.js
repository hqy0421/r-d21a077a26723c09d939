import { node, replaceList } from '../app/dom.js';
import { countText, lineAt, splitLines } from '../document/text.js';

export class SectionRail {
  #host;
  #onSelect;
  #current = null;

  constructor(host, onSelect) {
    this.#host = host;
    this.#onSelect = onSelect;
    this.#host.addEventListener('click', (event) => {
      const control = event.target.closest('[data-open-section]');
      if (control) this.#onSelect(control.dataset.openSection);
    });
  }

  open(manuscript, signed) {
    const sections = manuscript.sections();
    const selected = manuscript.activeId;
    replaceList(this.#host, sections, (section) => {
      const approved = signed(section.id);
      const stats = countText(section.text);
      const label = node('span', { className: 'section-name', text: section.title });
      const meta = node('small', {
        text: '修订 ' + section.revision + ' · ' + stats.paragraphs + ' 段' + (approved ? ' · 已核样' : '')
      });
      const control = node('button', {
        className: 'section-link',
        attrs: {
          type: 'button',
          'data-open-section': section.id,
          'aria-current': selected === section.id ? 'true' : 'false'
        }
      }, [label, meta]);
      return node('li', {}, [control]);
    }, '没有小节');
    this.#current = selected;
  }

  select(id) {
    if (id === this.#current) return;
    for (const entry of this.#host.querySelectorAll('[data-open-section]')) {
      entry.setAttribute('aria-current', String(entry.dataset.openSection === id));
    }
    this.#current = id;
  }
}

export function renderSelection(status, section, range) {
  const lines = splitLines(section.text);
  const line = lineAt(lines, range.start);
  const column = range.start - line.from + 1;
  const length = range.end - range.start;
  status.textContent = section.title + ' · 第 ' + (line.index + 1) + ' 行 · ' + column + ' 字位'
    + (length ? ' · 已选 ' + length : '');
}
