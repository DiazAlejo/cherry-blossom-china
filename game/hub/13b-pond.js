(function () {
'use strict';
const { camera, canvas, EAST_POND, koi, scene, SUN, TEX, U } = hub;
const { x, z, w, d } = EAST_POND;
const level = 0.41, bottom = 0.16;
const half = new THREE.Vector2(w / 2 - 0.30, d / 2 - 0.30);
const plane = new THREE.PlaneGeometry(2 * half.x, 2 * half.y).rotateX(-Math.PI / 2);
const vertexShader = `varying vec3 world;
  void main() { vec4 pos = modelMatrix * vec4(position, 1.0); world = pos.xyz;
    gl_Position = projectionMatrix * viewMatrix * pos; }`;
const bedShader = `uniform sampler2D stone;
  uniform vec3 tone;
  uniform vec2 center, halfSize;
  uniform float time, depth;
  ${CAUSTIC_NET}
  float bank(vec2 p) { vec2 edge = halfSize - abs(p - center); return min(edge.x, edge.y); }
  vec3 bed(vec2 p, bool high) {
    vec3 grit = texture2D(stone, p / 3.0).rgb;
    // Deep teal under warm shallows keeps the pale koi readable through the water and its sky reflection.
    vec3 gravel = tone * mix(vec3(1.42, 1.21, 0.88), vec3(0.70, 0.91, 1.06), smoothstep(0.0, 0.68, bank(p)))
      * (0.8 + 0.4 * grit.g);
    vec2 at = (p - center) * 2.8;
    if (!high) return gravel + 0.24 * causticNet(at + time * vec2(0.11, -0.08), 23.0);
    vec2 bend = 0.18 * sin(at.yx / 2.8 * vec2(5.0, 7.0) + time);
    float shallows = mix(0.06, depth, smoothstep(0.0, 0.68, bank(p)));
    return gravel + 0.36 * exp(-shallows * 3.0) * causticNet(at + bend, 23.0 + time * 0.55);
  }`;
const bedUniforms = { stone: { value: TEX.flag.map }, tone: { value: new THREE.Color(0x4b8c78) }, time: U.uTime, center: { value: new THREE.Vector2(x, z) },
  halfSize: { value: half }, depth: { value: level - bottom } };
const projection = new THREE.Matrix4();
const submerged = new THREE.Scene();
submerged.environment = scene.environment;
// The surface filters this capture's colour, so past the bed's rim it must hold the bed's tone, never a black clear.
submerged.background = bedUniforms.tone.value;
const light = new THREE.DirectionalLight(SUN.color, SUN.power);
light.position.copy(SUN.dir);
submerged.add(light);
const floor = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader, uniforms: bedUniforms,
  fragmentShader: `varying vec3 world; ${bedShader} void main() { gl_FragColor = vec4(bed(world.xz, true), 1.0); }` }));
floor.name = 'eastPond.bed'; floor.position.set(x, bottom, z); submerged.add(floor);
const uniforms = {
  ...bedUniforms, sky: { value: scene.background }, sun: { value: SUN.dir }, fogColor: { value: scene.fog.color }, fogDensity: { value: 0 },
  height: { value: level },
  high: { value: false }, captured: { value: false }, colorMap: { value: null }, depthMap: { value: null }, project: { value: projection }, unproject: { value: new THREE.Matrix4() },
};
const water = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader, uniforms,
  fragmentShader: `precision highp sampler2D;
    varying vec3 world;
    uniform samplerCube sky; uniform sampler2D colorMap, depthMap;
    uniform float height, fogDensity;
    uniform vec3 sun, fogColor;
    uniform bool high, captured; uniform mat4 project, unproject;
    ${bedShader}
    void main() {
      vec3 eye = normalize(cameraPosition - world);
      vec2 p = world.xz, ripple = vec2(sin(dot(p, vec2(8.3, 4.1)) - time * 2.1),
        sin(dot(p, vec2(-3.7, 11.2)) + time * 1.6));
      float shore = smoothstep(0.01, 0.32, bank(p));
      vec2 offset = shore * (ripple * 0.033 - eye.xz * 0.14);
      vec3 under = bed(p + offset, high);
      float waterDepth = depth * mix(0.22, 1.0, shore);
      if (captured) {
        vec4 shifted = project * vec4(world + vec3(offset.x, 0.0, offset.y), 1.0);
        vec2 uv = shifted.xy / shifted.w * 0.5 + 0.5;
        if (shifted.w > 0.0 && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) {
          ivec2 size = textureSize(depthMap, 0), pixel = ivec2(uv * vec2(size));
          float z = texelFetch(depthMap, pixel, 0).r;
          // Depth is read at one texel center, never blended across an edge; colour is filtered.
          vec2 ndc = (vec2(pixel) + 0.5) / vec2(size) * 2.0 - 1.0;
          vec4 hit = unproject * vec4(ndc, z * 2.0 - 1.0, 1.0);
          vec3 point = hit.xyz / hit.w;
          float below = height - point.y;
          if (z < 1.0 && below > 0.002 && bank(point.xz) > 0.0) {
            float use = shore * smoothstep(0.0, 0.12, bank(point.xz));
            under = mix(under, texture(colorMap, uv).rgb, use);
            waterDepth = mix(waterDepth, below, use);
          }
        }
      }
      vec3 normal = normalize(vec3(ripple.x * 0.046, 1.0, ripple.y * 0.046));
      vec3 reflected = reflect(-eye, normal);
      // The mirrored ray stays above the sky's ridge line, which the regular ripple would otherwise stamp onto the water in rows.
      vec3 mirror = textureLod(sky, vec3(reflected.x, max(reflected.y, 0.22), reflected.z), 3.0).rgb;
      float fresnel = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, eye), 0.0, 1.0), 5.0);
      vec3 clearWater = mix(under, vec3(0.045, 0.25, 0.20), 1.0 - exp(-waterDepth * 1.4));
      // Held low at grazing angles too, or the bright evening sky bleaches the koi from across the yard.
      vec3 color = mix(clearWater, mirror, min(fresnel, 0.15) * mix(0.25, 0.6, shore));
      color += vec3(0.8, 0.46, 0.18) * pow(max(dot(reflected, sun), 0.0), 55.0) * 0.38;
      float haze = length(cameraPosition - world) * fogDensity;
      gl_FragColor = vec4(mix(color, fogColor, 1.0 - exp(-haze * haze)), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
water.name = 'eastMaplePond'; water.position.set(x, bottom, z); scene.add(water);
const size = new THREE.Vector2(), minSize = new THREE.Vector2(1, 1), frustum = new THREE.Frustum();
const bounds = new THREE.Box3(new THREE.Vector3(x - half.x, level, z - half.y), new THREE.Vector3(x + half.x, level, z + half.y));
const center = new THREE.Vector3(x, level, z);
let target;
function clearCapture() {
  uniforms.captured.value = false;
  uniforms.colorMap.value = uniforms.depthMap.value = null;
}
function release() {
  clearCapture();
  if (target) { target.dispose(); target = null; }
}
function drawDirect() {
  // Without a capture the surface shades the bed below the koi, so the same school uses world depth.
  water.position.y = bottom;
  if (koi.mesh.parent !== scene) scene.add(koi.mesh);
}
function prepare(graphics, seconds) {
  koi.animate(seconds, graphics);
  uniforms.high.value = graphics === 'high';
  uniforms.fogDensity.value = scene.fog.density;
  clearCapture();
  if (!uniforms.high.value) { release(); drawDirect(); return; }
  if (camera.position.y <= level || camera.position.distanceToSquared(center) > 32 ** 2) { drawDirect(); return; }
  camera.updateMatrixWorld();
  projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  if (!frustum.setFromProjectionMatrix(projection).intersectsBox(bounds)) { drawDirect(); return; }
  water.position.y = level;
  if (koi.mesh.parent !== submerged) submerged.add(koi.mesh);
  const { renderer } = hub;
  renderer.getDrawingBufferSize(size).multiplyScalar(0.5).floor().max(minSize);
  if (!target) {
    target = new THREE.WebGLRenderTarget(size.x, size.y, {
      depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType) });
  } else target.setSize(size.x, size.y);
  // Only the submerged scene is drawn here. Leave the world sun's pending update for the full world draw.
  const keep = renderer.getRenderTarget(), autoClear = renderer.autoClear, shadows = renderer.shadowMap.enabled;
  try {
    renderer.shadowMap.enabled = false; renderer.autoClear = true;
    renderer.setRenderTarget(target); renderer.render(submerged, camera);
  } finally {
    renderer.setRenderTarget(keep); renderer.autoClear = autoClear; renderer.shadowMap.enabled = shadows;
  }
  uniforms.unproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  uniforms.colorMap.value = target.texture; uniforms.depthMap.value = target.depthTexture;
  uniforms.captured.value = true;
}
canvas.addEventListener('webglcontextlost', release);
addEventListener('pagehide', release);
hub.pond = { prepare };
})();
