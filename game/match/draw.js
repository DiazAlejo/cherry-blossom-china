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
game.frame=function(dt){const live=app.active&&this.on;U.dummy;flagWave(U.uTime.value);if(live){if(net){online.tick(dt);stepDarts(dt)}else{game.tick(dt);for(const c of this.chars)if(c!==this.you)c.pose(dt)}hearSteps(this.chars,this.you);this.hudT=(this.hudT||0)-dt;if(this.hudT<0){this.hudT=.1;hud();drawMap()}}
  if(this.on)drawDarts();else{for(const c of this.chars)c.pose(dt)}
  if(flag.state==='carried'&&flag.by){const c=flag.by;flag.g.position.set(c.x+sin(c.yaw)*.25,(c.prone>.5?.6:1.55),c.z+cos(c.yaw)*.25);flag.g.rotation.y=c.yaw+PI/2}
  flag.g.updateMatrixWorld();
  if(!this.on){const a=U.uTime.value*.05;cam.position.set(sin(a)*27-6,7.5,17+cos(a)*3);cam.lookAt(2,0,-3);setFov(60);return fieldView(4,null,1)}
  this.camera(dt);return fieldView(8,!this.you.out&&this.phase!=='idle'?vmCam:null,this.you.out?.75:1)};
game.camera=function(dt){const y=this.you;if(!y.out||this.downT>0){if(y.out)this.downT-=dt;const h=stance.h-(y.out?.25*ss(1.7,1.2,this.downT):0),L=stance.lean*.46;let cx=me.x+cos(me.yaw)*L,cz=me.z-sin(me.yaw)*L;for(let k=0;k<6&&bunkerHit(cx,h-.05,cz);k++){cx=mix(cx,me.x,.3);cz=mix(cz,me.z,.3)}
   const a=me.bob*PI;cam.position.set(cx+cos(me.yaw)*cos(a)*.016*me.bobA,me.y+stance.hop-.1*stance.land+h+abs(sin(a))*.045*me.bobA-abs(stance.lean)*.07,cz-sin(me.yaw)*cos(a)*.016*me.bobA);cam.rotation.set(clamp(me.pitch+gun.kickP*.02,-1.5,1.5),me.yaw,-stance.lean*.16+cos(a)*.003*me.bobA+(y.out?-.18*ss(1.7,1,this.downT):0));setFov(mix(settings.fov+4*gun.run,BL[gun.id].ads,ss(0,1,gun.ads)))}
  else{if(!this.spec||this.spec.out)this.nextSpec();$('#out').style.opacity=0;const s=this.spec;if(s){if(!this.wasOut){this.wasOut=true;this.you.ghost(false);if(this.phase==='live')big('')}tip(`Watching ${s.name}. Click for the next teammate.`);const k=2.7,tx=s.x+sin(s.yaw)*k+cos(s.yaw)*.6,tz=s.z+cos(s.yaw)*k-sin(s.yaw)*.6;_v3.set(clamp(tx,-NX+.3,NX-.3),s.prone>.5?1.35:2.05,clamp(tz,-NZ+.3,NZ-.3));this.specPos=(this.specPos??_v3.clone()).lerp(_v3,1-exp(-6*dt));cam.position.copy(this.specPos);cam.rotation.set(-.13,cam.rotation.y+angDiff(cam.rotation.y,s.yaw)*(1-exp(-5*dt)),0);setFov(66)}if(app.mouse&1){app.mouse&=~1;this.nextSpec()}}
  if(!y.out){if(this.wasOut)this.wasOut=false;this.specPos=null;if(this.phase!=='over')tip(this.phase==='live'&&!net&&flag.state==='centre'&&hypot(me.x,me.z)<2.15?'F  take the flag':flag.by===y?'Carry it to the Herons start station':'')}
  gun.draw(dt)};
