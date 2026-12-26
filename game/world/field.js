'use strict';
/* ================= Off the Break: field ================= */
const TEAM=[{name:'Lantern Foxes',c:'#ff5a1f',hex:0xff5a1f,dir:1},{name:'Stone Herons',c:'#16a5b8',hex:0x16a5b8,dir:-1}];
const coverShade={value:null};
const fieldFrom=scene.children.length,NX=FX+2.2,NZ=FZ+2.2,NH=6.4,COND='"Avenir Next Condensed","DIN Condensed","Bahnschrift","Arial Narrow",Arial,sans-serif';
{ // turf with painted lines
  const W=2048,wx=(NX+.24)*2,Q=Math.round(W*(NZ+.24)/(NX+.24)),wz=wx*Q/W,k=W/wx,[c,x]=cv(W,Q),X=v=>(v+wx/2)*k,Z=v=>(v+wz/2)*k;x.fillStyle='#7fae58';x.fillRect(0,0,W,Q);
  for(let i=0;i<10;i++){x.fillStyle=i%2?'#76a551':'#88b860';x.fillRect(X(-FX+i*FX/5),Z(-FZ),FX/5*k,FZ*2*k)}
  x.strokeStyle='#fff';x.lineWidth=.13*k;x.strokeRect(X(-FX),Z(-FZ),FX*2*k,FZ*2*k);x.setLineDash([.6*k,.35*k]);x.beginPath();x.moveTo(X(0),Z(-FZ));x.lineTo(X(0),Z(-3.2));x.moveTo(X(0),Z(3.2));x.lineTo(X(0),Z(FZ));x.stroke();x.setLineDash([]);
  x.beginPath();x.arc(X(0),Z(0),3.2*k,0,TAU);x.stroke();for(const s of[-1,1]){x.strokeStyle=s<0?TEAM[0].c:TEAM[1].c;x.lineWidth=.2*k;x.strokeRect(X(s<0?-FX+.12:FX-3.1),Z(-3),3*k,6*k);
    x.save();x.translate(X(s*(FX-9.26)),Z(0));x.rotate(-s*PI/2);x.fillStyle='rgba(255,255,255,.85)';x.textAlign='center';x.textBaseline='middle';x.font=`800 ${2.1*k}px ${COND}`;x.fillText(s<0?'FOXES':'HERONS',0,0);x.restore()}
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

/* cover: the park's own carved stone, glazed tile, lacquer, grained wood and straw-wrapped casks. Darts test the simple shapes in each piece's `hit`, then stick to its mesh */
const wrapD=(a,n)=>{a=((a%n)+n)%n;return a>n/2?a-n:a};
// Ruyi cloud scrolls in low relief, and the overlapping scales of a glazed tile dragon
const [carveTex,carveNor]=(()=>{const n=256,[c,x]=cv(n);x.fillStyle='#000';x.fillRect(0,0,n,n);x.strokeStyle='#fff';x.lineCap='round';x.filter='blur(2px)';
  const curl=(X,Y,r,d,a0)=>{x.beginPath();for(let i=0;i<=40;i++){const t=i/40,a=a0+d*t*TAU*1.35,q=r*(1-.72*t);x[i?'lineTo':'moveTo'](X+cos(a)*q,Y+sin(a)*q)}x.stroke()};
  x.lineWidth=9;x.strokeRect(14,14,n-28,n-28);x.lineWidth=4;x.strokeRect(30,30,n-60,n-60);x.lineWidth=11;curl(92,112,44,1,PI*.5);curl(164,112,44,-1,PI*.5);curl(128,160,42,1,-PI*.9);curl(70,180,26,-1,0);curl(188,180,26,1,PI);
  const h=x.getImageData(0,0,n,n).data;
  return surfTex(n,(u,v)=>{const k=h[(floor(v*n)*n+floor(u*n))*4]/255,g=fbm(u*32,v*32,3,32),t=.74+.22*k+.22*(g-.5);return[t,t,t*.97,k*.8+g*.12]},6)})();
const [scaleTex,scaleNor]=surfTex(256,(u,v)=>{let top=0,edge=0;for(let row=-1;row<=8;row++){const off=(row&1)*.5,cx=Math.round(u*8-off)+off,dx=wrapD(u*8-cx,8),dy=v*8-row,d=hypot(dx*1.6,dy);if(d<1.05){top=1-d*d*.55;edge=ss(.82,1.02,d)}}
  const t=.55+.5*top-.3*edge;return[t,t,t,top*(1-edge*.6)]},5);
const paintTex=(w,h,f,o)=>{const[c,x]=cv(w,h);f(x,w,h);return ctex(c,o)};
function bloom(x,X,Y,r,fill,line){x.fillStyle=fill;x.strokeStyle=line;x.lineWidth=r*.07;for(let i=0;i<5;i++){x.save();x.translate(X,Y);x.rotate(i*TAU/5);x.scale(r/90,r/90);x.beginPath();x.moveTo(0,-8);x.bezierCurveTo(-52,-34,-40,-92,-7,-88);x.lineTo(0,-74);x.lineTo(7,-88);x.bezierCurveTo(40,-92,52,-34,0,-8);x.fill();x.stroke();x.restore()}x.fillStyle=line;x.beginPath();x.arc(X,Y,r*.13,0,TAU);x.fill()}
const skinTex=paintTex(256,256,(x,w)=>{const c=w/2,g=x.createRadialGradient(c,c,10,c,c,c);g.addColorStop(0,'#efe0bd');g.addColorStop(1,'#c9ad7c');x.fillStyle=g;x.fillRect(0,0,w,w);
  for(const[r,l,s]of[[122,8,'#7d1a12'],[106,3,'#b4841f'],[62,3,'#7d1a12']]){x.strokeStyle=s;x.lineWidth=l;x.beginPath();x.arc(c,c,r,0,TAU);x.stroke()}bloom(x,c,c,52,'#a7281c','#d9a441');for(let i=0;i<10;i++)bloom(x,c+cos(i*TAU/10)*84,c+sin(i*TAU/10)*84,13,'#a7281c','#7d1a12')});
// straw-wrapped sake barrel: three red seals round the drum
const sakeTex=paintTex(512,256,(x,w,h)=>{x.fillStyle='#e9dcbb';x.fillRect(0,0,w,h);x.strokeStyle='#b89c62';for(let i=0;i<w;i+=7){x.beginPath();x.moveTo(i,0);x.lineTo(i,h);x.stroke()}
  for(let i=0;i<3;i++){const X=(i+.5)*w/3;x.fillStyle='#b3261c';x.beginPath();x.arc(X,h/2,62,0,TAU);x.fill();x.fillStyle='#fff6e8';x.font='700 84px "Hiragino Mincho ProN","Songti SC",serif';x.textAlign='center';x.textBaseline='middle';x.fillText('酒',X,h/2+4)}});
const COVER_MAT={stone:MAT.stone,lacq:MAT.lacq,wood:MAT.wood,tile:MAT.tile,gold:MAT.gold,paint:MAT.paint,glow:MAT.glow,
  carve:Std({map:carveTex,normalMap:carveNor,roughness:.84,vertexColors:true},'carve'),
  glaze:Std({map:scaleTex,normalMap:scaleNor,roughness:.2,metalness:.12,vertexColors:true},'glaze'),
  skin:Std({map:skinTex,roughness:.8,vertexColors:true},'skin'),
  sake:Std({map:sakeTex,roughness:.8,vertexColors:true},'sake')};
const bunkers=[];
const kinds=new Map();  // same piece and colour: one geometry, drawn once per material
function coverGeo(B){const keys=Object.keys(B.g),parts=keys.map(k=>B.geo(k)),G=new THREE.BufferGeometry();let nv=0,ni=0;for(const g of parts){nv+=g.attributes.position.count;ni+=g.index.count}
  for(const[a,n]of[['position',3],['normal',3],['uv',2],['color',3]]){const out=new Float32Array(nv*n);let v=0;for(const g of parts){out.set(g.attributes[a].array,v);v+=g.attributes[a].array.length}G.setAttribute(a,new THREE.BufferAttribute(out,n))}
  const I=new Uint32Array(ni);let v=0,q=0;parts.forEach((g,m)=>{const x=g.index.array;for(let i=0;i<x.length;i++)I[q+i]=x[i]+v;G.addGroup(q,x.length,m);q+=x.length;v+=g.attributes.position.count});G.setIndex(new THREE.BufferAttribute(I,1));
  return[G,keys.map(k=>COVER_MAT[k])]}
function bunker(type,x,z,r){const P=BK[type];let K=kinds.get(type);if(!K){const B=new Build();P.build(B);const[geo,mats]=coverGeo(B);kinds.set(type,K={geo,mats,dress:P.dress?.(),n:0,list:[]})}
  const m=new THREE.Object3D();m.position.set(x,0,z);m.rotation.y=r;m.updateMatrixWorld(true);
  const o={type,cls:P.cls,x,z,r,m,kind:K,h:P.h,rad:P.rad,inside:(x,y,z)=>{if(P.span&&(abs(x)>P.span[0]||abs(z)>P.span[1]))return null;for(const p of P.hit){const n=inShape(p,x,y,z);if(n)return n}return null},c:cos(r),s:sin(r)};K.list.push(o);K.n++;bunkers.push(o);o.solids=P.solid(o);return o}
// The NXL 2026 World Cup layout scaled by 0.8, as [piece, x, z, turn]. HALF is the Herons' side and the Foxes' side is its
// mirror image; MIDDLE stands once on the halfway line. Where the copied spots left a gap a player could not fit through,
// or ran a piece into the dragon, that piece stands a little aside.
const HALF=[['fuji',12.69,8.97,-PI/2],['fujiS',9.16,10.34,0],['fuji',6.11,11.46,0],['fuji',2.01,11.46,0],
  ['keep',5.56,7.82,0],['keep',10.42,2.4,0],['keep',15.34,-5.4,0],['keep',12.84,-7.1,0],
  ['casks',15.37,6.06,0],['casks',3.68,2.88,0],['barrel',.8,2.2,0],
  ['tansu',14.6,0,PI/2],['tansu',8.94,-11.55,PI/2],['shrine',4.32,-3.47,PI/2],['byobu',8.31,-2.44,PI/2],['byobu',1.49,-11.55,PI/2],
  ['log',7.34,-4.22,2.17],['log',5.94,-6.25,2.167],['log',2.6,-8.53,2.518],['taiko',4.56,-7.3,0],['planter',5.12,-12.2,PI/4]];
const MIDDLE=[['barrel',0,7.73,0],['cart',0,4.85,PI/2],['cart',0,-1.19,PI/2],['barrel',0,-6.9,0],['dragon',0,-9.56,0]];
for(const[t,x,z,r]of MIDDLE)bunker(t,x,z,r);
for(const s of[1,-1]){for(const[t,x,z,r]of HALF)bunker(t,s*x,z,s*r);
  // two bamboo walls end to end behind each start
  for(const z of[-1.04,1.04])bunker('bamboo',s*(FX-.35),z,0)}
for(const K of kinds.values())for(const[geo,mat]of[[K.geo,K.mats],...(K.dress??[])]){const I=new THREE.InstancedMesh(geo,mat,K.n);K.list.forEach((b,i)=>I.setMatrixAt(i,b.m.matrixWorld));I.castShadow=I.receiveShadow=true;scene.add(I)}
{for(const s of[-1,1]){const t=plaqueTex2(s<0?0:1),m=new THREE.Mesh(new THREE.PlaneGeometry(2.1,1.05),Std({map:t,roughness:.4}));m.position.set(s*(FX-.35-.236),1.04,0);m.rotation.y=-s*PI/2;scene.add(m)}}
function plaqueTex2(i){const[c,x]=cv(1024,512);x.fillStyle=TEAM[i].c;x.fillRect(0,0,1024,512);x.strokeStyle='#e8c983';x.lineWidth=14;x.strokeRect(20,20,984,472);x.lineWidth=5;x.strokeRect(42,42,940,428);x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';x.font=`800 200px ${COND}`;x.fillText(i?'HERONS':'FOXES',512,200);x.font=`700 96px ${COND}`;x.fillText('START STATION',512,380);return ctex(c)}
// centre flag
const flag={g:new THREE.Group(),state:'centre',by:null,home(){this.state='centre';this.by=null;this.g.position.set(0,2.7,0);this.g.rotation.set(0,0,0)}};
{const B=new Build();B.bar('paint',[0,0,0],[0,3.1,0],.035,.028,0xf4efe6,10);B.add('gold',sph(.06,10,8),0,3.13,0,GOLD);stash(B);const[c,x]=cv(256,160);x.fillStyle='#fff6f2';x.fillRect(0,0,256,160);x.fillStyle='#e6278c';for(let i=0;i<5;i++){x.save();x.translate(128,80);x.rotate(i*TAU/5);x.beginPath();x.moveTo(0,-8);x.bezierCurveTo(-38,-30,-28,-66,-5,-63);x.lineTo(0,-53);x.lineTo(5,-63);x.bezierCurveTo(28,-66,38,-30,0,-8);x.fill();x.restore()}
  flag.cloth=new THREE.Mesh(new THREE.PlaneGeometry(1.05,.66,14,6).translate(.525,0,0),Std({map:ctex(c),roughness:.8,side:THREE.DoubleSide}));flag.cloth.castShadow=true;flag.g.add(flag.cloth);flag.g.position.set(0,2.7,0);scene.add(flag.g)}
const FIELD=scene.children.slice(fieldFrom);
{ // soft shade on the turf under each piece of cover, painted once over the turf's own picture. The shadow blur draws it: not every browser filters a canvas
  const W=1024,H=Math.round(W*(NZ+.24)/(NX+.24)),k=W/((NX+.24)*2),[c,x]=cv(W,H);x.fillStyle='#000';x.fillRect(0,0,W,H);x.shadowColor='#fff';x.shadowBlur=.7*k;x.shadowOffsetX=W;x.fillStyle='#fff';
  for(const b of bunkers)for(const o of b.solids){x.save();x.setTransform(1,0,0,1,o.x*k+W/2-W,o.z*k+H/2);x.beginPath();
    if(o.r!==undefined)x.arc(0,0,(o.r+.12)*k,0,TAU);else{x.rotate(-atan2(o.s,o.c));x.rect(-(o.hx+.12)*k,-(o.hz+.12)*k,(o.hx+.12)*2*k,(o.hz+.12)*2*k)}x.fill();x.restore()}
  coverShade.value=ctex(c,{flipY:false,colorSpace:THREE.NoColorSpace})}
function flagWave(t){const p=flag.cloth.geometry.attributes.position,w=min(1,.35+mood.wind.length()*.3);for(let j=0;j<=6;j++)for(let i=0;i<=14;i++){const u=i/14,k=j*15+i;p.setZ(k,sin(u*7-t*7+j*.25)*.13*u*w);p.setY(k,.33-j*.11-(1-w)*.5*u*u-u*.04)}p.needsUpdate=true;flag.cloth.geometry.computeVertexNormals()}
