'use strict';
/* ================= the climb: ladder-match moves, the ladder's wobble and the hand on the bell's rope ================= */
const climbAt=new V3(),climbHand=new V3();  // a wrist handed to setArm must not be one of K, which the arm solve writes over
// How each hand holds on. palm: where the middle of what it grips sits in hand space. bar: round the ladder's wood. cord: the tighter fist on the bell's rope
const CLIMB_GRIP=Object.fromEntries([['L',1],['R',-1]].map(([k,s])=>{const fist=(a,b,c)=>shape(k,[a,b,c],[a,b,c],[a,b,c],[a,b,c],[20,30,25,22,-30]);
  return[k,{palm:new V3(.042*s,-.088,0),bar:fist(48,66,44),cord:fist(72,88,58),rail:handQ([0,0,-1],[.08*s,1,0]),rung:handQ([0,0,-1],[s,0,0]),pump:handQ([0,1,0],[0,0,-1])}]}));
// where in the moves t is: rung and part of a step, the reach, three pulls, then the fist pump
function climbBeat(t){const k=min(2,floor(t/STEP)),f=clamp(t/STEP-k),after=t-CLIMB,lead=k%2?1:-1;
  return{k,f,lead,reach:ss(STEP*3,CLIMB-.05,t),pull:after>0&&after<1.2?abs(sin(after/.4*PI)):0,cheer:ss(1.3,1.7,after),
    wobble:t<STEP*3?sin(f*PI)*.03*lead:0,
    look:ss(2.1,2.3,t)*(1-ss(2.6,2.8,t))}}  // one look over the shoulder on the third step
// Where the rope is held, in the climber's space, and how it lies there. Nobody has touched it before the first pull, and a hand that let go leaves it from where it hangs still.
// LET_GO: seconds after the first pull. TILT: how much of the rope's lean the hand takes on, for a wrist gives way to only part of it
const LET_GO=1.3,TILT=.6,STILL=new V3(0,LINK(GRIPPED),0).add(BEAM),PLUMB=new Q4(),rope={at:new V3(),q:new Q4()};
function findRope(c){const after=c.climb-CLIMB,{p,q}=BELLS.find(b=>b.team===c.team).swing.grip,k=after<0?1:ss(LET_GO,LET_GO+.12,after);rope.at.copy(p).add(BEAM).lerp(STILL,k);rope.q.copy(q).slerp(PLUMB,1-(1-k)*TILT)}
function poseClimb(c){const B=c.bones,t=c.climb,{k,f,lead,reach,pull,cheer,wobble,look}=climbBeat(t);
  const stepZ=y=>-.18-.48*y/1.5+.02,h0=RUNG*k,h1=RUNG*(k+1),foot={},rise=climbRise(t);
  // lead foot, body, trail foot
  for(const sd of[-1,1]){const u=sd===lead?ss(0,.45,f):ss(.55,1,f);foot[sd]=new V3(sd*.14,mix(h0,h1,u)+sin(u*PI)*.1+FOOT,mix(k?stepZ(h0):.05,stepZ(h1),u)+sin(u*PI)*.1)}
  const pz=(rise<RUNG?mix(.12,stepZ(RUNG)+.14,rise/RUNG):stepZ(rise)+.14)+.1*reach,py=.9+rise-.05*sin(clamp((f-.25)/.6)*PI)*(1-reach)-.03*(1-reach)-.04*pull;
  K.pp.set(wobble,py,pz);K.qP.setFromAxisAngle(AZ,-wobble*.5);K.qS.copy(K.qP).multiply(K.qT.setFromAxisAngle(AX,mix(-.28,-.22,reach)+.06*pull));
  B[0].position.copy(K.pp);B[0].quaternion.copy(K.qP);K.cp.set(0,.305,0).applyQuaternion(K.qS).add(K.pp);B[1].position.copy(K.cp);B[1].quaternion.copy(K.qS);
  B[15].position.set(0,.1,0).applyQuaternion(K.qP).add(K.pp);B[15].quaternion.copy(K.qP).slerp(K.qS,.5);
  K.hp.set(0,.202,0).applyQuaternion(K.qS).add(K.cp);B[2].position.copy(K.hp);B[2].quaternion.setFromEuler(rE.set(mix(.05,.45,reach)-.15*cheer,look*1.3,0,'YXZ'));
  for(const sd of[-1,1]){const b=sd<0?9:12;K.a.set(sd*.096,-.04,0).applyQuaternion(K.qP).add(K.pp);K.pole.set(sd*.35,0,-1);ik(B[b],B[b+1],K.a,K.b.copy(foot[sd]),LEG[0],LEG[1],K.pole,1);
    B[b+2].position.copy(K.b);B[b+2].quaternion.setFromEuler(rE.set(0,-sd*.12,0,'YXZ'));const cap=B[sd>0?17:16];cap.position.copy(B[b+1].position);cap.quaternion.copy(B[b].quaternion).slerp(B[b+1].quaternion,.5)}
  // hands: the side rails, then over the ladder's top. The left stays there while the right rings the rope, then pumps the air.
  // An elbow points back and out on the ladder and out and down under a raised arm, so no arm folds behind the head
  const up=ss(.24,.42,rise);  // inside the second step, so the hands never wait between the rails and the top
  for(const sd of[-1,1]){const k=sd<0?'L':'R',G=CLIMB_GRIP[k],y=clamp(rise+1.1,.95,1.45),at=climbHand.set(sd*(.36-.08*y/1.5),y,-.18-.48*y/1.5),q=K.qH.copy(G.rail),ring=sd>0?reach:0;
    at.lerp(climbAt.set(sd*.17,1.52,-.63),up);q.slerp(G.rung,up);bend(c.fingers[k],G.bar,G.cord,ring);
    if(ring>0){findRope(c);at.lerp(rope.at,ring);q.slerp(K.qC.copy(rope.q).multiply(G.rail),ring)}
    if(sd>0&&cheer>0){at.lerp(climbAt.set(.36,py+.85+.12*abs(sin(t*9)),pz-.28),cheer);q.slerp(G.pump,cheer)}
    at.sub(climbAt.copy(G.palm).applyQuaternion(q));
    // the shoulder of the raised arm lifts and comes forward with it, and the other drops toward the ladder's top
    const low=sd<0?reach:0;K.a.set(sd*.196,.148+.05*ring-.04*low,.008-.05*ring-.07*low).applyQuaternion(K.qS).add(K.cp);K.pole.set(sd,-.6,mix(.5,-.6,ring));setArm(c,sd,K.a,at,q)}
  // the blaster hangs across the back
  K.qG.setFromEuler(rE.set(PI/2,0,.6,'ZXY'));K.g.set(.02,0,.24).applyQuaternion(K.qS).add(K.cp);
  for(const o of[c.gun,c.fullGun]){o.position.copy(K.g);o.quaternion.copy(K.qG)}c.magazine.quaternion.copy(K.qG);c.magazine.position.copy(MAGC).applyQuaternion(K.qG).add(K.g);c.kick=c.legs=0}
// Moves the bells on by dt seconds, drawn by the hand of whoever is ringing, and sounds each strike of a clapper
function swingBells(chars,dt){for(const b of BELLS){const c=climberOf(chars,b.team),after=c?c.climb-CLIMB:-1,hit=b.swing.step(dt,after>=0&&after<LET_GO?climbBeat(c.climb).pull:null);
  if(hit>0)audio?.bell(b.hang,min(1,.25+hit*.3))}}
// Draws the ladders rocking under their climbers, and the bells. A replay's past ends before anyone rings, so its bells hang still
function moveBells(chars,past=false){for(const b of BELLS){const c=climberOf(chars,b.team),w=c?climbBeat(c.climb).wobble*.25:0,L=past?b.swing.rest:b.swing.now;
  if(b.ladder.rotation.z!==w){b.ladder.rotation.z=w;b.ladder.updateMatrixWorld(true)}if(b.drawn!==L||!past&&b.swing.awake)hangBell(b,L)}}
