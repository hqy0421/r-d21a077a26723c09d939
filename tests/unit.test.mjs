import test from 'node:test';
import assert from 'node:assert/strict';
import { loadExample } from '../web/samples/manuscripts.js';
import { Manuscript } from '../web/document/manuscript.js';
import { changeSpan, countText, rangeWithin, splitLines } from '../web/document/text.js';
import { EditHistory } from '../web/document/history.js';
import { findInDraft } from '../web/document/search.js';
import { Marginalia } from '../web/document/annotations.js';
import { ProofClips } from '../web/review/clips.js';
import { DraftShelf } from '../web/review/drafts.js';
import { ProofApprovals } from '../web/review/approvals.js';
import { deliveryChecklist, formatManuscript } from '../web/review/delivery.js';
import { compareCompositions, compareRows } from '../web/diagnostics/comparison.js';
import { summarizeWindow } from '../web/diagnostics/recording-review.js';
import { applicationRequests } from '../web/preview/measure.js';

test('sample selection and commits keep each section independent', () => {
  const manuscript = new Manuscript(loadExample('short'));
  const previous = manuscript.active;
  const change = manuscript.commit('合成稿\r\n下一行', 'input', { start: 3, end: 3 });
  assert.equal(change.previous, previous);
  assert.equal(change.current.revision, 1);
  assert.equal(change.current.text, '合成稿\n下一行');
  assert.equal(manuscript.commit(change.current.text, 'input', { start: 0, end: 0 }), null);
  manuscript.select('map');
  const second = manuscript.commit('图录', 'input', { start: 1, end: 999 });
  assert.deepEqual(second.range, { start: 1, end: 2, direction: 'none' });
  assert.equal(second.current.revision, 2);
  assert.equal(manuscript.find('foreword').text, '合成稿\n下一行');
});

test('range, difference, and line coordinates match textarea offsets', () => {
  assert.deepEqual(changeSpan('桥边青灯照路', '桥边红灯照路'),
    { from: 2, oldTo: 3, newTo: 3, removed: '青', inserted: '红' });
  assert.deepEqual(rangeWithin('春潮', 12, -1, 'backward'), { start: 0, end: 2, direction: 'backward' });
  assert.deepEqual(splitLines('起\n\n终').map(({ from, to }) => [from, to]), [[0, 1], [2, 2], [3, 4]]);
  assert.equal(countText('人👩‍🔬\n').ink, 2);
});

test('editing history keeps directional selections and separate stacks', () => {
  const manuscript = new Manuscript(loadExample('short'));
  const history = new EditHistory(3);
  const initial = { start: 3, end: 5, direction: 'backward' };
  history.rememberRange(manuscript.active, initial);
  history.record(manuscript.active, '刚完成的修改', { start: 2, end: 3 }, '普通输入');
  assert.deepEqual(history.undo(manuscript.active).range, initial);
  assert.equal(history.redo(manuscript.active).text, '刚完成的修改');
  assert.deepEqual(history.counts(manuscript.find('map')), { undo: 0, redo: 0 });
});

test('literal search retains repeated matches and revision', () => {
  const sections = [{ id: 'a', title: '样稿', revision: 9, text: 'A.*\na.*' }];
  const hits = findInDraft(sections, 'a.*');
  assert.deepEqual(hits.map(({ revision, line, from, to }) => ({ revision, line, from, to })), [
    { revision: 9, line: 1, from: 0, to: 3 },
    { revision: 9, line: 2, from: 4, to: 7 }
  ]);
  assert.equal(findInDraft(sections, 'a.*', { matchCase: true }).length, 1);
});

test('annotation, excerpt, and signature have inspectable origins', () => {
  const manuscript = new Manuscript(loadExample('short'));
  const active = manuscript.active;
  const margins = new Marginalia();
  const clips = new ProofClips();
  const approvals = new ProofApprovals();
  const annotation = margins.add(active, { start: 0, end: 2 }, '标题字');
  const clip = clips.collect(active, active.text, { start: 0, end: 2 });
  assert.equal(annotation.quotation, '春潮');
  assert.equal(clip.surroundings.selected, '春潮');
  assert.equal(margins.locate(annotation, active).matches, true);
  assert.equal(clips.evidence(manuscript)[0].currentText, '春潮');
  assert.equal(deliveryChecklist(manuscript, approvals).ready, false);
  approvals.approve(manuscript, manuscript.sections());
  assert.equal(deliveryChecklist(manuscript, approvals).ready, true);
  assert.match(formatManuscript(manuscript, active.text), /〔夜间校读〕[\s\S]+〔旧图层〕/);
});

test('workspace draft validates sample membership', () => {
  const store = new Map();
  const shelf = new DraftShelf({
    getItem: (key) => store.get(key),
    setItem: (key, value) => store.set(key, value)
  });
  const sample = loadExample('short');
  const manuscript = new Manuscript(sample);
  assert.equal(shelf.read(sample).ok, false);
  manuscript.select('map');
  assert.equal(shelf.write(manuscript, '可回读\n的新工作稿').ok, true);
  const read = shelf.read(sample);
  assert.equal(read.active, 'map');
  assert.equal(read.manuscript.sections[1].text, '可回读\n的新工作稿');
  store.set(shelf.key('short'), '{"schema":1,"id":"short","sections":[]}');
  assert.equal(shelf.read(sample).ok, false);
});

test('comparison pairs complete sequences and handles missing timing', () => {
  const events = [
    { session: 1, type: 'compositionstart', atMs: 2, section: 'a' },
    { session: 1, type: 'compositionupdate', atMs: 3, section: 'a', value: '何' },
    { session: 1, type: 'compositionend', atMs: 7, section: 'a', value: '河' },
    { session: 2, type: 'compositionstart', atMs: 8, section: 'a' }
  ];
  const rows = compareCompositions(events, [{ session: 1, fromEventMs: 4 }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].elapsedMs, 5);
  assert.equal(rows[0].p95Ms, 4);
  assert.equal(compareRows(rows[0], { ...rows[0], p95Ms: null }).tailDeltaMs, null);
});

test('recording summaries keep sections and browser trust explicit', () => {
  const events = [
    { serial: 1, section: 'a', session: 2, atMs: 1, native: true },
    { serial: 2, section: 'b', session: null, atMs: 4, native: false },
    { serial: 3, section: 'a', session: 3, atMs: 12, native: true }
  ];
  const frames = [{ event: 1, fromEventMs: 8 }, { event: 3, fromEventMs: 2 }];
  const stats = summarizeWindow({ fromMs: 0, throughMs: 5 }, events, frames);
  assert.equal(stats.eventCount, 2);
  assert.equal(stats.trustedCount, 1);
  assert.equal(stats.sessionCount, 1);
  assert.equal(stats.meanMs, 8);
  assert.deepEqual(stats.countsBySection, [['a', 1], ['b', 1]]);
});

test('resource report includes same-origin module and style transfers', () => {
  const origin = 'http://127.0.0.1:4173';
  const rows = applicationRequests([
    { name: origin + '/input/session.js', duration: 2.891, encodedBodySize: 70, transferSize: 370 },
    { name: origin + '/asset-manifest.json', duration: 1 },
    { name: 'http://127.0.0.1:4174/script.js', duration: 7 }
  ], origin);
  assert.deepEqual(rows, [{
    group: '合成输入', path: 'input/session.js', durationMs: 2.89,
    encodedBytes: 70, transferredBytes: 370
  }]);
});
