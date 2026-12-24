'use strict';
/* ---------- renderer and shared shader state ---------- */
const canvas=$('#view');
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'})}catch(e){fail('This browser could not start WebGL 2. Turn on hardware acceleration and reload.');throw e}
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
renderer.info.autoReset=false;
const scene=new THREE.Scene(), cam=new THREE.PerspectiveCamera(70,1,.08,2600);
cam.rotation.order='YXZ';
scene.fog=new THREE.FogExp2(0xffffff,.002);
const U={uTime:{value:0},uWind:{value:new V3(1,0,.3)},uSunDir:{value:new V3(.6,.4,-.4)},uFogSun:{value:new Col()},uFogH:{value:.008},
  uNoise:{value:null},uInfo:{value:null},uSunCol:{value:new Col()},uAmbU:{value:new Col()},uAmbD:{value:new Col()},uCam:{value:new V3()},uGlow:{value:1}};
const C3=THREE.ShaderChunk;
C3.fog_pars_vertex='varying vec3 vFogW;';
C3.fog_vertex=`{vec4 fw=vec4(transformed,1.);
#ifdef USE_INSTANCING
fw=instanceMatrix*fw;
#endif
vFogW=(modelMatrix*fw).xyz;}`;
C3.fog_pars_fragment=`uniform vec3 fogColor;uniform float fogDensity;uniform vec3 uFogSun,uSunDir;uniform float uFogH;varying vec3 vFogW;
vec3 airFog(vec3 c,vec3 w){vec3 d=w-cameraPosition;float l=length(d);
float hf=exp(-max(0.,(w.y+max(cameraPosition.y,0.))*.5)*uFogH);
float f=1.-exp(-pow(l*fogDensity,1.15)*hf);
return mix(c,mix(fogColor,uFogSun,pow(max(dot(d/max(l,.001),uSunDir),0.),5.)*.75),f);}`;
C3.fog_fragment='gl_FragColor.rgb=airFog(gl_FragColor.rgb,vFogW);';
function M(m,key='',patch){m.onBeforeCompile=s=>{for(const k in U)s.uniforms[k]=U[k];patch&&patch(s)};m.customProgramCacheKey=()=>'k'+key;return m}
const Std=(o,k,p)=>M(new THREE.MeshStandardMaterial(o),k,p), Lam=(o,k,p)=>M(new THREE.MeshLambertMaterial(o),k,p), Bas=(o,k,p)=>M(new THREE.MeshBasicMaterial(o),k,p);

// Lambert materials ignore scene.environment, so plants and petals get sky and ground light here.
const AMB='outgoingLight+=diffuseColor.rgb*mix(uAmbD,uAmbU,inverseTransformDirection(normal,viewMatrix).y*.5+.5);\n';
const AMBU='#include <common>\nuniform vec3 uAmbU,uAmbD;';
