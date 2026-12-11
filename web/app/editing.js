import { readRange } from '../document/text.js';
import { SectionRail, renderSelection } from '../preview/rail.js';
import { CompositionSurface } from '../input/session.js';
import { CandidateCard } from '../input/floating.js';
import { CandidateAnnouncer } from '../input/controls.js';
import { emptyAction } from './dom.js';

export class EditingFlow {
  #ui;
  #read;
  #event;
  #changed;
  #rail;
  #floating;
  #announcer;
  #surface = null;

  constructor(editor, read, callbacks) {
    this.#ui = editor.controls;
    this.#read = read;
    this.#event = callbacks.event;
    this.#changed = callbacks;
    this.#rail = new SectionRail(editor.nav, (id) => this.select(id));
    this.#floating = new CandidateCard(this.#ui.text, this.#ui.editHost);
    this.#announcer = new CandidateAnnouncer(this.#ui.candidateStatus);

    this.#surface = new CompositionSurface(this.#ui.text, () => this.#read().manuscript.active,
      {
        forSection: (...args) => this.#read().history.forSection(...args),
        rememberRange: (...args) => this.#read().history.rememberRange(...args),
        record: (...args) => this.#read().history.record(...args),
        undo: (...args) => this.#read().history.undo(...args),
        redo: (...args) => this.#read().history.redo(...args)
      }, {
        commit: (value, origin, range, section) => this.commit(value, origin, range, section),
        candidate: (candidate, sample) => this.candidate(candidate, sample),
        selection: (range) => this.selection(range),
        event: (entry) => this.#event(entry)
      }, (id) => {
        const manuscript = this.#read().manuscript;
        return manuscript && manuscript.has(id) ? manuscript.find(id) : null;
      });

    this.#ui.undo.addEventListener('click', () => this.moveHistory('undo'));
    this.#ui.redo.addEventListener('click', () => this.moveHistory('redo'));
    this.#ui.rescan.addEventListener('click', () => this.#changed.requestPreview());
    this.#ui.annotate.addEventListener('click', () => this.annotate());
  }

  get text() {
    return this.#ui.text.value;
  }

  get range() {
    return readRange(this.#ui.text);
  }

  get pending() {
    return this.#surface.pendingRounds();
  }

  pendingFor(sectionId) {
    return this.#surface.pendingFor(sectionId);
  }

  load() {
    this.#surface.clear();
    this.#floating.render(null, '');
    this.#announcer.reset();
    const data = this.#read();
    this.#ui.selectionFeedback.textContent = '';
    this.#surface.open(data.manuscript.active);
    this.renderRail();
    this.syncControls();
  }

  renderRail() {
    const data = this.#read();
    this.#rail.open(data.manuscript, (id) => data.approvals.lookup(id));
  }

  select(id, range) {
    const data = this.#read();
    const changed = data.manuscript.activeId !== id;
    const section = data.manuscript.select(id);
    if (changed) {
      this.#rail.select(id);
      this.#surface.open(section, range);
      this.refreshCard();
      this.syncControls();
      this.#changed.section(section);
    }
    if (range) this.#surface.goTo(range);
    return changed || Boolean(range);
  }

  refreshCard() {
    const manuscript = this.#read().manuscript;
    if (!manuscript) return;
    const candidate = this.#surface.candidate;
    const owner = candidate && manuscript.has(candidate.section) ? manuscript.find(candidate.section) : null;
    this.#floating.render(candidate, owner ? owner.title : '', Boolean(owner));
  }

  selection(range) {
    const data = this.#read();
    if (!data.manuscript) return;
    const active = data.manuscript.active;
    const display = { ...active, text: this.text };
    renderSelection(this.#ui.selection, display, range);
    const pending = this.#surface?.candidate;
    if (!pending || pending.section !== active.id) data.history.rememberRange(active, range);
    this.syncControls();
  }

  syncControls() {
    const data = this.#read();
    const section = data.manuscript.active;
    const counts = data.history.counts(section);
    this.#ui.title.textContent = section.title;
    this.#ui.undo.disabled = counts.undo === 0;
    this.#ui.redo.disabled = counts.redo === 0;
  }

  commit(value, origin, range, section) {
    const manuscript = this.#read().manuscript;
    const id = section && manuscript.has(section) ? section : manuscript.activeId;
    const change = manuscript.commit(value, origin, range, id);
    if (change) this.#changed.committed(change);
    this.syncControls();
  }

  candidate(candidate, sample, changed = null) {
    const manuscript = this.#read().manuscript;
    if (!manuscript) return;
    const owner = candidate && manuscript.has(candidate.section) ? manuscript.find(candidate.section) : null;
    const title = owner ? owner.title : '';
    const visible = Boolean(owner && owner.id === manuscript.activeId);
    this.#floating.render(candidate, title, visible);
    const announced = changed && manuscript.has(changed.section) ? manuscript.find(changed.section) : owner;
    this.#announcer.publish(changed ? { ...changed } : candidate, announced ? announced.title : '');
    this.#changed.candidate(this.#surface.pendingRounds(), sample);
  }

  moveHistory(direction) {
    const entry = this.#surface.restore(direction);
    if (!entry) return false;
    this.#ui.selectionFeedback.textContent = (direction === 'undo' ? '撤销' : '重做') + ' · ' + entry.label;
    return true;
  }

  annotate() {
    const data = this.#read();
    const active = data.manuscript.active;
    const note = this.#ui.annotation.value;
    const annotation = data.margins.add(active, this.range, note);
    if (!annotation) return emptyAction(this.#ui.selectionFeedback, '请选择正文并填写眉注。');
    this.#ui.annotation.value = '';
    this.#ui.selectionFeedback.textContent = '已在 ' + active.title + ' 添加眉注';
    this.#changed.review();
    return true;
  }

  restoreLocation(sample) {
    if (!sample) return false;
    const data = this.#read();
    const manuscript = data.manuscript;
    const section = sample.section && manuscript.has(sample.section) ? manuscript.find(sample.section) : null;
    if (!section) return false;
    if (section.id !== manuscript.activeId) {
      const ok = this.select(section.id, sample.range || { start: 0, end: 0 });
      if (!ok) return false;
    } else {
      this.#surface.goTo(sample.range || { start: 0, end: 0 });
      this.syncControls();
    }
    this.#ui.selectionFeedback.textContent = '已回到 ' + section.title + ' 的合成位置。';
    return true;
  }

  feedback(message) {
    this.#ui.selectionFeedback.textContent = message;
  }
}
