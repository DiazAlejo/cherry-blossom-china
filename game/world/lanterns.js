'use strict';
/* ---------- paper lanterns ---------- */
const lanternGeo=(rings,seg)=>{const prof=[];for(let i=0;i<=rings;i++){const t=i/rings,a=(t-.5)*PI;prof.push([.13+.225*pow(max(cos(a),0),.8),-.76+t*.56])}
  const g=new Build(),body=lathe(prof,seg),p=body.attributes.position;if(seg>12)for(let i=0;i<p.count;i++){const a=atan2(p.getZ(i),p.getX(i)),k=1-.035*abs(cos(a*12));p.setX(i,p.getX(i)*k);p.setZ(i,p.getZ(i)*k)}
  const tag=(ge,v)=>{const u=ge.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,v,0);return ge},z=ge=>tag(ge,0),c=max(6,seg*.66|0);g.add('a',tag(body,1),0,0,0,0xe0241a);
  g.add('a',z(cyl(.14,.14,.05,c)),0,-.2,0,GOLD).add('a',z(cyl(.14,.14,.05,c)),0,-.77,0,GOLD).add('a',z(cyl(.02,.045,.34,c>>1)),0,-1,0,0xc9382c);if(seg>12)g.add('a',z(cyl(.008,.008,.2,4)),0,-.1,0,0x2a1a18).add('a',z(sph(.032,8,6)),0,-.82,0,GOLD);return g.geo('a')};
// Vertex shader lines after <begin_vertex>: each lantern swings from its rope in its own time, and vL is 1 on the paper, 0 on caps and tassel. Needs uTime, uWind and the varying vL
const LANTERN_SWAY=`vL=step(.5,uv.x);{float p=instanceMatrix[3][0]*1.7+instanceMatrix[3][2]*2.3,k=.05+.055*length(uWind);float ax=sin(uTime*1.5+p)*k+uWind.x*.035,az=cos(uTime*1.23+p*1.4)*k+uWind.z*.035;transformed.x+=-position.y*ax;transformed.z+=-position.y*az;transformed.y+=position.y*-.5*(ax*ax+az*az);}`;
// Lanterns hung at points [x,y,z,scale]: one detailed set within 16 m of the eye and one plain set beyond, shared out by near(eye)
function hangLanterns(points,mat){
  const sizes=[[14,24],[5,9]].map(a=>{const I=new THREE.InstancedMesh(lanternGeo(...a),mat,points.length);I.castShadow=true;I.frustumCulled=false;return I});
  const at=points.map(([x,y,z,s],i)=>({x,z,m:new M4().compose(new V3(x,y,z),new Q4().setFromAxisAngle(UP,i),new V3(s,s,s))}));
  return{sizes,near(p){const n=[0,0];for(const l of at){const k=(l.x-p.x)**2+(l.z-p.z)**2<256?0:1;sizes[k].setMatrixAt(n[k]++,l.m)}sizes.forEach((I,k)=>{I.count=n[k];I.instanceMatrix.needsUpdate=true})}}}
