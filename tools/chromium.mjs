// Starts a headless Chromium and speaks its debugging protocol, for the online browser test only: the other browser tests and the bake use Playwright (tools/browser.mjs).
// The Chromium comes from Playwright's own cache (npx playwright install chromium). CHROME names another Chrome or Chromium program.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

/* Playwright keeps each Chromium build in chromium-<build>/, and the program sits at a fixed path inside it. The newest build wins. */
const BROWSERS = process.env.PLAYWRIGHT_BROWSERS_PATH ?? {
  darwin: join(homedir(), 'Library', 'Caches', 'ms-playwright'),
  win32: join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'ms-playwright'),
}[process.platform] ?? join(homedir(), '.cache', 'ms-playwright');
const PROGRAM = {
  darwin: [`chrome-mac-${process.arch === 'arm64' ? 'arm64' : 'x64'}/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`],
  win32: ['chrome-win64\\chrome.exe', 'chrome-win\\chrome.exe'],
  linux: ['chrome-linux64/chrome', 'chrome-linux/chrome'],
}[process.platform] ?? [];
const bundledChromium = () => {
  const builds = existsSync(BROWSERS) ? readdirSync(BROWSERS).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => Number(b.slice(9)) - Number(a.slice(9))) : [];
  for (const build of builds) for (const p of PROGRAM) if (existsSync(join(BROWSERS, build, p))) return join(BROWSERS, build, p);
  throw new Error(`No Playwright Chromium under ${BROWSERS}. Run: npx playwright install chromium (or set CHROME)`);
};

const software = ['1', 'true'].includes(process.env.CI);
const gpu = software
  ? ['--disable-gpu', '--use-gl=angle', '--use-angle=swiftshader']
  : ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])];
// ubuntu-latest runners need these or headless Chrome exits before the debug port is ready.
const hostedLinux = software && process.platform === 'linux';
const sandbox = hostedLinux ? ['--no-sandbox', '--disable-dev-shm-usage'] : [];

// send(method, params, sessionId) calls the protocol, listen receives its events, close stops the browser and removes its profile
export async function launch(listen = () => {}) {
  const profile = mkdtempSync(join(tmpdir(), 'chromium-'));
  const chrome = spawn(process.env.CHROME ?? bundledChromium(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', ...gpu, ...sandbox, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const gone = new Promise((k) => chrome.once('exit', k));
  const stop = async () => { chrome.kill(); await gone; rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); };
  try {
    const address = await new Promise((ok, no) => { let text = ''; chrome.stderr.on('data', (d) => { text += d; const m = /ws:\/\/\S+/.exec(text); if (m) ok(m[0]); }); chrome.once('error', no); chrome.once('exit', () => no(new Error('Chrome closed before it was ready'))); });
    const ws = new WebSocket(address), waiting = new Map(); let id = 0;
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no connection to Chrome')); });
    ws.onmessage = ({ data }) => { const m = JSON.parse(data), w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); } else if (m.method) listen(m); };
    // A browser that dies answers nothing more, so whoever is waiting is told rather than left waiting for good.
    let lost;
    ws.onclose = () => { lost = new Error('the connection to Chrome closed'); for (const w of waiting.values()) w.no(lost); waiting.clear(); };
    const send = (method, params = {}, sessionId) => new Promise((ok, no) => { if (lost) return no(lost); waiting.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
    return { send, close: async () => { await send('Browser.close').catch(() => {}); await stop(); } };
  } catch (e) { await stop(); throw e; }
}
