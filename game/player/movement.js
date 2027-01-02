'use strict';
/* ================= the player on the field ================= */
const {jump:JUMP,dive:DIVE,diveTime:DIVETIME,diveHop:DIVEHOP,vault:VAULT,vaultMax:VAULTMAX,recover:RECOVER,vaultClear:VAULTCLEAR}=NetShared.MOVE,{EYES,BUTTON:MOVE_BUTTON}=NetShared;
const ARENA=NetShared.matchBounds(MAP);
matchCover=ARENA.ground;
// A vault crosses cover without colliding, and the shared walk can hold a body that starts inside a collider: every end of a vault, early or not, needs pushOut.
const vaultAhead=(x,z,dx,dz)=>NetShared.vaultAhead(ARENA.ground,ARENA,x,z,dx,dz);
// the eye of your stance, where the server's darts start: your own dart is checked from it and falls back to it, and goes toward what your view covers
matchEye=()=>{const e=NetShared.dartEye(ARENA.ground,{x:me.x,z:me.z,hop:me.y+stance.hop,yaw:me.yaw,lean:stance.lean,stance:['stand','crouch','prone','kneel'].indexOf(stance.st),vault:stance.vault,slide:stance.slide,vx:me.vx,vz:me.vz});return new V3(e.x,e.y,e.z)};
// the one test for a press that dives, a run that sprints and what the server is told
function sprintIntent(f){return held('sprint')&&f>.3&&!held('aim')}
function sprintWanted(){return sprintIntent(wishDir()[2])&&!gun.rel}
function heading(){const[wx,wz]=wishDir(),asked=hypot(wx,wz)>.1,moving=hypot(me.vx,me.vz)>.4,x=asked?wx:moving?me.vx:-sin(me.yaw),z=asked?wz:moving?me.vz:-cos(me.yaw),len=hypot(x,z)||1;return[x/len,z/len,asked]}
const MOVE_DT=1/60,MOVE_STANCES=['stand','crouch','prone','kneel'];
const offlineMove=NetShared.emptyMove(),previewMove=NetShared.emptyMove();
const moveInput={seq:0,forward:0,right:0,yaw:0,pitch:0,buttons:0},moveView={x:0,z:0,lift:0},movePresses=[];
let moveCarry=0,moveSpeed=0,moveAds=0;
function keepOfflineMove(){return{carry:moveCarry,speed:moveSpeed,ads:moveAds,held:offlineMove.held,stance:offlineMove.stance,presses:movePresses.map(p=>({...p}))}}
function restoreOfflineMove(saved){
  moveCarry=saved?.carry??0;moveSpeed=saved?.speed??0;moveAds=saved?.ads??0;
  offlineMove.held=saved?.held??0;offlineMove.stance=saved?.stance??0;movePresses.length=0;
  if(saved)for(const p of saved.presses)movePresses.push({...p})
}
function resetOfflineMove(){restoreOfflineMove()}
function offlineCanMove(){return game.phase==='live'||game.phase==='won'}
function queueMove(button){const [,,f,r]=wishDir();movePresses.push({button,f:button===MOVE_BUTTON.prone&&!f?1:f,r,yaw:me.yaw})}
game.pendingMoveBlocksFire=function(){
  if(net||!movePresses.length||!offlineCanMove()||game.you.out||game.you.climb!=null)return false;
  const [,,f,r]=wishDir(),s=offlineStep(previewMove,f,r,sprintIntent(f)&&gun.reloadReadyAt(MOVE_DT-moveCarry),true);
  return s.dive>0||s.vault>0
};
function offlineView(){
  if(net||!moveCarry||game.you.out||!game.on||!app.active||!offlineCanMove())return null;
  const [,,f,r]=wishDir();
  if(!f&&!r&&!me.vx&&!me.vz&&!stance.air&&!movePresses.length)return null;
  // The next shared step is provisional: only the renderer uses this position.
  const s=offlineStep(previewMove,f,r,sprintIntent(f)&&gun.reloadReadyAt(MOVE_DT-moveCarry),true),t=moveCarry/MOVE_DT;
  moveView.x=mix(me.x,s.x,t);moveView.z=mix(me.z,s.z,t);
  moveView.lift=mix(stance.lift,stance.flat||s.dive>0?0:s.hop,t);return moveView
}
// The eye changes height on a critically damped spring, so it settles without swinging. Its push is capped, and it is worked out in short steps, so every frame rate gives the same curve.
// EYE_PACE caps the eye and the rise of the walk's bob together: 1.8 m/s would move the view 3 cm in a 60th of a second
const EYE_STEP=1/120,EYE_SPRING=14,EYE_PUSH=20,EYE_PACE=1.7,EYE_DIP=1.4,EYE_BOB=.045;  // seconds, per second, m/s², m/s, m/s down for a landing from a whole jump, and metres
function onlineJump(){if(this.air||this.dive>0||this.vault>0||game.phase!=='live'&&game.phase!=='won')return;if(this.st==='prone'){this.st='crouch';return}if(this.recover>0)return;const[dirX,dirZ,asked]=heading(),over=(asked||hypot(me.vx,me.vz)>NetShared.MOVE.vaultFrom)?vaultAhead(me.x,me.z,dirX,dirZ):null;if(over){this.vault=VAULT;this.st='stand';this.slide=0;this.hop=0;this.vy=0;this.air=true;const speed=over.dist/VAULT;me.vx=dirX*speed;me.vz=dirZ*speed;return}this.st='stand';this.slide=0;this.air=true;this.vy=JUMP;audio?.foot('grass',1.1)}
const stance={st:'stand',h:EYES.stand,hv:0,rise:0,felt:0,flat:false,lean:0,slide:0,hop:0,vy:0,air:false,land:0,dive:0,vault:0,recover:0,set(s){this.st=s},
 // moves the eye toward `to` metres over the feet. `rise` is the bob on top of that. `land` jumps up at a landing and only fades otherwise, so an increase in it is one
 eye(to,dt){const rise=abs(sin(me.bob*PI))*EYE_BOB*me.bobA,bob=(rise-this.rise)/max(dt,1e-3);this.rise=rise;if(this.land>this.felt)this.hv-=EYE_DIP*(this.land-this.felt);this.felt=this.land;
  this.flat=this.dive>0||this.flat&&this.recover>0&&this.hop>0;  // online, the drawn hop ends a moment after the dive
  const n=max(1,Math.ceil(dt/EYE_STEP-1e-6)),t=dt/n;for(let i=0;i<n;i++){this.hv=clamp(this.hv+clamp(EYE_SPRING**2*(to-this.h)-2*EYE_SPRING*this.hv,-EYE_PUSH,EYE_PUSH)*t,-EYE_PACE-bob,EYE_PACE-bob);this.h+=this.hv*t}},
 // how far a hop carries the eye: a dive's low arc is the body's alone, and the eye goes straight down with it
 get lift(){return this.flat?0:this.hop},
 reset(){Object.assign(this,{st:'stand',h:EYES.stand,hv:0,rise:0,felt:0,flat:false,lean:0,slide:0,hop:0,vy:0,air:false,land:0,dive:0,vault:0,recover:0});resetOfflineMove()},
 crouch(){if(!this.air&&this.dive<=0&&this.vault<=0)this.st=this.st==='stand'?'crouch':'stand'},
 diveStart(){if(this.air||this.dive>0||this.vault>0||this.recover>0||game.phase!=='live'&&game.phase!=='won')return;queueMove(MOVE_BUTTON.prone)},
 jump(){if(net)return onlineJump.call(this);if(this.air||this.dive>0||this.vault>0||game.phase!=='live'&&game.phase!=='won')return;if(this.st==='prone'){this.st='crouch';return}if(this.recover<=0)queueMove(MOVE_BUTTON.jump)}};
function offlineStep(target,f,r,sprint,can){
  const {hop,vy,slide,lean,dive,vault,recover,st}=stance;
  const press=can&&movePresses[0],jump=press?.button===MOVE_BUTTON.jump,drop=press?.button===MOVE_BUTTON.prone;
  const choice=jump?'stand':st;
  const size=can?(moveAds>.5&&!sprint&&st==='stand'?127*NetShared.MOVE.aim/NetShared.MOVE.walk:127):0;
  Object.assign(moveInput,{forward:(press?press.f:f)*size,right:(press?press.r:r)*size,yaw:press?press.yaw:me.yaw,pitch:me.pitch,buttons:
    ((sprint&&can||drop)?MOVE_BUTTON.sprint:0)|(choice==='crouch'?MOVE_BUTTON.crouch:choice==='prone'?MOVE_BUTTON.prone:choice==='kneel'?MOVE_BUTTON.kneel:0)|
    (drop?MOVE_BUTTON.prone:0)|(jump?MOVE_BUTTON.jump:0)|(held('leanLeft')?MOVE_BUTTON.leanLeft:0)|(held('leanRight')?MOVE_BUTTON.leanRight:0)});
  Object.assign(target,offlineMove,{x:me.x,z:me.z,vx:me.vx,vz:me.vz,hop,vy,slide,lean,dive,vault,recover});
  // Keydown events already represent edges, including a press released before this step.
  if(jump)target.held&=~MOVE_BUTTON.jump;
  if(drop)target.held&=~MOVE_BUTTON.prone;
  return NetShared.step(target,moveInput,MOVE_DT,ARENA,target)
}
function advanceOfflineMove(dt,f,r,run,can,out){
  const elapsed=min(dt,.25);moveCarry+=elapsed;
  let distance=0,steps=0;
  while(moveCarry+1e-9>=MOVE_DT){
    moveCarry=max(0,moveCarry-MOVE_DT);steps++;
    const {vy,slide,dive,vault,air}=stance,button=can&&movePresses[0]?.button;
    const at=elapsed-moveCarry,sprint=run&&gun.reloadReadyAt(at);
    const s=offlineStep(offlineMove,f,r,sprint,can);
    // As with the immediate handlers, later presses on the ground lose to the first takeoff.
    movePresses.shift();
    if(!can||s.hop>0||s.vy>0||s.dive>0||s.vault>0)movePresses.length=0;
    moveAds=gun.aimAfter(moveAds,MOVE_DT,can,at);
    if(!out){if(vault>0&&s.vault<=0)pushOut(s,.32,0);distance+=hypot(s.x-me.x,s.z-me.z);Object.assign(me,{x:s.x,z:s.z,vx:s.vx,vz:s.vz})}
    // Temporary slide and recovery poses do not change the stance chosen by a key.
    if(button===MOVE_BUTTON.prone&&s.dive>0||(sprint&&can||button===MOVE_BUTTON.jump)&&s.stance===0)stance.st=MOVE_STANCES[s.stance];
    Object.assign(stance,{hop:s.hop,vy:s.vy,slide:s.slide,lean:s.lean,dive:s.dive,vault:s.vault,recover:s.recover,air:s.hop>0||s.vy>0||s.dive>0||s.vault>0});
    if(!out){if(slide<=0&&s.slide>0)audio?.foot('grass',2.2);if(dive<=0&&s.dive>0)audio?.foot('grass',2.4);if(vault<=0&&s.vault>0)audio?.foot('grass',1.4);if(!air&&s.vy>0)audio?.foot('grass',1.1)}
    if(air&&!stance.air){stance.land=dive>0?1:vault>0?.4:min(1,-vy/JUMP);audio?.foot('grass',dive>0?1.9:1.7)}
  }
  // The camera bob follows distance actually covered, not velocity into a wall on a frame without a step.
  if(steps)moveSpeed=distance/(steps*MOVE_DT);
  return moveSpeed
}
function player(dt){const y=game.you;stance.land=damp(stance.land,0,9,dt);if(y.out){if(net)online.rest(dt);else advanceOfflineMove(dt,0,0,false,false,true);walkOff(y,dt);y.y=me.y+stance.hop;y.pose(dt);return}
  if(y.climb!=null){me.vx=me.vz=me.bobA=0;stance.lean=0;stance.h=EYES.stand;stance.hv=stance.rise=0;gun.sprint=false;y.y=0;y.ready=0;y.pose(dt);gun.tick(dt,false);return}
  const can=game.phase==='live'||!net&&game.phase==='won',[wx,wz,f,r]=wishDir(),asked=hypot(wx,wz)>.1;
  const run=sprintWanted(),sprint=run&&stance.st!=='prone'&&stance.dive<=0&&stance.vault<=0;
  gun.sprint=sprint&&hypot(me.vx,me.vz)>4&&gun.q<=0;
  let v;
  if(net){const M=NetShared.MOVE,st=stance.st,sp=st==='stand'?(sprint?M.sprint:gun.ads>.5?M.aim:M.walk):st==='prone'?M.prone:M.crouch;
    if(!can){me.vx=damp(me.vx,0,12,dt);me.vz=damp(me.vz,0,12,dt)}
    else if(stance.dive<=0&&stance.vault<=0){if(stance.slide>0){stance.slide-=dt;const k=exp(-M.slideDrag*dt);me.vx*=k;me.vz*=k}else{const k=stance.air?PACE*M.air:PACE;me.vx=damp(me.vx,wx*sp,k,dt);me.vz=damp(me.vz,wz*sp,k,dt)}}
    const ox=me.x,oz=me.z;online.move(dt,f,r,sprint,can);v=hypot(me.x-ox,me.z-oz)/max(dt,1e-3)}
  else v=advanceOfflineMove(dt,f,r,sprintIntent(f),can,false);
  me.bobA=damp(me.bobA,stance.slide>0||stance.air?0:min(v/4,1.3),8,dt);
  Object.assign(y,{x:me.x,z:me.z,y:me.y+stance.hop,vx:me.vx,vz:me.vz,yaw:me.yaw,pitch:me.pitch,lean:stance.lean,dive:stance.dive,vault:stance.vault,recover:stance.recover,crouch:stance.dive>0||stance.recover>0?1:damp(y.crouch,stance.st==='stand'&&y.prone<.4&&stance.vault<=0?0:1,10,dt),kneel:damp(y.kneel,stance.st==='kneel'&&!asked?1:0,9,dt),slide:damp(y.slide,stance.slide>0?1:0,14,dt),air:damp(y.air,stance.vault>0||stance.dive>0?0:stance.air?1:0,stance.air?12:18,dt),prone:stance.dive>0||stance.recover>0?1:damp(y.prone,stance.st==='prone'&&y.crouch>.5?1:0,9,dt),ready:stance.vault>0||stance.dive>0||stance.recover>0?0:1-gun.run});y.pose(dt);
  me.bob=2*(y.gait.ph+y.gait.behind);if(stepped(y)&&stance.slide<=0&&!stance.air)audio?.foot('grass',stance.st==='stand'?min(1.2,max(.7,v)/4):.35);  // the view rises and falls with the boots, and each one that comes down is heard
  stance.eye(stance.vault>0?EYES.crouch:stance.st==='stand'?EYES.stand:stance.st==='crouch'?(stance.slide>0?EYES.slide:EYES.crouch):stance.st==='kneel'?(asked?EYES.crouch:EYES.kneel):EYES.prone,dt);gun.tick(dt,can)}
