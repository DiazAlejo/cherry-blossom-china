'use strict';
// No pass swaps the composer's two pictures: the world is drawn into the first, each effect keeps targets of its own, and
// the last pass joins them on the screen. The second picture is therefore never drawn to and takes no memory on the chip.
class GamePass extends Pass{constructor(name){super(name,null,null);this.needsSwap=false;this.view=null}}

const FV='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const fs=(u,f)=>new THREE.ShaderMaterial({uniforms:u,vertexShader:FV,fragmentShader:'varying vec2 v;'+f,depthTest:false,depthWrite:false});

// Reconstruct view-space metres at the depth texel center; sampling a boundary stripes flat surfaces.
const screenDepth = `
  uniform highp sampler2D tz;
  uniform vec2 k, zed;
  float far(vec2 p) { return zed.y / (texture2D(tz, p).r * 2. - 1. + zed.x); }
  vec3 at(vec2 p) {
    vec2 s = vec2(textureSize(tz, 0)); p = (floor(p * s + .25) + .5) / s;
    float z = far(p); return vec3((p * 2. - 1.) * k * z, -z);
  }
  float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;

const cornerSample = `
  float cornerLight(vec3 p) {
    float z = -p.z;
    if (z >= 42.) return 1.;
    vec2 px = 1. / vec2(textureSize(tz, 0));
    vec3 a = at(v + vec2(px.x, 0.)) - p, b = p - at(v - vec2(px.x, 0.));
    vec3 c = at(v + vec2(0., px.y)) - p, d = p - at(v - vec2(0., px.y));
    vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
    float turn = grain(floor(gl_FragCoord.xy)) * 6.2832, reach = min(.4 / (z * k.y), .16), sum = 0.;
    for (int i = 0; i < 10; i++) {
      float r = (float(i) + .6) / 10., t = turn + float(i) * 2.4;
      vec2 u = v + vec2(cos(t) * k.y / k.x, sin(t)) * r * reach;
      if (u != clamp(u, 0., 1.)) continue;
      vec3 q = at(u) - p; float l = dot(q, q);
      sum += max(dot(n, q) - .012 - .002 * z, 0.) / (l + .02) * max(1. - l / .55, 0.);
    }
    return 1. - min(sum * .17, .45) * (1. - smoothstep(24., 42., z));
  }`;

// Upsample only from the same surface depth, so nearby scenery cannot smear shade over a soldier silhouette.
const cornerSpread = `
  float cornerAt(sampler2D corners, vec2 px, float z) {
    float s = .05, n = .05;
    for (int i = 0; i < 16; i++) {
      vec2 q = texture2D(corners, v + (vec2(i & 3, i >> 2) - 1.5) * px).rg;
      float w = max(0., 1. - abs(q.g - z) / (.03 + .02 * z));
      s += q.r * w; n += w;
    }
    return s / n;
  }`;

// Bright red lanterns can fall below a luminance threshold. Select by the brightest channel instead.
// On the hub's display picture the top quarter of the linear range reaches the glow threshold; labels never emit.
const glowFilter=(display=false)=>fs({t:{value:null},px:{value:new V2()},k:{value:0}},`uniform sampler2D t;uniform vec2 px;uniform float k;
 vec3 s(float x,float y){vec4 pixel=texture2D(t,v+px*vec2(x,y));
   vec3 c=${display ? 'sRGBTransferEOTF(pixel).rgb * (1.4 * step(.999,pixel.a))' : 'min(pixel.rgb,vec3(30.))'};
   if(k>.5){float l=max(c.r,max(c.g,c.b));c*=max(l-1.05,0.)/max(l,.001);c/=(1.+.06*l);}return c;}
 void main(){gl_FragColor=vec4((s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125+(s(0.,0.))*.25+(s(-2.,0.)+s(2.,0.)+s(0.,2.)+s(0.,-2.))*.0625,1.);}`);
