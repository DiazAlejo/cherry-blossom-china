// Hub air uses the courtyard's existing trees and still sun map.
(function () {
'use strict';
const { camera, draw, HAZE, MAP, QUAD, renderer, rng, scene, sun, SUN, TREES } = hub;
const LOW = 40, HIGH = 120, START = 12;
// Where wind carries petals away from the cherries: both sides of the temple hall, from under its ceiling, and the east pond. x, highest point, z.
const BLOWN = [[-2.6, 4.2, -3], [4.8, 4.2, 3.4], [14.6, 4.5, -11.6]];
const size = new THREE.Vector2(), warm = HAZE.color.clone().lerp(new THREE.Color(0.94, 0.73, 0.58), 0.20);
let petals, shafts;

function makePetals() {
  const g = new THREE.InstancedBufferGeometry(), cup = new THREE.PlaneGeometry(1, 1, 1, 2);
  const p = cup.attributes.position;
  for (let i = 0; i < p.count; ++i) {
    const x = p.getX(i), y = p.getY(i);
    p.setXYZ(i, x * (y > 0 ? 0.8 : y < 0 ? 0.45 : 1.05), y, (x * x + y * y) * 0.5);
  }
  g.setIndex(cup.index); g.setAttribute('position', p);
  const drifts = [...TREES.filter((t) => t.hero).map(({ x, z }) => [x, 5.8, z]), ...BLOWN];
  const seed = rng(6128), flight = [], anchor = [];
  for (let i = 0; i < HIGH; ++i) {
    const [x, top, z] = drifts[i % drifts.length], a = seed() * Math.PI * 2, r = 0.6 + 3.4 * seed();
    anchor.push(x + r * Math.cos(a), top, z + r * Math.sin(a));
    flight.push(seed(), seed(), seed(), seed());
  }
  g.setAttribute('anchor', new THREE.InstancedBufferAttribute(new Float32Array(anchor), 3));
  g.setAttribute('flight', new THREE.InstancedBufferAttribute(new Float32Array(flight), 4));
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { elapsed: { value: 0 } },
    vertexShader: `attribute vec3 anchor; attribute vec4 flight; uniform float elapsed; varying float pink;
      void main() {
        float age = fract(flight.x + elapsed * mix(.12,.19,flight.y)), phase = flight.z * 43.;
        float t = elapsed * (1.4 + flight.w * 2.) + phase, s = elapsed * (1. + flight.z * 2.) + 2. * phase;
        vec3 b = vec3(anchor.x + (age - .5) * 2.8 + sin(phase + elapsed * .9) * .55,
          mix(anchor.y,.52,age) + sin(elapsed * 1.3 + phase) * .10, anchor.z + cos(elapsed * .7 + phase) * .65);
        float d = distance(b,cameraPosition);
        vec3 q = position * mix(.065,.142,flight.w) * smoothstep(1.,3.,d) * (1.-smoothstep(19.,28.,d))
          * smoothstep(0.,.12,age) * (1.-smoothstep(.86,1.,age));
        q.xz = mat2(cos(t),sin(t),-sin(t),cos(t)) * q.xz;
        q.yz = mat2(cos(s),sin(s),-sin(s),cos(s)) * q.yz;
        pink = flight.w; gl_Position = projectionMatrix * viewMatrix * vec4(b + q,1.);
      }`,
    fragmentShader: `varying float pink; void main() {
        gl_FragColor = vec4(mix(vec3(1.35,.85,.90),vec3(.92,.42,.55),pink),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'Courtyard petals'; mesh.frustumCulled = false;
  scene.add(mesh); return mesh;
}

function makeShafts() {
  const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const march = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: QUAD,
    uniforms: { toSun: { value: sun.shadow.matrix }, tSun: { value: null }, eye: { value: camera.matrixWorld }, slope: { value: new THREE.Vector2() }, sunDir: { value: SUN.dir }, strength: { value: 1 } },
    fragmentShader: `varying vec2 u; uniform mat4 toSun, eye; uniform vec2 slope; uniform vec3 sunDir; uniform float strength;
      uniform highp sampler2DShadow tSun;
      void main() {
        vec3 d = mat3(eye) * vec3((u*2.-1.) * slope,-1.);
        float facing = smoothstep(-.30,.18,normalize(d).z);
        float jitter = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
        vec3 p = eye[3].xyz + d * (${START}. + 1.25*jitter), delta = 1.25*d;
        float lit = 0., air = 0.;
        for (int i=0; i<24; ++i, p+=delta) {
          float w = smoothstep(.08,.36,p.y) * (1.-smoothstep(.55,1.35,p.y))
            * (1.-smoothstep(17.,23.,abs(p.x))) * (1.-smoothstep(14.,20.,abs(p.z)));
          if (w <= 0.) continue;
          vec3 q = (toSun * vec4(p,1.)).xyz;
          vec3 edge = min(q,1.-q);
          lit += w * smoothstep(0.,.04,min(edge.x,edge.y)) * texture(tSun,vec3(q.xy,q.z-.0001));
          air += w;
        }
        float f = lit / max(air,.001), ahead = max(0.,dot(normalize(d),sunDir));
        float beam = (1.-exp(-lit*.12)) * (.15 + .85*ahead*ahead) * (4.*f*(1.-f));
        gl_FragColor = vec4(strength * facing * min(.16, .17*beam + .052*(1.-exp(-air*.17))),0.,0.,1.);
      }` });
  // A depth-tested slice behind the local soldier keeps near geometry crisp without redrawing the world.
  const lay = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { air: { value: target.texture } },
    vertexShader: `varying vec2 u; void main() { u = uv; vec4 p = projectionMatrix * vec4(0.,0.,-${START}.,1.); gl_Position = vec4(position.xy*p.w,p.zw); }`,
    fragmentShader: `varying vec2 u; uniform sampler2D air; void main() {
        gl_FragColor = vec4(1.25,.83,.57,texture2D(air,u).r);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lay);
  mesh.name = 'Courtyard light'; mesh.frustumCulled = false; mesh.renderOrder = -1;
  scene.add(mesh);
  return { target, march, mesh };
}

function updateAir(level, view, elapsed, held) {
  const { x, y, z } = camera.position;
  const gate = Math.max(Math.abs(x) - MAP.gate.half - 1, z - MAP.north - 7);
  const courtyard = view !== 'map' && view !== 'inside' && !held && z > MAP.north && gate > 0 && Math.abs(x) < 24 && z < MAP.south && y < 9;
  const strength = courtyard ? Math.min(1, (24 - Math.abs(x)) / 4, (MAP.south - z) / 3, (9 - y) / 3, gate / 4) : 0;
  scene.fog.color.copy(HAZE.color).lerp(warm, strength);
  if (courtyard && petalsFall()) {
    petals ??= makePetals(); petals.visible = true;
    petals.geometry.instanceCount = level === 'high' ? HIGH : LOW;
    petals.material.uniforms.elapsed.value = elapsed;
  } else if (petals) petals.visible = false;

  const shadow = sun.shadow.map?.depthTexture;
  const volume = courtyard && level === 'high' && shadow?.compareFunction === THREE.LessEqualCompare;
  if (!volume) { if (shafts) shafts.mesh.visible = false; return; }
  shafts ??= makeShafts(); shafts.mesh.visible = true;
  const { target, march } = shafts, p = camera.projectionMatrix.elements;
  renderer.getDrawingBufferSize(size);
  target.setSize(Math.max(1, size.x >> 2), Math.max(1, size.y >> 2));
  camera.updateMatrixWorld();
  march.uniforms.strength.value = strength; march.uniforms.tSun.value = shadow; march.uniforms.slope.value.set(1 / p[0], 1 / p[5]);
  draw(march, target);
}
Object.assign(hub, { updateAir });
})();
