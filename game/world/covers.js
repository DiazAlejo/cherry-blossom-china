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
// Every size and hit shape is the server's, backend/shared/cover.ts. A piece here adds only how it looks
const{FLAT_HALF,dragonZ}=NetShared;
// the flats of a piece, read back from its boxes as [x,z,turn,width,height]: a foot at (x,z) on the piece, its face along the piece's x turned by `turn`
const flats=type=>NetShared.COVER_KINDS[type].hit.map(({b:[x,,z,hw,hh,,turn]})=>[x,z,turn,hw*2,hh*2]);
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
function tent(B,type,c){const[{b:[,,,hx,,hz]},{p:[wall,h]}]=NetShared.COVER_KINDS[type].hit;
  B.add('paint',box(hx*2,wall,hz*2),0,wall/2,0,c);
  frustum(B,'paint',[-hx,-hz,hx,-hz,hx,hz,-hx,hz],wall,h,1,.08,c===SUMI?LACQUER:SUMI);B.add('paint',box(hx*2+.02,.09,hz*2+.02),0,wall-.045,0,CREAM);
  for(const sx of[-1,1])for(const sz of[-1,1])B.add('paint',cyl(.03,.03,wall,8),sx*(hx-.02),wall/2,sz*(hz-.02),PVC);
  for(const[ry,out,half]of[[0,hz,hx],[PI,hz,hx],[PI/2,hx,hz],[-PI/2,hx,hz]])blossom(B,0,wall*.55,0,min(half,wall)*.34,ry,out+.006,CREAM)}
// height between the bell ladder's three steps, in metres: low enough that a climber on the third stands under and behind the bell
const RUNG=NetShared.ROUND.rung;
// A kind's name is its spot in the layout, shared with backend/shared/maps.ts and the server
const BK={
 dragon:{cls:'low',
  build(B){flats('dragon').forEach((f,i)=>flat(B,f,i%4<2?LACQUER:SUMI,{feet:i%2===0,marks:i%4===1?[0]:[]}))}},
 tansu:{cls:'tall',build(B){tent(B,'tansu',LACQUER)}},
 cart:{cls:'crouch',build(B){flats('cart').forEach((f,i)=>flat(B,f,i?SUMI:LACQUER))}},
 keep:{cls:'tall',build(B){tent(B,'keep',SUMI)}},
 casks:{cls:'tall',
  // the two cross in the middle, so the blossoms go on the arms of one
  build(B){const[a,b]=flats('casks');flat(B,a,SUMI,{marks:[-.31,.31],r:.24});flat(B,b,LACQUER,{marks:[]})}},
 barrel:{cls:'crouch',build(B){flat(B,flats('barrel')[0],LACQUER)}},
 fuji:{cls:'tall',build(B){flats('fuji').forEach((f,i)=>flat(B,f,i?SUMI:LACQUER))}},
 fujiS:{cls:'crouch',build(B){flats('fujiS').forEach((f,i)=>flat(B,f,i?SUMI:LACQUER))}},
 shrine:{cls:'tall',build(B){tent(B,'shrine',LACQUER)}},
 taiko:{cls:'crouch',build(B){flats('taiko').forEach((f,i)=>flat(B,f,i?LACQUER:SUMI,{feet:!i}))}},
 byobu:{cls:'crouch',build(B){flats('byobu').forEach((f,i)=>flat(B,f,i&1?SUMI:LACQUER,{feet:false,marks:i===1?[0]:[],r:.24}))}},
 log:{cls:'low',build(B){for(const f of flats('log'))flat(B,f,CREAM,{band:false})}},
 bamboo:{cls:'tall',off:.9,side:1.2,build(B){flat(B,flats('bamboo')[0],SUMI)}},
 planter:{cls:'crouch',
  // crossed in the middle, so the blossoms go on the arms
  build(B){flats('planter').forEach((f,i)=>flat(B,f,i?SUMI:LACQUER,{marks:[-.95,.95]}))}},
 // the bell's red timber frame; its ladder runs ahead along -Z. The ladder and bell are built apart so they can move
 bell:{cls:'start',
  build(B){for(const s of[-1,1]){B.bar('lacq',[s*1.05,0,-.62],[s*1.05,3.75,-.62],.08,.08,RED,10);B.add('stone',rbox(.3,.14,.3,.03,1),s*1.05,.07,-.62,STONE);B.add('gold',sph(.12,12,8),s*1.05,3.86,-.62,GOLD)}
    B.bar('lacq',[-1.35,3.62,-.62],[1.35,3.62,-.62],.075,.075,RED,10);B.bar('gold',[-1.15,3.34,-.62],[1.15,3.34,-.62],.04,.04,GOLD,10);B.bar('gold',[0,3.57,-.62],[0,3.37,-.62],.03,.03,GOLD)},
  ladder(B){for(const s of[-1,1]){B.bar('wood',[s*.36,0,-.18],[s*.24,1.5,-.66],.035,.035,0x7a4a2c);B.bar('wood',[s*.36,0,-1.15],[s*.24,1.5,-.7],.03,.03,0x7a4a2c)}
    for(let k=1;k<=3;k++){const y=RUNG*k;B.add('lacq',rbox(.68-.05*k,.06,.17,.012,1),0,y-.03,-.2-.48*y/1.5,RED)}B.add('lacq',rbox(.54,.07,.16,.012,1),0,1.5,-.68,RED)},
  // the three parts the swing moves: the bell and its clapper about the lower beam, and one link of the rope about its middle
  chime(B){const out=[[.02,.05],[.14,.03],[.2,-.05],[.21,-.29],[.27,-.41],[.3,-.45]];B.add('gold',lathe(out,28),0,0,0,0x3a2c16);B.add('gold',lathe([...out].reverse(),28),0,0,0,0xf2b330);
    B.add('gold',new THREE.TorusGeometry(.3,.028,8,32),0,-.45,0,GOLD,PI/2)},
  clapper(B){B.bar('gold',[0,0,0],[0,-CLAPPER.len,0],.022,.022,GOLD);B.add('gold',sph(CLAPPER.r,16,12),0,-CLAPPER.len,0,GOLD)},
  link(B){const h=ROPE.len/2;B.bar('lacq',[0,h,0],[0,-h,0],ROPE.r,ROPE.r,DRED,8);for(const s of[-1,1])B.add('lacq',sph(ROPE.r,8,6),0,s*h,0,DRED)},
  solid:b=>{const at=(x,z)=>[b.x+x*b.c+z*b.s,b.z-x*b.s+z*b.c];return[cBox(...at(0,-.75),.38,.4,-2,9,b.r),...[-1,1].map(s=>cCirc(...at(s*1.05,-.62),.12,-2,9))]}}};
// A walker goes round a piece's boxes. A tent's roof stands over the walls' own footprint, so it adds none
for(const[type,K]of Object.entries(BK)){Object.assign(K,NetShared.COVER_KINDS[type]);
  K.solid??=b=>K.hit.flatMap(({b:s})=>s?[cBox(b.x+s[0]*b.c+s[2]*b.s,b.z-s[0]*b.s+s[2]*b.c,s[3],s[5],-2,9,b.r+(s[6]||0))]:[])}
