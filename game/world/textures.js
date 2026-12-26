'use strict';
/* ---------- procedural textures ---------- */
const cv=(w,h=w)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d',{willReadFrequently:true})]};
const TEX=[];  // drawn once, never again
const ctex=(c,o={})=>{const t=new THREE.CanvasTexture(c);TEX.push(t);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;Object.assign(t,o);return t};
const REP={wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping};
function dtex(data,w,h,o={}){const t=new THREE.DataTexture(data,w,h);TEX.push(t);t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=8;Object.assign(t,o);t.needsUpdate=true;return t}
// Packs colour (rgb) and a height map into colour + normal textures, both tileable.
function surfTex(n,f,bump){const hgt=new Float32Array(n*n),col=new Uint8Array(n*n*4),nor=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const r=f(x/n,y/n),k=y*n+x;hgt[k]=r[3];col[k*4]=clamp(r[0])*255;col[k*4+1]=clamp(r[1])*255;col[k*4+2]=clamp(r[2])*255;col[k*4+3]=clamp(r[3])*255}
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=y*n+x,dx=(hgt[y*n+(x+1)%n]-hgt[y*n+(x+n-1)%n])*bump,dy=(hgt[((y+1)%n)*n+x]-hgt[((y+n-1)%n)*n+x])*bump,l=1/hypot(dx,dy,1);
    nor[k*4]=(-dx*l*.5+.5)*255;nor[k*4+1]=(-dy*l*.5+.5)*255;nor[k*4+2]=(l*.5+.5)*255;nor[k*4+3]=255}
  return[dtex(col,n,n,{...REP,colorSpace:THREE.SRGBColorSpace}),dtex(nor,n,n,REP),hgt]}
const noiseTex=(()=>{const n=256,d=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=(y*n+x)*4,u=x/n,v=y/n;d[k]=fbm(u*8,v*8,5,8)*255;d[k+1]=fbm(u*8+31,v*8+7,5,8)*255;d[k+2]=vn(u*64,v*64,64)*255;d[k+3]=fbm(u*32,v*32,3,32)*255}return dtex(d,n,n,REP)})();
U.uNoise.value=noiseTex;
// The net of light the sun throws on the bed of shallow water: one wave folded over itself four times. uCaus: 0 none, 1 a still net, 2 one that drifts and bends with the waves.
// at: metres across the bed. wave: how the surface leans there. The net repeats every 3.4 m, so slow noise fades it in and out
const CAUSTICS=`uniform float uCaus;float caustic(vec2 at,vec2 wave){float t=23.;if(uCaus>1.5){at+=wave;t+=uTime*.55;}
 vec2 p=mod(at*1.848,6.2832)-250.,i=p;float c=1.;for(int n=1;n<5;n++){float k=t*(1.-3.5/float(n));i=p+vec2(cos(k-i.x)+sin(k+i.y),sin(k-i.y)+cos(k+i.x));c+=1./length(vec2(p.x*.005/sin(i.x+k),p.y*.005/cos(i.y+k)));}
 c=pow(abs(1.17-pow(c*.2,1.4)),8.);return min(c,1.)*smoothstep(.3,.6,texture2D(uNoise,at*.03).r);}
`;
const waveNor=surfTex(256,(u,v)=>[0,0,0,fbm(u*7,v*7,2,7)],14)[1];
function voro(u,v,g){const x=u*g,y=v*g,X=floor(x),Y=floor(y);let a=9,b=9,id=0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const cx=((X+i)%g+g)%g,cy=((Y+j)%g+g)%g,px=X+i+.15+.7*h2(cx,cy),py=Y+j+.15+.7*h2(cx+91,cy+13),d=hypot(px-x,py-y);if(d<a){b=a;a=d;id=h2(cx*7+3,cy*5+1)}else if(d<b)b=d}return[b-a,id]}
const [stoneTex,stoneNor]=surfTex(512,(u,v)=>{const w=.012*(vn(u*16,v*16,16)-.5),[e,id]=voro(u+w,v-w,9),j=ss(.03,.1,e),n=fbm(u*24,v*24,4,24),t=.52+.17*id+.2*(n-.5),wm=.03*(id-.5);
  const m=.27+.08*n;return[mix(m*1.0,t+.03+wm,j),mix(m*1.02,t+.005,j),mix(m*.72,t-.025-wm,j),j*(.72+.14*id+.3*(n-.5))]},5);
const [grassTex,grassNor]=surfTex(512,(u,v)=>{const n=fbm(u*14,v*14,4,14),f=vn(u*170,v*60,0)*.5+vn(u*64,v*128,64)*.5,t=.55+.55*(n-.5)+.5*(f-.5);return[.235*t+.05*n,.34*t,.105*t,f*.6+n*.4]},2);
const [tileTex,tileNor]=surfTex(256,(u,v)=>{const r=abs(((u*4)%1)-.5)*2,roll=sqrt(max(0,1-r*r*1.25)),c=(v*3)%1,lap=ss(0,.16,c),n=fbm(u*16,v*16,4,16),t=(.3+.7*roll)*(.55+.45*lap)*(.75+.5*n);return[t*.27,t*.285,t*.31,roll*.8+.25*(1-c)]},4);
const [woodTex,woodNor]=surfTex(256,(u,v)=>{const p=floor(v*4),g=((v*4)%1),e=ss(0,.05,g)*ss(1,.95,g),n=fbm(u*4+p*9,v*64,4,0),t=(.42+.4*n+.14*h2(p,3))*(.25+.75*e);return[t*.62,t*.44,t*.3,e*(.7+.3*n)]},3);
function dilate(ctx,n,r,g,b){const im=ctx.getImageData(0,0,n,n),d=im.data;for(let i=0;i<d.length;i+=4)if(d[i+3]<12){d[i]=r;d[i+1]=g;d[i+2]=b}return new Uint8Array(d.buffer.slice(0))}
function flower(c,x,y,r,rot,h,l){c.save();c.translate(x,y);c.rotate(rot);c.scale(1,.68+.32*R());const base=l;
  for(let i=0;i<5;i++){c.save();c.rotate(i*TAU/5);const g=c.createLinearGradient(0,0,0,-r);g.addColorStop(0,`hsl(${h} 78% ${base-9}%)`);g.addColorStop(.22,`hsl(${h} 82% ${base}%)`);g.addColorStop(1,`hsl(${h} 88% ${min(98,base+4)}%)`);c.fillStyle=g;
    c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-r*.62,-r*.3,-r*.5,-r*.98,-r*.1,-r);c.lineTo(0,-r*.86);c.lineTo(r*.1,-r);c.bezierCurveTo(r*.5,-r*.98,r*.62,-r*.3,0,0);c.fill();c.restore()}
  c.fillStyle='#c65b77';c.beginPath();c.arc(0,0,r*.075,0,TAU);c.fill();c.strokeStyle='rgba(226,140,158,.6)';c.fillStyle='#f6d489';c.lineWidth=r*.03;
  for(let i=0;i<9;i++){const a=i*TAU/9+.2,q=r*(.26+.12*R());c.beginPath();c.moveTo(0,0);c.lineTo(cos(a)*q,sin(a)*q);c.stroke();c.beginPath();c.arc(cos(a)*q,sin(a)*q,r*.045,0,TAU);c.fill()}
  c.restore()}
const blossomTex=(()=>{const n=1024,[c,x]=cv(n);for(let q=0;q<4;q++){const ox=(q%2)*512,oy=(q>>1)*512;x.save();x.beginPath();x.rect(ox+4,oy+4,504,504);x.clip();
    x.strokeStyle='#5a3b35';x.lineWidth=5;for(let i=0;i<5;i++){const a=R()*TAU;x.beginPath();x.moveTo(ox+256,oy+256);x.quadraticCurveTo(ox+256+cos(a)*90,oy+256+sin(a+.5)*90,ox+256+cos(a)*200,oy+256+sin(a)*200);x.stroke()}
    for(let i=0;i<210;i++){const t=i/210,a=R()*TAU,d=pow(R(),.62)*(212-20*t),r=20+R()*9;flower(x,ox+256+cos(a)*d,oy+256+sin(a)*d*.92,r,R()*TAU,343+R()*9,86+t*8.5+R()*2)}
    x.restore()}
  return dtex(dilate(x,n,247,205,216),n,n,{colorSpace:THREE.SRGBColorSpace})})();
const leafTex=(()=>{const n=512,[c,x]=cv(n);for(let q=0;q<4;q++){const ox=(q%2)*256,oy=(q>>1)*256;x.save();x.beginPath();x.rect(ox+2,oy+2,252,252);x.clip();
    for(let i=0;i<78;i++){const a=R()*TAU,d=pow(R(),.6)*104,l=15+R()*13;x.save();x.translate(ox+128+cos(a)*d,oy+128+sin(a)*d);x.rotate(R()*TAU);const L=22+i/78*26+R()*8;x.fillStyle=`hsl(${84+R()*26} ${38+R()*14}% ${L}%)`;x.beginPath();x.moveTo(-l,0);x.quadraticCurveTo(0,-l*.62,l,0);x.quadraticCurveTo(0,l*.62,-l,0);x.fill();x.strokeStyle=`hsl(90 35% ${L+9}%)`;x.lineWidth=1;x.beginPath();x.moveTo(-l,0);x.lineTo(l,0);x.stroke();x.restore()}x.restore()}
  return dtex(dilate(x,n,70,92,42),n,n,{colorSpace:THREE.SRGBColorSpace})})();
