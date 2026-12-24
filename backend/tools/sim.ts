// Simulated players against a running server:
//   node tools/sim.ts --match 6 --hub 20 --seconds 30 [--url http://127.0.0.1:8787]
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { RoomClient } from '../shared/netcode.ts';
import { connectWebSocket } from '../shared/transport.ts';
import type { RoomKind } from '../shared/config.ts';
import { joinHub, joinMatch, signIn, socketUrl, type Player } from './client.ts';

export interface Bot { client: RoomClient; room: string; arrivals: number[]; corrections: number[]; seenAt: Map<number, { x: number; z: number; moved: number }>; stop(): void }

export async function startBot(base: string, kind: RoomKind, player: Player, index: number): Promise<Bot> {
  const place = kind === 'match' ? await joinMatch(base, player) : await joinHub(base, player);
  const client = new RoomClient(await connectWebSocket(socketUrl(base, place.ticket)), kind);
  const bot: Bot = { client, room: place.room, arrivals: [], corrections: [], seenAt: new Map(), stop: () => {} };
  client.onSnapshot = (snapshot) => {
    bot.arrivals.push(performance.now());
    if (client.predictor) bot.corrections.push(client.predictor.lastCorrection);
    for (const p of snapshot.players) {
      if (p.slot === client.slot) continue;
      const seen = bot.seenAt.get(p.slot) ?? { x: p.x, z: p.z, moved: 0 };
      seen.moved += Math.hypot(p.x - seen.x, p.z - seen.z);
      bot.seenAt.set(p.slot, { x: p.x, z: p.z, moved: seen.moved });
    }
  };
  let timer: ReturnType<typeof setInterval> | undefined;
  client.onReady = () => {
    const started = performance.now();
    let sent = 0;
    // Paced against the clock, because a plain interval drifts and would starve the server of inputs.
    timer = setInterval(() => {
      const due = Math.floor(((performance.now() - started) / 1000) * client.inputHz);
      for (; sent < due; sent++) {
        const yaw = index + (sent / client.inputHz) * 1.2;
        client.tick({ forward: 127, right: 0, yaw, pitch: 0, buttons: 0 });
      }
    }, 5);
  };
  bot.stop = () => { clearInterval(timer); client.close(); };
  return bot;
}

const percentile = (values: number[], p: number) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * p))] ?? 0;
const round = (v: number) => Math.round(v * 1000) / 1000;

export function summarize(bots: Bot[]) {
  const gaps = bots.flatMap((b) => b.arrivals.slice(1).map((t, i) => t - b.arrivals[i]));
  const rates = bots.map((b) => (b.arrivals.length - 1) / ((b.arrivals.at(-1)! - b.arrivals[0]) / 1000));
  const corrections = bots.flatMap((b) => b.corrections);
  return {
    players: bots.length,
    rooms: [...new Set(bots.map((b) => b.room))],
    snapshotHz: { lowest: round(Math.min(...rates)), highest: round(Math.max(...rates)) },
    gapMs: { median: round(percentile(gaps, 0.5)), p95: round(percentile(gaps, 0.95)), longest: round(Math.max(...gaps)) },
    othersSeenMoving: Math.min(...bots.map((b) => [...b.seenAt.values()].filter((s) => s.moved > 1).length)),
    correctionMetres: { p95: round(percentile(corrections, 0.95)), largest: round(Math.max(...corrections)) },
  };
}

export async function run(base: string, key: string, kind: RoomKind, count: number, seconds: number) {
  // Fresh names each run, so no player is still holding a place from an earlier one.
  const tag = Math.random().toString(36).slice(2, 7);
  const bots = await Promise.all(Array.from({ length: count }, async (_, i) => startBot(base, kind, await signIn(base, `sim-${tag}-${i}`, key), i)));
  await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  const summary = summarize(bots);
  bots.forEach((b) => b.stop());
  return summary;
}

export const localKey = () => /DEV_SIGN_IN_KEY=(\S+)/.exec(readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8'))![1];

if (import.meta.main) {
  const { values } = parseArgs({ options: { url: { type: 'string', default: 'http://127.0.0.1:8787' }, match: { type: 'string', default: '0' }, hub: { type: 'string', default: '0' }, seconds: { type: 'string', default: '30' } } });
  const key = process.env.DEV_SIGN_IN_KEY ?? localKey();
  const jobs = (['match', 'hub'] as const).filter((kind) => Number(values[kind]) > 0);
  if (!jobs.length) throw new Error('ask for --match 6 and/or --hub 20');
  const results = await Promise.all(jobs.map(async (kind) => [kind, await run(values.url, key, kind, Number(values[kind]), Number(values.seconds))] as const));
  console.log(JSON.stringify(Object.fromEntries(results), null, 2));
  process.exit(0);
}
