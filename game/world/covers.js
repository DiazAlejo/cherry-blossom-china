'use strict';
/* ================= cover pieces: how each is built, its hit shapes and its solids ================= */
// Fabric on white pipe, as foam-dart tournaments play: flats and pop-up tents, in neither team's colour and with no brand.
const LACQUER=0xc8312b,SUMI=0x2c2830,PVC=0xf1f2ee,PINK=0xf3b6c6,STONE=0xb9b2a6;
// a flat-sided solid on a ring of [x,z,...] corners, from height y0 to y1, its corners drawn in toward the middle by s0 and s1
function frustum(B,mat,ring,y0,y1,s0,s1,color){const P=[],U=[],n=ring.length/2,at=(i,y,s)=>[ring[i%n*2]*s,y,ring[i%n*2+1]*s];
  const tri=(a,b,c)=>{const u=b.map((v,k)=>v-a[k]),w=c.map((v,k)=>v-a[k]),out=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
    // wound so that the face looks away from the middle of the solid
    if(out[0]*(a[0]+b[0]+c[0])+out[1]*(a[1]+b[1]+c[1]-1.5*(y0+y1))+out[2]*(a[2]+b[2]+c[2])<0)[b,c]=[c,b];
    for(const v of[a,b,c]){P.push(...v);U.push(v[0]+v[2],v[1]+v[2]*.5)}};
  for(let i=0;i<n;i++){const a=at(i,y0,s0),b=at(i+1,y0,s0),c=at(i+1,y1,s1),d=at(i,y1,s1);tri(a,b,c);tri(a,c,d)}
  for(let i=1;i<n-1;i++){tri(at(0,y1,s1),at(i,y1,s1),at(i+1,y1,s1));tri(at(0,y0,s0),at(i,y0,s0),at(i+1,y0,s0))}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.computeVertexNormals();g.setIndex([...Array(P.length/3).keys()]);B.add(mat,g,0,0,0,color)}
const norm3=(x,y,z)=>{const l=hypot(x,y,z)||1;return[x/l,y/l,z/l]};
// hit shapes: b box [x,y,z,hx,hy,hz,turn], p flat-sided [y0,y1,top,x,z,...]
function inShape(p,x,y,z){
  if(p.b){const[cx,cy,cz,hx,hy,hz,a=0]=p.b,c=cos(a),s=sin(a),u=(x-cx)*c-(z-cz)*s,w=(x-cx)*s+(z-cz)*c,v=y-cy,a0=hx-abs(u),a1=hy-abs(v),a2=hz-abs(w);if(a0<0||a1<0||a2<0)return null;
    if(a1<=a0&&a1<=a2)return[0,Math.sign(v)||1,0];const nx=a0<a2?Math.sign(u)||1:0,nz=a0<a2?0:Math.sign(w)||1;return[nx*c+nz*s,0,-nx*s+nz*c]}
  // a flat-sided solid: heights y0 to y1, drawn in to `top` of its size at y1, on a convex ring of corners round the middle
  const[y0,y1,top,...q]=p.p;if(y<y0||y>y1)return null;const h=y1-y0,s=1-(1-top)*(y-y0)/h;let best=1e9,n;
    for(let i=0;i<q.length;i+=2){const j=(i+2)%q.length;let ex=q[j+1]-q[i+1],ez=q[i]-q[j];const l=hypot(ex,ez);ex/=l;ez/=l;let d=ex*q[i]+ez*q[i+1];if(d<0){ex=-ex;ez=-ez;d=-d}const deep=d*s-ex*x-ez*z;if(deep<0)return null;if(deep<best){best=deep;n=[ex,d*(1-top)/h,ez]}}
  return y1-y<best?[0,1,0]:norm3(...n)}
// the long run along the north end, in x. The wave is even, so both teams get the same shape
const DL=11.5,dragonZ=x=>.45*cos(x*PI/5.75);
// short straight pieces of the run
const dragonRun=Array.from({length:23},(_,i)=>{const x0=-DL+i,x1=x0+1,z0=dragonZ(x0),z1=dragonZ(x1),x=x0+.5;return{x,z:(z0+z1)/2,half:hypot(1,z1-z0)/2,turn:atan2(z0-z1,1)}});
const box4=(hx,hz)=>[-hx,-hz,hx,-hz,hx,hz,-hx,hz];
const screenLeaf=[0,1,2,3].map(i=>[(i-1.5)*.512,i&1?-.6:.6]);
// A flat is [x,z,turn,width,height]: its foot at (x,z) on the piece, its face along the piece's x turned by `turn`.
// FLAT_HALF: the white pipe's radius in metres, and half the thickness a dart and a walker meet, so both stop at what is drawn
const FLAT_HALF=.032;
const flatHit=([x,z,turn,w,h])=>({b:[x,h/2,z,w/2,h/2,FLAT_HALF,turn]});
const flatSolids=(b,list)=>list.map(([x,z,turn,w])=>cBox(b.x+x*b.c+z*b.s,b.z-x*b.s+z*b.c,w/2,FLAT_HALF,-2,9,b.r+turn));
// two flats meeting at an apex (0,+hz), their feet at x = -hx and hx on z = -hz
const vee=(hx,hz,h)=>{const len=hypot(hx,2*hz),a=atan2(2*hz,hx);return[[-hx/2,0,-a,len,h],[hx/2,0,a,len,h]]};
const CART=[[-.76,0,0,1.52,1.5],[.76,0,0,1.52,1.5]],CASKS=[[0,0,PI/4,1.22,1.8],[0,0,-PI/4,1.22,1.8]],BARREL=[[0,0,PI/2,1.22,1.2]];
const FUJI=vee(1.045,.915,1.8),FUJI_S=vee(.84,.73,1.2);
// an H seen from above: the long flat along x, and one across each end so that it still covers from along x
const TAIKO=[[0,0,0,2.17,1.2],[-1.13,0,PI/2,.96,1.2],[1.13,0,PI/2,.96,1.2]];
const LOG=[[-.775,0,0,1.55,.75],[.775,0,0,1.55,.75]],BYOBU=screenLeaf.map(([x,r])=>[x,0,r,.64,1.1]);
const PLANTER=[[0,0,0,3.66,1.1],[0,0,PI/2,3.66,1.1]],BAMBOO=[[0,0,PI/2,2.08,2.3]];
// the ends overlap by a centimetre so that no dart finds a crack at a bend
const FENCE=dragonRun.map(({x,z,half,turn})=>[x,z,turn,half*2+.02,.95]);
// a pop-up tent: walls to `wall`, then a peaked roof to `h`
const tentHit=(hx,hz,wall,h)=>[{b:[0,wall/2,0,hx,wall/2,hz]},{p:[wall,h,.08,...box4(hx,hz)]}];
// one large blossom on the face that looks along the turn `ry`, `out` from (x,y,z)
function blossom(B,x,y,z,r,ry,out,petal){const ux=cos(ry),uz=-sin(ry),px=x+out*sin(ry),pz=z+out*cos(ry);
  for(let i=0;i<5;i++){const a=i*TAU/5,u=sin(a)*r*.55;B.add('paint',sph(1,10,6),px+u*ux,y+cos(a)*r*.55,pz+u*uz,petal,0,ry,-a,[r*.34,r*.5,.006])}
  B.add('paint',sph(1,10,6),px,y,pz,PINK,0,ry,0,[r*.24,r*.24,.01])}
// fabric stretched in a frame of white pipe, with a blossom on both faces at each of `marks` metres along it
function flat(B,[x,z,ry,w,h],c,{band=true,feet=true,marks=[0],r=min(w,h)*.22}={}){const ux=cos(ry),uz=-sin(ry);
  B.add('paint',box(w-2*FLAT_HALF,h-2*FLAT_HALF,.05),x,h/2,z,c,0,ry);
  if(band)B.add('paint',box(w-2*FLAT_HALF,max(.08,h*.16),2*FLAT_HALF),x,h-.2,z,CREAM,0,ry);
  for(const y of[h-FLAT_HALF,FLAT_HALF])B.add('paint',cyl(FLAT_HALF,FLAT_HALF,w,8),x,y,z,PVC,0,ry,PI/2);
  for(const s of[-1,1]){const px=x+s*(w/2-FLAT_HALF)*ux,pz=z+s*(w/2-FLAT_HALF)*uz;B.add('paint',cyl(FLAT_HALF,FLAT_HALF,h,8),px,h/2,pz,PVC);
    // a short foot across each upright, low enough to walk and shoot over
    if(feet)B.add('paint',cyl(.03,.03,.5,8),px,.03,pz,PVC,0,ry+PI/2,PI/2)}
  for(const u of marks)for(const face of[ry,ry+PI])blossom(B,x+u*ux,h*(band?.44:.52),z+u*uz,r,face,FLAT_HALF,c===CREAM?LACQUER:CREAM)}
function tent(B,hx,hz,wall,h,c){B.add('paint',box(hx*2,wall,hz*2),0,wall/2,0,c);
  frustum(B,'paint',box4(hx,hz),wall,h,1,.08,c===SUMI?LACQUER:SUMI);B.add('paint',box(hx*2+.02,.09,hz*2+.02),0,wall-.045,0,CREAM);
  for(const sx of[-1,1])for(const sz of[-1,1])B.add('paint',cyl(.03,.03,wall,8),sx*(hx-.02),wall/2,sz*(hz-.02),PVC);
  for(const[ry,out,half]of[[0,hz,hx],[PI,hz,hx],[PI/2,hx,hz],[-PI/2,hx,hz]])blossom(B,0,wall*.55,0,min(half,wall)*.34,ry,out+.006,CREAM)}
// height between the bell ladder's three steps, in metres: low enough that a climber on the third stands under and behind the bell
const RUNG=NetShared.ROUND.rung;
// h: top of the piece. rad: circle round it for dart and sight tests.
// A kind's name is its spot in the layout, shared with backend/shared/maps.ts and the server; flats and tents stand there
const BK={
 // h stays above the vault limit, so the long run cannot be vaulted
 dragon:{cls:'low',h:1.85,rad:13.6,span:[13.3,1],
  build(B){FENCE.forEach((f,i)=>flat(B,f,i%4<2?LACQUER:SUMI,{feet:i%2===0,marks:i%4===1?[0]:[]}))},
  hit:FENCE.map(flatHit),solid:b=>flatSolids(b,FENCE)},
 tansu:{cls:'tall',h:1.8,rad:.92,
  build(B){tent(B,.73,.535,1.7,1.8,LACQUER)},
  hit:tentHit(.73,.535,1.7,1.8),solid:b=>[cBoxW(b,.73,.535)]},
 cart:{cls:'crouch',h:1.5,rad:1.72,
  build(B){CART.forEach((f,i)=>flat(B,f,i?SUMI:LACQUER))},
  hit:CART.map(flatHit),solid:b=>flatSolids(b,CART)},
 keep:{cls:'tall',h:1.85,rad:1.1,
  build(B){tent(B,.72,.72,1.7,1.85,SUMI)},
  hit:tentHit(.72,.72,1.7,1.85),solid:b=>[cBoxW(b,.72,.72)]},
 casks:{cls:'tall',h:1.8,rad:.66,
  // the two cross in the middle, so the blossoms go on the arms of one
  build(B){flat(B,CASKS[0],SUMI,{marks:[-.31,.31],r:.24});flat(B,CASKS[1],LACQUER,{marks:[]})},
  hit:CASKS.map(flatHit),solid:b=>flatSolids(b,CASKS)},
 barrel:{cls:'crouch',h:1.2,rad:.65,
  build(B){flat(B,BARREL[0],LACQUER)},
  hit:BARREL.map(flatHit),solid:b=>flatSolids(b,BARREL)},
 fuji:{cls:'tall',h:1.8,rad:1.4,
  build(B){FUJI.forEach((f,i)=>flat(B,f,i?SUMI:LACQUER))},
  hit:FUJI.map(flatHit),solid:b=>flatSolids(b,FUJI)},
 fujiS:{cls:'crouch',h:1.2,rad:1.12,
  build(B){FUJI_S.forEach((f,i)=>flat(B,f,i?SUMI:LACQUER))},
  hit:FUJI_S.map(flatHit),solid:b=>flatSolids(b,FUJI_S)},
 shrine:{cls:'tall',h:1.9,rad:1.65,
  build(B){tent(B,1.15,.72,1.5,1.9,LACQUER)},
  hit:tentHit(1.15,.72,1.5,1.9),solid:b=>[cBoxW(b,1.15,.72)]},
 taiko:{cls:'crouch',h:1.2,rad:1.25,
  build(B){TAIKO.forEach((f,i)=>flat(B,f,i?LACQUER:SUMI,{feet:!i}))},
  hit:TAIKO.map(flatHit),solid:b=>flatSolids(b,TAIKO)},
 byobu:{cls:'crouch',h:1.1,rad:1.1,
  build(B){BYOBU.forEach((f,i)=>flat(B,f,i&1?SUMI:LACQUER,{feet:false,marks:i===1?[0]:[],r:.24}))},
  hit:BYOBU.map(flatHit),solid:b=>flatSolids(b,BYOBU)},
 log:{cls:'low',h:.75,rad:1.6,
  build(B){for(const f of LOG)flat(B,f,CREAM,{band:false})},
  hit:LOG.map(flatHit),solid:b=>flatSolids(b,LOG)},
 bamboo:{cls:'tall',h:2.3,rad:1.15,off:.9,side:1.2,
  build(B){flat(B,BAMBOO[0],SUMI)},
  hit:BAMBOO.map(flatHit),solid:b=>flatSolids(b,BAMBOO)},
 planter:{cls:'crouch',h:1.1,rad:1.95,
  // crossed in the middle, so the blossoms go on the arms
  build(B){PLANTER.forEach((f,i)=>flat(B,f,i?SUMI:LACQUER,{marks:[-.95,.95]}))},
  hit:PLANTER.map(flatHit),solid:b=>flatSolids(b,PLANTER)},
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
const cBoxW=(b,hx,hz,r=0)=>cBox(b.x,b.z,hx,hz,-2,9,b.r+r);
