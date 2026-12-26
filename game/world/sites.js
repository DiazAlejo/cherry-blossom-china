'use strict';
/* ================= the park's sites: materials, merged batches and signs ================= */
const grime=(k,o,wear='uWear')=>Std({vertexColors:true,...o},k,s=>{s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D uNoise;uniform float uWear;').replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
 roughnessFactor=clamp(mix(roughnessFactor,${WORN},${wear}),.05,1.);`).replace('#include <color_fragment>',`#include <color_fragment>
 float rn=texture2D(uNoise,(vFogW.xz+vFogW.y*.7)*.31).r,rf=texture2D(uNoise,vec2(vFogW.x+vFogW.y*.23,vFogW.z+vFogW.y*.31)*.9).a;diffuseColor.rgb*=.68+.36*rn+.26*rf;`)});
const latticeTex=(()=>{const[c,x]=cv(256);x.fillStyle='#ffdca0';x.fillRect(0,0,256,256);const g=x.createRadialGradient(128,140,10,128,140,190);g.addColorStop(0,'rgba(255,245,215,.9)');g.addColorStop(1,'rgba(226,140,60,.55)');x.fillStyle=g;x.fillRect(0,0,256,256);x.strokeStyle='#3c1710';x.lineWidth=7;
  for(const i of[0,1,2,3,4,5,6]){x.strokeRect(i*21,i*21,256-i*42,256-i*42)}x.lineWidth=6;for(const p of[64,128,192]){x.beginPath();x.moveTo(p,0);x.lineTo(p,256);x.moveTo(0,p);x.lineTo(256,p);x.stroke()}x.lineWidth=16;x.strokeRect(0,0,256,256);return ctex(c,REP)})();
// a picture whose alpha holds the height: raised parts are rubbed smooth, grooves stay dull
const rubbed=(k,o,lo,hi)=>Std({vertexColors:true,...o},k,s=>{s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`float roughnessFactor=roughness*mix(1.25,.6,smoothstep(${lo},${hi},diffuseColor.a));`)});
const MAT={
  paint:grime('paint',{roughness:.62}),lacq:grime('lacq',{roughness:.32}),stone:grime('stone',{roughness:.88},'1.'),
  wood:rubbed('wood',{map:woodTex,normalMap:woodNor,roughness:.75},'.74','.92'),
  tile:Std({map:tileTex,normalMap:tileNor,roughness:.5,vertexColors:true,side:THREE.DoubleSide}),
  gold:Std({vertexColors:true,metalness:.85,roughness:.34}),
  glow:M(new THREE.MeshStandardMaterial({map:latticeTex,emissiveMap:latticeTex,emissive:0xffffff,emissiveIntensity:.35,roughness:.6,vertexColors:true})),
  hull:rubbed('wood',{map:woodTex,roughness:.7,side:THREE.DoubleSide},'.74','.92'),
  lamp:M(new THREE.MeshStandardMaterial({vertexColors:true,emissive:0xffb35c,emissiveIntensity:1.2}))};
const batch=new Map();
function stash(B,at,world){for(const k in B.g)for(const[g,m,c]of B.g[k]){const e=m.elements,q=k+' '+floor(((at?at[0]:e[12])+40)/56)+' '+floor(((at?at[1]:e[14])-50)/56);let l=batch.get(q);if(!l)batch.set(q,l=[]);l.push([g,world?new M4().multiplyMatrices(world,m):m,c])}}
const eaves=[];  // every roof's edge in the world: {y, ring [[x,z],...]}
// Shade under the roofs, painted once into the corner colours of what stands there. Paper and roof tiles keep theirs: paper glows, and tiles lie above
const SHADED={stone:1,lacq:1,wood:1,paint:1};
function shadeUnderEaves(g){const{center:c,radius:r}=g.boundingSphere,P=g.attributes.position.array,K=g.attributes.color.array;
  for(const{y,ring,x,z,far}of eaves){if(hypot(c.x-x,c.z-z)>r+far)continue;
    for(let i=0;i<P.length;i+=3){const h=P[i+1]-y;if(h>.25||h<-4.6)continue;const px=P[i],pz=P[i+2];if(abs(px-x)>far||abs(pz-z)>far)continue;
      // a ring is convex, so the nearest edge line gives the depth inside it
      let d=1e9;for(let a=0,b=ring.length-1;a<ring.length;b=a++){const[ax,az]=ring[a],[bx,bz]=ring[b],ex=bx-ax,ez=bz-az,l=hypot(ex,ez),side=(ex*(pz-az)-ez*(px-ax))/l,mid=(ex*(z-az)-ez*(x-ax))/l;d=min(d,mid<0?-side:side)}
      if(d<=0)continue;const k=1-.52*ss(0,2.2,d)*mix(.72,1,ss(-4.2,-.4,h));K[i]*=k;K[i+1]*=k;K[i+2]*=k}}}
function buildBatches(){for(const[q,l]of batch){const B=new Build(),k=q.split(' ')[0];B.g[k]=l;const[m]=B.meshes(MAT);m.geometry.computeBoundingSphere();if(SHADED[k])shadeUnderEaves(m.geometry);scene.add(m);const{center:c,radius:r}=m.geometry.boundingSphere;if(abs(c.x)-r<NX+REACH&&abs(c.z)-r<NZ+REACH)WALLS.push(m)}batch.clear()}
function site(x,y,z,r,f){S={x,y,z,r};const B=new Build();f(B);const world=new M4().compose(new V3(x,y,z),new Q4().setFromAxisAngle(UP,r),ONE);stash(B,[x,z],world);S=S0;
  for(const e of B.eaves){const ring=e.ring.map(([a,b])=>{const p=_v.set(a,0,b).applyMatrix4(world);return[p.x,p.z]}),n=ring.length,X=ring.reduce((s,p)=>s+p[0],0)/n,Z=ring.reduce((s,p)=>s+p[1],0)/n;eaves.push({y:y+e.y,ring,x:X,z:Z,far:max(...ring.map(p=>hypot(p[0]-X,p[1]-Z)))})}}
/* signs */
function plaqueTex(zh,en,w=1024,h=320){const[c,x]=cv(w,h);x.fillStyle='#123a35';x.fillRect(0,0,w,h);x.strokeStyle='#d9a441';x.lineWidth=16;x.strokeRect(14,14,w-28,h-28);x.fillStyle='#f3c765';x.textAlign='center';x.textBaseline='middle';x.font=`700 ${h*.5}px "Songti SC","STSong","SimSun","Noto Serif SC",serif`;x.fillText(zh,w/2,h*.42);x.font=`600 ${h*.14}px Georgia,serif`;x.fillText(en,w/2,h*.8);return ctex(c)}
function plaque(x,y,z,r,w,h,zh,en){const t=plaqueTex(zh,en),m=new THREE.Mesh(twoTone(rbox(w,h,.1,.03)),[MAT_GOLD,Std({map:t,roughness:.45})]);m.position.set(x,y,z);m.rotation.set(.08,r,0,'YXZ');scene.add(m)}
const MAT_GOLD=Std({color:GOLD,metalness:.8,roughness:.35});
const neon=[],neonSide=Std({color:0x2b2226,roughness:.5,metalness:.4});
function neonSign(x,y,z,r,[zh,en,hue,hue2,icon],o={}){ // vertical double-sided sign
  const[c,q]=cv(256,1024);neonArt(q,[zh,en,hue,hue2,icon]);
  const t=ctex(c),mat=Bas({map:t}),w=o.w??.95,h=w*4,m=new THREE.Mesh(twoTone(box(w,h,.2)),[neonSide,mat]);m.position.set(x,y,z);m.rotation.y=r;m.castShadow=true;scene.add(m);
  const B=new Build();B.T.compose(new V3(x,y,z),new Q4().setFromAxisAngle(UP,r),ONE);
  if(o.post){B.bar('paint',[w/2+.16,-h/2-o.post,0],[w/2+.16,h/2+.2,0],.07,.06,0x2d2528);for(const s of[-.4,.4])B.bar('paint',[w/2+.16,h*s,0],[w/2-.02,h*s,0],.03,.03,0x2d2528);B.add('stone',cyl(.24,.3,.4,10),w/2+.16,-h/2-o.post+.1,0,GREY);S={x,y:0,z,r};cCirc(w/2+.16,0,.2);S=S0}
  else for(const s of[-.38,.38])B.bar('paint',[-w/2-(o.arm??.8),h*s,0],[-w/2+.02,h*s,0],.035,.035,0x2d2528);
  stash(B);neon.push({mat,p:new V3(x,y,z),col:new Col(`hsl(${hue},100%,60%)`),ph:R()*99})}
