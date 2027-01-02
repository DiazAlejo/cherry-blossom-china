// Hub section 13: sky and light. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { abs, ceil, clamp, Color, cos, M4, min, mix, PI, round, sin, sqrt, V3, MAP, draw, NOISE, quad, QUAD, quadCam, quadScene, scene, LIT_MAX, MAT, U, lamps } = hub;
/* ============================================================================
   13. SKY AND LIGHT
   Golden hour, like the game: a low warm sun from the south-east.
   ========================================================================== */
const SUN = { dir: new V3(0.62, 0.42, 0.66).normalize(), color: new Color(1, 0.6, 0.32), power: 4.9 };
Object.assign(U, { uSunC: { value: SUN.color.clone().multiplyScalar(SUN.power) }, uSunD: { value: SUN.dir } });
const sun = new THREE.DirectionalLight(SUN.color, SUN.power);
const pmrem = new THREE.PMREMGenerator(hub.renderer);
const HAZE = { color: new Color(0.82, 0.68, 0.70), density: 0.0048 };
const skyRT = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
{
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uSunD: U.uSunD, below: { value: new Color(0.56, 0.47, 0.55) } }, vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 uSunD, below; ${NOISE}
      float crest(float a, float k, float P) { return vn(vec2(a * P, k), P) * 0.58 + vn(vec2(a * P * 2.0, k + 3.0), P * 2.0) * 0.27 + vn(vec2(a * P * 5.0, k + 7.0), P * 5.0) * 0.11 + vn(vec2(a * P * 14.0, k + 9.0), P * 14.0) * 0.04; }
      void main() {
        vec3 v = normalize(d); float s = clamp(dot(v, uSunD), 0.0, 1.0), side = clamp(0.5 + 0.5 * dot(normalize(v.xz + 1e-5), normalize(uSunD.xz)), 0.0, 1.0), y = max(v.y, 0.0);
        vec3 low = mix(vec3(0.86, 0.64, 0.66), vec3(1.35, 0.78, 0.40), pow(side, 2.0)), midc = mix(vec3(0.36, 0.52, 0.86), vec3(0.70, 0.64, 0.72), pow(side, 3.0)), top = vec3(0.11, 0.25, 0.66);
        vec3 c = mix(low, midc, smoothstep(0.0, 0.24, y)); c = mix(c, top, smoothstep(0.12, 0.85, y));
        vec2 q = v.xz / (y + 0.16); float cl = smoothstep(0.52, 0.86, fbm(q * vec2(0.9, 1.7) + 4.0, 512.0)) * smoothstep(0.02, 0.2, y); c = mix(c, mix(vec3(0.92, 0.78, 0.80), vec3(1.5, 1.05, 0.72), side * side), cl * 0.6);
        c += vec3(1.0, 0.62, 0.32) * (0.5 * pow(s, 9.0) + 1.3 * pow(s, 90.0)) + vec3(1.0, 0.78, 0.5) * 26.0 * smoothstep(0.99955, 0.99985, s);
        float a = atan(v.z, v.x) / 6.2831853 + 0.5; vec3 haze = mix(low, vec3(0.46, 0.52, 0.74), 0.4);
        for (int i = 0; i < 3; i++) { float f = float(i), h = (0.150 - 0.036 * f) * (0.22 + 1.05 * crest(a, 20.0 + f * 11.0, 9.0 + f * 6.0)); float k = smoothstep(0.0016, -0.0016, v.y - h), folds = fbm(vec2(a * 90.0, v.y * 60.0 + f * 9.0), 90.0); vec3 m = mix(vec3(0.07, 0.13, 0.25) * (0.7 + 0.7 * folds) + vec3(0.10, 0.045, 0.02) * smoothstep(0.45, 0.7, folds), haze, 0.52 - 0.14 * f); m = mix(m, haze, 0.62 * (1.0 - smoothstep(0.0, max(h, 0.01), v.y))); c = mix(c, m, k); }
        c = mix(c, below, smoothstep(0.004, -0.02, v.y)); gl_FragColor = vec4(c, 1.0); }` });
  const world = new THREE.Scene(), eye = new THREE.CubeCamera(0.1, 10, skyRT), tone = hub.renderer.toneMapping; world.add(new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), mat)); const shoot = () => { hub.renderer.toneMapping = THREE.NoToneMapping; eye.update(hub.renderer, world); hub.renderer.toneMapping = tone; };
  shoot(); scene.environment = pmrem.fromCubemap(skyRT.texture).texture; // what surfaces reflect: dim ground below the horizon
  mat.uniforms.below.value = HAZE.color; shoot(); mat.dispose(); // what you see: haze there, so the edge of the land does not show
}
scene.background = skyRT.texture; scene.fog = new THREE.FogExp2(HAZE.color, HAZE.density);
{ // What shiny things in the store reflect: a bright room with rows of ceiling lights, daylight on one side.
  const room = new THREE.Scene(), wallMat = (r, g, b) => new THREE.MeshBasicMaterial({ color: new Color(r, g, b), side: THREE.BackSide }), all = new THREE.Mesh(new THREE.BoxGeometry(28, 3, 10.4), [wallMat(0.5, 0.5, 0.5), wallMat(0.5, 0.5, 0.5), wallMat(0.62, 0.61, 0.58), wallMat(0.3, 0.29, 0.27), wallMat(0.9, 0.78, 0.7), wallMat(0.45, 0.42, 0.4)]); room.add(all);
  const lightMat = new THREE.MeshBasicMaterial({ color: new Color(9, 8.8, 8.4) }); for (let i = 0; i < 12; i++) for (const z of [-3, 0, 3]) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.3), lightMat); m.position.set(mix(-12, 12, i / 11), 1.46, z); room.add(m); }
  room.rotation.y = PI / 2; const env = pmrem.fromScene(room, 0, 0.1, 40).texture; for (const n of ['white', 'steel2', 'goods', 'goodsPlain', 'floor', 'slush', 'ceiling']) MAT[n].envMap = env;
  room.traverse((o) => { o.geometry?.dispose(); [o.material].flat().forEach((m) => m?.dispose()); });
}
pmrem.dispose();

/* Light bake. Each zone is drawn as a depth map from directions all around it;
   every corner adds up the light of the directions it can see. Upward ones carry
   sky, downward ones the ground, sunlit or not, and blocked ones a little bounce. */
const DIRS = Array.from({ length: 112 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 112, r = sqrt(1 - y * y), a = i * 2.399963; return new V3(cos(a) * r, y, sin(a) * r); });
const ROOM_LIGHT = [0.98, 0.94, 0.86];
function skyToward(dirs, blur) { // average sky color around each direction
  const n = dirs.length, t = new THREE.WebGLRenderTarget(n, 1, { type: THREE.HalfFloatType, depthBuffer: false }), out = new Uint16Array(n * 4);
  const m = new THREE.ShaderMaterial({ depthTest: false, uniforms: { sky: { value: skyRT.texture }, dir: { value: dirs } }, vertexShader: QUAD, fragmentShader: `uniform samplerCube sky; uniform vec3 dir[${n}]; void main() { gl_FragColor = vec4(textureLod(sky, dir[int(gl_FragCoord.x)], ${blur.toFixed(1)}).rgb, 1.0); }` });
  draw(m, t); hub.renderer.readRenderTargetPixels(t, 0, 0, n, 1, out); m.dispose(); t.dispose(); return dirs.map((_, i) => [0, 1, 2].map((j) => min(THREE.DataUtils.fromHalfFloat(out[i * 4 + j]), 3)));
}
function columnContact(x, z, feet) {
  let shade = 0;
  for (const foot of feet) {
    const distance = Math.hypot(x - foot.x, z - foot.z) - foot.radius;
    const near = 1 - clamp(distance / 0.58);
    shade = Math.max(shade, near * near * (3 - 2 * near));
  }
  return 1 - 0.24 * shade;
}
function bakeLight(jobs) {
  const sky = skyToward(DIRS, 7), up = [0, 0, 0]; DIRS.forEach((d, i) => { if (d.y > 0) for (let j = 0; j < 3; j++) up[j] += sky[i][j] * d.y * 4 * PI / DIRS.length; });
  U.uSkyUp.value.setRGB(...up).multiplyScalar(0.9); U.uSkyDown.value.setRGB(up[0] * 0.30 + 0.20, up[1] * 0.27 + 0.12, up[2] * 0.24 + 0.05);
  const SIZE = 1536, dep = new THREE.WebGLRenderTarget(SIZE, SIZE, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); dep.depthTexture = new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType);
  const sunDep = new THREE.WebGLRenderTarget(2048, 2048, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); sunDep.depthTexture = new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType);
  const cam = new THREE.OrthographicCamera(), solidMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), aim = (c, r, d) => { Object.assign(cam, { left: -r, right: r, top: r, bottom: -r, near: 0, far: 2 * r }); cam.updateProjectionMatrix(); cam.position.copy(c).addScaledVector(d, r); cam.up.set(0, abs(d.y) > 0.95 ? 0 : 1, abs(d.y) > 0.95 ? 1 : 0); cam.lookAt(c); cam.updateMatrixWorld(); return new M4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); };
  const stage = (meshes) => { const s = new THREE.Scene(); for (const m of meshes) { const c = new THREE.Mesh(m.geometry, solidMat); c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld); c.matrixWorld.copy(m.matrixWorld); s.add(c); } s.matrixWorldAutoUpdate = false; return s; };
  const uni = { tP: { value: null }, tN: { value: null }, tD: { value: dep.depthTexture }, tS: { value: sunDep.depthTexture }, uM: { value: new M4() }, uSunM: { value: new M4() }, uL: { value: new V3() }, uSky: { value: new V3() }, uUp: { value: new V3(...up) }, uSun: { value: new V3(SUN.color.r, SUN.color.g, SUN.color.b).multiplyScalar(SUN.power * SUN.dir.y) }, uRoom: { value: new V3(...ROOM_LIGHT) }, uInside: { value: 0 }, uBias: { value: new THREE.Vector2() } };
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, uniforms: uni, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `precision highp float; precision highp sampler2D; uniform sampler2D tP, tN, tD, tS; uniform mat4 uM, uSunM; uniform vec3 uL, uSky, uUp, uSun, uRoom; uniform float uInside; uniform vec2 uBias;
      vec3 ground(vec3 p) { vec3 g = p + uL * (max(p.y, 0.0) / -uL.y); vec3 s = (uSunM * vec4(g + vec3(0.0, 0.05, 0.0), 1.0)).xyz * 0.5 + 0.5; float lit = step(s.z - 0.001, texture2D(tS, s.xy).r); return vec3(0.36, 0.34, 0.31) / PI * (uUp * 0.75 + uSun * lit); }
      void main() { ivec2 c = ivec2(gl_FragCoord.xy); vec3 p = texelFetch(tP, c, 0).xyz, n = texelFetch(tN, c, 0).xyz; float k = dot(n, uL); if (k <= 0.0) discard;
        vec4 q = uM * vec4(p + n * uBias.x + uL * uBias.y, 1.0); vec3 s = q.xyz * 0.5 + 0.5; float vis = 0.0; for (int i = 0; i < 4; i++) vis += 0.25 * step(s.z, texture2D(tD, s.xy + (vec2(float(i & 1), float(i >> 1)) - 0.5) / ${SIZE}.0).r);
        vec3 open, shut;
        bool indoors = p.x < ${(MAP.store.x1 + 0.1).toFixed(2)} && p.x > ${(MAP.store.x0 + 0.25).toFixed(2)} && abs(p.z) < 14.8 && p.y < 3.2; if (uInside < 0.5 && indoors && n.x < 0.3) { open = shut = uRoom * 0.55; } else if (uInside < 0.5) { open = uL.y > 0.0 ? uSky : ground(p); shut = (uUp * 0.07 + uSun * 0.075) * vec3(1.0, 0.84, 0.70); }
        else { shut = uRoom * 0.34; open = uL.y > 0.0 ? uRoom : uRoom * 0.56; float t = (${MAP.store.x1.toFixed(2)} - p.x) / uL.x, y = p.y + uL.y * t; if (uL.x > 0.0 && t > -0.2) open = y > 3.05 ? uRoom : y < 0.12 ? uRoom * 0.56 : (y > 0.46 && y < 2.42) ? (uL.y > 0.0 ? uSky : ground(p)) * 0.9 : shut; }
        gl_FragColor = vec4(mix(shut, open, vis) * k, 1.0); }`.replaceAll('PI', '3.14159265') });
  const keep = { shadow: hub.renderer.shadowMap.enabled, auto: hub.renderer.autoClear, tone: hub.renderer.toneMapping }; hub.renderer.shadowMap.enabled = false; hub.renderer.autoClear = false; hub.renderer.toneMapping = THREE.NoToneMapping;
  const half = new Float32Array(65536); for (let i = 0; i < 65536; i++) half[i] = THREE.DataUtils.fromHalfFloat(i);
  const casts = (m) => !m.material.transparent && !/ceiling|floor|paving|panelLight|turf/.test(m.name) && !m.isInstancedMesh;
  { const all = stage(jobs.filter((j) => !j.inside).flatMap((j) => j.meshes).filter(casts)); uni.uSunM.value.copy(aim(new V3(0, 0, -6), 54, SUN.dir)); hub.renderer.setRenderTarget(sunDep); hub.renderer.clear(); hub.renderer.render(all, cam); }
  const v = new V3(), n = new V3(), nm = new THREE.Matrix3();
  for (const { meshes: surfaces, receivers = [], casters = surfaces, center, radius, inside, columnFeet } of jobs) {
    const meshes = [...surfaces, ...receivers];
    let count = 0; const from0 = meshes.map((m) => { const o = count; count += m.geometry.attributes.position.count; return o; }), W = 2048, H = ceil(count / W), P = new Float32Array(W * H * 4), N = new Float32Array(W * H * 4);
    meshes.forEach((m, j) => { const p = m.geometry.attributes.position, q = m.geometry.attributes.normal; nm.getNormalMatrix(m.matrixWorld); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(P, (from0[j] + i) * 4); n.fromBufferAttribute(q, i).applyMatrix3(nm).normalize().toArray(N, (from0[j] + i) * 4); } });
    const tex = (d) => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }, tP = uni.tP.value = tex(P), tN = uni.tN.value = tex(N);
    const acc = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), world = stage(casters.filter(casts));
    const texel = 2 * radius / SIZE; uni.uBias.value.set(texel * 0.9 + 0.004, texel * 0.6 + 0.003); uni.uInside.value = inside ? 1 : 0; quad.material = mat; hub.renderer.setRenderTarget(acc); hub.renderer.setClearColor(0, 0); hub.renderer.clear();
    DIRS.forEach((d, i) => { uni.uL.value.copy(d); uni.uSky.value.set(...sky[i]); uni.uM.value.copy(aim(center, radius, d)); hub.renderer.setRenderTarget(dep); hub.renderer.clear(); hub.renderer.render(world, cam); hub.renderer.setRenderTarget(acc); hub.renderer.render(quadScene, quadCam); });
    const buf = new Uint16Array(W * H * 4); hub.renderer.readRenderTargetPixels(acc, 0, 0, W, H, buf); const gain = 4 * PI / DIRS.length, near = lamps.filter((l) => l.at.distanceTo(center) < radius + 6 && (!inside || l.at.x < MAP.store.x1));
    meshes.forEach((m, j) => { const a = m.geometry.attributes.aLit; if (!a) return;
      const feet = m.name === 'temple.flag' && columnFeet;
      for (let i = 0; i < a.count; i++) { const o = (from0[j] + i) * 4, light = feet ? gain * columnContact(P[o], P[o + 2], feet) : gain, E = [half[buf[o]] * light, half[buf[o + 1]] * light, half[buf[o + 2]] * light];
      for (const l of near) { const x = l.at.x - P[o], y = l.at.y - P[o + 1], z = l.at.z - P[o + 2], q = x * x + y * y + z * z; if (q > 49) continue; const r = sqrt(q), c = (x * N[o] + y * N[o + 1] + z * N[o + 2]) / r * 0.8 + 0.2; if (c <= 0) continue; const f = l.power * c / (q + 0.12) * (1 - q / 49) ** 2 * (l.down ? clamp(y / r * 1.4 - 0.2) : 1); E[0] += l.color[0] * f; E[1] += l.color[1] * f; E[2] += l.color[2] * f; }
      for (let c = 0; c < 3; c++) a.array[i * 4 + c] = min(255, round(sqrt(E[c] / LIT_MAX) * 255)); } a.needsUpdate = true; });
    [tP, tN, acc].forEach((x) => x.dispose());
  }
  hub.renderer.setRenderTarget(null); hub.renderer.shadowMap.enabled = keep.shadow; hub.renderer.autoClear = keep.auto; hub.renderer.toneMapping = keep.tone; [dep, dep.depthTexture, sunDep, sunDep.depthTexture, mat, solidMat].forEach((x) => x.dispose());
}

function buildPaperPools() {
  const anchors = lamps.filter((lamp) => lamp.paper).slice(0, 8);
  // Depth testing keeps the spill on the receiving floor and behind soldiers without adding shadow casters.
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 pool;
      void main() { pool = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 pool;
      void main() {
        float fade = max(0.0, 1.0 - dot(pool, pool));
        gl_FragColor = vec4(0.5, 0.2, 0.05, 0.36 * fade * fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.3, 3.3).rotateX(-PI / 2), material, anchors.length);
  pools.name = 'paperLanternPools';
  anchors.forEach(({ at: { x, y, z } }, i) => {
    pools.setMatrixAt(i, new M4().makeTranslation(x, hub.floorAt(x, z, y) + 0.008, z));
  });
  return pools;
}

Object.assign(hub, { SUN, bakeLight, buildPaperPools, sun, HAZE });
})();
