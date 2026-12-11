import { node } from '../app/dom.js';

export class CandidateCard {
  #editor;
  #host;
  #card;
  #heading;
  #word;
  #details;
  #current = null;
  #observer;

  constructor(editor, host) {
    this.#editor = editor;
    this.#host = host;
    this.#word = node('strong', { id: 'floating-word' });
    this.#heading = node('span', { className: 'field-label', text: '原生候选' });
    this.#details = node('small', { id: 'floating-details' });
    this.#card = node('aside', { id: 'floating-candidate', className: 'floating-candidate' }, [
      this.#heading, this.#word, this.#details
    ]);
    this.#card.hidden = true;
    host.append(this.#card);
    this.#observer = new ResizeObserver(() => this.place());
    this.#observer.observe(host);
    editor.addEventListener('scroll', () => this.place(), { passive: true });
  }

  render(candidate, sectionTitle, visible = true) {
    this.#current = candidate;
    this.#card.hidden = !candidate?.text || !visible;
    if (this.#card.hidden) return;
    this.#word.textContent = candidate.text;
    this.#details.textContent = sectionTitle + ' · ' + (candidate.range.start + 1) + ' 位';
    this.place();
  }

  place() {
    if (!this.#current?.text) return;
    const width = this.#host.clientWidth;
    const maxLeft = Math.max(0, width - this.#card.offsetWidth - 8);
    this.#card.style.left = Math.min(12, maxLeft) + 'px';
    this.#card.style.top = (this.#editor.offsetTop + 15) + 'px';
  }

}
