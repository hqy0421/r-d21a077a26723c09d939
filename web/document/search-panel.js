import { node, replaceList, sizeLabel } from '../app/dom.js';
import { findInDraft, sectionForLookup, wordsAround } from './search.js';

function itemControl(hit, index) {
  const words = wordsAround(hit);
  const label = hit.title + ' · 第 ' + hit.line + ' 行';
  const snippet = node('span', { className: 'hit-snippet' }, [
    document.createTextNode(words.prefix),
    node('mark', { text: words.match }),
    document.createTextNode(words.suffix)
  ]);
  const row = node('button', {
    className: 'row-button',
    attrs: { type: 'button', 'data-open-hit': index }
  }, [
    node('strong', { text: label }),
    snippet
  ]);
  return node('li', {}, [row]);
}

export class SearchPanel {
  #ui;
  #editor;
  #getManuscript;
  #jump;
  #matches = [];
  #lastQuery = '';

  constructor(ui, editor, getManuscript, jump) {
    this.#ui = ui;
    this.#editor = editor;
    this.#getManuscript = getManuscript;
    this.#jump = jump;
    ui.query.addEventListener('input', () => this.refresh());
    ui.matchCase.addEventListener('change', () => this.refresh());
    ui.restart.addEventListener('click', () => this.refresh());
    ui.results.addEventListener('click', (event) => this.visit(event));
    this.clear();
  }

  get active() {
    return Boolean(this.#lastQuery);
  }

  refresh() {
    const manuscript = this.#getManuscript();
    if (!manuscript) return;
    const value = this.#ui.query.value.trim();
    this.#lastQuery = value;
    const sections = sectionForLookup(manuscript, this.#editor.value);
    this.#matches = findInDraft(sections, value, { matchCase: this.#ui.matchCase.checked });
    this.draw();
  }

  draw() {
    this.#ui.hint.textContent = this.#lastQuery
      ? sizeLabel(this.#matches.length, '处命中') + ' · 结果取自本次检索'
      : '输入需要查找的文字。';
    replaceList(this.#ui.results, this.#matches, itemControl, this.#lastQuery ? '没有命中。' : '暂无检索。');
  }

  visit(event) {
    const control = event.target.closest('[data-open-hit]');
    const hit = control && this.#matches[Number(control.dataset.openHit)];
    if (!hit) return false;
    const result = this.#jump(hit.section, { start: hit.from, end: hit.to });
    this.#ui.hint.textContent = '已跳到 ' + hit.title + ' · 第 ' + hit.line + ' 行';
    return result;
  }

  clear() {
    this.#lastQuery = '';
    this.#matches = [];
    this.#ui.query.value = '';
    this.draw();
  }
}
