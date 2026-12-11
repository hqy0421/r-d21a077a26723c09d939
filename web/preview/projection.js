import { countText, splitLines } from '../document/text.js';

export function layoutDocument(sections) {
  return sections.map((section) => ({
    id: section.id,
    title: section.title,
    revision: section.revision,
    stats: countText(section.text),
    lines: splitLines(section.text)
  }));
}

export function candidateAtEnd(sections, sectionId, candidate) {
  const layout = layoutDocument(sections);
  if (!candidate?.text) return layout;
  return layout.map((section) => section.id === sectionId ? {
    ...section,
    candidate: candidate.text
  } : section);
}

export function pageCount(layout) {
  return layout.reduce((count, page) => count + Math.max(1, Math.ceil(page.lines.length / 24)), 0);
}

export function summaryFor(sections, layout) {
  return {
    revisions: Object.fromEntries(sections.map((section) => [section.id, section.revision])),
    sectionCount: sections.length,
    pageCount: pageCount(layout),
    glyphs: layout.reduce((count, page) => count + page.stats.ink, 0)
  };
}
