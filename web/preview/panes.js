import { node, setPressed, sizeLabel } from '../app/dom.js';
import { candidatesAtEnd, layoutDocument, summaryFor } from './projection.js';

function renderLine(line) {
  return node('p', {
    className: 'proof-line',
    text: line.value || '\u00a0',
    attrs: {
      'data-line': line.index + 1,
      'data-from': line.from,
      'data-to': line.to
    }
  });
}

function renderPage(page) {
  const body = node('div', { className: 'proof-body' }, page.lines.map(renderLine));
  if (page.candidate) {
    body.append(node('p', { className: 'proof-candidate-line' }, [
      node('span', { text: '待确认 ' }),
      node('mark', { className: 'proof-candidate', text: page.candidate })
    ]));
  }
  return node('article', {
    className: 'proof-page',
    attrs: { 'data-section': page.id, 'data-revision': page.revision }
  }, [
    node('header', { className: 'proof-page-heading' }, [
      node('h3', { text: page.title }),
      node('span', { className: 'proof-revision', text: '修订 ' + page.revision })
    ]),
    body
  ]);
}

function replacePages(host, pages) {
  const fragment = document.createDocumentFragment();
  for (const page of pages) fragment.append(renderPage(page));
  host.replaceChildren(fragment);
}

function jumpIn(host, id, line) {
  const page = [...host.children].find((entry) => entry.dataset.section === id);
  if (!page) return false;
  const target = line ? page.querySelector('[data-line="' + line + '"]') : page;
  if (!target) return false;
  host.scrollTop = target.offsetTop - host.offsetTop;
  return true;
}

function pressStatus(pinned, summary) {
  const revision = Math.max(...Object.values(summary.revisions));
  return (pinned ? '已固定' : '跟随编辑') + ' · 修订 ' + revision + ' · '
    + sizeLabel(summary.pageCount, '页') + ' · ' + sizeLabel(summary.glyphs, '字');
}

export class ProofPanes {
  #draftHost;
  #formalHost;
  #indicator;
  #pin;
  #pinned = null;

  constructor({ draft, formal, indicator, pin }) {
    this.#draftHost = draft;
    this.#formalHost = formal;
    this.#indicator = indicator;
    this.#pin = pin;
    this.reset();
  }

  reset() {
    this.#pinned = null;
    setPressed(this.#pin, false);
    this.#pin.textContent = '固定定稿校样';
  }

  renderCandidate(sections, rounds) {
    const startedAt = performance.now();
    const layout = candidatesAtEnd(sections, Array.isArray(rounds) ? rounds : [rounds]);
    replacePages(this.#draftHost, layout);
    const text = this.#draftHost.querySelector('.proof-candidate')?.textContent || '';
    const paragraphCount = this.#draftHost.querySelectorAll('.proof-line').length;
    return { workMs: performance.now() - startedAt, text, paragraphCount };
  }

  renderFormal(sections) {
    const layout = layoutDocument(sections);
    const current = summaryFor(sections, layout);
    if (!this.#pinned) replacePages(this.#formalHost, layout);
    this.#indicator.textContent = pressStatus(Boolean(this.#pinned), current);
  }

  togglePin(sections) {
    this.#pinned = this.#pinned ? null : sections;
    setPressed(this.#pin, Boolean(this.#pinned));
    this.#pin.textContent = this.#pinned ? '恢复跟随' : '固定定稿校样';
    this.renderFormal(sections);
    return Boolean(this.#pinned);
  }

  jumpFormal(id, line) {
    return jumpIn(this.#formalHost, id, line);
  }

  jumpCandidate(id, line) {
    return jumpIn(this.#draftHost, id, line);
  }
}
