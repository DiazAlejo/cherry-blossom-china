'use strict';
/* ================= emotes: a gesture laid over the pose a soldier already has. The hub alone loads this file ================= */
// Lengths in seconds, places in metres and turns in radians, all seen from the chest. Each `at` gives where a wrist goes at t seconds, and `hand` how that hand is turned.
// The blaster stays in the hand that does not move. `body` leans, dips, twists and bows the whole soldier, and fades out as the soldier walks off: the stride needs the hips
const EASE_IN=.28,EASE_OUT=.35;
const FIST=shape('L',[75,95,60],[78,95,60],[80,95,60],[82,95,60],[25,30,40]),POINTING=shape('L',[4,8,4],[78,95,60],[80,95,60],[82,95,60],[25,30,40]),SALUTING=shape('R',[4,8,4,-2],[4,8,4],[4,8,4,2],[4,8,4,4],[10,15,10]);
const beat=(t,hz)=>sin(t*hz*TAU);
const MOVES={
  Wave:{T:2.6,left:{F:OPEN,at:(v,t)=>v.set(-.37+.09*beat(t,1.6),.44,-.12),hand:(q,t)=>q.copy(handQ([.5*beat(t,1.6),1,-.1],[1,0,.1]))}},
  Salute:{T:2.2,right:{F:SALUTING,at:v=>v.set(.27,.31,-.13),hand:q=>q.copy(handQ([-.75,.62,.02],[0,.25,1]))}},
  Point:{T:2.2,left:{F:POINTING,at:v=>v.set(-.17,.17,-.47),hand:q=>q.copy(handQ([.05,.02,-1],[.15,1,0]))},body:(o)=>{o.twist=-.18}},
  Cheer:{T:2.4,left:{F:FIST,at:(v,t)=>v.set(-.27,.52+.09*beat(t,2),-.08),hand:q=>q.copy(handQ([.1,1,-.05],[1,0,.1]))},body:(o,t)=>{o.dip=.13*(1-beat(t+.125,2));o.bow=-.1}},
  Dance:{T:5.6,left:{F:FIST,at:(v,t)=>v.set(-.36,.24+.13*beat(t,2),-.2),hand:q=>q.copy(handQ([.25,1,-.25],[1,0,.1]))},body:(o,t)=>{o.lean=.75*beat(t,1);o.dip=.16*(1+beat(t,2));o.twist=.3*beat(t+.25,1)}},
  Bow:{T:2.6,left:{F:OPEN,at:v=>v.set(-.4,-.2,.02),hand:q=>q.copy(handQ([-.5,-1,-.1],[0,0,-1]))},body:(o,t)=>{o.bow=.85*ss(0,.7,t)*(1-ss(1.7,2.5,t))}}};
const emoteOf=name=>({move:MOVES[name],t:0});
const BODY={lean:0,dip:0,twist:0,bow:0},E_={at:J(),shoulder:J(),pivot:J(),hang:J(),q:new Q4(),turn:new Q4(),swing:[0,0]};
// what stands on the waist: both arms with their shoulders and sleeves, the chest, the head and the blaster
const upperBody=c=>c.upper??=[...c.bones.slice(1,9),...c.sleeves[-1],...c.sleeves[1],c.shoulders[-1],c.shoulders[1],c.gun,c.fullGun,c.magazine];
function raiseArm(c,sd,{F,at,hand},t,w){const B=c.bones,b=sd<0?3:6,chest=B[1];
  E_.shoulder.set(sd*.196,.148,.008).applyQuaternion(chest.quaternion).add(chest.position);K.a.copy(B[b].position).lerp(E_.shoulder,w);
  at(E_.at,t).applyQuaternion(chest.quaternion).add(chest.position);K.b.copy(B[b+2].position).lerp(E_.at,w);hand(E_.q,t).premultiply(chest.quaternion);K.qH.copy(B[b+2].quaternion).slerp(E_.q,w);
  E_.hang.set(sd*HOLD.wing,0,1).applyQuaternion(chest.quaternion).lerp(HANG,1-w).normalize();E_.swing[0]=sd<0?-.6:-.1;E_.swing[1]=sd<0?1:1.25;setArm(c,sd,K.a,K.b,K.qH,E_.swing,ss(0,HOLD.free,w),E_.hang);
  bend(c.fingers[sd<0?'L':'R'],sd<0?GRIP.fore.F:ALONG,F,w)}
function poseEmote(c,dt){const e=c.emote,{T,left,right,body}=e.move;e.t+=dt;if(e.t>=T){c.emote=null;return poseChar(c,dt)}
  const t=e.t,w=ss(0,EASE_IN,t)*(1-ss(T-EASE_OUT,T,t)),still=w*(1-c.gait.w),o=BODY,{lean,crouch}=c;o.lean=o.dip=o.twist=o.bow=0;body?.(o,t);
  c.lean+=o.lean*still;c.crouch+=o.dip*still;poseChar(c,dt);c.lean=lean;c.crouch=crouch;
  if(left)raiseArm(c,-1,left,t,w);if(right)raiseArm(c,1,right,t,w);
  if(o.twist||o.bow){const chest=c.bones[1],hips=c.bones[0];E_.pivot.set(0,.1,0).applyQuaternion(hips.quaternion).add(hips.position);E_.turn.setFromAxisAngle(AX,-o.bow*still).multiply(E_.q.setFromAxisAngle(UP,o.twist*still));
    for(const b of upperBody(c)){b.position.sub(E_.pivot).applyQuaternion(E_.turn).add(E_.pivot);b.quaternion.premultiply(E_.turn)}
    c.bones[15].quaternion.copy(hips.quaternion).slerp(chest.quaternion,.5);K.hp.copy(c.bones[2].position);K.g.copy(c.gun.position);K.qG.copy(c.gun.quaternion)}}
