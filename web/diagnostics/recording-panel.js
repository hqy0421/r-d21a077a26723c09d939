import { node, replaceList, setPressed } from '../app/dom.js';

const labels = {
  compositionstart: '开始合成',
  compositionupdate: '候选更新',
  compositionend: '结束合成',
  beforeinput: '输入前',
  input: '输入'
};

function eventRow(row) {
  return node('li', { attrs: { 'data-sample-event': row.serial } }, [
    node('time', { text: row.atMs.toFixed(2) + ' ms' }),
    node('span', { text: labels[row.type] || row.type }),
    node('strong', { text: row.value || '—' }),
    node('small', { text: row.section + ' · ' + (row.native ? '浏览器事件' : '脚本事件') })
  ]);
}

export class RecordingPanel {
  #journal;
  #ui;
  #paused = false;
  #frame = 0;

  constructor(journal, ui) {
    this.#journal = journal;
    this.#ui = ui;
    ui.pause.addEventListener('click', () => this.togglePause());
    ui.clear.addEventListener('click', () => this.clear());
    journal.subscribe(() => this.request());
    this.render();
  }

  togglePause() {
    this.#paused = !this.#paused;
    this.#ui.pause.textContent = this.#paused ? '继续采集' : '暂停采集';
    setPressed(this.#ui.pause, this.#paused);
    this.render();
  }

  clear() {
    this.#journal.clear();
    this.render();
  }

  request() {
    if (this.#frame || this.#paused) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      this.render();
    });
  }

  render() {
    const state = this.#paused ? '已暂停' : '采集中';
    this.#ui.state.textContent = state + ' · ' + this.#journal.changes + ' 个事件 · '
      + this.#journal.frames + ' 条帧关联';
    if (this.#paused) return;
    replaceList(this.#ui.events, this.#journal.recent(), eventRow, '在正文开始输入即可观测。');
  }
}
