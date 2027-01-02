// Hub section 03: renderer and textures. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { $, cos, PI, sin, face, shape } = hub;
/* ============================================================================
   3. RENDERER AND TEXTURES
   Every texture is drawn here at load: surfaces by the graphics chip, lettering
   on canvases. Nothing is downloaded.
   ========================================================================== */
const canvas = $('stage');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { bootFailed('This browser could not start WebGL 2. Turn on hardware acceleration and reload.'); throw e; }
// The procedural textures live on the lost context; restoring WebGL alone does not rebuild them.
canvas.addEventListener('webglcontextlost', () => {
  hub.graphicsLost = true;
  bootFailed('The hub’s graphics stopped.', true);
});
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.97;
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 0.08, 900);
camera.rotation.order = 'YXZ';

const quadCam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), quadScene = new THREE.Scene(); quad.frustumCulled = false; quadScene.add(quad);
function draw(mat, target) { quad.material = mat; const keep = renderer.getRenderTarget(), tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); renderer.setRenderTarget(keep); renderer.toneMapping = tone; }
const QUAD = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const NOISE = `float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 x, float P) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(mod(i, P)), h1(mod(i + vec2(1, 0), P)), f.x), mix(h1(mod(i + vec2(0, 1), P)), h1(mod(i + vec2(1, 1), P)), f.x), f.y); }
  float fbm(vec2 x, float P) { float s = 0.0, a = 0.52; for (int i = 0; i < 5; i++) { s += a * vn(x, P); x = x * 2.0 + 7.0; P *= 2.0; a *= 0.5; } return s; }`;
const REPEAT = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping };
// `body` sets c, the color as a multiplier near 0.85, and h, the height in metres, for u in 0..1 over `size` metres.
function surface(body, size, px = 1024, relief = 1) {
  const raw = new THREE.WebGLRenderTarget(px, px, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, ...REPEAT });
  const out = (o) => new THREE.WebGLRenderTarget(px, px, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 6, ...REPEAT, ...o });
  const flat = { depthTest: false, depthWrite: false, vertexShader: QUAD };
  const A = new THREE.ShaderMaterial({ ...flat, fragmentShader: `varying vec2 u; ${NOISE} void main() { vec3 c = vec3(0.85); float h = 0.0; ${body} gl_FragColor = vec4(c, h); }` }); draw(A, raw);
  const color = out({ colorSpace: THREE.SRGBColorSpace }), normal = out({}), t = { value: raw.texture };
  // Alpha keeps roughness variation linear beside the sRGB color so the material can read both in one fetch.
  const B = new THREE.ShaderMaterial({ ...flat, uniforms: { t }, fragmentShader: `varying vec2 u; uniform sampler2D t; void main() { vec4 a = texture2D(t, u);
    vec3 c = clamp(a.rgb, 0.0, 1.0); gl_FragColor = vec4(c, 1.0 - dot(c, vec3(0.2126, 0.7152, 0.0722))); }` }); draw(B, color);
  const C = new THREE.ShaderMaterial({ ...flat, uniforms: { t }, fragmentShader: `varying vec2 u; uniform sampler2D t; void main() { float e = 1.0 / ${px}.0, k = ${(relief / (2 * size / px)).toFixed(4)};
    vec2 g = vec2(texture2D(t, u + vec2(e, 0)).a - texture2D(t, u - vec2(e, 0)).a, texture2D(t, u + vec2(0, e)).a - texture2D(t, u - vec2(0, e)).a) * k; gl_FragColor = vec4(normalize(vec3(-g, 1.0)) * 0.5 + 0.5, 1.0); }` }); draw(C, normal);
  [raw, A, B, C].forEach((x) => x.dispose());
  color.texture.repeat.setScalar(1 / size); normal.texture.repeat.setScalar(1 / size);
  return { map: color.texture, normalMap: normal.texture };
}
const TEX = {
  flag: surface(`float row = floor(u.y * 4.0), x = fract(u.x + h1(vec2(row, 3.0))) * 3.0, d1 = 1.0 + (h1(vec2(row, 7.0)) - 0.5) * 0.5, d2 = 2.0 + (h1(vec2(row, 8.0)) - 0.5) * 0.5;
    float id = x < d1 ? 0.0 : x < d2 ? 1.0 : 2.0, dy = min(fract(u.y * 4.0), 1.0 - fract(u.y * 4.0)) * 0.75, d = min(dy, min(min(x, 3.0 - x), min(abs(x - d1), abs(x - d2)))), n = fbm(u * 12.0, 12.0), f = fbm(u * 60.0, 60.0);
    d += (f - 0.5) * 0.012; float j = smoothstep(0.004, 0.017, d), k = h1(vec2(row + 2.0, id + 5.0)); c = mix(vec3(0.36, 0.34, 0.31), vec3(0.80 + 0.13 * k) * mix(vec3(1.02, 1.0, 0.95), vec3(0.95, 0.99, 1.02), h1(vec2(id, row))) * (0.80 + 0.28 * n + 0.14 * (f - 0.5)), j);
    h = j * 0.008 + 0.004 * n + 0.0026 * f;`, 3),
  sett: surface(`vec2 g = vec2(u.x * 8.0, u.y * 10.0); g.x += 0.5 * mod(floor(g.y), 2.0); g.x = mod(g.x, 8.0); vec2 id = floor(g), q = abs(fract(g) - 0.5); float k = h1(id + 3.0), f = fbm(u * 40.0, 40.0);
    q += 0.03 * (k - 0.5); float d = 0.5 - pow(pow(q.x, 5.0) + pow(q.y, 5.0), 0.2), j = smoothstep(0.03, 0.10, d); c = mix(vec3(0.34, 0.32, 0.29), vec3(0.70 + 0.24 * k) * (0.84 + 0.3 * f), j); h = 0.012 * smoothstep(0.0, 0.26, d) + 0.004 * k * j + 0.003 * f;`, 1.4),
  plank: surface(`float b = u.y * 6.0, id = floor(b), e = min(fract(b), 1.0 - fract(b)) * 0.15, k = h1(vec2(id, 2.0)); vec2 g = vec2(u.x * 4.0 + k * 9.0, u.y * 64.0); float n = fbm(vec2(g.x, g.y), 64.0), w = vn(vec2(u.x * 5.0, u.y * 24.0), 120.0);
    float seam = min(abs(fract(u.x + k) - 0.5) * 1.8, 1.0), j = smoothstep(0.001, 0.005, min(e, seam)); c = vec3(0.70 + 0.2 * k) * (0.72 + 0.5 * n) * mix(0.45, 1.0, j) * (0.92 + 0.14 * w); h = 0.004 * j + 0.0016 * n;`, 1.8),
  grain: surface(`float n = fbm(vec2(u.x * 5.0, u.y * 70.0 + 1.6 * vn(u * vec2(4.0, 4.0), 4.0)), 70.0), w = vn(u * vec2(3.0, 18.0), 18.0); c = vec3(0.66 + 0.42 * n) * (0.9 + 0.16 * w); h = 0.0022 * n;`, 1.4),
  roof: surface(`float r = abs(u.x - 0.5) * 2.0, lap = fract(u.y), f = fbm(u * 14.0, 14.0); c = vec3(0.86) * (0.42 + 0.58 * smoothstep(1.0, 0.45, r)) * mix(0.38, 1.0, smoothstep(0.0, 0.10, lap)) * (0.82 + 0.3 * f); h = 0.03 * r * r + 0.024 * (1.0 - lap) + 0.002 * f;`, 1, 512, 3),
  turf: surface(`float a = fbm(u * 9.0, 9.0), b = vn(u * vec2(150.0, 60.0) + 3.0 * a, 300.0), d = vn(u.yx * vec2(130.0, 70.0) + 2.0 * a, 300.0), t = 0.42 + 0.3 * a + 0.5 * max(b, d); c = vec3(0.80 + 0.2 * a, 1.0, 0.62) * t; h = 0.012 * max(b, d);`, 2),
  sand: surface(`float a = fbm(u * 7.0, 7.0), b = fbm(u * 70.0, 70.0), w = 0.5 + 0.5 * sin((u.y * 9.0 + 0.5 * sin(u.x * 6.2832)) * 6.2832); c = vec3(0.72 + 0.16 * a + 0.24 * b); h = 0.006 * w * a + 0.006 * b;`, 1.6),
  tiles: surface(`vec2 g = u * 2.0, q = min(fract(g), 1.0 - fract(g)) * 0.6; float e = min(q.x, q.y), j = smoothstep(0.002, 0.007, e), n = vn(u * 190.0, 190.0), m = vn(u * 90.0 + 9.0, 90.0), k = h1(floor(g)); c = vec3(0.88 + 0.03 * k) - 0.20 * smoothstep(0.78, 0.86, n) - vec3(0.02, 0.10, 0.14) * smoothstep(0.80, 0.88, m); c *= mix(0.62, 1.0, j); h = 0.0012 * j;`, 1.2),
};
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const canvasTex = (c, o = {}) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return Object.assign(t, o); };
const noiseRT = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, ...REPEAT });
{ const m = new THREE.ShaderMaterial({ depthTest: false, vertexShader: QUAD, fragmentShader: `varying vec2 u; ${NOISE} void main() { gl_FragColor = vec4(fbm(u * 6.0, 6.0), fbm(u * 6.0 + 31.0, 6.0), fbm(u * 24.0, 24.0), 1.0); }` }); draw(m, noiseRT); m.dispose(); }

/* Lettering and pictures share one sheet per kind, so all signs cost one draw call. */
class Sheet {
  constructor(w, h) { [this.c, this.x] = cv(w, h); this.w = w; this.h = h; this.rows = []; this.used = 0; }
  cell(w, h, paint) {
    let row = this.rows.filter((r) => r.h >= h && r.x + w <= this.w).sort((a, b) => a.h - b.h)[0];
    if (!row) { if (this.used + h > this.h) throw new Error('sign sheet is full'); this.rows.push(row = { x: 0, y: this.used, h }); this.used += h + 4; }
    const x = this.x, X = row.x, Y = row.y; row.x += w + 4; x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.translate(X, Y); paint(x, w, h); x.restore();
    return { u0: (X + 1) / this.w, u1: (X + w - 1) / this.w, v0: 1 - (Y + h - 1) / this.h, v1: 1 - (Y + 1) / this.h };
  }
}
const SERIF = '"Songti SC","STSong","Noto Serif SC","SimSun",Georgia,serif', SANS = '"PingFang SC","Heiti SC","Microsoft YaHei","Noto Sans SC","Avenir Next",Arial,sans-serif', COND = '"Avenir Next Condensed","DIN Condensed","Bahnschrift","Arial Narrow",sans-serif';
function text(x, s, X, Y, size, color, font = SANS, weight = 700, width = 1e4) { x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${weight} ${size}px ${font}`; x.fillText(s, X, Y + size * 0.04, width); }
function blossom(x, X, Y, r, petal, heart, line = 0) {
  x.save(); x.translate(X, Y); for (let i = 0; i < 5; i++) { x.save(); x.rotate(i * PI * 2 / 5); x.beginPath(); x.moveTo(0, -r * 0.1); x.bezierCurveTo(-r * 0.62, -r * 0.34, -r * 0.48, -r * 0.98, -r * 0.13, -r); x.lineTo(0, -r * 0.82); x.lineTo(r * 0.13, -r); x.bezierCurveTo(r * 0.48, -r * 0.98, r * 0.62, -r * 0.34, 0, -r * 0.1); x.fillStyle = petal; x.fill(); if (line) { x.strokeStyle = heart; x.lineWidth = line; x.stroke(); } x.restore(); }
  x.fillStyle = heart; x.beginPath(); x.arc(0, 0, r * 0.15, 0, PI * 2); x.fill(); x.strokeStyle = heart; x.lineWidth = r * 0.035; for (let i = 0; i < 10; i++) { const a = i * PI / 5 + 0.3; x.beginPath(); x.moveTo(0, 0); x.lineTo(cos(a) * r * 0.4, sin(a) * r * 0.4); x.stroke(); x.beginPath(); x.arc(cos(a) * r * 0.42, sin(a) * r * 0.42, r * 0.04, 0, PI * 2); x.fill(); } x.restore();
}
const SIGNS = new Sheet(2048, 2944), GOODS = new Sheet(2048, 1280);
// A flat picture w by h facing +z, showing one cell of a sheet.
const panel = (w, h, c) => { const s = shape(); face(s, [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]], [0, 0, 1], [[c.u0, c.v0], [c.u1, c.v0], [c.u1, c.v1], [c.u0, c.v1]]); return s; };

Object.defineProperty(hub, 'renderer', { get: () => renderer, set: (v) => { renderer = v; }, enumerable: true });
Object.assign(hub, { noiseRT, TEX, canvasTex, SIGNS, GOODS, cv, blossom, REPEAT, panel, scene, camera, canvas, COND, text, SERIF, SANS, Sheet, NOISE, QUAD, draw, quad, quadScene, quadCam });
})();
