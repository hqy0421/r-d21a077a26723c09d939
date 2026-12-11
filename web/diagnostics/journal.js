import { relativeTime } from './clock.js';

function trim(buffer, limit) {
  const overflow = buffer.length - limit;
  if (overflow > 0) buffer.splice(0, overflow);
}

export class InputJournal {
  #clock;
  #events = [];
  #frames = [];
  #markers = [];
  #listeners = new Set();
  #serial = 0;
  #limit;
  #windowStarted;

  constructor(clock, limit = 600) {
    this.#clock = clock;
    this.#limit = limit;
    this.#windowStarted = clock.now();
  }

  get changes() {
    return this.#events.length;
  }

  get frames() {
    return this.#frames.length;
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  signal(kind, item) {
    for (const listener of this.#listeners) listener(kind, item);
  }

  record(event) {
    const row = Object.freeze({
      ...event,
      serial: ++this.#serial,
      atMs: this.#clock.now(),
      browserMs: relativeTime(this.#clock.origin, event.browserStamp)
    });
    this.#events.push(row);
    trim(this.#events, this.#limit);
    this.signal('event', row);
    return row;
  }

  claimFrame(pending, layout, times) {
    if (pending.length === 0) return;
    for (const row of pending) {
      const frame = Object.freeze({
        event: row.serial,
        section: row.section,
        session: row.session,
        candidate: row.value,
        rendered: layout.text,
        status: '已呈现',
        paragraphs: layout.paragraphCount,
        fromEventMs: Math.max(0, Math.round((times.callbackMs - row.atMs) * 100) / 100),
        ...times
      });
      this.#frames.push(frame);
      this.signal('frame', frame);
    }
    trim(this.#frames, this.#limit);
  }

  mark(section, label, range) {
    const marker = Object.freeze({
      section: section.id,
      revision: section.revision,
      label: String(label).trim(),
      range: { ...range },
      atMs: this.#clock.now()
    });
    this.#markers.push(marker);
    trim(this.#markers, 80);
    this.signal('marker', marker);
    return marker;
  }

  latestCandidate() {
    return this.#events.findLast((entry) => entry.type === 'compositionupdate' && entry.value);
  }

  recent(limit = 40) {
    return this.#events.slice(-limit).reverse();
  }

  allEvents() {
    return this.#events.slice();
  }

  clear() {
    this.#events.length = 0;
    this.#frames.length = 0;
    this.#markers.length = 0;
    this.#clock.reset();
    this.#windowStarted = this.#clock.now();
    this.signal('clear', null);
  }

  recording() {
    return {
      schema: 1,
      windows: [{
        fromMs: this.#windowStarted,
        throughMs: this.#clock.now(),
        markers: this.#markers.slice()
      }],
      events: this.allEvents(),
      frames: this.#frames.slice(),
      browserEntries: this.#clock.list()
    };
  }

  sectionHandoff(manuscript) {
    const events = this.#events.filter((entry) => entry.session !== null);
    const order = new Map(manuscript.sections().map((section, index) => [section.id, index]));
    const groups = new Map();
    for (const row of events) {
      let group = groups.get(row.section);
      if (!group) {
        const known = manuscript.has(row.section) ? manuscript.find(row.section) : null;
        group = {
          section: row.section,
          title: known ? known.title : row.section,
          changes: []
        };
        groups.set(row.section, group);
      }
      group.changes.push({
        phase: row.type,
        text: row.value,
        session: row.session,
        atMs: row.atMs
      });
    }
    let sections = [...groups.values()].sort(
      (a, b) => (order.get(a.section) ?? Infinity) - (order.get(b.section) ?? Infinity));
    if (sections.length === 0) {
      const active = manuscript.active;
      sections = [{ section: active.id, title: active.title, changes: [] }];
    }
    return { document: manuscript.id, sections };
  }
}
