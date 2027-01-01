(function () {
'use strict';
const { renderer, scene, camera, quadCam } = hub;
let composer;

class ParkPass extends GamePass {
  render(renderer, main) {
    renderer.setRenderTarget(main);
    renderer.render(scene, camera);
  }
}

class Highlights extends GamePass {
  constructor() {
    super('highlights');
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.fullscreenMaterial = glowFilter();
    this.fullscreenMaterial.uniforms.k.value = 1;
  }
  setSize(w, h) {
    this.target.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    this.fullscreenMaterial.uniforms.px.value.set(2 / w, 2 / h);
  }
  render(renderer, main) {
    this.fullscreenMaterial.uniforms.t.value = main.texture;
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, quadCam);
  }
}

class GoldenHour extends GamePass {
  constructor(highlights) {
    super('golden hour');
    // Only the highlights spread. Read the full-size picture once so edges and lettering stay sharp.
    this.fullscreenMaterial = fs({ world: { value: null }, glow: { value: highlights.texture }, stepUV: { value: new V2() } }, `
      uniform sampler2D world, glow;
      uniform vec2 stepUV;
      void main() {
        vec3 c = texture2D(world, v).rgb;
        vec2 d = stepUV, e = vec2(d.x, -d.y);
        vec3 light = (texture2D(glow, v+d).rgb + texture2D(glow, v-d).rgb
                    + texture2D(glow, v+e).rgb + texture2D(glow, v-e).rgb) * .25;
        const vec3 luma = vec3(.2126, .7152, .0722);
        float lift = smoothstep(.015, .16, dot(c, luma));
        gl_FragColor = vec4(c + min(light, vec3(2.)) * (.024 + .105 * lift), 1.);
        #include <tonemapping_fragment>
        c = gl_FragColor.rgb;
        float y = dot(c, luma);
        vec3 grade = mix(vec3(.94, .99, 1.08), vec3(1.07, 1.015, .92), smoothstep(.06, .56, y));
        c *= mix(grade, vec3(1.), smoothstep(.68, 1., y));
        vec2 q = v - .5;
        gl_FragColor.rgb = c * (1. - .105 * smoothstep(.055, .5, dot(q,q)));
        #include <colorspace_fragment>
      }`);
  }
  setSize(w, h) {
    this.fullscreenMaterial.uniforms.stepUV.value.set(4 / w, 4 / h);
  }
  render(renderer, main) {
    this.fullscreenMaterial.uniforms.world.value = main.texture;
    renderer.setRenderTarget(null);
    renderer.render(this.scene, quadCam);
  }
}

function setFinish(high) {
  if (!high) {
    composer?.dispose();
    composer = null;
  } else if (!composer) {
    const gl = renderer.getContext();
    const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) ?? [];
    const autoClear = renderer.autoClear;
    composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: Math.min(4, Math.max(0, ...samples)) });
    // The composer disables automatic clears, but the hub relies on them for the world and its separate mist draw.
    renderer.autoClear = autoClear;
    const highlights = new Highlights();
    composer.addPass(new ParkPass('park'));
    composer.addPass(highlights);
    composer.addPass(new GoldenHour(highlights.target));
  }
}
function preparePark() {
  // Three compiles a different shader for an HDR target: it leaves tone mapping to the screen pass.
  const previous = renderer.getRenderTarget();
  if (composer) renderer.setRenderTarget(composer.inputBuffer);
  try { return renderer.compileAsync(scene, camera); }
  finally { if (composer) renderer.setRenderTarget(previous); }
}
function renderPark() {
  if (composer) composer.render();
  else renderer.render(scene, camera);
}
Object.assign(hub, { setFinish, preparePark, renderPark, resizeFinish: () => composer?.setSize() });
})();
