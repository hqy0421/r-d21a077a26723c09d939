import { applyRange, rangeWithin, readRange } from '../document/text.js';

function nativeKind(event) {
  return event.inputType || event.type;
}

function insertText(base, range, data) {
  return base.slice(0, range.start) + data + base.slice(range.end);
}

function roundEvent(type) {
  return type.startsWith('composition') || type === 'beforeinput' || type === 'input';
}

function compositionInput(event) {
  return event.isComposing
    || event.inputType === 'insertCompositionText'
    || event.inputType === 'insertFromComposition';
}

export class CompositionSurface {
  #editor;
  #getSection;
  #lookup;
  #events;
  #history;
  #rounds = new Map();
  #live = null;
  #orphan = null;
  #counter = 0;
  #before = null;

  constructor(editor, getSection, history, events, lookup = null) {
    this.#editor = editor;
    this.#getSection = getSection;
    this.#lookup = lookup || ((id) => id === getSection().id ? getSection() : null);
    this.#history = history;
    this.#events = events;
    editor.addEventListener('compositionstart', (event) => this.begin(event));
    editor.addEventListener('compositionupdate', (event) => this.update(event));
    editor.addEventListener('compositionend', (event) => this.finish(event));
    editor.addEventListener('beforeinput', (event) => this.beforeInput(event));
    editor.addEventListener('input', (event) => this.input(event));
    editor.addEventListener('select', () => this.reportSelection());
    editor.addEventListener('keyup', () => this.reportSelection());
    editor.addEventListener('pointerup', () => this.reportSelection());
    editor.addEventListener('focus', () => this.reportSelection());
  }

  get composing() {
    return this.#live !== null;
  }

  get candidate() {
    const round = this.#rounds.get(this.#getSection().id);
    return round ? { ...round } : null;
  }

  pendingFor(sectionId) {
    const round = this.#rounds.get(sectionId);
    return round ? { ...round } : null;
  }

  pendingRounds() {
    return [...this.#rounds.values()]
      .sort((a, b) => a.id - b.id)
      .map((round) => ({ ...round }));
  }

  clear() {
    this.#rounds.clear();
    this.#live = null;
    this.#orphan = null;
    this.#before = null;
  }

  sectionOf(round) {
    return this.#lookup(round.section);
  }

  beforeInput(event) {
    const section = this.#getSection();
    this.#before = readRange(this.#editor);
    const live = this.#live && this.#live.section === section.id ? this.#live : null;
    if (live) {
      this.emit(event, live);
      return;
    }
    const tail = this.tailFor(event, section);
    if (tail) {
      this.emit(event, tail);
      return;
    }
    if (!this.#rounds.has(section.id)) this.#history.rememberRange(section, this.#before);
    this.emit(event, null);
  }

  begin(event) {
    const section = this.#getSection();
    const range = this.#before || readRange(this.#editor);
    this.#before = null;
    this.#history.rememberRange(section, range);
    const round = {
      id: ++this.#counter,
      text: event.data || '',
      section: section.id,
      revision: section.revision,
      base: section.text,
      range
    };
    this.#rounds.set(section.id, round);
    this.#live = round;
    if (this.#orphan && this.#orphan.section === section.id) this.#orphan = null;
    this.emit(event, round);
    this.#events.candidate(this.candidate, null, { ...round });
  }

  update(event) {
    const round = this.#live || this.#orphan;
    if (!round) return;
    round.text = event.data || '';
    const sample = this.emit(event, round);
    this.#events.candidate(this.candidate, sample, { ...round });
  }

  finish(event) {
    const round = this.#live || this.#orphan;
    if (!round) return;
    this.resolve(round, event, this.#live === round);
  }

  resolve(round, event, live) {
    const viewId = this.#getSection().id;
    const viewRange = readRange(this.#editor);
    this.emit(event, round);
    const origin = this.sectionOf(round);
    const data = typeof event.data === 'string' ? event.data : '';
    if (!origin) {
      this.discard(round);
      this.#events.candidate(this.candidate, null);
      return;
    }
    const here = origin.id === viewId;
    if (data) {
      if (live && here) {
        this.commitTo(origin, this.#editor.value, readRange(this.#editor));
      } else {
        const text = insertText(origin.text, round.range, data);
        const caret = rangeWithin(text, round.range.start + data.length);
        this.commitTo(origin, text, caret);
        if (here) this.restoreCurrent(caret);
        else this.restoreView(viewRange);
      }
    } else if (here) {
      this.restoreCurrent(round.range);
    } else {
      this.restoreView(viewRange);
    }
    this.discard(round);
    this.#events.candidate(this.candidate, null);
    this.reportSelection();
  }

  input(event) {
    const section = this.#getSection();
    const range = readRange(this.#editor);
    const live = this.#live && this.#live.section === section.id ? this.#live : null;
    if (live) {
      this.#history.record(section, this.#editor.value, range, nativeKind(event));
      this.emit(event, live);
      this.reportSelection();
      return;
    }
    const tail = this.tailFor(event, section);
    if (tail) {
      this.captureTail(event, tail, section, range);
      return;
    }
    const stale = this.#rounds.get(section.id);
    if (stale && !compositionInput(event)) this.discard(stale);
    this.#history.record(section, this.#editor.value, range, nativeKind(event));
    this.emit(event, null);
    if (event.isComposing) {
      this.reportSelection();
      return;
    }
    this.#events.commit(this.#editor.value, nativeKind(event), range, section.id);
    this.#before = null;
    this.reportSelection();
  }

  tailFor(event, section) {
    const data = typeof event.data === 'string' ? event.data : '';
    if (!data) return null;
    const orphan = this.#orphan && this.#orphan.section !== section.id ? this.#orphan : null;
    if (orphan && (data === orphan.text || orphan.text.endsWith(data))) return orphan;
    if (!compositionInput(event)) return null;
    const rounds = [...this.#rounds.values()]
      .filter((round) => round.section !== section.id)
      .sort((a, b) => b.id - a.id);
    return rounds[0] || null;
  }

  captureTail(event, round, view, range) {
    const origin = this.sectionOf(round);
    const data = typeof event.data === 'string' ? event.data : '';
    this.emit(event, round);
    if (origin && data) {
      const text = insertText(origin.text, round.range, data);
      const caret = rangeWithin(text, round.range.start + data.length);
      this.commitTo(origin, text, caret);
      if (round.section === view.id) this.restoreCurrent(caret);
      else this.restoreView(rangeWithin(view.text, range.start - data.length));
    } else {
      this.restoreView(range);
    }
    this.discard(round);
    this.#events.candidate(this.candidate, null);
    this.reportSelection();
  }

  commitTo(origin, text, caret) {
    const range = rangeWithin(text, caret.start, caret.end, caret.direction);
    this.#history.record(origin, text, range, '合成确认');
    this.#events.commit(text, 'composition', range, origin.id);
    return range;
  }

  discard(round) {
    if (this.#rounds.get(round.section) === round) this.#rounds.delete(round.section);
    if (this.#live === round) this.#live = null;
    if (this.#orphan === round) this.#orphan = null;
    this.#before = null;
  }

  restoreView(range) {
    const view = this.#getSection();
    this.#editor.value = view.text;
    applyRange(this.#editor, range);
  }

  restoreCurrent(range) {
    const view = this.#getSection();
    this.#editor.value = view.text;
    applyRange(this.#editor, rangeWithin(view.text, range.start, range.end, range.direction));
  }

  emit(event, round) {
    const owner = this.#getSection();
    const part = round !== null && roundEvent(event.type);
    const place = part ? { id: round.section, revision: round.revision } : owner;
    return this.#events.event({
      type: event.type,
      inputType: event.inputType || '',
      value: typeof event.data === 'string' ? event.data : '',
      native: event.isTrusted,
      browserStamp: event.timeStamp,
      composing: event.isComposing || part,
      session: part ? round.id : null,
      section: place.id,
      revision: place.revision,
      range: part ? { ...round.range } : readRange(this.#editor)
    });
  }

  reportSelection() {
    this.#events.selection(readRange(this.#editor));
  }

  open(section, at = null) {
    if (this.#live && this.#live.section !== section.id) {
      this.#orphan = this.#live;
      this.#live = null;
    }
    this.#before = null;
    const pending = this.#rounds.get(section.id);
    const target = at || (pending ? pending.range : null) || { start: 0, end: 0 };
    this.#editor.value = section.text;
    this.#history.forSection(section);
    applyRange(this.#editor, target);
    this.#events.candidate(this.candidate, null);
    this.reportSelection();
  }

  goTo(range, focus = true) {
    if (focus) this.#editor.focus();
    return applyRange(this.#editor, range);
  }

  restore(direction) {
    const section = this.#getSection();
    const step = direction === 'redo' ? this.#history.redo(section) : this.#history.undo(section);
    if (!step) return null;
    this.#editor.value = step.text;
    const range = applyRange(this.#editor, step.range);
    this.#events.commit(step.text, direction, range);
    this.reportSelection();
    return step;
  }

}
