import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const types = {
  '.html': 'text/html;charset=utf-8',
  '.js': 'text/javascript;charset=utf-8',
  '.css': 'text/css;charset=utf-8',
  '.json': 'application/json;charset=utf-8'
};

export async function serve({ directory = 'web', port = 0 } = {}) {
  if (!['web', 'dist'].includes(directory)) throw new Error('Unknown document directory');
  const root = path.resolve(fileURLToPath(new URL('../' + directory + '/', import.meta.url)));
  const server = createServer(async (request, response) => {
    try {
      const route = new URL(request.url, 'http://127.0.0.1').pathname;
      if (!['GET', 'HEAD'].includes(request.method)) {
        response.writeHead(405, { Allow: 'GET, HEAD' }).end();
        return;
      }
      const resource = route === '/' ? '/index.html' : route;
      const mime = types[path.extname(resource)];
      if (!mime || !/^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:js|html|css|json)$/i.test(resource)) {
        response.writeHead(404).end();
        return;
      }
      const bytes = await readFile(path.join(root, resource.slice(1)));
      response.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' });
      response.end(request.method === 'HEAD' ? null : bytes);
    } catch (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });

  return {
    url: 'http://127.0.0.1:' + server.address().port,
    close: () => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const directory = process.argv.includes('--dist') ? 'dist' : 'web';
  const instance = await serve({ directory, port: Number(process.env.DESK_PORT || 4173) });
  console.log('CompositionDesk ' + instance.url);
}
