import { normalizeLineBreaks } from '../document/text.js';

const schema = 1;

function validSection(row) {
  return row && typeof row.id === 'string'
    && typeof row.text === 'string'
    && Number.isSafeInteger(row.revision)
    && row.revision >= 0;
}

export class DraftShelf {
  #store;
  #prefix;

  constructor(store, prefix = 'composition-desk') {
    this.#store = store;
    this.#prefix = prefix;
  }

  key(id) {
    return this.#prefix + ':draft:' + id;
  }

  write(manuscript, editorText) {
    const data = {
      schema,
      id: manuscript.id,
      active: manuscript.activeId,
      savedAt: new Date().toISOString(),
      sections: manuscript.sections().map((section) => ({
        id: section.id,
        revision: section.revision,
        text: section.id === manuscript.activeId ? editorText : section.text
      }))
    };
    try {
      this.#store.setItem(this.key(manuscript.id), JSON.stringify(data));
      return { ok: true, savedAt: data.savedAt };
    } catch {
      return { ok: false, reason: '当前浏览器未能保存工作稿。' };
    }
  }

  read(example) {
    try {
      const data = JSON.parse(this.#store.getItem(this.key(example.id)));
      if (!data) return { ok: false, reason: '还没有本机工作稿。' };
      if (!this.valid(data, example)) return { ok: false, reason: '工作稿结构与当前样稿不一致。' };
      return {
        ok: true,
        active: data.active,
        savedAt: data.savedAt,
        manuscript: {
          ...example,
          sections: example.sections.map((section) => {
            const draft = data.sections.find((candidate) => candidate.id === section.id);
            return { ...section, text: normalizeLineBreaks(draft.text), revision: draft.revision };
          })
        }
      };
    } catch {
      return { ok: false, reason: '当前浏览器未能读取工作稿。' };
    }
  }

  valid(data, example) {
    if (data.schema !== schema || data.id !== example.id || !Array.isArray(data.sections)) return false;
    if (data.sections.length !== example.sections.length) return false;
    if (!data.sections.every(validSection) || typeof data.savedAt !== 'string') return false;
    const identifiers = new Set(data.sections.map((row) => row.id));
    return identifiers.has(data.active) && example.sections.every((row) => identifiers.has(row.id));
  }

}
