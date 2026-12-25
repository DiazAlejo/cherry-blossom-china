'use strict';
/* ================= the climb: ladder-match moves, the ladder's wobble and the bell's swing ================= */
const climbRope=new V3(),climbAir=new V3();
// where in the moves t is: rung and part of a step, the reach, three pulls, then the fist pump
function climbBeat(t){const k=min(2,floor(t/STEP)),f=clamp(t/STEP-k),after=t-CLIMB,lead=k%2?1:-1;
  return{k,f,lead,reach:ss(STEP*3,CLIMB,t),pull:after>0&&after<1.2?abs(sin(after/.4*PI)):0,cheer:ss(1.3,1.7,after),
    wobble:t<STEP*3?sin(f*PI)*.03*lead:0,swing:after>0?sin(after*PI/.4)*exp(-max(0,after-1.2)*1.6):0,
    look:ss(2.1,2.3,t)*(1-ss(2.6,2.8,t))}}  // one look over the shoulder on the second step
function poseClimb(c){const B=c.bones,t=c.climb,{k,f,lead,reach,pull,cheer,wobble,look}=climbBeat(t);
  const stepZ=y=>-.18-.48*y/1.5+.02,h0=RUNG*k,h1=RUNG*(k+1),foot={},rise=climbRise(t);
  // lead foot, body, trail foot
  for(const sd of[-1,1]){const u=sd===lead?ss(0,.45,f):ss(.55,1,f);foot[sd]=new V3(sd*.14,mix(h0,h1,u)+sin(u*PI)*.14+FOOT,mix(k?stepZ(h0):.05,stepZ(h1),u)+sin(u*PI)*.1)}
  const pz=rise<RUNG?mix(.12,stepZ(RUNG)+.14,rise/RUNG):stepZ(rise)+.14,py=.9+rise-.05*sin(clamp((f-.25)/.6)*PI)*(1-reach)-.03*(1-reach);
  K.pp.set(wobble,py,pz);K.qP.setFromAxisAngle(AZ,-wobble*.5);K.qS.copy(K.qP).multiply(K.qT.setFromAxisAngle(AX,mix(-.28,.02,reach)));
  B[0].position.copy(K.pp);B[0].quaternion.copy(K.qP);K.cp.set(0,.305,0).applyQuaternion(K.qS).add(K.pp);B[1].position.copy(K.cp);B[1].quaternion.copy(K.qS);
  B[15].position.set(0,.1,0).applyQuaternion(K.qP).add(K.pp);B[15].quaternion.copy(K.qP).slerp(K.qS,.5);
  K.hp.set(0,.202,0).applyQuaternion(K.qS).add(K.cp);B[2].position.copy(K.hp);B[2].quaternion.setFromEuler(rE.set(mix(.05,.45,reach)-.15*cheer,look*1.3,0,'YXZ'));
  for(const sd of[-1,1]){const b=sd<0?9:12;K.a.set(sd*.096,-.04,0).applyQuaternion(K.qP).add(K.pp);K.pole.set(sd*.35,0,-1);ik(B[b],B[b+1],K.a,K.b.copy(foot[sd]),LEG[0],LEG[1],K.pole,1);
    B[b+2].position.copy(K.b);B[b+2].quaternion.setFromEuler(rE.set(0,-sd*.12,0,'YXZ'));const cap=B[sd>0?17:16];cap.position.copy(B[b+1].position);cap.quaternion.copy(B[b].quaternion).slerp(B[b+1].quaternion,.5)}
  // hands on the side rails; the right one leaves for the rope, pulls, then pumps the air
  const rail=(sd,v)=>{const y=clamp(rise+1.12+(sd===lead?.14:-.04)*sin(f*PI)*(1-reach),.95,1.5);return v.set(sd*(.36-.08*y/1.5),y,-.18-.48*y/1.5)};
  const arm=(b,sd,target)=>{K.a.set(sd*.196,.148,.008).applyQuaternion(K.qS).add(K.cp);K.pole.set(sd,-.6,.5);ik(B[b],B[b+1],K.a,target,ARM[0],ARM[1],K.pole,-1);B[b+2].position.copy(target);B[b+2].quaternion.copy(B[b+1].quaternion)};
  climbRope.set(.08,2.75-.22*pull,-.5);const right=rail(1,K.d.set(0,0,0)).clone().lerp(climbRope,reach);if(cheer>0)right.lerp(climbAir.set(.42,py+.93+.12*abs(sin(t*9)),pz+.05),cheer);
  arm(6,1,right);arm(3,-1,rail(-1,new V3()));
  // the blaster hangs across the back
  K.qG.setFromEuler(rE.set(PI/2,0,.6,'ZXY'));K.g.set(.02,0,.24).applyQuaternion(K.qS).add(K.cp);
  for(const o of[c.gun,c.fullGun]){o.position.copy(K.g);o.quaternion.copy(K.qG)}c.magazine.visible=false;c.kick=0;
  settle(c)}
// the ladder rocks under its climber and the bell swings on their pulls
function moveBells(chars){for(const b of BELLS){const c=climberOf(chars,b.team),m=c?climbBeat(c.climb):null,w=m?m.wobble*.25:0,s=m?m.swing*.38:0;
  if(b.ladder.rotation.z===w&&b.bell.rotation.x===s)continue;b.ladder.rotation.z=w;b.bell.rotation.x=s;b.ladder.updateMatrixWorld(true);b.bell.updateMatrixWorld(true)}}
