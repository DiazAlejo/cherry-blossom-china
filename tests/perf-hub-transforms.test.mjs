import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import * as THREE from 'three';
import { HUB_MOVE } from '../backend/shared/hub.ts';

async function loadHub() {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight();
  const drill = { setAttribute() {} }, renderer = {
    shadowMap: {}, initRenderTarget() {}, copyTextureToTexture() {}, setRenderTarget() {},
    render(shades) { this.shades = shades; },
  };
  const tile = { u0: 0, u1: 1, v0: 0, v1: 1 }, materials = new Map();
  const hub = {
    scene, sun, renderer, SUN: { dir: new THREE.Vector3(1, 2, 1).normalize() }, U: { uMoving: { value: 0 } },
    MAT: new Proxy({}, { get(_, name) {
      if (!materials.has(name)) materials.set(name, new THREE.MeshBasicMaterial({ transparent: name === 'net' }));
      return materials.get(name);
    } }),
    CELL: new Proxy({ lane: Array(6).fill(tile), metres: Array(4).fill(tile) }, { get: (cells, name) => cells[name] ?? tile }),
    bakeLight() {},
  };
  const context = createContext({ hub, THREE, performance, loadingStep() {}, NetShared: { HUB_MOVE }, document: { getElementById: (id) => id === 'drill' ? drill : { animate() {} } } });
  const load = (name) => {
    const script = readFileSync(new URL(`../game/hub/${name}.js`, import.meta.url), 'utf8');
    return runInContext(`(async () => {\n${script}\n})()`, context, { filename: name });
  };
  for (const name of ['00-start', '01-map', '02-shapes', '05-shared-parts']) await load(name);
  // Supply atlas coordinates and a display blaster without loading the page or its GPU assets.
  hub.panel = (w, h) => hub.box(w, h, 0.01);
  hub.WAYS = [{ whole: hub.box(0.2, 0.05, 0.1) }];
  for (const name of ['06-temple', '08-range']) await load(name);
  for (const name of ['buildInside', 'buildShell', 'buildGrounds']) hub[name] = () => new hub.Kit(name);
  for (const name of ['buildLanterns', 'plantTrees', 'buildCity']) hub[name] = () => new THREE.Group();
  scene.position.set(1, 2, 3);
  scene.updateMatrixWorld();
  await load('14-build');
  await load('15-targets-in-motion');
  return hub;
}

// Intent: a full hub should spend no frame time recomputing fixed transforms while targets and their shadows still move.
test('fixed hub meshes keep their draw inputs without per-frame transform math, while range targets and their shadows move', async (t) => {
  const { scene, parts, RUNNERS, PIECES, TARGETS, renderer, sun, U, setMoving, runTargets, hitPiece, stampShadows } = await loadHub();
  const staticNodes = [], meshes = [];
  for (const part of [parts.temple, parts.range, parts.practice]) part.traverse((o) => {
    staticNodes.push(o);
    if (o.isMesh) meshes.push({ o, geometry: o.geometry, material: o.material, parent: o.parent, order: o.renderOrder, world: o.matrixWorld.clone() });
  });
  assert.ok(meshes.some(({ o }) => o.name === 'range.net' && o.material.transparent));
  assert.ok(meshes.some(({ o }) => o.name === 'practice.button'));
  let local = 0, world = 0;
  for (const o of staticNodes) {
    assert.deepEqual(o.matrixWorld.elements, new THREE.Matrix4().makeTranslation(1, 2, 3).elements);
    const update = o.updateMatrix.bind(o), multiply = o.matrixWorld.multiplyMatrices.bind(o.matrixWorld);
    o.updateMatrix = () => { local++; return update(); };
    o.matrixWorld.multiplyMatrices = (...args) => { world++; return multiply(...args); };
  }
  const runner = RUNNERS[0], piece = PIECES.find((p) => p.act === 'swing');
  const trolley = TARGETS.find(({ group }) => group === runner.group).still;
  const trolleyMesh = trolley.group.children[0], pieceMesh = piece.group.children[0];
  const startTrolley = trolleyMesh.matrixWorld.clone(), startPiece = pieceMesh.matrixWorld.clone();
  setMoving(true);
  hitPiece(piece, { v: new THREE.Vector3() });
  const frames = 12;
  for (let i = 0; i < frames; i++) {
    runTargets(1 / 60);
    scene.updateMatrixWorld();
  }
  assert.equal(U.uMoving.value, 1);
  assert.notDeepEqual(trolleyMesh.matrixWorld.elements, startTrolley.elements);
  assert.notDeepEqual(pieceMesh.matrixWorld.elements, startPiece.elements);
  const map = sun.shadow.map = new THREE.WebGLRenderTarget(64, 64);
  map.depthTexture = new THREE.DepthTexture(64, 64);
  stampShadows();
  for (const mover of [trolley, piece]) {
    const shadow = renderer.shades.children.find((m) => m.geometry === mover.shade);
    assert.equal(shadow.matrixWorld, mover.group.matrixWorld);
  }
  for (const { o, geometry, material, parent, order, world: original } of meshes) {
    assert.equal(o.geometry, geometry);
    assert.equal(o.material, material);
    assert.equal(o.parent, parent);
    assert.equal(o.renderOrder, order);
    assert.deepEqual(o.matrixWorld.elements, original.elements);
  }
  assert.deepEqual({ local, world }, { local: 0, world: 0 });
  t.diagnostic(`${frames} scene updates across ${staticNodes.length} real static nodes: ${local} local compositions and ${world} world multiplications`);
});
