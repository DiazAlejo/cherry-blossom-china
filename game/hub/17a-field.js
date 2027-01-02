(function () {
'use strict';
const { MAP: { field }, scene, camera, canvasTex, cv, COND, LIT_MAX, Kit, box, face, shape, unit } = hub;
const { atHubArena, COVER_KINDS, MAPS, ROUND, TEAM_SIZE, TEAMS, VESTS, Interpolator, climbRise, placements } = NetShared;
const FRESH = 1.5, HOLD_FINAL = 8, DELAY = 0.24; // seconds; draw behind the 5 Hz feed without predicting through cover
const cx = (field.x0 + field.x1) / 2, cz = (field.z0 + field.z1) / 2;
const [boardCanvas, ctx] = cv(768, 224), tex = canvasTex(boardCanvas);
const board = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 1.6), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
board.name = 'Arena scoreboard';
board.position.set(cx, 4.24, field.z1 + 0.16);
scene.add(board);
let scoreKey;
function paintScore(score) {
  const key = score?.join(':') ?? '';
  if (key === scoreKey) return;
  scoreKey = key;
  ctx.fillStyle = '#241b1f'; ctx.fillRect(0, 0, 768, 224);
  ctx.strokeStyle = '#ad8042'; ctx.lineWidth = 5; ctx.strokeRect(4, 4, 760, 216);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const label = (text, x, y, size, ink) => { ctx.font = `800 ${size}px ${COND}`; ctx.fillStyle = ink; ctx.fillText(text, x, y); };
  if (!score) {
    label('Playing field', 384, 75, 57, '#fff0d2');
    label('No match in play', 384, 150, 39, '#dac8aa');
  } else {
    const final = score.includes(ROUND.points);
    label(final ? 'Final score' : `First to ${ROUND.points}`, 384, 37, 38, '#fff0d2');
    MATCH_TEAMS.forEach(({ name, lit }, i) => {
      const x = i ? 576 : 192;
      label(name, x, 91, 41, lit);
      label(score[i], x, 163, 91, lit);
    });
  }
  tex.needsUpdate = true;
}
paintScore(null);

// The cover's own red, ink and cream; the bell keeps its timber red
const tints = { bell: 0xb65133, keep: 0x2c2830, bamboo: 0x2c2830, log: 0xeee6d2 };
// Use the actual match's cover silhouettes, merged into a single mesh and fitted inside the hub's smaller net.
function court(map) {
  const kit = new Kit('Field cover');
  for (const { type, x, z, r } of placements(map)) kit.within(x, 0, z, r, () => {
    const ink = tints[type] ?? 0xc8312b;
    for (const part of COVER_KINDS[type].hit) {
      if ('b' in part) {
        const [x, y, z, hx, hy, hz, ry = 0] = part.b;
        kit.add('paint', box(hx * 2, hy * 2, hz * 2), x, y, z, ink, 0, ry);
      } else {
        const [bottom, top, scale, ...ring] = part.p, g = shape();
        const foot = [], crown = [];
        for (let i = 0; i < ring.length; i += 2) {
          foot.push([ring[i], bottom, ring[i + 1]]);
          crown.push([ring[i] * scale, top, ring[i + 1] * scale]);
        }
        face(g, crown, [0, 1, 0]);
        foot.forEach((a, i) => {
          const j = (i + 1) % foot.length, b = foot[j];
          face(g, [a, b, crown[j], crown[i]], unit([b[2] - a[2], (1 - scale) * 0.5, a[0] - b[0]]));
        });
        kit.add('paint', g, 0, 0, 0, ink);
      }
    }
  });
  const g = kit.build();
  for (const mesh of g.children) {
    mesh.castShadow = false;
    // The map is chosen after the hub's light bake; give its shaded faces the park's sky fill.
    const ambient = Math.round(255 * Math.sqrt(0.65 / LIT_MAX));
    mesh.geometry.getAttribute('aLit').array.fill(ambient);
  }
  return g;
}

const figures = [], drawing = new Interpolator(), pose = {};
let cover, map, sample, receivedAt = -Infinity, finalUntil = -Infinity, sx, sz;
function hideFigures() {
  for (const c of figures) if (c?.shown) c.show(false);
  if (cover) cover.visible = false;
}
function clear() {
  for (let slot = 0; slot < figures.length; slot++) drawing.remove(slot);
  sample = null; receivedAt = finalUntil = -Infinity;
  hideFigures(); paintScore(null);
}
function receive(view) {
  const now = performance.now() / 1000;
  if (!view) {
    if (now >= finalUntil) clear();
    return;
  }
  const next = MAPS[view.map];
  if (!next) return clear();
  if (next !== map || sample?.round !== view.round) for (let slot = 0; slot < figures.length; slot++) drawing.remove(slot);
  const final = view.score.includes(ROUND.points);
  finalUntil = final ? now + HOLD_FINAL : -Infinity;
  receivedAt = now; sample = view;
  paintScore(view.score);
  if (next !== map && !final) {
    if (cover) { scene.remove(cover); for (const m of cover.children) m.geometry.dispose(); }
    map = next;
    sx = (field.x1 - field.x0) / (2 * map.fx + 4.4); sz = (field.z1 - field.z0) / (2 * map.fz + 4.4);
    cover = court(map); cover.position.set(cx, 0, cz); cover.scale.set(sx, 1, sz); scene.add(cover);
  }
  const seats = new Map(view.players.map(p => [p.slot, p]));
  for (let slot = 0; slot < TEAM_SIZE * TEAMS; slot++) {
    const p = seats.get(slot);
    if (!p) { drawing.remove(slot); if (figures[slot]?.shown) figures[slot].show(false); continue; }
    drawing.push(slot, { ...p, time: now });
    const team = slot % TEAMS;
    if (!figures[slot]) {
      const c = figures[slot] = new Char(team, Math.floor(slot / TEAMS), MATCH_TEAMS[team]);
      c.root.name = 'Arena player';
      // The hub stamps its shadow map once; moving figures must not leave a frozen shadow.
      c.root.traverse(o => { o.castShadow = false; });
      c.show(false);
    }
    const c = figures[slot];
    if (c.vest !== p.vest) { c.vest = p.vest; c.wear(VESTS[p.vest]); }
  }
}
function draw(dt) {
  if (!sample) return;
  const now = performance.now() / 1000;
  if (now >= Math.max(receivedAt + FRESH, finalUntil)) return clear();
  if (!atHubArena(camera.position.x, camera.position.z) && !atHubArena(hub.me.x, hub.me.z)) return hideFigures();
  if (cover) cover.visible = finalUntil === -Infinity;
  for (const p of sample.players) {
    if (!drawing.sample(p.slot, now - DELAY, pose)) continue;
    const c = figures[p.slot], { stance, slide, hop, climb, dive, vault, recover, yaw, pitch, lean } = pose;
    Object.assign(c, { yaw, pitch, lean, dive, vault, recover, x: cx + pose.x * sx, z: cz + pose.z * sz, y: climb === undefined ? hop : climbRise(climb),
      vx: p.vx * sx, vz: p.vz * sz, crouch: stance !== 0 || dive > 0 || recover > 0 ? 1 : 0,
      kneel: stance === 3 ? 1 : 0, prone: stance === 2 || dive > 0 || recover > 0 ? 1 : 0,
      slide: slide > 0 ? 1 : 0, air: hop > 0 && climb === undefined ? 1 : 0, ready: climb === undefined ? 1 : 0 });
    if (!c.shown) c.show(true);
    c.pose(dt);
  }
}
Object.assign(hub, { field: { receive, clear, draw } });
})();
