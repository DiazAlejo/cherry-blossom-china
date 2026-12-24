'use strict';
/* ---------- sites ---------- */
const gy=(x,z)=>groundY(x,z);
// south gate (paifang)
site(31,gy(31,90),90,0,B=>{const X=[-5.6,-3,3,5.6];X.forEach((x,i)=>{const h=i%3?7.2:5.4;B.add('lacq',cyl(.25,.28,h,14),x,h/2,0,RED);B.add('stone',box(1,1,1.7),x,.45,0,0xb8b2a8);B.add('stone',cyl(.42,.5,.3,14),x,1.05,0,GREY);cBox(x,0,.5,.85)});
  B.add('lacq',box(12,.36,.3),0,4.7,0,RED);B.add('paint',box(6.2,1.2,.24),0,5.5,0,GREEN);B.add('lacq',box(6.6,.34,.32),0,6.3,0,RED);frieze(B,[-3.2,0],[3.2,0],6.85);frieze(B,[-6.1,0],[-3,0],5.15);frieze(B,[3,0],[6.1,0],5.15);
  roof(B,rect(8.2,2.8),[[-2.9,.01],[2.9,.01],[2.9,-.01],[-2.9,-.01]],7.35,1.5,{ridge:1,lift:.6});B.T.makeTranslation(-4.75,0,0);roof(B,rect(4,2.2),[[-1,.01],[1,.01],[1,-.01],[-1,-.01]],5.65,1.05,{ridge:1,lift:.45});B.T.makeTranslation(4.75,0,0);roof(B,rect(4,2.2),[[-1,.01],[1,.01],[1,-.01],[-1,-.01]],5.65,1.05,{ridge:1,lift:.45});B.T.identity();
  for(const x of[-4.3,-1.6,1.6,4.3])lant(x,4.5,0,1.15)});
for(const s of[1,-1])plaque(31,gy(31,90)+5.5,90+s*.17,s>0?0:PI,3.7,1.15,'樱花园','CHERRY BLOSSOM CHINA');
// great pagoda on the island
site(ISLE.x,gy(ISLE.x,ISLE.z),ISLE.z,0,B=>pagoda(B,{}));
for(const[x,z,r]of[ISLETS[0]])site(x,H(x,z),z,0,B=>pavilion(B,{n:6,r:3.6,tiers:2}));
site(ISLETS[1][0],H(150,-92),-92,0,B=>pagoda(B,{n:6,r:3,floors:3,fh:3.2}));
// grand hall north of the field, facing it
site(4,gy(4,-76),-76,0,B=>hall(B,{w:17,d:9.5,floors:2,fh:4}));plaque(4,gy(4,-76)+4.55,-70.95,0,3.4,1.05,'映雪堂','SNOW BLOSSOM HALL');
// lookout pavilion
site(HILL.x,gy(HILL.x,HILL.z),HILL.z,PI/6,B=>pavilion(B,{n:6,r:3.5,tiers:2}));
// lantern street: two facing rows of two-storey shops
const shopNames=[['清茶馆','CLEAR TEA HOUSE'],['点心铺','DIM SUM'],['灯笼坊','LANTERN WORKSHOP'],['丝绸庄','SILK MERCHANT'],['面馆','NOODLE HOUSE'],['书画斋','PAINTING STUDIO'],['花酒坊','BLOSSOM WINE']];
[[13,86,PI],[-2,86.4,PI],[-17,86,PI],[-32,85.4,PI],[6,62,0],[-9.5,61.6,0],[-25,61.4,0]].forEach(([x,z,r],i)=>{const y=gy(x,z)-.05;site(x,y,z,r,B=>{hall(B,{w:10.4,d:6.4,floors:2,fh:3.3,plat:.3})
    // stall goods beside the door
    for(const s of[-1,1]){B.add('wood',box(2,.85,.8),s*3.4,.72,3.75,WOOD);cBox(s*3.4,3.75,1,.4,0,1.3);for(let k=0;k<7;k++)B.add('lacq',pick([sph(.1,8,6),cyl(.09,.12,.2,10),box(.2,.14,.2)]),s*3.4-.8+k*.27,1.24,3.75+rr(-.2,.2),pick([RED,CREAM,GREEN,GOLD,0xe58aa6,BLUE]))}});
  const s=r?-1:1;plaque(x,y+3.86,z+s*3.46,r,2.6,.8,...shopNames[i])});
{const nz=[['樱花','CHERRY BLOSSOM',335,190,1],['茶馆','TEA HOUSE',150,40,0],['点心','DIM SUM',28,330,0],['灯笼','LANTERNS',2,45,0],['丝绸','SILK',285,190,0],['面馆','NOODLES',45,350,0],['书画','INK STUDIO',195,320,0],['花酒','BLOSSOM WINE',320,50,1]];
 // projecting signs hang off the shop corners across the street line
 [[18.4,81.2,1],[3.4,81.6,1],[-11.6,81.2,1],[-26.6,80.6,1],[11.4,66.8,0],[-4.1,66.4,0],[-19.6,66.2,0],[-37.4,80.6,1]].forEach(([x,z,s],i)=>neonSign(x,gy(x,z)+5.0,z+(s?-.5:.5),PI/2*(s?1:-1),...nz[i],{arm:.9}));
 neonSign(36.6,gy(36.6,66)+3.4,66,-.5,'夜樱','NIGHT BLOSSOM',330,200,1,{post:1.5});neonSign(26.2,gy(26,79)+3.4,79.5,.35,'春风','SPRING BREEZE',165,320,1,{post:1.5});
 neonSign(45.4,gy(45.4,-13.6)+3.2,-13.4,-.9,'湖心塔','LAKE PAGODA',190,45,0,{post:1.4,w:.85});neonSign(62.6,gy(62.6,55.6)+3.4,55.4,-1.2,'湖畔茶','LAKESIDE TEA',140,30,0,{post:1.4,w:.85})}
// lakeside tea houses on stilts
function teaHouse(cx,cz,r,path){const y=WY+1.02;site(cx,y,cz,r,B=>{const w=12,d=10;B.add('wood',box(w,.16,d),0,-.08,0,0xb98a5e);deck(0,0,w/2,d/2,0);for(let x=-5.6;x<=5.6;x+=2.8)for(const z of[-4.6,-1.5,1.5,4.6])B.add('wood',cyl(.13,.15,3.4,8),x,-1.8,z,DWOOD);
    const P=rect(8.4,6.4);edges(P,(a,b)=>{const L=hypot(b[0]-a[0],b[1]-a[1]),n=Math.round(L/2.8);for(let i=0;i<n;i++)column(B,mix(a[0],b[0],i/n),mix(a[1],b[1],i/n),0,3.2,.14);frieze(B,a,b,3.3);for(const t of[.3,.7])lant(mix(a[0],b[0],t),3.1,mix(a[1],b[1],t),.8)});
    roof(B,rect(11.2,9.2),rect(5.4,3.4),3.7,1.5,{lift:.75});edges(rect(5,3),(a,b)=>wall(B,a,b,5.05,1.15));roof(B,rect(7.4,5.4),[[-1.6,.01],[1.6,.01],[1.6,-.01],[-1.6,-.01]],6.3,1.9,{lift:.6,ridge:1});
    const c=[[-6,-5],[6,-5],[6,5],[-6,5]].map(q=>[q[0]*.985,q[1]*.985]);if(path==='bridge'){rail(B,c[0],[-1.6,c[0][1]],0);rail(B,[1.6,c[0][1]],c[1],0)}else rail(B,c[0],c[1],0);rail(B,c[2],c[3],0);rail(B,c[1],c[2],0);rail(B,c[0],[c[0][0],-2.1],0);rail(B,[c[0][0],2.1],c[3],0);
    for(const[x,z]of[[-2,-1.3],[1.9,1.2],[2,-1.6]]){B.add('wood',cyl(.62,.62,.07,20),x,.74,z,0xa0623a);B.add('wood',cyl(.09,.2,.7,10),x,.36,z,DWOOD);cCirc(x,z,.62,0,.9);B.add('lacq',lathe([[0,0],[.13,0],[.17,.1],[.13,.19],[.05,.21],[.03,.27],[0,.27]],14),x,.775,z,0x3f7d6c);B.bar('lacq',[x+.14,.86,z],[x+.27,.96,z],.03,.018,0x3f7d6c);
      for(let k=0;k<4;k++){const a=k*TAU/4+.5;B.add('lacq',cyl(.045,.03,.06,10),x+cos(a)*.4,.805,z+sin(a)*.4,WHITE);B.add('wood',cyl(.21,.17,.42,12),x+cos(a)*.98,.21,z+sin(a)*.98,0x8a5230);cCirc(x+cos(a)*.98,z+sin(a)*.98,.2,0,.6)}}});
}
teaHouse(74,60,0,'bridge');teaHouse(62,-52,0);
plaque(69.65,WY+1.02+3.32,60,-PI/2,1.9,.55,'听雨轩','RAIN LISTENING TEA');plaque(57.65,WY+1.02+3.32,-52,-PI/2,1.9,.55,'望湖楼','LAKE VIEW TEA');
for(const[x,z]of[[67,60],[55,-52]]){site(x,WY+1.02,z,0,B=>{B.add('wood',box(3.4,.16,4),0,-.08,0,0xb98a5e);deck(0,0,1.7,2,0)})}
// stone arch bridge to the island
{const x0=50.5,x1=98,L=x1-x0,w=5.2,rise=2.9,yA=.1;const top=t=>yA+rise*pow(sin(PI*clamp(t)),.9);
 site((x0+x1)/2,0,-20,0,B=>{const sh=new THREE.Shape(),n=40;sh.moveTo(-L/2,-4);for(let i=0;i<=n;i++)sh.lineTo(-L/2+L*i/n,top(i/n)-.12);sh.lineTo(L/2,-4);
   const arch=(c,r)=>{const h=new THREE.Path();h.moveTo(c+r,-3.9);h.lineTo(c+r,WY-.2);h.absarc(c,WY-.2,r,0,PI,false);h.lineTo(c-r,-3.9);h.closePath();sh.holes.push(h)};arch(0,2.75);arch(-8.2,2.35);arch(8.2,2.35);arch(-15.4,1.6);arch(15.4,1.6);
   const g=new THREE.ExtrudeGeometry(sh,{depth:w,bevelEnabled:false,curveSegments:18});g.translate(0,0,-w/2);B.add('stone',g,0,0,0,0xb5aea3);
   for(const[c,r]of[[0,2.75],[-8.2,2.35],[8.2,2.35],[-15.4,1.6],[15.4,1.6]])for(const s of[-1,1])B.add('stone',new THREE.TorusGeometry(r+.13,.15,6,22,PI),c,WY-.2,s*(w/2),0xcac3b7);
   for(let i=0;i<72;i++){const t=(i+.5)/72,a=top(i/72),b=top((i+1)/72);B.add('stone',box(L/72+.01,.16,w+.3),-L/2+L*t,(a+b)/2-.07,0,i%2?0xc2bcb0:0xb4ada1,0,0,atan2(b-a,L/72))}
   for(const s of[-1,1]){const z=s*(w/2-.02),N=26;for(let i=0;i<=N;i++){const t=i/N,y=top(t);B.add('stone',box(.2,1.15,.2),-L/2+L*t,y+.55,z,0xcfc8bc);B.add('stone',sph(.14,8,6),-L/2+L*t,y+1.24,z,0xcfc8bc);if(i<N){const y2=top((i+1)/N),xm=-L/2+L*(t+.5/N),an=atan2(y2-y,L/N);B.add('stone',box(L/N-.18,.62,.09),xm,(y+y2)/2+.42,z,0xbdb6aa,0,0,an);B.add('stone',box(L/N-.16,.12,.17),xm,(y+y2)/2+.86,z,0xcfc8bc,0,0,an)}if(i%5===2)lant(-L/2+L*t,y+2.62,z-s*.42,.62),B.bar('paint',[-L/2+L*t,y+2.64,z],[-L/2+L*t,y+2.66,z-s*.46],.025,.02,0x2d2528),B.bar('paint',[-L/2+L*t,y+1.2,z],[-L/2+L*t,y+2.7,z],.03,.03,0x2d2528)}cBox(0,z,L/2,.14,-9,9)}
   deck(0,0,L/2,w/2,(u)=>top(u/L+.5),0,'stone')})}
// zigzag timber bridge, tea house to island
{const P=[[74,55.05],[74,44],[84,44],[84,31],[95,31],[95,18],[106,18],[106,6],[112,6],[112,-2.5]],y=WY+1.02,w=3.2;site(0,y,0,0,B=>{for(let i=0;i<P.length-1;i++){const a=P[i],b=P[i+1],hz=a[0]===b[0],L=abs(hz?b[1]-a[1]:b[0]-a[0]),cx=(a[0]+b[0])/2,cz=(a[1]+b[1])/2;
     const first=i===0,last=i===P.length-2,A=first?0:w/2,E=last?0:w/2,sgn=hz?Math.sign(b[1]-a[1]):Math.sign(b[0]-a[0]),len=L+A+E,off=(E-A)/2*sgn,X=cx+(hz?0:off),Z=cz+(hz?off:0),n=Math.round(len/.3);
     for(let k=0;k<n;k++){const t=(k+.5)/n-.5,c=new Col(0xb98a5e).multiplyScalar(rr(.75,1.05));B.add('wood',hz?box(w,.08,.28):box(.28,.08,w),X+(hz?0:t*len),rr(-.045,-.035),Z+(hz?t*len:0),c)}
     deck(X,Z,hz?w/2:len/2,hz?len/2:w/2,0);
     for(const s of[-1,1]){B.add('wood',hz?box(.14,.2,len):box(len,.2,.14),X+(hz?s*w*.42:0),-.17,Z+(hz?0:s*w*.42),DWOOD);
       // the rail stops short on the side where the neighbouring leg joins
       const pv=P[i-1],nx=P[i+2],side=q=>q?Math.sign(hz?q[0]-a[0]:q[1]-a[1]):0,u0=(hz?a[1]:a[0])-sgn*(first?0:(side(pv)===s?-w/2:w/2)),u1=(hz?b[1]:b[0])+sgn*(last?0:(side(nx)===s?-w/2:w/2)),o=(hz?a[0]:a[1])+s*w/2;
       hz?rail(B,[o,u0],[o,u1],0,{c:0x8c3a26,m:'wood'}):rail(B,[u0,o],[u1,o],0,{c:0x8c3a26,m:'wood'})}
     for(let k=0;k<=L;k+=3.2)for(const s of[-1,1])B.add('wood',cyl(.12,.14,3.4,8),hz?a[0]+s*1.3:min(a[0],b[0])+k,-1.8,hz?min(a[1],b[1])+k:a[1]+s*1.3,DWOOD);}})}
// walled ornamental garden with moon gate, pond, rocks and pavilion
site(-81,gy(-81,10),10,0,B=>{const W=17.5,Dz=18;const seg=(a,b)=>{const L=hypot(b[0]-a[0],b[1]-a[1]),r=atan2(-(b[1]-a[1]),b[0]-a[0]),x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;B.add('stone',box(L,3.4,.4),x,1.2,z,WHITE,0,r);B.add('stone',box(L,.5,.5),x,.1,z,0x77736d,0,r);cBox(x,z,L/2,.25,-3,3,r);
     B.T.compose(new V3(x,2.85,z),new Q4().setFromAxisAngle(UP,r),ONE);roof(B,rect(L+.3,1.3),[[-L/2,.01],[L/2,.01],[L/2,-.01],[-L/2,-.01]],0,.42,{lift:.12,plain:1,eave:0x4b4d52});B.T.identity();
     for(let i=2;i<L-2;i+=4.4){const t=i/L;B.add('glow',cyl(.55,.55,.44,8),mix(a[0],b[0],t),1.55,mix(a[1],b[1],t),0xcfd8cf,PI/2,0,r)}};
   seg([-W,-Dz],[W,-Dz]);seg([-W,Dz],[W,Dz]);seg([-W,-Dz],[-W,Dz]);seg([W,-Dz],[W,-3.4]);seg([W,3.4],[W,Dz]);
   const sh=new THREE.Shape();sh.moveTo(-3.5,-.7);sh.lineTo(3.5,-.7);sh.lineTo(3.5,4.3);sh.lineTo(-3.5,4.3);sh.closePath();const ho=new THREE.Path();ho.moveTo(-.95,-.5);ho.lineTo(-.95,.35);ho.absarc(0,1.82,1.75,PI*1.5-.57,-PI/2+.57,true);ho.lineTo(.95,-.5);ho.closePath();sh.holes.push(ho);const g=new THREE.ExtrudeGeometry(sh,{depth:.5,bevelEnabled:false,curveSegments:40});g.translate(0,0,-.25);B.add('stone',g,W,0,0,WHITE,0,PI/2);
   for(const s of[-1,1])B.add('stone',new THREE.TorusGeometry(1.82,.1,8,44),W+s*.25,1.82,0,0x77736d,0,PI/2);B.T.compose(new V3(W,4.25,0),new Q4().setFromAxisAngle(UP,PI/2),ONE);roof(B,rect(7.8,1.9),[[-3.1,.01],[3.1,.01],[3.1,-.01],[-3.1,-.01]],0,.9,{lift:.4,ridge:1});B.T.identity();
   cBox(W,-2.25,.3,1.25,-1,6);cBox(W,2.25,.3,1.25,-1,6);lant(W+.6,3.95,-2.4,.8);lant(W+.6,3.95,2.4,.8);
   for(let a=0;a<TAU;a+=.27){const r=rr(5.5,6),x=2+cos(a)*r*1.15,z=7.5+sin(a)*r*.82;B.add('stone',rockGeo,x,.05,z,0x9a948b,R(),R()*6,R(),[rr(.4,.7),rr(.35,.7),rr(.4,.7)])}cCirc(2,7.5,5.3,-2,1.2);cCirc(5,7.5,4.3,-2,1.2);cCirc(-1,7.5,4.3,-2,1.2);
   for(const[x,z,s,h]of[[-12,-13,1.5,3.6],[-9.8,-14.4,1.1,2.5],[-13.8,-11,1,2.1],[12.4,13.6,1.3,2.8],[10.6,15,.9,1.8]]){B.add('stone',rockGeo,x,h*.42,z,0xa8a39a,rr(-.2,.2),R()*6,rr(-.2,.2),[s*.75,h*.62,s*.6]);B.add('stone',rockGeo,x+s*.4,h*.75,z,0xa8a39a,.4,R()*6,.5,[s*.5,h*.33,s*.42]);cCirc(x,z,s*.8,-2,4)}
   for(const[x,z]of[[13.5,-4.6],[13.5,4.6],[-6.5,1.2],[6,-9]]){B.add('stone',cyl(.18,.26,.9,8),x,.45,z,GREY);B.add('stone',cyl(.42,.3,.14,8),x,.95,z,GREY);B.add('lamp',box(.34,.32,.34),x,1.18,z,0xffe0b0);for(const[i,j]of[[-1,-1],[1,-1],[1,1],[-1,1]])B.add('stone',box(.07,.34,.07),x+i*.2,1.18,z+j*.2,GREY);B.add('stone',cyl(.06,.52,.32,8),x,1.5,z,0x827d75);B.add('stone',sph(.09,8,6),x,1.72,z,GREY);cCirc(x,z,.4,-1,2)}
   for(const[x,z]of[[-10,0],[9,-13],[-3,-14.5]]){B.add('lacq',lathe([[0,0],[.42,0],[.55,.3],[.6,.52],[.66,.55],[.55,.5],[0,.46]],18),x,.05,z,0x2f5f86);cCirc(x,z,.62,-1,2)}});
site(-86,gy(-86,3),1,0,B=>pavilion(B,{n:4,r:3.3,tiers:1,h:3}));
const pondMat=Std({color:0x1c3a3a,roughness:.06,metalness:.1},'pond',s=>{s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D uNoise;uniform float uTime;').replace('#include <normal_fragment_maps>','vec2 pn=texture2D(uNoise,vFogW.xz*.12+uTime*.01).rg+texture2D(uNoise,vFogW.xz*.17-uTime*.013).gr-1.;normal=normalize(normal+(viewMatrix*vec4(pn.x*.25,0.,pn.y*.25,0.)).xyz);')});
{const g=new THREE.CircleGeometry(1,40).rotateX(-PI/2),m=new THREE.Mesh(g,pondMat);m.scale.set(6.5,1,4.7);m.position.set(-79,gy(-79,17.5)+.09,17.5);scene.add(m)}
{ // bamboo inside the garden wall, lotus on the lake, two moored boats
  const L=[];for(let i=0;i<150;i++){const x=rr(-97,-86),z=rr(19,26.5);L.push([x,z])}const st=cyl(.035,.05,7,6).translate(0,3.5,0),I=new THREE.InstancedMesh(st,Std({color:0x7d9a4a,roughness:.45}),L.length),lf=blank(),c0=new V3(0,3,0);for(let i=0;i<20;i++)card(lf,new V3(rr(-.7,.7),rr(2.6,7.2),rr(-.7,.7)),.36,c0,4);const J=new THREE.InstancedMesh(toGeo(lf),leafMat,L.length);
  L.forEach(([x,z],i)=>{const m=new M4().compose(new V3(x,groundY(x,z),z),new Q4().setFromEuler(new Euler(rr(-.09,.09),R()*6,rr(-.09,.09))),new V3(1,rr(.7,1.1),1));I.setMatrixAt(i,m);J.setMatrixAt(i,m);J.setColorAt(i,GREENS[2])});I.castShadow=J.castShadow=true;scene.add(I,J);cBox(-91.5,22.8,5.8,4);
  const P=[];for(let i=0;i<2600&&P.length<420;i++){const z=rr(-85,88),x=shoreX(z)+rr(4.5,13);if(fbm(x*.09,z*.09+3,2)<.52||abs(z+20)<5||abs(z-60)<8||abs(z+52)<7||(x>71&&x<77&&z>42&&z<66))continue;P.push([x,z,rr(.28,.62)])}
  const pg=new THREE.CircleGeometry(1,18,.16,TAU-.32).rotateX(-PI/2),pI=new THREE.InstancedMesh(pg,Std({color:0x3f6d3a,roughness:.55,side:THREE.DoubleSide}),P.length);P.forEach(([x,z,s],i)=>{pI.setMatrixAt(i,new M4().compose(new V3(x,WY+.03+R()*.015,z),new Q4().setFromAxisAngle(UP,R()*TAU),new V3(s,s,s)));pI.setColorAt(i,new Col().setHSL(.27+R()*.06,.35,.42+R()*.25))});pI.receiveShadow=true;scene.add(pI);
  const F=P.filter((_,i)=>i%7===0),fg=new Build();for(let k=0;k<2;k++)for(let i=0;i<8;i++){const a=i*TAU/8+k*.4,t=k?.35:.8;fg.add('a',sph(.13,6,5),cos(a)*.1*(k?.6:1.2),.32,sin(a)*.1*(k?.6:1.2),k?0xffd7e2:0xff9fbd,sin(a)*t,0,-cos(a)*t,[.42,1.1,.42])}fg.add('a',cyl(.015,.015,.3,5),0,.12,0,0x5d7a3a);
  const fI=new THREE.InstancedMesh(fg.geo('a'),MAT.lacq,F.length);F.forEach(([x,z],i)=>fI.setMatrixAt(i,new M4().makeTranslation(x+.3,WY,z+.2)));fI.castShadow=true;scene.add(fI);
  for(const[x,z,r]of[[72,36,.5],[66,-30,-.4],[84,-66,1.2]])site(x,WY+.02,z,r,B=>{const n=16,hw=t=>.78*pow(1-pow(abs(t),2.6),.7),yy=t=>.34+.42*pow(abs(t),3);const g=gridGeo(n,6,(u,v)=>{const t=u*2-1,s=v*2-1,b=hw(t*.985);return[t*2.9,mix(-.22,yy(t),pow(abs(s),2.2)),s*b]});g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2).map((_,i)=>i%2?g.attributes.position.getY(i>>1)*2:g.attributes.position.getX(i>>1)*.6),2));B.add('hull',g,0,0,0,0x8a5836);
    for(const X of[-1,0,1])B.add('wood',box(.3,.05,1.3),X*1.1,.2,0,0xb98a5e);const pt=[-1,1];for(const X of pt)for(const s of pt)B.bar('lacq',[X*.95,.1,s*.62],[X*.95,1.75,s*.62],.035,.035,RED);B.add('hull',new THREE.CylinderGeometry(1.05,1.05,2.4,16,1,true,PI/2-1.0,2.0).rotateZ(PI/2).rotateX(-PI/2),0,1.1,0,0x9a7a4c);lant(1.6,1.3,0,.45)})}
/* ================= lanterns ================= */
{ // posts along the main paths, strings over lantern street
  const B=new Build();const post=(x,z,r)=>{const y=gy(x,z);if(pathAt(x,z)>.3||!roomy(x,z,.9))return;B.bar('lacq',[x,y-.2,z],[x,y+3.1,z],.075,.06,DRED);B.bar('lacq',[x,y+2.95,z],[x+cos(r)*.75,y+3.05,z-sin(r)*.75],.035,.03,DRED);B.add('stone',cyl(.16,.22,.35,8),x,y+.1,z,GREY);cCirc(x,z,.14,-20,20);lanterns.push([x+cos(r)*.7,y+3.0,z-sin(r)*.7,1])};
  for(const P of[PATHS[0],PATHS[1],PATHS[2],PATHS[4],PATHS[5],PATHS[7],PATHS[8]])P.pts.forEach((q,i)=>{if(i%13!==6||i>P.pts.length-3)return;const b=P.pts[i+1],l=hypot(b.x-q.x,b.z-q.z)||1,nx=-(b.z-q.z)/l,nz=(b.x-q.x)/l,sd=(i/13|0)%2?1:-1,o=P.w/2+.55;post(q.x+nx*o*sd,q.z+nz*o*sd,atan2(nz*sd,-nx*sd))});
  for(let x=-36;x<=22;x+=5.8){const a=[x,gy(x,70)+5.1,69.3],b=[x+1.6,gy(x,79)+5.1,79],n=7;let p=a;for(let i=1;i<=12;i++){const t=i/12,q=[mix(a[0],b[0],t),mix(a[1],b[1],t)-sin(PI*t)*.7,mix(a[2],b[2],t)];B.bar('paint',p,q,.012,.012,0x1a1214,3);p=q}
    for(let i=0;i<n;i++){const t=(i+.5)/n;lanterns.push([mix(a[0],b[0],t),mix(a[1],b[1],t)-sin(PI*t)*.7,mix(a[2],b[2],t),rr(.62,.85)])}
    for(const e of[a,b]){B.bar('lacq',[e[0],gy(e[0],e[2])-.2,e[2]],[e[0],e[1]+.1,e[2]],.075,.06,DRED);cCirc(e[0],e[2],.12)}}
  stash(B)}
const lanternMat=Std({vertexColors:true,roughness:.55},'lantern',s=>{s.uniforms.uSwayN={value:1};s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime;uniform vec3 uWind;varying float vL;')
  .replace('#include <begin_vertex>',`#include <begin_vertex>
  vL=step(.5,uv.x);{float p=instanceMatrix[3][0]*1.7+instanceMatrix[3][2]*2.3,k=.05+.055*length(uWind);float ax=sin(uTime*1.5+p)*k+uWind.x*.035,az=cos(uTime*1.23+p*1.4)*k+uWind.z*.035;transformed.x+=-position.y*ax;transformed.z+=-position.y*az;transformed.y+=position.y*-.5*(ax*ax+az*az);}`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uGlow;varying float vL;').replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=vL*vColor*vec3(1.6,1.,.7)*uGlow*(1.05+.35*sin(vFogW.y*1.3));')});
const lanternGeo=(rings,seg)=>{const prof=[];for(let i=0;i<=rings;i++){const t=i/rings,a=(t-.5)*PI;prof.push([.13+.225*pow(max(cos(a),0),.8),-.76+t*.56])}
  const g=new Build(),body=lathe(prof,seg),p=body.attributes.position;if(seg>12)for(let i=0;i<p.count;i++){const a=atan2(p.getZ(i),p.getX(i)),k=1-.035*abs(cos(a*12));p.setX(i,p.getX(i)*k);p.setZ(i,p.getZ(i)*k)}
  const tag=(ge,v)=>{const u=ge.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,v,0);return ge},z=ge=>tag(ge,0),c=max(6,seg*.66|0);g.add('a',tag(body,1),0,0,0,0xe0241a);
  g.add('a',z(cyl(.14,.14,.05,c)),0,-.2,0,GOLD).add('a',z(cyl(.14,.14,.05,c)),0,-.77,0,GOLD).add('a',z(cyl(.02,.045,.34,c>>1)),0,-1,0,0xc9382c);if(seg>12)g.add('a',z(cyl(.008,.008,.2,4)),0,-.1,0,0x2a1a18).add('a',z(sph(.032,8,6)),0,-.82,0,GOLD);return g.geo('a')};
const lanternI=[[14,24],[5,9]].map(a=>{const I=new THREE.InstancedMesh(lanternGeo(...a),lanternMat,lanterns.length);I.castShadow=true;I.frustumCulled=false;scene.add(I);return I});
const lanternM=lanterns.map(([x,y,z,s],i)=>({x,z,m:new M4().compose(new V3(x,y,z),new Q4().setFromAxisAngle(UP,i),new V3(s,s,s))}));
lodHooks.push(p=>{const n=[0,0];for(const l of lanternM){const k=(l.x-p.x)**2+(l.z-p.z)**2<256?0:1;lanternI[k].setMatrixAt(n[k]++,l.m)}lanternI.forEach((I,k)=>{I.count=n[k];I.instanceMatrix.needsUpdate=true})});
const lampL=[0,1].map(()=>{const l=new THREE.PointLight(0xff8a4a,0,13,1.6);scene.add(l);return l});
