'use strict';
/* ================= the player on the field ================= */
// the numbers are backend/shared/config.ts's. A jump takes off at JUMP metres a second: half a metre up and .63 s in the air under true gravity, unlike the darts
const {jump:JUMP,dive:DIVE,diveTime:DIVETIME,diveHop:DIVEHOP,vault:VAULT,vaultMax:VAULTMAX,recover:RECOVER,vaultClear:VAULTCLEAR}=NetShared.MOVE,{EYES}=NetShared;
// the netted field and its cover as the shared physics walks them, for you, the bots and the walk off
const ARENA=NetShared.matchBounds(MAP);
matchCover=ARENA.ground;
// A vault crosses cover without colliding, and the shared walk can hold a body that starts inside a collider: every end of a vault, early or not, needs pushOut.
const vaultAhead=(x,z,dx,dz)=>NetShared.vaultAhead(ARENA.ground,ARENA,x,z,dx,dz);
// where your aim and your darts start, by the server's rule for its own darts
matchEye=()=>{const e=NetShared.dartEye(ARENA.ground,{x:me.x,z:me.z,hop:me.y+stance.hop,yaw:me.yaw,lean:stance.lean,stance:['stand','crouch','prone','kneel'].indexOf(stance.st),vault:stance.vault,slide:stance.slide,vx:me.vx,vz:me.vz});return new V3(e.x,e.y,e.z)};
// the one test for a press that dives, a run that sprints and what the server is told
function sprintWanted(){return held('sprint')&&wishDir()[2]>.3&&!gun.rel&&!held('aim')}
// which way a dive or vault goes: the keys, else the run already under way, else where you look
function heading(){const[wx,wz]=wishDir(),asked=hypot(wx,wz)>.1,moving=hypot(me.vx,me.vz)>.4,x=asked?wx:moving?me.vx:-sin(me.yaw),z=asked?wz:moving?me.vz:-cos(me.yaw),len=hypot(x,z)||1;return[x/len,z/len,asked]}
// The eye changes height on a critically damped spring, so it settles without swinging. Its push is capped, and it is worked out in short steps, so every frame rate gives the same curve.
// EYE_PACE caps the eye and the rise of the walk's bob together: 1.8 m/s would move the view 3 cm in a 60th of a second
const EYE_STEP=1/120,EYE_SPRING=14,EYE_PUSH=20,EYE_PACE=1.7,EYE_DIP=1.4,EYE_BOB=.045;  // seconds, per second, m/s², m/s, m/s down for a landing from a whole jump, and metres
const stance={st:'stand',h:EYES.stand,hv:0,rise:0,felt:0,flat:false,lean:0,slide:0,hop:0,vy:0,air:false,land:0,dive:0,vault:0,recover:0,set(s){this.st=s},
 // moves the eye toward `to` metres over the feet. `rise` is the bob on top of that. `land` jumps up at a landing and only fades otherwise, so an increase in it is one
 eye(to,dt){const rise=abs(sin(me.bob*PI))*EYE_BOB*me.bobA,bob=(rise-this.rise)/max(dt,1e-3);this.rise=rise;if(this.land>this.felt)this.hv-=EYE_DIP*(this.land-this.felt);this.felt=this.land;
  this.flat=this.dive>0||this.flat&&this.recover>0&&this.hop>0;  // online, the drawn hop ends a moment after the dive
  const n=max(1,Math.ceil(dt/EYE_STEP-1e-6)),t=dt/n;for(let i=0;i<n;i++){this.hv=clamp(this.hv+clamp(EYE_SPRING**2*(to-this.h)-2*EYE_SPRING*this.hv,-EYE_PUSH,EYE_PUSH)*t,-EYE_PACE-bob,EYE_PACE-bob);this.h+=this.hv*t}},
 // how far a hop carries the eye: a dive's low arc is the body's alone, and the eye goes straight down with it
 get lift(){return this.flat?0:this.hop},
 reset(){Object.assign(this,{st:'stand',h:EYES.stand,hv:0,rise:0,felt:0,flat:false,lean:0,slide:0,hop:0,vy:0,air:false,land:0,dive:0,vault:0,recover:0})},
 crouch(){if(this.air||this.dive>0||this.vault>0)return;if(this.st==='stand'){const v=hypot(me.vx,me.vz);if(v>NetShared.MOVE.slideFrom&&!net){this.slide=NetShared.MOVE.slide;const k=NetShared.MOVE.slideSpeed/v;me.vx*=k;me.vz*=k;audio?.foot('grass',2.2)}this.st='crouch'}else this.st='stand'},
 diveStart(){if(this.dive>0||this.vault>0||this.recover>0||this.air||game.phase!=='live'&&game.phase!=='won')return;const[dirX,dirZ]=heading(),speed=DIVE/DIVETIME;this.dive=DIVETIME;this.vault=0;this.slide=0;this.st='prone';this.hop=0;this.vy=0;this.air=true;me.vx=dirX*speed;me.vz=dirZ*speed;audio?.foot('grass',2.4)},
 // from the ground the key gets you up first: crawling to a crouch, a crouch or a knee straight into the jump, or a vault over low cover
 jump(){if(this.air||this.dive>0||this.vault>0||game.phase!=='live'&&game.phase!=='won')return;if(this.st==='prone'){this.st='crouch';return}if(this.recover>0)return;const[dirX,dirZ,asked]=heading(),over=(asked||hypot(me.vx,me.vz)>NetShared.MOVE.vaultFrom)?vaultAhead(me.x,me.z,dirX,dirZ):null;if(over){this.vault=VAULT;this.st='stand';this.slide=0;this.hop=0;this.vy=0;this.air=true;const speed=over.dist/VAULT;me.vx=dirX*speed;me.vz=dirZ*speed;if(!net)audio?.foot('grass',1.4);return}this.st='stand';this.slide=0;this.air=true;this.vy=JUMP;audio?.foot('grass',1.1)},
 fall(dt){this.land=damp(this.land,0,9,dt);if(this.dive>0){this.dive=NetShared.runDown(this.dive,dt);const t=1-this.dive/DIVETIME;this.hop=4*DIVEHOP*t*(1-t);this.st='prone';this.air=true;if(this.dive<=0){this.hop=0;this.air=false;this.recover=RECOVER;this.land=1;audio?.foot('grass',1.9)}return}if(this.vault>0){this.vault=NetShared.runDown(this.vault,dt);const t=1-this.vault/VAULT;this.hop=sin(PI*t)*(VAULTMAX+VAULTCLEAR);this.air=true;if(this.vault<=0){this.hop=0;this.air=false;this.land=.4;audio?.foot('grass',1.7)}return}if(this.recover>0){this.recover=NetShared.runDown(this.recover,dt);this.st='prone'}if(!this.air)return;this.hop+=this.vy*dt-AIR.g*dt*dt/2;this.vy-=AIR.g*dt;if(this.hop<=0){this.land=min(1,-this.vy/JUMP);this.hop=this.vy=0;this.air=false;audio?.foot('grass',1.7)}}};
// dive and vault are read before fall counts them down: the landing step still belongs to the move
function player(dt){const y=game.you,diving=stance.dive>0,vaulting=stance.vault>0;if(!net)stance.fall(dt);else stance.land=damp(stance.land,0,9,dt);if(y.out){if(net)online.rest(dt);walkOff(y,dt);y.y=me.y+stance.hop;y.pose(dt);return}
  // on the ladder you stay put; the mouse only turns your eyes
  if(y.climb!=null){me.vx=me.vz=me.bobA=0;stance.lean=0;stance.h=EYES.stand;stance.hv=stance.rise=0;gun.sprint=false;y.y=0;y.ready=0;y.pose(dt);gun.tick(dt,false);return}const can=game.phase==='live'||!net&&game.phase==='won',[wx,wz,f,r]=wishDir();const sprint=sprintWanted()&&stance.st!=='prone'&&stance.dive<=0&&stance.vault<=0;const asked=hypot(wx,wz)>.1,low=stance.st==='crouch'||stance.st==='kneel';if(!net&&sprint&&low&&stance.slide<=0&&asked)stance.set('stand');
  const busy=diving||vaulting,M=NetShared.MOVE,sp=stance.st==='stand'?(sprint?M.sprint:gun.ads>.5?M.aim:M.walk):low?M.crouch:M.prone;gun.sprint=sprint&&hypot(me.vx,me.vz)>4&&gun.q<=0;  // a press while sprinting raises the blaster and fires
  if(!can){me.vx=damp(me.vx,0,12,dt);me.vz=damp(me.vz,0,12,dt)}else if(busy){}else if(stance.slide>0){stance.slide-=dt;const k=exp(-M.slideDrag*dt);me.vx*=k;me.vz*=k}else{const k=stance.air?PACE*M.air:PACE;me.vx=damp(me.vx,wx*sp,k,dt);me.vz=damp(me.vz,wz*sp,k,dt)}  // in the air you keep the run you jumped with
  const ox=me.x,oz=me.z;if(net)online.move(dt,f,r,sprint,can);else if(vaulting){me.x+=me.vx*dt;me.z+=me.vz*dt;if(stance.vault<=0)pushOut(me,.32,0)}else NetShared.walkAlong(me,me.vx*dt,me.vz*dt,ARENA);const v=hypot(me.x-ox,me.z-oz)/max(dt,1e-3);me.bobA=damp(me.bobA,stance.slide>0||stance.air?0:min(v/4,1.3),8,dt);
  if(!net)stance.lean=damp(stance.lean,(held('leanRight')-held('leanLeft'))*(sprint?0:1),M.lean,dt);
  Object.assign(y,{x:me.x,z:me.z,y:me.y+stance.hop,vx:me.vx,vz:me.vz,yaw:me.yaw,pitch:me.pitch,lean:stance.lean,dive:stance.dive,vault:stance.vault,recover:stance.recover,crouch:stance.dive>0||stance.recover>0?1:damp(y.crouch,stance.st==='stand'&&y.prone<.4&&stance.vault<=0?0:1,10,dt),kneel:damp(y.kneel,stance.st==='kneel'&&!asked?1:0,9,dt),slide:damp(y.slide,stance.slide>0?1:0,14,dt),air:damp(y.air,stance.vault>0||stance.dive>0?0:stance.air?1:0,stance.air?12:18,dt),prone:stance.dive>0||stance.recover>0?1:damp(y.prone,stance.st==='prone'&&y.crouch>.5?1:0,9,dt),ready:stance.vault>0||stance.dive>0||stance.recover>0?0:1-gun.run});y.pose(dt);
  me.bob=2*(y.gait.ph+y.gait.behind);if(stepped(y)&&v>.7&&stance.slide<=0&&!stance.air)audio?.foot('grass',stance.st==='stand'?min(1.2,v/4):.35);  // the view rises and falls with the boots, and each one that comes down is heard
  stance.eye(stance.vault>0?EYES.crouch:stance.st==='stand'?EYES.stand:stance.st==='crouch'?(stance.slide>0?EYES.slide:EYES.crouch):stance.st==='kneel'?(asked?EYES.crouch:EYES.kneel):EYES.prone,dt);gun.tick(dt,can)}
