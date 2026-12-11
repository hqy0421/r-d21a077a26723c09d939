import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../web/', import.meta.url));
const out = fileURLToPath(new URL('../dist/', import.meta.url));
const entry = 'app/desk.js';

async function enumerate(folder, base = '') {
  const found = [];
  for (const item of await readdir(folder, { withFileTypes: true })) {
    const name = base + item.name;
    if (item.isDirectory()) found.push(...await enumerate(path.join(folder, item.name), name + '/'));
    else if (/\.(?:html|js|css)$/.test(name)) found.push(name);
  }
  return found.sort();
}

function imports(bytes, from) {
  const found = [];
  const expressions = [/\b(?:from\s+|import\s+)['"](\.[^'"]+)['"]/g,
    /\bimport\(\s*['"](\.[^'"]+)['"]\s*\)/g];
  for (const [index, pattern] of expressions.entries()) {
    for (const match of bytes.toString('utf8').matchAll(pattern)) {
      const name = path.posix.normalize(path.posix.join(path.posix.dirname(from), match[1]));
      found.push({ name, kind: index === 0 ? 'static' : 'lazy' });
    }
  }
  return found;
}

function closure(graph, seeds, follow) {
  const seen = new Set();
  const stack = seeds.slice();
  while (stack.length) {
    const name = stack.pop();
    if (seen.has(name)) continue;
    if (!graph.has(name)) throw new Error('Missing module ' + name);
    seen.add(name);
    for (const edge of graph.get(name)) {
      if (follow(edge)) stack.push(edge.name);
    }
  }
  return [...seen].sort();
}

const files = await enumerate(root);
const graph = new Map();
const assets = {};
for (const file of files) {
  const bytes = await readFile(path.join(root, file));
  const filename = path.join(out, file);
  graph.set(file, file.endsWith('.js') ? imports(bytes, file) : []);
  await mkdir(path.dirname(filename), { recursive: true });
  await writeFile(filename, bytes);
  assets[file] = { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}
const startup = closure(graph, [entry, 'index.html', 'desk.css'], (edge) => edge.kind === 'static');
const all = closure(graph, startup, () => true);
const unreachable = files.filter((file) => !all.includes(file));
if (unreachable.length) throw new Error('Files outside the application graph: ' + unreachable.join(', '));
const manifest = {
  format: 'native-esm',
  entry,
  startup,
  onDemand: all.filter((file) => !startup.includes(file)),
  startupBytes: startup.reduce((total, name) => total + assets[name].bytes, 0),
  assets
};
await writeFile(path.join(out, 'asset-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log('Built ' + all.length + ' application assets, ' + manifest.startupBytes + ' startup bytes.');
