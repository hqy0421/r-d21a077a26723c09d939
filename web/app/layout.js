import { button, labeled, list, node, note, region, select, toolbar } from './dom.js';
import { examples } from '../samples/manuscripts.js';

function createHeader() {
  const controls = {
    sample: select('sample', examples.map((sample) => [sample.id, sample.label])),
    save: button('save-draft', '保存工作稿', 'Ctrl+S'),
    openSaved: button('open-draft', '重开工作稿'),
    reset: button('reset-sample', '重置当前样稿'),
    status: note('workspace-status', '工作稿保存在此浏览器。')
  };
  controls.status.setAttribute('role', 'status');
  const header = node('header', { className: 'masthead' }, [
    node('div', { className: 'masthead-title' }, [
      node('p', { className: 'masthead-name', text: 'CompositionDesk' }),
      node('h1', { text: '合成校样台' })
    ]),
    node('div', { className: 'workspace-controls' }, [
      toolbar(labeled('样稿', controls.sample), controls.save, controls.openSaved, controls.reset),
      controls.status
    ])
  ]);
  return { header, controls };
}

function createEditor() {
  const controls = {
    title: node('h3', { id: 'active-title' }),
    text: node('textarea', {
      id: 'editor',
      attrs: {
        'aria-label': '小节正文',
        'aria-describedby': 'selection-status',
        spellcheck: 'false',
        rows: '11',
        wrap: 'soft',
        autocapitalize: 'off'
      }
    }),
    undo: button('undo', '撤销', 'Ctrl+Z'),
    redo: button('redo', '重做', 'Ctrl+Shift+Z'),
    rescan: button('redraw', '刷新校样'),
    selection: note('selection-status'),
    candidateStatus: node('div', { className: 'editor-meta', id: 'candidate-status' }),
    copy: button('copy-clip', '复制节选'),
    collect: button('save-clip', '收藏节选'),
    annotation: node('input', { id: 'annotation-text', attrs: { type: 'text', maxlength: '160' } }),
    annotate: button('add-margin', '添加眉注'),
    selectionFeedback: note('selection-feedback')
  };
  controls.editHost = node('div', { id: 'editor-host', className: 'editor-host' }, [controls.text]);
  const work = node('div', { className: 'editor-sheet' }, [
    node('div', { className: 'title-line' }, [
      controls.title, toolbar(controls.undo, controls.redo, controls.rescan)
    ]),
    controls.editHost,
    controls.selection,
    controls.candidateStatus,
    node('div', { className: 'edit-actions' }, [
      toolbar(controls.copy, controls.collect),
      toolbar(labeled('眉注内容', controls.annotation), controls.annotate)
    ]),
    controls.selectionFeedback
  ]);
  const nav = list('section-list', 'section-rail');
  const wrapper = region('compose', '编辑文稿', [
    node('div', { className: 'compose-grid' }, [
      node('nav', { attrs: { 'aria-label': '文稿小节' } }, [nav]),
      work
    ])
  ]);
  return { wrapper, controls, nav };
}

function previewSide(kind, title, children, hostId) {
  const id = kind + '-label';
  const host = node('div', {
    id: hostId,
    className: 'proof-scroll',
    attrs: { tabindex: '0', 'aria-labelledby': id }
  });
  const column = node('section', { className: 'proof-column', attrs: { 'aria-labelledby': id } }, [
    node('header', { className: 'proof-heading' }, [
      node('h3', { id, text: title }),
      ...children
    ]),
    host
  ]);
  return { column, host };
}

function createProofs() {
  const controls = {
    pin: button('pin-proof', '固定定稿校样'),
    indicator: note('proof-status'),
    candidateStatus: note('candidate-proof-status', '未出现待确认文字'),
    height: select('proof-size', [['normal', '并排 · 常规'], ['tall', '并排 · 高视窗']]),
    follow: button('follow-section', '在两栏定位当前小节')
  };
  const draft = previewSide('candidate-pane', '候选校样', [controls.candidateStatus], 'candidate-proof');
  const formal = previewSide('formal-pane', '定稿校样', [controls.indicator], 'formal-proof');
  controls.draft = draft.host;
  controls.formal = formal.host;
  controls.meter = {
    refresh: button('refresh-resources', '刷新页面请求'),
    frame: note('preview-meter'),
    status: note('resource-status'),
    assets: list('resource-rows', 'resource-rows')
  };
  const meter = controls.meter;
  meter.details = node('details', { className: 'measure-details' }, [
    node('summary', { text: '页面请求与校样写入' }),
    meter.frame,
    meter.refresh,
    meter.status,
    meter.assets
  ]);
  const views = node('div', { className: 'proof-grid', id: 'proof-grid' }, [draft.column, formal.column]);
  const wrapper = region('proofs', '核对校样', [
    toolbar(controls.pin, controls.follow, labeled('视窗', controls.height)),
    views,
    meter.details
  ]);
  return { controls, wrapper, views };
}

function createSearch() {
  const query = node('input', { id: 'query', attrs: { type: 'search', autocomplete: 'off' } });
  const matchCase = node('input', { id: 'match-case', attrs: { type: 'checkbox' } });
  const restart = button('run-search', '重新检索');
  const hint = note('search-status', '可按小节查看命中位置。');
  const results = list('search-results');
  const wrapper = region('search', '全文检索', [
    toolbar(labeled('查找文字', query), labeled('区分大小写', matchCase), restart),
    hint,
    results
  ]);
  return { wrapper, controls: { query, matchCase, restart, hint, results } };
}

function createReview() {
  const controls = {
    mark: button('mark-proof', '确认本节核样', 'Alt+↓'),
    markAll: button('mark-all', '确认全部核样'),
    text: button('export-text', '下载定稿'),
    checklist: button('export-checklist', '下载核样清单'),
    revisions: button('export-revisions', '下载修改单'),
    handoff: button('export-handoff', '下载节选与眉注'),
    state: note('review-status'),
    approvals: list('approval-list', 'approval-list'),
    clips: list('clip-list'),
    annotations: list('annotation-list')
  };
  controls.state.setAttribute('role', 'status');
  const sections = node('div', { className: 'review-columns' }, [
    node('div', {}, [node('h3', { text: '核样记录' }), controls.approvals]),
    node('div', {}, [node('h3', { text: '正式节选' }), controls.clips]),
    node('div', {}, [node('h3', { text: '本节眉注' }), controls.annotations])
  ]);
  const wrapper = region('review', '审阅与交接', [
    toolbar(controls.mark, controls.markAll, controls.text, controls.checklist, controls.revisions, controls.handoff),
    controls.state,
    sections
  ]);
  return { wrapper, controls };
}

function createRecording() {
  const controls = {
    pause: button('pause-recording', '暂停采集'),
    clear: button('clear-recording', '清空采样'),
    export: button('export-recording', '下载录制'),
    exportGroup: button('export-sections', '下载分节采样'),
    returnTo: button('return-to-candidate', '回到合成位置'),
    addMarker: button('record-marker', '记时间点'),
    marker: node('input', { id: 'record-label', attrs: { type: 'text', maxlength: '80' } }),
    state: note('recording-status'),
    interaction: note('recording-message'),
    events: list('event-rows', 'event-rows'),
    metrics: list('frame-rows', 'metric-rows')
  };
  controls.inspectNow = button('inspect-windows', '刷新片段');
  controls.inspectStatus = note('recording-inspect');
  controls.windowRows = list('window-rows', 'window-rows');
  controls.markerRows = list('marker-rows');
  controls.inspector = node('details', { className: 'measure-details' }, [
    node('summary', { text: '复盘片段与标记' }),
    controls.inspectNow,
    controls.inspectStatus,
    node('div', { className: 'recording-grid' }, [
      node('div', {}, [node('h3', { text: '可复盘片段' }), controls.windowRows]),
      node('div', {}, [node('h3', { text: '标记位置' }), controls.markerRows])
    ])
  ]);
  const wrapper = region('recording', '事件与帧记录', [
    toolbar(controls.pause, controls.clear, controls.returnTo, controls.export, controls.exportGroup),
    toolbar(labeled('复盘标记', controls.marker), controls.addMarker),
    controls.state,
    controls.interaction,
    node('div', { className: 'recording-grid' }, [
      node('div', {}, [node('h3', { text: '输入事件' }), controls.events]),
      node('div', {}, [node('h3', { text: '最近帧关联' }), controls.metrics])
    ]),
    controls.inspector
  ]);
  return { wrapper, controls };
}

function createComparison() {
  const controls = {
    button: button('open-comparison', '打开候选对照'),
    rows: list('comparison-rows', 'comparison-rows'),
    summary: note('comparison-summary')
  };
  controls.host = node('div', { id: 'comparison-body' }, [controls.summary, controls.rows]);
  return {
    controls,
    wrapper: region('comparison', '候选轮次对照', [controls.button, controls.host])
  };
}

function createSectionLinks() {
  const destinations = [
    ['compose', '编辑文稿'],
    ['proofs', '核对校样'],
    ['search', '全文检索'],
    ['review', '审阅交接'],
    ['recording', '事件与帧'],
    ['comparison', '候选对照']
  ];
  return node('nav', { className: 'outline-nav', attrs: { 'aria-label': '工作台面板' } }, destinations.map(
    ([id, label]) => node('a', { text: label, attrs: { href: '#' + id } })
  ));
}

export function createDesk(root) {
  const workspace = createHeader();
  const editor = createEditor();
  const proofs = createProofs();
  const search = createSearch();
  const review = createReview();
  const recording = createRecording();
  const comparison = createComparison();

  root.append(
    workspace.header,
    createSectionLinks(),
    editor.wrapper,
    proofs.wrapper,
    search.wrapper,
    review.wrapper,
    recording.wrapper,
    comparison.wrapper
  );

  return { root, workspace, editor, proofs, search, review, recording, comparison };
}
