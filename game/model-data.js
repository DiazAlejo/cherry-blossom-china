'use strict';
/* ================= the army man and the blaster, from models.js and models.bin ================= */
const modelsFailed=m=>{(typeof bootFailed==='function'?bootFailed:fail)(m);throw Error(m)};
const MODELS=globalThis.MODELS;if(!MODELS)modelsFailed('The players and blasters did not load. Keep models.js in the same folder as index.html and reload.');
const FIG=MODELS.figure,ARMS=MODELS.blaster;let modelBytes;
showLoading('Loading soldiers and blasters…');
globalThis.loading=Promise.all([fetch(modelsFile).then(r=>r.ok?new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer():Promise.reject(Error('status '+r.status))),MeshoptDecoder.ready]).then(([b])=>{modelBytes=new Uint8Array(b)},()=>modelsFailed('The players and blasters did not load. Check the connection and reload.'));
// A piece's lists as tools/bake-models.mjs packed them, in its order. q (points, 16 bits a side of the piece's box) and nor hold four numbers a point, the fourth unused; so do more and pull, the three further bones of a point and how hard they pull
function unpack(name){const p=MODELS.pieces[name],n=p.nv,z=p.sizes;let at=p.at;
  const next=(k,T,count,wide,how='decodeVertexBuffer')=>{const a=new T(count*wide);MeshoptDecoder[how](new Uint8Array(a.buffer),count,a.byteLength/count,modelBytes.subarray(at,at+=z[k]));return a};
  let q=next('place',Uint16Array,p.np,4);if(z.placeOf){const of=next('placeOf',Uint32Array,n,1,'decodeIndexSequence'),each=new Uint16Array(n*4);for(let i=0;i<n;i++)for(let k=0,o=of[i]*4;k<3;k++)each[i*4+k]=q[o+k];q=each}
  const pos=new Float32Array(n*3);for(let i=0;i<n;i++)for(let k=0;k<3;k++)pos[i*3+k]=p.lo[k]+q[i*4+k]/65535*p.size[k];
  return{n,pos,nor:next('normal',Int8Array,n,4),s:next('tag',Uint8Array,n,4),more:z.bone&&next('bone',Uint8Array,n,4),pull:z.pull&&next('pull',Uint8Array,n,4),uv:z.uv&&next('uv',Int16Array,n,2),idx:next('index',n<65536?Uint16Array:Uint32Array,p.ni,1,'decodeIndexBuffer')}}
// One piece is one draw. aS holds each point's paint slot, bone, edge wear and shade from the parts round it
function model(name,skinned=false){const{n,pos,nor,s,more,pull,uv,idx}=unpack(name),g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,4,true));g.setAttribute('aS',new THREE.BufferAttribute(s,4));if(uv)g.setAttribute('aN',new THREE.BufferAttribute(uv,2));g.setIndex(new THREE.BufferAttribute(idx,1));
  if(skinned){const b=new Uint8Array(n*4),w=new Uint8Array(n*4);for(let i=0;i<n;i++){b[i*4]=s[i*4+1];w[i*4]=255;if(more)for(let k=0;k<3;k++){b[i*4+k+1]=more[i*4+k];w[i*4]-=w[i*4+k+1]=pull[i*4+k]}}g.setAttribute('skinIndex',new THREE.BufferAttribute(b,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(w,4,true))}
  return g}
function joined(list){const g=new THREE.BufferGeometry();let n=0;for(const k of['position','normal','aS']){const L=list.map(x=>x.attributes[k]),a=new L[0].array.constructor(L.reduce((s,x)=>s+x.array.length,0));let at=0;for(const x of L){a.set(x.array,at);at+=x.array.length}g.setAttribute(k,new THREE.BufferAttribute(a,L[0].itemSize,L[0].normalized))}
  const I=[];for(const x of list){for(const i of x.index.array)I.push(n+i);n+=x.attributes.position.count}g.setIndex(I);return g}
/* A paint is one color, roughness and metalness per slot. Teams, vests and colorways only write paints, so they share every mesh and shader */
const SLOTS=max(FIG.slots.length,ARMS.slots.length),newPaint=()=>({c:{value:Array.from({length:SLOTS},()=>new THREE.Vector4())},m:{value:new Float32Array(SLOTS)}});
const dab=(p,i,c,s)=>{p.c.value[i].set(c[0],c[1],c[2],s.rough);p.m.value[i]=s.metal};
function paintMat(p,{skin=false,num=null,ink=null}={}){return Std({roughness:1,metalness:1},'paint'+skin+!!num,s=>{s.uniforms.uPal=p.c;s.uniforms.uMet=p.m;if(num)Object.assign(s.uniforms,{uNum:{value:num},uInk:{value:ink}});
  let v=s.vertexShader.replace('#include <common>',`#include <common>\nattribute vec4 aS;uniform vec4 uPal[${SLOTS}];uniform float uMet[${SLOTS}];varying vec4 vPal;varying vec3 vFin;${num?'attribute vec2 aN;varying vec2 vNum;':''}`)
    .replace('#include <begin_vertex>',`#include <begin_vertex>\n{int k=int(aS.x+.5);vPal=uPal[k];vFin=vec3(uMet[k],aS.z/255.,aS.w/255.);${num?'vNum=aN/4000.;':''}}`);
  // only hands bend and sleeves twist. Everywhere else a point follows one bone, and one matrix does instead of a blend of four
  if(skin)v=v.replace('#include <skinbase_vertex>','mat4 boneM=getBoneMatrix(skinIndex.x);if(skinWeight.x<1.){boneM*=skinWeight.x;for(int i=1;i<4;i++)if(skinWeight[i]>0.)boneM+=getBoneMatrix(skinIndex[i])*skinWeight[i];}boneM=bindMatrixInverse*boneM;').replace('#include <skinnormal_vertex>','objectNormal=mat3(boneM)*objectNormal;').replace('#include <skinning_vertex>','transformed=(boneM*vec4(transformed,1.)).xyz;');
  s.vertexShader=v;s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec4 vPal;varying vec3 vFin;${num?'varying vec2 vNum;uniform sampler2D uNum;uniform vec3 uInk;':''}`)
    .replace('#include <color_fragment>',`diffuseColor.rgb=vPal.rgb*(1.+.3*smoothstep(.3,.9,vFin.y));${num?'{vec2 e=step(vec2(0.),vNum)*step(vNum,vec2(1.));diffuseColor.rgb=mix(diffuseColor.rgb,uInk,texture2D(uNum,vNum).r*e.x*e.y*.94);}':''}`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=vPal.a*(1.-.45*smoothstep(.3,.9,vFin.y));').replace('#include <metalnessmap_fragment>','float metalnessFactor=vFin.x;')
    .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=vFin.z;reflectedLight.indirectSpecular*=vFin.z;reflectedLight.directDiffuse*=mix(.6,1.,vFin.z);')
    // rim light: the sky's colour on every edge turned from the eye. It takes nothing from the paint, so both teams stand out alike
    .replace('#include <common>','#include <common>\nuniform vec3 uAmbU;').replace('#include <opaque_fragment>','{float rim=1.-max(dot(normal,geometryViewDir),0.);outgoingLight+=uAmbU*(rim*rim*rim*.55*vFin.z);}\n#include <opaque_fragment>')})}
