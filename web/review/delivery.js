import { safeName } from '../document/text.js';

function encodeJson(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

function download(name, type, value) {
  const blob = new Blob([value], { type });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function formatManuscript(manuscript, activeText) {
  const lines = [manuscript.title, ''];
  for (const section of manuscript.sections()) {
    lines.push('〔' + section.title + '〕');
    lines.push(section.id === manuscript.activeId ? activeText : section.text, '');
  }
  return lines.join('\n');
}

export function deliveryChecklist(manuscript, approvals) {
  const sections = approvals.list(manuscript);
  return {
    schema: 1,
    manuscript: manuscript.id,
    title: manuscript.title,
    ready: sections.every((section) => section.signed),
    sections
  };
}

export function revisionSheet(manuscript, journal) {
  const rows = journal.allEvents().filter((event) =>
    event.type === 'compositionupdate' || event.type === 'compositionend');
  return {
    manuscript: manuscript.id,
    entries: rows.map((entry) => ({
      section: entry.section,
      revision: entry.revision,
      text: entry.value,
      stage: entry.type === 'compositionend' ? '已结束' : '候选',
      sequence: entry.serial
    }))
  };
}

export function downloadText(manuscript, editorText) {
  download(safeName(manuscript.title) + '-定稿.txt', 'text/plain;charset=utf-8',
    formatManuscript(manuscript, editorText));
}

export function downloadReport(manuscript, label, value) {
  download(safeName(manuscript.title) + '-' + label + '.json', 'application/json;charset=utf-8', encodeJson(value));
}
