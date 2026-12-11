import { node, replaceList, setPressed, show } from '../app/dom.js';
import { compareCompositions, compareRows } from './comparison.js';

function milliseconds(value) {
  return value === null ? '—' : value.toFixed(1) + ' ms';
}

function renderSample(row) {
  return node('li', { attrs: { 'data-comparison-session': row.id } }, [
    node('strong', { text: row.output || '取消' }),
    node('span', { text: row.section + ' · ' + row.inputRoundCount + ' 轮' }),
    node('small', { text: '结束 ' + milliseconds(row.elapsedMs) + ' · P95 ' + milliseconds(row.p95Ms) })
  ]);
}

export class ComparisonPanel {
  #events = [];
  #frames = [];
  #open = false;
  #journal;
  #ui;
  #release = null;

  constructor(journal, ui) {
    this.#journal = journal;
    this.#ui = ui;
    ui.button.addEventListener('click', () => this.toggle());
    this.render();
  }

  toggle() {
    this.#open = !this.#open;
    this.#events.length = 0;
    this.#frames.length = 0;
    if (this.#open) {
      this.#release = this.#journal.subscribe((kind, row) => this.accept(kind, row));
    } else if (this.#release) {
      this.#release();
      this.#release = null;
    }
    this.render();
  }

  accept(kind, row) {
    if (kind === 'event') this.#events.push(row);
    if (kind === 'frame') this.#frames.push(row);
    if (kind === 'clear') {
      this.#events.length = 0;
      this.#frames.length = 0;
    }
    if (this.#events.length > 800) this.#events.splice(0, this.#events.length - 800);
    if (this.#frames.length > 400) this.#frames.splice(0, this.#frames.length - 400);
    this.render();
  }

  render() {
    show(this.#ui.host, this.#open);
    setPressed(this.#ui.button, this.#open);
    this.#ui.button.textContent = this.#open ? '关闭候选对照' : '打开候选对照';
    if (!this.#open) return;
    const samples = compareCompositions(this.#events, this.#frames);
    replaceList(this.#ui.rows, samples, renderSample, '面板等待一轮完整合成。');
    if (samples.length < 2) {
      this.#ui.summary.textContent = '完成两轮合成后对照。';
      return;
    }
    const delta = compareRows(samples[0], samples[1]);
    this.#ui.summary.textContent = '最近两轮候选数差 ' + delta.candidateDelta
      + ' · 总时长差 ' + milliseconds(delta.durationDeltaMs)
      + ' · P95 差 ' + milliseconds(delta.tailDeltaMs);
  }
}
