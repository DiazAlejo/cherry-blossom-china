'use strict';
/* ================= Off the Break: field ================= */
const coverShade={value:null};
const fieldFrom=scene.children.length,NX=FX+2.2,NZ=FZ+2.2,NH=6.4,COND='"Avenir Next Condensed","DIN Condensed","Bahnschrift","Arial Narrow",Arial,sans-serif';
{ // turf with painted lines
  const W=2048,wx=(NX+.24)*2,Q=Math.round(W*(NZ+.24)/(NX+.24)),wz=wx*Q/W,k=W/wx,[c,x]=cv(W,Q),X=v=>(v+wx/2)*k,Z=v=>(v+wz/2)*k;x.fillStyle='#7fae58';x.fillRect(0,0,W,Q);
  for(let i=0;i<10;i++){x.fillStyle=i%2?'#76a551':'#88b860';x.fillRect(X(-FX+i*FX/5),Z(-FZ),FX/5*k,FZ*2*k)}
  x.strokeStyle='#fff';x.lineWidth=.13*k;x.strokeRect(X(-FX),Z(-FZ),FX*2*k,FZ*2*k);x.setLineDash([.6*k,.35*k]);x.beginPath();x.moveTo(X(0),Z(-FZ));x.lineTo(X(0),Z(-3.2));x.moveTo(X(0),Z(3.2));x.lineTo(X(0),Z(FZ));x.stroke();x.setLineDash([]);
  x.beginPath();x.arc(X(0),Z(0),3.2*k,0,TAU);x.stroke();
  x.fillStyle='rgba(255,255,255,.88)';for(let i=0;i<5;i++){x.save();x.translate(X(0),Z(0));x.rotate(i*TAU/5);x.scale(k,k);x.beginPath();x.moveTo(0,-.35);x.bezierCurveTo(-1.5,-1.2,-1.1,-2.7,-.18,-2.6);x.lineTo(0,-2.25);x.lineTo(.18,-2.6);x.bezierCurveTo(1.1,-2.7,1.5,-1.2,0,-.35);x.fill();x.restore()}
  for(const s of[-1,1]){x.save();x.translate(X(0),Z(s*(FZ+1.15)));if(s<0)x.rotate(PI);x.textAlign='center';x.textBaseline='middle';x.font=`800 ${1.15*k}px ${COND}`;x.fillText('O F F   T H E   B R E A K',0,0);x.restore()}
  const t=ctex(c,{flipY:false}),g=new THREE.PlaneGeometry(wx,wz).rotateX(-PI/2),uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));
  const m=new THREE.Mesh(g,Std({map:t,roughness:.9,normalMap:grassNor},'turf',s=>{s.uniforms.tG={value:grassTex};s.uniforms.uShade=coverShade;s.uniforms.tGn={value:grassNor};s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D tG,tGn,uNoise,uShade;').replace('#include <map_fragment>',`vec4 mc=texture2D(map,vMapUv);float tl=dot(texture2D(tG,vFogW.xz*.9).rgb,vec3(2.2)),wear=texture2D(uNoise,vFogW.xz*.05).r;diffuseColor.rgb=mc.rgb*(.36+.85*tl)*(.72+.5*wear)*(1.-.5*texture2D(uShade,vMapUv).r);`).replace('#include <normal_fragment_maps>','vec2 tn=texture2D(tGn,vFogW.xz*.9).xy*2.-1.;normal=normalize(normal+(viewMatrix*vec4(tn.x*.6,0.,tn.y*.6,0.)).xyz*(1.-smoothstep(12.,40.,distance(vFogW,cameraPosition))));')}));
  m.position.y=.016;m.receiveShadow=true;scene.add(m)}
let gate,netFrame; // posts, ropes and skirt, kept so that darts can stick to them
{ // netting on timber posts, with a gate for walkers on the south side
  const[c,x]=cv(256);x.clearRect(0,0,256,256);x.strokeStyle='rgba(26,30,28,1)';x.lineWidth=5;for(let i=-8;i<=16;i++){x.beginPath();x.moveTo(i*32,0);x.lineTo(i*32+256,256);x.moveTo(i*32,0);x.lineTo(i*32-256,256);x.stroke()}
  const t=ctex(c,{...REP}),mk=(w,h,o=1)=>{const g=new THREE.PlaneGeometry(w,h),u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*w/.62,u.getY(i)*h/.62);const m=new THREE.Mesh(g,netMat);m.renderOrder=6;return m};
  const netMat=Bas({map:t,transparent:true,opacity:.5,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false});
  const add=(x,z,w,r,h=NH,y=NH/2)=>{const m=mk(w,h);m.position.set(x,y,z);m.rotation.y=r;scene.add(m);return m};
  add(-NX,0,NZ*2,PI/2);add(NX,0,NZ*2,PI/2);add(0,-NZ,NX*2,0);const gw=2.2;for(const s of[-1,1])add(s*(NX+gw)/2,NZ,NX-gw,0);add(0,NZ,gw*2,0,NH-2.7,2.7+(NH-2.7)/2);
  const B=new Build(),P=[];for(let i=0;i<=8;i++){const u=-NX+i*NX/4;P.push([u,-NZ]);if(i!==4)P.push([u,NZ])}for(let i=1;i<6;i++){const v=-NZ+i*NZ/3;P.push([-NX,v],[NX,v])}P.push([-gw,NZ],[gw,NZ]);
  for(const[a,b]of P){B.bar('paint',[a,0,b],[a,NH+.1,b],.075,.06,0x3a4a44);B.add('gold',sph(.09,8,6),a,NH+.15,b,GOLD);cCirc(a,b,.12)}
  const rope=(a,b,y)=>B.bar('paint',[a[0],y,a[1]],[b[0],y,b[1]],.022,.022,0x222a27,5);const K=[[-NX,-NZ],[NX,-NZ],[NX,NZ],[-NX,NZ]],top=new Build();K.forEach((a,i)=>{const b=K[(i+1)%4];top.bar('paint',[a[0],NH,a[1]],[b[0],NH,b[1]],.022,.022,0x222a27,5)});K.forEach((a,i)=>{const b=K[(i+1)%4];if(i!==2)rope(a,b,.45)});rope([-NX,NZ],[-gw,NZ],.45);rope([gw,NZ],[NX,NZ],.45);rope([-gw,NZ],[gw,NZ],2.7);
  // painted cloth skirt keeps rolling darts in
  const skirt=(cx,cz,w,r)=>B.add('paint',box(w,.44,.05),cx,.22,cz,0x7c1f1a,0,r);skirt(0,-NZ,NX*2,0);skirt(-NX,0,NZ*2,PI/2);skirt(NX,0,NZ*2,PI/2);for(const s of[-1,1])skirt(s*(NX+gw)/2,NZ,NX-gw,0);
  const ropes=new THREE.Mesh(top.geo('paint'),Std({roughness:.55,vertexColors:true},'rope',s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uRope;').replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed+=normal*uRope*max(0.,length((modelViewMatrix*vec4(position,1.)).xyz)*.0011-.022);')}));
  ropes.castShadow=true;scene.add(ropes);
  netFrame=[...Object.keys(B.g).map(k=>B.geo(k)),ropes.geometry.clone()];stash(B);
  cBox(0,-NZ,NX,.1);cBox(-NX,0,.1,NZ);cBox(NX,0,.1,NZ);for(const s of[-1,1])cBox(s*(NX+gw)/2,NZ,(NX-gw)/2,.1);
  gate=new THREE.Group();const p=mk(gw*2,2.7);p.position.y=1.35;const sk=new THREE.Mesh(box(gw*2,.44,.05),Std({color:0x7c1f1a}));sk.position.y=.22;gate.add(p,sk);gate.position.set(0,0,NZ);scene.add(gate);gate.solid=cBox(0,NZ,gw,.1);gate.visible=gate.solid.on=false;
  const[c2,q]=cv(1024,160);q.fillStyle='#fff6f2';q.fillRect(0,0,1024,160);q.fillStyle='#c8312b';q.fillRect(0,0,160,160);q.fillStyle='#fff';q.font='700 104px "Songti SC","SimSun",serif';q.textAlign='center';q.textBaseline='middle';q.fillText('花',80,84);q.fillStyle='#1d1418';q.font=`800 104px ${COND}`;q.textAlign='left';q.fillText('OFF THE BREAK',200,86);const sG=new THREE.PlaneGeometry(5.6,.875),sM=Std({map:ctex(c2),roughness:.8});
  const sg=(x,z,r)=>{const m=new THREE.Mesh(sG,sM);m.position.set(x,1.02,z);m.rotation.y=r;const back=new THREE.Mesh(m.geometry,m.material);back.rotation.y=PI;back.position.z=-.012;m.add(back);scene.add(m)};
  sg(-12,-NZ+.06,0);sg(12,-NZ+.06,0);sg(-12,NZ+.06,0);sg(12,NZ+.06,0);sg(-NX+.06,9,PI/2);sg(NX-.06,-9,-PI/2)}

/* cover: fabric on white pipe, with the park's stone, lacquer, wood and gold on the bell. Darts test the simple shapes in each piece's `hit`, then stick to its mesh */
const COVER_MAT={stone:MAT.stone,lacq:MAT.lacq,wood:MAT.wood,gold:MAT.gold,paint:MAT.paint};
const bunkers=[];
const kinds=new Map();  // same piece and colour: one geometry, drawn once per material
function coverGeo(B){const keys=Object.keys(B.g),parts=keys.map(k=>B.geo(k)),G=new THREE.BufferGeometry();let nv=0,ni=0;for(const g of parts){nv+=g.attributes.position.count;ni+=g.index.count}
  for(const[a,n]of[['position',3],['normal',3],['uv',2],['color',3]]){const out=new Float32Array(nv*n);let v=0;for(const g of parts){out.set(g.attributes[a].array,v);v+=g.attributes[a].array.length}G.setAttribute(a,new THREE.BufferAttribute(out,n))}
  const I=new Uint32Array(ni);let v=0,q=0;parts.forEach((g,m)=>{const x=g.index.array;for(let i=0;i<x.length;i++)I[q+i]=x[i]+v;G.addGroup(q,x.length,m);q+=x.length;v+=g.attributes.position.count});G.setIndex(new THREE.BufferAttribute(I,1));
  return[G,keys.map(k=>COVER_MAT[k])]}
// the ground takes light from the foot of whatever stands on it
function shadeFoot(g){const P=g.attributes.position,K=g.attributes.color;for(let i=0;i<P.count;i++){const k=mix(.68,1,ss(0,.5,P.getY(i)));K.setXYZ(i,K.getX(i)*k,K.getY(i)*k,K.getZ(i)*k)}}
function bunker(type,x,z,r){const P=BK[type];let K=kinds.get(type);if(!K){const B=new Build();P.build(B);const[geo,mats]=coverGeo(B);shadeFoot(geo);kinds.set(type,K={geo,mats,n:0,list:[]});if(P.ladder){P.ladder(B);K.solid=coverGeo(B)[0]}}  // darts stick to frame and ladder alike
  const m=new THREE.Object3D();m.position.set(x,0,z);m.rotation.y=r;m.updateMatrixWorld(true);
  const o={type,cls:P.cls,x,z,r,m,kind:K,h:P.h,rad:P.rad,inside:(x,y,z)=>{if(P.span&&(abs(x)>P.span[0]||abs(z)>P.span[1]))return null;for(const p of P.hit){const n=inShape(p,x,y,z);if(n)return n}return null},c:cos(r),s:sin(r)};
  K.list.push(o);K.n++;bunkers.push(o);o.solids=P.solid(o);return o}
// where each piece stands is data shared with the server, in backend/shared/maps.ts
for(const{type,x,z,r}of NetShared.placements(MAP))bunker(type,x,z,r);
for(const K of kinds.values()){const I=new THREE.InstancedMesh(K.geo,K.mats,K.n);K.list.forEach((b,i)=>I.setMatrixAt(i,b.m.matrixWorld));I.castShadow=I.receiveShadow=true;scene.add(I)}
// the moving half of each bell. team is the side that climbs it now: the one that starts at the other end
const BELLS=bunkers.filter(b=>b.type==='bell').map(b=>{const hang=BEAM.clone().applyMatrix4(b.m.matrixWorld),turn=new Q4().copy(b.m.quaternion);
  const make=(part,at,n=0)=>{const B=new Build();BK.bell[part](B);const[geo,mats]=coverGeo(B),m=n?new THREE.InstancedMesh(geo,mats,n):new THREE.Mesh(geo,mats);m.castShadow=m.receiveShadow=true;m.rotation.order='YXZ';if(at){m.position.copy(at);m.quaternion.copy(turn)}scene.add(m);return m};
  const way=b.x>0?1:-1,o={get team(){return attacking(0)===way?0:1},x:b.x,hang,turn,ladder:make('ladder',b.m.position),bell:make('chime',hang),clapper:make('clapper',hang),rope:make('link',null,ROPE.n+1),swing:newSwing(),drawn:null};
  o.rope.boundingSphere=new THREE.Sphere(hang.clone(),1.2);hangBell(o,o.swing.rest);return o});  // its links hold places in the world, so its own bounds would be those of one link
const FIELD=scene.children.slice(fieldFrom);
{ // soft shade on the turf under each piece of cover, painted once over the turf's own picture. The shadow blur draws it: not every browser filters a canvas
  const W=1024,H=Math.round(W*(NZ+.24)/(NX+.24)),k=W/((NX+.24)*2),[c,x]=cv(W,H);x.fillStyle='#000';x.fillRect(0,0,W,H);x.shadowColor='#fff';x.shadowBlur=.7*k;x.shadowOffsetX=W;x.fillStyle='#fff';
  for(const b of bunkers)for(const o of b.solids){x.save();x.setTransform(1,0,0,1,o.x*k+W/2-W,o.z*k+H/2);x.beginPath();
    if(o.r!==undefined)x.arc(0,0,(o.r+.12)*k,0,TAU);else{x.rotate(-atan2(o.s,o.c));x.rect(-(o.hx+.12)*k,-(o.hz+.12)*k,(o.hx+.12)*2*k,(o.hz+.12)*2*k)}x.fill();x.restore()}
  coverShade.value=ctex(c,{flipY:false,colorSpace:THREE.NoColorSpace})}
