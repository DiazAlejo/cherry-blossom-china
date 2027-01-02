'use strict';
/* first-person arms: the same plastic hands and forearms the soldiers have */
const armPaint={c:{value:null},m:{value:null}},armMat=paintMat(armPaint),handMat=paintMat(armPaint,{skin:true});
const hands=Object.fromEntries(['R','L'].map(k=>{const wrist=new THREE.Bone(),joints=fingerBones(k,wrist),g=new THREE.SkinnedMesh(model('hand'+k,true),handMat),arm=new THREE.Mesh(model('fore'+k),armMat);g.bind(new THREE.Skeleton([wrist,...joints,arm],[new M4(),...fingerInverse(k,new V3()),new M4()]),new M4());for(const o of[g,arm]){o.visible=o.frustumCulled=false;vmScene.add(o)}vmScene.add(wrist);return[k,{g,arm,wrist,joints}]}));
// the upper arms are the body's, moved so each shoulder is at its mesh's origin
for(const[k,b]of[['L',3],['R',6]]){const g=bodyPart(i=>i===b).clone().applyMatrix4(INV[b]);  // a copy: what a plain mesh draws is dropped from memory once uploaded, and the body needs its arrays
 const m=hands[k].upper=new THREE.Mesh(g,armMat);m.visible=m.frustumCulled=false;vmScene.add(m)}
// Your shoulders in metres from the eye, where the body has them with its chest turned side-on by HOLD.blade
const SHOULDER={R:new V3(.177,-.204,.18),L:new V3(-.177,-.204,.016)},_shoulder=new V3(),upperArm=new THREE.Object3D(),foreArm=new THREE.Object3D(),_h=new V3(),_hq=new Q4();
const spentMag={g:null,v:new V3(),t:9};for(const P of vmG){P.spent=P.mag.clone();P.spent.visible=false;vmScene.add(P.spent)}
// The carry in a sprint: across the chest with the muzzle up and to the left, so the front hand and its forearm stay in view
const CARRY=new V3(.04,-.13,-.42),CARRY_TURN=new Q4().setFromEuler(new Euler(.35,.6,.1,'YXZ')),_tilt=new Euler(0,0,0,'YXZ'),_carry=new V3(),_carryQ=new Q4();
// The blaster's weight. A change in how fast you move leaves it behind for a moment, and it comes back on a critically damped spring, which cannot ring.
// The spring is solved exactly over short steps, so 30, 60 and 120 pictures a second give the same path. HEFT is m/s of push for each m/s of change
const FEEL_STEP=1/120,SETTLE=12,HEFT=.137,HEFT_UP=.25;
const weight={x:0,y:0,z:0,vx:0,vy:0,vz:0,mx:0,my:0,mz:0};  // where it is off its place and how fast, seen from the eye, and your own speed last picture
function easeWeight(k,v,push,h){const w=weight,e=exp(-SETTLE*h),b=w[v]+push+SETTLE*w[k];w[v]=(w[v]+push-SETTLE*b*h)*e;w[k]=(w[k]+b*h)*e}
const gun={line:null,  // the online room that judges the shots; null offline and in the hub
 id:0,ads:0,run:0,cy:9,primed:true,rel:0,kickP:0,kickZ:0,sx:0,sy:0,lower:0,stow:0,swapT:0,next:0,state:[],ly:0,lp:0,trig:0,q:0,sway:0,rack:0,off:0,old:0,dartsLeft:Infinity,
 // sights are zeroed at one range, so the barrel points a little above the line of sight
 lift:b=>Math.tan(b.lift??=solve(b.zero,0,b.v)[0]),
 spread(){return NetShared.aimSpread(this.id,this.ads,hypot(me.vx,me.vz),['stand','crouch','prone','kneel'].indexOf(stance.st),stance.air)},
 // `darts` is what a point allows; the hub's range has no limit
 refill(darts=Infinity){this.dartsLeft=darts;this.state=BL.map(b=>({mag:LOAD-1,spare:b.mags,chamber:true}));this.rel=this.swapT=this.q=this.rack=0;this.cy=9;this.lower=this.stow=0;this.primed=true;this.kickZ=this.kickP=0},
 get s(){return this.state[this.id]},
 // what the room kept for you while you were away. A blaster you picked while joining stays in hand: the room has been told of it
 resume({held,reload,dartsLeft,ammo}){this.state=ammo;this.dartsLeft=dartsLeft;if(!this.id&&!this.swapT)this.id=held;this.rel=this.id===held?reload:0;this.primed=this.s.chamber||!this.s.mag;this.cy=this.primed?9:NetShared.TRIGGER.rest;this.pk=0},
 // a press asks for one dart. It waits a moment, TRIGGER.press, for the blaster to be ready, and holding the button asks for nothing more
 press(){if(app.active&&app.mode==='game'&&!game.you.out&&game.you.climb==null&&(game.phase==='live'||!this.line&&game.phase==='won'))this.q=NetShared.TRIGGER.press},
 swap(i){if(i===this.id||this.swapT>0||this.rel)return;this.next=i;this.q=0;this.swapT=NetShared.SWAP;this.swapped=false;audio?.mag(2);this.line?.swap(i)},
 reload(){const b=BL[this.id],s=this.s;if(this.rel||s.spare<=0||s.mag+s.chamber>=LOAD||this.swapT>0)return;this.rel=1e-4;this.q=0;this.line?.reload()},
 fire(){const b=BL[this.id],s=this.s;if(this.cy<b.back+b.fwd+NetShared.TRIGGER.rest||this.rel||this.swapT>0||this.run>.5||stance.dive>0||stance.vault>0||stance.recover>0||game.pendingMoveBlocksFire?.())return;if(this.dartsLeft<=0){this.q=0;audio?.dry();return}if(!s.chamber){this.q=0;audio?.dry();if(s.mag===0)this.reload();return}
  // a step can fire before the frame draws, and the muzzle is stored in camera space
  cam.updateMatrixWorld(true);const mz=vmG[this.id].g.localToWorld(AT.muzzle.clone());mz.applyMatrix4(cam.matrixWorld);
  // the dot and the sights cover what the view sees. The dart is checked, and falls back, from the eye of your stance, which the view is still on its way to while you change it
  const view=cam.position,eye=matchEye?matchEye():view,L=mz.clone().sub(eye),D=L.length();L.divideScalar(D);
  // thin cover or a hub wall can sit between the eye and a muzzle that has already poked out the far side, and a hip dart then leaves from the eye so it still follows the look. A match has one exact line for each stretch; the hub tries its walls at points along it
  let through=!!matchCover&&!segClear(eye,mz);for(let k=.1;!matchCover&&k<D;k+=THIN){_v3.copy(eye).addScaledVector(L,k);if(bunkerHit(_v3.x,_v3.y,_v3.z)){through=true;break}}
  const dir=cam.getWorldDirection(new V3()),look=firstLook(view,dir);
  // in the hub, up close, a centimetre at a time: a longer step passes over a thin edge. It ends short of the look point, which is inside what it hit
  const far=mz.distanceTo(look),close=_v3.lerpVectors(mz,look,max(0,min(1.5,far-.1))/max(far,1e-6));
  // in a match your eye must reach the target too, or a dart from the muzzle would go round cover that eye is behind
  if(through||!segClear(mz,look)||matchCover&&!segClear(eye,look)||!matchCover&&(bunkerHit(mz.x,mz.y,mz.z)||!segClear(mz,close,.01)))mz.copy(eye);
  const aim=(this.ads>.5?view.clone().addScaledVector(dir,b.zero):look.clone()).sub(mz).normalize(),sp=this.spread();aim.y+=this.lift(b)*hypot(aim.x,aim.z);aim.x+=gauss()*sp;aim.y+=gauss()*sp;aim.z+=gauss()*sp;aim.normalize();
  const v=b.v*(1+gauss()*NetShared.SPEED_JITTER),dart=fireDart(mz,aim,v,game.you.team,game.you,b.stab);this.onFire?.(dart);s.chamber=false;this.dartsLeft--;this.cy=0;this.primed=false;this.pk=0;this.line?.fire(this.id,atan2(-dir.x,-dir.z),Math.asin(clamp(dir.y,-1,1)),this.ads);this.trig=1;this.kickZ=1;this.kickP=1;game.you.kick=1;audio?.fire(this.id);return true},
 reloadReadyAt(elapsed){return !this.rel||elapsed>0&&this.rel+elapsed/BL[this.id].reload>=1-1e-9},
 aimAfter(ads,dt,can,elapsed=0){
  // A movement tick may finish partway through the draw update, before these timers are advanced.
  const ready=this.reloadReadyAt(elapsed)&&this.swapT<=(elapsed>0?elapsed+1e-9:0);
  return damp(ads,held('aim')&&ready&&can?1:0,13,dt)},
 tick(dt,can){const b=BL[this.id],s=this.s,P=vmG[this.id];this.cy+=dt;
  // after the shot the bolt runs back against its spring, then home with the next dart. An empty chamber is loaded by hand, with the charging handle, over the same two strokes
  if(!this.primed&&!this.rel){const t=this.cy-NetShared.TRIGGER.rest;if(t>0&&!this.pk){this.pk=1;audio?.prime(this.id,0)}if(t>b.back&&this.pk===1){this.pk=2;audio?.prime(this.id,1)}if(t>b.back+b.fwd){this.primed=true;if(this.rack===1)this.rack=.999;if(s.mag>0){s.mag--;s.chamber=true}}}
  if(this.rel){const r0=this.rel;this.rel+=dt/b.reload;const at=q=>r0<q&&this.rel>=q;if(at(MAG.out)){audio?.mag(0);this.old=s.mag;s.mag=0}if(at(MAG.drop))this.drop(P,this.old);if(at(MAG.home)){audio?.mag(1);s.mag=LOAD-s.chamber;s.spare--}if(this.rel>=1){this.rel=0;if(!s.chamber){this.primed=false;this.cy=NetShared.TRIGGER.rest;this.pk=0;this.rack=1}}}
  if(this.rack&&this.rack<1)this.rack=max(0,this.rack-dt*3);
  if(this.swapT>0){this.swapT-=dt;if(this.swapT<NetShared.SWAP/2&&!this.swapped){this.swapped=true;this.rack=0;this.id=this.next;this.primed=this.s.chamber||!this.s.mag;this.cy=this.primed?9:NetShared.TRIGGER.rest;this.pk=0}}
  if(this.q>0){if(can&&this.fire())this.q=0;else this.q-=dt}
  this.ads=this.aimAfter(this.ads,dt,can);this.run=damp(this.run,this.sprint?1:0,10,dt)},
 drop(P,n){const g=P.spent;if(spentMag.g)spentMag.g.visible=false;P.mag.getWorldPosition(g.position);P.mag.getWorldQuaternion(g.quaternion);const f=g.children[P.mag.children.indexOf(P.foam)];f.count=n;f.instanceColor.copy(P.foam.instanceColor).needsUpdate=true;spentMag.g=g;spentMag.v.set(-.25,-.7,.05);spentMag.t=0},
 draw(dt){const you=game.you,vis=!you.out&&!game.filmed&&you.climb==null,P=vmG[this.id],b=BL[this.id],s=this.s;vmG.forEach((g,i)=>g.g.visible=vis&&i===this.id);for(const h of[hands.R,hands.L])h.g.visible=h.arm.visible=h.upper.visible=vis;if(!vis){if(spentMag.g)spentMag.g.visible=false;return}
  armPaint.c.value=you.paint.c.value;armPaint.m.value=you.paint.m.value;vmCam.aspect=cam.aspect;vmCam.fov=mix(58,44,this.ads);vmCam.updateProjectionMatrix();
  const dy=angDiff(this.ly,me.yaw),dp=me.pitch-this.lp;this.ly=me.yaw;this.lp=me.pitch;
  const cy=cos(me.yaw),sy=sin(me.yaw),ax=me.vx-weight.mx,az=me.vz-weight.mz,n=max(1,Math.ceil(dt/FEEL_STEP-1e-6)),h=dt/n,side=-HEFT*(ax*cy-az*sy)/n,fore=-HEFT*(ax*sy+az*cy)/n,up=-HEFT_UP*(stance.vy-weight.my)/n,aside=clamp((me.vx*cy-me.vz*sy)/4,-1,1);weight.mx=me.vx;weight.mz=me.vz;weight.my=stance.vy;
  for(let i=0;i<n;i++){this.sx=damp(this.sx+clamp(dy/n,-6*h,6*h)*.5,0,9,h);this.sy=damp(this.sy+clamp(dp/n,-6*h,6*h)*.5,0,9,h);this.sway=damp(this.sway,aside,7,h);easeWeight('x','vx',side,h);easeWeight('y','vy',up,h);easeWeight('z','vz',fore,h)}
  this.kickZ=damp(this.kickZ,0,15,dt);this.kickP=damp(this.kickP,0,11,dt);this.trig=damp(this.trig,held('fire')?.8:0,24,dt);
  this.stow=damp(this.stow,stance.vault>0||stance.dive>0?1:0,14,dt);
  const a=this.ads,r=ss(0,1,this.run),R0=this.rel,rt=R0?ss(0,.17,R0)*(1-ss(.78,1,R0)):0,rk=min(1,this.rack*1.2),sw=this.swapT>0?sin(PI*clamp(this.swapT/NetShared.SWAP)):0,hip=1-a,bb=me.bob*PI,bA=me.bobA*hip,step=sin(bb)**2,br=sin(U.uTime.value*1.7)*.0016*hip,L=stance.lean;  // `hip` stills all of it in the scope
  // the change tugs the blaster down as the magazine leaves and knocks it up as the full one seats
  const near=(t,w)=>R0?exp(-(((R0-t)/w)**2)):0,tug=near(.215,.035),knock=near(MAG.home+.012,.028);
  P.g.position.set(mix(.115,0,a)+cos(bb)*.009*bA-rt*.03-this.sway*.006*hip,mix(-.135,-SIGHT,a)+br-step*.009*bA+rt*.06-tug*.012+knock*.014,mix(-.42,-.36,a)+this.kickZ*.028-rt*.02);
  P.g.rotation.set(this.kickP*.045*(1-a*.5)+rt*.22-tug*.05+knock*.06+rk*.06,rt*.12,-rt*.75-rk*.22-L*.05-this.sway*.045*hip,'YXZ');
  if(r>0){P.g.position.lerp(_carry.set(CARRY.x+cos(bb)*.012*bA,CARRY.y+br-step*.01*bA,CARRY.z),r);P.g.quaternion.slerp(_carryQ.copy(CARRY_TURN).multiply(_hq.setFromEuler(_tilt.set(0,cos(bb)*.02*bA,0))),r)}
  // what moves it from wherever it is held: a turn of the view, its own weight, and going down out of the way
  P.g.position.x+=(this.sx*.32+weight.x)*hip;P.g.position.y+=(this.sy*-.28+weight.y)*hip-sw*.28-.06*this.lower-.16*this.stow;P.g.position.z+=weight.z*hip;
  P.g.quaternion.multiply(_hq.setFromEuler(_tilt.set((weight.y*1.2-this.sy*.6)*hip-sw*.6-this.stow*.7,this.sx*.9*hip,(this.sx*.6-weight.x*1.5)*hip)));
  const c=this.cy-NetShared.TRIGGER.rest;let pull=0;if(!this.primed&&!R0&&c>0)pull=c<b.back?ss(0,b.back,c):1-ss(b.back,b.back+b.fwd,c);
  P.bolt.position.z=pull*ARMS.travel.bolt;P.charge.position.z=this.rack===1?pull*ARMS.travel.charge:0;P.trigger.position.z=this.trig*.004;
  // the chambered dart shows in the ejection port, and the column climbs as the bolt comes home
  const loading=!this.primed&&!R0&&c>b.back&&s.mag>0,rise=loading?ss(b.back,b.back+b.fwd*.7,c):1;P.round.visible=s.chamber||loading;P.round.position.set(0,loading?-.012*(1-rise):0,AT.dart_feed.z-SHORT/2+pull*.02);
  // the left hand holds the foregrip, does the change, or pulls the charging handle back, lets the spring take it and returns
  const lh=hands.L,rh=hands.R,k=ss(0,1,this.rack),back=this.rack===1?(c<b.back?pull:1):k;if(R0)moveHand(CHANGE[+!s.chamber],R0,_h,_hq,lh.joints);else{moveHand(RACK,this.rack,_h,_hq,lh.joints);_h.z+=back*k*ARMS.travel.charge}
  const old=R0>=MAG.out&&R0<MAG.drop,fresh=R0>=MAG.fresh&&R0<MAG.home;P.mag.visible=!(R0>=MAG.drop&&R0<MAG.fresh);P.showDarts(old?this.old:fresh?LOAD-s.chamber:max(0,s.mag-(loading?1:0)),fresh||old?1:rise,you.team);
  if(old||fresh)carryMag(_h,_hq,P.mag.position,P.mag.quaternion);else{P.mag.position.copy(MAGC);P.mag.quaternion.identity()}P.g.updateMatrixWorld(true);
  this.off=damp(this.off,R0||r>.3||sw?1:0,16,dt);bend(rh.joints,GRIP.trigger.F,this.off>.02?ALONG:SQUEEZE,this.off>.02?this.off:this.trig);
  const hold=(k,at,turn)=>{const h=hands[k];h.wrist.quaternion.copy(P.g.quaternion).multiply(turn);h.wrist.position.copy(at).applyMatrix4(P.g.matrixWorld);_v2.copy(h.wrist.position);bendArm(upperArm,foreArm,_shoulder.copy(SHOULDER[k]),_v2,h.wrist.quaternion,k==='L'?-1:1);h.arm.position.copy(h.wrist.position);rollArm(h.arm.quaternion,foreArm.quaternion,h.wrist.quaternion);
   // hung from the forearm's own elbow end, so the two stay joined when the wrist is out of reach
   h.upper.quaternion.copy(upperArm.quaternion);h.upper.position.copy(h.wrist.position).add(_v2.set(0,ARM[1],0).applyQuaternion(h.arm.quaternion)).add(_v2.set(0,ARM[0],0).applyQuaternion(upperArm.quaternion))};
  hold('R',GRIP.trigger.at,GRIP.trigger.turn);hold('L',_h,_hq);
  if(spentMag.g){spentMag.t+=dt;spentMag.v.y-=AIR.g*dt;spentMag.g.position.addScaledVector(spentMag.v,dt);spentMag.g.rotation.x+=dt*2.2;spentMag.g.visible=spentMag.t<.7}}};
