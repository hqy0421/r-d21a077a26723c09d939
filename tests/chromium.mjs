import { access, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const inside = fileURLToPath(new URL('../.local/', import.meta.url));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function executable() {
  const candidates = [
    process.env.DESK_CHROMIUM,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome'
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      continue;
    }
  }
  throw new Error('Set DESK_CHROMIUM to the executable of a locally installed Chromium browser.');
}

class Protocol {
  #connection;
  #serial = 0;
  #pending = new Map();
  #listeners = new Map();

  constructor(connection) {
    this.#connection = connection;
    connection.addEventListener('message', (event) => {
      const value = JSON.parse(event.data);
      if (value.id) {
        const task = this.#pending.get(value.id);
        if (!task) return;
        this.#pending.delete(value.id);
        clearTimeout(task.timer);
        if (value.error) task.reject(new Error(value.error.message));
        else task.resolve(value.result);
        return;
      }
      for (const listener of this.#listeners.get(value.method) || []) listener(value.params, value.sessionId);
    });
    connection.addEventListener('close', () => {
      for (const task of this.#pending.values()) {
        clearTimeout(task.timer);
        task.reject(new Error('Chromium connection closed'));
      }
      this.#pending.clear();
    });
  }

  send(method, params = {}, sessionId) {
    const id = ++this.#serial;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(new Error('Chromium command timed out: ' + method));
      }, 6000);
      this.#pending.set(id, { resolve, reject, timer });
      this.#connection.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  on(method, listener) {
    const handlers = this.#listeners.get(method) || new Set();
    this.#listeners.set(method, handlers);
    handlers.add(listener);
    return () => handlers.delete(listener);
  }

  close() {
    this.#connection.close();
  }
}

async function ready(child, profile) {
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (child.exitCode !== null) throw new Error('Chromium exited during startup');
    try {
      const [port, target] = (await readFile(portFile, 'utf8')).trim().split(/\r?\n/);
      return 'ws://127.0.0.1:' + port + target;
    } catch {
      await sleep(50);
    }
  }
  throw new Error('Local Chromium debugging endpoint was not created.');
}

async function removeProfile(profile) {
  const root = path.resolve(inside);
  const target = path.resolve(profile);
  if (path.dirname(target) !== root || !path.basename(target).startsWith('chromium-')) {
    throw new Error('Unexpected temporary Chromium profile ' + target);
  }
  await rm(target, { recursive: true, force: true, maxRetries: 12, retryDelay: 100 });
}

export async function openChromium() {
  const binary = await executable();
  await mkdir(inside, { recursive: true });
  const profile = await mkdtemp(path.join(inside, 'chromium-'));
  const child = spawn(binary, [
    '--headless=new',
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--no-proxy-server',
    '--host-resolver-rules=EXCLUDE 127.0.0.1, EXCLUDE localhost, MAP * ~NOTFOUND',
    '--user-data-dir=' + profile,
    'about:blank'
  ], { stdio: 'ignore', windowsHide: true });
  let protocol;
  try {
    const endpoint = await ready(child, profile);
    const socket = new WebSocket(endpoint);
    await once(socket, 'open');
    protocol = new Protocol(socket);
  } catch (error) {
    child.kill();
    await removeProfile(profile);
    throw error;
  }

  async function page(url) {
    const context = await protocol.send('Target.createBrowserContext');
    const { targetId } = await protocol.send('Target.createTarget', {
      url: 'about:blank', browserContextId: context.browserContextId
    });
    const { sessionId } = await protocol.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => protocol.send(method, params, sessionId);
    const on = (method, listener) => protocol.on(method, (value, session) => {
      if (session === sessionId) listener(value);
    });
    const startupErrors = [];
    const stopErrors = on('Runtime.exceptionThrown', ({ exceptionDetails }) => {
      startupErrors.push(exceptionDetails.exception?.description || exceptionDetails.text);
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 950, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url });

    async function evaluate(expression) {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    }

    async function until(expression, ms = 4000) {
      const deadline = Date.now() + ms;
      let result;
      while (Date.now() < deadline) {
        result = await evaluate(expression);
        if (result) return result;
        await sleep(30);
      }
      throw new Error('Browser condition did not hold: ' + expression + ', last value ' + result);
    }

    try {
      await until('Boolean(document.querySelector("#editor")?.value)');
    } catch (error) {
      const state = await evaluate('({url:location.href, scripts:[...document.scripts].map(x=>x.src), body:document.body?.textContent.slice(0, 140)})');
      await protocol.send('Target.disposeBrowserContext', context);
      throw new Error(error.message + '; ' + JSON.stringify(state) + '; ' + startupErrors.join('\n'));
    } finally {
      stopErrors();
    }
    return {
      send, on, evaluate, until, contextId: context.browserContextId,
      click: (selector) => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()'),
      frames: (count = 3) => evaluate('new Promise(r => { let left = ' + count + '; const step = () => { if (--left <= 0) r(true); else requestAnimationFrame(step); }; requestAnimationFrame(step); })'),
      compose: (text) => send('Input.imeSetComposition', { text, selectionStart: 0, selectionEnd: text.length }),
      insert: (text) => send('Input.insertText', { text }),
      close: () => protocol.send('Target.disposeBrowserContext', context)
    };
  }

  return {
    version: () => protocol.send('Browser.getVersion'),
    send: (method, params) => protocol.send(method, params),
    on: (method, listener) => protocol.on(method, listener),
    page,
    async close() {
      try { await protocol.send('Browser.close'); } catch { protocol.close(); }
      if (child.exitCode === null && child.signalCode === null) {
        await Promise.race([once(child, 'exit'), sleep(1000)]);
      }
      if (child.exitCode === null && child.signalCode === null) child.kill();
      protocol.close();
      await removeProfile(profile);
    }
  };
}
