// Simulated players against a running server:
//   node tools/sim.ts --match 6 --hub 15 --seconds 30 [--url http://127.0.0.1:8787]
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import './rapier.ts';
import { RoomClient } from '../shared/netcode.ts';
import { connectWebSocket } from '../shared/transport.ts';
import { decodeClient } from '../shared/protocol.ts';
import type { RoomKind } from '../shared/config.ts';
import { joinHub, joinMatch, signIn, socketUrl, type Player } from './client.ts';

export interface Bot { client: RoomClient; room: string; arrivals: number[]; ticks: number[]; inputSends: number[]; corrections: number[]; seenAt: Map<number, { x: number; z: number; moved: number; updates: number; changed: number }>; stop(): void }

export async function startBot(base: string, kind: RoomKind, player: Player, index: number, walks = true): Promise<Bot> {
  const place = kind === 'match' ? await joinMatch(base, player) : await joinHub(base, player);
  const transport = await connectWebSocket(socketUrl(base, place.ticket));
  const client = new RoomClient(transport, kind);
  const bot: Bot = { client, room: place.room, arrivals: [], ticks: [], inputSends: [], corrections: [], seenAt: new Map(), stop: () => {} };
  const send = transport.send;
  transport.send = (bytes) => {
    const message = decodeClient(bytes);
    if (message.type === 'input') bot.inputSends.push(message.inputs.length);
    send(bytes);
  };
  client.onSnapshot = (snapshot) => {
    bot.arrivals.push(performance.now());
    bot.ticks.push(snapshot.tick);
    if (client.predictor) bot.corrections.push(client.predictor.lastCorrection);
    for (const p of snapshot.players) {
      if (p.slot === client.slot) continue;
      const seen = bot.seenAt.get(p.slot) ?? { x: p.x, z: p.z, moved: 0, updates: 0, changed: 0 };
      const step = Math.hypot(p.x - seen.x, p.z - seen.z);
      seen.moved += step;
      seen.updates++;
      if (step > 0) seen.changed++;
      bot.seenAt.set(p.slot, { ...seen, x: p.x, z: p.z });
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
        client.tick({ forward: walks ? 127 : 0, right: 0, yaw, pitch: 0, buttons: 0 });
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
  const steps = bots.map((b) => (b.ticks.at(-1)! - b.ticks[0]) / ((b.arrivals.at(-1)! - b.arrivals[0]) / 1000));
  const corrections = bots.flatMap((b) => b.corrections);
  const sends = bots.map((b) => (b.inputSends.length - 1) / ((b.arrivals.at(-1)! - b.arrivals[0]) / 1000));
  const others = bots.flatMap((b) => [...b.seenAt.values()]);
  return {
    players: bots.length,
    rooms: [...new Set(bots.map((b) => b.room))],
    stepHz: { lowest: round(Math.min(...steps)), highest: round(Math.max(...steps)) },
    snapshotHz: { lowest: round(Math.min(...rates)), highest: round(Math.max(...rates)) },
    inputMessagesHz: { lowest: round(Math.min(...sends)), highest: round(Math.max(...sends)) },
    inputsPerMessage: [...new Set(bots.flatMap((b) => b.inputSends))],
    // The share of updates in which another player had moved: low when inputs are applied in bunches.
    othersMovedInUpdates: round(others.reduce((n, s) => n + s.changed, 0) / others.reduce((n, s) => n + s.updates, 0)),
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
  if (!jobs.length) throw new Error('ask for --match 6 and/or --hub 15');
  const results = await Promise.all(jobs.map(async (kind) => [kind, await run(values.url, key, kind, Number(values[kind]), Number(values.seconds))] as const));
  console.log(JSON.stringify(Object.fromEntries(results), null, 2));
  process.exit(0);
}
