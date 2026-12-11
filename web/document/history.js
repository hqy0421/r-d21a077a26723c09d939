import { rangeWithin } from './text.js';

function checkpoint(text, range, label) {
  return Object.freeze({
    text,
    range: rangeWithin(text, range.start, range.end, range.direction),
    label
  });
}

export class EditHistory {
  #sections = new Map();
  #capacity;

  constructor(capacity = 80) {
    this.#capacity = capacity;
  }

  forSection(section) {
    if (!this.#sections.has(section.id)) {
      this.#sections.set(section.id, {
        past: [],
        current: checkpoint(section.text, { start: 0, end: 0 }, '打开'),
        future: []
      });
    }
    return this.#sections.get(section.id);
  }

  rememberRange(section, range) {
    const state = this.forSection(section);
    if (state.current.text !== section.text) return;
    state.current = checkpoint(section.text, range, state.current.label);
  }

  record(section, text, range, label) {
    const state = this.forSection(section);
    if (state.current.text === text) {
      state.current = checkpoint(text, range, label);
      return false;
    }
    state.past.push(state.current);
    if (state.past.length > this.#capacity) state.past.shift();
    state.current = checkpoint(text, range, label);
    state.future = [];
    return true;
  }

  undo(section) {
    const state = this.forSection(section);
    const target = state.past.pop();
    if (!target) return null;
    state.future.push(state.current);
    state.current = target;
    return target;
  }

  redo(section) {
    const state = this.forSection(section);
    const target = state.future.pop();
    if (!target) return null;
    state.past.push(state.current);
    state.current = target;
    return target;
  }

  counts(section) {
    const state = this.forSection(section);
    return { undo: state.past.length, redo: state.future.length };
  }
}
