import { loadExample } from '../samples/manuscripts.js';
import { Manuscript } from '../document/manuscript.js';
import { EditHistory } from '../document/history.js';
import { Marginalia } from '../document/annotations.js';
import { ProofApprovals } from '../review/approvals.js';
import { ProofClips, copyExcerpt } from '../review/clips.js';
import { DraftShelf } from '../review/drafts.js';
import { deliveryChecklist, downloadReport, downloadText, revisionSheet } from '../review/delivery.js';

export class Workspace {
  #ui;
  #editor;
  #shelf;
  #review;
  #journal;
  #onOpen;

  constructor(ui, readEditing, review, journal, onOpen) {
    this.#ui = ui;
    this.#editor = readEditing;
    this.#shelf = new DraftShelf(window.localStorage);
    this.#review = review;
    this.#journal = journal;
    this.#onOpen = onOpen;
    this.data = null;
    this.bind();
  }

  bind() {
    const workspace = this.#ui.workspace.controls;
    workspace.sample.addEventListener('change', () => this.openExample());
    workspace.reset.addEventListener('click', () => this.openExample());
    workspace.save.addEventListener('click', () => this.save());
    workspace.openSaved.addEventListener('click', () => this.reopen());

    const editor = this.#ui.editor.controls;
    editor.copy.addEventListener('click', () => this.copySelection());
    editor.collect.addEventListener('click', () => this.collect());

    const review = this.#ui.review.controls;
    review.mark.addEventListener('click', () => this.approve(false));
    review.markAll.addEventListener('click', () => this.approve(true));
    review.text.addEventListener('click', () => this.exportText());
    review.checklist.addEventListener('click', () => this.exportChecklist());
    review.revisions.addEventListener('click', () => this.exportRevisions());
    review.handoff.addEventListener('click', () => this.exportHandoff());

    const recording = this.#ui.recording.controls;
    recording.export.addEventListener('click', () => this.exportRecording());
    recording.exportGroup.addEventListener('click', () => this.exportGrouped());
    recording.addMarker.addEventListener('click', () => this.addMarker());
    recording.returnTo.addEventListener('click', () => this.returnToCandidate());
  }

  get manuscript() {
    return this.data.manuscript;
  }

  openExample() {
    const example = loadExample(this.#ui.workspace.controls.sample.value);
    this.open(example, null, '已打开合成样稿。');
  }

  open(example, active, message) {
    const manuscript = new Manuscript(example);
    if (active) manuscript.select(active);
    this.data = {
      manuscript,
      history: new EditHistory(),
      approvals: new ProofApprovals(),
      clips: new ProofClips(),
      margins: new Marginalia()
    };
    this.setWorkspaceStatus(message);
    this.#onOpen();
  }

  setWorkspaceStatus(message) {
    this.#ui.workspace.controls.status.textContent = message;
  }

  save() {
    const result = this.#shelf.write(this.manuscript, this.#editor().text);
    this.setWorkspaceStatus(result.ok ? '工作稿已保存在此浏览器。' : result.reason);
    return result.ok;
  }

  reopen() {
    const example = loadExample(this.#ui.workspace.controls.sample.value);
    const result = this.#shelf.read(example);
    if (!result.ok) {
      this.setWorkspaceStatus(result.reason);
      return false;
    }
    this.open(result.manuscript, result.active, '已重开本机工作稿。');
    return true;
  }

  async copySelection() {
    const editor = this.#editor();
    const range = editor.range;
    const text = editor.text.slice(range.start, range.end);
    const ok = await copyExcerpt(navigator.clipboard, text);
    editor.feedback(ok ? '节选已复制。' : '没有可复制的节选或剪贴板不可用。');
    return ok;
  }

  collect() {
    const editor = this.#editor();
    const clip = this.data.clips.collect(this.manuscript.active, editor.text, editor.range);
    if (!clip) {
      editor.feedback('请先选择要收藏的文字。');
      return false;
    }
    editor.feedback('已收藏 ' + clip.title + ' 的节选。');
    this.#review.render();
    return true;
  }

  approve(all) {
    const selected = all ? this.manuscript.sections() : [this.manuscript.active];
    const entries = this.data.approvals.approve(this.manuscript, selected);
    this.#editor().renderRail();
    this.#review.render();
    this.#review.feedback('已确认 ' + entries.map((entry) => entry.title + ' 修订 ' + entry.revision).join('、'));
    return entries.length > 0;
  }

  exportText() {
    downloadText(this.manuscript, this.#editor().text);
    this.#review.feedback('定稿文字下载已发出。');
  }

  exportChecklist() {
    downloadReport(this.manuscript, '核样清单', deliveryChecklist(this.manuscript, this.data.approvals));
    this.#review.feedback('核样清单下载已发出。');
  }

  exportRevisions() {
    downloadReport(this.manuscript, '修改单', revisionSheet(this.manuscript, this.#journal));
    this.#review.feedback('修改单下载已发出。');
  }

  exportHandoff() {
    const report = {
      manuscript: this.manuscript.id,
      clips: this.data.clips.evidence(this.manuscript),
      marginNotes: this.data.margins.evidence(this.manuscript)
    };
    downloadReport(this.manuscript, '节选与眉注', report);
    this.#review.feedback('节选与眉注下载已发出。');
  }

  exportRecording() {
    downloadReport(this.manuscript, '录制', this.#journal.recording());
    this.#ui.recording.controls.interaction.textContent = '录制下载已发出。';
  }

  exportGrouped() {
    downloadReport(this.manuscript, '分节采样', this.#journal.sectionHandoff(this.manuscript));
    this.#ui.recording.controls.interaction.textContent = '分节采样下载已发出。';
  }

  addMarker() {
    const ui = this.#ui.recording.controls;
    const message = ui.marker.value.trim();
    if (!message) {
      ui.interaction.textContent = '请填写复盘标记。';
      return false;
    }
    this.#journal.mark(this.manuscript.active, message, this.#editor().range);
    ui.marker.value = '';
    ui.interaction.textContent = '复盘标记已记入录制。';
    return true;
  }

  returnToCandidate() {
    const sample = this.#journal.latestCandidate();
    const known = sample && this.manuscript.has(sample.section) ? this.manuscript.find(sample.section) : null;
    const ok = this.#editor().restoreLocation(sample);
    this.#ui.recording.controls.interaction.textContent = ok
      ? (known ? '已定位「' + known.title + '」的候选位置。' : '定位命令已执行。')
      : '没有可定位的候选。';
  }
}
