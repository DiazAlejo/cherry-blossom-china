'use strict';
/* ================= Off the Break: field ================= */
const TEAM=[{name:'Lantern Foxes',c:'#ff5a1f',hex:0xff5a1f,dart:0xff4a12,dir:1},{name:'Stone Herons',c:'#16a5b8',hex:0x16a5b8,dart:0x1f6dff,dir:-1}];
const fieldFrom=scene.children.length,NX=FX+2.2,NZ=FZ+2.2,NH=6.4,COND='"Avenir Next Condensed","DIN Condensed","Bahnschrift","Arial Narrow",Arial,sans-serif';
{ // turf with painted lines
  const W=2048,Q=1648,wx=50.6,wz=wx*Q/W,k=W/wx,[c,x]=cv(W,Q),X=v=>(v+wx/2)*k,Z=v=>(v+wz/2)*k;x.fillStyle='#7fae58';x.fillRect(0,0,W,Q);
  for(let i=0;i<10;i++){x.fillStyle=i%2?'#76a551':'#88b860';x.fillRect(X(-FX+i*FX/5),Z(-FZ),FX/5*k,FZ*2*k)}
  x.strokeStyle='#fff';x.lineWidth=.13*k;x.strokeRect(X(-FX),Z(-FZ),FX*2*k,FZ*2*k);x.setLineDash([.6*k,.35*k]);x.beginPath();x.moveTo(X(0),Z(-FZ));x.lineTo(X(0),Z(-3.2));x.moveTo(X(0),Z(3.2));x.lineTo(X(0),Z(FZ));x.stroke();x.setLineDash([]);
  x.beginPath();x.arc(X(0),Z(0),3.2*k,0,TAU);x.stroke();for(const s of[-1,1]){x.strokeStyle=s<0?TEAM[0].c:TEAM[1].c;x.lineWidth=.2*k;x.strokeRect(X(s<0?-FX+.12:FX-3.1),Z(-3),3*k,6*k);
    x.save();x.translate(X(s*13.6),Z(0));x.rotate(-s*PI/2);x.fillStyle='rgba(255,255,255,.85)';x.textAlign='center';x.textBaseline='middle';x.font=`800 ${2.1*k}px ${COND}`;x.fillText(s<0?'FOXES':'HERONS',0,0);x.restore()}
  x.fillStyle='rgba(255,255,255,.88)';for(let i=0;i<5;i++){x.save();x.translate(X(0),Z(0));x.rotate(i*TAU/5);x.scale(k,k);x.beginPath();x.moveTo(0,-.35);x.bezierCurveTo(-1.5,-1.2,-1.1,-2.7,-.18,-2.6);x.lineTo(0,-2.25);x.lineTo(.18,-2.6);x.bezierCurveTo(1.1,-2.7,1.5,-1.2,0,-.35);x.fill();x.restore()}
  for(const s of[-1,1]){x.save();x.translate(X(0),Z(s*(FZ+1.15)));if(s<0)x.rotate(PI);x.textAlign='center';x.textBaseline='middle';x.font=`800 ${1.15*k}px ${COND}`;x.fillText('O F F   T H E   B R E A K',0,0);x.restore()}
  const t=ctex(c,{flipY:false}),g=new THREE.PlaneGeometry(wx,wz).rotateX(-PI/2),uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));
  const m=new THREE.Mesh(g,Std({map:t,roughness:.9,normalMap:grassNor},'turf',s=>{s.uniforms.tG={value:grassTex};s.uniforms.tGn={value:grassNor};s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D tG,tGn,uNoise;').replace('#include <map_fragment>',`vec4 mc=texture2D(map,vMapUv);float tl=dot(texture2D(tG,vFogW.xz*.9).rgb,vec3(2.2)),wear=texture2D(uNoise,vFogW.xz*.05).r;diffuseColor.rgb=mc.rgb*(.36+.85*tl)*(.72+.5*wear);`).replace('#include <normal_fragment_maps>','vec2 tn=texture2D(tGn,vFogW.xz*.9).xy*2.-1.;normal=normalize(normal+(viewMatrix*vec4(tn.x*.6,0.,tn.y*.6,0.)).xyz*(1.-smoothstep(12.,40.,distance(vFogW,cameraPosition))));')}));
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
  const rope=(a,b,y)=>B.bar('paint',[a[0],y,a[1]],[b[0],y,b[1]],.022,.022,0x222a27,5);const K=[[-NX,-NZ],[NX,-NZ],[NX,NZ],[-NX,NZ]];K.forEach((a,i)=>rope(a,K[(i+1)%4],NH));K.forEach((a,i)=>{const b=K[(i+1)%4];if(i!==2)rope(a,b,.45)});rope([-NX,NZ],[-gw,NZ],.45);rope([gw,NZ],[NX,NZ],.45);rope([-gw,NZ],[gw,NZ],2.7);
  // painted cloth skirt keeps rolling darts in
  const skirt=(cx,cz,w,r)=>B.add('paint',box(w,.44,.05),cx,.22,cz,0x7c1f1a,0,r);skirt(0,-NZ,NX*2,0);skirt(-NX,0,NZ*2,PI/2);skirt(NX,0,NZ*2,PI/2);for(const s of[-1,1])skirt(s*(NX+gw)/2,NZ,NX-gw,0);
  netFrame=Object.keys(B.g).map(k=>B.geo(k));stash(B);
  cBox(0,-NZ,NX,.1);cBox(-NX,0,.1,NZ);cBox(NX,0,.1,NZ);for(const s of[-1,1])cBox(s*(NX+gw)/2,NZ,(NX-gw)/2,.1);
  gate=new THREE.Group();const p=mk(gw*2,2.7);p.position.y=1.35;const sk=new THREE.Mesh(box(gw*2,.44,.05),Std({color:0x7c1f1a}));sk.position.y=.22;gate.add(p,sk);gate.position.set(0,0,NZ);scene.add(gate);gate.solid=cBox(0,NZ,gw,.1);gate.visible=gate.solid.on=false;
  const[c2,q]=cv(1024,160);q.fillStyle='#fff6f2';q.fillRect(0,0,1024,160);q.fillStyle='#c8312b';q.fillRect(0,0,160,160);q.fillStyle='#fff';q.font='700 104px "Songti SC","SimSun",serif';q.textAlign='center';q.textBaseline='middle';q.fillText('花',80,84);q.fillStyle='#1d1418';q.font=`800 104px ${COND}`;q.textAlign='left';q.fillText('OFF THE BREAK',200,86);const sG=new THREE.PlaneGeometry(5.6,.875),sM=Std({map:ctex(c2),roughness:.8});
  const sg=(x,z,r)=>{const m=new THREE.Mesh(sG,sM);m.position.set(x,1.02,z);m.rotation.y=r;const back=new THREE.Mesh(m.geometry,m.material);back.rotation.y=PI;back.position.z=-.012;m.add(back);scene.add(m)};
  sg(-12,-NZ+.06,0);sg(12,-NZ+.06,0);sg(-12,NZ+.06,0);sg(12,NZ+.06,0);sg(-NX+.06,9,PI/2);sg(NX-.06,-9,-PI/2)}

/* cover: the park's own carved stone, glazed tile, lacquer, grained wood and porcelain. Darts test the simple shapes in each piece's `hit`, then stick to its mesh */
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
// blue and white ware: u runs round the jar, the canvas top is the neck
const porcTex=paintTex(1024,512,(x,w,h)=>{x.fillStyle='#eef2f4';x.fillRect(0,0,w,h);const B='#173f8f',M='#3f6fc2';x.strokeStyle=B;
  for(const[y,l]of[[34,9],[58,3],[h-92,3],[h-68,9]]){x.lineWidth=l;x.beginPath();x.moveTo(0,y);x.lineTo(w,y);x.stroke()}
  for(let i=0;i<16;i++){const X=(i+.5)*w/16;x.lineWidth=5;x.fillStyle=M;x.beginPath();x.moveTo(X-26,h-4);x.quadraticCurveTo(X-24,h-50,X,h-62);x.quadraticCurveTo(X+24,h-50,X+26,h-4);x.fill();x.stroke();x.beginPath();x.arc(X,46,8,0,TAU);x.stroke()}
  x.lineWidth=8;x.beginPath();for(let i=0;i<=128;i++){const X=i*w/128,y=245+sin(i/128*TAU*4)*92;x[i?'lineTo':'moveTo'](X,y)}x.stroke();
  for(let i=0;i<8;i++){const X=(i+.5)*w/8,up=i&1,y=245+(up?70:-70);bloom(x,X,y,up?52:66,M,B);for(let k=0;k<9;k++){const a=k*.7+i;x.fillStyle=k&1?B:M;x.beginPath();x.ellipse(X+cos(a)*(74+k*3),y+sin(a)*(62+k*2),17,7,a,0,TAU);x.fill()}}},{wrapS:THREE.RepeatWrapping});
const skinTex=paintTex(256,256,(x,w)=>{const c=w/2,g=x.createRadialGradient(c,c,10,c,c,c);g.addColorStop(0,'#efe0bd');g.addColorStop(1,'#c9ad7c');x.fillStyle=g;x.fillRect(0,0,w,w);
  for(const[r,l,s]of[[122,8,'#7d1a12'],[106,3,'#b4841f'],[62,3,'#7d1a12']]){x.strokeStyle=s;x.lineWidth=l;x.beginPath();x.arc(c,c,r,0,TAU);x.stroke()}bloom(x,c,c,52,'#a7281c','#d9a441');for(let i=0;i<10;i++)bloom(x,c+cos(i*TAU/10)*84,c+sin(i*TAU/10)*84,13,'#a7281c','#7d1a12')});
const sealTex=paintTex(256,256,(x,w)=>{x.fillStyle='#8c2a1b';x.fillRect(0,0,w,w);x.strokeStyle='#e8c983';x.lineWidth=8;x.strokeRect(14,14,w-28,w-28);x.lineWidth=3;x.strokeRect(28,28,w-56,w-56);x.fillStyle='#f0d596';x.textAlign='center';x.textBaseline='middle';x.font='700 156px "Songti SC","STSong","SimSun",serif';x.fillText('茶',w/2,w/2+6)});
const COVER_MAT={stone:MAT.stone,lacq:MAT.lacq,wood:MAT.wood,tile:MAT.tile,gold:MAT.gold,paint:MAT.paint,glow:MAT.glow,
  carve:Std({map:carveTex,normalMap:carveNor,roughness:.84,vertexColors:true},'carve'),
  glaze:Std({map:scaleTex,normalMap:scaleNor,roughness:.2,metalness:.12,vertexColors:true},'glaze'),
  porc:Std({map:porcTex,roughness:.12,vertexColors:true},'porc'),
  skin:Std({map:skinTex,roughness:.8,vertexColors:true},'skin'),
  seal:Std({map:sealTex,roughness:.45,vertexColors:true},'seal')};
const bunkers=[];
const uvs=(g,u,v=u)=>{const a=g.attributes.uv;for(let i=0;i<a.count;i++)a.setXY(i,a.getX(i)*u,a.getY(i)*v);return g};
const panel=(B,w,h,x,y,z,ry,c=0xc4bdb0)=>B.add('carve',rbox(w,h,.04,.008,1),x,y,z,c,0,ry);
const faces=(B,w,h,y,half,c)=>{for(let i=0;i<4;i++){const a=i*PI/2;panel(B,w,h,sin(a)*half,y,cos(a)*half,a,c)}};
const GLAZE=0x1c7f8c,JADE=0x2c7a5c,STONE=0xb9b2a6,PALE=0xd2ccc0,SLATE=0x7d776e,CANE=0x6f9a3a,BRONZE=0x8a6a34;
const norm3=(x,y,z)=>{const l=hypot(x,y,z)||1;return[x/l,y/l,z/l]};
// hit shapes: b box [x,y,z,hx,hy,hz,turn], l turned profile [[y,r],..] about the upright axis, d drum lying along x [r,halfLength,y]
function inShape(p,x,y,z){
  if(p.b){const[cx,cy,cz,hx,hy,hz,a=0]=p.b,c=cos(a),s=sin(a),u=(x-cx)*c-(z-cz)*s,w=(x-cx)*s+(z-cz)*c,v=y-cy,a0=hx-abs(u),a1=hy-abs(v),a2=hz-abs(w);if(a0<0||a1<0||a2<0)return null;
    if(a1<=a0&&a1<=a2)return[0,Math.sign(v)||1,0];const nx=a0<a2?Math.sign(u)||1:0,nz=a0<a2?0:Math.sign(w)||1;return[nx*c+nz*s,0,-nx*s+nz*c]}
  if(p.d){const[r,hl,cy]=p.d,v=y-cy;return abs(x)<hl&&v*v+z*z<r*r?(hl-abs(x)<r-hypot(v,z)?[Math.sign(x)||1,0,0]:norm3(0,v,z)):null}
  const L=p.l;if(y<L[0][0]||y>L.at(-1)[0])return null;let i=1;while(L[i][0]<y)i++;const[y0,r0]=L[i-1],[y1,r1]=L[i],r=mix(r0,r1,(y-y0)/(y1-y0||1)),d=hypot(x,z);
  return d<r?(L.at(-1)[0]-y<r-d?[0,1,0]:norm3(x,(r0-r1)/(y1-y0||1)*d,z)):null}
// one long dragon lies along a tape, tail to head in x. The wave is even, so both teams get the same shape
const DL=11.5,dragonZ=x=>.45*cos(x*PI/5.75);
const dragonFat=x=>x<-9.5?mix(.5,1,(x+DL)/(DL-9.5)):1;
// short straight pieces of the body: hit boxes and bot solids share them
const dragonRun=Array.from({length:23},(_,i)=>{const x0=-DL+i,x1=x0+1,z0=dragonZ(x0),z1=dragonZ(x1),x=x0+.5;return{x,z:(z0+z1)/2,half:hypot(1,z1-z0)/2,turn:atan2(z0-z1,1),k:dragonFat(x)}});
// h: top of the piece. rad: circle round it for dart and sight tests. off, side: where a bot takes cover behind it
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
  solid:b=>[...dragonRun.map(q=>cBox(b.x+q.x,b.z+q.z,q.half,.47*q.k,-2,9,q.turn)),cBox(b.x+DL+.7,b.z+dragonZ(DL),1.05,.52)]},
 crates:{cls:'crouch',h:1.62,rad:.95,off:1.05,side:1.05,
  build(B){const chest=(w,h,y,r)=>{B.T.makeRotationY(r).setPosition(0,y,0);const x=w/2;
      B.add('wood',uvs(rbox(w-.05,h-.04,w-.05,.012,1),1,h*1.6),0,h/2,0,0xd9a066);
      for(const s of[-1,1])for(const q of[-1,1]){B.add('wood',rbox(.085,h,.085,.012,1),s*(x-.043),h/2,q*(x-.043),0x8a5a38);for(const Y of[.05,h-.05])B.add('gold',rbox(.115,.1,.115,.012,1),s*(x-.043),Y,q*(x-.043),BRONZE)}
      for(const Y of[.045,h-.045])for(const s of[-1,1]){B.add('wood',rbox(w-.14,.075,.06,.01,1),0,Y,s*(x-.03),0x8a5a38);B.add('wood',rbox(.06,.075,w-.14,.01,1),s*(x-.03),Y,0,0x8a5a38)}
      const a=min(w,h)*.52;for(let i=0;i<4;i++){const t=i*PI/2,d=x-.02;B.add('seal',new THREE.PlaneGeometry(a,a),sin(t)*d,h/2,cos(t)*d,0xffffff,0,t);
        for(const s of[-1,1])for(const q of[-1,1])B.add('gold',sph(.013,6,4),sin(t)*(d+.01)+cos(t)*s*(x-.11),h/2+q*(h/2-.045),cos(t)*(d+.01)-sin(t)*s*(x-.11),GOLD)}
      B.T.identity()};
    chest(1.24,1,0,0);chest(.98,.62,1,0)},
  hit:[{b:[0,.5,0,.62,.5,.62]},{b:[0,1.31,0,.49,.31,.49]}],solid:b=>[cBoxW(b,.62,.62)]},
 jar:{cls:'crouch',h:1.57,rad:1,off:1.15,side:1.05,
  build(B){const wood=0x6a2a1a;B.T.makeScale(1.35,1,1.35);B.add('lacq',cyl(.47,.5,.18,32),0,.09,0,wood);B.add('lacq',new THREE.TorusGeometry(.45,.025,8,36),0,.18,0,GOLD,PI/2);
    const P=[[.33,.17],[.37,.22],[.44,.36],[.54,.6],[.585,.82],[.575,.94],[.52,1.08],[.4,1.18],[.31,1.23],[.3,1.29],[.34,1.31]],g=lathe(P,48),u=g.attributes.uv,p=g.attributes.position;for(let i=0;i<u.count;i++)u.setY(i,(p.getY(i)-.17)/1.14);B.add('porc',g);
    const lid=lathe([[.36,1.3],[.37,1.34],[.3,1.4],[.16,1.45],[.05,1.46],[0,1.46]],48),v=lid.attributes.uv;for(let i=0;i<v.count;i++)v.setY(i,.86+v.getY(i)*.13);B.add('porc',lid);
    B.add('gold',new THREE.TorusGeometry(.345,.016,6,40),0,1.31,0,GOLD,PI/2);B.add('gold',lathe([[.05,1.45],[.04,1.47],[.085,1.5],[.075,1.54],[.02,1.57],[0,1.57]],16),0,0,0,GOLD);B.T.identity()},
  hit:[{l:[[0,.67],[.19,.66]]},{l:[[.18,.47],[.36,.59],[.6,.73],[.82,.79],[.94,.775],[1.08,.7],[1.18,.54],[1.31,.45],[1.34,.5],[1.45,.21],[1.57,.09]]}],solid:b=>[cCircW(b,.78)]},
 drum:{cls:'crouch',h:1.5,rad:1,off:1.1,side:1,
  build(B){const L=1.1,y=.83,R=.67,g=uvs(lathe([[.56,-L/2],[.61,-.42],[.66,-.17],[.67,0],[.66,.17],[.61,.42],[.56,L/2]],48),6,1).rotateZ(PI/2);B.add('lacq',g,0,y,0,0xa91f15);
    for(const s of[-1,1]){B.add('skin',new THREE.CircleGeometry(.56,48),s*(L/2+.004),y,0,0xffffff,0,s*PI/2);B.add('gold',new THREE.TorusGeometry(.565,.032,8,48),s*(L/2),y,0,GOLD,0,PI/2);B.add('lacq',new THREE.TorusGeometry(.605,.022,8,48),s*(L/2-.085),y,0,DRED,0,PI/2);
      for(let i=0;i<28;i++){const a=i/28*TAU;B.add('gold',sph(.024,8,6),s*(L/2-.045),y+sin(a)*.585,cos(a)*.585,GOLD)}
      B.add('gold',new THREE.TorusGeometry(.085,.018,6,16),0,y,s*(R+.012),GOLD,0,0,0);B.add('gold',sph(.05,10,8),0,y+.085,s*(R-.005),GOLD);
      B.add('gold',sph(.085,12,8),0,.5,s*.6,GOLD)}
    B.add('wood',rbox(1.18,.5,1.08,.04,2),0,.25,0,0x5a2e1c);B.add('gold',rbox(1.22,.05,1.12,.012,1),0,.49,0,BRONZE);
    for(const s of[-1,1]){panel(B,.9,.3,0,.24,s*.545,s>0?0:PI,0x9a5c3a);panel(B,.8,.3,s*.595,.24,0,s*PI/2,0x9a5c3a)}},
  hit:[{d:[.67,.3,.83]},{d:[.6,.56,.83]},{b:[0,.25,0,.6,.25,.55]}],solid:b=>[cBoxW(b,.6,.67)]},
 pagoda:{cls:'tall',h:2.9,rad:1.35,off:1.2,side:1.15,
  build(B){B.add('stone',rbox(1.66,.12,1.66,.025,1),0,.06,0,SLATE);B.add('stone',rbox(1.46,.2,1.46,.02,1),0,.22,0,STONE);faces(B,1.26,.14,.22,.735);B.add('stone',rbox(1.56,.07,1.56,.02,1),0,.34,0,PALE);let y=.37;
    for(const[w,h]of[[1.3,.62],[1.14,.55],[.98,.48]]){B.add('lacq',box(w-.04,h,w-.04),0,y+h/2,0,RED);
      for(let i=0;i<4;i++){const a=i*PI/2,d=w/2-.012;B.add('glow',uvs(box(w*.46,h*.6,.02),1),sin(a)*d,y+h*.45,cos(a)*d,0xffffff,0,a);for(const s of[-1,1])B.add('lacq',box(.05,h*.66,.035),sin(a)*d+cos(a)*s*w*.255,y+h*.45,cos(a)*d-sin(a)*s*w*.255,DRED,0,a);
        B.add('lacq',cyl(.045,.045,h,10),sin(a+PI/4)*(w/2)*1.36,y+h/2,cos(a+PI/4)*(w/2)*1.36,DRED);B.add('gold',box(w*.56,.035,.04),sin(a)*d,y+h*.79,cos(a)*d,GOLD,0,a)}
      B.add('paint',box(w+.05,.07,w+.05),0,y+h-.035,0,GREEN);
      // the park's own roof, built four times life size and shrunk so its ridges and rafters stay fine
      const S=.25,o=w*1.5/S,n=w*.56/S;B.T.makeScale(S,S,S);roof(B,rect(o,o),rect(n,n),(y+h-.02)/S,.62,{lift:.55,plain:1,tint:0x4f9a78,eave:GOLD});B.T.identity();y+=h+.13}
    B.add('stone',rbox(.36,.12,.36,.02,1),0,y+.02,0,SLATE);B.add('gold',lathe([[.15,0],[.18,.04],[.07,.09],[.11,.15],[.05,.2],[.08,.25],[.025,.3],[.02,.42],[0,.43]],20),0,y+.06,0,GOLD)},
  hit:[{b:[0,.19,0,.78,.19,.78]},{b:[0,.69,0,.66,.31,.66]},{b:[0,1.07,0,.88,.09,.88]},{b:[0,1.4,0,.58,.28,.58]},{b:[0,1.75,0,.77,.09,.77]},{b:[0,2.04,0,.5,.24,.5]},{b:[0,2.36,0,.66,.09,.66]},{l:[[2.4,.2],[2.9,.04]]}],
  solid:b=>[cBoxW(b,.8,.8)]},
 bamboo:{cls:'tall',h:2.3,rad:1.15,off:.9,side:1.2,
  build(B){B.add('stone',rbox(.52,.3,2.02,.03,1),0,.15,0,STONE);for(const s of[-1,1]){panel(B,1.8,.2,s*.262,.15,0,s*PI/2);panel(B,.34,.2,0,.15,s*1.012,s>0?0:PI)}B.add('stone',rbox(.58,.07,2.08,.02,1),0,.33,0,SLATE);B.add('lacq',box(.07,1.8,1.86),0,1.26,0,0x39561f);
    for(const[row,x,n]of[[0,-.07,13],[1,.07,12]])for(let i=0;i<n;i++){const z=(i-(n-1)/2)*.145,h=2.3-((i*5+row*3)%4)*.06,c=(i+row)%3?CANE:0x88a846,H=h-.34;B.add('lacq',cyl(.068,.075,H,14),x,.34+H/2,z,c);
      for(let k=1;k<5;k++){const y=.34+k*.4+(i%3)*.04;if(y<h)B.add('lacq',new THREE.TorusGeometry(.072,.011,6,16),x,y,z,0xb9a758,PI/2)}B.add('wood',cyl(.05,.05,.012,12),x,h,z,0xe9d9a8)}
    for(const y of[.72,1.78]){for(const x of[-.16,.16])B.bar('lacq',[x,y,-.98],[x,y,.98],.034,.034,DRED,10);for(const s of[-1,1])for(const z of[-.92,-.46,0,.46,.92]){B.add('wood',new THREE.TorusGeometry(.043,.012,5,10),s*.16,y,z,0xcaa86a)}}
    for(let i=0;i<34;i++){const s=i&1?1:-1,z=((i*7)%15-7)*.128,y=1.1+((i*11)%17)*.062,a=((i*5)%9-4)*.22;B.add('paint',sph(.5,6,4),s*.155,y,z,i%3?0x4f7d2e:0x76a040,a,0,s*.5,[.035,.3,.09])}},
  hit:[{b:[0,.18,0,.29,.18,1.04]},{b:[0,1.27,0,.155,.91,.93]}],solid:b=>[cBoxW(b,.29,1.04)]},
 planter:{cls:'middle',h:1.3,rad:2.2,
  arms:[PI/4,-PI/4],
  build(B){for(const r of this.arms){const c=cos(r),s=-sin(r),at=(u,o)=>[c*u+sin(r)*o,s*u+cos(r)*o];
      B.add('stone',rbox(4.16,.14,1.08,.03,1),0,.07,0,SLATE,0,r);B.add('stone',rbox(3.96,.6,.9,.03,1),0,.44,0,STONE,0,r);B.add('stone',rbox(4.12,.08,1.06,.025,1),0,.76,0,PALE,0,r);
      B.add('tile',uvs(box(4.06,.07,1),6,1),0,.835,0,0x6fc4a2,0,r);for(const o of[-1,1]){const[a,b]=at(0,o*.5);B.add('lacq',cyl(.035,.035,4.08,10),a,.855,b,JADE,0,r,PI/2)}
      for(const e of[-1,1]){for(const o of[-1,1])for(const u of[.86,1.56]){const[x,z]=at(e*u,o*.456);panel(B,.62,.44,x,.44,z,r+(o<0?PI:0))}const[x,z]=at(e*1.99,0);panel(B,.72,.44,x,.44,z,r+e*PI/2);for(const o of[-1,1]){const[a,b]=at(e*1.97,o*.45);B.add('stone',rbox(.17,.74,.17,.03,1),a,.45,b,PALE,0,r);B.add('stone',sph(.095,12,8),a,.9,b,PALE)}}
      B.add('paint',rbox(3.86,.5,.68,.16,3),0,1.02,0,0x3f6129,0,r)}
    B.add('stone',rbox(1,.96,1,.05,1),0,.48,0,STONE,0,PI/4);for(let i=0;i<4;i++){const a=PI/4+i*PI/2;panel(B,.6,.6,sin(a)*.505,.48,cos(a)*.505,a)}B.add('gold',rbox(1.04,.06,1.04,.015,1),0,.98,0,BRONZE,0,PI/4)},
  // leaves over the hedge and blossom sprays over those; darts pass the loose cards and stick in the hedge under them
  dress(){const rand=rng(7),leaves=blank(),blooms=blank(),pink=new Col(0xff86ad);
    for(const r of this.arms){const c=cos(r),s=-sin(r),at=(u,y,w)=>new V3(c*u+sin(r)*w,y,s*u+cos(r)*w);
      // leaves over the hedge's top, sides and ends
      for(let i=0;i<300;i++){const u=rand()*3.9-1.95,f=rand(),e=f<.4,q=rand()*2-1,side=rand()<.5?-1:1,end=i%12===0,
          U=end?side*1.94:u,w=end?q*.3:e?q*.32:side*.35,y=end?.84+rand()*.42:e?1.28:.84+rand()*.42;
        card(leaves,at(U,y,w),.19*(.8+.4*rand()),at(end?U*.8:U,1,end||e?w:0),.7,rand)}
      for(let i=0;i<80;i++){const u=-1.85+rand()*3.7,w=(rand()-.5)*.55,p=new V3(c*u+sin(r)*w,1.28+rand()*.08,s*u+cos(r)*w);card(blooms,p,.13*(.8+.4*rand()),new V3(p.x,.6,p.z),.7,rand)}}
    for(let i=0;i<blooms.c.length;i+=3){blooms.c[i]*=pink.r;blooms.c[i+1]*=pink.g;blooms.c[i+2]*=pink.b}
    return[[toGeo(leaves),leafMat],[toGeo(blooms),blossomMat]]},
  hit:[PI/4,-PI/4].flatMap(r=>[{b:[0,.43,0,2.07,.43,.53,r]},{b:[0,1.02,0,1.93,.25,.34,r]}]),
  solid:b=>[cBoxW(b,2.07,.53,PI/4),cBoxW(b,2.07,.53,-PI/4)]},
 screen:{cls:'start',h:2.05,rad:1.6,
  build(B,team){
    // a flat middle leaf for the team's board, and a wing folded back at each end
    const leaf=(x,z,w,a,mid)=>{B.T.makeRotationY(a).setPosition(x,0,z);
      for(const s of[-1,1]){B.add('lacq',rbox(.11,1.93,.09,.015,1),0,1.03,s*(w/2-.045),0x3a100c);B.add('stone',rbox(.34,.16,.2,.04,1),0,.08,s*(w/2-.07),STONE);B.add('gold',sph(.055,10,8),0,2.02,s*(w/2-.045),GOLD)}
      B.add('stone',rbox(.1,.2,w-.04,.012,1),0,.1,0,SLATE);
      for(const y of[.2,.46,1.62,1.95])B.add('lacq',rbox(.1,.075,w-.1,.012,1),0,y,0,0x3a100c);B.add('wood',box(.05,.22,w-.16),0,.33,0,0x8a4a28);
      B.add('lacq',box(.05,1.12,w-.16),0,1.04,0,team);for(const s of[-1,1])for(const y of[.5,1.58])B.add('gold',box(.012,.018,w-.18),s*.03,y,0,GOLD);
      if(mid){B.add('lacq',box(.02,.28,w-.16),0,1.785,0,0x5d1510);for(const s of[-1,1])for(let i=0;i<11;i++)B.add('wood',box(.025,.27,.03),s*.022,1.785,-w/2+.17+i*(w-.34)/10,0xa66a40)}
      else{B.add('carve',box(.07,.27,w-.18),0,1.785,0,0xa66a40);for(const s of[-1,1])B.add('gold',new THREE.TorusGeometry(.085,.012,6,24),s*.032,1.04,0,GOLD,0,PI/2)}
      B.T.identity()};
    leaf(0,0,2.38,0,true);for(const s of[-1,1])leaf(0,s*1.31,.32,s*.55,false)},
  hit:[{b:[0,1,0,.06,1,1.45]},...[-1.31,-1.12,1.12,1.31].map(z=>({b:[0,.08,z,.17,.08,.1]}))],solid:b=>[cBoxW(b,.2,1.45)]}};
const cCircW=(b,r)=>cCirc(b.x,b.z,r,-2,9),cBoxW=(b,hx,hz,r=0)=>cBox(b.x,b.z,hx,hz,-2,9,b.r+r);
const kinds=new Map();  // same piece and colour: one geometry, drawn once per material
function coverGeo(B){const keys=Object.keys(B.g),parts=keys.map(k=>B.geo(k)),G=new THREE.BufferGeometry();let nv=0,ni=0;for(const g of parts){nv+=g.attributes.position.count;ni+=g.index.count}
  for(const[a,n]of[['position',3],['normal',3],['uv',2],['color',3]]){const out=new Float32Array(nv*n);let v=0;for(const g of parts){out.set(g.attributes[a].array,v);v+=g.attributes[a].array.length}G.setAttribute(a,new THREE.BufferAttribute(out,n))}
  const I=new Uint32Array(ni);let v=0,q=0;parts.forEach((g,m)=>{const x=g.index.array;for(let i=0;i<x.length;i++)I[q+i]=x[i]+v;G.addGroup(q,x.length,m);q+=x.length;v+=g.attributes.position.count});G.setIndex(new THREE.BufferAttribute(I,1));
  return[G,keys.map(k=>COVER_MAT[k])]}
function bunker(type,x,z,r,team){const key=[type,team].join(),P=BK[type];let K=kinds.get(key);if(!K){const B=new Build();P.build(B,team);const[geo,mats]=coverGeo(B);kinds.set(key,K={geo,mats,dress:P.dress?.(),n:0,list:[]})}
  const m=new THREE.Object3D();m.position.set(x,0,z);m.rotation.y=r;m.updateMatrixWorld(true);
  const o={type,cls:P.cls,x,z,r,m,kind:K,h:P.h,rad:P.rad,inside:(x,y,z)=>{if(P.span&&(abs(x)>P.span[0]||abs(z)>P.span[1]))return null;for(const p of P.hit){const n=inShape(p,x,y,z);if(n)return n}return null},c:cos(r),s:sin(r)};K.list.push(o);K.n++;bunkers.push(o);o.solids=P.solid(o);return o}
bunker('planter',0,0,0);bunker('dragon',0,-12,0);bunker('crates',0,-13.25,0);
// the two halves mirror each other: a half turn stands in for the mirror
for(const s of[-1,1]){const turn=s>0?PI:0;
  [[3.4,12.8],[8,11.8],[13,13]].forEach(([x,z])=>bunker('drum',s*x,z,turn));
  [[15.5,-5],[5.5,5],[17,11]].forEach(([x,z])=>bunker('crates',s*x,z,turn));
  [[5.8,-6.2],[11.5,5.2],[17,-9]].forEach(([x,z])=>bunker('jar',s*x,z,turn));
  bunker('pagoda',s*9,-.7,turn);bunker('bamboo',s*15,3,turn);
  bunker('screen',s*(FX-.35),0,turn,s<0?TEAM[0].hex:TEAM[1].hex)}
for(const K of kinds.values())for(const[geo,mat]of[[K.geo,K.mats],...(K.dress??[])]){const I=new THREE.InstancedMesh(geo,mat,K.n);K.list.forEach((b,i)=>I.setMatrixAt(i,b.m.matrixWorld));I.castShadow=I.receiveShadow=true;scene.add(I)}
{for(const s of[-1,1]){const t=plaqueTex2(s<0?0:1),m=new THREE.Mesh(new THREE.PlaneGeometry(2.1,1.05),Std({map:t,roughness:.4}));m.position.set(s*(FX-.35-.036),1.04,0);m.rotation.y=-s*PI/2;scene.add(m)}}
function plaqueTex2(i){const[c,x]=cv(1024,512);x.fillStyle=TEAM[i].c;x.fillRect(0,0,1024,512);x.strokeStyle='#e8c983';x.lineWidth=14;x.strokeRect(20,20,984,472);x.lineWidth=5;x.strokeRect(42,42,940,428);x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';x.font=`800 200px ${COND}`;x.fillText(i?'HERONS':'FOXES',512,200);x.font=`700 96px ${COND}`;x.fillText('START STATION',512,380);return ctex(c)}
// centre flag
const flag={g:new THREE.Group(),state:'centre',by:null,home(){this.state='centre';this.by=null;this.g.position.set(0,2.7,0);this.g.rotation.set(0,0,0)}};
{const B=new Build();B.bar('paint',[0,0,0],[0,3.1,0],.035,.028,0xf4efe6,10);B.add('gold',sph(.06,10,8),0,3.13,0,GOLD);stash(B);const[c,x]=cv(256,160);x.fillStyle='#fff6f2';x.fillRect(0,0,256,160);x.fillStyle='#e6278c';for(let i=0;i<5;i++){x.save();x.translate(128,80);x.rotate(i*TAU/5);x.beginPath();x.moveTo(0,-8);x.bezierCurveTo(-38,-30,-28,-66,-5,-63);x.lineTo(0,-53);x.lineTo(5,-63);x.bezierCurveTo(28,-66,38,-30,0,-8);x.fill();x.restore()}
  flag.cloth=new THREE.Mesh(new THREE.PlaneGeometry(1.05,.66,14,6).translate(.525,0,0),Std({map:ctex(c),roughness:.8,side:THREE.DoubleSide}));flag.cloth.castShadow=true;flag.g.add(flag.cloth);flag.g.position.set(0,2.7,0);scene.add(flag.g)}
const FIELD=scene.children.slice(fieldFrom);
function flagWave(t){const p=flag.cloth.geometry.attributes.position,w=min(1,.35+mood.wind.length()*.3);for(let j=0;j<=6;j++)for(let i=0;i<=14;i++){const u=i/14,k=j*15+i;p.setZ(k,sin(u*7-t*7+j*.25)*.13*u*w);p.setY(k,.33-j*.11-(1-w)*.5*u*u-u*.04)}p.needsUpdate=true;flag.cloth.geometry.computeVertexNormals()}
