import { excerpt, lineAt, rangeWithin, splitLines } from '../document/text.js';

export class ProofClips {
  #entries = new Map();
  #serial = 0;

  collect(section, workingText, selection) {
    const range = rangeWithin(workingText, selection.start, selection.end);
    const value = workingText.slice(range.start, range.end);
    if (!value) return null;
    const location = lineAt(splitLines(workingText), range.start);
    const entry = Object.freeze({
      id: 'clip-' + ++this.#serial,
      section: section.id,
      title: section.title,
      revision: section.revision,
      from: range.start,
      to: range.end,
      line: location.index + 1,
      text: value,
      surroundings: excerpt(workingText, range.start, range.end)
    });
    this.#entries.set(entry.id, entry);
    return entry;
  }

  get(id) {
    return this.#entries.get(id) || null;
  }

  remove(id) {
    return this.#entries.delete(id);
  }

  list() {
    return [...this.#entries.values()].reverse();
  }

  evidence(manuscript) {
    return this.list().map((clip) => {
      const current = manuscript.find(clip.section);
      const currentSelection = rangeWithin(current.text, clip.from, clip.to);
      return {
        ...clip,
        currentRevision: current.revision,
        currentText: current.text.slice(currentSelection.start, currentSelection.end),
        locator: currentSelection
      };
    });
  }
}

export async function copyExcerpt(clipboard, value) {
  if (!value) return false;
  try {
    await clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
