function round(value) {
  return Math.round(value * 100) / 100;
}

export function relativeTime(origin, value = performance.now()) {
  return round(Math.max(0, value - origin));
}

function snapshotEntry(entry, origin) {
  return {
    name: entry.name,
    type: entry.entryType,
    startMs: relativeTime(origin, entry.startTime),
    durationMs: round(entry.duration)
  };
}

export class ChromiumClock {
  #origin = performance.now();
  #entries = [];
  #limit;

  constructor(limit = 200) {
    this.#limit = limit;
    const supported = PerformanceObserver.supportedEntryTypes;
    for (const type of ['longtask', 'event', 'measure']) {
      if (!supported.includes(type)) continue;
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.startTime < this.#origin) continue;
          this.#entries.push(snapshotEntry(entry, this.#origin));
        }
        if (this.#entries.length > this.#limit) this.#entries.splice(0, this.#entries.length - this.#limit);
      });
      const options = { type, buffered: false };
      if (type === 'event') options.durationThreshold = 16;
      observer.observe(options);
    }
  }

  get origin() {
    return this.#origin;
  }

  now() {
    return relativeTime(this.#origin);
  }

  reset() {
    this.#origin = performance.now();
    this.#entries = [];
  }

  list() {
    return this.#entries.map((entry) => ({ ...entry }));
  }

  frame(renderedAt, frameStamp, workMs) {
    return {
      callbackMs: relativeTime(this.#origin, performance.now()),
      frameMs: relativeTime(this.#origin, frameStamp),
      renderMs: relativeTime(this.#origin, renderedAt),
      workMs: round(workMs)
    };
  }

}
