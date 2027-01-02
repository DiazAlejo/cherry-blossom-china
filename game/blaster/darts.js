'use strict';
/* ================= foam darts: drag, drop and curve, and they stay where they stick ================= */
const AIR={rho:1.225,g:9.81},DART={...NetShared.DART,len:.072,k:NetShared.DRAG}; // the numbers are backend/shared/config.ts's. Under all of true gravity a Lantern dart drops 1.1 m on its way to a target 20 m off, now 0.39 m
const FPS=3.28084,DMAX=200,DKEEP=40,DKS=1/240,LEAN=.68; // LEAN is the sine of the flattest angle a stuck dart may make with its surface, 42.8 degrees
const THIN=.05; // metres between the points tried along a look, and along a line or a flight in the hub
// The match's shared colliders and the eye of your stance, both set by movement.js; the hub has neither. A match asks the colliders about lines and flights: one that only clips a top or an edge can be inside for less than any step
let matchCover=null,matchEye=null;
const FOAM=TEAM.map(t=>new Col(t.c).multiplyScalar(t.lift));
// Origin at the centre of the cup's rim, body behind it on +Z. uv.x is 1 on foam, so the team colour skips the rubber and the hollow.
const dartGeo=(()=>{const o={p:[],n:[],u:[],c:[],i:[]},N=10,sec=(hex,foam,P)=>{const b=o.p.length/3,k=new Col(hex);P.forEach(([r,z,nr,nz],j)=>{const l=hypot(nr,nz);for(let i=0;i<=N;i++){const a=i/N*TAU,c=cos(a),s=sin(a),q=b+(j-1)*(N+1)+i;o.p.push(c*r,s*r,z);o.n.push(c*nr/l,s*nr/l,nz/l);o.u.push(foam,0);o.c.push(k.r,k.g,k.b);if(j&&i<N){if(P[j-1][0])o.i.push(q,q+1,q+N+1);if(r)o.i.push(q+1,q+N+2,q+N+1)}}})};
  sec(0xa79f92,0,[[0,.0022,0,-1],[.007,0,-.3,-1]]);sec(0xece5d8,0,[[.007,0,1,-.3],[.0067,.0011,.8,.6],[.0043,.0028,.55,.83],[.0026,.005,.9,.4],[.0023,.008,1,0]]);
  sec(0xffffff,1,[[.0021,.0078,.1,-1],[.0046,.0084,.5,-.85],[.006,.0106,.87,-.5],[.0064,.014,1,0],[.0064,.07,1,0],[.0059,.0713,.75,.66],[.0047,.072,.15,1],[.0027,.072,0,1]]);sec(0x15110f,0,[[.0027,.072,-1,.4],[0,.067,0,1]]);return toGeo(o)})();
const foamTint=s=>{s.vertexShader=s.vertexShader.replace('#include <color_vertex>','#include <color_vertex>\nvColor.rgb=color;\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb*=mix(vec3(1.),instanceColor,step(.5,uv.x));\n#endif')};
const dartMat=Std({vertexColors:true,roughness:.85},'dart',foamTint); // magazines and breech, true size
// In flight or stuck, a dart is drawn at 1.35 times its size or more, never under 3 pixels wide. aT tilts the cup flat to the surface while the body leans.
const uDp={value:.5},DSC='float dS=clamp(uDp*-(modelViewMatrix*instanceMatrix[3]).z/projectionMatrix[1][1],1.35,6.);';
const dartI=new THREE.InstancedMesh(dartGeo.clone(),Std({vertexColors:true,roughness:.85},'dartw',s=>{foamTint(s);s.uniforms.uDp=uDp;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aT;uniform float uDp;').replace('#include <beginnormal_vertex>',DSC+'float dL=min(dS,3.2);vec3 objectNormal=vec3(normal.xy/dS,normal.z/dL);').replace('#include <begin_vertex>','vec3 transformed=vec3(position.xy*dS,position.z*dL);transformed.z+=dot(aT,transformed.xy)*(1.-smoothstep(0.,.0075,position.z));')}),DMAX);
// a streak along a dart's way, `taper` of its width at the far end. Like a dart it is never drawn under 3 pixels wide
const streak=(taper,opacity,n)=>new THREE.InstancedMesh(new THREE.CylinderGeometry(1,taper,1,6,1,true).rotateX(-PI/2).translate(0,0,.5),Bas({transparent:true,opacity,depthWrite:false},'trail',s=>{s.uniforms.uDp=uDp;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uDp;').replace('#include <begin_vertex>',DSC+'vec3 transformed=vec3(position.xy*dS,position.z);')}),n);
const trailI=streak(.35,.55,DMAX);
dartI.geometry.setAttribute('aT',new THREE.InstancedBufferAttribute(new Float32Array(DMAX*2),2));
for(const m of[dartI,trailI]){m.frustumCulled=false;m.setColorAt(0,FOAM[0]);m.count=0;scene.add(m)}trailI.renderOrder=7;
// one standing update range per buffer, stretched over the slots written since the last upload; addUpdateRange would allocate every frame
const slots=(a,n)=>{const r={start:0,count:0};let lo=DMAX,hi=-1;a.updateRanges=[r];a.clearUpdateRanges=()=>{};a.onUpload(()=>{lo=DMAX;hi=-1});a.setUsage(THREE.DynamicDrawUsage);return i=>{lo=min(lo,i);hi=max(hi,i);r.start=lo*n;r.count=(hi-lo+1)*n;a.needsUpdate=true}};
const sentM=slots(dartI.instanceMatrix,16),sentC=slots(dartI.instanceColor,3),sentT=slots(dartI.geometry.attributes.aT,2),sentTM=slots(trailI.instanceMatrix,16),sentTC=slots(trailI.instanceColor,3);
// st: 0 spare, 1 in flight, 2 stuck to the world, 3 to a bunker, 4 to a player or to a bunker that `moves`, as the hub's targets do. A stuck dart's matrix m is in the space of o (the world if null)
const darts=Array.from({length:DMAX},(_,i)=>({i,id:0,st:0,live:false,team:0,by:null,p:new V3(),v:new V3(),from:new V3(),q:new Q4(),v0:0,t:0,c:0,a:0,sp:0,wob:0,dk:0,wz:false,m:new M4(),o:null,who:null,skip:null,put:false}));
let dHead=0,dTop=0,dSeq=0;
function dropDart(d){d.st=0;d.live=false;d.o=d.who=d.skip=null;dartI.instanceMatrix.array.fill(0,d.i*16,d.i*16+15);sentM(d.i)}
function clearDarts(){for(let i=0;i<DMAX;i++)if(darts[i].st)dropDart(darts[i]);dHead=dTop=dartI.count=trailI.count=0}
function fireDart(p,dir,v0,team,by,stab=1){let d=null,old=darts[0];for(let i=0;i<DMAX&&!d;i++){const q=darts[(dHead+i)%DMAX];if(!q.st)d=q;else if(q.id<old.id)old=q}if(!d)dropDart(d=old);
  dHead=(d.i+1)%DMAX;dTop=max(dTop,d.i+1);Object.assign(d,NetShared.rollDart(stab,chance));d.wob=chance()*9;
  d.v.copy(dir).multiplyScalar(v0);d.p.copy(p);if(p.y<NH){d.p.x=clamp(p.x,.07-NX,NX-.07);d.p.z=clamp(p.z,.07-NZ,NZ-.07)}d.from.copy(d.p); // a muzzle poked through the net still fires into it
  if(!d.id||d.team!==team){FOAM[team].toArray(dartI.instanceColor.array,d.i*3);sentC(d.i)}d.id=++dSeq;d.st=1;d.live=true;d.team=team;d.by=by;d.v0=v0;d.t=0;d.dk=0;d.wz=false;tiltCup(d,0,0);return d}
const _l=new V3(),_n=new V3(),_a=new V3();
function dartForces(d,h){ // one step of flight: quadratic drag through still air, gravity, and an off-axis lift that makes some darts hook
  // the park's wind stays out: the server flies darts without it, and it favoured one end of every field
  const rx=d.v.x,ry=d.v.y,rz=d.v.z,s=hypot(rx,ry,rz),k=DART.k*s;let ax=-k*rx,ay=-k*ry-DART.g,az=-k*rz;
  if(d.live&&s>3){d.a+=d.sp*h;const l=hypot(rx,rz)||1,ux=-rz/l,uz=rx/l,vx=-ry*rx/(s*l),vy=l/s,vz=-ry*rz/(s*l),L=d.c*s*s*min(1,d.t*5),ca=cos(d.a),sa=sin(d.a);ax+=L*(ux*ca+vx*sa);ay+=L*vy*sa;az+=L*(uz*ca+vz*sa)}
  d.v.x+=ax*h;d.v.y+=ay*h;d.v.z+=az*h}
function bunkerHit(x,y,z){if(y>2.8)return null;for(const b of bunkers){const dx=x-b.x,dz=z-b.z;if(dx*dx+dz*dz>b.rad*b.rad*1.1||y>b.h+.05)continue;const n=b.inside(dx*b.c-dz*b.s,y,dx*b.s+dz*b.c);if(n)return[b,n[0]*b.c+n[2]*b.s,n[1],-n[0]*b.s+n[2]*b.c]}return null}
// What the hip dot covers: first cover, an opponent's body or ground along the look, else a far point on that line
function firstLook(eye,dir,far=80){let best=far;if(matchCover)best=min(1,matchCover.meets(eye,eye.clone().addScaledVector(dir,far)))*far;const n=Math.ceil(far/THIN);for(let i=1;i<=n;i++){const t=i/n*far,x=eye.x+dir.x*t,y=eye.y+dir.y*t,z=eye.z+dir.z*t;if(t>=best)break;if(y<groundY(x,z)||!matchCover&&bunkerHit(x,y,z)){best=t;break}}
  if(game.on){const end=_v3.set(eye.x+dir.x*best,eye.y+dir.y*best,eye.z+dir.z*best);for(const c of game.chars){if(c.out||c.team===game.you.team)continue;for(const s of c.hit){const R=s[2]+DART.r;if(segSeg(eye,end,s[0],s[1])>=R)continue;const t=segS[0]*best;if(t>.05&&t<best){best=t;end.set(eye.x+dir.x*best,eye.y+dir.y*best,eye.z+dir.z*best)}}}}
  return eye.clone().addScaledVector(dir,best)}
const inWay=[];
function segClear(a,b,step=THIN){const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=hypot(dx,dy,dz);
  // what is met in the last 2 mm is what `b` lies on, as the point the hip dot covers does
  if(matchCover){const t=matchCover.meets(a,b);return t>1||t*l>l-.002}
  const n=Math.ceil(l/step),list=inWay;list.length=0;if(n<=1)return true;
  // a piece under the whole line needs no sample: the rounded interpolation never goes below the lower of the two ends
  const yl=min(a.y,a.y+dy),ll=dx*dx+dz*dz+1e-6;
  for(const k of bunkers){if(yl>k.h+.05)continue;const t=clamp(((k.x-a.x)*dx+(k.z-a.z)*dz)/ll),ex=a.x+dx*t-k.x,ez=a.z+dz*t-k.z;if(ex*ex+ez*ez<k.rad*k.rad*1.1)list.push(k)}if(!list.length)return true;
  for(let i=1;i<n;i++){const t=i/n,x=a.x+dx*t,y=a.y+dy*t,z=a.z+dz*t;for(const k of list){if(y>k.h+.05)continue;const ex=x-k.x,ez=z-k.z;if(k.inside(ex*k.c-ez*k.s,y,ex*k.s+ez*k.c))return false}}return true}
const segS=new Float64Array(1); // where on pq the last segSeg came closest
function segSeg(p,q,a,b){ // closest distance between segments pq and ab
  const ux=q.x-p.x,uy=q.y-p.y,uz=q.z-p.z,vx=b.x-a.x,vy=b.y-a.y,vz=b.z-a.z,wx=p.x-a.x,wy=p.y-a.y,wz=p.z-a.z,A=ux*ux+uy*uy+uz*uz,B=ux*vx+uy*vy+uz*vz,C=vx*vx+vy*vy+vz*vz,D=ux*wx+uy*wy+uz*wz,E=vx*wx+vy*wy+vz*wz,den=A*C-B*B;let s=den>1e-9?clamp((B*E-C*D)/den):0,t=C>1e-9?clamp((B*s+E)/C):0;s=A>1e-9?clamp((B*t-D)/A):0;segS[0]=s;
  return hypot(wx+ux*s-vx*t,wy+uy*s-vy*t,wz+uz*s-vz*t)}

/* where a dart meets the visible mesh. Slot k of RAY holds a ray in one mesh's space: 0 to 47 are a player's bones, the finger joints last, 48 the blaster */
const WORLD=new M4(),BONES=48,RAY=new Float64Array((BONES+1)*6),near=new Float64Array(1),tri=new THREE.Triangle(),_pp=new V3(),_sg=new V3(),_f=new V3(),_o=new V3(),_at=new V3(),_w=new V3(),_im=new M4();let hitG=null,hitI=-1,hitK=0;
function aim(k,m,o,f){_im.copy(m).invert();const r=k*6;_w.copy(o).applyMatrix4(_im);RAY[r]=_w.x;RAY[r+1]=_w.y;RAY[r+2]=_w.z;_l.copy(o).add(f).applyMatrix4(_im).sub(_w);RAY[r+3]=_l.x;RAY[r+4]=_l.y;RAY[r+5]=_l.z}
function scan(g,k,close=false){ // first front face along the ray, or the face closest to its origin. Skinned triangles use the ray of the bone that owns them
  const P=g.attributes.position.array,I=g.index.array,s=g.attributes.skinIndex?.array;let best=near[0];
  for(let i=0;i<I.length;i+=3){const a=I[i]*3,b=I[i+1]*3,c=I[i+2]*3;if(s)k=s[I[i]*4];const r=k*6;
    if(close){tri.a.fromArray(P,a);tri.b.fromArray(P,b);tri.c.fromArray(P,c);const d=tri.closestPointToPoint(_w.fromArray(RAY,r),_l).distanceTo(_w);if(d<best){best=d;hitG=g;hitI=i;hitK=k}continue}
    const x=P[a],y=P[a+1],z=P[a+2],ax=P[b]-x,ay=P[b+1]-y,az=P[b+2]-z,bx=P[c]-x,by=P[c+1]-y,bz=P[c+2]-z,dx=RAY[r+3],dy=RAY[r+4],dz=RAY[r+5],px=dy*bz-dz*by,py=dz*bx-dx*bz,pz=dx*by-dy*bx,det=ax*px+ay*py+az*pz;if(det<1e-14)continue;
    const tx=RAY[r]-x,ty=RAY[r+1]-y,tz=RAY[r+2]-z,u=tx*px+ty*py+tz*pz;if(u<0||u>det)continue;const qx=ty*az-tz*ay,qy=tz*ax-tx*az,qz=tx*ay-ty*ax,v=dx*qx+dy*qy+dz*qz;if(v<0||u+v>det)continue;const t=(bx*qx+by*qy+bz*qz)/det;if(t>=0&&t<best){best=t;hitG=g;hitI=i;hitK=k}}
  near[0]=best}
function face(close,m){ // the triangle scan found: contact in _at, outward normal in _n, flight in _f, all in the mesh's space or, given m, in m's parent space
  const P=hitG.attributes.position.array,I=hitG.index.array,r=hitK*6;tri.a.fromArray(P,I[hitI]*3);tri.b.fromArray(P,I[hitI+1]*3);tri.c.fromArray(P,I[hitI+2]*3);_at.fromArray(RAY,r);_f.fromArray(RAY,r+3);if(close)tri.closestPointToPoint(_w.copy(_at),_at);else _at.addScaledVector(_f,near[0]);
  if(m){_f.add(_at).applyMatrix4(m);tri.a.applyMatrix4(m);tri.b.applyMatrix4(m);tri.c.applyMatrix4(m);_at.applyMatrix4(m);_f.sub(_at)}_f.normalize();tri.getNormal(_n)}
function tiltCup(d,x,y){const a=dartI.geometry.attributes.aT.array,k=d.i*2;if(a[k]!==x||a[k+1]!==y){a[k]=x;a[k+1]=y;sentT(d.i)}}
function stick(d,st,o){ // from _at, _n and _f: lean halfway back to the way it came, but never flatter than LEAN
  _a.copy(_f).multiplyScalar(.65).addScaledVector(_n,-.35).normalize();const c=-_a.dot(_n);if(c<LEAN){_a.addScaledVector(_n,c);const l=_a.length();l>1e-5?_a.multiplyScalar(sqrt(1-LEAN*LEAN)/l).addScaledVector(_n,-LEAN):_a.copy(_n).negate()}
  d.q.setFromUnitVectors(_l.set(0,0,-1),_a);d.m.compose(_at,d.q,ONE);_l.copy(_n).applyQuaternion(_q.copy(d.q).conjugate());tiltCup(d,-_l.x/_l.z,-_l.y/_l.z);d.st=st;d.live=false;d.o=o;d.put=true;
  let n=0,old=d;for(let i=0;i<dTop;i++){const q=darts[i];if(q.st>1&&q.by===d.by){n++;if(q.id<old.id)old=q}}if(n>DKEEP)dropDart(old)}
function stickBunker(d,b,na){const g=b.kind.solid??b.kind.geo,M=b.m.matrixWorld,k=min(.35,_o.distanceTo(d.from));let close=false;hitI=-1;near[0]=k+.6;aim(0,M,_w.copy(_o).addScaledVector(_f,-k),_f);scan(g,0);
  _l.set(na[0]*b.c+na[2]*b.s,na[1],-na[0]*b.s+na[2]*b.c);const vn=max(0,-d.v.dot(_l));if(vn>2)audio?.thup(b.knock??(b.type==='bell'?'wood':'fabric'),d.p,min(1,vn/14));
  if(hitI<0){near[0]=.9;_at.copy(_o).addScaledVector(_l,.3);aim(0,M,_at,_n.copy(_l).negate());scan(g,0)}if(hitI<0){near[0]=9;aim(0,M,_o,_f);scan(g,0,close=true)}
  _a.copy(_f);face(close);_f.copy(_a).applyQuaternion(_q.copy(b.m.quaternion).conjugate());
  d.who=b;stick(d,b.moves?4:3,b.m);b.struck?.(d)}
function scanBody(c,o,f,close){for(let i=0;i<BONES;i++)aim(i,_m.multiplyMatrices(c.bones[i].matrixWorld,INV[i]),o,f);aim(BONES,c.gun.matrixWorld,o,f);scan(bodyGeo,0,close);scan(farGun,BONES,close)}
function stickPlayer(d,c,s){const k=min(.35,_o.distanceTo(d.from));_at.copy(_o).addScaledVector(_f,1.2);segSeg(_o,_at,s[0],s[1]);_a.copy(_o).addScaledVector(_f,1.2*segS[0]);
  hitI=-1;near[0]=k+1;scanBody(c,_o.addScaledVector(_f,-k),_f,false);const close=hitI<0;if(close){near[0]=9;scanBody(c,_a,_f,true)} // the capsules are a little fatter than the body, so a graze sticks to the closest face
  face(close);d.who=c;stick(d,4,hitK<BONES?c.bones[hitK]:c.gun);if(hitK<BONES)d.m.premultiply(INV[hitK])}

// online, the room says who was tagged and where. The dart drawn for it, in the air or already past them, goes to that place on the body.
// The room flies a shot that waited for its shooter's movement through that wait, a tenth of a second at most, at once: its drawn dart may be that far short
function stickTagged(c,by,at){let d=null,best=1.2;for(let i=0;i<dTop;i++){const q=darts[i];if(!q.st||q.st===4||q.by!==by||q.t>1.5)continue;const l=segSeg(q.from,_o.copy(q.p).addScaledVector(q.v,q.st===1?.1:0),at,at);if(l<best){best=l;d=q}}audio?.thup('body',at);if(!d)return;
  _o.copy(at);_f.copy(d.v).normalize();let s=c.hit[0];for(const h of c.hit)if(segSeg(at,at,h[0],h[1])<segSeg(at,at,s[0],s[1]))s=h;d.p.copy(at);stickPlayer(d,c,s)}

/* what a dart can hit. Who hits what is decided on the simple shapes only; the meshes above just place the dart */
const TURF=[NX+.24,NZ+.24],groundAt=(x,z)=>abs(x)<TURF[0]&&abs(z)<TURF[1]?max(.016,groundY(x,z)):groundY(x,z);
const WALLS=[],REACH=45,nearB=bunkers.map(()=>null);let nB=0,hitM=null;
trees.forEach((L,v)=>{for(const t of L){const o=cells.get(floor(t.x/8)*4096+floor(t.z/8)).find(o=>o.x===t.x&&o.z===t.z);if(o){o.bark=VAR[v].hiT;o.m=t.m}}});
// the skirt and the sponsor signs stand this far in front of the netting
const netOff=(onX,p)=>p.y<.44?.025:abs(p.y-1.02)<.4375&&(onX?abs(p.z+Math.sign(p.x)*9)<2.8:p.z<0&&abs(abs(p.x)-12)<2.8)?.06:0;
function insideAt(b,t){const x=_pp.x+_sg.x*t-b.x,y=_pp.y+_sg.y*t,z=_pp.z+_sg.z*t-b.z;return y>b.h+.05||x*x+z*z>b.rad*b.rad*1.1?null:b.inside(x*b.c-z*b.s,y,x*b.s+z*b.c)}
// A `deep` one is a region with things in it, such as a roof, so the dart looks again at every step and stops only at what this step reaches
function outside(d,len){ // trunks and buildings beyond the net: the collision shape only says where to look, the dart needs the real mesh
  const p=d.p,L=cells.get(floor(p.x/8)*4096+floor(p.z/8));if(L)for(let i=0;i<L.length;i++){const o=L[i],x=p.x-o.x,z=p.z-o.z;if(!o.on||o===d.skip||p.y<o.y0||p.y>o.y1||(o.r!==undefined?x*x+z*z>o.r*o.r:abs(x*o.c-z*o.s)>o.hx||abs(x*o.s+z*o.c)>o.hz))continue;
    if(!o.deep)d.skip=o;hitI=-1;near[0]=1.2;_o.copy(_pp).addScaledVector(_f,-.3);if(o.bark){hitM=o.m;aim(0,hitM,_o,_f);scan(o.bark,0)}
    else{for(let j=0;j<WALLS.length;j++){const w=WALLS[j],s=w.geometry.boundingSphere,q=near[0];if(_w.copy(s.center).applyMatrix4(w.matrixWorld).distanceTo(_o)>s.radius+1.2)continue;aim(0,w.matrixWorld,_o,_f);scan(w.geometry,0);if(near[0]<q)hitM=w.matrixWorld}if(hitI>=0)aim(0,hitM,_o,_f)}
    if(hitI>=0&&(!o.deep||near[0]-.3<=len))return max(0,near[0]-.3)/len}
  return 9}
function flyDart(d,h){d.t+=h;_pp.copy(d.p);dartForces(d,h);d.p.addScaledVector(d.v,h);_sg.copy(d.p).sub(_pp);const p=d.p,len=_sg.length(),field=abs(_pp.x)<NX&&abs(_pp.z)<NZ;_f.copy(_sg).divideScalar(len);
  let T=9,K=0,X=null,Y=null,nx=0; // earliest contact as a fraction of this substep, and what it is
  // one ray says when, which piece and which way its face looks: a second look past the contact misses a graze. The normal goes to the piece's own axes, as its shape gives it
  if(matchCover){const h=nB?matchCover.hit(_pp,p):null;if(h){const b=bunkers[h.piece],n=h.normal;T=h.t;K=1;X=b;Y=[n.x*b.c-n.z*b.s,n.y,n.x*b.s+n.z*b.c]}}
  else for(let j=0;j<nB;j++){const b=nearB[j],m=Math.ceil(len/THIN);for(let i=1;i<=m&&i/m<T;i++){let a=insideAt(b,i/m);if(!a)continue;let lo=(i-1)/m,hi=i/m;for(let e=0;e<5;e++){const c=(lo+hi)/2,q=insideAt(b,c);if(q){hi=c;a=q}else lo=c}T=hi;K=1;X=b;Y=a}}
  const g=groundAt(p.x,p.z);if(p.y<g){const q=max(0,_pp.y-groundAt(_pp.x,_pp.z)),t=q/(q+g-p.y);if(t<T){T=t;K=2}}
  if(field){const x=abs(p.x)-NX+netOff(true,p),z=abs(p.z)-NZ+netOff(false,p),ex=abs(p.x)-abs(_pp.x),ez=abs(p.z)-abs(_pp.z);
    if(x>0&&ex>0){const t=clamp(1-x/ex);if(t<T&&_pp.y+_sg.y*t<NH){T=t;K=3;nx=-Math.sign(p.x)}}if(z>0&&ez>0){const t=clamp(1-z/ez);if(t<T&&_pp.y+_sg.y*t<NH){T=t;K=3;nx=0}}
    if((x>-.15||z>-.15)&&p.y<NH+.3){hitI=-1;near[0]=len*min(T,1);aim(0,WORLD,_pp,_f);for(let i=0;i<netFrame.length;i++)scan(netFrame[i],0);if(hitI>=0){T=near[0]/len;K=4}}}
  else if(abs(p.x)>NX+.3||abs(p.z)>NZ+.3){const t=outside(d,len);if(t<T&&t<9){T=t;K=5}}
  if(game.on)for(let i=0;i<game.chars.length;i++){const c=game.chars[i];if(c.out||c.team===d.team||abs(c.x-p.x)>1.6||abs(c.z-p.z)>1.6)continue;if(!gun.line)for(let j=0;j<c.hit.length;j++){const s=c.hit[j],R=s[2]+DART.r;if(segSeg(_pp,p,s[0],s[1])>=R)continue;let lo=0,hi=1;for(let e=0;e<8;e++){const t=(lo+hi)/2;_at.copy(_pp).addScaledVector(_sg,t);segSeg(_pp,_at,s[0],s[1])<R?hi=t:lo=t}if(hi<T){T=hi;K=6;X=c;Y=s}}
      if(!K&&c===game.you&&!d.wz&&hypot(p.x-c.x,p.z-c.z)<1.3){d.wz=true;audio?.whiz(p)}}
  if(!K){if(p.y<WY||abs(p.x)>NX+REACH||abs(p.z)>NZ+REACH)dropDart(d);return}
  _o.copy(_pp).addScaledVector(_sg,T);p.copy(_o);if(K===1)return stickBunker(d,X,Y);if(K===6){audio?.thup('body',p);stickPlayer(d,X,Y);return game.hitChar(X,d)}
  if(K>3)face(false,K===5?hitM:null);else{_at.copy(_o);if(K===2){if((_at.y=groundAt(p.x,p.z))<WY)return dropDart(d);_n.set(groundAt(p.x-.01,p.z)-groundAt(p.x+.01,p.z),.02,groundAt(p.x,p.z-.01)-groundAt(p.x,p.z+.01)).normalize()}
    else if(nx){_at.x=-nx*(NX-netOff(true,p));_n.set(nx,0,0)}else{const q=Math.sign(p.z);_at.z=q*(NZ-netOff(false,p));_n.set(0,0,-q)}}
  audio?.thup('turf',p,.4);stick(d,2,null)}
function stepDarts(dt){const n=max(1,Math.round(dt/DKS)),h=dt/n;for(let i=0;i<dTop;i++){const d=darts[i];if(d.st!==1)continue;
  // only bunkers this frame's path can reach; the slack covers gravity and the strongest curve
  nB=0;const dx=d.v.x*dt,dz=d.v.z*dt,l=dx*dx+dz*dz+1e-9;for(let j=0;j<bunkers.length;j++){const b=bunkers[j],x=b.x-d.p.x,z=b.z-d.p.z,t=clamp((x*dx+z*dz)/l),r=b.rad*1.05+.05+75*dt*dt;if((x-dx*t)**2+(z-dz*t)**2<r*r)nearB[nB++]=b}
  for(let k=0;k<n&&d.st===1;k++)flyDart(d,h)}}
// a dart in the air at p, going v, t seconds old: leaves its matrix in _m, turns q to match, draws its streak in slot m of trailI and returns the next free slot
function inFlight(d,p,v,t,q,m){const s=v.length(),w=(.05+d.c*9)*min(1,t*4)*(1+4/(1+s*.3)),a=t*31+d.wob;_a.copy(v).multiplyScalar(1/s);
  if(s>5){_q.setFromUnitVectors(_l.set(0,0,1),_n.copy(_a).negate());_m.compose(_w.copy(p).addScaledVector(_n,.036),_q,_v2.set(DART.r*.95,DART.r*.95,max(min(s/75,t*s)-.036,.001))).toArray(trailI.instanceMatrix.array,m*16);FOAM[d.team].toArray(trailI.instanceColor.array,m*3);sentTM(m);sentTC(m++)}
  _a.x+=sin(a)*w;_a.y+=cos(a*1.1)*w;_m.compose(p,q.setFromUnitVectors(_l.set(0,0,-1),_a.normalize()),ONE);return m}
// a stuck dart rides what it stuck in: leaves its matrix in _m
function atRest(d){if(d.st===2)_m.copy(d.m);else{_m.multiplyMatrices(d.o.matrixWorld,d.m);if(d.st===4&&d.who.hid)_m.makeScale(0,0,0)}} // your own body is not drawn, so darts on it would hang in the air
function putDart(i){_m.toArray(dartI.instanceMatrix.array,i*16);sentM(i)}
function drawDarts(){uDp.value=3/(DART.r*innerHeight);let m=0;
  for(let i=0;i<dTop;i++){const d=darts[i],st=d.st;if(!st||(st===2||st===3)&&!d.put)continue;
    if(st===1)m=inFlight(d,d.p,d.v,d.t,d.q,m);else atRest(d);
    d.put=false;putDart(i)}
  dartI.count=dTop;trailI.count=m}
// firing solution without curve: launch pitch and flight time to a point r metres away and dy above the muzzle
const {solve}=NetShared;
