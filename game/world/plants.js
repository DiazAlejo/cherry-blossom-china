'use strict';
/* ---------- plants ---------- */
function tube(P,rad,sides,out){ // appends a tapered tube along points P
  const b=out.p.length/3;let t=new V3(),n=new V3(1,0,0),bi=new V3();P.forEach((p,i)=>{t.copy(P[min(i+1,P.length-1)]).sub(P[max(i-1,0)]).normalize();n.addScaledVector(t,-n.dot(t)).normalize();bi.crossVectors(t,n);
    for(let s=0;s<=sides;s++){const a=s/sides*TAU,c=cos(a),q=sin(a),r=rad[i];out.p.push(p.x+(n.x*c+bi.x*q)*r,p.y+(n.y*c+bi.y*q)*r,p.z+(n.z*c+bi.z*q)*r);out.n.push(n.x*c+bi.x*q,n.y*c+bi.y*q,n.z*c+bi.z*q);out.u.push(s/sides*2,p.y*.8)}
    if(i)for(let s=0;s<sides;s++){const a=b+(i-1)*(sides+1)+s,c=a+sides+1;out.i.push(a,a+1,c,a+1,c+1,c)}})}
function card(o,p,size,ctr,ext,rand=R){ // leaf or blossom cluster; its normal points out of the crown so the crown shades as one volume
  const q=new Q4().setFromEuler(new Euler(rand()*TAU,rand()*TAU,rand()*TAU)),ax=new V3(1,0,0).applyQuaternion(q),ay=new V3(0,1,0).applyQuaternion(q),nn=p.clone().sub(ctr),rad=clamp(nn.length()/ext);nn.normalize();nn.y+=.35;
  nn.add(new V3(rand()-.5,rand()-.5,rand()-.5).multiplyScalar(.7)).normalize();const b=o.p.length/3,cx=rand()<.5?0:.5,cy=rand()<.5?0:.5,ao=mix(.62,1.05,rad*rad*.75+.25*clamp((p.y-ctr.y)/ext+.5))*(.93+.14*rand());
  for(const[i,j]of[[-1,-1],[1,-1],[1,1],[-1,1]]){o.p.push(p.x+(ax.x*i+ay.x*j)*size,p.y+(ax.y*i+ay.y*j)*size,p.z+(ax.z*i+ay.z*j)*size);o.n.push(nn.x,nn.y,nn.z);o.u.push(cx+(i+1)*.25,cy+(j+1)*.25);o.c.push(ao,ao,ao)}
  o.i.push(b,b+1,b+2,b,b+2,b+3)}
function growTree(seed,o){const save=R;R=rng(seed);const hi=blank(),lo=blank(),fa=blank(),tips=[];hi.c=lo.c=fa.c=null;
  const dirs=(d,a,z)=>{const x=new V3().crossVectors(d,abs(d.y)<.9?UP:new V3(1,0,0)).normalize();return d.clone().applyAxisAngle(x,a).applyAxisAngle(d,z).normalize()};
  function rec(p,d,len,rad,dep){const n=dep<2?5:3,P=[p.clone()],Rr=[rad*(dep?1:1.75)],end=rad*.66;let c=p.clone(),dd=d.clone();const bend=new V3(rr(-1,1),rr(-.3,.5),rr(-1,1)).multiplyScalar(dep?.2:.13);
    for(let i=1;i<=n;i++){dd.add(bend).add(new V3(rr(-1,1),rr(-.6,.8),rr(-1,1)).multiplyScalar(.13));if(dep>1)dd.y-=o.droop*.12*(dep-1);if(dep&&c.y<2.3)dd.y=max(dd.y,.16);dd.normalize();c=c.clone().addScaledVector(dd,len/n);P.push(c);Rr.push(mix(rad,end,i/n)*(dep===0&&i===1?1.12:1));if(dep>=o.leafFrom)tips.push(c.clone())}
    if(dep<4)tube(P,Rr,[9,7,5,4][dep],hi);if(dep<3)tube(dep<2?P:[P[0],P.at(-1)],dep<2?Rr:[Rr[0],Rr.at(-1)],dep?3:5,lo);if(dep<2)tube([P[0],P.at(-1)],[Rr[0],Rr.at(-1)],3,fa);
    if(dep>=o.depth)return;const k=o.kids[dep]+(R()<.3?1:0),z0=R()*TAU;for(let i=0;i<k;i++)rec(c,dirs(dd,rr(o.sp[0],o.sp[1])*(dep?1:1),z0+i*TAU/k+rr(-.4,.4)),len*rr(.68,.92)*(dep?1:o.first),end*rr(.68,.86),dep+1)}
  rec(new V3(0,-.25,0),new V3(rr(-.14,.14),1,rr(-.14,.14)).normalize(),o.trunk,o.rad,0);
  const ctr=new V3(),ext0=new V3();tips.forEach(t=>ctr.add(t));ctr.divideScalar(tips.length);let ext=0;tips.forEach(t=>ext=max(ext,t.distanceTo(ctr)));ctr.y-=.4;
  const a=blank(),b=blank(),d=blank();for(let i=0;i<o.cards;i++){const t=tips[floor(R()*tips.length)].clone().add(new V3(rr(-1,1),rr(-.8,.8),rr(-1,1)).multiplyScalar(o.fuzz));t.y=max(t.y,1.9+R()*.5);card(a,t,o.size*rr(.75,1.25),ctr,ext)}
  for(let i=0;i<o.cards*.24;i++){const t=tips[floor(R()*tips.length)].clone().add(new V3(rr(-1,1),rr(-.8,.8),rr(-1,1)).multiplyScalar(o.fuzz));t.y=max(t.y,2.1+R()*.5);card(b,t,o.size*rr(1.5,2.1),ctr,ext)}
  for(let i=0;i<o.cards*.1;i++){const t=tips[floor(R()*tips.length)].clone().add(new V3(rr(-1,1),rr(-.8,.8),rr(-1,1)).multiplyScalar(o.fuzz));t.y=max(t.y,2.3+R()*.5);card(d,t,o.size*rr(2.3,3.1),ctr,ext)}
  // the denser far crowns Medium and High draw; grown last, from the tree's own numbers, so the others keep their shape
  const b2=blank(),d2=blank();for(let i=0;i<o.cards*.42;i++){const t=tips[floor(R()*tips.length)].clone().add(new V3(rr(-1,1),rr(-.8,.8),rr(-1,1)).multiplyScalar(o.fuzz));t.y=max(t.y,2.1+R()*.5);card(b2,t,o.size*rr(1.15,1.65),ctr,ext)}
  for(let i=0;i<o.cards*.2;i++){const t=tips[floor(R()*tips.length)].clone().add(new V3(rr(-1,1),rr(-.8,.8),rr(-1,1)).multiplyScalar(o.fuzz));t.y=max(t.y,2.3+R()*.5);card(d2,t,o.size*rr(1.65,2.3),ctr,ext)}
  R=save;return{loL2:toGeo(b2),faL2:toGeo(d2),hiT:toGeo(hi),loT:toGeo(lo),faT:toGeo(fa),hiL:toGeo(a),loL:toGeo(b),faL:toGeo(d),rad:o.rad}}
const barkMat=Std({color:0x59443c,roughness:.95},'bark',s=>{s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D uNoise;')
  .replace('#include <map_fragment>','float bk=texture2D(uNoise,vec2(vFogW.x+vFogW.z,vFogW.y*3.4)*.55).a,b2=texture2D(uNoise,vec2(vFogW.x-vFogW.z,vFogW.y)*.9).r;diffuseColor.rgb*=.45+.9*bk;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.23,.14),smoothstep(.55,.75,b2)*.5);')});
const SWAY=`{float ph=dot(vec2(instanceMatrix[3][0],instanceMatrix[3][2]),vec2(.13,.17));vec3 sw=vec3(sin(uTime*1.1+ph+position.y*.4),sin(uTime*1.9+position.x*1.3+ph)*.35,cos(uTime*.9+ph+position.x*.6));
 float k=clamp((position.y-1.)*.022,0.,.2)*(.35+length(uWind)*.22);transformed+=(sw+vec3(uWind.x,0.,uWind.z)*.25)*k;transformed+=vec3(sin(uTime*4.+position.y*9.+position.x*7.),cos(uTime*4.6+position.z*8.),0.)*.006*length(uWind);}`;
// sun through a leaf, a blade or a petal, strongest with the sun ahead of the eye. k: how much the leaf lets by
const THRU=k=>`{vec3 L=normalize((viewMatrix*vec4(uSunDir,0.)).xyz);float bl=pow(max(dot(normalize(-vViewPosition),L),0.),3.)*.9+.22;outgoingLight+=diffuseColor.rgb*uSunCol*bl*${k};}`;
function foliage(tex,trans,key){return Lam({map:tex,side:THREE.DoubleSide,vertexColors:true,alphaTest:.42,alphaToCoverage:true},'fol'+key,s=>{
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime;uniform vec3 uWind;').replace('#include <begin_vertex>','#include <begin_vertex>\n#ifdef USE_INSTANCING\n'+SWAY+'\n#endif');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',AMBU+'uniform vec3 uSunCol;')
  .replace('#include <map_fragment>',`vec4 tc=texture2D(map,vMapUv);vec2 ts=fwidth(vMapUv)*vec2(textureSize(map,0));tc.a*=1.+clamp(log2(max(ts.x,ts.y)),0.,5.)*.34;diffuseColor*=tc;`)
  .replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
  .replace('#include <opaque_fragment>',`${THRU(trans)}${AMB}
  #include <opaque_fragment>`)})}
const blossomMat=foliage(blossomTex,'.17','b'),leafMat=foliage(leafTex,'.12','l');
const CH={depth:4,kids:[4,2,2,2],sp:[.38,.88],trunk:1.75,rad:.23,droop:.32,leafFrom:2,cards:640,size:.4,fuzz:.42,first:1.05};
const TV=[0,1,2,3,4].map(i=>growTree(900+i*7,{...CH,trunk:1.5+.18*i,droop:.12+.13*i}));
const LV=[0,1].map(i=>growTree(500+i*3,{...CH,trunk:2.3,sp:[.25,.7],droop:0,cards:560,size:.42}));
const VAR=[...TV.map(g=>({...g,m:blossomMat})),...LV.map(g=>({...g,m:leafMat}))];
const trees=VAR.map(()=>[]),farTrees=VAR.map(()=>[]);
const PINKS=[0xffffff,0xfff1f3,0xffe0e8,0xffcfdc,0xffbccf,0xffa9c3].map(c=>new Col(c)),GREENS=[0xffffff,0xdfeec0,0xc6dca6].map(c=>new Col(c));
function plant(x,z,s,v,near=true){const y=groundY2(x,z),m=new M4().compose(new V3(x,y,z),new Q4().setFromAxisAngle(UP,R()*TAU),new V3(s,s*rr(.92,1.1),s));
  const c=v<TV.length?PINKS[floor(pow(fbm(x*.03+2,z*.03+5,2)*1.0,1)*4+R()*2)%6]:pick(GREENS);(near?trees:farTrees)[v].push({x,z,m,c});if(near)cCirc(x,z,.24*s+.1,-20,20)}
const groundY2=(x,z)=>x>GX&&x<GX+GS&&abs(z)<GS/2?groundY(x,z):H(x,z);
const taken=[];const roomy=(x,z,d)=>{for(const t of taken)if((t[0]-x)**2+(t[1]-z)**2<d*d)return false;return true};
{ // rows along the paths first, so their crowns meet overhead; then the woods between
  for(const P of PATHS.slice(0,9)){const L=P.pts;for(let i=4;i<L.length-3;i+=6)for(const sd of[-1,1]){const a=L[i],b=L[min(i+1,L.length-1)],dx=b.x-a.x,dz=b.z-a.z,l=hypot(dx,dz)||1,o=P.w/2+2.3+rr(0,.8),x=a.x-dz/l*o*sd+rr(-.7,.7),z=a.z+dx/l*o*sd+rr(-.7,.7);
      if(noTree(x,z)||groundY(x,z)<WY+.9||!roomy(x,z,4.6)||z>98)continue;if(x>43&&abs(z)<34&&R()<.62)continue;taken.push([x,z]);plant(x,z,rr(.95,1.3),floor(R()*TV.length))}}
  for(let gx=-112;gx<74;gx+=4.9)for(let gz=-112;gz<112;gz+=4.9){const x=gx+rr(0,4.2),z=gz+rr(0,4.2);if(noTree(x,z)||groundY(x,z)<WY+1||!roomy(x,z,4.2)||hypot(x-HILL.x,z-HILL.z)<9||groundY(x,z)>.9&&hypot(x-HILL.x,z-HILL.z)<42&&(x-HILL.x)*.97+(z-HILL.z)*.24>.45*hypot(x-HILL.x,z-HILL.z)||(x>44&&abs(z)<40&&R()<.6)||!inBounds(x*1.0,z*.99)&&R()<.2)continue;
    taken.push([x,z]);plant(x,z,rr(.85,1.4),R()<.84?floor(R()*TV.length):TV.length+floor(R()*2))}
  for(let i=0;i<26;i++){const a=R()*TAU,r=rr(12.5,18),x=ISLE.x+cos(a)*r,z=ISLE.z+sin(a)*r;if(noTree(x,z)||abs(z-ISLE.z)<4&&x<ISLE.x||x>106&&x<118&&z>-6||!roomy(x,z,4.2))continue;taken.push([x,z]);plant(x,z,rr(.8,1.1),floor(R()*TV.length))}
  for(const[p,q,r]of ISLETS)for(let i=0;i<13;i++){const a=R()*TAU,d=rr(5,r-2);plant(p+cos(a)*d,q+sin(a)*d,rr(.8,1.2),floor(R()*TV.length),false)}
  for(let i=0,n=0;n<1150&&i<9000;i++){const a=R()*TAU,r=112+pow(R(),1.3)*250,x=cos(a)*r,z=sin(a)*r;if(inBounds(x,z)&&x<60||x>shoreX(z)-3&&r<470||(x>20&&r>300))continue;n++;plant(x,z,rr(1.1,1.9)*(1+r/600),R()<.72?floor(R()*TV.length):TV.length+floor(R()*2),false)}
}
const shrubs=[],instMesh=(geo,mat,n)=>{const m=new THREE.InstancedMesh(geo,mat,max(1,n));m.frustumCulled=false;m.count=0;return m};
const forest=VAR.map((g,i)=>{const L=trees[i],F=farTrees[i],mk=(geo,mat,n,col)=>{const m=instMesh(geo,mat,n);if(col)m.setColorAt(0,PINKS[0]);scene.add(m);return m},n=L.length;
  const o={g,L,F,hT:mk(g.hiT,barkMat,n),hL:mk(g.hiL,g.m,n,1),lT:mk(g.loT,barkMat,n),lL:mk(g.loL,g.m,n,1),fT:mk(g.faT,barkMat,F.length),fL:mk(g.faL,g.m,F.length,1),
    // drawn into the shadow map only, so they stay out of the scene
    s:[instMesh(g.hiT,barkMat,n),instMesh(g.hiL,g.m,n),instMesh(g.loT,barkMat,n),instMesh(g.loL,g.m,n)]};
  for(const m of[o.hT,o.hL,o.lT,o.lL])m.receiveShadow=true;for(const m of o.s)m.castShadow=true;return o});
const sent=(m,n)=>{m.count=n;m.instanceMatrix.clearUpdateRanges();if(n){m.instanceMatrix.addUpdateRange(0,n*16);m.instanceMatrix.needsUpdate=true}if(m.instanceColor&&n){m.instanceColor.clearUpdateRanges();m.instanceColor.addUpdateRange(0,n*3);m.instanceColor.needsUpdate=true}};
const lodAt=new V3(1e9,0,0),lodDir=new V3(),_ld=new V3();let lodFov=0;const lodHooks=[],LODPAD=.14;
function updateLOD(p,near=GFX.near){const moved=lodAt.distanceToSquared(p)>4;cam.getWorldDirection(_ld);if(!moved&&_ld.dot(lodDir)>cos(LODPAD-.02)&&lodFov===cam.fov*cam.aspect)return;
  lodDir.copy(_ld);lodFov=cam.fov*cam.aspect;
  // nearest crowns first: the depth test then rejects most of the leaves behind them
  if(moved){lodAt.copy(p);for(const h of lodHooks)h(p);for(const f of forest)for(const L of[f.L,f.F]){for(const t of L)t.d=(t.x-p.x)**2+(t.z-p.z)**2;L.sort((s,t)=>s.d-t.d)}}
  // skip trees outside a flat wedge of view, LODPAD wider than the view so a small turn needs no new upload. The lake mirror only flips height, so one wedge serves both
  const l=hypot(_ld.x,_ld.z)||1,fx=_ld.x/l,fz=_ld.z/l,h=Math.atan(Math.tan(cam.fov*PI/360)*cam.aspect)+.06+LODPAD,ch=cos(h),sh=sin(h),all=abs(_ld.y)>.3||h>1.4,seen=(t,m)=>{const x=t.x-p.x,z=t.z-p.z;return all||abs(x*fz-z*fx)*ch-(x*fx+z*fz)*sh<m};
  for(const f of forest){let a=0,b=0,c=0;for(const t of f.L)if(seen(t,9)){if(t.d<near*near){f.hT.setMatrixAt(a,t.m);f.hL.setMatrixAt(a,t.m);f.hL.setColorAt(a++,t.c)}else{f.lT.setMatrixAt(b,t.m);f.lL.setMatrixAt(b,t.m);f.lL.setColorAt(b++,t.c)}}
    for(const t of f.F)if(seen(t,16)){f.fT.setMatrixAt(c,t.m);f.fL.setMatrixAt(c,t.m);f.fL.setColorAt(c++,t.c)}
    sent(f.hT,a);sent(f.hL,a);sent(f.lT,b);sent(f.lL,b);sent(f.fT,c);sent(f.fL,c)}
  for(const o of shrubs){let a=0,b=0;for(const t of o.L)if(seen(t,3)){const h=(t.x-p.x)**2+(t.z-p.z)**2<900?o.near:o.far,k=h===o.near?a++:b++;h.setMatrixAt(k,t.m);h.setColorAt(k,t.c)}sent(o.near,a);sent(o.far,b)}}
// every tree whose shadow can fall inside the baked square, whether or not it is in view
function shadowTrees(x,z,E,near=30){for(const f of forest){let a=0,b=0;const[hT,hL,lT,lL]=f.s;for(const t of f.L){const d=hypot(t.x-x,t.z-z);if(d>E*1.42+12)continue;if(d<near){hT.setMatrixAt(a,t.m);hL.setMatrixAt(a++,t.m)}else{lT.setMatrixAt(b,t.m);lL.setMatrixAt(b++,t.m)}}sent(hT,a);sent(hL,a);sent(lT,b);sent(lL,b)}
  for(const o of shrubs){let n=0;for(const t of o.L)if(hypot(t.x-x,t.z-z)<E*1.42)o.s.setMatrixAt(n++,t.m);sent(o.s,n)}}
// bushes: hedge along the park edge, azaleas by the paths
{const B=blank(),A=blank(),c0=new V3(0,.1,0);for(let i=0;i<54;i++){const a=R()*TAU,e=R()*1.3,r=.62;const p=new V3(cos(a)*cos(e)*r,.12+sin(e)*r*.95,sin(a)*cos(e)*r);card(B,p,.3,c0,.7);card(A,p,.26,c0,.7)}
  const thin=(g,k)=>{const q=new THREE.BufferGeometry();q.attributes={...g.attributes};const P=g.attributes.position.array.slice();for(let i=0;i<P.length;i+=12)for(let a=0;a<3;a++){const m=(P[i+a]+P[i+3+a]+P[i+6+a]+P[i+9+a])/4;for(let v=0;v<4;v++)P[i+v*3+a]=m+(P[i+v*3+a]-m)*1.75}q.setAttribute('position',new THREE.BufferAttribute(P,3));q.setIndex([...g.index.array].filter((_,i)=>floor(i/6)%k===0));return q};
  const gB=toGeo(B),gA=toGeo(A),L=[],F=[];
  for(let a=0;a<TAU;a+=.0125){const x=-8+cos(a)*101.2,z=sin(a)*111.2;if(x>42)continue;L.push([x+rr(-.5,.5),z+rr(-.5,.5),rr(1.5,2.3)])}
  for(const sz of[-1,1])for(let x=40;x<shoreX(sz*97)+1;x+=1.2)L.push([x,sz*97.2+rr(-.4,.4),rr(1.4,2)]);
  for(const P of PATHS)P.pts.forEach((q,i)=>{if(i%3)return;const b=P.pts[min(i+1,P.pts.length-1)],l=hypot(b.x-q.x,b.z-q.z)||1,sd=R()<.5?-1:1,o=P.w/2+1.1,x=q.x-(b.z-q.z)/l*o*sd,z=q.z+(b.x-q.x)/l*o*sd;if(R()<.5||pathAt(x,z)>.1||groundY(x,z)<WY+.7||fieldDist(x,z)<4||!roomy(x,z,1.1))return;(R()<.62?F:L).push([x,z,rr(.6,1.05)]);cCirc(x,z,.5,-20,groundY(x,z)+1)});
  for(const[g,m,A,pal]of[[gB,leafMat,L,GREENS],[gA,blossomMat,F,[0xff7fa8,0xff9fbf,0xffc4d6,0xff6d92].map(c=>new Col(c))]]){const n=A.length,o={L:A.map(([x,z,s])=>({x,z,m:new M4().compose(new V3(x,groundY2(x,z)-.08,z),new Q4().setFromAxisAngle(UP,R()*TAU),new V3(s,s*rr(.8,1),s)),c:pick(pal)})),near:instMesh(g,m,n),far:instMesh(thin(g,4),m,n),s:instMesh(g,m,n)};for(const I of[o.near,o.far]){I.setColorAt(0,PINKS[0]);I.receiveShadow=true;scene.add(I)}o.s.castShadow=true;shrubs.push(o)}}
// rocks along the shore, solid
const rockGeo=(()=>{const g=new THREE.IcosahedronGeometry(1,3),p=g.attributes.position;for(let i=0;i<p.count;i++){_v.fromBufferAttribute(p,i);const n=.62+.55*fbm(_v.x*1.7+_v.y+9,_v.z*1.7-_v.y+4,3)+.18*vn(_v.x*4+20,_v.y*4+_v.z*3+20);p.setXYZ(i,_v.x*n,_v.y*n*.8,_v.z*n)}g.computeVertexNormals();
  // icosahedron vertices are unshared; average them by position so the rock reads weathered, not faceted
  const mp={},n=g.attributes.normal;for(let i=0;i<p.count;i++){const k=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(3)).join();(mp[k]??=new V3()).add(_v.fromBufferAttribute(n,i));mp[k].i??=[];mp[k].i.push(i)}for(const k in mp){const v=mp[k].clone().normalize();mp[k].i.forEach(i=>n.setXYZ(i,v.x,v.y,v.z))}return g})();
const STONEN=`float rn=texture2D(uNoise,(vFogW.xz+vFogW.y*.7)*.35).r,rf=texture2D(uNoise,(vFogW.zx*1.1+vFogW.y)*1.3).a;diffuseColor.rgb*=.55+.6*rn+.35*rf;`;
// Wear: where feet, hands and rain have rubbed a surface it shines, and elsewhere it stays dull. The noise is the one the colour already read
const WORN='roughnessFactor*mix(1.25+.3*(rf-.5),.5,smoothstep(.36,.66,rn))';
const rockMat=Std({color:0x8d8780,roughness:.9},'rock',s=>{s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D uNoise;').replace('#include <map_fragment>',STONEN+'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.17,.07),smoothstep(.5,.66,rn)*.55);').replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\n roughnessFactor=clamp(${WORN},.05,1.);`)});
{const L=[];for(let z=-98;z<98;z+=2.1){const x=shoreX(z)+rr(1.2,3.6);if(abs(z+20)<4.5||abs(z-60)<8||abs(z+52)<7||R()<.3)continue;L.push([x,z,rr(.4,1.15)])}
  for(let a=0;a<TAU;a+=.13){const r=rr(20.5,22.5),x=ISLE.x+cos(a)*r,z=ISLE.z+sin(a)*r;if(x<ISLE.x-14&&abs(z-ISLE.z)<4.5||abs(x-112)<4&&z>0)continue;L.push([x,z,rr(.5,1.3)])}
  const I=new THREE.InstancedMesh(rockGeo,rockMat,L.length);L.forEach(([x,z,s],i)=>{I.setMatrixAt(i,new M4().compose(new V3(x,groundY(x,z)+.12*s,z),new Q4().setFromEuler(new Euler(rr(-.3,.3),R()*TAU,rr(-.3,.3))),new V3(s*rr(.8,1.3),s,s)));cCirc(x,z,s*.85,-9,groundY(x,z)+s)});I.castShadow=I.receiveShadow=true;scene.add(I)}
// grass and ground petals follow the viewer in square cells. A whole cell wraps to the far side at once, so cells out of view or past the fade are never drawn
const MOVE='vec2 mo=modelMatrix[3].xz;';
function wrapCells(count,n,size,geos,mat,far,field=1e9){const per=Math.ceil(count/(n*n)),A=n*size,L=[],gr=new THREE.Group();gr.matrixAutoUpdate=false;gr.all=[];gr.far=far;gr.share=f=>{for(const g of gr.all)g.instanceCount=Math.round(per*f)};for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=new Float32Array(per*4);for(let k=0;k<per;k++){a[k*4]=(Math.random()-.5)*size;a[k*4+1]=(Math.random()-.5)*size;a[k*4+2]=Math.random();a[k*4+3]=Math.random()}
    const at=new THREE.InstancedBufferAttribute(a,4),ms=geos.map(geo=>{const g=new THREE.InstancedBufferGeometry();g.index=geo.index;for(const k in geo.attributes)g.setAttribute(k,geo.attributes[k]);g.setAttribute('aI',at);g.instanceCount=per;gr.all.push(g);const m=new THREE.Mesh(g,mat);m.frustumCulled=false;m.receiveShadow=true;m.matrixAutoUpdate=false;m.visible=false;gr.add(m);return m});
    L.push({cx:(i+.5)*size,cz:(j+.5)*size,x:1e9,z:1e9,ms})}
  scene.add(gr);const sp=new THREE.Sphere(),half=size/2;
  gr.follow=(p,fr)=>{const far=gr.far;for(const c of L){const x=c.cx+floor((p.x-c.cx)/A+.5)*A,z=c.cz+floor((p.z-c.cz)/A+.5)*A;if(x!==c.x||z!==c.z){c.x=x;c.z=z;c.y=groundY(x,z);for(const m of c.ms){m.matrix.setPosition(x,0,z);m.matrixWorld.copy(m.matrix)}}
    const dx=max(abs(p.x-x)-half,0),dz=max(abs(p.z-z)-half,0),d=dx*dx+dz*dz,turf=abs(x)<FX-half&&abs(z)<FZ-half;sp.center.set(x,c.y,z);sp.radius=size*.71+1.2;const on=d<(turf?min(far,field):far)**2&&fr.intersectsSphere(sp),lod=d>49&&c.ms.length>1?1:0;for(let i=0;i<c.ms.length;i++)c.ms[i].visible=on&&i===lod}};
  return gr}
const grassGeo=(()=>{const o=blank();for(let b=0;b<7;b++){const a=R()*TAU,d=R()*.12,x=cos(a)*d,z=sin(a)*d,w=.011+R()*.007,h=.6+R()*.55,l=rr(-.3,.3),lz=rr(-.3,.3),t=R()*PI,k=o.p.length/3,sh=rr(.8,1.15);
  for(const[i,f]of[[-1,0],[1,0],[-1,.5],[1,.5],[0,1]]){const q=w*(1-f*.55);o.p.push(x+cos(t)*i*q+l*f*f*h,f*h,z+sin(t)*i*q+lz*f*f*h);o.n.push(0,1,0);o.u.push(0,f);const c=(.42+.75*f)*sh;o.c.push(c,c,c)}o.i.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4)}return toGeo(o)})();
// past seven metres a tuft is five plain triangles, a little wider so the lawn keeps its cover
const grassFar=(()=>{const s=grassGeo.attributes,o=blank();for(let b=0;b<5;b++)for(const[v,w]of[[0,1.5],[1,1.5],[4,1]]){const k=b*5+v,m=b*5+(v<2?1-v:v),x=s.position.getX(k),z=s.position.getZ(k),cx=(x+s.position.getX(m))/2,cz=(z+s.position.getZ(m))/2;o.p.push(cx+(x-cx)*w,s.position.getY(k),cz+(z-cz)*w);o.n.push(0,1,0);o.u.push(0,0);const c=s.color.getX(k);o.c.push(c,c,c);o.i.push(o.i.length)}return toGeo(o)})();
const grassMat=Lam({color:0x6f8c3d,side:THREE.DoubleSide,vertexColors:true},'grass',s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aI;uniform vec3 uCam;uniform float uGF;varying float vT;'+INFO)
  .replace('#include <begin_vertex>',`${MOVE}vec2 bp=aI.xy+mo;vec4 nf=info(bp);float ds=distance(bp,uCam.xz);float gs=step(aI.z*.8,nf.y)*nf.y*.2*(.7+.6*aI.w)*smoothstep(uGF,uGF*.66,ds);
  if(abs(bp.x)<${(FX+.4).toFixed(2)}&&abs(bp.y)<${(FZ+.4).toFixed(2)})gs=.05*(.7+.6*aI.w)*smoothstep(13.,8.,ds);
  float ga=aI.w*6.28;vec3 transformed=vec3(position.x*cos(ga)-position.z*sin(ga),position.y,position.x*sin(ga)+position.z*cos(ga));float wv=texture2D(uNoise,bp*.02-uWind.xz*uTime*.02).r;
  transformed.xz+=uWind.xz*position.y*position.y*(wv*.35-.05)+vec2(sin(uTime*3.+aI.z*20.),0.)*.03*position.y;transformed=transformed*vec3(1.,gs,1.)*vec3(gs>0.?1.:0.);transformed.xz*=.7+gs;transformed+=vec3(aI.x,nf.x-.015,aI.y);vT=aI.w;`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',AMBU+'uniform vec3 uSunCol;uniform float uThru;varying float vT;').replace('#include <opaque_fragment>',AMB+THRU('.3*uThru')+'\n#include <opaque_fragment>').replace('#include <map_fragment>','diffuseColor.rgb*=mix(vec3(.85,1.,.7),vec3(1.25,1.12,.8),vT);').replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')});
// GRASS_MOST times the lawn's 639 tufts a cell, over cells enough to reach the farthest level's grass
const GRASS_MOST=1.9,grass=wrapCells(Math.ceil(23000/36*GRASS_MOST)*144,12,7.2,[grassGeo,grassFar],grassMat,18,13);
/* petals: one mesh on the ground, one in the air */
const mkPetal=(w,h)=>{const g=new THREE.PlaneGeometry(1,1,w,h),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setXYZ(i,x*(y>0?.8:y<0?.45:1.05),y,(x*x+y*y)*.5)}g.computeVertexNormals();return g},petalGeo=mkPetal(1,2);
const PETCOL='diffuseColor.rgb*=mix(vec3(1.,.86,.9),vec3(1.,.58,.71),vT);';
const gpMat=Lam({color:0xffffff,side:THREE.DoubleSide},'gpet',s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aI;uniform vec3 uCam;varying float vT;'+INFO)
  .replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(0.,1.,0.);')
  .replace('#include <begin_vertex>',`${MOVE}vec2 bp=aI.xy+mo;vec4 nf=info(bp);float w=step(nf.x,${WY.toFixed(2)});if(w>.5)bp+=vec2(sin(uTime*.2+aI.z*9.),cos(uTime*.17+aI.w*9.))*.3;
  float ds=distance(bp,uCam.xz);float sz=.04*(.7+.7*aI.w)*step(aI.z,nf.z*.85+.1)*smoothstep(20.,14.,ds);float a=aI.w*40.;vec3 q=vec3(position.x,position.z*(.5+aI.z),position.y)*sz;
  vec3 transformed=vec3(q.x*cos(a)-q.z*sin(a),q.y,q.x*sin(a)+q.z*cos(a))+vec3(bp.x-mo.x,max(nf.x,${WY.toFixed(2)})+.014,bp.y-mo.y);vT=aI.w;`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',AMBU+'varying float vT;').replace('#include <opaque_fragment>',AMB+'#include <opaque_fragment>').replace('#include <map_fragment>',PETCOL).replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')});
const gPet=wrapCells(11500,6,8,[mkPetal(1,2)],gpMat,20);
U.uFall={value:new V3()};
const fpMat=Lam({color:0xffffff,side:THREE.DoubleSide},'fpet',s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aI;uniform vec3 uCam,uFall;uniform float uTime;varying float vT;')
  .replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(0.,1.,0.);')
  .replace('#include <begin_vertex>',`vec3 A=vec3(34.,13.,34.);vec3 b=aI.xzy*A;float ph=aI.w*43.;b+=uFall*(.75+.5*aI.w)+vec3(sin(uTime*.9+ph)*.5,sin(uTime*1.3+ph)*.18,cos(uTime*.7+ph*1.3)*.5);
  b+=floor((uCam+vec3(0.,3.,0.)-b)/A+.5)*A;float t1=uTime*(1.4+aI.w*2.)+ph,t2=uTime*(1.+aI.z*2.)+ph*2.;vec3 q=position*.046*(.75+.6*aI.z);q=vec3(q.x*cos(t1)-q.z*sin(t1),q.y,q.x*sin(t1)+q.z*cos(t1));q=vec3(q.x,q.y*cos(t2)-q.z*sin(t2),q.y*sin(t2)+q.z*cos(t2));
  float dc=distance(b,uCam);q*=smoothstep(.35,1.1,dc)*smoothstep(17.,12.5,dc)*(1.+dc*.035);vec3 transformed=b+q;vT=aI.w;`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',AMBU+'varying float vT;uniform vec3 uSunCol;').replace('#include <map_fragment>',PETCOL).replace('#include <opaque_fragment>',AMB+'outgoingLight+=diffuseColor.rgb*uSunCol*.1;\n#include <opaque_fragment>')});
const PETALS=2400;
const fPet=(()=>{const g=new THREE.InstancedBufferGeometry();g.index=petalGeo.index;for(const k in petalGeo.attributes)g.setAttribute(k,petalGeo.attributes[k]);const a=new Float32Array(PETALS*4);for(let i=0;i<a.length;i++)a[i]=Math.random();g.setAttribute('aI',new THREE.InstancedBufferAttribute(a,4));const m=new THREE.Mesh(g,fpMat);m.frustumCulled=false;scene.add(m);return m})();
