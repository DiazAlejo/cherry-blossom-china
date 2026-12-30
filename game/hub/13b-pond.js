(function () {
'use strict';
const { camera, canvas, EAST_POND, scene, SUN, TEX, U } = hub;
const { x, z, w, d } = EAST_POND;
const level = 0.41, bottom = 0.14;
const half = new THREE.Vector2(w / 2 - 0.30, d / 2 - 0.30);
const plane = new THREE.PlaneGeometry(2 * half.x, 2 * half.y).rotateX(-Math.PI / 2);
const vertexShader = `varying vec3 world;
  void main() { vec4 pos = modelMatrix * vec4(position, 1.0); world = pos.xyz;
    gl_Position = projectionMatrix * viewMatrix * pos; }`;
const bedShader = `uniform sampler2D stone;
  vec3 bed(vec2 p) {
    vec3 grit = texture2D(stone, p / 3.0).rgb;
    return mix(vec3(0.16, 0.19, 0.15), vec3(0.53, 0.48, 0.34), grit);
  }`;
const stone = { value: TEX.flag.map };
const projection = new THREE.Matrix4();
const submerged = new THREE.Scene();
const floor = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader, uniforms: { stone },
  fragmentShader: `varying vec3 world; ${bedShader} void main() { gl_FragColor = vec4(bed(world.xz), 1.0); }` }));
floor.position.set(x, bottom, z); submerged.add(floor);
const uniforms = {
  stone, sky: { value: scene.background }, time: U.uTime, sun: { value: SUN.dir }, fogColor: { value: scene.fog.color }, fogDensity: { value: 0 },
  center: { value: new THREE.Vector2(x, z) }, halfSize: { value: half }, height: { value: level }, depth: { value: level - bottom },
  captured: { value: false }, colorMap: { value: null }, depthMap: { value: null }, project: { value: projection }, unproject: { value: new THREE.Matrix4() },
};
const water = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader, uniforms,
  fragmentShader: `precision highp sampler2D;
    varying vec3 world;
    uniform samplerCube sky; uniform sampler2D colorMap, depthMap;
    uniform float time, height, depth, fogDensity;
    uniform vec2 center, halfSize; uniform vec3 sun, fogColor;
    uniform bool captured; uniform mat4 project, unproject;
    ${bedShader}
    float bank(vec2 p) { vec2 edge = halfSize - abs(p - center); return min(edge.x, edge.y); }
    void main() {
      vec3 eye = normalize(cameraPosition - world);
      vec2 p = world.xz, ripple = vec2(sin(dot(p, vec2(8.3, 4.1)) - time * 2.1),
        sin(dot(p, vec2(-3.7, 11.2)) + time * 1.6));
      float shore = smoothstep(0.01, 0.32, bank(p));
      vec2 offset = shore * (ripple * 0.033 - eye.xz * 0.14);
      vec3 under = bed(p + offset);
      float waterDepth = depth * mix(0.22, 1.0, shore);
      if (captured) {
        vec4 shifted = project * vec4(world + vec3(offset.x, 0.0, offset.y), 1.0);
        vec2 uv = shifted.xy / shifted.w * 0.5 + 0.5;
        if (shifted.w > 0.0 && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) {
          ivec2 size = textureSize(depthMap, 0), pixel = ivec2(uv * vec2(size));
          float z = texelFetch(depthMap, pixel, 0).r;
          // Reconstruct at the same texel center for both buffers, never blending across a depth edge.
          vec2 ndc = (vec2(pixel) + 0.5) / vec2(size) * 2.0 - 1.0;
          vec4 hit = unproject * vec4(ndc, z * 2.0 - 1.0, 1.0);
          vec3 point = hit.xyz / hit.w;
          float below = height - point.y;
          if (z < 1.0 && below > 0.002 && bank(point.xz) > 0.0) {
            float use = shore * smoothstep(0.0, 0.12, bank(point.xz));
            under = mix(under, texelFetch(colorMap, pixel, 0).rgb, use);
            waterDepth = mix(waterDepth, below, use);
          }
        }
      }
      vec3 normal = normalize(vec3(ripple.x * 0.046, 1.0, ripple.y * 0.046));
      vec3 reflected = reflect(-eye, normal);
      vec3 mirror = textureLod(sky, reflected, 3.0).rgb;
      float fresnel = 0.13 + 0.63 * pow(1.0 - clamp(dot(normal, eye), 0.0, 1.0), 4.0);
      vec3 clearWater = mix(under, vec3(0.045, 0.25, 0.20), 1.0 - exp(-waterDepth * 2.8));
      vec3 color = mix(clearWater, mirror, fresnel * mix(0.4, 1.0, shore));
      color += vec3(0.8, 0.46, 0.18) * pow(max(dot(reflected, sun), 0.0), 55.0) * 0.38;
      float haze = length(cameraPosition - world) * fogDensity;
      gl_FragColor = vec4(mix(color, fogColor, 1.0 - exp(-haze * haze)), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
water.name = 'eastMaplePond'; water.position.set(x, level, z); scene.add(water);
const size = new THREE.Vector2(), minSize = new THREE.Vector2(1, 1), frustum = new THREE.Frustum();
const bounds = new THREE.Box3(new THREE.Vector3(x - half.x, level, z - half.y), new THREE.Vector3(x + half.x, level, z + half.y));
let target;
function release() {
  if (!target) return;
  uniforms.captured.value = false;
  uniforms.colorMap.value = uniforms.depthMap.value = null;
  target.dispose(); target = null;
}
function prepare(graphics) {
  uniforms.fogDensity.value = scene.fog.density;
  uniforms.captured.value = false;
  if (graphics !== 'high') { release(); return; }
  if (camera.position.y <= level || camera.position.distanceToSquared(water.position) > 32 ** 2) return;
  camera.updateMatrixWorld();
  projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  if (!frustum.setFromProjectionMatrix(projection).intersectsBox(bounds)) return;
  const { renderer } = hub;
  renderer.getDrawingBufferSize(size).multiplyScalar(0.5).floor().max(minSize);
  if (!target) {
    const nearest = THREE.NearestFilter;
    target = new THREE.WebGLRenderTarget(size.x, size.y, { minFilter: nearest, magFilter: nearest,
      depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType) });
    uniforms.colorMap.value = target.texture; uniforms.depthMap.value = target.depthTexture;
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
  uniforms.captured.value = true;
}
canvas.addEventListener('webglcontextlost', release);
addEventListener('pagehide', release);
hub.pond = { prepare };
})();
