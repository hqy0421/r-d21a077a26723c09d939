import { ensure } from './dom.js';
import { createDesk } from './layout.js';
import { EditingFlow } from './editing.js';
import { Workspace } from './workspace.js';
import { SearchPanel } from '../document/search-panel.js';
import { bindDeskKeys, preserveEditorFocus } from '../input/controls.js';
import { ProofPanes } from '../preview/panes.js';
import { PreviewMeter } from '../preview/measure.js';
import { ChromiumClock } from '../diagnostics/clock.js';
import { InputJournal } from '../diagnostics/journal.js';
import { FrameConductor } from '../diagnostics/conductor.js';
import { RecordingPanel } from '../diagnostics/recording-panel.js';
import { FramePanel } from '../diagnostics/frame-panel.js';
import { RecordingReview } from '../diagnostics/recording-review.js';
import { ComparisonPanel } from '../diagnostics/comparison-panel.js';
import { ReviewPanel } from '../review/review-panel.js';

const ui = createDesk(ensure('desk'));
const clock = new ChromiumClock();
const journal = new InputJournal(clock);
const proofs = new ProofPanes(ui.proofs.controls);
const meter = new PreviewMeter(ui.proofs.controls.meter);
const review = new ReviewPanel(ui.review.controls, read, jump);
const search = new SearchPanel(ui.search.controls, ui.editor.controls.text, () => workspace.manuscript, jump);
const conductor = new FrameConductor(clock, journal, renderCandidate);
new RecordingPanel(journal, ui.recording.controls);
new FramePanel(ui.recording.controls.metrics, journal);
new RecordingReview(journal, ui.recording.controls, jump);
new ComparisonPanel(journal, ui.comparison.controls);

const editing = new EditingFlow(ui.editor, read, {
  event: (entry) => journal.record(entry),
  requestPreview,
  candidate: candidateChanged,
  committed: committedChange,
  section: sectionChanged,
  review: () => review.render()
});

const workspace = new Workspace(ui, () => editing, review, journal, opened);

function read() {
  return workspace.data;
}

function jump(id, range) {
  const sections = workspace.manuscript.sections();
  if (!sections.some((section) => section.id === id)) return false;
  const ok = editing.select(id, range);
  if (ok) {
    const line = workspace.manuscript.find(id).text.slice(0, range.start).split('\n').length;
    proofs.jumpFormal(id, line);
    proofs.jumpCandidate(id, line);
  }
  return ok;
}

function opened() {
  journal.clear();
  proofs.reset();
  search.clear();
  editing.load();
  conductor.reset(() => editing.pending);
  const manuscript = workspace.manuscript;
  proofs.renderFormal(manuscript.sections());
  conductor.flush();
  review.render();
  review.feedback('可添加眉注、收藏节选或确认当前校样。');
}

function renderCandidate(rounds) {
  const manuscript = workspace.manuscript;
  const render = proofs.renderCandidate(manuscript.sections(), rounds);
  meter.candidatePaint(render);
  const detail = render.text ? '待确认 · ' + render.text : '未出现待确认文字';
  ui.proofs.controls.candidateStatus.textContent = detail;
  if (rounds.some((round) => round?.text) && search.active) search.refresh();
  return render;
}

function requestPreview() {
  proofs.renderFormal(workspace.manuscript.sections());
  conductor.request(() => editing.pending, null);
}

function candidateChanged(rounds, sample) {
  conductor.request(() => rounds, sample);
}

function sectionChanged(section) {
  const manuscript = workspace.manuscript;
  const range = editing.range;
  review.render();
  conductor.request(() => editing.pending, null);
  if (proofs.jumpCandidate(section.id, 1)) proofs.jumpFormal(section.id, 1);
  ui.editor.controls.selection.dataset.section = manuscript.activeId;
  ui.editor.controls.selection.dataset.offset = String(range.start);
}

function committedChange(change) {
  const manuscript = workspace.manuscript;
  proofs.renderFormal(manuscript.sections());
  conductor.request(() => editing.pending, null);
  editing.renderRail();
  review.render();
  ui.editor.controls.selection.dataset.revision = String(change.current.revision);
}

const proofControls = ui.proofs.controls;
proofControls.pin.addEventListener('click', () => proofs.togglePin(workspace.manuscript.sections()));
proofControls.height.addEventListener('change', () => {
  ui.proofs.views.classList.toggle('proof-tall', proofControls.height.value === 'tall');
});
proofControls.follow.addEventListener('click', () => {
  const id = workspace.manuscript.activeId;
  proofs.jumpFormal(id);
  proofs.jumpCandidate(id);
});
bindDeskKeys(ui.root, {
  mark: () => workspace.approve(false),
  save: () => workspace.save(),
  undo: () => editing.moveHistory('undo'),
  redo: () => editing.moveHistory('redo')
});
preserveEditorFocus(ui.root, ui.editor.controls.text, [
  '[data-open-section]', '#copy-clip', '#save-clip', '#export-text', '#save-draft', '#open-comparison'
]);
workspace.openExample();
