'use strict';
/* ---------- geometry builder: merges by material, one mesh per material per site ---------- */
const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d), cyl=(a,b,h,s=12,o=false)=>new THREE.CylinderGeometry(a,b,h,s,1,o), sph=(r,a=12,b=8)=>new THREE.SphereGeometry(r,a,b), lathe=(p,s=16)=>new THREE.LatheGeometry(p.map(q=>new V2(q[0],q[1])),s);
const toGeo=o=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(o.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(o.n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(o.u,2));if(o.c)g.setAttribute('color',new THREE.Float32BufferAttribute(o.c,3));g.setIndex(o.i);return g};
const blank=()=>({p:[],n:[],u:[],i:[],c:[]});
const _c=new Col(),_m=new M4(),_m2=new M4(),_q=new Q4(),_e=new Euler(),_v=new V3(),_v2=new V3(),_v3=new V3(),ONE=new V3(1,1,1),UP=new V3(0,1,0);
// far: for what is seen from 75 m and more. Round parts get fewer sides, and the building code leaves out what is thinner than a pixel there
class Build{constructor(far=false){this.g={};this.T=new M4();this.far=far;this.eaves=[]}
  add(mat,geo,x=0,y=0,z=0,c=0xffffff,rx=0,ry=0,rz=0,s){_m.compose(_v.set(x,y,z),_q.setFromEuler(_e.set(rx,ry,rz)),s?_v2.set(...s):ONE);return this.addM(mat,geo,_m,c)}
  addM(mat,geo,m,c=0xffffff){(this.g[mat]??=[]).push([geo,new M4().multiplyMatrices(this.T,m),new Col(c)]);return this}
  bar(mat,a,b,r0,r1,c,s=8){const A=new V3(...a),B=new V3(...b),d=B.clone().sub(A),l=d.length();_m.compose(A.add(B).multiplyScalar(.5),_q.setFromUnitVectors(UP,d.divideScalar(l)),ONE);return this.addM(mat,this.far?cyl(r1,r0,l,4,true):cyl(r1,r0,l,s),_m,c)}
  geo(k){const L=this.g[k];if(!L)return null;let nv=0,ni=0;for(const[g]of L){nv+=g.attributes.position.count;ni+=g.index?g.index.count:g.attributes.position.count}
    const P=new Float32Array(nv*3),N=new Float32Array(nv*3),UVs=new Float32Array(nv*2),K=new Float32Array(nv*3),I=new Uint32Array(ni);let v=0,q=0;const nm=new THREE.Matrix3();
    for(const[g,m,c]of L){const p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv,k=g.attributes.color;nm.getNormalMatrix(m);const flip=m.determinant()<0;
      for(let i=0;i<p.count;i++){_v.fromBufferAttribute(p,i).applyMatrix4(m).toArray(P,(v+i)*3);_v.fromBufferAttribute(n,i).applyMatrix3(nm).normalize().toArray(N,(v+i)*3);if(u){UVs[(v+i)*2]=u.getX(i);UVs[(v+i)*2+1]=u.getY(i)}
        K[(v+i)*3]=c.r*(k?k.getX(i):1);K[(v+i)*3+1]=c.g*(k?k.getY(i):1);K[(v+i)*3+2]=c.b*(k?k.getZ(i):1)}
      const cnt=g.index?g.index.count:p.count;for(let i=0;i<cnt;i++){const t=flip?(i%3===1?i+1:i%3===2?i-1:i):i;I[q+i]=v+(g.index?g.index.getX(t):t)}v+=p.count;q+=cnt}
    const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.BufferAttribute(P,3));G.setAttribute('normal',new THREE.BufferAttribute(N,3));G.setAttribute('uv',new THREE.BufferAttribute(UVs,2));G.setAttribute('color',new THREE.BufferAttribute(K,3));G.setIndex(new THREE.BufferAttribute(I,1));return G}
  meshes(mats,cast=true){return Object.keys(this.g).map(k=>{const m=new THREE.Mesh(this.geo(k),mats[k]);m.castShadow=cast&&!mats[k].transparent;m.receiveShadow=true;return m})}}
function rbox(w,h,d,r=.02,s=2){ // rounded box: every edge catches a highlight
  const g=new THREE.BoxGeometry(w,h,d,s*2+1,s*2+1,s*2+1),p=g.attributes.position,n=g.attributes.normal,hx=w/2-r,hy=h/2-r,hz=d/2-r;
  for(let i=0;i<p.count;i++){const f=(v,hh,full)=>{const k=Math.round((v/full+.5)*(s*2+1));return k<=s?-hh-r*(1-k/s):hh+r*((k-s-1)/s)};
    const x=f(p.getX(i),hx,w),y=f(p.getY(i),hy,h),z=f(p.getZ(i),hz,d),cx=clamp(x,-hx,hx),cy=clamp(y,-hy,hy),cz=clamp(z,-hz,hz);_v.set(x-cx,y-cy,z-cz);if(_v.lengthSq()<1e-12)_v.fromBufferAttribute(n,i);_v.normalize();const X=cx+_v.x*r,Y=cy+_v.y*r,Z=cz+_v.z*r,f6=n.getX(i),f7=n.getY(i),f8=n.getZ(i);p.setXYZ(i,X,Y,Z);
    g.attributes.uv.setXY(i,abs(f8)>.5?.5+X/w*Math.sign(f8):abs(f6)>.5?.5-Z/d*Math.sign(f6):.5+X/w,abs(f7)>.5?.5-Z/d*Math.sign(f7):.5+Y/h);n.setXYZ(i,_v.x,_v.y,_v.z)}return g}

// box faces come in the order +x -x +y -y +z -z: one group for the four edges, one for the two faces
function twoTone(g){const c=g.groups[4].start,n=g.index.count;g.clearGroups();g.addGroup(0,c,0);g.addGroup(c,n-c,1);return g}

/* ---------- solids and walkable decks ---------- */
const solids=[],cells=new Map(),decks=[];
const S0={x:0,y:0,z:0,r:0};let S=S0;            // current site transform for the helpers below
const loc=(x,z)=>[S.x+x*cos(S.r)+z*sin(S.r),S.z-x*sin(S.r)+z*cos(S.r)];
function reg(o,r){o.on=true;solids.push(o);for(let i=floor((o.x-r)/8);i<=floor((o.x+r)/8);i++)for(let j=floor((o.z-r)/8);j<=floor((o.z+r)/8);j++){const k=i*4096+j;let a=cells.get(k);if(!a)cells.set(k,a=[]);a.push(o)}return o}
const cCirc=(x,z,r,y0=-2,y1=9)=>{[x,z]=loc(x,z);return reg({x,z,r,y0:S.y+y0,y1:S.y+y1},r+.6)};
const cBox=(x,z,hx,hz,y0=-2,y1=9,rot=0)=>{[x,z]=loc(x,z);const a=S.r+rot;return reg({x,z,hx,hz,c:cos(a),s:sin(a),y0:S.y+y0,y1:S.y+y1},hypot(hx,hz)+.6)};
const deck=(x,z,hx,hz,f,rot=0,kind='wood')=>{[x,z]=loc(x,z);const a=S.r+rot;decks.push({x,z,hx,hz,c:cos(a),s:sin(a),f:typeof f==='number'?()=>S0y+f:f,kind,b:0});const S0y=S.y;return decks.at(-1)};
function floorAt(x,z,y){let g=groundY(x,z),best=g,kind=null;for(const d of decks){const dx=x-d.x,dz=z-d.z;if(abs(dx)>d.hx+d.hz||abs(dz)>d.hx+d.hz)continue;const u=dx*d.c-dz*d.s,v=dx*d.s+dz*d.c;if(abs(u)<=d.hx&&abs(v)<=d.hz){const q=d.f(u,v);if(q<=y+.6&&q>=best){best=q;kind=d.kind}}}return[best,kind]}
const inBounds=(x,z)=>x>40?abs(z)<96:((x+8)/100)**2+(z/110)**2<1;
function pushOut(p,rad,y){ // p {x,z}; returns true if something solid was touched
  let hit=false;for(let it=0;it<2;it++){const L=cells.get(floor(p.x/8)*4096+floor(p.z/8));if(!L)return hit;
    for(const o of L){if(!o.on||o.y0>y+1.6||o.y1<y+.35)continue;const dx=p.x-o.x,dz=p.z-o.z;
      if(o.r!==undefined){const d=hypot(dx,dz),R1=o.r+rad;if(d<R1){const k=d>1e-4?R1/d:1;p.x=o.x+dx*k;p.z=o.z+dz*k;hit=true}}
      else{const u=dx*o.c-dz*o.s,v=dx*o.s+dz*o.c,cu=clamp(u,-o.hx,o.hx),cw=clamp(v,-o.hz,o.hz);let eu=u-cu,ev=v-cw,d=hypot(eu,ev),nu=u,nv=v;
        if(d>=rad)continue;if(d>1e-5){nu=cu+eu/d*rad;nv=cw+ev/d*rad}else{const a=o.hx-abs(u),b=o.hz-abs(v);if(a<b)nu=(u<0?-1:1)*(o.hx+rad);else nv=(v<0?-1:1)*(o.hz+rad)}
        p.x=o.x+nu*o.c+nv*o.s;p.z=o.z-nu*o.s+nv*o.c;hit=true}}}
  return hit}
