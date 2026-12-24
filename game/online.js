'use strict';
/* ================= online match ================= */
/* Off unless the address names a room: #room=wss://… with its ticket. The server owns every place and the phase, and nothing decorative is sent.
   Version 1 of its protocol has no message for a shot, so online darts are drawn on this screen only and tag nobody */
function makeNet({ now = () => performance.now(), onRoster = () => {}, onPhase = () => {}, onClose = () => {} } = {}) {
  const SLOTS = 6, TEAM = 3, HIST = 32, ANGLE = 32767 / Math.PI, TAU = Math.PI * 2, EX = 22.36, EZ = 17.79, BAD = 'malformed message';
  // The server closes a socket that delivers too much at once, so a stalled line may never hold many messages.
  const RING = 64, MAX_UNSEEN = 48, clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const axis = v => clamp(Math.round(v), -127, 127), pack = a => Math.round(Math.atan2(Math.sin(a), Math.cos(a)) * ANGLE);
  const inBuf = Uint8Array.of(1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0), inView = new DataView(inBuf.buffer);
  const pingBuf = Uint8Array.of(1, 2, 0, 0, 0, 0), pingView = new DataView(pingBuf.buffer), text = new TextDecoder();
  const ring = new Int16Array(RING * 5);            // forward, right, yaw, pitch, buttons
  const hist = new Float64Array(SLOTS * HIST * 6);  // time, x, z, yaw, pitch, stance
  const count = new Uint32Array(SLOTS), roster = Array.from({ length: SLOTS }, (_, slot) => ({ slot, team: -1, name: '', here: false }));
  const self = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, stance: 0 }, draw = { x: 0, z: 0 };
  const stats = { sent: 0, sentBytes: 0, got: 0, gotBytes: 0, rtt: 0, correction: 0 };
  const c = { acc: 0, px: 0, pz: 0, ox: 0, oz: 0, clock: 0, pingAt: 0, delay: 0, dt: 0, h: 0, blend: 0, f: 0, r: 0, len: 0 };
  let link = null, me = -1, phase = -1, synced = false, seq = 0, acked = 0, lastTick = 0, tickHz = 0, parts = 1;

  const quit = t => { try { t?.close(); } catch { /* already gone */ } };
  const shut = (code, why) => { const t = link; if (t) { link = null; me = -1; synced = false; quit(t); onClose(code, why); } };
  const post = b => { try { link.send(b); stats.sent++; stats.sentBytes += b.length; } catch { shut(1006, 'send failed'); } };

  // Must stay arithmetic for arithmetic the server's shared/movement.ts step, or predictions drift.
  const step = i => {
    let f = ring[i] / 127, r = ring[i + 1] / 127;
    // Math.hypot allocates and the direction rarely changes; a plain square root would round differently.
    if (f !== c.f || r !== c.r) { c.f = f; c.r = r; c.len = Math.hypot(f, r); }
    if (c.len > 1) f /= c.len, r /= c.len;
    const b = ring[i + 4], run = b & 1 && f > 0.3, stance = b & 4 ? 2 : b & 2 && !run ? 1 : 0, yaw = ring[i + 2] / ANGLE, sin = Math.sin(yaw), cos = Math.cos(yaw);
    const speed = stance === 2 ? 1.05 : run ? 6.1 : stance ? 2.1 : 3.9;
    const tx = (-sin * f + cos * r) * speed, tz = (-cos * f - sin * r) * speed;
    for (let n = 0; n < parts; n++) {
      self.vx += (tx - self.vx) * c.blend; self.vz += (tz - self.vz) * c.blend;
      self.x = clamp(self.x + self.vx * c.h, -EX, EX); self.z = clamp(self.z + self.vz * c.h, -EZ, EZ);
    }
    self.yaw = yaw; self.pitch = ring[i + 3] / ANGLE; self.stance = stance;
  };
  // The server moves a player only when an input arrives, so at rest both sides can simply stop.
  const input = ctl => {
    const i = (seq + 1) % RING * 5, j = seq % RING * 5;
    ring[i] = axis(ctl.forward); ring[i + 1] = axis(ctl.right); ring[i + 2] = pack(ctl.yaw); ring[i + 3] = pack(ctl.pitch);
    ring[i + 4] = ctl.buttons & 255; c.px = self.x; c.pz = self.z;
    const same = seq && ring[i + 2] === ring[j + 2] && ring[i + 3] === ring[j + 3] && ring[i + 4] === ring[j + 4];
    if (same && !ring[i] && !ring[i + 1] && self.vx * self.vx + self.vz * self.vz < 1e-4) return false;
    inView.setUint32(2, ++seq); inView.setInt8(6, ring[i]); inView.setInt8(7, ring[i + 1]);
    inView.setInt16(8, ring[i + 2]); inView.setInt16(10, ring[i + 3]); inView.setUint8(12, ring[i + 4]);
    step(i); post(inBuf); return true;
  };
  const snapshot = v => {
    const tick = v.getUint32(2), ack = v.getUint32(6), time = tick / tickHz, offset = time - now() / 1000;
    if (ack > seq) return shut(4002, BAD);
    if (tick <= lastTick) return;
    lastTick = tick; c.clock = Math.abs(offset - c.clock) > 0.5 ? offset : c.clock + (offset - c.clock) * 0.1;
    for (let at = 11; at < v.byteLength; at += 22) {
      const slot = v.getUint8(at);
      if (slot >= SLOTS || !roster[slot].here) continue;
      const x = v.getFloat32(at + 1), z = v.getFloat32(at + 5), vx = v.getFloat32(at + 9), vz = v.getFloat32(at + 13);
      const yaw = v.getInt16(at + 17) / ANGLE, pitch = v.getInt16(at + 19) / ANGLE, stance = v.getUint8(at + 21);
      if (!Number.isFinite(x + z + vx + vz)) return shut(4002, BAD);
      if (slot !== me) {
        const i = (slot * HIST + count[slot]++ % HIST) * 6;
        hist[i] = time; hist[i + 1] = x; hist[i + 2] = z; hist[i + 3] = yaw; hist[i + 4] = pitch; hist[i + 5] = stance; continue;
      }
      const wasX = self.x, wasZ = self.z; acked = Math.max(acked, ack);
      self.x = x; self.z = z; self.vx = vx; self.vz = vz; self.yaw = yaw; self.pitch = pitch; self.stance = stance;
      for (let s = acked + 1; s <= seq; s++) step(s % RING * 5);
      const dx = wasX - self.x, dz = wasZ - self.z, d = stats.correction = synced ? Math.sqrt(dx * dx + dz * dz) : 0;
      if (!synced || d > 1) { c.px = self.x; c.pz = self.z; c.ox = c.oz = 0; synced = true; }
      else { c.px -= dx; c.pz -= dz; c.ox += dx; c.oz += dz; }
    }
  };
  const receive = data => {
    const v = ArrayBuffer.isView(data) ? new DataView(data.buffer, data.byteOffset, data.byteLength) : data instanceof ArrayBuffer ? new DataView(data) : null;
    const n = v ? v.byteLength : 0, type = n > 1 ? v.getUint8(1) : 0, a = n > 2 ? v.getUint8(2) : 0, team = n > 3 ? v.getUint8(3) : 0, p = roster[a];
    stats.got++; stats.gotBytes += n;
    if (n > 1 && v.getUint8(0) !== 1) return shut(4002, 'wrong protocol version');
    if ((me < 0) !== (type === 10)) return shut(4002, BAD);  // one welcome, always first
    if (type === 10 && n === 7) {
      const snapHz = v.getUint8(5), hz = v.getUint8(6); tickHz = v.getUint8(4);
      if (!p || team > 1 || !tickHz || !snapHz || !hz) return shut(4002, 'not a match for six');
      me = a; p.team = team; p.here = true; c.dt = 1 / hz; c.delay = Math.max(0.1, 2 / snapHz);
      parts = Math.max(1, Math.ceil(c.dt / (1 / 30) - 1e-6)); c.h = c.dt / parts; c.blend = 1 - Math.exp(-9 * c.h); onRoster(roster);
    } else if (type === 11 && n > 10 && n === 11 + 22 * v.getUint8(10)) snapshot(v);
    else if (type === 12 && n > 4 && n === 5 + v.getUint8(4)) {
      if (!p || team > 1 || roster.filter(o => o.here && o !== p && o.team === team).length >= TEAM) return;
      p.team = team; p.here = true; p.name = text.decode(new Uint8Array(v.buffer, v.byteOffset + 5, n - 5)); onRoster(roster);
    } else if (type === 13 && n === 3) { if (p?.here && a !== me) { p.here = false; count[a] = 0; onRoster(roster); } }
    else if (type === 14 && n === 7) onPhase(phase = a, v.getUint32(3));
    else if (type === 15 && n === 6) stats.rtt = (now() >>> 0) - v.getUint32(2) >>> 0;
    else shut(4002, BAD);
  };
  /** `transport.send` must use the bytes before it returns, because the buffer is written again. */
  const attach = transport => {
    const old = link;
    link = transport; me = phase = -1; synced = false; seq = acked = lastTick = c.acc = 0; c.clock = Infinity; c.pingAt = -Infinity;
    count.fill(0); for (const p of roster) { p.team = -1; p.name = ''; p.here = false; }
    quit(old);
    transport.onMessage = data => { if (link === transport) receive(data); };
    transport.onClose = (code, why = '') => { if (link === transport) shut(code, why); };
  };
  return {
    self, draw, roster, stats, attach, get slot() { return me; }, get phase() { return phase; }, get ready() { return synced; },
    /** One ticket opens one socket: after onClose, ask for a new ticket and connect again. */
    connect(url) {
      let ws; try { ws = new WebSocket(url); } catch { return onClose(1006, 'bad address'); }
      const t = { send: b => ws.send(b), close: () => ws.close(1000) };
      ws.binaryType = 'arraybuffer'; attach(t); ws.onmessage = e => t.onMessage(e.data); ws.onclose = e => t.onClose(e.code, e.reason);
    },
    close() { shut(1000, 'left'); },
    frame(dt, control) {
      if (me < 0) return;
      const t = now();
      if (t - c.pingAt >= 2000) { c.pingAt = t; pingView.setUint32(2, t); post(pingBuf); }
      if (!synced) return; if (!(dt > 0)) dt = 0;
      // The server saves up at most a quarter second for a late player, so a longer stall is not made up.
      c.acc = Math.min(c.acc + dt, c.dt * 6);
      while (synced && c.acc > c.dt - 1e-9) {
        // Waiting with one full step saved lets the first input after a rest leave at once.
        if (seq - acked >= MAX_UNSEEN || !input(control)) { c.acc = c.dt; break; }
        c.acc -= c.dt;
      }
      const fade = Math.exp(-30 * dt), k = c.acc / c.dt; c.ox *= fade; c.oz *= fade;
      draw.x = c.px + (self.x - c.px) * k + c.ox; draw.z = c.pz + (self.z - c.pz) * k + c.oz;
    },
    remote(slot, out) {
      const n = me < 0 || slot === me ? 0 : count[slot] | 0; if (!n) return false;
      const t = now() / 1000 + c.clock - c.delay, base = slot * HIST;
      let a = n - 1, b = a; while (a > 0 && a > n - HIST && hist[(base + a % HIST) * 6] > t) b = a--;
      const i = (base + a % HIST) * 6, j = (base + b % HIST) * 6, span = hist[j] - hist[i];
      const dx = hist[j + 1] - hist[i + 1], dz = hist[j + 2] - hist[i + 2], dy = hist[j + 3] - hist[i + 3];
      // Nobody can run 3 m between two snapshots, so that is a move to a new place and is not swept through walls.
      const k = span > 0 && dx * dx + dz * dz < 9 ? clamp((t - hist[i]) / span, 0, 1) : 0;
      out.x = hist[i + 1] + dx * k; out.z = hist[i + 2] + dz * k; out.yaw = hist[i + 3] + (dy - TAU * Math.round(dy / TAU)) * k;
      out.pitch = hist[i + 4] + (hist[j + 4] - hist[i + 4]) * k; out.stance = hist[(k < 0.5 ? i : j) + 5]; return true;
    },
  };
}
let net=null;
const online={seats:Array(6).fill(null),used:'',at:{x:0,z:0,yaw:0,pitch:0,stance:0},say:{forward:0,right:0,yaw:0,pitch:0,buttons:0},
 // a ticket opens one connection, so a lost one is not dialled again
 join(){const room=/[#&]room=(wss?:[^&]+)/.exec(location.hash)?.[1];if(!room||room===this.used)return;this.used=room;for(const c of game.chars)if(c!==game.you){c.out=true;c.show(false)}big('','Joining the match');net=makeNet({onRoster:L=>this.seat(L),onPhase:(p,ms)=>this.phase(p,ms),onClose:()=>this.leave()});net.connect(room)},
 leave(){if(!net)return;net=null;this.seats.fill(null);game.you=game.chars[0];game.you.wear(settings.vest);for(const c of game.chars)c.show(true);game.newPoint();feed('The online match closed. Playing offline',0)},
 seat(L){for(const p of L){const S=this.seats,was=S[p.slot];if(was&&was.team===p.team&&p.here)continue;if(was){was.out=true;was.show(false);S[p.slot]=null}if(!p.here)continue;
   const c=game.chars.find(c=>c.team===p.team&&!S.includes(c));if(!c)continue;S[p.slot]=c;const mine=p.slot===net.slot;
   if(mine&&c!==game.you){game.you.out=true;game.you.show(false);game.you.ghost(false);game.you.wear(ROSTER[game.you.team][game.you.i][2]);game.you=c;c.wear(settings.vest)}
   c.out=false;c.crouch=c.kneel=c.prone=c.slide=c.air=c.land=c.lean=0;c.ghost(mine);c.show(true);if(mine)me.yaw=-TEAM[c.team].dir*PI/2}},
 phase(p,ms){game.t=ms/1000;game.lastN=-1;clearTimeout(big.t);if(p===2)game.go();else{game.phase='count';big('',p?'':'Waiting for players')}},
 // your own step: the prediction moves you, the server corrects it. Aiming slows you by asking for less, which the server grants
 move(dt,f,r,sprint,can){const c=this.say,k=can?gun.ads>.5&&!sprint&&stance.st==='stand'?127*2.2/3.9:127:0;c.forward=f*k;c.right=r*k;c.yaw=me.yaw;c.pitch=me.pitch;c.buttons=(sprint?1:0)|(stance.st==='crouch'||stance.st==='kneel'?2:stance.st==='prone'?4:0);net.frame(dt,c);
  if(net?.ready){me.x=net.draw.x;me.z=net.draw.z;me.vx=net.self.vx;me.vz=net.self.vz}},
 tick(dt){if(net.slot<0)return;if(net.phase===1){game.t-=dt;const n=Math.ceil(game.t);if(n>0&&n!==game.lastN){game.lastN=n;big(String(n),'Off the break in');audio?.ui(520,.1,.25)}}
  player(dt);const o=this.at;for(let i=0;i<6&&net;i++){const c=this.seats[i];if(!c||i===net.slot||!net.remote(i,o))continue;const dx=o.x-c.x,dz=o.z-c.z,k=dx*dx+dz*dz<1?1/max(dt,1e-3):0;
   c.vx=damp(c.vx,dx*k,14,dt);c.vz=damp(c.vz,dz*k,14,dt);c.x=o.x;c.z=o.z;c.yaw=o.yaw;c.pitch=o.pitch;c.crouch=damp(c.crouch,o.stance?1:0,10,dt);c.prone=damp(c.prone,o.stance===2?1:0,9,dt);c.ready=damp(c.ready,hypot(c.vx,c.vz)>4.5?0:1,8,dt);c.pose(dt)}}};
