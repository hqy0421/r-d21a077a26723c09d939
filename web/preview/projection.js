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

export function candidatesAtEnd(sections, rounds) {
  const layout = layoutDocument(sections);
  if (!rounds?.length) return layout;
  const bySection = new Map();
  for (const round of rounds) {
    if (round?.text) bySection.set(round.section, round.text);
  }
  if (bySection.size === 0) return layout;
  return layout.map((section) => bySection.has(section.id)
    ? { ...section, candidate: bySection.get(section.id) }
    : section);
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
