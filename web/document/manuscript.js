import { changeSpan, normalizeLineBreaks, rangeWithin } from './text.js';

export class Manuscript {
  #sections;
  #nextRevision;

  constructor({ id, title, sections }) {
    if (!id || !title || !sections.length) throw new Error('文稿至少包含一个小节');
    this.id = id;
    this.title = title;
    this.#sections = new Map();
    for (const section of sections) {
      if (this.#sections.has(section.id)) throw new Error('小节标识重复');
      this.#sections.set(section.id, Object.freeze({
        id: section.id,
        title: section.title,
        text: normalizeLineBreaks(section.text),
        revision: section.revision
      }));
    }
    this.#nextRevision = Math.max(...[...this.#sections.values()].map((section) => section.revision)) + 1;
    this.activeId = sections[0].id;
  }

  get active() {
    return this.find(this.activeId);
  }

  find(id) {
    const section = this.#sections.get(id);
    if (!section) throw new Error('找不到小节 ' + id);
    return section;
  }

  has(id) {
    return this.#sections.has(id);
  }

  sections() {
    return [...this.#sections.values()];
  }

  select(id) {
    const current = this.find(id);
    this.activeId = current.id;
    return current;
  }

  commit(text, origin, range, id = this.activeId) {
    const previous = this.find(id);
    const nextText = normalizeLineBreaks(text);
    if (previous.text === nextText) return null;
    const current = Object.freeze({
      ...previous,
      text: nextText,
      revision: this.#nextRevision++
    });
    this.#sections.set(id, current);
    const change = Object.freeze({
      kind: 'commit',
      previous,
      current,
      origin,
      range: rangeWithin(nextText, range.start, range.end, range.direction),
      span: changeSpan(previous.text, current.text)
    });
    return change;
  }
}
