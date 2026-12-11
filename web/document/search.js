import { excerpt, lineAt, splitLines } from './text.js';

function spans(text, query, matchCase, limit) {
  if (!query || limit <= 0) return [];
  const flags = matchCase ? 'gu' : 'giu';
  const literal = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const count = [];
  for (const hit of text.matchAll(new RegExp(literal, flags))) {
    count.push({ from: hit.index, to: hit.index + hit[0].length });
    if (count.length === limit) break;
  }
  return count;
}

export function findInDraft(sections, query, { matchCase = false, limit = 80 } = {}) {
  const lookup = String(query).trim();
  const matches = [];
  if (!lookup) return matches;
  for (const section of sections) {
    const found = spans(section.text, lookup, matchCase, limit - matches.length);
    if (found.length === 0) continue;
    const lines = splitLines(section.text);
    for (const hit of found) {
      const paragraph = lineAt(lines, hit.from);
      matches.push({
        section: section.id,
        title: section.title,
        revision: section.revision,
        line: paragraph.index + 1,
        from: hit.from,
        to: hit.to,
        excerpt: excerpt(section.text, hit.from, hit.to)
      });
    }
    if (matches.length >= limit) break;
  }
  return matches;
}

export function sectionForLookup(manuscript, editorValue) {
  return manuscript.sections().map((section) =>
    section.id === manuscript.activeId ? { ...section, text: editorValue } : section);
}

export function wordsAround(searchHit) {
  const { beginsHere, left, selected, right, endsHere } = searchHit.excerpt;
  return {
    prefix: (beginsHere ? '' : '…') + left,
    match: selected,
    suffix: right + (endsHere ? '' : '…')
  };
}
