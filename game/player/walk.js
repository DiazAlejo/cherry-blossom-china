'use strict';
const PLACES=[[31,90,12,'南门','South gate'],[4,-70,17,'映雪堂','Snow Blossom Hall'],[-10,74,25,'灯笼街','Lantern street'],[-81,10,19,'月门园','Moon gate garden'],[-62,-58,10,'望春亭','Spring lookout'],[116,-20,17,'湖心塔','Lake pagoda'],[74,60,9,'听雨轩','Rain listening tea house'],[62,-52,9,'望湖楼','Lake view tea house'],[74,-20,20,'虹桥','Rainbow bridge'],[95,28,16,'九曲桥','Nine-turn bridge']];
let placeNow=null;
function wishDir(){let f=held('forward')-held('back'),r=held('right')-held('left');const l=hypot(f,r)||1;f/=l;r/=l;return[-sin(me.yaw)*f+cos(me.yaw)*r,-cos(me.yaw)*f-sin(me.yaw)*r,f,r]}
function canStand(x,z,y){const[f,k]=floorAt(x,z,y);if(!inBounds(x,z))return false;return k?true:f>WY+.22&&f-y<.62}
function moveBody(b,dt,rad=.34){const n=max(1,Math.ceil(hypot(b.vx,b.vz)*dt/.12));for(let i=0;i<n;i++){const p={x:b.x+b.vx*dt/n,z:b.z+b.vz*dt/n};pushOut(p,rad,b.y);if(canStand(p.x,p.z,b.y)){b.x=p.x;b.z=p.z}else{const a={x:p.x,z:b.z},c={x:b.x,z:p.z};pushOut(a,rad,b.y);pushOut(c,rad,b.y);if(canStand(a.x,a.z,b.y)){b.x=a.x;b.z=a.z}else if(canStand(c.x,c.z,b.y)){b.x=c.x;b.z=c.z}else break}}
  const[f,k]=floorAt(b.x,b.z,b.y);b.kind=k??(pathAt(b.x,b.z)>.5?'stone':'grass');return f}
function walk(dt){const on=app.active,[wx,wz]=on?wishDir():[0,0],sp=held('sprint')?5.6:2.9;me.vx=damp(me.vx,wx*sp,PACE,dt);me.vz=damp(me.vz,wz*sp,PACE,dt);const ox=me.x,oz=me.z;const f=moveBody(me,dt);me.y=damp(me.y,f,14,dt);if(abs(me.y-f)>1.5)me.y=f;
  const v=hypot(me.x-ox,me.z-oz)/max(dt,1e-3);me.bobA=damp(me.bobA,min(v/3.2,1.35),7,dt);me.bob+=min(v,7)*dt*(v>4?1.05:1.32);const st=floor(me.bob/1.0);if(st!==me.step&&v>.6){me.step=st;audio?.foot(me.kind,min(v/3.5,1.3))}
  const a=me.bob*PI;cam.position.set(me.x+cos(me.yaw)*cos(a)*.022*me.bobA,me.y+1.66+abs(sin(a))*.05*me.bobA-.02*me.bobA,me.z-sin(me.yaw)*cos(a)*.022*me.bobA);cam.rotation.set(me.pitch,me.yaw,cos(a)*.0028*me.bobA);
  let p=null;if(on)for(const q of PLACES)if(hypot(me.x-q[0],me.z-q[1])<q[2]){p=q;break}if(p!==placeNow){placeNow=p;const e=$('#place');e.style.opacity=p?1:0;if(p){e.children[0].textContent=p[3];e.children[1].textContent=p[4]}}}
