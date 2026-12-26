'use strict';
/* ---------- renderer and shared shader state ---------- */
const canvas=$('#view');
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'})}catch(e){fail('This browser could not start WebGL 2. Turn on hardware acceleration and reload.');throw e}
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.shadowMap.autoUpdate=false;
renderer.info.autoReset=false;
// near: farther out, surfaces 1 cm apart stay apart at a longer range; nearer than a walker's .34 m keeps walls from being cut open
const scene=new THREE.Scene(), cam=new THREE.PerspectiveCamera(70,1,.12,2600);
cam.rotation.order='YXZ';
scene.fog=new THREE.FogExp2(0xffffff,.002);
const U={uTime:{value:0},uWind:{value:new V3(1,0,.3)},uSunDir:{value:new V3(.6,.4,-.4)},uFogSun:{value:new Col()},uFogH:{value:.008},
  uNoise:{value:null},uInfo:{value:null},uSunCol:{value:new Col()},uAmbU:{value:new Col()},uAmbD:{value:new Col()},uCam:{value:new V3()},uGlow:{value:1},uCheap:{value:0},uGF:{value:18},uRope:{value:0},uWear:{value:0},uCalm:{value:0},uThru:{value:0},uCaus:{value:0}};
const C3=THREE.ShaderChunk;
// uCheap: four compares made by the chip in place of five turned by a noise angle, which cost a sine and cosine each
{const hook='shadow = (\n',code=C3.shadowmap_pars_fragment,at=code.indexOf('#if defined( SHADOWMAP_TYPE_PCF )',code.indexOf('vogelDiskSample( int')),from=code.indexOf(hook,at),to=code.indexOf('* 0.2;',from)+6;
  if(at<0||from<0||to<6)throw Error('the shadow shader of this Three.js has changed');
  C3.shadowmap_pars_fragment='#ifdef USE_SHADOWMAP\nuniform float uCheap;\n#endif\n'+code.slice(0,from)+`if(uCheap>.5){vec2 q=shadowCoord.xy*shadowMapSize,b=floor(q+.5),st=q+.5-b,w0=3.-2.*st,w1=1.+2.*st,u0=(2.-st)/w0-1.,u1=st/w1+1.,e=1./shadowMapSize;b=(b-.5)*e;float z=shadowCoord.z;
   shadow=(w0.x*w0.y*texture(shadowMap,vec3(b+u0*e,z))+w1.x*w0.y*texture(shadowMap,vec3(b+vec2(u1.x,u0.y)*e,z))+w0.x*w1.y*texture(shadowMap,vec3(b+vec2(u0.x,u1.y)*e,z))+w1.x*w1.y*texture(shadowMap,vec3(b+u1*e,z)))/16.;}else{`+code.slice(from,to)+'}'+code.slice(to)}
C3.fog_pars_vertex='varying vec3 vFogW;';
C3.fog_vertex=`{vec4 fw=vec4(transformed,1.);
#ifdef USE_INSTANCING
fw=instanceMatrix*fw;
#endif
vFogW=(modelMatrix*fw).xyz;}`;
C3.fog_pars_fragment=`uniform vec3 fogColor;uniform float fogDensity;uniform vec3 uFogSun,uSunDir;uniform float uFogH,uCalm;varying vec3 vFogW;
vec3 airFog(vec3 c,vec3 w){vec3 d=w-cameraPosition;float l=length(d);
float hf=exp(-max(0.,(w.y+max(cameraPosition.y,0.))*.5)*uFogH);
float f=1.-exp(-pow(l*fogDensity,1.15)*hf);
// a match takes a third of the colour from what lies beyond the nets, so players and cover are the strongest colours in view
c=mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),uCalm*.34*smoothstep(0.,14.,max(abs(w.x)-${(FX+2.5).toFixed(1)},abs(w.z)-${(FZ+2.5).toFixed(1)})));
return mix(c,mix(fogColor,uFogSun,pow(max(dot(d/max(l,.001),uSunDir),0.),5.)*.75),f);}`;
C3.fog_fragment='gl_FragColor.rgb=airFog(gl_FragColor.rgb,vFogW);';
function M(m,key='',patch){m.onBeforeCompile=s=>{for(const k in U)s.uniforms[k]=U[k];patch&&patch(s)};m.customProgramCacheKey=()=>'k'+key;return m}
const Std=(o,k,p)=>M(new THREE.MeshStandardMaterial(o),k,p), Lam=(o,k,p)=>M(new THREE.MeshLambertMaterial(o),k,p), Bas=(o,k,p)=>M(new THREE.MeshBasicMaterial(o),k,p);

// Lambert materials ignore scene.environment, so plants and petals get sky and ground light here.
const AMB='outgoingLight+=diffuseColor.rgb*mix(uAmbD,uAmbU,inverseTransformDirection(normal,viewMatrix).y*.5+.5);\n';
const AMBU='#include <common>\nuniform vec3 uAmbU,uAmbD;';
