(function () {
'use strict';
const { EAST_POND, scene, own, rr } = hub;
const { x, z, w, d } = EAST_POND;
const halfX = w / 2 - 0.30, halfZ = d / 2 - 0.30;
const lowCount = 5, highCount = 12;
const time = { value: 0 }, high = { value: false };
// Each lane shares one pace, and the drift around it is smaller than the gaps, so no koi overtakes through another.
const paths = own(1707, () => Array.from({ length: highCount }, (_, i) => {
  const outer = i < lowCount, lane = outer ? lowCount : highCount - lowCount;
  return {
    offset: ((outer ? i : i - lowCount) + rr(-0.06, 0.06)) * Math.PI * 2 / lane,
    speed: outer ? 0.4 : 0.46, drift: outer ? 0.14 : 0.04, phase: rr(0, 6.28),
    size: outer ? rr(0.84, 1) : rr(0.7, 0.82),
    rx: outer ? rr(1.66, 1.8) : rr(1.08, 1.18), rz: outer ? rr(1.42, 1.5) : rr(0.98, 1.05),
  };
}));

function fishGeometry() {
  const points = [], indices = [], sides = 8;
  const rings = [[-.32,.018,.018], [-.23,.040,.042], [-.1,.083,.058], [.05,.105,.073], [.19,.082,.056], [.29,.017,.018]];
  for (const [forward, width, height] of rings) for (let i = 0; i < sides; i++) {
    const a = i * 2 * Math.PI / sides;
    points.push(width * Math.cos(a), height * Math.sin(a), forward);
  }
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < sides; i++) {
    const a = (j - 1) * sides + i, b = (j - 1) * sides + (i + 1) % sides;
    indices.push(a, b, a + sides, b, b + sides, a + sides);
  }
  for (let i = 1; i < sides - 1; i++) indices.push(0, i + 1, i, 40, 40 + i, 41 + i);
  const fin = (...p) => { const a = points.length / 3; points.push(...p); indices.push(a, a + 1, a + 2); };
  fin(0,0,-.28, -.12,.025,-.43, 0,0,-.38);
  fin(0,0,-.28, 0,0,-.38, .12,.025,-.43);
  for (const s of [-1, 1]) fin(s*.075,-.02,.079, s*.19,-.028,-.074, s*.085,-.03,-.057);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('swimPhase', new THREE.InstancedBufferAttribute(Float32Array.from(paths, p => p.phase), 1));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
const material = new THREE.MeshStandardMaterial({ roughness: 0.48, side: THREE.DoubleSide });
material.onBeforeCompile = (shader) => {
  shader.uniforms.koiTime = time;
  shader.vertexShader = 'uniform float koiTime; attribute float swimPhase; varying vec3 koiLocal; varying float markings;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    koiLocal = position; markings = swimPhase;
    float tail = smoothstep(0.05, 0.43, -position.z);
    transformed.x += tail * 0.088 * sin(koiTime * 8.0 + swimPhase + position.z * 9.0);`);
  shader.fragmentShader = 'varying vec3 koiLocal; varying float markings;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    vec2 p = koiLocal.xz; p.x += 0.045 * sin(markings);
    float spotDistance = min(length((p - vec2(0.018, 0.145)) * vec2(1.0, 0.7)),
      length((p - vec2(-0.042, -0.13 + 0.04 * cos(markings))) * vec2(1.0, 0.6)));
    vec3 scales = mix(vec3(0.83, 0.79, 0.61), vec3(0.85, 0.12, 0.023), 1.0 - smoothstep(0.053, 0.07, spotDistance));
    float eyes = 1.0 - smoothstep(0.013, 0.024, length(vec2(abs(koiLocal.x) - 0.059, koiLocal.z - 0.231)));
    diffuseColor.rgb *= mix(scales, vec3(0.015), eyes);`);
};
const fish = new THREE.InstancedMesh(fishGeometry(), material, highCount);
fish.name = 'eastPond.koi';
fish.position.set(x, 0, z);
fish.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
// The whole school stays inside this fixed bound even after a quality switch or tail flex.
fish.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.27, 0), Math.hypot(halfX, halfZ));

const bedLight = `uniform float koiTime; uniform bool koiHigh;
  ${CAUSTIC_NET}
  float koiCaustic(vec2 p, float depth) {
    if (!koiHigh) return 0.24 * causticNet(p * 2.8 + koiTime * vec2(0.11, -0.08), 23.0);
    vec2 bend = 0.18 * sin(p.yx * vec2(5.0, 7.0) + koiTime);
    return 0.36 * exp(-depth * 3.0) * causticNet(p * 2.8 + bend, 23.0 + koiTime * 0.55);
  }`;
const basin = new THREE.Mesh(new THREE.PlaneGeometry(2 * halfX, 2 * halfZ).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4b8c78 }));
basin.name = 'eastPond.basin';
basin.position.set(x, 0.16, z);
basin.material.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, { koiTime: time, koiHigh: high });
  shader.vertexShader = 'varying vec2 basinAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nbasinAt = position.xz;');
  shader.fragmentShader = `varying vec2 basinAt;\n${bedLight}\n` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    vec2 edge = vec2(${halfX.toFixed(3)}, ${halfZ.toFixed(3)}) - abs(basinAt);
    float shore = smoothstep(0.0, 0.68, min(edge.x, edge.y));
    float depth = mix(0.06, 0.27, shore);
    diffuseColor.rgb *= mix(vec3(1.42, 1.21, 0.88), vec3(0.70, 0.91, 1.06), shore);
    diffuseColor.rgb += vec3(koiCaustic(basinAt, depth));`);
};
scene.add(basin, fish);
const matrix = new THREE.Matrix4();
function animate(seconds, graphics) {
  time.value = seconds;
  high.value = graphics === 'high';
  fish.count = high.value ? highCount : lowCount;
  for (let i = 0; i < fish.count; i++) {
    const p = paths[i], a = seconds * p.speed + p.offset + p.drift * Math.sin(seconds * 0.5 + p.phase), sin = Math.sin(a), cos = Math.cos(a);
    matrix.makeRotationY(Math.atan2(-p.rx * sin, p.rz * cos)).multiplyScalar(p.size);
    matrix.elements[15] = 1;
    matrix.setPosition(p.rx * cos, 0.27 + 0.02 * Math.sin(a * 2 + p.phase), p.rz * sin);
    fish.setMatrixAt(i, matrix);
  }
  fish.instanceMatrix.needsUpdate = true;
}
animate(0, 'low');
hub.koi = { animate };
})();
