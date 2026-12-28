'use strict';
/* ================= cover pieces: how each is built, its hit shapes and its solids ================= */
const uvs=(g,u,v=u)=>{const a=g.attributes.uv;for(let i=0;i<a.count;i++)a.setXY(i,a.getX(i)*u,a.getY(i)*v);return g};
const panel=(B,w,h,x,y,z,ry,c=0xc4bdb0)=>B.add('carve',rbox(w,h,.04,.008,1),x,y,z,c,0,ry);
const GLAZE=0x1c7f8c,JADE=0x2c7a5c,STONE=0xb9b2a6,PALE=0xd2ccc0,SLATE=0x7d776e,CANE=0x6f9a3a,BRONZE=0x8a6a34,IRON=0x1a1512,PLASTER=0xeee9dd,ROOF=0x2f3a44,URUSHI=0x15100d,SNOW=0xf6f4ee,INDIGO=0x4a6390;
// brighter than white, for the wood picture they colour is dark: it leaves about a sixth of the light
const AMBER=new Col(0xffb648).multiplyScalar(2.6),HONEY=new Col(0xd8863e).multiplyScalar(1.7);
// a flat-sided solid on a ring of [x,z,...] corners, from height y0 to y1, its corners drawn in toward the middle by s0 and s1
function frustum(B,mat,ring,y0,y1,s0,s1,color){const P=[],U=[],n=ring.length/2,at=(i,y,s)=>[ring[i%n*2]*s,y,ring[i%n*2+1]*s];
  const tri=(a,b,c)=>{const u=b.map((v,k)=>v-a[k]),w=c.map((v,k)=>v-a[k]),out=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
    // wound so that the face looks away from the middle of the solid
    if(out[0]*(a[0]+b[0]+c[0])+out[1]*(a[1]+b[1]+c[1]-1.5*(y0+y1))+out[2]*(a[2]+b[2]+c[2])<0)[b,c]=[c,b];
    for(const v of[a,b,c]){P.push(...v);U.push(v[0]+v[2],v[1]+v[2]*.5)}};
  for(let i=0;i<n;i++){const a=at(i,y0,s0),b=at(i+1,y0,s0),c=at(i+1,y1,s1),d=at(i,y1,s1);tri(a,b,c);tri(a,c,d)}
  for(let i=1;i<n-1;i++){tri(at(0,y1,s1),at(i,y1,s1),at(i+1,y1,s1));tri(at(0,y0,s0),at(i,y0,s0),at(i+1,y0,s0))}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.computeVertexNormals();g.setIndex([...Array(P.length/3).keys()]);B.add(mat,g,0,0,0,color)}
// one sake barrel standing on y, radius r, height h
function barrel(B,y,r,h){B.add('sake',lathe([[r*.9,0],[r,h*.22],[r,h*.76],[r*.9,h]],40),0,y,0);for(const k of[.1,.23,.77,.9])B.add('wood',new THREE.TorusGeometry(r*(k<.15||k>.85?.94:.99),.016,8,40),0,y+h*k,0,0xb8914a,PI/2);
  B.add('wood',cyl(r*.9,r*.9,.02,36),0,y+h-.01,0,0xd9b77a);B.add('wood',cyl(r*.9,r*.9,.02,36),0,y+.01,0,0x8a6a40)}

// a red lacquer plate with a gold blossom, radius r, on the face that looks along s: the mark that names a wooden piece from across the field
function crest(B,x,y,z,r,s){B.add('lacq',cyl(r,r,.018,40),x,y,z*s,0xc22a1c,PI/2);B.add('gold',new THREE.TorusGeometry(r*.9,.014,6,40),x,y,(z+.01)*s,GOLD);
  for(let i=0;i<5;i++){const a=i*TAU/5;B.add('gold',sph(1,12,8),x+sin(a)*r*.4,y+cos(a)*r*.4,(z+.01)*s,GOLD,0,0,-a,[r*.21,r*.33,.012])}}
const norm3=(x,y,z)=>{const l=hypot(x,y,z)||1;return[x/l,y/l,z/l]};
// hit shapes: b box [x,y,z,hx,hy,hz,turn], p flat-sided [y0,y1,top,x,z,...], l turned profile [[y,r],..] about the upright axis, d drum lying along x [r,halfLength,y]
function inShape(p,x,y,z){
  if(p.b){const[cx,cy,cz,hx,hy,hz,a=0]=p.b,c=cos(a),s=sin(a),u=(x-cx)*c-(z-cz)*s,w=(x-cx)*s+(z-cz)*c,v=y-cy,a0=hx-abs(u),a1=hy-abs(v),a2=hz-abs(w);if(a0<0||a1<0||a2<0)return null;
    if(a1<=a0&&a1<=a2)return[0,Math.sign(v)||1,0];const nx=a0<a2?Math.sign(u)||1:0,nz=a0<a2?0:Math.sign(w)||1;return[nx*c+nz*s,0,-nx*s+nz*c]}
  if(p.d){const[r,hl,cy]=p.d,v=y-cy;return abs(x)<hl&&v*v+z*z<r*r?(hl-abs(x)<r-hypot(v,z)?[Math.sign(x)||1,0,0]:norm3(0,v,z)):null}
  // a flat-sided solid: heights y0 to y1, drawn in to `top` of its size at y1, on a convex ring of corners round the middle
  if(p.p){const[y0,y1,top,...q]=p.p;if(y<y0||y>y1)return null;const h=y1-y0,s=1-(1-top)*(y-y0)/h;let best=1e9,n;
    for(let i=0;i<q.length;i+=2){const j=(i+2)%q.length;let ex=q[j+1]-q[i+1],ez=q[i]-q[j];const l=hypot(ex,ez);ex/=l;ez/=l;let d=ex*q[i]+ez*q[i+1];if(d<0){ex=-ex;ez=-ez;d=-d}const deep=d*s-ex*x-ez*z;if(deep<0)return null;if(deep<best){best=deep;n=[ex,d*(1-top)/h,ez]}}
    return y1-y<best?[0,1,0]:norm3(...n)}
  const L=p.l;if(y<L[0][0]||y>L.at(-1)[0])return null;let i=1;while(L[i][0]<y)i++;const[y0,r0]=L[i-1],[y1,r1]=L[i],r=mix(r0,r1,(y-y0)/(y1-y0||1)),d=hypot(x,z);
  return d<r?(L.at(-1)[0]-y<r-d?[0,1,0]:norm3(x,(r0-r1)/(y1-y0||1)*d,z)):null}
// An enclosing footprint for sight tests, not the dart radius: a corner can extend beyond that circle.
function sightSpan(P,c,s){
  let x=0,z=0;
  if(P.span)[x,z]=P.span;
  else for(const p of P.hit){
    if(p.b){const[cx,,cz,hx,,hz,a=0]=p.b,ca=abs(cos(a)),sa=abs(sin(a));x=max(x,abs(cx)+hx*ca+hz*sa);z=max(z,abs(cz)+hx*sa+hz*ca)}
    else if(p.d){x=max(x,p.d[1]);z=max(z,p.d[0])}
    else if(p.p){const[,,top,...q]=p.p,k=max(1,abs(top));for(let i=0;i<q.length;i+=2){x=max(x,abs(q[i])*k);z=max(z,abs(q[i+1])*k)}}
    else for(const[,r]of p.l){x=max(x,r);z=max(z,r)}
  }
  // Keep rounding at a rotated edge inside the broad phase; inside still decides the hit.
  c=abs(c);s=abs(s);return[x*c+z*s+1e-6,x*s+z*c+1e-6]
}
// one long dragon lies along a tape, tail to head in x. The wave is even, so both teams get the same shape
const DL=11.5,dragonZ=x=>.45*cos(x*PI/5.75);
const dragonFat=x=>x<-9.5?mix(.5,1,(x+DL)/(DL-9.5)):1;
// short straight pieces of the body: hit boxes and bot solids share them
const dragonRun=Array.from({length:23},(_,i)=>{const x0=-DL+i,x1=x0+1,z0=dragonZ(x0),z1=dragonZ(x1),x=x0+.5;return{x,z:(z0+z1)/2,half:hypot(1,z1-z0)/2,turn:atan2(z0-z1,1),k:dragonFat(x)}});
// corners of a rectangle and of the two mountains, whose peak leans toward +z
const box4=(hx,hz)=>[-hx,-hz,hx,-hz,hx,hz,-hx,hz],FUJI=[-1.045,-.915,1.045,-.915,0,.915],FUJI_S=[-.84,-.73,.84,-.73,0,.73];
const screenLeaf=[0,1,2,3].map(i=>[(i-1.5)*.512,i&1?-.6:.6]);
// height between the bell ladder's three steps, in metres: low enough that a climber on the third stands under and behind the bell
const RUNG=NetShared.ROUND.rung;
// h: top of the piece. rad: circle round it for dart and sight tests
const BK={
 dragon:{cls:'low',h:1.85,rad:13.6,span:[13.3,1],
  build(B){
    const Z=x=>dragonZ(max(-DL,min(DL,x)));
    // one skin through cross-sections [x, centre height, half height, half width]: height and half sizes follow a smooth curve.
    // x steps evenly: smoothed too, it turns back where a long section meets a short one and the skin folds over itself
    const loft=(K,sides,a0=0,a1=TAU)=>{const P=[],U=[],I=[],at=(i,c,t)=>{const a=K[max(0,i-1)][c],b=K[i][c],d=K[i+1][c],e=K[min(K.length-1,i+2)][c];return b+.5*t*(d-a+t*(2*a-5*b+4*d-e+t*(3*(b-d)+e-a)))};
      const rings=[];for(let i=0;i<K.length-1;i++){const n=max(2,Math.ceil((K[i+1][0]-K[i][0])/.07));for(let k=0;k<n+(i===K.length-2);k++)rings.push([mix(K[i][0],K[i+1][0],k/n),...[1,2,3].map(c=>at(i,c,k/n))])}
      rings.forEach(([x,y,ry,rz])=>{for(let j=0;j<=sides;j++){const a=mix(a0,a1,j/sides);P.push(x,y+sin(a)*ry,Z(x)+cos(a)*rz);U.push(x/1.5,a/TAU*2)}});
      const w=sides+1;for(let i=0;i<rings.length-1;i++)for(let j=0;j<sides;j++){const a=i*w+j,b=a+w;I.push(a,b,a+1,a+1,b,b+1)}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(I);g.computeVertexNormals();return g};
    // a tapered horn or whisker through points [x from the head end, y, z]
    const horn=(P,r0,r1,c=GOLD,m='gold')=>{const C=new THREE.CatmullRomCurve3(P.map(([x,y,z])=>new V3(DL+x,y,Z(DL)+z))),n=10;for(let i=0;i<n;i++){const a=C.getPoint(i/n),b=C.getPoint((i+1)/n);B.bar(m,[a.x,a.y,a.z],[b.x,b.y,b.z],mix(r0,r1,i/n),mix(r0,r1,(i+1)/n),c,8)}};
    const skin=[[-DL,.3,.03,.03],[-11.1,.34,.3,.25],[-10.2,.42,.43,.39],[-9,.46,.49,.47],[0,.46,.49,.47],[9.6,.46,.49,.47],[10.5,.55,.58,.48],[11.15,.78,.8,.46],[11.6,.88,.74,.53],[12,1,.53,.46],[12.35,.99,.27,.29],[12.8,.97,.2,.25],[13.15,1.03,.23,.3],[13.36,1.02,.13,.19],[13.44,1.01,.01,.01]],belly=PI*1.5;
    B.add('glaze',loft(skin,24,belly+1,belly-1+TAU),0,0,0,GLAZE);B.add('glaze',loft(skin,10,belly-1,belly+1),0,0,0,0xd9b45a);
    B.add('lacq',loft([[11.6,.8,.02,.02],[11.9,.76,.13,.33],[12.5,.75,.1,.23],[12.95,.78,.06,.17],[13.05,.8,.01,.01]],16),0,0,0,DRED);
    B.add('glaze',loft([[11.5,.66,.02,.02],[11.8,.61,.19,.38],[12.4,.57,.13,.27],[12.95,.57,.1,.2],[13.16,.62,.01,.01]],20),0,0,0,JADE);
    // a row of broad back plates, rising from the tail to the neck
    const plate=(x,y,h,c,lean)=>B.add('gold',new THREE.ConeGeometry(.16,h,4),x,y+h*.3,Z(x),c,0,0,lean,[1.5,1,.22]);
    for(let x=-10.4,i=0;x<10.3;x+=.36,i++)plate(x,.9*dragonFat(x),.32*dragonFat(x),i&1?GOLD:0xc0562a,.5);
    plate(10.6,1.12,.36,GOLD,.7);plate(10.95,1.45,.38,0xc0562a,.75);plate(11.3,1.6,.36,GOLD,.9);
    for(const x of[-7.5,-2.9,2.9,7.5])for(const s of[-1,1]){const z=dragonZ(x)+s*.4;B.bar('glaze',[x,.58,z],[x+.34,.3,z+s*.19],.2,.14,GLAZE,12);B.bar('glaze',[x+.34,.3,z+s*.19],[x+.56,.09,z+s*.22],.14,.11,GLAZE,12);
      for(const d of[-.11,0,.11])B.bar('gold',[x+.56,.09,z+s*.22+d],[x+.84,.02,z+s*.25+d*1.7],.055,.008,GOLD,6)}
    for(const[a,l]of[[.3,.85],[.8,1.1],[1.35,1.2],[1.9,.8]])B.add('gold',new THREE.ConeGeometry(.17,l,4),-DL-sin(a)*l*.45,.3+cos(a)*l*.45,Z(-DL),a<1?0xc0562a:GOLD,0,0,a,[1,1,.2]);
    for(const s of[-1,1]){
      // a narrow eye set under a heavy brow
      const eye=(x,y,z,sx,sy,sz,m,c)=>B.add(m,sph(1,16,12),DL+x,y,Z(DL)+s*z,c,0,s*.28,0,[sx,sy,sz]);
      eye(.78,1.24,.37,.14,.075,.06,'lacq',0xf2b52e);eye(.82,1.24,.42,.035,.065,.025,'lacq',0x15100d);
      horn([[.4,1.18,s*.24],[.45,1.3,s*.42],[.75,1.38,s*.43],[1.0,1.32,s*.34],[1.2,1.19,s*.25]],.09,.02);
      horn([[.62,1.16,s*.16],[.5,1.4,s*.28],[.15,1.72,s*.38],[-.35,1.82,s*.42],[-.8,1.95,s*.4]],.11,.012);
      horn([[.15,1.72,s*.38],[.05,1.92,s*.52],[-.16,2.02,s*.55]],.055,.008);
      horn([[1.72,1.14,s*.18],[1.86,1.24,s*.2],[1.8,1.33,s*.22],[1.7,1.28,s*.2]],.055,.018);
      horn([[1.7,.98,s*.18],[1.8,.85,s*.55],[1.45,.7,s*.72],[.85,.84,s*.78],[.45,.72,s*.82]],.032,.004);
      horn([[.6,1,s*.16],[.45,.92,s*.36],[.1,.78,s*.62],[-.45,.9,s*.64]],.1,.004,0xc0562a);
      horn([[.5,1.12,s*.18],[.25,1.12,s*.43],[-.1,1.12,s*.68],[-.7,1.3,s*.66]],.12,.004);
      horn([[.55,1.15,s*.18],[.35,1.28,s*.36],[0,1.45,s*.6],[-.5,1.65,s*.56]],.1,.004,0xc0562a);
      for(let i=0;i<5;i++){const x=DL+.75+i*.19,z=Z(DL)+s*(.24-i*.022),big=i===4?1.8:1;B.add('lacq',new THREE.ConeGeometry(.028*big,.11*big,6),x,.82-.02*big,z,WHITE,PI,0,0);if(i<4)B.add('lacq',new THREE.ConeGeometry(.024,.09,6),x+.09,.72,z,WHITE)}}
    horn([[1.05,.58,0],[.95,.36,0],[.6,.26,0]],.09,.006,0xc0562a)},
  hit:[...dragonRun.flatMap(({x,z,half,turn,k})=>[{b:[x,.34*k,z,half+.02,.34*k,.47*k,turn]},{b:[x,.79*k,z,half+.02,.16*k,.34*k,turn]}]),
    {b:[-DL-.15,.25,dragonZ(DL),.22,.25,.2]},{b:[-.45+DL,1.12,dragonZ(DL),.4,.44,.38]},{b:[DL+.2,.82,dragonZ(DL),.65,.8,.48]},{b:[DL+1.3,.83,dragonZ(DL),.45,.37,.28]}],
  solid:b=>[...dragonRun.map(q=>cBox(b.x+q.x,b.z+q.z,q.half,.47*q.k,-2,9,q.turn)),cBox(b.x+DL+.7,b.z+dragonZ(DL),1.05,.52),cBox(b.x-DL-.15,b.z+dragonZ(DL),.22,.2)]},
 tansu:{cls:'tall',h:1.8,rad:.92,
  build(B){B.add('wood',rbox(1.42,1.74,1.02,.02,1),0,.9,0,HONEY);for(const y of[.05,.64,1.22,1.77])B.add('wood',box(1.46,.06,1.07),0,y,0,0x3a2416);
    for(const s of[-1,1]){for(const[y,n]of[[.345,1],[.93,2],[1.5,3]])for(let i=0;i<n;i++){const w=1.34/n,x=-.67+w*(i+.5);B.add('wood',rbox(w-.04,.48,.03,.008,1),x,y,s*.515,AMBER);B.add('lacq',box(.13,.1,.012),x,y+.08,s*.531,IRON);B.add('gold',new THREE.TorusGeometry(.055,.012,6,16),x,y+.03,s*.546,BRONZE)}
      for(const q of[-1,1])for(const y of[.1,.64,1.22,1.72])B.add('lacq',box(.14,.13,.012),q*.65,y,s*.536,IRON);crest(B,0,.93,.562,.36,s)}},
  hit:[{b:[0,.9,0,.73,.9,.535]}],solid:b=>[cBoxW(b,.73,.535)]},
 cart:{cls:'crouch',h:1.5,rad:1.72,
  build(B){B.add('wood',rbox(3,1.16,1.3,.02,1),0,.84,0,HONEY);B.add('wood',box(3.04,.08,1.34),0,1.46,0,0x3a2416);B.add('wood',box(2.8,.26,1.2),0,.13,0,0x3a2416);
    for(const s of[-1,1]){for(let r=0;r<2;r++)for(let i=0;i<4;i++){const x=(i-1.5)*.73,y=.6+r*.54;B.add('wood',rbox(.68,.48,.03,.008,1),x,y,s*.655,AMBER);B.add('lacq',box(.15,.11,.012),x,y+.07,s*.672,IRON);B.add('gold',new THREE.TorusGeometry(.06,.012,6,16),x,y,s*.688,BRONZE)}
      for(const q of[-1,1]){const x=q;B.add('wood',new THREE.TorusGeometry(.24,.05,8,28),x,.29,s*.71,0x3a2416);for(let k=0;k<4;k++)B.add('wood',box(.44,.05,.04),x,.29,s*.71,0x4a2f1c,0,0,k*PI/4);B.add('gold',sph(.06,10,8),x,.29,s*.73,BRONZE)}crest(B,0,.88,.705,.4,s)}},
  hit:[{b:[0,.875,0,1.52,.625,.67]},{b:[0,.13,0,1.4,.13,.6]},...[-1,1].flatMap(x=>[-1,1].map(s=>({b:[x,.29,s*.71,.29,.29,.05]})))],solid:b=>[cBoxW(b,1.52,.76)]},
 keep:{cls:'tall',h:1.85,rad:1.1,
  build(B){frustum(B,'stone',box4(.72,.72),0,.5,1,.88,STONE);B.add('paint',box(1.12,.6,1.12),0,.8,0,PLASTER);
    for(let i=0;i<4;i++){const a=i*PI/2;for(const o of[-.25,.25])B.add('lacq',box(.16,.22,.02),sin(a)*.565+cos(a)*o,.82,cos(a)*.565-sin(a)*o,URUSHI,0,a)}
    frustum(B,'lacq',box4(.76,.76),1.05,1.33,1,.55,ROOF);B.add('paint',box(.78,.34,.78),0,1.44,0,PLASTER);
    for(let i=0;i<4;i++){const a=i*PI/2;B.add('lacq',box(.3,.16,.02),sin(a)*.395,1.46,cos(a)*.395,URUSHI,0,a)}
    frustum(B,'lacq',box4(.6,.6),1.56,1.85,1,.2,ROOF);for(const k of[-1,1])B.add('gold',new THREE.ConeGeometry(.045,.16,8),k*.09,1.9,0,GOLD,0,0,-k*.5)},
  hit:[{p:[0,.5,.88,...box4(.72,.72)]},{b:[0,.8,0,.56,.3,.56]},{p:[1.05,1.33,.55,...box4(.76,.76)]},{b:[0,1.44,0,.39,.17,.39]},{p:[1.56,1.85,.2,...box4(.6,.6)]}],solid:b=>[cBoxW(b,.72,.72)]},
 casks:{cls:'tall',h:1.8,rad:.66,
  build(B){barrel(B,0,.6,.9);barrel(B,.9,.56,.9)},
  hit:[{l:[[0,.54],[.2,.6],[.68,.6],[.9,.54]]},{l:[[.9,.5],[1.1,.56],[1.58,.56],[1.8,.5]]}],solid:b=>[cCircW(b,.6)]},
 barrel:{cls:'crouch',h:1.2,rad:.5,
  build(B){barrel(B,0,.46,1.2)},
  hit:[{l:[[0,.414],[.264,.46],[.912,.46],[1.2,.414]]}],solid:b=>[cCircW(b,.46)]},
 fuji:{cls:'tall',h:1.8,rad:1.4,
  build(B){frustum(B,'carve',FUJI,0,1.15,1,.425,INDIGO);frustum(B,'paint',FUJI,1.15,1.8,.425,.1,SNOW)},
  hit:[{p:[0,1.8,.1,...FUJI]}],solid:b=>mountain(b,1.045,.915)},
 fujiS:{cls:'crouch',h:1.2,rad:1.12,
  build(B){frustum(B,'carve',FUJI_S,0,.76,1,.43,INDIGO);frustum(B,'paint',FUJI_S,.76,1.2,.43,.1,SNOW)},
  hit:[{p:[0,1.2,.1,...FUJI_S]}],solid:b=>mountain(b,.84,.73)},
 shrine:{cls:'tall',h:1.9,rad:1.65,
  build(B){B.add('wood',box(1.7,.3,.9),0,.15,0,0x3a2416);B.add('wood',rbox(2.1,.24,1.3,.03,1),0,.42,0,0x3a2416);for(const s of[-1,1])B.add('lacq',cyl(.07,.07,2.77,12),0,.36,s*.72,URUSHI,0,0,PI/2);
    B.add('lacq',box(1.9,.8,1.2),0,.94,0,0xa91f15);for(const s of[-1,1]){B.add('gold',box(.8,.55,.02),0,.92,s*.61,GOLD);for(const x of[-.95,-.55,.55,.95])B.add('gold',cyl(.05,.05,.8,10),x,.94,s*.6,GOLD)}
    B.add('gold',box(2.3,.1,1.65),0,1.39,0,GOLD);frustum(B,'lacq',box4(1.15,.85),1.44,1.82,1,.25,0x17131a);B.add('gold',sph(.09,12,8),0,1.81,0,GOLD)},
  hit:[{b:[0,.15,0,.85,.15,.45]},{b:[0,.42,0,1.05,.12,.65]},...[-.72,.72].map(z=>({b:[0,.36,z,1.385,.07,.07]})),{b:[0,.94,0,1,.4,.62]},{b:[0,1.39,0,1.15,.05,.825]},{p:[1.44,1.82,.25,...box4(1.15,.85)]},{l:[[1.82,.09],[1.9,.02]]}],
  solid:b=>[cBoxW(b,1.15,.82),cBoxW(b,1.385,.79)]},
 taiko:{cls:'crouch',h:1.2,rad:1.25,
  build(B){const y=.72,g=uvs(lathe([[.4,-1.06],[.45,-.7],[.48,-.25],[.48,.25],[.45,.7],[.4,1.06]],48),6,2).rotateZ(PI/2);B.add('lacq',g,0,y,0,0xa91f15);
    for(const s of[-1,1]){B.add('skin',new THREE.CircleGeometry(.4,48),s*1.064,y,0,0xffffff,0,s*PI/2);B.add('gold',new THREE.TorusGeometry(.405,.026,8,48),s*1.05,y,0,GOLD,0,PI/2);B.add('lacq',new THREE.TorusGeometry(.43,.018,8,48),s*.93,y,0,DRED,0,PI/2);
      for(let i=0;i<22;i++){const a=i/22*TAU;B.add('gold',sph(.02,8,6),s*.99,y+sin(a)*.425,cos(a)*.425,GOLD)}}
    B.add('wood',rbox(2.26,.34,.94,.03,1),0,.17,0,0x5a2e1c);B.add('gold',box(2.28,.04,.96),0,.33,0,BRONZE);for(const s of[-1,1])panel(B,2,.2,0,.16,s*.47,s>0?0:PI,0x9a5c3a)},
  hit:[{d:[.48,.55,.72]},{d:[.43,1.07,.72]},{b:[0,.17,0,1.13,.17,.48]}],solid:b=>[cBoxW(b,1.13,.48)]},
 byobu:{cls:'crouch',h:1.1,rad:1.1,
  // four folding leaves of gold paper in black frames, painted with blossom
  build(B){screenLeaf.forEach(([x,r],i)=>{B.T.makeRotationY(r).setPosition(x,0,0);B.add('gold',rbox(.6,1.04,.04,.008,1),0,.56,0,0xe8c46a);for(const y of[.03,1.07])B.add('lacq',rbox(.62,.06,.06,.01,1),0,y,0,URUSHI);for(const k of[-1,1])B.add('lacq',box(.035,1.1,.06),k*.3,.55,0,URUSHI);
      for(let n=0;n<14;n++){const u=((n*37+i*11)%50)/50-.5,y=.45+((n*23+i*7)%50)/100;for(const s of[-1,1])B.add('paint',sph(1,6,4),u*.46,y,s*.022,n%3?0xf2a3b8:0xd4507a,0,0,0,[.038,.038,.008])}B.T.identity()})},
  hit:screenLeaf.map(([x,r])=>({b:[x,.55,0,.32,.55,.03,r]})),solid:b=>[cBoxW(b,1.03,.2)]},
 log:{cls:'low',h:.75,rad:1.6,
  build(B){B.add('wood',cyl(.27,.27,3.1,22),0,.48,0,0xc99a6e,0,0,PI/2);B.add('wood',box(2.8,.24,.3),0,.12,0,0x5a3a26);
    for(const q of[-1,1]){B.add('wood',cyl(.23,.23,.012,22),q*1.552,.48,0,0xe2bf8a,0,0,PI/2);for(const r of[.07,.14,.21])B.add('wood',new THREE.TorusGeometry(r,.008,6,28),q*1.558,.48,0,0x8a5a38,0,PI/2)}
    for(let i=0;i<46;i++){const a=i*2.4,x=-1.35+(i*.37)%2.7;B.add('wood',box(.34,.02,.035),x,.48+cos(a)*.265,sin(a)*.265,0x8a6448,a)}},
  hit:[{d:[.275,1.56,.48]},{b:[0,.12,0,1.4,.12,.15]}],solid:b=>[cBoxW(b,1.56,.27)]},
 bamboo:{cls:'tall',h:2.3,rad:1.15,off:.9,side:1.2,
  build(B){B.add('stone',rbox(.52,.3,2.02,.03,1),0,.15,0,STONE);for(const s of[-1,1]){panel(B,1.8,.2,s*.262,.15,0,s*PI/2);panel(B,.34,.2,0,.15,s*1.012,s>0?0:PI)}B.add('stone',rbox(.58,.07,2.08,.02,1),0,.33,0,SLATE);B.add('lacq',box(.07,1.8,2.08),0,1.26,0,0x39561f);
    for(const[row,x,n]of[[0,-.07,13],[1,.07,12]])for(let i=0;i<n;i++){const z=(i-(n-1)/2)*.161,h=2.3-((i*5+row*3)%4)*.06,c=(i+row)%3?CANE:0x88a846,H=h-.34;B.add('lacq',cyl(.068,.075,H,14),x,.34+H/2,z,c);
      for(let k=1;k<5;k++){const y=.34+k*.4+(i%3)*.04;if(y<h)B.add('lacq',new THREE.TorusGeometry(.072,.011,6,16),x,y,z,0xb9a758,PI/2)}B.add('wood',cyl(.05,.05,.012,12),x,h,z,0xe9d9a8)}
    for(const y of[.72,1.78]){for(const x of[-.16,.16])B.bar('lacq',[x,y,-1.04],[x,y,1.04],.034,.034,DRED,10);for(const s of[-1,1])for(const z of[-.92,-.46,0,.46,.92]){B.add('wood',new THREE.TorusGeometry(.043,.012,5,10),s*.16,y,z,0xcaa86a)}}
    for(let i=0;i<34;i++){const s=i&1?1:-1,z=((i*7)%15-7)*.128,y=1.1+((i*11)%17)*.062,a=((i*5)%9-4)*.22;B.add('paint',sph(.5,6,4),s*.155,y,z,i%3?0x4f7d2e:0x76a040,a,0,s*.5,[.035,.3,.09])}},
  hit:[{b:[0,.18,0,.29,.18,1.04]},{b:[0,1.27,0,.155,.91,1.04]}],solid:b=>[cBoxW(b,.29,1.04)]},
 planter:{cls:'crouch',h:1.1,rad:1.95,
  arms:[0,PI/2],
  build(B){for(const r of this.arms){const c=cos(r),s=-sin(r),at=(u,o)=>[c*u+sin(r)*o,s*u+cos(r)*o];
      B.add('stone',rbox(3.66,.12,1.2,.03,1),0,.06,0,SLATE,0,r);B.add('stone',rbox(3.5,.5,1.02,.03,1),0,.37,0,STONE,0,r);B.add('stone',rbox(3.64,.08,1.18,.025,1),0,.66,0,PALE,0,r);
      B.add('tile',uvs(box(3.58,.06,1.12),6,1),0,.73,0,0x6fc4a2,0,r);for(const o of[-1,1]){const[a,b]=at(0,o*.56);B.add('lacq',cyl(.03,.03,3.6,10),a,.75,b,JADE,0,r,PI/2)}
      for(const e of[-1,1]){for(const o of[-1,1])for(const u of[.9,1.42]){const[x,z]=at(e*u,o*.516);panel(B,.46,.36,x,.37,z,r+(o<0?PI:0))}const[x,z]=at(e*1.76,0);panel(B,.8,.36,x,.37,z,r+e*PI/2)}
      B.add('paint',rbox(3.42,.4,.78,.16,3),0,.9,0,0x3f6129,0,r)}},
  // leaves over the hedge and blossom sprays over those; darts pass the loose cards and stick in the hedge under them
  dress(){const rand=rng(7),leaves=blank(),blooms=blank(),pink=new Col(0xff86ad);
    for(const r of this.arms){const c=cos(r),s=-sin(r),at=(u,y,w)=>new V3(c*u+sin(r)*w,y,s*u+cos(r)*w);
      // leaves over the hedge's top, sides and ends
      for(let i=0;i<260;i++){const u=rand()*3.4-1.7,f=rand(),e=f<.4,q=rand()*2-1,side=rand()<.5?-1:1,end=i%12===0,
          U=end?side*1.68:u,w=end?q*.34:e?q*.36:side*.39,y=end?.76+rand()*.3:e?1.08:.76+rand()*.3;
        card(leaves,at(U,y,w),.15*(.8+.4*rand()),at(end?U*.8:U,.9,end||e?w:0),.7,rand)}
      for(let i=0;i<70;i++){const u=-1.6+rand()*3.2,w=(rand()-.5)*.6,p=new V3(c*u+sin(r)*w,1.08+rand()*.05,s*u+cos(r)*w);card(blooms,p,.11*(.8+.4*rand()),new V3(p.x,.5,p.z),.7,rand)}}
    for(let i=0;i<blooms.c.length;i+=3){blooms.c[i]*=pink.r;blooms.c[i+1]*=pink.g;blooms.c[i+2]*=pink.b}
    return[[toGeo(leaves),leafMat],[toGeo(blooms),blossomMat]]},
  hit:[0,PI/2].flatMap(r=>[{b:[0,.38,0,1.83,.38,.6,r]},{b:[0,.91,0,1.71,.19,.39,r]}]),
  solid:b=>[cBoxW(b,1.83,.6),cBoxW(b,1.83,.6,PI/2)]},
 // the bell's red timber frame; its ladder runs ahead along -Z. The ladder and bell are built apart so they can move
 bell:{cls:'start',h:3.9,rad:1.4,
  build(B){for(const s of[-1,1]){B.bar('lacq',[s*1.05,0,-.62],[s*1.05,3.75,-.62],.08,.08,RED,10);B.add('stone',rbox(.3,.14,.3,.03,1),s*1.05,.07,-.62,STONE);B.add('gold',sph(.12,12,8),s*1.05,3.86,-.62,GOLD)}
    B.bar('lacq',[-1.35,3.62,-.62],[1.35,3.62,-.62],.075,.075,RED,10);B.bar('gold',[-1.15,3.34,-.62],[1.15,3.34,-.62],.04,.04,GOLD,10);B.bar('gold',[0,3.57,-.62],[0,3.37,-.62],.03,.03,GOLD)},
  ladder(B){for(const s of[-1,1]){B.bar('wood',[s*.36,0,-.18],[s*.24,1.5,-.66],.035,.035,0x7a4a2c);B.bar('wood',[s*.36,0,-1.15],[s*.24,1.5,-.7],.03,.03,0x7a4a2c)}
    for(let k=1;k<=3;k++){const y=RUNG*k;B.add('lacq',rbox(.68-.05*k,.06,.17,.012,1),0,y-.03,-.2-.48*y/1.5,RED)}B.add('lacq',rbox(.54,.07,.16,.012,1),0,1.5,-.68,RED)},
  // the three parts the swing moves: the bell and its clapper about the lower beam, and one link of the rope about its middle
  chime(B){const out=[[.02,.05],[.14,.03],[.2,-.05],[.21,-.29],[.27,-.41],[.3,-.45]];B.add('gold',lathe(out,28),0,0,0,0x3a2c16);B.add('gold',lathe([...out].reverse(),28),0,0,0,0xf2b330);
    B.add('gold',new THREE.TorusGeometry(.3,.028,8,32),0,-.45,0,GOLD,PI/2)},
  clapper(B){B.bar('gold',[0,0,0],[0,-CLAPPER.len,0],.022,.022,GOLD);B.add('gold',sph(CLAPPER.r,16,12),0,-CLAPPER.len,0,GOLD)},
  link(B){const h=ROPE.len/2;B.bar('lacq',[0,h,0],[0,-h,0],ROPE.r,ROPE.r,DRED,8);for(const s of[-1,1])B.add('lacq',sph(ROPE.r,8,6),0,s*h,0,DRED)},
  hit:[...[1,2,3].map(k=>({b:[0,RUNG*k-.03,-.2-.32*RUNG*k,.34-.025*k,.03,.085]})),{b:[0,1.5,-.68,.27,.035,.08]},
    ...[-1,1].flatMap(s=>[0,1,2].flatMap(i=>[{b:[s*(.34-.04*i),.25+.5*i,-.26-.16*i,.04,.25,.085]},{b:[s*(.34-.04*i),.25+.5*i,-1.07+.15*i,.035,.25,.08]}])),
    ...[-1,1].map(s=>({b:[s*1.05,1.875,-.62,.08,1.875,.08]})),{b:[0,3.62,-.62,1.35,.075,.075]},{b:[0,3.34,-.62,1.15,.04,.04]},{b:[0,3.12,-.62,.22,.25,.22]}],
  solid:b=>{const at=(x,z)=>[b.x+x*b.c+z*b.s,b.z-x*b.s+z*b.c];return[cBox(...at(0,-.75),.38,.4,-2,9,b.r),...[-1,1].map(s=>cCirc(...at(s*1.05,-.62),.12,-2,9))]}}};
const cCircW=(b,r)=>cCirc(b.x,b.z,r,-2,9),cBoxW=(b,hx,hz,r=0)=>cBox(b.x,b.z,hx,hz,-2,9,b.r+r);
// a mountain blocks a walker as three slabs that narrow toward its peak
const mountain=(b,hx,hz)=>[-1,0,1].map(k=>cBox(b.x+sin(b.r)*k*hz*2/3,b.z+cos(b.r)*k*hz*2/3,hx*(2-k)/3,hz/3,-2,9,b.r));
