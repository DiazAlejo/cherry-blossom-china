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
const drawEye=new V3(),stepEye=new V3();
function playerEye(at,lift,h,a,to){
  // Like lean, visual sway cannot take the eye through cover.
  const eye=NetShared.leanEye(ARENA.ground,{x:at.x,y:me.y+lift+h+stance.rise,z:at.z},me.yaw,stance.lean),sway=cos(a)*.016*me.bobA;
  const swayed={x:eye.x+cos(me.yaw)*sway,y:eye.y,z:eye.z-sin(me.yaw)*sway};
  to.copy(ARENA.ground.meets(eye,swayed)>1?swayed:eye)
}
function drawMatchFrame(o){
  if(!game.drawEye){renderFrame(o);return}
  // Fit the preview to cover only for drawing. Aim and muzzle use the completed camera; cover and fallback use the stance eye.
  const near=cam.near;stepEye.copy(cam.position);cam.position.copy(drawEye);
  try{fitNear();renderFrame(o)}finally{
    if(cam.near!==near){cam.near=near;cam.updateProjectionMatrix()}
    cam.position.copy(stepEye);cam.updateMatrixWorld(true)
  }
}
game.camera=function(dt){this.drawEye=false;const y=this.you;if(this.filmed){replay.stop();return this.film()}if(y.climb!=null)return this.climbView(dt);if(!y.out||this.downT>0){if(y.out)this.downT-=dt;const h=stance.h-(y.out?.25*ss(1.7,1.2,this.downT):0),a=me.bob*PI;
   playerEye(me,stance.lift,h,a,cam.position);const at=offlineView();if(at){playerEye(at,at.lift,h,a,drawEye);this.drawEye=true}
   cam.rotation.set(clamp(me.pitch+gun.kickP*.02,-1.5,1.5),me.yaw,-stance.lean*.16+cos(a)*.003*me.bobA+(y.out?-.18*ss(1.7,1,this.downT):0));setFov(mix(settings.fov+4*gun.run,BL[gun.id].ads,ss(0,1,gun.ads)))}
  else if(replay.play(dt))tip(this.bellTip());
  else{if(!this.spec||this.spec.out||this.spec.team!==y.team&&this.alive(y.team))this.nextSpec();$('#out').style.opacity=0;const s=this.spec;if(s){if(!this.wasOut){this.wasOut=true;this.you.ghost(false);if(this.phase==='live')big('')}const cut=watch(this.view,s,-sin(s.yaw),-cos(s.yaw),2.7,.6,s.prone>.5?1.35:2.05,6,dt),way=keepIn(this.view,s,_v3.set(-sin(s.yaw)*cos(.13),-sin(.13),-cos(s.yaw)*cos(.13))),e=cut?1:1-exp(-5*dt),R=cam.rotation;
   cam.position.copy(this.view.at);R.set(mix(cut?0:R.x,Math.asin(way.y),e),R.y+angDiff(R.y,atan2(-way.x,-way.z))*e,0);setFov(66)}const watching=s?`Watching ${s.name}. ${bindLabel('fire')} or ${bindLabel('jump')} for the next ${s.team===y.team?'teammate':'opponent'}.`:'';tip([watching,this.cleared?this.bellTip():''].filter(Boolean).join(' · '));}
  if(!y.out){if(this.wasOut)this.wasOut=false;this.view.fresh=true;tip(this.bellTip())}
  gun.draw(dt)};
// first person on the ladder: the eyes of the posed body, so the view climbs with it. From the last step it looks up at the bell, over the start's flats
game.climbView=function(dt){const y=this.you,m=climbBeat(y.climb);_v3.copy(y.eye);_v3.x-=attacking(y.team)*(.06+.1*m.reach*(1-m.cheer));  // further back at the rope, or the raised arm is cut by the near side of the view
  this.eye=(this.eye??cam.position.clone()).lerp(_v3,1-exp(-14*dt));cam.position.copy(this.eye);
  if(m.k===2&&m.cheer<1)me.pitch=damp(me.pitch,.52,4,dt);cam.rotation.set(me.pitch,me.yaw,-m.wobble*.8);setFov(settings.fov);tip(this.bellTip());gun.draw(dt)};
// the cut scene: from beside the ladder, drawing closer
game.film=function(){const c=this.chars.find(c=>c.climb!=null),d=this.filmDir,k=ss(0,CLIMB+1.5,c?c.climb:CLIMB+1.5);
  cam.position.set(d*(BELL_X-mix(3.4,2.4,k)),mix(1.7,2.5,k),mix(4.4,3,k));cam.lookAt(d*(BELL_X+.2),mix(1.5,2.75,k),0);setFov(56);tip('');gun.draw(0)};
