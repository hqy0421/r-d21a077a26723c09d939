const graphemeSegmenter = new Intl.Segmenter('zh-Hans', { granularity: 'grapheme' });

export function normalizeLineBreaks(value) {
  return String(value).replace(/\r\n?/g, '\n');
}

export function rangeWithin(text, start, end = start, direction = 'none') {
  const from = boundOffset(text, start);
  const to = boundOffset(text, end);
  const validDirection = ['forward', 'backward', 'none'].includes(direction) ? direction : 'none';
  return { start: Math.min(from, to), end: Math.max(from, to), direction: validDirection };
}

export function boundOffset(text, offset) {
  return Math.max(0, Math.min(text.length, Number.isFinite(offset) ? Math.trunc(offset) : 0));
}

export function readRange(editor) {
  return rangeWithin(editor.value, editor.selectionStart, editor.selectionEnd, editor.selectionDirection);
}

export function applyRange(editor, range) {
  const safe = rangeWithin(editor.value, range.start, range.end, range.direction);
  editor.setSelectionRange(safe.start, safe.end, safe.direction);
  return safe;
}

export function splitLines(text) {
  const paragraphs = [];
  let from = 0;
  for (const value of normalizeLineBreaks(text).split('\n')) {
    const to = from + value.length;
    paragraphs.push({ index: paragraphs.length, from, to, value });
    from = to + 1;
  }
  return paragraphs;
}

export function lineAt(lines, offset) {
  let low = 0;
  let high = Math.max(0, lines.length - 1);
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (lines[mid].from > offset) high = mid - 1;
    else low = mid;
  }
  return lines[low];
}

export function changeSpan(before, after) {
  let from = 0;
  let oldTo = before.length;
  let newTo = after.length;
  while (from < oldTo && from < newTo && before[from] === after[from]) from += 1;
  while (oldTo > from && newTo > from && before[oldTo - 1] === after[newTo - 1]) {
    oldTo -= 1;
    newTo -= 1;
  }
  return { from, oldTo, newTo, removed: before.slice(from, oldTo), inserted: after.slice(from, newTo) };
}

export function excerpt(text, from, to, radius = 16) {
  const span = rangeWithin(text, from, to);
  const head = Math.max(0, span.start - radius);
  const tail = Math.min(text.length, span.end + radius);
  return {
    left: text.slice(head, span.start),
    selected: text.slice(span.start, span.end),
    right: text.slice(span.end, tail),
    beginsHere: head === 0,
    endsHere: tail === text.length
  };
}

export function countText(text) {
  let glyphs = 0;
  let ink = 0;
  for (const { segment } of graphemeSegmenter.segment(text)) {
    glyphs += 1;
    if (segment.trim()) ink += 1;
  }
  return { glyphs, ink, paragraphs: splitLines(text).length };
}

export function safeName(value) {
  return String(value).normalize('NFC').replace(/[^\p{Letter}\p{Number}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '').slice(0, 60) || 'composition';
}
