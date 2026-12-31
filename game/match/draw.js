'use strict';
/* ================= match drawing ================= */
const vmCam=new THREE.PerspectiveCamera(56,1,.01,6);
const VIEW={pos:new V3(),shadow:0,slack:0,live:false,reflEvery:0,vm:null,sat:1},fieldView=(reflEvery,vm,sat)=>{const o=VIEW;o.pos.set(0,0,0);o.shadow=31;o.slack=1;o.live=true;o.reflEvery=reflEvery;o.vm=vm;o.sat=sat;return o};
const setFov=f=>{if(abs(cam.fov-f)>.01){cam.fov=f;cam.updateProjectionMatrix()}};
// The view is cut at the near plane, whose corners reach past the eye, and a corner that cuts through the face of cover shows what is behind it. So while cover is
// nearer than they reach, the plane comes in, whatever the pose and the shape of the window; the eye stays where play has it
const NEAR=cam.near,fitNear=()=>{const t=Math.tan(cam.fov*PI/360),near=clamp(ARENA.ground.clearance(cam.position)/hypot(1,t,t*cam.aspect),.001,NEAR);if(near!==cam.near){cam.near=near;cam.updateProjectionMatrix()}};
game.view=newWatch();
game.lookScale=()=>gun.ads>.5?scopedLook(cam.fov):1;
const matchMake=game.make.bind(game);
game.make=function(){matchMake();this.chars.forEach(c=>c.show(false))};
const matchShow=game.show.bind(game);
game.show=function(v){matchShow(v);this.chars.forEach(c=>c.show(v));gate.visible=dartI.visible=trailI.visible=v;gate.solid.on=v;if(!v){for(const g of vmG)g.g.visible=false;hands.R.g.visible=hands.L.g.visible=false}};
game.frame=function(dt){const live=app.active&&this.on;if(live){replay.time+=dt;if(net){online.tick(dt);stepDarts(dt);swingBells(this.chars,dt);moveBells(this.chars)}else{this.tick(dt);swingBells(this.chars,dt);for(const c of this.chars)if(c!==this.you||this.filmed)c.pose(dt);moveBells(this.chars)}hearSteps(this.chars,this.you);this.hudT=(this.hudT||0)-dt;if(this.hudT<0){this.hudT=.1;hud()}replay.record()}
  if(this.on)drawDarts();else{for(const c of this.chars)c.pose(dt)}
  if(!this.on)return fieldView(4,null,1);  // only while the shaders are built: a menu covers every other time
  this.camera(dt);return fieldView(8,!this.you.out&&this.phase!=='idle'&&!this.filmed?vmCam:null,this.you.out&&!this.filmed?.75:1)};
game.camera=function(dt){const y=this.you;if(this.filmed){replay.stop();return this.film()}if(y.climb!=null)return this.climbView(dt);if(!y.out||this.downT>0){if(y.out)this.downT-=dt;const h=stance.h-(y.out?.25*ss(1.7,1.2,this.downT):0);
   // The view leans by the rule the eye of your stance does, from its own sprung and bobbing height, and what the dot covers is seen from here. The walk's sway is for the look of it only, so it never carries the view into cover
   const move=offlineView(),eye=NetShared.leanEye(ARENA.ground,{x:move.x,y:me.y+stance.lift+h+stance.rise,z:move.z},me.yaw,stance.lean),a=me.bob*PI,sway=cos(a)*.016*me.bobA;
   const at={x:eye.x+cos(me.yaw)*sway,y:eye.y,z:eye.z-sin(me.yaw)*sway};cam.position.copy(ARENA.ground.meets(eye,at)>1?at:eye);cam.rotation.set(clamp(me.pitch+gun.kickP*.02,-1.5,1.5),me.yaw,-stance.lean*.16+cos(a)*.003*me.bobA+(y.out?-.18*ss(1.7,1,this.downT):0));setFov(mix(settings.fov+4*gun.run,BL[gun.id].ads,ss(0,1,gun.ads)))}
