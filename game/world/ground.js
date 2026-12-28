'use strict';
/* ---------- ground shape. x east, z south, metres ---------- */
// an online match's ticket names its field, and so does a recorded round being watched; otherwise the one picked on the title screen
const ROOM_FIELD=NetShared.ticketMap(location.hash)??/#watch&field=(\w+)/.exec(location.hash)?.[1], MAP=NetShared.mapOf(ROOM_FIELD??settings.field);
const WY=-.8, FX=MAP.fx, FZ=MAP.fz;            // water level; half the match field
const HILL={x:-62,z:-58}, ISLE={x:116,z:-20}, ISLETS=[[168,64,17],[150,-92,15]];
const shoreX=z=>60+8*sin(z*.035)+4*sin(z*.09+1)+ss(95,240,-z)*190+ss(115,260,z)*170;
const fieldDist=(x,z)=>hypot(max(abs(x)-FX,0),max(abs(z)-FZ,0));
const PADS=[[4,-74,24,.2],[-81,10,27,.3],[-10,74,20,.1],[14,76,22,.1],[-34,74,18,.1],[31,90,14,.1]];
function H(x,z){
  let h=(fbm(x*.022+40,z*.022+9,3)-.42)*2.4;
  const hill=1-(1-ss(102,235,-x))*(1-ss(102,235,-z))*(1-ss(112,250,z));
  h+=hill*(12+34*fbm(x*.011+7,z*.011+3,4));
  h+=8.5*ss(33,7,hypot(x-HILL.x,z-HILL.z));
  for(const[p,q,r,y]of PADS)h=mix(h,y,ss(r+9,r-3,hypot(x-p,z-q)));
  h*=ss(5,17,fieldDist(x,z));
  h=max(h,-.3);
  const r=hypot(x,z);
  if(r>240)h+=ss(250,760,r)*(ridged(x*.0031+3,z*.0031+8)*290+24);
  h=mix(h,-5,ss(-5,14,x-shoreX(z))*(1-ss(410,480,r)));
  h=mix(h,.75,ss(27,16,hypot(x-ISLE.x,z-ISLE.z)));
  for(const[p,q,R0]of ISLETS)h=mix(h,1.1,ss(R0+7,R0-8,hypot(x-p,z-q)));
  return h}
const GS=420,GN=280,GX=-190,GZ=-210,GC=GS/GN,gh=new Float32Array((GN+1)**2);  // walkable grid
for(let j=0;j<=GN;j++)for(let i=0;i<=GN;i++)gh[j*(GN+1)+i]=H(GX+i*GC,GZ+j*GC);
function groundY(x,z){const u=clamp((x-GX)/GC,0,GN-.001),v=clamp((z-GZ)/GC,0,GN-.001),i=floor(u),j=floor(v),f=u-i,g=v-j,k=j*(GN+1)+i;
  const a=gh[k],b=gh[k+1],c=gh[k+GN+1],d=gh[k+GN+2];
  return f+g<1?a+(b-a)*f+(c-a)*g:d+(c-d)*(1-f)+(b-d)*(1-g)}
