'use strict';
// No pass swaps the composer's two pictures: the world is drawn into the first, each effect keeps targets of its own, and
// the last pass joins them on the screen. The second picture is therefore never drawn to and takes no memory on the chip.
class GamePass extends Pass{constructor(name){super(name,null,null);this.needsSwap=false;this.view=null}}

const FV='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const fs=(u,f)=>new THREE.ShaderMaterial({uniforms:u,vertexShader:FV,fragmentShader:'varying vec2 v;'+f,depthTest:false,depthWrite:false});

// Bright red lanterns can fall below a luminance threshold. Select by the brightest channel instead.
// On the hub's display picture the top quarter of the linear range reaches the glow threshold; labels never emit.
const glowFilter=(display=false)=>fs({t:{value:null},px:{value:new V2()},k:{value:0}},`uniform sampler2D t;uniform vec2 px;uniform float k;
 vec3 s(float x,float y){vec4 pixel=texture2D(t,v+px*vec2(x,y));
   vec3 c=${display ? 'sRGBTransferEOTF(pixel).rgb * (1.4 * step(.999,pixel.a))' : 'min(pixel.rgb,vec3(30.))'};
   if(k>.5){float l=max(c.r,max(c.g,c.b));c*=max(l-1.05,0.)/max(l,.001);c/=(1.+.06*l);}return c;}
 void main(){gl_FragColor=vec4((s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125+(s(0.,0.))*.25+(s(-2.,0.)+s(2.,0.)+s(0.,2.)+s(0.,-2.))*.0625,1.);}`);
