// Hub section 04: materials. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { Color, PI, V3, blossom, canvasTex, cv, GOODS, noiseRT, REPEAT, SIGNS, TEX } = hub;
/* ============================================================================
   4. MATERIALS
   Sky light, bounce from the ground and lamps are worked out once at load and
   kept at every corner (aLit) so the scene needs no point lights.
   ========================================================================== */
const LIT_MAX = 8;
const U = { uTime: { value: 0 }, uNoise: { value: noiseRT.texture }, uSett: { value: TEX.sett.map }, uSettN: { value: TEX.sett.normalMap }, uSkyUp: { value: new Color() }, uSkyDown: { value: new Color() }, uMoving: { value: 0 }, uPaperSun: { value: 0 } };
function lit(mat, key, { grime = 1, loose = false, vert = '', frag = '', rough = '', normal = '', surface = false } = {}) {
  mat.vertexColors = true; mat.userData.loose = loose;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uGrime: { value: grime } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLit; varying vec3 vLit; varying vec3 vW;')
      .replace('#include <color_vertex>', `#include <color_vertex>\nvColor.rgb *= vColor.rgb; vLit = aLit.rgb * aLit.rgb * ${LIT_MAX}.0;`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
vec4 worldPoint = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
worldPoint = instanceMatrix * worldPoint;
#endif
vW = (modelMatrix * worldPoint).xyz;
${vert}`);
    if (surface) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>',
      'vec4 bakedSurface = texture2D(map, vMapUv); diffuseColor.rgb *= bakedSurface.rgb;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNoise, uSett, uSettN; uniform vec3 uSkyUp, uSkyDown; uniform float uGrime; varying vec3 vLit; varying vec3 vW;')
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 surfaceGrain; { vec2 w = abs(normalize(cross(dFdx(vW), dFdy(vW)))).y > 0.6 ? vW.xz : vec2(vW.x + vW.z, vW.y); vec3 g = texture2D(uNoise, w * 0.23).rgb, k = texture2D(uNoise, w.yx * 0.9 + 0.37).rgb; surfaceGrain = vec3(g.r, g.g, k.b); diffuseColor.rgb *= mix(1.0, 0.70 + 0.36 * g.r + 0.24 * k.b, uGrime); }\n${frag}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + normal)
      .replace('#include <lights_fragment_maps>', `irradiance += vLit;
        radiance += (material.roughness > 0.8 ? RECIPROCAL_PI * mix(uSkyDown, uSkyUp, dot(inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), vec3(0.0, 0.5, 0.0)) + 0.5) : getIBLRadiance(geometryViewDir, geometryNormal, material.roughness)) * clamp(dot(vLit, vec3(0.3, 0.5, 0.2)) * 0.75, 0.0, 1.0);`); // stone, plaster and turf blur the sky to two colors, so they skip the costly lookup
  };
  mat.customProgramCacheKey = () => 'lit' + key; return mat; // materials with the same key must inject the same shader code
}
const std = (o) => new THREE.MeshStandardMaterial(o);
const signTex = canvasTex(SIGNS.c), goodsTex = canvasTex(GOODS.c);
const cofferTex = (() => { // painted ceiling panels, blossoms on four grounds
  const [c, x] = cv(512, 512); ['#1f5b50', '#f0dfb6', '#f0dfb6', '#274b78'].forEach((bg, i) => {
    const X = i % 2 * 256, Y = (i >> 1) * 256, light = i === 1 || i === 2; x.fillStyle = bg; x.fillRect(X, Y, 256, 256); x.strokeStyle = '#d3a03c'; x.lineWidth = 6; x.strokeRect(X + 20, Y + 20, 216, 216);
    x.beginPath(); x.arc(X + 128, Y + 128, 88, 0, PI * 2); x.fillStyle = light ? '#e6cb8c' : '#17423b'; x.fill(); x.stroke(); blossom(x, X + 128, Y + 132, 74, light ? '#d8456a' : '#ffd3dd', light ? '#fbe6b0' : '#d3a03c');
  });
  const t = canvasTex(c, REPEAT); t.repeat.setScalar(1 / 2.08); return t;
})();
const netTex = (() => { const [c, x] = cv(128, 128); x.strokeStyle = '#fff'; x.lineWidth = 9; x.lineCap = 'square'; x.beginPath(); for (const o of [-128, 0, 128]) { x.moveTo(o, 0); x.lineTo(o + 128, 128); x.moveTo(o + 128, 0); x.lineTo(o, 128); } x.stroke(); const t = canvasTex(c, REPEAT); t.repeat.setScalar(1 / 0.11); return t; })();
// Only explicit High changes the baked hub at load. Auto keeps the stock mesh budget.
const highSurfaces = settings.graphics === 'high';
const wornSurface = (roughness, tex, opts = {}, grime = 1, loose = false) => lit(
  std({ roughness, ...tex, ...opts }), 'wornSurface',
  { surface: true, rough: 'roughnessFactor += 0.20 * (bakedSurface.a - 0.25);', grime, loose });
const stone = lit(std({ roughness: 0.9 }), highSurfaces ? 'stoneRelief' : 'stone', {
  rough: 'roughnessFactor += 0.10 * (surfaceGrain.r - 0.5);' + (highSurfaces ? 'roughnessFactor += 0.07 * (stoneHeight - 0.5);' : ''),
  frag: highSurfaces ? `vec3 stoneN = abs(normalize(cross(dFdx(vW), dFdy(vW))));
    vec2 stoneUV = stoneN.y > max(stoneN.x, stoneN.z) ? vW.xz : (stoneN.x > stoneN.z ? vW.zy : vW.xy);
    float stoneHeight = texture2D(uNoise, stoneUV * 1.35).b;` : '',
  // Derivatives perturb the existing normal in view space, without a tangent map or another stone texture.
  normal: highSurfaces ? `vec3 stoneDx = dFdx(-vViewPosition), stoneDy = dFdy(-vViewPosition);
    vec3 stoneRx = cross(stoneDy, normal), stoneRy = cross(normal, stoneDx);
    float stoneDet = dot(stoneDx, stoneRx);
    vec3 stoneSlope = sign(stoneDet) * (dFdx(stoneHeight) * stoneRx + dFdy(stoneHeight) * stoneRy);
    normal = normalize(max(abs(stoneDet), 1e-8) * normal - 0.006 * stoneSlope);` : '',
});
const MAT = {
  paint: lit(std({ roughness: 0.6 }), 'paint'), lacquer: lit(std({ roughness: 0.38 }), 'paint'), plaster: lit(std({ roughness: 0.92 }), 'wall', { rough: 'roughnessFactor += 0.07 * (surfaceGrain.g - 0.5);', frag: 'diffuseColor.rgb *= mix(vec3(0.74, 0.71, 0.66), vec3(1.0), smoothstep(0.0, 0.7, vW.y + 0.35 * texture2D(uNoise, vW.xz * 0.6 + vW.y * 0.3).b));' }),
  stone, capBake: stone, flag: wornSurface(0.85, TEX.flag, {}, 0.7),
  wood: wornSurface(0.66, TEX.grain, {}, 0.7, true), plank: wornSurface(0.62, TEX.plank, {}, 0.7),
  roof: wornSurface(0.5, TEX.roof, { metalness: 0.12, side: THREE.DoubleSide }), turf: lit(std({ roughness: 0.95, ...TEX.turf }), 'map'), sand: lit(std({ roughness: 0.95, ...TEX.sand }), 'map', { grime: 0.6 }),
  gold: lit(std({ metalness: 0.92, roughness: 0.32 }), 'paint', { grime: 0.6 }), bronze: lit(std({ metalness: 0.75, roughness: 0.46 }), 'paint'), steel: lit(std({ metalness: 0.85, roughness: 0.36, shadowSide: THREE.DoubleSide }), 'paint', { grime: 0.4 }),
  coffer: lit(std({ roughness: 0.7, map: cofferTex }), 'cof', { grime: 0.5 }), sign: lit(std({ roughness: 0.6, map: signTex }), 'sgn', { grime: 0.35 }),
  paving: lit(std({ roughness: 0.86, ...TEX.flag }), 'pave'),
  hedge: lit(std({ roughness: 0.95, normalMap: TEX.turf.normalMap }), 'hedge'),
  net: lit(std({ roughness: 0.9, alphaMap: netTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 'net', { grime: 0 }),
  halo: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), // light on the ground: black adds nothing, so it fades out at its edge
  paper: new THREE.MeshBasicMaterial({ vertexColors: true }), lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
  signGlow: new THREE.MeshBasicMaterial({ map: signTex, color: new Color().setScalar(1.35) }),
  // The store. Glass only adds its reflection, so what is behind it keeps its full color.
  white: lit(std({ roughness: 0.42 }), 'paint', { grime: 0 }), gear: lit(std({ roughness: 0.42 }), 'paint', { grime: 0 }), dart: lit(std({ roughness: 0.6 }), 'paint', { grime: 0 }), white2: lit(std({ roughness: 0.42, shadowSide: THREE.DoubleSide }), 'paint', { grime: 0.15 }), steel2: lit(std({ metalness: 0.85, roughness: 0.3 }), 'paint', { grime: 0 }), goodsPlain: lit(std({ roughness: 0.5 }), 'paint', { grime: 0 }),
  goods: lit(std({ roughness: 0.4, map: goodsTex }), 'gds', { grime: 0 }), floor: lit(std({ roughness: 0.16, ...TEX.tiles }), 'map', { grime: 0.12 }), ceiling: lit(std({ roughness: 0.9, emissive: 0x4a4844 }), 'paint', { grime: 0 }), slush: lit(std({ roughness: 0.12 }), 'paint', { grime: 0 }),
  panelLight: new THREE.MeshBasicMaterial({ vertexColors: true }), lantern: std({ vertexColors: true, roughness: 0.55 }), button: new THREE.MeshBasicMaterial(),
  glass: lit(std({ color: 0x000000, roughness: 0.03, opacity: 0.1, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 'glass', { grime: 0 }),
};
{ // Lit paper and lamps: brighter than white, so the tone curve lets them glow.
  const glow = (m, key, k) => { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>\nvColor.rgb *= vColor.rgb * ${k};`); }; m.customProgramCacheKey = () => key; m.userData.flat = true; };
  glow(MAT.lamp, 'lamp', '2.6'); glow(MAT.halo, 'halo', '1.0'); glow(MAT.panelLight, 'panelLight', '1.9'); MAT.signGlow.userData.flat = MAT.paper.userData.flat = MAT.button.userData.flat = true;
  MAT.button.onBeforeCompile = (s) => { s.uniforms.uMoving = U.uMoving; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uMoving;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(0.85, 0.035, 0.02), vec3(0.12, 1.9, 0.42), uMoving);'); }; MAT.button.customProgramCacheKey = () => 'button'; // red at rest, green while the targets move
  const paperSun = `uniform vec3 uSunD; uniform float uPaperSun;
    float throughPaper(vec3 n) { return uPaperSun * (0.25 + 0.75 * max(0.0, -dot(n, normalize(mat3(viewMatrix) * uSunD)))); }`; // the quarter is sun scattered round inside the lantern, so the side facing the sun warms too
  const paperUniforms = (s) => Object.assign(s.uniforms, { uSunD: U.uSunD, uPaperSun: U.uPaperSun });
  MAT.paper.onBeforeCompile = (s) => { // hottest round the belly where you look straight in, darker at the ribs and by the caps
    paperUniforms(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying float vRib; ${paperSun}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vRib = position.y;
        vec3 n = normalize(normalMatrix * normal);
        float facing = abs(dot(n, normalize(mvPosition.xyz)));
        float belly = clamp((length(normal.xz) - 0.15) / 0.85, 0.0, 1.0);
        float heat = facing * facing * (0.55 + 0.45 * belly);
        vColor.rgb *= vColor.rgb * (vec3(0.55, 0.42, 0.35) + heat * vec3(2.6, 4.7, 3.7) + throughPaper(n) * vec3(0.45, 1.1, 0.8));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRib;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.72 + 0.28 * smoothstep(0.0, 0.3, abs(fract(vRib * 13.0) - 0.5) * 2.0);');
  }; MAT.paper.customProgramCacheKey = () => 'paper';
  // The game's paper lantern: the paper glows, caps and tassel do not.
  // The paper takes only a third of the sun: this page's sun is stronger, and the full share bleached the game's red to orange.
  const m = MAT.lantern; m.customProgramCacheKey = () => 'lantern';
  m.onBeforeCompile = (s) => {
    paperUniforms(s);
    s.uniforms.uTime = U.uTime; s.uniforms.uWind = { value: new V3(0.6, 0, -0.4) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uWind; varying float vL;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${LANTERN_SWAY}
        vL *= (0.72 + 0.36 * clamp(1.0 - abs(position.y + 0.48) / 0.28, 0.0, 1.0)) * (1.0 + 0.33 * sin((instanceMatrix * vec4(position, 1.0)).y * 1.3));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vL; ${paperSun}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vL > 0.0 ? 0.35 : 1.0;')
      .replace('#include <emissivemap_fragment>', `float facing = max(0.0, dot(normal, normalize(vViewPosition)));
        totalEmissiveRadiance += vL * (vColor.rgb * vec3(1.6, 1.0, 0.7) + vec3(0.34, 0.075, 0.014) * pow(facing, 3.0) + vec3(0.2, 0.05, 0.01) * throughPaper(normal));`);
  };
}
{ // The plaza floor: flagstones on the two crossing paths and the spawn circle, small setts elsewhere, joined by dark kerbs.
  const m = MAT.paving, base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { base(s);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec2 gp = vW.xz; float gr = length(gp), gd = min(min(abs(gp.x), abs(gp.y)) - 3.3, gr - 10.9), gk = smoothstep(-0.012, 0.012, gd), gb = smoothstep(0.17, 0.155, abs(gd + 0.02));
        float gi = smoothstep(0.075, 0.06, abs(gr - 9.9)) * step(gd, -0.2); vec3 gn = mix(texture2D(normalMap, gp / 3.0).xyz, texture2D(uSettN, gp / 1.4).xyz, gk * (1.0 - gb)) * 2.0 - 1.0;
        vec4 flagSample = texture2D(map, gp / 3.0), settSample = texture2D(uSett, gp / 1.4);
        float pavingRough = mix(mix(flagSample.a, settSample.a, gk), 0.55, max(gb, gi));
        vec3 ga = mix(flagSample.rgb * vec3(1.0, 0.97, 0.92), settSample.rgb * vec3(0.72, 0.71, 0.72), gk); ga = mix(ga, vec3(0.30, 0.29, 0.29), max(gb, gi)); diffuseColor.rgb *= ga;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor += 0.16 * (pavingRough - 0.25);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vec3(gn.x, gn.z, -gn.y)), 0.0)).xyz);'); };
}

Object.assign(hub, { MAT, signTex, goodsTex, U, LIT_MAX, highSurfaces });
})();
