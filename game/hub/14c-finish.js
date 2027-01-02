(function () {
'use strict';
const { renderer, scene, camera, quadCam } = hub;
let composer;
const templeShade = `
  uniform mat4 eye;
  float templeDistance(vec3 p) {
    vec3 w = (eye * vec4(p, 1.)).xyz;
    return max(abs(w.x), abs(w.z));
  }`;

// Only the High world picture can use alpha as a lettering mask. On the canvas the same blend
// would let the page background show through. Tags and bubbles can outlive a quality change.
hub.labelInk = {
  toneMapped: false, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  onBeforeRender(renderer) {
    this.blending = renderer.getRenderTarget() === composer?.inputBuffer ? THREE.CustomBlending : THREE.NormalBlending;
  },
};

class ParkPass extends GamePass {
  render(renderer, main) {
    renderer.setRenderTarget(main);
    renderer.render(scene, camera);
  }
}

class CornerShade extends GamePass {
  constructor(lens) {
    super('temple corner shade');
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.target.texture.name = 'temple corner shade';
    this.fullscreenMaterial = fs(lens, screenDepth + cornerSample + templeShade + `
      void main() {
        vec3 p = at(v);
        gl_FragColor = vec4(1., min(-p.z, 900.), 0., 1.);
        if (-p.z >= 42.) return;
        float temple = 1. - smoothstep(8., 10., templeDistance(p));
        if (temple > 0.) gl_FragColor.r = mix(1., cornerLight(p), .65 * temple);
      }`);
  }
  setSize(w, h) {
    this.target.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
  }
  render(renderer, main) {
    const { tz, k, zed } = this.fullscreenMaterial.uniforms, p = camera.projectionMatrix.elements;
    tz.value = main.depthTexture;
    k.value.set(1 / p[0], 1 / p[5]);
    zed.value.set(p[10], p[14]);
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, quadCam);
  }
}

class Highlights extends GamePass {
  constructor() {
    super('highlights');
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.fullscreenMaterial = glowFilter(true);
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
  constructor(highlights, corners, lens) {
    super('golden hour');
    const uniforms = { ...lens, world: { value: null }, glow: { value: highlights.texture },
      corners: { value: corners.texture }, cornerUV: { value: new V2() }, stepUV: { value: new V2() } };
    this.fullscreenMaterial = fs(uniforms, screenDepth + cornerSpread + templeShade + `
      uniform sampler2D world, glow, corners;
      uniform vec2 stepUV, cornerUV;
      void main() {
        vec4 picture = texture2D(world, v);
        if (picture.a < .999) { gl_FragColor = vec4(picture.rgb, 1.); return; }
        vec3 c = sRGBTransferEOTF(picture).rgb;
        vec3 p = at(v);
        if (-p.z < 42. && templeDistance(p) < 10.) c *= cornerAt(corners, cornerUV, -p.z);
        vec2 d = stepUV, e = vec2(d.x, -d.y);
        vec3 light = (texture2D(glow, v+d).rgb + texture2D(glow, v-d).rgb
                    + texture2D(glow, v+e).rgb + texture2D(glow, v-e).rgb) * .25;
        const vec3 luma = vec3(.2126, .7152, .0722);
        float lift = smoothstep(.015, .16, dot(c, luma));
        c += light * (.024 + .15 * lift);
        float y = dot(c, luma);
        vec3 grade = mix(vec3(.94, .99, 1.08), vec3(1.07, 1.015, .92), smoothstep(.06, .56, y));
        c *= mix(grade, vec3(1.), smoothstep(.68, 1., y));
        vec2 q = v - .5;
        gl_FragColor = vec4(c * (1. - .105 * smoothstep(.055, .5, dot(q,q))), 1.);
        #include <colorspace_fragment>
      }`);
  }
  setSize(w, h) {
    this.fullscreenMaterial.uniforms.stepUV.value.set(4 / w, 4 / h);
    this.fullscreenMaterial.uniforms.cornerUV.value.set(1 / Math.max(1, w >> 1), 1 / Math.max(1, h >> 1));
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
    const autoClear = renderer.autoClear;
    composer = new EffectComposer(renderer, { multisampling: 4 });
    // The composer disables automatic clears, but the world draw relies on them.
    renderer.autoClear = autoClear;
    // In Three r188 this is the WebGL switch for a display target: apply ACES and sRGB before fog and
    // transparent blending, just like the canvas. Store those display bytes without a second sRGB conversion.
    composer.inputBuffer.isXRRenderTarget = true;
    composer.inputBuffer.texture.internalFormat = 'RGBA8';
    // These passes never swap buffers. Sample the world draw's resolved depth directly, without a stable-depth copy.
    composer.inputBuffer.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    const lens = { tz: { value: null }, k: { value: new V2() }, zed: { value: new V2() }, eye: { value: camera.matrixWorld } };
    const corners = new CornerShade(lens), highlights = new Highlights();
    composer.addPass(new ParkPass('park'));
    composer.addPass(corners);
    composer.addPass(highlights);
    composer.addPass(new GoldenHour(highlights.target, corners.target, lens));
  }
}
function renderPark() {
  if (composer) composer.render();
  else renderer.render(scene, camera);
}
renderer.domElement.addEventListener('webglcontextlost', () => setFinish(false));
Object.assign(hub, { setFinish, renderPark, resizeFinish: () => composer?.setSize() });
})();
