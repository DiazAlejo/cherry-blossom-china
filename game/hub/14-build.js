// Hub section 14: build. A plain script hub.html loads in order; its names go on the shared hub object.
await loadingStep('Building the park…');
(function () {
'use strict';
const { M4, round, V3, own, UP, Kit, scene, buildTemple, buildPractice, buildRange, buildTargets, MOVERS, buildInside, buildShell, buildGrounds, buildLanterns, plantTrees, buildCity, bakeLight, sun, SUN } = hub;
/* ============================================================================
   14. BUILD
   ========================================================================== */
const hubGroup = new THREE.Group(), parts = {}; hubGroup.name = 'hub'; scene.add(hubGroup);
const templeTrim = new Kit('templeTrim'), columnFeet = [];
const clock0 = performance.now(), took = {}; const timed = (name, f) => { const t = performance.now(), r = f(); took[name] = round(performance.now() - t); return r; };
for (const [name, make] of Object.entries({ temple: () => buildTemple(templeTrim, columnFeet).build(), range: () => buildRange().build(), targets: buildTargets, practice: () => own(41, () => buildPractice().build()), storeShell: () => buildShell().build(), storeInside: () => buildInside().build(), grounds: () => buildGrounds().build(), lanterns: buildLanterns, trees: plantTrees, city: buildCity })) hubGroup.add(parts[name] = timed(name, make));
parts.templeTrim = templeTrim.build();
hubGroup.add(parts.templeTrim);
// Keep the shared shadow map and baked paving independent of the graphics setting.
for (const mesh of parts.templeTrim.children) mesh.castShadow = false;
hubGroup.updateMatrixWorld(true);
parts.grounds.traverse((o) => { if (/paving|turf/.test(o.name)) o.renderOrder = 1; }); // last, so the floor is not shaded where something stands in front
// What is a pixel or two each from afar is left out there: [mesh, metres, from where].
const DETAIL = [['goods', 70, [-28, 1.6, 0]], ['gear', 70, [-28, 1.6, 0]], ['dart', 24, [-30, 1.2, -11]]].map(([n, d, p]) => [parts.storeInside.getObjectByName(`storeInside.${n}`), d, new V3(...p)]);
const meshesOf = (...names) => names.flatMap((n) => { const l = []; parts[n].traverse((o) => { if (o.isMesh && !o.isInstancedMesh) l.push(o); }); return l; });
timed('light', () => {
  const T = meshesOf('temple'), G = meshesOf('range', 'targets', 'practice'), H = G.filter((m) => !MOVERS.some((v) => v.group === m.parent)), // H: without those that move, or each would leave its shade behind
    S = meshesOf('storeShell'), I = meshesOf('storeInside'), Y = meshesOf('grounds');
  bakeLight([{ meshes: T, receivers: meshesOf('templeTrim'), columnFeet, center: new V3(0, 9, 0), radius: 17 }, { meshes: G, casters: H, center: new V3(28.9, 2.5, 1.3), radius: 22 }, { meshes: S, center: new V3(-27.4, 2.5, 0), radius: 18 }, { meshes: I, center: new V3(-28, 1.6, 0), radius: 16, inside: true }, { meshes: Y, casters: [...Y, ...T, ...H, ...S], center: new V3(0, 0, -13), radius: 56 }]);
});
hub.finishRoofCaps(parts.temple);
{ // One still shadow map for the whole hub, fitted to it as the sun sees it.
  const D = SUN.dir, box3 = new THREE.Box3(new V3(-37, 0, -55), new V3(38, 9, 23)), view = new M4().lookAt(D, new V3(), UP), inv = view.clone().invert(), b = new THREE.Box3().copy(box3).applyMatrix4(inv), c = b.getCenter(new V3()).applyMatrix4(view), s = b.getSize(new V3());
  sun.position.copy(c).addScaledVector(D, s.z / 2 + 20); sun.target.position.copy(c); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.00006; sun.shadow.normalBias = 0.04; sun.shadow.radius = 2;
  Object.assign(sun.shadow.camera, { left: -s.x / 2, right: s.x / 2, top: s.y / 2 + 8, bottom: -s.y / 2, near: 1, far: s.z + 40 }); scene.add(sun, sun.target); hub.renderer.shadowMap.needsUpdate = true;
}

// These branches and their ancestors stay put. Targets and lanterns keep their live transforms.
for (const name of ['temple', 'range', 'practice', 'storeShell', 'storeInside', 'grounds', 'trees', 'city']) {
  parts[name].traverse((o) => { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; });
}

Object.assign(hub, { meshesOf, parts, DETAIL, took, timed, hubGroup, clock0 });
})();
