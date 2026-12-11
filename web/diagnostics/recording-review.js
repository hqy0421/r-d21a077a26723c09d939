import { node, replaceList, sizeLabel } from '../app/dom.js';

function labelMs(value) {
  return sizeLabel(value, 'ms');
}

function round(value) {
  return Math.round(value * 100) / 100;
}

export function summarizeWindow(window, events, frames) {
  const eventRows = events.filter((row) => row.atMs >= window.fromMs && row.atMs <= window.throughMs);
  const serials = new Set(eventRows.map((row) => row.serial));
  const associated = frames.filter((row) => serials.has(row.event));
  const countsBySection = new Map();
  const trusted = eventRows.filter((row) => row.native).length;
  const sessions = new Set();
  for (const event of eventRows) {
    countsBySection.set(event.section, (countsBySection.get(event.section) || 0) + 1);
    if (event.session !== null) sessions.add(event.session);
  }
  const total = associated.reduce((sum, row) => sum + row.fromEventMs, 0);
  return {
    elapsedMs: round(Math.max(0, window.throughMs - window.fromMs)),
    eventCount: eventRows.length,
    trustedCount: trusted,
    sessionCount: sessions.size,
    frameCount: associated.length,
    meanMs: associated.length ? round(total / associated.length) : null,
    countsBySection: [...countsBySection].sort((a, b) => b[1] - a[1])
  };
}

function rowSummary(window, summary, ordinal) {
  const revision = node('span', {
    className: 'window-summary',
    text: '片段 ' + ordinal + ' · ' + labelMs(window.fromMs) + ' 至 ' + labelMs(window.throughMs)
  });
  const activity = node('small', {
    text: summary.eventCount + ' 个事件 · ' + summary.trustedCount + ' 个浏览器事件 · '
      + summary.sessionCount + ' 轮 · ' + summary.frameCount + ' 条帧关联'
  });
  const distribution = node('small', {
    text: summary.countsBySection.map(([section, count]) => section + ' ' + count).join('、') || '没有小节活动'
  });
  return node('li', { className: 'window-row' }, [revision, activity, distribution]);
}

function markerRow(marker, index) {
  const position = labelMs(marker.atMs) + ' · ' + marker.section + ' · 修订 ' + marker.revision;
  return node('li', {}, [
    node('button', {
      className: 'row-button',
      attrs: { type: 'button', 'data-open-marker': index }
    }, [
      node('strong', { text: marker.label }),
      node('small', { text: position })
    ])
  ]);
}

export class RecordingReview {
  #journal;
  #ui;
  #jump;
  #markers = [];
  #frame = 0;

  constructor(journal, ui, jump) {
    this.#journal = journal;
    this.#ui = ui;
    this.#jump = jump;
    ui.markerRows.addEventListener('click', (event) => this.visit(event));
    ui.inspector.addEventListener('toggle', () => this.refresh());
    ui.inspectNow.addEventListener('click', () => this.refresh());
    journal.subscribe((kind) => {
      if (kind === 'clear' || kind === 'marker' || ui.inspector.open) this.request();
    });
    this.refresh();
  }

  request() {
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      this.refresh();
    });
  }

  refresh() {
    const recording = this.#journal.recording();
    this.#markers = recording.windows.flatMap((window) => window.markers);
    const rows = recording.windows.map((window) => ({
      window,
      summary: summarizeWindow(window, recording.events, recording.frames)
    }));
    replaceList(this.#ui.windowRows, rows,
      ({ window, summary }, index) => rowSummary(window, summary, index + 1), '没有可复盘片段。');
    replaceList(this.#ui.markerRows, this.#markers, markerRow, '没有复盘标记。');
    const pairs = rows.filter((row) => row.summary.meanMs !== null);
    const count = pairs.reduce((sum, row) => sum + row.summary.frameCount, 0);
    const latency = pairs.reduce((sum, row) => sum + row.summary.meanMs * row.summary.frameCount, 0);
    this.#ui.inspectStatus.textContent = count
      ? '当前片段中候选到帧回调均值 ' + labelMs(latency / count)
      : '等待候选帧记录。';
  }

  visit(event) {
    const control = event.target.closest('[data-open-marker]');
    const marker = control && this.#markers[Number(control.dataset.openMarker)];
    if (!marker) return;
    if (this.#jump(marker.section, marker.range)) {
      this.#ui.interaction.textContent = '已定位复盘标记「' + marker.label + '」。';
    }
  }
}
