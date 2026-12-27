// Runs the real Worker in the local Workers runtime, with its own throwaway storage and secrets.
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { globSync, mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const wrangler = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));

const freePort = () => new Promise<number>((resolve) => {
  const probe = createServer().listen(0, '127.0.0.1', () => {
    const { port } = probe.address() as { port: number };
    probe.close(() => resolve(port));
  });
});

export async function startServer(vars: Record<string, string> = {}) {
  const state = mkdtempSync(join(tmpdir(), 'backend-test-'));
  const key = randomBytes(32).toString('hex');
  const secret = randomBytes(32).toString('hex');
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  execFileSync(process.execPath, [wrangler, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', state], { cwd: root, stdio: 'ignore', env: { ...process.env, CI: '1' } });

  let child: ChildProcess;
  async function start() {
    let log = '';
    child = spawn(process.execPath, [wrangler, 'dev', '--ip', '127.0.0.1', '--port', String(port), '--persist-to', state,
      '--inspector-port', String(await freePort()), '--var', `SIGNING_SECRET:${secret}`, '--var', `DEV_SIGN_IN_KEY:${key}`,
      ...Object.entries(vars).flatMap(([name, value]) => ['--var', `${name}:${value}`])],
      { cwd: root, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout!.on('data', (d) => (log += d));
    child.stderr!.on('data', (d) => (log += d));
    for (const deadline = Date.now() + 30_000; Date.now() < deadline; ) {
      if (await fetch(`${url}/api/health`).then((r) => r.ok, () => false)) return;
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error(`server did not start:\n${log}`);
  }

  // The whole group, so the runtime wrangler starts goes with it.
  async function kill() {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const exited = new Promise((r) => child.once('exit', r));
    process.kill(-child.pid!, 'SIGKILL');
    await exited;
  }

  // An interrupted run must not leave the runtime behind.
  process.once('exit', () => { try { process.kill(-child.pid!, 'SIGKILL'); } catch { /* already gone */ } });
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => process.exit(1));
  await start();
  return {
    url, key, secret,
    /** Asks the running server's own database, for what no route shows. */
    sql(query: string): Record<string, unknown>[] {
      const [file] = globSync('v3/d1/miniflare-D1DatabaseObject/*.sqlite', { cwd: state }).filter((name) => !name.endsWith('metadata.sqlite'));
      const database = new DatabaseSync(join(state, file));
      try { return database.prepare(query).all(); } finally { database.close(); }
    },
    restart: async () => { await kill(); await start(); },
    stop: async () => { await kill(); rmSync(state, { recursive: true, force: true }); },
  };
}

/** The HTTP status a connection attempt gets, which a WebSocket client does not reveal. */
export const upgradeStatus = (url: string, origin?: string) => new Promise<number>((resolve, reject) => {
  const attempt = request(url, { headers: { ...(origin ? { Origin: origin } : {}), Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': randomBytes(16).toString('base64') } });
  attempt.on('upgrade', (_res, socket) => { socket.destroy(); resolve(101); });
  attempt.on('response', (res) => { res.resume(); resolve(res.statusCode!); });
  attempt.on('error', reject);
  attempt.end();
});
