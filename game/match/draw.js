'use strict';
/* ================= match drawing ================= */
const vmCam=new THREE.PerspectiveCamera(56,1,.01,6);
const VIEW={pos:new V3(),shadow:0,slack:0,live:false,reflEvery:0,vm:null,sat:1},fieldView=(reflEvery,vm,sat)=>{const o=VIEW;o.pos.set(0,0,0);o.shadow=31;o.slack=1;o.live=true;o.reflEvery=reflEvery;o.vm=vm;o.sat=sat;return o};
const setFov=f=>{if(abs(cam.fov-f)>.01){cam.fov=f;cam.updateProjectionMatrix()}};
game.lookScale=()=>gun.ads>.5?cam.fov/70*.9*settings.aim:1;
const matchMake=game.make.bind(game);
game.make=function(){matchMake();this.chars.forEach(c=>c.show(false))};
const matchShow=game.show.bind(game);
game.show=function(v){matchShow(v);this.chars.forEach(c=>c.show(v));gate.visible=dartI.visible=trailI.visible=v;gate.solid.on=v;if(!v){for(const g of vmG)g.g.visible=false;hands.R.g.visible=hands.L.g.visible=false}};
game.frame=function(dt){const live=app.active&&this.on;if(live){if(net){online.tick(dt);stepDarts(dt)}else{this.tick(dt);for(const c of this.chars)if(c!==this.you||this.filmed)c.pose(dt);moveBells(this.chars)}hearSteps(this.chars,this.you);this.hudT=(this.hudT||0)-dt;if(this.hudT<0){this.hudT=.1;hud()}}
  if(this.on)drawDarts();else{for(const c of this.chars)c.pose(dt)}
  if(!this.on)return fieldView(4,null,1);  // only while the shaders are built: a menu covers every other time
  this.camera(dt);return fieldView(8,!this.you.out&&this.phase!=='idle'&&!this.filmed?vmCam:null,this.you.out&&!this.filmed?.75:1)};
// once the match is over the tip says how to start another, and stays
game.prompt=function(text){if(this.phase!=='over')tip(text)};
game.camera=function(dt){const y=this.you;if(this.filmed)return this.film();if(y.climb!=null)return this.climbView(dt);if(!y.out||this.downT>0){if(y.out)this.downT-=dt;const h=stance.h-(y.out?.25*ss(1.7,1.2,this.downT):0),L=stance.lean*.46;let cx=me.x+cos(me.yaw)*L,cz=me.z-sin(me.yaw)*L;for(let k=0;k<6&&bunkerHit(cx,h-.05,cz);k++){cx=mix(cx,me.x,.3);cz=mix(cz,me.z,.3)}
   const a=me.bob*PI;cam.position.set(cx+cos(me.yaw)*cos(a)*.016*me.bobA,me.y+stance.hop-.1*stance.land+h+abs(sin(a))*.045*me.bobA-abs(stance.lean)*.07,cz-sin(me.yaw)*cos(a)*.016*me.bobA);cam.rotation.set(clamp(me.pitch+gun.kickP*.02,-1.5,1.5),me.yaw,-stance.lean*.16+cos(a)*.003*me.bobA+(y.out?-.18*ss(1.7,1,this.downT):0));setFov(mix(settings.fov+4*gun.run,BL[gun.id].ads,ss(0,1,gun.ads)))}
  else{if(!this.spec||this.spec.out)this.nextSpec();$('#out').style.opacity=0;const s=this.spec;if(s){if(!this.wasOut){this.wasOut=true;this.you.ghost(false);if(this.phase==='live')big('')}const k=2.7,tx=s.x+sin(s.yaw)*k+cos(s.yaw)*.6,tz=s.z+cos(s.yaw)*k-sin(s.yaw)*.6;_v3.set(clamp(tx,-NX+.3,NX-.3),s.prone>.5?1.35:2.05,clamp(tz,-NZ+.3,NZ-.3));this.specPos=(this.specPos??_v3.clone()).lerp(_v3,1-exp(-6*dt));cam.position.copy(this.specPos);cam.rotation.set(-.13,cam.rotation.y+angDiff(cam.rotation.y,s.yaw)*(1-exp(-5*dt)),0);setFov(66)}this.prompt(this.cleared?this.bellTip():s?`Watching ${s.name}. Click for the next teammate.`:'');if(app.mouse&1){app.mouse&=~1;this.nextSpec()}}
  if(!y.out){if(this.wasOut)this.wasOut=false;this.specPos=null;this.prompt(this.bellTip())}
  gun.draw(dt)};
// first person on the ladder: the eyes of the posed body, so the view climbs with it
game.climbView=function(dt){const y=this.you,m=climbBeat(y.climb);_v3.copy(y.eye);_v3.x-=TEAM[y.team].dir*(.06+.24*m.reach);_v3.y-=.18*m.reach;  // at the top the eye would be inside the bell
  this.eye=(this.eye??cam.position.clone()).lerp(_v3,1-exp(-14*dt));cam.position.copy(this.eye);
  if(m.reach>0&&m.cheer<1)me.pitch=damp(me.pitch,.42,5,dt);cam.rotation.set(me.pitch,me.yaw,-m.wobble*.8);setFov(settings.fov);this.prompt(this.bellTip());gun.draw(dt)};
// the cut scene: from beside the ladder, drawing closer
game.film=function(){const c=this.chars.find(c=>c.climb!=null),d=this.filmDir,k=ss(0,CLIMB+1.5,c?c.climb:CLIMB+1.5);
  cam.position.set(d*(BELL_X-mix(3.4,2.4,k)),mix(1.7,2.5,k),mix(4.4,3,k));cam.lookAt(d*(BELL_X+.2),mix(1.5,2.3,k),0);setFov(56);this.prompt('');gun.draw(0)};
