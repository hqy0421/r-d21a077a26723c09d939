import { applyRange, readRange } from '../document/text.js';

function nativeKind(event) {
  return event.inputType || event.type;
}

export class CompositionSurface {
  #editor;
  #getSection;
  #events;
  #history;
  #session = null;
  #counter = 0;
  #before = null;

  constructor(editor, getSection, history, events) {
    this.#editor = editor;
    this.#getSection = getSection;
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
    return this.#session !== null;
  }

  get candidate() {
    return this.#session && { ...this.#session };
  }

  clear() {
    this.#session = null;
    this.#before = null;
  }

  beforeInput(event) {
    this.#before = readRange(this.#editor);
    if (this.#session === null) this.#history.rememberRange(this.#getSection(), this.#before);
    this.emit(event);
  }

  begin(event) {
    const section = this.#getSection();
    const range = this.#before || readRange(this.#editor);
    this.#before = null;
    this.#history.rememberRange(section, range);
    this.#session = {
      id: ++this.#counter,
      text: event.data || '',
      section: section.id,
      revision: section.revision,
      base: section.text,
      range
    };
    this.emit(event);
    this.#events.candidate(this.candidate, null);
  }

  update(event) {
    if (!this.#session) return;
    this.#session.text = event.data || '';
    const sample = this.emit(event);
    this.#events.candidate(this.candidate, sample);
  }

  finish(event) {
    if (!this.#session) return;
    const session = this.#session;
    const owner = this.#getSection();
    this.emit(event);
    if (event.data) {
      this.#history.record(owner, this.#editor.value, readRange(this.#editor), '合成确认');
      this.#events.commit(this.#editor.value, 'composition', readRange(this.#editor));
    } else if (owner.id === session.section) {
      this.#editor.value = owner.text;
      applyRange(this.#editor, session.range);
    }
    this.#session = null;
    this.#before = null;
    this.#events.candidate(null, null);
    this.reportSelection();
  }

  input(event) {
    const section = this.#getSection();
    const range = readRange(this.#editor);
    const type = nativeKind(event);
    this.#history.record(section, this.#editor.value, range, type);
    this.emit(event);
    if (event.isComposing || this.#session) {
      this.reportSelection();
      return;
    }
    this.#events.commit(this.#editor.value, type, range);
    this.#before = null;
    this.reportSelection();
  }

  emit(event) {
    return this.#events.event({
      type: event.type,
      inputType: event.inputType || '',
      value: typeof event.data === 'string' ? event.data : '',
      native: event.isTrusted,
      browserStamp: event.timeStamp,
      composing: event.isComposing || this.#session !== null,
      session: this.#session?.id ?? null,
      section: this.#getSection().id,
      revision: this.#getSection().revision,
      range: this.#session ? { ...this.#session.range } : readRange(this.#editor)
    });
  }

  reportSelection() {
    this.#events.selection(readRange(this.#editor));
  }

  open(section, at = { start: 0, end: 0 }) {
    this.#editor.value = section.text;
    this.#before = null;
    this.#history.forSection(section);
    applyRange(this.#editor, at);
    if (this.#session) this.#events.candidate(this.candidate, null);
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
