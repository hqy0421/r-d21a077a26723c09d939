import { button, node, replaceList } from '../app/dom.js';

function clipRow(entry) {
  const visit = node('button', {
    className: 'row-button',
    attrs: { 'data-open-clip': entry.id, type: 'button' }
  }, [
    node('strong', { text: entry.text }),
    node('small', { text: entry.title + ' · 修订 ' + entry.revision + ' · 第 ' + entry.line + ' 行' })
  ]);
  const remove = button('remove-' + entry.id, '移除');
  remove.dataset.removeClip = entry.id;
  return node('li', { className: 'split-row' }, [visit, remove]);
}

function annotationRow(entry, location) {
  const visit = node('button', {
    className: 'row-button',
    attrs: { 'data-open-annotation': entry.id, type: 'button' }
  }, [
    node('strong', { text: entry.note }),
    node('small', { text: '第 ' + location.line + ' 行 · ' + location.preview.selected }),
    node('small', {
      className: location.matches ? '' : 'warning',
      text: location.matches ? '原句相符' : '原句已变'
    })
  ]);
  const remove = button('remove-' + entry.id, '移除');
  remove.dataset.removeAnnotation = entry.id;
  return node('li', { className: 'split-row' }, [visit, remove]);
}

function signRow(entry) {
  return node('li', { className: 'sign-row', attrs: { 'data-section': entry.section } }, [
    node('strong', { text: entry.title }),
    node('span', {
      className: entry.signed ? 'signed' : 'unsigned',
      text: entry.signed ? '已核样 · 修订 ' + entry.approval.revision : '待核样'
    })
  ]);
}

export class ReviewPanel {
  #ui;
  #read;
  #jump;

  constructor(ui, read, jump) {
    this.#ui = ui;
    this.#read = read;
    this.#jump = jump;
    ui.clips.addEventListener('click', (event) => this.actOnClip(event));
    ui.annotations.addEventListener('click', (event) => this.actOnMargin(event));
  }

  actOnClip(event) {
    const data = this.#read();
    const remove = event.target.closest('[data-remove-clip]');
    if (remove) {
      data.clips.remove(remove.dataset.removeClip);
      this.render();
      return;
    }
    const open = event.target.closest('[data-open-clip]');
    const clip = open && data.clips.get(open.dataset.openClip);
    if (!clip) return;
    this.#jump(clip.section, { start: clip.from, end: clip.to });
    this.feedback('已打开节选位置');
  }

  actOnMargin(event) {
    const data = this.#read();
    const remove = event.target.closest('[data-remove-annotation]');
    if (remove) {
      data.margins.remove(remove.dataset.removeAnnotation);
      this.render();
      return;
    }
    const open = event.target.closest('[data-open-annotation]');
    if (!open) return;
    const section = data.manuscript.active;
    const entry = data.margins.forSection(section.id).find((item) => item.id === open.dataset.openAnnotation);
    if (!entry) return;
    this.#jump(section.id, data.margins.locate(entry, section));
    this.feedback('已定位眉注');
  }

  feedback(message) {
    this.#ui.state.textContent = message;
  }

  render() {
    const data = this.#read();
    if (!data.manuscript) return;
    const active = data.manuscript.active;
    replaceList(this.#ui.approvals, data.approvals.list(data.manuscript), signRow, '暂无核样记录。');
    replaceList(this.#ui.clips, data.clips.list(), clipRow, '暂无节选。');
    replaceList(this.#ui.annotations, data.margins.forSection(active.id),
      (entry) => annotationRow(entry, data.margins.locate(entry, active)), '本节暂无眉注。');
  }
}
