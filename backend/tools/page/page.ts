import type { RoomKind } from '../../shared/config.ts';
import { HUB_BOUNDS } from '../../shared/hub.ts';
import { BUTTON } from '../../shared/movement.ts';
import { RoomClient } from '../../shared/netcode.ts';
import { MAPS } from '../../shared/maps.ts';
import { matchBounds } from '../../shared/solids.ts';
import { PHASE } from '../../shared/protocol.ts';
import { connectWebSocket } from '../../shared/transport.ts';
import { call, joinHub, joinMatch, signIn, socketUrl, type Player } from '../client.ts';

const form = document.querySelector('form')!;
const status = document.querySelector('#status')!;
const stats = document.querySelector('#stats')!;
const canvas = document.querySelector('canvas')!;
const draw = canvas.getContext('2d')!;
const held = new Set<string>();
let client: RoomClient | null = null;
let kind: RoomKind = 'hub';
let yaw = 0;
const timers: ReturnType<typeof setInterval>[] = [];

addEventListener('keydown', (e) => { if (!(e.target instanceof HTMLInputElement)) { held.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); } });
addEventListener('keyup', (e) => held.delete(e.code));
addEventListener('blur', () => held.clear());

function disconnect() {
  timers.splice(0).forEach(clearInterval);
  client?.close();
  client = null;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const action = (event.submitter as HTMLButtonElement).value;
  const data = new FormData(form);
  disconnect();
  (document.activeElement as HTMLElement).blur();
  try {
    status.textContent = 'Connecting';
    if (action === 'guest') {
      const guest = (await call<Player>(location.origin, 'POST', '/api/guest', {})).data;
      const refused = await call<{ error: string }>(location.origin, 'POST', '/api/hub/join', {}, guest.token);
      status.textContent = `Guest may use: ${guest.features.join(', ')}. Hub answered ${refused.status}: ${refused.data.error}.`;
      return;
    }
    kind = action as RoomKind;
    const player = await signIn(location.origin, String(data.get('name')), String(data.get('key')));
    if (kind === 'match') status.textContent = 'In the queue, waiting for six players';
    const place = kind === 'match' ? await joinMatch(location.origin, player) : await joinHub(location.origin, player);
    const transport = await connectWebSocket(socketUrl(location.origin, place.ticket));
    client = new RoomClient(transport, kind);
    const current = client;
    current.onClose = (code) => { if (client === current) { disconnect(); status.textContent = `Disconnected (${code})`; } };
    current.onReady = () => {
      status.textContent = `In ${place.room}`;
      const started = performance.now();
      let sent = 0;
      timers.push(setInterval(() => {
        const due = Math.floor(((performance.now() - started) / 1000) * current.inputHz);
        // A background tab wakes rarely; skip what it missed rather than sending a burst.
        if (due - sent > 5) sent = due - 1;
        for (; sent < due; sent++) {
          yaw += ((held.has('ArrowLeft') ? 1 : 0) - (held.has('ArrowRight') ? 1 : 0)) * (2.5 / current.inputHz);
          current.tick({
            forward: 127 * ((held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0)),
            right: 127 * ((held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0)),
            yaw, pitch: 0, buttons: held.has('ShiftLeft') || held.has('ShiftRight') ? BUTTON.sprint : 0,
          });
        }
      }, 5));
      timers.push(setInterval(() => current.ping(), 1000));
    };
  } catch (error) {
    status.textContent = `Failed: ${(error as Error).message}`;
  }
});

const colours = ['#c4470f', '#0f7c8c'];

function frame() {
  requestAnimationFrame(frame);
  draw.clearRect(0, 0, canvas.width, canvas.height);
  if (!client?.predictor?.state && !client?.latest.size) return;
  const bounds = kind === 'hub' ? HUB_BOUNDS : matchBounds(MAPS[client.map]);
  const scale = Math.min(canvas.width / (2 * bounds.x), canvas.height / (2 * bounds.z)) * 0.96;
  const dot = (x: number, z: number, facing: number, team: number, label: string, mine: boolean) => {
    const px = canvas.width / 2 + x * scale;
    const pz = canvas.height / 2 + z * scale;
    draw.strokeStyle = draw.fillStyle = colours[team] ?? '#555';
    draw.lineWidth = 3;
    draw.beginPath();
    draw.arc(px, pz, 9, 0, Math.PI * 2);
    if (mine) draw.fill(); else draw.stroke();
    draw.beginPath();
    draw.moveTo(px, pz);
    draw.lineTo(px - Math.sin(facing) * 20, pz - Math.cos(facing) * 20);
    draw.stroke();
    draw.fillText(label, px + 12, pz - 10);
  };
  draw.font = '16px system-ui';
  for (const slot of client.latest.keys()) {
    if (slot === client.slot) continue;
    const at = client.remote(slot);
    const who = client.roster.get(slot);
    if (at) dot(at.x, at.z, at.yaw, who?.team ?? 255, who?.name ?? '', false);
  }
  const me = client.predictor?.state;
  if (me) dot(me.x, me.z, me.yaw, client.team, 'you', true);

  const phase = Object.entries(PHASE).find(([, v]) => v === client!.phase)?.[0] ?? '';
  const rows: [string, string][] = [
    ['Players', String(client.latest.size)],
    ['Phase', phase],
    ['Server rate', `${client.tickHz} Hz, inputs ${client.inputHz} Hz`],
    ['Round trip', `${client.rttMs} ms`],
    ['Last correction', `${(client.predictor?.lastCorrection ?? 0).toFixed(3)} m`],
    ['Your position', me ? `${me.x.toFixed(1)}, ${me.z.toFixed(1)}` : ''],
  ];
  const html = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  if (stats.innerHTML !== html) stats.innerHTML = html;
}
frame();
