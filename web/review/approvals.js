export class ProofApprovals {
  #records = new Map();
  #serial = 0;

  approve(manuscript, sections, method = '工作台') {
    const records = [];
    for (const section of sections) {
      const entry = Object.freeze({
        section: section.id,
        title: section.title,
        revision: section.revision,
        document: manuscript.id,
        ordinal: ++this.#serial,
        method
      });
      this.#records.set(section.id, entry);
      records.push(entry);
    }
    return records;
  }

  lookup(section) {
    return this.#records.get(section) || null;
  }

  list(manuscript) {
    return manuscript.sections().map((section) => {
      const approval = this.lookup(section.id);
      return {
        section: section.id,
        title: section.title,
        currentRevision: section.revision,
        signed: Boolean(approval),
        approval
      };
    });
  }
}
