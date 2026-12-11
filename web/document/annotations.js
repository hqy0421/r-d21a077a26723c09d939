import { excerpt, lineAt, rangeWithin, splitLines } from './text.js';

function createAnnotation(section, range, note, serial) {
  return Object.freeze({
    id: 'margin-' + serial,
    section: section.id,
    revision: section.revision,
    from: range.start,
    to: range.end,
    quotation: section.text.slice(range.start, range.end),
    note
  });
}

export class Marginalia {
  #entries = new Map();
  #serial = 0;

  add(section, selection, value) {
    const note = String(value).trim();
    const range = rangeWithin(section.text, selection.start, selection.end);
    if (!note || range.start === range.end) return null;
    const entry = createAnnotation(section, range, note.slice(0, 160), ++this.#serial);
    this.#entries.set(entry.id, entry);
    return entry;
  }

  remove(id) {
    return this.#entries.delete(id);
  }

  forSection(id) {
    return [...this.#entries.values()].filter((entry) => entry.section === id);
  }

  locate(entry, section) {
    if (entry.section !== section.id) return null;
    const range = rangeWithin(section.text, entry.from, entry.to);
    const where = lineAt(splitLines(section.text), range.start);
    return {
      ...range,
      line: where.index + 1,
      preview: excerpt(section.text, range.start, range.end),
      matches: section.text.slice(range.start, range.end) === entry.quotation
    };
  }

  evidence(manuscript) {
    return [...this.#entries.values()].map((entry) => {
      const section = manuscript.find(entry.section);
      return { ...entry, line: this.locate(entry, section).line };
    });
  }
}
