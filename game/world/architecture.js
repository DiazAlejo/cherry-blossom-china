'use strict';
/* ================= architecture ================= */
const RED=0x9c1f17,DRED=0x5d1510,GREEN=0x1d5a4a,BLUE=0x23467c,GOLD=0xd9a441,CREAM=0xefe6d6,WOOD=0x7a4a2c,DWOOD=0x4a2c1c,GREY=0xa29c93,WHITE=0xf2ece2;
const lanterns=[];  // [x,y,z,scale] hang points
const lant=(x,y,z,s=1)=>{const[a,b]=loc(x,z);lanterns.push([a,S.y+y,b,s])};
// Curved tiled roof between an outer eave ring and an inner ring, eaves flying up at the corners.
function roof(B,O,I,y,h,o={}){const n=O.length,lift=o.lift??.55,far=B.far,plain=o.plain||far,ns=far?n>4?4:8:14,nv=far?3:8,nr=far?3:6,top=blank(),bot=blank();
  B.eaves.push({y:y+B.T.elements[13],ring:O.map(([x,z])=>{const p=_v3.set(x,0,z).applyMatrix4(B.T);return[p.x,p.z]})});
  const P=(i,s,v,d=0)=>{const a=O[i],b=O[(i+1)%n],c=I[i],e=I[(i+1)%n],k=pow(abs(2*s-1),4)*(1-v)**2,X=mix(mix(a[0],b[0],s),mix(c[0],e[0],s),v)*(1+k*.045),Z=mix(mix(a[1],b[1],s),mix(c[1],e[1],s),v)*(1+k*.045);return new V3(X,y+h*(.42*v+.58*v*v)+lift*k-d,Z)};
  for(let i=0;i<n;i++){const L=hypot(O[(i+1)%n][0]-O[i][0],O[(i+1)%n][1]-O[i][1]),SL=hypot(O[i][0]-I[i][0],O[i][1]-I[i][1],h);
    for(const[g,d]of[[top,0],[bot,.13]]){const b=g.p.length/3;for(let v=0;v<=nv;v++)for(let s=0;s<=ns;s++){const p=P(i,s/ns,v/nv,d),e=.01,A=P(i,s/ns+e,v/nv,d).sub(P(i,s/ns-e,v/nv,d)),C=P(i,s/ns,v/nv+e,d).sub(P(i,s/ns,v/nv-e,d)),N=C.cross(A).normalize();if(N.y<0)N.negate();if(d)N.negate();
          g.p.push(p.x,p.y,p.z);g.n.push(N.x,N.y,N.z);g.u.push((s/ns-.5)*L/1.1,v/nv*SL/1.0)}
      for(let v=0;v<nv;v++)for(let s=0;s<ns;s++){const a=b+v*(ns+1)+s,c=a+ns+1,q=[a,a+1,c,a+1,c+1,c];const A=new V3().fromArray(g.p,q[0]*3),N1=new V3().fromArray(g.p,q[1]*3).sub(A).cross(new V3().fromArray(g.p,q[2]*3).sub(A));if((N1.y>0)===!!d)q.reverse();g.i.push(...q)}}
    // eave board and rafter ends
    for(let s=0;s<ns;s++){const a=P(i,s/ns,0,.06),b=P(i,(s+1)/ns,0,.06);B.bar('paint',a.toArray(),b.toArray(),.075,.075,o.eave??GREEN,5)}
    const m=max(3,floor(L/.42));if(!plain)for(let k=1;k<m;k++){const a=P(i,k/m,.02,.17),b=P(i,mix(k/m,.5,.03),.3,.17);B.bar('paint',a.toArray(),b.toArray(),.045,.045,k%2?RED:DRED,4)}
    let pr=null;for(let v=0;v<=nr;v++){const p=P(i,0,v/nr*.98).add(_v3.set(0,.05,0)).toArray();if(pr)B.bar('stone',pr,p,.11,.11,0x4b4d52,6);pr=p}
    const t=P(i,0,0),u=P(i,0,.12).sub(t).normalize();B.bar('stone',t.toArray(),t.clone().addScaledVector(u,-.34).add(new V3(0,.3,0)).toArray(),.1,.035,0x4b4d52,6);
    if(!plain)for(const v of[.1,.2,.3]){const p=P(i,0,v);B.add('gold',sph(.075,6,5),p.x,p.y+.2,p.z,GOLD)}}
  const tg=toGeo((top.c=null,top)),bg=toGeo((bot.c=null,bot));B.add('tile',tg,0,0,0,o.tint??0xffffff);B.add('paint',bg,0,0,0,o.under??0x6d2a1c);
  if(o.ridge){const a=I[0],b=I[1],yy=y+h;B.add('stone',box(abs(a[0]-b[0])+.3,.42,.26),0,yy+.12,0,0x4b4d52);for(const sx of[-1,1]){const X=sx*abs(a[0]-b[0])/2;B.bar('stone',[X,yy+.2,0],[X+sx*.22,yy+.85,0],.2,.09,0x4b4d52,6);B.bar('stone',[X+sx*.22,yy+.85,0],[X-sx*.12,yy+1.05,0],.09,.03,0x4b4d52,6)}}
  if(o.finial)B.add('gold',lathe([[.0,0],[.34,.02],[.26,.18],[.12,.28],[.3,.5],[.34,.66],[.22,.85],[.08,.95],[.17,1.12],[.05,1.3],[.02,1.75],[0,1.8]].map(q=>[q[0]*o.finial,q[1]*o.finial]),far?6:14),0,y+h-.05,0,GOLD)}
const rect=(w,d)=>[[-w/2,d/2],[w/2,d/2],[w/2,-d/2],[-w/2,-d/2]], poly=(n,r,a0=0)=>Array.from({length:n},(_,i)=>{const a=a0-i*TAU/n;return[cos(a)*r,sin(a)*r]});
function column(B,x,z,y,h,r=.17,c=RED,solid=true){B.add('lacq',B.far?cyl(r*.93,r,h-.02,5,true):cyl(r*.93,r,h-.02,12),x,y+h/2+.01,z,c);  // starts above the base stone's underside: two faces in one plane flicker
  if(!B.far)B.add('stone',cyl(r*1.35,r*1.7,.22,12),x,y+.11,z,GREY);B.add('paint',box(r*4.4,.16,r*4.4),x,y+h-.1,z,GREEN);B.add('paint',box(r*3.2,.16,r*3.2),x,y+h-.26,z,BLUE);if(solid)cCirc(x,z,r+.05,y-1,y+h)}
function rail(B,a,b,y,o={}){const L=hypot(b[0]-a[0],b[1]-a[1]),n=max(1,Math.round(L/1.6)),r=atan2(-(b[1]-a[1]),b[0]-a[0]),k=o.c??RED,m=o.m??'lacq';for(let i=o.bare?1:0;i<=n;i++){const x=mix(a[0],b[0],i/n),z=mix(a[1],b[1],i/n);B.add(m,box(.11,1.01,.11),x,y+.515,z,k);if(!B.far)B.add(m,sph(.085,8,6),x,y+1.07,z,o.cap??GOLD)}
  const cx=(a[0]+b[0])/2,cz=(a[1]+b[1])/2;for(const[h,t]of[[.92,.08],[.55,.05],[.18,.05]])B.add(m,box(L,t,.06),cx,y+h,cz,k,0,r);if(!B.far)for(let i=0;i<n*2;i++){const x=mix(a[0],b[0],(i+.5)/n/2),z=mix(a[1],b[1],(i+.5)/n/2);B.add(m,box(.04,.36,.04),x,y+.37,z,k)}
  if(!o.free){const[x,z]=[cx,cz];cBox(x,z,L/2,.08,y-1,y+1.1,r)}}
function wall(B,a,b,y,h,o={}){ // timber frame filled with paper lattice
  const L=hypot(b[0]-a[0],b[1]-a[1]),r=atan2(-(b[1]-a[1]),b[0]-a[0]),n=max(1,Math.round(L/(B.far?2.5:1.25))),cx=(a[0]+b[0])/2,cz=(a[1]+b[1])/2,nx=sin(r),nz=cos(r),w=L/n;
  // what stands on one floor starts 1 cm apart from the next: base stones, wall posts, column, sill
  B.add('lacq',box(L,.59,.14),cx,y+.325,cz,DRED,0,r);B.add('lacq',box(L-.02,.24,.18),cx,y+h-.12,cz,RED,0,r);  // thinner and shorter than the frieze board that overlaps it
  for(let i=0;i<=n;i++){B.add('lacq',box(.11,h-.01,.17),mix(a[0],b[0],i/n),y+h/2+.005,mix(a[1],b[1],i/n),RED,0,r)}
  for(let i=0;i<n;i++){const x=mix(a[0],b[0],(i+.5)/n),z=mix(a[1],b[1],(i+.5)/n);B.add('glow',box(w-.1,h-.86,.07),x,y+.62+(h-.86)/2,z,0xffffff,0,r);if(!B.far)B.add('lacq',box(w-.3,.34,.05),x+nx*.06,y+.31,z+nz*.06,RED,0,r)}}
function frieze(B,a,b,y){const L=hypot(b[0]-a[0],b[1]-a[1]),r=atan2(-(b[1]-a[1]),b[0]-a[0]),cx=(a[0]+b[0])/2,cz=(a[1]+b[1])/2;B.add('paint',box(L,.34,.2),cx,y,cz,GREEN,0,r);const n=max(2,Math.round(L/(B.far?1.7:1.1)));for(let i=0;i<n;i++){const x=mix(a[0],b[0],(i+.5)/n),z=mix(a[1],b[1],(i+.5)/n);B.add('paint',box(L/n*.62,.22,.24),x,y,z,i%2?BLUE:RED,0,r);if(!B.far)B.add('gold',box(L/n*.2,.12,.27),x,y,z,GOLD,0,r)}
  if(B.far){B.add('paint',box(L,.3,.2),cx,y+.32,cz,GREEN,0,r);return} // the row of brackets
  const m=max(2,Math.round(L/.8));for(let i=0;i<=m;i++){const x=mix(a[0],b[0],i/m),z=mix(a[1],b[1],i/m);B.add('paint',box(.16,.16,.5),x,y+.27,z,BLUE,0,r);B.add('paint',box(.42,.13,.18),x,y+.4,z,GREEN,0,r)}}
const edges=(P,f)=>P.forEach((a,i)=>f(a,P[(i+1)%P.length],i));
function hall(B,{w,d,floors=1,fh=3.6,plat=.45,open=false,front=1}){
  B.add('stone',box(w+2.6,plat+.98,d+2.6),0,plat/2-.51,0,GREY);B.add('stone',new THREE.BoxGeometry(w+2.9,.14,d+2.9,B.far?1:Math.ceil(w/1.2),1,B.far?1:Math.ceil(d/1.2)),0,plat-.07,0,0xb8b2a8);deck(0,0,w/2+1.45,d/2+1.45,plat,0,'stone');  // the plinth's top lies 2 cm under the paving cap
  for(let i=0;i<2;i++){B.add('stone',box(4.4-i*.01,plat*(i?.66:.33),.42),0,plat*(i?.33:.165),(d/2+1.45+.62-i*.4)*front,0xb8b2a8)}deck(0,(d/2+1.75)*front,2.2,.4,plat*.5,0,'stone');
  let y=plat,W=w,D=d;
  for(let f=0;f<floors;f++){const last=f===floors-1,iw=W-(f?.5:2.2),id=D-(f?.5:2.2),O=rect(W,D),In=rect(iw,id),H1=f?fh*.8:fh;
    if(!f)edges(O,(a,b)=>{const L=hypot(b[0]-a[0],b[1]-a[1]),n=max(1,Math.round(L/2.9));for(let i=0;i<n;i++)column(B,mix(a[0],b[0],i/n),mix(a[1],b[1],i/n),y,H1)});
    else edges(rect(W+.3,D+.3),a=>column(B,a[0]*.98,a[1]*.98,y,H1,.13,RED,false));
    if(!open||f){edges(In,(a,b)=>wall(B,a,b,y,H1-.1));if(!f)cBox(0,0,iw/2+.1,id/2+.1,-2,20)}
    if(f)edges(rect(W+1.5,D+1.5),(a,b)=>rail(B,a,b,y-.02,{free:1}));
    edges(O,(a,b)=>frieze(B,a,b,y+H1+.1));if(!f)edges(O,(a,b)=>{for(const t of[.18,.82])lant(mix(a[0],b[0],t)*1.03,y+H1-.08,mix(a[1],b[1],t)*1.03,.75)});
    y+=H1+.5;const ow=W+3.2,od=D+3.2;
    if(last){const rg=max(.5,W-D*.55);roof(B,rect(ow,od),[[-rg/2,.01],[rg/2,.01],[rg/2,-.01],[-rg/2,-.01]],y,D*.44+.5,{ridge:1,lift:.75})}
    else{const nw=W*.76,nd=D*.74;roof(B,rect(ow,od),rect(nw+.2,nd+.2),y,1.55,{lift:.7});y+=1.45;B.add('paint',box(nw+1.7,.16,nd+1.7),0,y-.1,0,DRED);W=nw;D=nd}}}
function pavilion(B,{n=6,r=3.4,h=3.3,tiers=2,plat=.45}){const P=poly(n,r),E=poly(n,r+1.5);B.add('stone',cyl(r+1.5,r+1.6,plat+1,n*4),0,plat/2-.5,0,GREY);deck(0,0,r+1.05,r+1.05,plat,0,'stone');
  P.forEach(p=>column(B,p[0],p[1],plat,h,.16));edges(P,(a,b,i)=>{frieze(B,a,b,plat+h+.1);if(i!==1&&i!==4){B.add('lacq',box(hypot(b[0]-a[0],b[1]-a[1])-.3,.09,.42),(a[0]+b[0])/2,plat+.47,(a[1]+b[1])/2,WOOD,0,atan2(-(b[1]-a[1]),b[0]-a[0]));rail(B,[a[0]*1.03,a[1]*1.03],[b[0]*1.03,b[1]*1.03],plat)}lant((a[0]+b[0])/2,plat+h-.08,(a[1]+b[1])/2,.7)});
  let y=plat+h+.5;if(tiers>1){const Q=poly(n,r*.62);roof(B,E,Q,y,1.35,{lift:.65});y+=1.3;Q.forEach(p=>column(B,p[0]*.95,p[1]*.95,y,1.2,.1,RED,false));edges(poly(n,r*.55),(a,b)=>B.add('glow',box(hypot(b[0]-a[0],b[1]-a[1])-.05,.8,.06),(a[0]+b[0])/2,y+.5,(a[1]+b[1])/2,0xffffff,0,atan2(-(b[1]-a[1]),b[0]-a[0])));y+=1.25;roof(B,poly(n,r*.62+1.35),poly(n,.12),y,1.9,{lift:.6,finial:.8})}
  else roof(B,E,poly(n,.12),y,2.4,{lift:.65,finial:.8})}
function pagoda(B,{n=8,r=5.2,floors=5,fh=3.7}){B.add('stone',cyl(r+3.2,r+3.4,1.5,n),0,-.3,0,GREY,0,PI/n);deck(0,0,r+2.6,r+2.6,.45,0,'stone');cCirc(0,0,r+.15,-3,30);let y=.45;
  for(let f=0;f<floors;f++){const k=1-f*.125,rr0=r*k,P=poly(n,rr0,PI/n),h=fh*(1-f*.06);edges(P,(a,b)=>{wall(B,a,b,y,h);frieze(B,a,b,y+h+.05)});P.forEach(p=>column(B,p[0]*1.02,p[1]*1.02,y,h,.17,RED,false));
    if(f){edges(poly(n,rr0+.95,PI/n),(a,b)=>rail(B,a,b,y,{free:1}));B.add('paint',cyl(rr0+1.05,rr0+1.05,.14,n),0,y-.05,0,DRED,0,0)}
    y+=h+.42;edges(poly(n,rr0+1.7,PI/n),a=>lant(a[0]*.97,y+.32,a[1]*.97,.8));
    if(f<floors-1){roof(B,poly(n,rr0+2.1,PI/n),poly(n,r*(k-.125)+.1,PI/n),y,1.35,{lift:.62});y+=1.35}else roof(B,poly(n,rr0+2,PI/n),poly(n,.15,PI/n),y,3.2,{lift:.62,finial:1.9})}}
/* neon signs: name, English name, hue, hue of the border, blossom on top */
const NEON=[['樱花','CHERRY BLOSSOM',335,190,1],['茶馆','TEA HOUSE',150,40,0],['点心','DIM SUM',28,330,0],['灯笼','LANTERNS',2,45,0],['丝绸','SILK',285,190,0],['面馆','NOODLES',45,350,0],['书画','INK STUDIO',195,320,0],['花酒','BLOSSOM WINE',320,50,1],
  ['夜樱','NIGHT BLOSSOM',330,200,1],['春风','SPRING BREEZE',165,320,1],['湖心塔','LAKE PAGODA',190,45,0],['湖畔茶','LAKESIDE TEA',140,30,0]];
// Lettering drawn as glass tubes on a canvas of 256 by 1024. blur: glow against the canvas's own pixels, which a scaled canvas does not scale with it. core: lightness of a tube's middle
const NEON_LOOK={blur:1,core:100,border:9,letter:10,petal:7,size:168,room:620,top:130,foot:230,halo:18};
function neonArt(q,[zh,en,hue,hue2,icon],o=NEON_LOOK){const W=256,Ht=1024,a=`hsl(${hue} 100% 62%)`,b=`hsl(${hue2} 100% 64%)`;q.fillStyle='#140c12';q.fillRect(0,0,W,Ht);const g=q.createLinearGradient(0,0,0,Ht);g.addColorStop(0,`hsl(${hue} 60% 14%)`);g.addColorStop(1,'#120a10');q.fillStyle=g;q.fillRect(10,10,W-20,Ht-20);
  q.lineJoin=q.lineCap='round';const tubeStroke=(f,col,w)=>{for(const[bl,lw,st]of[[34*o.blur,w*1.6,col],[14*o.blur,w,col],[0,w*.42,`hsl(${col===a?hue:hue2} 100% ${o.core}%)`]]){q.shadowColor=col;q.shadowBlur=bl;q.strokeStyle=st;q.lineWidth=lw;f()}q.shadowBlur=0};
  tubeStroke(()=>{q.beginPath();q.roundRect(22,22,W-44,Ht-44,28);q.stroke()},b,o.border);
  q.textAlign='center';q.textBaseline='middle';const n=zh.length,fs=min(o.size,o.room/n),top=icon?250:o.top,st=(Ht-top-o.foot)/n;q.font=`700 ${fs}px "PingFang SC","Heiti SC","Microsoft YaHei","Noto Sans CJK SC","Noto Sans SC",sans-serif`;
  [...zh].forEach((ch,i)=>tubeStroke(()=>q.strokeText(ch,W/2,top+st*(i+.5)),a,o.letter));
  if(icon)for(let i=0;i<5;i++)tubeStroke(()=>{q.save();q.translate(W/2,150);q.rotate(i*TAU/5);q.beginPath();q.moveTo(0,-8);q.bezierCurveTo(-44,-34,-32,-72,-5,-68);q.lineTo(0,-58);q.lineTo(5,-68);q.bezierCurveTo(32,-72,44,-34,0,-8);q.stroke();q.restore()},b,o.petal);
  const words=en.split(' ');q.font=`700 ${words.some(w=>w.length>8)?31:38}px "Avenir Next Condensed","Arial Narrow",Arial,sans-serif`;q.fillStyle='#fff';q.shadowColor=b;words.forEach((w,i)=>{q.shadowBlur=o.halo;for(let k=0;k<(o.halo?3:1);k++)q.fillText(w,W/2,Ht-66-(words.length-1-i)*46)});q.shadowBlur=0;}
