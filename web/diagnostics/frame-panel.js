import { node, replaceList } from '../app/dom.js';

function timing(value) {
  return value.toFixed(2) + ' ms';
}

function frameRow(frame) {
  const candidate = frame.candidate || '空候选';
  const rendered = frame.rendered || '空候选';
  return node('li', { attrs: { 'data-frame-event': frame.event } }, [
    node('strong', { text: candidate }),
    node('span', { text: frame.status + ' · 画面 ' + rendered }),
    node('small', {
      text: '候选到回调 ' + timing(frame.fromEventMs) + ' · DOM 写入 ' + timing(frame.workMs)
        + ' · ' + frame.paragraphs + ' 段'
    })
  ]);
}

export class FramePanel {
  #host;
  #items = [];
  #limit;
  #scheduled = 0;

  constructor(host, journal, limit = 18) {
    this.#host = host;
    this.#limit = limit;
    journal.subscribe((kind, row) => {
      if (kind === 'clear') {
        this.#items.length = 0;
        this.request();
      }
      if (kind === 'frame') {
        this.#items.unshift(row);
        if (this.#items.length > this.#limit) this.#items.pop();
        this.request();
      }
    });
    this.render();
  }

  request() {
    if (this.#scheduled) return;
    this.#scheduled = requestAnimationFrame(() => {
      this.#scheduled = 0;
      this.render();
    });
  }

  render() {
    replaceList(this.#host, this.#items, frameRow, '候选落帧后显示事件关联。');
  }
}
