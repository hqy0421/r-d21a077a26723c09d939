import { node, sizeLabel } from '../app/dom.js';

const resourcePaths = [
  ['/app/', '工作台'],
  ['/document/', '文稿模型'],
  ['/input/', '合成输入'],
  ['/preview/', '校样'],
  ['/diagnostics/', '诊断'],
  ['/review/', '交接']
];

function typesForPath(pathname) {
  const group = resourcePaths.find(([prefix]) => pathname.startsWith(prefix));
  return group ? group[1] : '页面与样式';
}

function entryForResource(resource, origin) {
  const url = new URL(resource.name);
  if (url.origin !== origin || !/\.(?:css|js)$/.test(url.pathname)) return null;
  return {
    path: url.pathname.slice(1),
    group: typesForPath(url.pathname),
    durationMs: Math.round(resource.duration * 100) / 100,
    encodedBytes: resource.encodedBodySize,
    transferredBytes: resource.transferSize
  };
}

export function applicationRequests(entries, origin) {
  const rows = [];
  for (const entry of entries) {
    const resource = entryForResource(entry, origin);
    if (resource) rows.push(resource);
  }
  return rows.sort((a, b) => a.group.localeCompare(b.group, 'zh-Hans') || a.path.localeCompare(b.path));
}

function bytes(value) {
  return sizeLabel(value, 'B');
}

function rowForAsset(asset) {
  const name = node('span', { className: 'asset-path', text: asset.path });
  const summary = node('small', {
    text: asset.group + ' · ' + bytes(asset.encodedBytes) + ' · 浏览器传输 ' + bytes(asset.transferredBytes)
      + ' · ' + sizeLabel(asset.durationMs, 'ms')
  });
  return node('li', { attrs: { 'data-loaded-resource': asset.path } }, [name, summary]);
}

export class PreviewMeter {
  #ui;
  #candidate = null;

  constructor(ui) {
    this.#ui = ui;
    ui.refresh.addEventListener('click', () => this.resources());
    ui.details.addEventListener('toggle', () => {
      if (ui.details.open) this.resources();
    });
    this.displayMeasurement();
  }

  candidatePaint(data) {
    this.#candidate = {
      ms: data.workMs,
      lines: data.paragraphCount,
      sawCandidate: Boolean(data.text)
    };
    this.displayMeasurement();
  }

  displayMeasurement() {
    if (!this.#candidate) {
      this.#ui.frame.textContent = '等待候选校样渲染。';
      return;
    }
    const current = this.#candidate;
    this.#ui.frame.textContent = (current.sawCandidate ? '含候选' : '无候选') + ' · '
      + sizeLabel(current.lines, '段 DOM') + ' · JS 校样写入 ' + sizeLabel(current.ms, 'ms');
  }

  resources() {
    const assets = applicationRequests(performance.getEntriesByType('resource'), location.origin);
    const count = assets.reduce((sum, asset) => sum + asset.transferredBytes, 0);
    const total = assets.reduce((sum, asset) => sum + asset.encodedBytes, 0);
    this.#ui.status.textContent = assets.length + ' 项 · 编码体积 ' + bytes(total) + ' · 浏览器传输 ' + bytes(count);
    const items = assets.length ? assets.map(rowForAsset)
      : [node('li', { className: 'empty', text: '暂未记录到页面模块。' })];
    this.#ui.assets.replaceChildren(...items);
  }

}
