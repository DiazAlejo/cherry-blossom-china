'use strict';
/* ---------- paths, painted once and read back for planting ---------- */
const PATHS=[{w:7.5,p:[[31,102],[31,84],[33,68],[38,50],[40,36]]},
 {w:7.5,loop:1,p:[[40,36],[41,8],[39,-20],[34,-40],[12,-46],[-16,-45],[-37,-32],[-42,-4],[-39,24],[-24,37],[2,39],[24,38]]},
 {w:6,p:[[39,42],[50,55],[59,60],[69,60]]},{w:6.5,p:[[40,-14],[46,-19],[52,-20]]},{w:6,p:[[33,-40],[44,-49],[56,-52]]},
 {w:5.5,p:[[-34,-35],[-46,-46],[-56,-53],[-62,-58]]},{w:9,p:[[32,74],[10,74],[-14,74],[-34,73],[-46,62],[-44,44],[-36,30]]},
 {w:6.5,p:[[-42,0],[-54,6],[-64,10],[-72,12]]},{w:6.5,p:[[2,-46],[4,-56],[4,-66]]},{w:5,p:[[98,-20],[103,-20],[108,-20]]},{w:5,p:[[0,19],[0,28],[0,38]]}];
const CLEAR=[[-22,50,8],[49,18,9],[-60,-20,9],[24,-58,8]];
const PX=2048,px=(x)=>(x-GX)/GS*PX,pz=(z)=>(z-GZ)/GS*PX;
function curve(P){return new THREE.CatmullRomCurve3(P.p.map(q=>new V3(q[0],0,q[1])),!!P.loop,'centripetal')}
for(const P of PATHS){P.c=curve(P);P.pts=P.c.getSpacedPoints(floor(P.c.getLength()))}
const [spC,sp]=cv(PX),[ntC,nt]=cv(PX/2);
sp.fillStyle='#000';sp.fillRect(0,0,PX,PX);nt.fillStyle='#000';nt.fillRect(0,0,PX/2,PX/2);nt.scale(.5,.5);
function strokeP(c,P,w,col){c.strokeStyle=col;c.lineWidth=w/GS*PX;c.lineJoin=c.lineCap='round';c.beginPath();P.pts.forEach((q,i)=>c[i?'lineTo':'moveTo'](px(q.x),pz(q.z)));if(P.loop)c.closePath();c.stroke()}
const disc=(c,x,z,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(px(x),pz(z),r/GS*PX,0,TAU);c.fill()};
sp.filter='blur(3px)';
const plaza=[[31,90,9],[4,-64,9],[-81,10,7],[-62,-58,6.5],[-46,-2,6],[40,30,7],[103,-20,6]];
for(const P of PATHS){strokeP(sp,P,P.w,'#f00');strokeP(nt,P,P.w+3.4,'#fff')}
for(const[x,z,r]of plaza){disc(sp,x,z,r,'#f00');disc(nt,x,z,r+2,'#fff')}
sp.fillStyle='#f00';sp.fillRect(px(108),pz(-28),px(124)-px(108),pz(-12)-pz(-28));
for(const[x,z,r]of CLEAR)disc(nt,x,z,r,'#fff');
nt.fillStyle='#fff';const ntRect=(x0,z0,x1,z1)=>nt.fillRect(px(x0),pz(z0),px(x1)-px(x0),pz(z1)-pz(z0));
ntRect(-FX-5.5,-FZ-5.5,FX+5.5,FZ+5.5);ntRect(-38,55,23,94);ntRect(-9,-86,17,-60);ntRect(-101,-12,-62,32);ntRect(24,84,38,97);
ntRect(FX,-14,shoreX(0),6);
const red=(c,n)=>{const d=c.getImageData(0,0,n,n).data,o=new Uint8Array(n*n);for(let i=0;i<o.length;i++)o[i]=d[i*4];return o};
const spD=red(sp,PX),ntD=red(nt,PX/2);ntC.width=0;
const pathAt=(x,z)=>{const i=floor(px(x)),j=floor(pz(z));return i<0||j<0||i>=PX||j>=PX?0:spD[j*PX+i]/255};
const noTree=(x,z)=>{const i=floor(px(x)/2),j=floor(pz(z)/2);return i<0||j<0||i>=PX/2||j>=PX/2?false:ntD[j*PX/2+i]>100};
const infoTex=(()=>{const n=GN+1,d=new Float32Array(n*n*4);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=GX+i*GC,z=GZ+j*GC,k=j*n+i,h=gh[k],p=pathAt(x,z),f=fieldDist(x,z);
    d[k*4]=h;d[k*4+1]=h<WY+.35?0:f<=.6?.0:(1-ss(.05,.5,p))*(.55+.75*fbm(x*.09,z*.09,3));d[k*4+2]=clamp((fbm(x*.13+5,z*.13,3)-.22)*2.3)*(f<1?.35:1);d[k*4+3]=p}
  const t=new THREE.DataTexture(d,n,n,THREE.RGBAFormat,THREE.FloatType);const half=new Uint16Array(d.length);for(let i=0;i<d.length;i++)half[i]=THREE.DataUtils.toHalfFloat(d[i]);
  const T=new THREE.DataTexture(half,n,n,THREE.RGBAFormat,THREE.HalfFloatType);T.minFilter=T.magFilter=THREE.LinearFilter;T.needsUpdate=true;t.dispose();return T})();
U.uInfo.value=infoTex;
// Soft shade where trunks, posts, rocks, walls and stone bases stand on the ground, painted into the path picture's green
// channel so the ground shader needs no extra lookup. Called once, when every solid and deck exists and before the first frame uploads the picture
function shadeBases(){const k=PX/GS,soft=1.1;sp.save();sp.filter='none';sp.globalCompositeOperation='lighter';sp.shadowColor='#0f0';sp.shadowBlur=soft*k;sp.shadowOffsetX=PX;sp.fillStyle='#0f0';
  // a thin post shades a small patch, a trunk or a round base a wider one
  const spot=(x,z,r,soft=min(1.1,.4+r))=>{const X=px(x),Z=pz(z),g=sp.createRadialGradient(X,Z,r*k*.6,X,Z,(r+soft)*k);g.addColorStop(0,'#0f0');g.addColorStop(1,'rgba(0,255,0,0)');sp.shadowColor='transparent';sp.fillStyle=g;sp.beginPath();sp.arc(X,Z,(r+soft)*k,0,TAU);sp.fill();sp.shadowColor='#0f0';sp.fillStyle='#0f0'};
  // a shape drawn one picture's width to the left, so only its blurred shadow lands. Not every browser filters a canvas
  const slab=(x,z,hx,hz,c,s)=>{sp.save();sp.setTransform(1,0,0,1,px(x)-PX,pz(z));sp.rotate(-atan2(s,c));sp.fillRect(-hx*k,-hz*k,hx*2*k,hz*2*k);sp.restore()};
  const field=(x,z)=>abs(x)<FX+3&&abs(z)<FZ+3;  // the turf there carries its own shade under the cover
  for(const o of solids){const g=groundY(o.x,o.z);if(field(o.x,o.z)||o.y0>g+.3||o.y1<g+.2)continue;
    if(o.r===undefined)slab(o.x,o.z,o.hx+.35,o.hz+.35,o.c,o.s);else if(o.r<=2)spot(o.x,o.z,o.r+min(o.r,.3))}
  // a square deck is the top of a round or many-sided base
  for(const d of decks){if(d.kind!=='stone'||d.f(0,0)-groundY(d.x,d.z)>1.2)continue;if(d.hx===d.hz)spot(d.x,d.z,d.hx+.8);else slab(d.x,d.z,d.hx+.5,d.hz+.5,d.c,d.s)}
  sp.restore()}
const INFO=`uniform sampler2D uInfo;uniform sampler2D uNoise;uniform float uTime;uniform vec3 uWind;
vec4 info(vec2 p){return texture2D(uInfo,((p-vec2(${GX}.,${GZ}.))/${GC.toFixed(4)}+.5)/${GN+1}.);}`;

/* ---------- terrain ---------- */
function gridGeo(nx,nz,f,wind=1){const P=new Float32Array((nx+1)*(nz+1)*3),I=[];let k=0;for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const p=f(i/nx,j/nz);P[k++]=p[0];P[k++]=p[1];P[k++]=p[2]}
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;wind>0?I.push(a,c,b,b,c,d):I.push(a,b,c,b,d,c)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();return g}
const splatT=ctex(spC,{colorSpace:THREE.NoColorSpace,flipY:false,anisotropy:4});
const groundMat=Std({color:0xffffff,roughness:.95},'ground',s=>{Object.assign(s.uniforms,{tS:{value:splatT},tSt:{value:stoneTex},tSn:{value:stoneNor},tG:{value:grassTex},tGn:{value:grassNor}});
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
  uniform sampler2D tS,tSt,tSn,tG,tGn,uNoise;uniform float uGF;vec3 gN;float gR;`)
  .replace('#include <map_fragment>',`vec2 w=vFogW.xz;float n1=texture2D(uNoise,w*.013).r,n2=texture2D(uNoise,w*.11).g,n3=texture2D(uNoise,w*.6).a;
  float camD=distance(vFogW,cameraPosition);
  float inside=step(abs(w.x-${GX+GS/2}.),${GS/2-2}.)*step(abs(w.y),${GS/2-2}.);
  vec2 splat=texture2D(tS,(w-vec2(${GX}.,${GZ}.))/${GS}.).rg*inside;float p=smoothstep(.38,.62,splat.r+(n3-.5)*.34+(n2-.5)*.3*step(.02,splat.r));
  vec4 st=texture2D(tSt,w*.19),g1=texture2D(tG,w*.31),g2=texture2D(tG,w*.071+.3);
  vec3 gc=mix(g1.rgb,g2.rgb,.45)*(1.35+1.1*n1);gc=mix(gc,vec3(.26,.155,.085)*(.6+n2),smoothstep(.56,.75,n2)*.5);
  gc=mix(gc,vec3(.075,.12,.045)*(.7+n1),smoothstep(90.,260.,camD)*.8);
  gc=mix(gc,vec3(.42,.2,.25)*(.6+.8*n2),smoothstep(.5,.72,n1+.25*(n2-.5))*smoothstep(120.,300.,camD)*smoothstep(120.,30.,vFogW.y)*.55);
  // past the grass the ground takes its colour, so the lawn does not end in brown earth
  float lawn=smoothstep(uGF*.45,uGF*.95,camD)*(1.-smoothstep(20.,60.,vFogW.y));gc=mix(gc,vec3(.165,.27,.05)*(.55+.55*n1+g1.g)*(.8+.4*n2),lawn*.8);
  vec3 sc=st.rgb*(.72+.6*n1)*vec3(1.05,.99,.93);
  float wet=smoothstep(${(WY+.75).toFixed(2)},${(WY+.05).toFixed(2)},vFogW.y);gc=mix(gc,vec3(.25,.2,.14)*(.6+.7*n2),wet);
  float slope=smoothstep(.82,.6,normalize(vNw).y);gc=mix(gc,vec3(.2,.19,.18)*(.5+n2+.5*n1),slope*smoothstep(8.,60.,vFogW.y));
  // the edge of a path sinks a little into the grass, and what stands on the ground shades it, both broken up by the noise
  diffuseColor.rgb=mix(gc,sc,p)*(1.-.2*p*(1.-p)*4.)*(1.-.55*min(1.,splat.g*(.7+1.8*n3*n2)));
  vec2 sn=texture2D(tSn,w*.19).xy*2.-1.,gn=(texture2D(tGn,w*.31).xy*2.-1.)*.7;float nf=1.-smoothstep(25.,80.,camD);
  gN=vec3(mix(gn,sn,p)*nf,0.).xzy;gR=mix(mix(.97,.5,wet),clamp(.8+.3*n3-.62*smoothstep(.42,.66,n2),.42,1.),p);`)
  .replace('#include <roughnessmap_fragment>','float roughnessFactor=gR;')
  .replace('#include <normal_fragment_maps>','normal=normalize(normal+(viewMatrix*vec4(gN,0.)).xyz);')
  .replace('#include <fog_pars_fragment>','#include <fog_pars_fragment>\nvarying vec3 vNw;');
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vNw;').replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nvNw=objectNormal;')});
function tiles(nx,nz,tx,tz,g){const I=g.index.array,rows=[];for(let b=0;b<tz;b++)for(let a=0;a<tx;a++){const t=[];for(let j=nz*b/tz;j<nz*(b+1)/tz;j++){const o=(j*nx+nx*a/tx)*6;t.push(...I.subarray?.(o,o+nx/tx*6)??I.slice(o,o+nx/tx*6))}
    const q=new THREE.BufferGeometry();q.attributes=g.attributes;q.setIndex(t);const bx=new THREE.Box3(),P=g.attributes.position;for(const i of t)bx.expandByPoint(_v.fromBufferAttribute(P,i));q.boundingSphere=bx.getBoundingSphere(new THREE.Sphere());const m=new THREE.Mesh(q,groundMat);scene.add(m);rows.push(m)}return rows}
for(const m of tiles(GN,GN,7,7,gridGeo(GN,GN,(u,v)=>{const i=Math.round(u*GN),j=Math.round(v*GN);return[GX+i*GC,gh[j*(GN+1)+i],GZ+j*GC]})))m.receiveShadow=true;
tiles(300,84,10,1,gridGeo(300,84,(u,v)=>{const a=u*TAU,r=188+pow(v,1.6)*1750,x=cos(a)*r+20,z=sin(a)*r;const inG=x>GX+3&&x<GX+GS-3&&abs(z)<GS/2-3;return[x,H(x,z)-(inG?4:0),z]},-1));
