import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { serve } from '../tools/serve.mjs';
import { openChromium } from './chromium.mjs';

let server;
let chromium;

before(async () => {
  server = await serve();
  chromium = await openChromium();
});

after(async () => {
  if (chromium) await chromium.close();
  if (server) await server.close();
});

function selectText(start, end = start) {
  return '(() => {const el = document.querySelector("#editor"); el.focus(); el.setSelectionRange('
    + start + ', ' + end + '); return el.value;})()';
}

test('Chromium generates trusted candidate updates and retains a separate formal preview', async () => {
  const page = await chromium.page(server.url);
  try {
    await page.evaluate('window.imeEvents = []; for (const type of ["compositionstart","compositionupdate","compositionend"]) document.querySelector("#editor").addEventListener(type, e => imeEvents.push({type:e.type,text:e.data,native:e.isTrusted}));');
    const original = await page.evaluate(selectText(0));
    await page.compose('河');
    await page.until('document.querySelector(".proof-candidate")?.textContent === "河"');
    assert.equal(await page.evaluate('document.querySelector("#formal-proof .proof-line").textContent.startsWith("春潮")'), true);
    await page.compose('河口');
    await page.until('document.querySelector(".proof-candidate")?.textContent === "河口"');
    await page.insert('河口');
    await page.until('document.querySelector("#formal-proof .proof-line").textContent.startsWith("河口春潮")');
    assert.equal(await page.evaluate('document.querySelector("#editor").value'), '河口' + original);
    const events = await page.evaluate('imeEvents');
    assert.equal(events[0].type, 'compositionstart');
    assert.ok(events.some((event) => event.type === 'compositionend' && event.text === '河口'));
    assert.ok(events.filter((event) => event.type !== 'compositionend').every((event) => event.native), JSON.stringify(events));
  } finally {
    await page.close();
  }
});

test('opening a long sample reports real candidate frame timing and request transfer', async () => {
  const page = await chromium.page(server.url);
  try {
    await page.evaluate('document.querySelector("#sample").value="long"; document.querySelector("#sample").dispatchEvent(new Event("change"));');
    await page.evaluate(selectText(4));
    await page.compose('长稿');
    await page.until('document.querySelector("#frame-rows [data-frame-event]")');
    const metrics = await page.evaluate('({count:document.querySelectorAll("#candidate-proof .proof-line").length, prompt:document.querySelector("#preview-meter").textContent, entries:performance.getEntriesByType("resource").filter(e => e.name.includes("/input/")).map(e => ({url:e.name,bytes:e.encodedBodySize}))})');
    assert.equal(metrics.count, 353);
    assert.match(metrics.prompt, /含候选.*ms/);
    assert.ok(metrics.entries.some((entry) => entry.url.endsWith('/input/session.js') && entry.bytes > 0));
    await page.compose('');
  } finally {
    await page.close();
  }
});

test('selected sample accepts ordinary edits and stores them across reuse', async () => {
  const page = await chromium.page(server.url);
  try {
    await page.evaluate(selectText(0));
    await page.insert('复校。');
    await page.until('document.querySelector("#formal-proof .proof-line").textContent.startsWith("复校。")');
    await page.click('#save-draft');
    await page.click('#reset-sample');
    assert.equal(await page.evaluate('document.querySelector("#editor").value.startsWith("复校。")'), false);
    await page.click('#open-draft');
    assert.equal(await page.evaluate('document.querySelector("#editor").value.startsWith("复校。")'), true);
  } finally {
    await page.close();
  }
});

test('a pending candidate stays under its own section when the reader changes sections', async () => {
  const page = await chromium.page(server.url);
  try {
    await page.evaluate(selectText(0));
    await page.compose('河');
    await page.until('document.querySelector("#candidate-proof .proof-candidate")?.textContent === "河"');
    assert.equal(await page.evaluate(
      'document.querySelector("#candidate-proof [data-section=\\"foreword\\"] .proof-candidate")?.textContent'), '河');

    await page.click('[data-open-section="map"]');
    await page.frames(2);
    assert.equal(await page.evaluate('document.querySelector("#active-title").textContent'), '旧图层');
    const switched = await page.evaluate(`({
      editor: document.querySelector('#editor').value,
      card: document.querySelector('#floating-candidate').hidden,
      candidate: document.querySelector('#candidate-proof [data-section="foreword"] .proof-candidate')?.textContent,
      mapCandidate: document.querySelector('#candidate-proof [data-section="map"] .proof-candidate')?.textContent || null
    })`);
    assert.equal(switched.editor.startsWith('档案员'), true);
    assert.equal(switched.card, true);
    assert.equal(switched.candidate, '河');
    assert.equal(switched.mapCandidate, null);

    // Completing the IME round now must land in the section where it began.
    await page.insert('河');
    await page.frames(3);
    const state = await page.evaluate(`({
      value: document.querySelector('#editor').value,
      map: [...document.querySelectorAll('#formal-proof [data-section]')]
        .find(p => p.dataset.section === 'map').querySelector('.proof-line').textContent,
      foreword: [...document.querySelectorAll('#formal-proof [data-section]')]
        .find(p => p.dataset.section === 'foreword').querySelector('.proof-line').textContent,
      candidate: document.querySelector('#candidate-proof .proof-candidate')?.textContent || null
    })`);
    assert.equal(state.value, switched.editor);
    assert.equal(state.map.startsWith('档案员'), true);
    assert.equal(state.foreword.startsWith('河春潮'), true);
    assert.equal(state.candidate, null);
  } finally {
    await page.close();
  }
});
