// Hub section 17b: others. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { camera, canvasTex, COND, cv, green, hypot, max, me, MOVE, scene } = hub;
/* ============================================================================
   17b. OTHERS
   Your own soldier, and the other players of an online hub. game/ui/account.js
   joins one after sign-in; hub.html#room=<ws address with a ticket> takes that
   place instead. Without either you walk alone.
   The server decides where everyone is; your own step is predicted.
   ========================================================================== */
camera.layers.enable(1); // the soldiers' light copies are drawn there
const NAMED = 18, NOTICE = 6000; // metres at which names can be read; milliseconds the line about a lost hub stays
const at = {}, still = { seq: 0, forward: 0, right: 0, buttons: 0 };

function nameTag(name) {
  const [c, x] = cv(512, 72); x.font = `700 46px ${COND}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 9; x.lineJoin = 'round'; x.strokeStyle = 'rgba(20,12,16,.8)'; x.fillStyle = '#fff6f2';
  x.strokeText(name, 256, 38, 490); x.fillText(name, 256, 38, 490);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(c), transparent: true, depthWrite: false, fog: false, toneMapped: false })); tag.scale.set(1.42, 0.2, 1); scene.add(tag); return tag;
}

// The hub's shadows are drawn once, so each soldier gets a soft shade underfoot instead.
const shades = (() => {
  const [c, x] = cv(64, 64), g = x.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(20,12,24,.6)'); g.addColorStop(1, 'rgba(20,12,24,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTex(c), transparent: true, depthWrite: false }), NetShared.HUB_CAPACITY);
  m.count = 0; m.frustumCulled = false; m.renderOrder = 2; scene.add(m); return m; // after the paving, which is drawn last of what is solid
})(), spot = new THREE.Matrix4();

const person = (seat) => { const c = new Char(0, seat); green(c.paint); c.root.traverse((o) => { o.castShadow = false; }); c.ready = 0; c.show(false); return c; }; // the hub's shadow map is drawn once and would keep a soldier's shadow

const others = {
  you: person(0), // the title screen's soldier too, which wears the vest picked there
  net: null, seats: new Map(), spare: [], vest: -1, said: '', saidAt: 0,
  // Leaves the hub without a word; whoever asks says why.
  quit() { const { net } = this; this.net = null; hub.field.clear(); net?.close(); for (const slot of [...this.seats.keys()]) this.leave(slot); },
  // `same`: the player already in the hub joins again, so the old connection stays until the new one has its place, or the server would give the place up.
  join(address, same = false) {
    if (!same) this.quit();
    let line; try { line = NetShared.webSocketTransport(address); } catch { this.quit(); return this.say('The online hub address is not valid. You are walking alone.'); }
    const old = this.net, net = this.net = new NetShared.RoomClient(line, 'hub'); let inside = false;
    net.onReady = () => { if (net.team !== NetShared.NO_TEAM) return net.close(); old?.close(); inside = true; this.vest = -1; this.say(''); }; // a match's ticket belongs to index.html
    net.onField = (view) => { if (this.net === net) hub.field.receive(view); };
    net.onRoster = () => { if (this.net === net) this.seat(); };
    net.onSignal = ({ slot, signal }) => { const c = slot === net.slot ? this.you : this.seats.get(slot); if (this.net === net && c) hub.talk.signalled(c, signal); };
    net.onClose = () => { old?.close(); if (this.net !== net) return; this.quit(); this.say(inside ? 'The online hub closed. You are walking alone.' : 'Could not join the online hub. You are walking alone.'); hub.privateGame.disconnected(); };
  },
  say(text) { this.said = text; this.saidAt = 0; },
  notice(now) { if (this.said && now - (this.saidAt ||= now) > NOTICE) this.said = ''; return this.said; }, // timed from when it is first shown, not from behind the title
  seat() {
    const { roster, slot: mine } = this.net;
    for (const slot of [...this.seats.keys()]) if (!roster.has(slot)) this.leave(slot);
    for (const [slot, { name, vest }] of roster) {
      if (slot === mine) continue;
      let c = this.seats.get(slot);
      if (!c) {
        c = this.spare.pop() ?? person(slot % 3);
        c.x = c.z = NaN; this.seats.set(slot, c);
      }
      if (c.called !== name) { if (c.tag) this.untag(c); c.called = name; c.tag = nameTag(name); c.tag.visible = false; }
      c.wear(NetShared.VESTS[vest]);
    }
  },
  untag(c) { scene.remove(c.tag); c.tag.material.map.dispose(); c.tag.material.dispose(); c.tag = c.called = null; },
  leave(slot) { const c = this.seats.get(slot); c.show(false); hub.talk.hush(c); this.untag(c); this.seats.delete(slot); this.spare.push(c); },
  // Your own step. False when nobody but this page decides it.
  walk(dt, ask) {
    const net = this.net; if (!net?.predictor?.state) return false;
    const vest = NetShared.VESTS.indexOf(settings.vest); if (vest !== this.vest && vest >= 0) net.wear(this.vest = vest);
    net.frame(dt, ask); const { state } = net.predictor; me.x = net.draw.x; me.z = net.draw.z; me.y = net.draw.hop; me.vx = state.vx; me.vz = state.vz; return true;
  },
  rest(dt) { still.yaw = me.yaw; still.pitch = me.pitch; this.walk(dt, still); }, // a menu is up: stand, and stay in the hub
  // `afoot` is false while the title or a view of the models has the picture
  draw(dt, afoot) {
    let n = 0; const y = this.you;
    if (afoot) {
      Object.assign(y, { x: me.x, y: me.eye - MOVE.eye, z: me.z, vx: me.vx, vz: me.vz, yaw: me.yaw, pitch: me.pitch, lean: me.lean, ready: 0 }); // on the smoothed height the camera uses, or it would jump up each step
      if (y.shown === y.hidden) y.show(!y.hidden); y.pose(dt); if (!y.hidden) shades.setMatrixAt(n++, spot.makeTranslation(y.x, y.y + 0.02, y.z));
    }
    hub.talk.drawSaid(y, dt, afoot && !y.hidden);
    for (const [slot, c] of this.seats) {
      if (!this.net.remote(slot, at)) continue;
      const dx = at.x - c.x, dz = at.z - c.z, k = dx * dx + dz * dz < 1 ? 1 / max(dt, 1e-3) : 0; // false for NaN too, the first time
      c.vx = damp(c.vx, k && dx * k, 14, dt); c.vz = damp(c.vz, k && dz * k, 14, dt); c.x = at.x; c.z = at.z; c.y = at.hop; c.yaw = at.yaw; c.pitch = at.pitch; c.lean = at.lean;
      if (n < NetShared.HUB_CAPACITY) shades.setMatrixAt(n++, spot.makeTranslation(c.x, c.y + 0.02, c.z));
      if (!c.shown) c.show(true); c.pose(dt); c.tag.position.set(c.x, c.y + 1.96, c.z); c.tag.visible = hypot(c.x - camera.position.x, c.z - camera.position.z) < NAMED; hub.talk.drawSaid(c, dt, true);
    }
    shades.count = n; shades.instanceMatrix.needsUpdate = n > 0;
  },
};
// A page kept for Back can retain its socket after navigation.
addEventListener('pagehide', () => others.quit());
Object.assign(hub, { others });
})();
