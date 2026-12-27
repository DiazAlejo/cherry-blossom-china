// Hub section 07a: models, setup. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { V3, MOVE, ORANGE, SPAWN, camera, canvas, canvasTex, COND, cv, scene } = hub;
/* ============================================================================
   7. MODELS
   The game's own blaster and soldier, whole or taken apart for the shelves.
   Blaster: metres, muzzle toward -z, bore at y = 0. Soldier: feet at y = 0,
   facing -z. models.js packs points and normals as whole numbers and each index
   as the step from the one before.
   ========================================================================== */
const MODELS = globalThis.MODELS; if (!MODELS) { bootFailed('The blasters did not load. Keep models.js in the same folder as hub.html and reload.'); throw new Error('models.js is missing'); }
// The game's blaster, hands and darts expect these names from the park. This page gives them its own: `bunkers` holds what darts
// make react, and with a field of no size (NX, NZ, NH) everything here counts as beyond the net, where darts look for real surfaces.
const me = { x: SPAWN.x, z: SPAWN.z, y: 0, vx: 0, vz: 0, yaw: SPAWN.yaw, pitch: 0, lean: 0, eye: MOVE.eye, bob: 0, bobA: 0 };
const app = { mode: 'game', active: false, mouse: 0, screen: null, keys: {}, ready: false }, stance = { lean: 0, vy: 0, land: 0 }, bunkers = [];
const vmScene = new THREE.Scene(), vmCam = new THREE.PerspectiveCamera(56, 1, 0.01, 6);
const patched = (m, key, patch) => { if (patch) m.onBeforeCompile = patch; m.customProgramCacheKey = () => `game ${key}`; return m; };
Object.assign(globalThis, {
  scene, cam: camera, canvas, renderer: hub.renderer, cv, ctex: canvasTex, COND, $: (q) => document.querySelector(q), $$: (q) => [...document.querySelectorAll(q)], me, app, stance, bunkers, vmScene, vmCam, trees: [], netFrame: [], NX: 0, NZ: 0, NH: 0, WY: -1, mood: { wind: new V3() }, held: (a) => a === 'aim' ? !!(app.mouse & 4) : a === 'fire' && !!(app.mouse & 1),
  U: { uTime: { value: 0 }, uCam: { value: camera.position } }, groundY: (x, z) => hub.floorAt(x, z, 99), TEAM: [{ hex: ORANGE }], game: { vestFor: (vest) => vest, on: false, phase: 'live', chars: [], you: { team: 0, out: false, wear() {} } },
  M: patched, Std: (o, key, patch) => patched(new THREE.MeshStandardMaterial(o), key, patch), Bas: (o, key, patch) => patched(new THREE.MeshBasicMaterial(o), key, patch),
});
Object.assign(hub, { MODELS, me, vmScene, app, stance, bunkers, vmCam });
})();
