'use strict';
/* ================= match ================= */
const vmCam=new THREE.PerspectiveCamera(56,1,.01,6);
const VIEW={pos:new V3(),shadow:0,slack:0,live:false,reflEvery:0,vm:null,sat:1},fieldView=(reflEvery,vm,sat)=>{const o=VIEW;o.pos.set(0,0,0);o.shadow=31;o.slack=1;o.live=true;o.reflEvery=reflEvery;o.vm=vm;o.sat=sat;return o};
const game={on:false,skill:1,chars:[],you:null,phase:'idle',t:0,clock:180,score:[0,0],feedN:0,
 lookScale:()=>gun.ads>.5?cam.fov/70*.9*settings.aim:1,
 make(){for(let t=0;t<2;t++)for(let i=0;i<SIDE;i++)this.chars.push(new Char(t,i));this.you=this.chars[0];this.you.wear(settings.vest);this.chars.forEach(c=>c.show(false))},
 show(v){if(!v)net?.close();if(v&&!this.chars.length)this.make();this.chars.forEach(c=>c.show(v));gate.visible=dartI.visible=trailI.visible=v;gate.solid.on=v;if(v){this.saved={x:me.x,y:me.y,z:me.z,yaw:me.yaw,pitch:me.pitch,moved:me.moved};if(!this.on){this.newPoint(true)}else this.restore?.()}else{this.keep={x:me.x,y:me.y,z:me.z,yaw:me.yaw,pitch:me.pitch};Object.assign(me,this.saved,{vx:0,vz:0});for(const g of vmG)g.g.visible=false;hands.R.g.visible=hands.L.g.visible=false}},
 restore(){Object.assign(me,this.keep)},
 enter(){if(!this.on){this.on=true;this.score=[0,0];this.newPoint()}online.join();hud()},
 newPoint(demo){clearDarts();this.phase=demo?'idle':'count';this.t=5.99;this.clock=180;flag.home();
  for(const c of this.chars){const d=TEAM[c.team].dir;Object.assign(c,{x:-d*(FX-1.15),z:[0,-2.2,2.2][c.i],y:0,vx:0,vz:0,yaw:d>0?-PI/2:PI/2,pitch:0,crouch:0,kneel:0,prone:0,slide:0,air:0,land:0,lean:0,out:false,outT:0,ready:.2,rel:0,mag:LOAD,pump:0,path:null,mode:'go',tm:0,seen:null,shots:0,spot:null,cy:0,think:Math.random()*.2,adv:rr(9,18),leanT:0,st:'stand',react:0,duck:0,flagPath:false,last:null,wantYaw:null,wantPitch:null});c.ghost(false)}
  const y=this.you;Object.assign(me,{x:y.x,z:y.z,y:0,vx:0,vz:0,yaw:-PI/2,pitch:0});stance.reset();this.you.ghost(!demo);this.spec=null;gun.refill();$('#out').style.opacity=0;big('');this.lastN=6;hud()},
 key(k){if(this.phase==='over'){if(k==='Enter'||k==='KeyR'){this.score=[0,0];this.newPoint()}return}
  if(this.you.out){if(k==='Space')this.nextSpec();return}
  if(k==='Space')stance.jump();else if(k==='Enter')gun.press();else if(k==='KeyR')gun.reload();else if(k==='KeyC')stance.crouch();else if(k==='KeyX')stance.set(stance.st==='kneel'?'stand':'kneel');else if(k==='KeyZ')stance.set(stance.st==='prone'?'crouch':'prone');else if(k==='KeyF')this.grab(this.you);else if(k==='Digit1')gun.swap(0);else if(k==='Digit2')gun.swap(1);else if(k==='Digit3')gun.swap(2)},
 alive(t){let n=0;for(const c of this.chars)if(c.team===t&&!c.out)n++;return n},
 grab(c){if(net||this.phase!=='live'||flag.state!=='centre'||hypot(c.x,c.z)>2.15)return false;flag.state='carried';flag.by=c;feed(`${c.name} pulled the flag`,c.team);audio?.ui(660,.18,.25);audio?.ui(990,.25,.2);return true},
 hitChar(c,d){if(net||c.out||this.phase!=='live')return;c.out=true;c.mode='off';c.offT=0;const by=d.by,dist=hypot(d.from.x-c.x,d.from.z-c.z);if(flag.by===c){flag.home();feed('The flag is back at centre',c.team)}
  feed(`${by.name} tagged ${c.name} from ${dist.toFixed(0)} m`,by.team);if(by===this.you){hitMark();audio?.ui(1320,.09,.28);audio?.ui(1760,.14,.22);this.tags=(this.tags||0)+1}
  if(c===this.you){big('You are out',`${by.name} got you from ${dist.toFixed(0)} m`);$('#out').style.opacity=1;this.downT=1.7;gun.lower=1;gun.q=0}hud()},
 go(){this.phase='live';big('Go','');audio?.horn(.7);clearTimeout(big.t);big.t=setTimeout(()=>big(''),700)},
 win(t,why){if(this.phase!=='live')return;this.phase='won';this.t=4.2;clearTimeout(big.t);audio?.horn(1.1);if(t===null)big('No point',why);else{this.score[t]++;audio?.chord(t===0);const f=this.score[t]>=4;big(f?`${TEAM[t].name} take the match`:`Point to the ${TEAM[t].name.split(' ')[1]}`,f?`${this.score[0]} to ${this.score[1]}`:why);if(f)this.t=1e9,this.phase='over',tip('Press Enter for a new match')}hud()},
 nextSpec(){const L=this.chars.filter(c=>c.team===0&&!c.out);if(!L.length)return;this.spec=L[(L.indexOf(this.spec)+1)%L.length]},
 frame(dt){const live=app.active&&this.on;U.dummy;flagWave(U.uTime.value);if(live){if(net){online.tick(dt);stepDarts(dt)}else this.tick(dt);this.hudT=(this.hudT||0)-dt;if(this.hudT<0){this.hudT=.1;hud();drawMap()}}
  if(this.on)drawDarts();else{for(const c of this.chars)c.pose(dt)}
  if(flag.state==='carried'&&flag.by){const c=flag.by;flag.g.position.set(c.x+sin(c.yaw)*.25,(c.prone>.5?.6:1.55),c.z+cos(c.yaw)*.25);flag.g.rotation.y=c.yaw+PI/2}
  flag.g.updateMatrixWorld();
  if(!this.on){const a=U.uTime.value*.05;cam.position.set(sin(a)*27-6,7.5,17+cos(a)*3);cam.lookAt(2,0,-3);setFov(60);return fieldView(4,null,1)}
  this.camera(dt);return fieldView(8,!this.you.out&&this.phase!=='idle'?vmCam:null,this.you.out?.75:1)},
 tick(dt){this.t-=dt;if(this.phase==='count'){const n=floor(this.t);if(n!==this.lastN){this.lastN=n;if(n>0){big(String(n),'Off the break in');audio?.ui(520,.1,.25)}}if(this.t<=1){this.go();for(const c of this.chars)if(c!==this.you)brain.open(c)}}
  else if(this.phase==='live'){this.clock-=dt;if(this.clock<=0){this.clock=0;const a=this.alive(0),b=this.alive(1);this.win(a===b?null:a>b?0:1,a===b?'Time: both sides level':'Time: more players left standing')}const f=flag.by;if(f){const d=TEAM[f.team].dir;if(d*f.x>FX-2.6&&abs(f.z)<3)this.win(f.team,`${f.name} hung the flag`)}}
  else if(this.phase==='won'&&this.t<=0)this.newPoint();
  if(!this.on)return;
  player(dt);for(const c of this.chars)if(c!==this.you){c.out?walkOff(c,dt):brain.tick(c,dt);c.pose(dt)}
  separate(this.chars,this.you);stepDarts(dt);
  // counted after every dart of the frame has landed, so two last players tagging each other is a draw
  if(this.phase==='live'){const a=this.alive(0),b=this.alive(1);if(!a||!b)this.win(a?0:b?1:null,a||b?'Field cleared':'Both sides went out together')}},
 camera(dt){const y=this.you;if(!y.out||this.downT>0){if(y.out)this.downT-=dt;const h=stance.h-(y.out?.25*ss(1.7,1.2,this.downT):0),L=stance.lean*.46;let cx=me.x+cos(me.yaw)*L,cz=me.z-sin(me.yaw)*L;for(let k=0;k<6&&bunkerHit(cx,h-.05,cz);k++){cx=mix(cx,me.x,.3);cz=mix(cz,me.z,.3)}
   const a=me.bob*PI;cam.position.set(cx+cos(me.yaw)*cos(a)*.016*me.bobA,me.y+stance.hop-.1*stance.land+h+abs(sin(a))*.045*me.bobA-abs(stance.lean)*.07,cz-sin(me.yaw)*cos(a)*.016*me.bobA);cam.rotation.set(clamp(me.pitch+gun.kickP*.02,-1.5,1.5),me.yaw,-stance.lean*.16+cos(a)*.003*me.bobA+(y.out?-.18*ss(1.7,1,this.downT):0));setFov(mix(settings.fov+4*gun.run,BL[gun.id].ads,ss(0,1,gun.ads)))}
  else{if(!this.spec||this.spec.out)this.nextSpec();$('#out').style.opacity=0;const s=this.spec;if(s){if(!this.wasOut){this.wasOut=true;this.you.ghost(false);if(this.phase==='live')big('')}tip(`Watching ${s.name}. Click for the next teammate.`);const k=2.7,tx=s.x+sin(s.yaw)*k+cos(s.yaw)*.6,tz=s.z+cos(s.yaw)*k-sin(s.yaw)*.6;_v3.set(clamp(tx,-NX+.3,NX-.3),s.prone>.5?1.35:2.05,clamp(tz,-NZ+.3,NZ-.3));this.specPos=(this.specPos??_v3.clone()).lerp(_v3,1-exp(-6*dt));cam.position.copy(this.specPos);cam.rotation.set(-.13,cam.rotation.y+angDiff(cam.rotation.y,s.yaw)*(1-exp(-5*dt)),0);setFov(66)}if(app.mouse&1){app.mouse&=~1;this.nextSpec()}}
  if(!y.out){if(this.wasOut)this.wasOut=false;this.specPos=null;if(this.phase!=='over')tip(this.phase==='live'&&!net&&flag.state==='centre'&&hypot(me.x,me.z)<2.15?'F  take the flag':flag.by===y?'Carry it to the Herons start station':'')}
  gun.draw(dt)}};
const setFov=f=>{if(abs(cam.fov-f)>.01){cam.fov=f;cam.updateProjectionMatrix()}};
function separate(L,you){for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(a.out||b.out)continue;const dx=b.x-a.x,dz=b.z-a.z,d=hypot(dx,dz);if(d<.6&&d>.001){const k=(.6-d)/d*.5;if(a!==you){a.x-=dx*k;a.z-=dz*k}if(b!==you){b.x+=dx*k;b.z+=dz*k}}}}
const stepTo={x:0,z:0};
function step2(c,dt,rad=.32){const p=stepTo;p.x=c.x+c.vx*dt;p.z=c.z+c.vz*dt;pushOut(p,rad,0);c.x=clamp(p.x,-NX+.4,NX-.4);c.z=clamp(p.z,-NZ+.4,NZ-.4)}
function walkOff(c,dt){c.offT+=dt;c.outT=damp(c.outT,c.offT<9?1:0,5,dt);c.ready=damp(c.ready,0,5,dt);c.crouch=damp(c.crouch,0,5,dt);c.kneel=damp(c.kneel,0,6,dt);c.slide=damp(c.slide,0,8,dt);c.air=damp(c.air,0,8,dt);c.land=damp(c.land,0,8,dt);c.prone=damp(c.prone,0,4,dt);c.lean=damp(c.lean,0,6,dt);const tz=(c.z>=0?1:-1)*(FZ+1.25),tx=-TEAM[c.team].dir*(9+c.i*1.5);if(!c.path){const e={x:clamp(c.x-TEAM[c.team].dir*2,-FX+1,FX-1),z:Math.sign(tz)*(FZ-.4)};c.path=[...findPath(c,e),{x:e.x,z:tz},{x:tx,z:tz}]}
  if(c.offT<.7){c.vx*=.9;c.vz*=.9;return}const g=c.path[0];if(!g){c.vx=c.vz=0;c.yaw+=angDiff(c.yaw,tz>0?0:PI)*min(1,dt*3);c.outT=damp(c.outT,0,5,dt);return}const dx=g.x-c.x,dz=g.z-c.z,d=hypot(dx,dz);if(d<.3){c.path.shift();return}c.vx=damp(c.vx,dx/d*2,6,dt);c.vz=damp(c.vz,dz/d*2,6,dt);c.yaw+=angDiff(c.yaw,atan2(-dx,-dz))*min(1,dt*6);step2(c,dt)}
