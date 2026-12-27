'use strict';
/* ================= the change from one state to the next: the last drawn pose fades into the new one, joint by joint =================
   It runs on a finished pose, whatever built it. At a change it keeps how far each joint of the last picture was from the new pose, and lets that shrink to nothing.
   Then the hands are put back on the blaster, the boots on the ground, and the elbows and knees between them.
   A limb that lets go of what it held fades by the turns of its joints: a hand or a boot drawn straight from place to place would pass close to the shoulder or the hip, and the limb would fold up and spring open.
   The body's turns are kept as seen from the soldier, a limb's from the part it hangs on. Places are kept as seen from the part they hang on, so a chest stays on its hips and a hand in its grip all the way through */
const Q_HIPS=0,Q_CHEST=1,Q_HEAD=2,Q_GUN=3,Q_HAND=4,BODY_TURNS=6,Q_UPPER=6,Q_FORE=8,Q_THIGH=10,Q_SHIN=12,Q_BOOT=14,Q_MAG=16,Q_FINGER=17,KEPT_TURNS=Q_FINGER+30;  // two of a thing are left, then right
const P_HIPS=0,P_CHEST=1,P_HEAD=2,P_GUN=3,P_HAND=4,P_SHOULDER=6,P_BOOT=8,P_MAG=10,KEPT_PLACES=11;
const LEAP=1.2;  // metres between two pictures past which a soldier was put somewhere new, not walked there. The foot of the ladder pulls one in from REACH_R
const SWEEP=.9;  // radians a leg swings out on its way from ahead of low hips to behind them. Straight under them, it would go through the ground
const STEP_OVER=.06;  // metres a boot is lifted when it has to come down somewhere else
// `t` counts up to `T` while a change fades, `was` is the last picture, `off` what was left between it and the new pose at the change, and x, y, z and yaw where the last picture stood.
// `carried` is whether the gait had the legs in the last picture, `stands` whether it had them on both sides of the change, and `loose` whether each hand lets go of the blaster or takes hold of it
const newFade=()=>({state:-1,reloads:false,carried:false,stands:false,loose:[false,false],sweep:[0,0],t:0,T:0,x:0,y:0,z:0,yaw:0,wasQ:new Float32Array(KEPT_TURNS*4),wasP:new Float32Array(KEPT_PLACES*3),offQ:new Float32Array(KEPT_TURNS*4),offP:new Float32Array(KEPT_PLACES*3)});
const clearFade=s=>{s.state=-1;s.t=s.T=0};
const nowQ=new Float32Array(KEPT_TURNS*4),nowP=new Float32Array(KEPT_PLACES*3),AT_REST=new Q4();
const F={v:J(),w:J(),hips:J(),shoulder:J(),wrist:J(),boot:J(),q:new Q4(),r:new Q4(),qGun:new Q4(),qHand:new Q4(),qWas:new Q4()};
const putQ=(A,i,q)=>{i*=4;A[i]=q.x;A[i+1]=q.y;A[i+2]=q.z;A[i+3]=q.w},getQ=(A,i,q)=>q.set(A[i*4],A[i*4+1],A[i*4+2],A[i*4+3]);
const putP=(A,i,v)=>{i*=3;A[i]=v.x;A[i+1]=v.y;A[i+2]=v.z},getP=(A,i,v)=>v.set(A[i*3],A[i*3+1],A[i*3+2]);
const seenFrom=(v,at,q)=>v.sub(at).applyQuaternion(F.r.copy(q).invert());
const hangOn=(i,o,on)=>putP(nowP,i,seenFrom(F.v.copy(o.position),on.position,on.quaternion));
const keepOn=(i,o,on)=>putQ(nowQ,i,F.q.copy(on.quaternion).invert().multiply(o.quaternion));
function readPose(c){const B=c.bones,g=c.gun,m=c.magazine;
  putP(nowP,P_HIPS,B[0].position);hangOn(P_CHEST,B[1],B[0]);hangOn(P_HEAD,B[2],B[1]);hangOn(P_GUN,g,B[1]);hangOn(P_MAG,m,g);
  putQ(nowQ,Q_HIPS,B[0].quaternion);putQ(nowQ,Q_CHEST,B[1].quaternion);putQ(nowQ,Q_HEAD,B[2].quaternion);putQ(nowQ,Q_GUN,g.quaternion);keepOn(Q_MAG,m,g);
  for(let k=0;k<2;k++){const arm=3+3*k,leg=9+3*k;hangOn(P_SHOULDER+k,B[arm],B[1]);hangOn(P_HAND+k,B[arm+2],B[1]);putP(nowP,P_BOOT+k,B[leg+2].position);
    putQ(nowQ,Q_HAND+k,B[arm+2].quaternion);
    keepOn(Q_UPPER+k,B[arm],B[1]);keepOn(Q_FORE+k,B[arm+1],B[arm]);keepOn(Q_THIGH+k,B[leg],B[0]);keepOn(Q_SHIN+k,B[leg+1],B[leg]);keepOn(Q_BOOT+k,B[leg+2],B[leg+1])}
  for(let i=Q_FINGER;i<KEPT_TURNS;i++)putQ(nowQ,i,B[BN+i-Q_FINGER].quaternion)}
// hand k of a picture as its blaster sees it, into F.wrist and F.qHand
function inGrip(Q,P,k){getQ(Q,Q_GUN,F.qGun).invert();getP(P,P_GUN,F.w);getP(P,P_HAND+k,F.wrist).sub(F.w).applyQuaternion(getQ(Q,Q_CHEST,F.q)).applyQuaternion(F.qGun);getQ(Q,Q_HAND+k,F.qHand).premultiply(F.qGun)}
// the turn that takes `now` to `was`, the short way round
const keepTurn=(s,i,was,now)=>{F.r.copy(now).invert().premultiply(was);if(F.r.w<0)F.r.set(-F.r.x,-F.r.y,-F.r.z,-F.r.w);putQ(s.offQ,i,F.r)};
function startFade(s,state){const{wasQ,wasP,offQ,offP}=s;
  for(let i=0;i<KEPT_TURNS;i++)keepTurn(s,i,getQ(wasQ,i,F.q),getQ(nowQ,i,F.qHand));
  for(let i=0;i<offP.length;i++)offP[i]=wasP[i]-nowP[i];
  const low=state===VAULTING?0:1-ss(.35,.7,(getP(wasP,P_HIPS,F.v).y+getP(nowP,P_HIPS,F.w).y)/2);
  for(let n=0;n<2;n++)s.sweep[n]=low*SWEEP*across(s,n);
  for(let k=0;k<2;k++)if(!s.loose[k]){inGrip(wasQ,wasP,k);F.v.copy(F.wrist);F.qWas.copy(F.qHand);inGrip(nowQ,nowP,k);putP(offP,P_HAND+k,F.v.sub(F.wrist));keepTurn(s,Q_HAND+k,F.qWas,F.qHand)}}
// how opposite a boot of the last picture and of the new one lie from the hips, 0..1
const fromHip=(Q,P,n,v)=>getP(P,P_BOOT+n,v).sub(getP(P,P_HIPS,F.w)).sub(F.w.set(n?HIP:-HIP,-.04,0).applyQuaternion(getQ(Q,Q_HIPS,F.q))).normalize();
const across=(s,n)=>ss(-.3,.8,-fromHip(s.wasQ,s.wasP,n,F.wrist).dot(fromHip(nowQ,nowP,n,F.boot)));
// the last picture as seen from where the soldier stands now: the ladder takes one by the feet, and lets go at a height
function follow(s,c){F.q.setFromAxisAngle(UP,s.yaw-c.yaw);F.qHand.setFromAxisAngle(UP,-c.yaw);F.w.set(s.x-c.x,s.y-c.y,s.z-c.z).applyQuaternion(F.qHand);
  for(let i=0;i<BODY_TURNS;i++)putQ(s.wasQ,i,getQ(s.wasQ,i,F.r).premultiply(F.q));
  for(let i=0;i<3;i++){const p=i?P_BOOT+i-1:P_HIPS;putP(s.wasP,p,getP(s.wasP,p,F.v).applyQuaternion(F.q).add(F.w))}}
// a turn or a place of the new pose, with the share k of what the old one was off by
const fadeQ=(s,i,k,q)=>q.premultiply(F.r.copy(AT_REST).slerp(getQ(s.offQ,i,F.q),k)),fadeP=(s,i,k,v)=>v.addScaledVector(getP(s.offP,i,F.v),k);
const turned=(s,i,k,q)=>fadeQ(s,i,k,getQ(nowQ,i,q)),placed=(s,i,k,v)=>fadeP(s,i,k,getP(nowP,i,v));
// how far the lower end of a sole is under the body's own ground, for an ankle at `at` turned by q
const sunk=(at,q)=>max(0,-at.y-min(F.v.set(0,-FOOT,HEEL).applyQuaternion(q).y,F.w.set(0,-FOOT,BALL).applyQuaternion(q).y));
// Where an elbow or a knee points, into K.pole, for a limb from `from` to `to` whose upper bone is still turned by q. bend is ik's.
// A straight limb shows it only by the hinge across the bone, and a folded one best by the way to the joint, so it is both
function pointJoint(q,from,to,bend){F.v.copy(to).sub(from).normalize();K.pole.set(bend,0,0).applyQuaternion(q).cross(F.v);F.w.set(0,-1,0).applyQuaternion(q);K.pole.add(F.w.addScaledVector(F.v,-F.w.dot(F.v)))}
// keeps an elbow (way 1) or a knee (way -1) from folding past FOLD, where the new pose moved on under what was left of the old one
function folded(q,way){const a=2*atan2(q.x*way*(q.w<0?-1:1),abs(q.w));return a>FOLD||a<-PI/2?q.set(sin(FOLD/2)*way,0,0,cos(FOLD/2)):q}
// Where a limb ends, into `end`, by the fading turns of its two bones. `i` is the upper bone's and `on` the turn of the part it hangs on. It leaves the turns of the two in F.qHand and F.qWas
function limbEnd(s,i,k,on,from,bones,end,side=0){turned(s,i,k,F.qHand).premultiply(on);if(side)F.qHand.premultiply(F.r.setFromAxisAngle(AZ,side));folded(turned(s,i+2,k,F.qWas),i<Q_THIGH?1:-1).slerp(AT_REST,abs(side)*.5).premultiply(F.qHand);end.set(0,-bones[0],0).applyQuaternion(F.qHand).add(from);return end.add(F.v.set(0,-bones[1],0).applyQuaternion(F.qWas))}
const HELD=[0,1].map(()=>({at:J(),q:new Q4()}));
function layFade(c,s,k){const B=c.bones,g=c.gun,chest=B[1],R=reloadOf(c);
  // where each hand belongs on the blaster is read off the new pose, before the blaster moves
  for(let n=0;n<2;n++){const h=HELD[n];if(s.loose[n])getQ(nowQ,Q_HAND+n,h.q);else{inGrip(nowQ,nowP,n);fadeP(s,P_HAND+n,k,h.at.copy(F.wrist));h.q.copy(F.qHand)}fadeQ(s,Q_HAND+n,k,h.q)}
  placed(s,P_HIPS,k,B[0].position);turned(s,Q_HIPS,k,B[0].quaternion);turned(s,Q_CHEST,k,chest.quaternion);turned(s,Q_HEAD,k,B[2].quaternion);turned(s,Q_GUN,k,g.quaternion);
  placed(s,P_CHEST,k,chest.position).applyQuaternion(B[0].quaternion).add(B[0].position);placed(s,P_HEAD,k,B[2].position).applyQuaternion(chest.quaternion).add(chest.position);placed(s,P_GUN,k,g.position).applyQuaternion(chest.quaternion).add(chest.position);
  B[15].position.set(0,.1,0).applyQuaternion(B[0].quaternion).add(B[0].position);B[15].quaternion.copy(B[0].quaternion).slerp(chest.quaternion,.5);
  c.fullGun.position.copy(g.position);c.fullGun.quaternion.copy(g.quaternion);
  // elbows and knees bend about the hinge that the fading upper arm or thigh has
  for(let n=0;n<2;n++){const h=HELD[n];placed(s,P_SHOULDER+n,k,F.shoulder).applyQuaternion(chest.quaternion).add(chest.position);
    if(s.loose[n])limbEnd(s,Q_UPPER+n,k,chest.quaternion,F.shoulder,ARM,h.at);else{h.at.applyQuaternion(g.quaternion).add(g.position);h.q.premultiply(g.quaternion);slideShoulder(F.shoulder,h.at);turned(s,Q_UPPER+n,k,F.qHand).premultiply(chest.quaternion)}
    pointJoint(F.qHand,F.shoulder,h.at,-1);setArm(c,n?1:-1,F.shoulder,h.at,h.q)}
  if(R>MAG.out&&R<MAG.home)carryMag(B[5].position,B[5].quaternion,c.magazine.position,c.magazine.quaternion);else{placed(s,P_MAG,k,c.magazine.position).applyQuaternion(g.quaternion).add(g.position);turned(s,Q_MAG,k,c.magazine.quaternion).premultiply(g.quaternion)}
  for(let i=Q_FINGER;i<KEPT_TURNS;i++)turned(s,i,k,B[BN+i-Q_FINGER].quaternion);
  for(let n=0;n<2;n++){const b=9+3*n,boot=B[b+2],at=F.boot.copy(boot.position),low=sunk(at,boot.quaternion);
    F.hips.set(n?HIP:-HIP,-.04,0).applyQuaternion(B[0].quaternion).add(B[0].position);
    // a boot the gait had before and has now is where it stands or swings already
    if(s.stands)turned(s,Q_THIGH+n,k,F.qHand).premultiply(B[0].quaternion);
    else{limbEnd(s,Q_THIGH+n,k,B[0].quaternion,F.hips,LEG,at,(n?1:-1)*s.sweep[n]*sin(PI*k));turned(s,Q_BOOT+n,k,boot.quaternion).premultiply(F.qWas);if(c.legs>.5)at.y+=min(STEP_OVER,getP(s.offP,P_BOOT+n,F.v).length()*.4)*sin(PI*k);at.y+=max(0,sunk(at,boot.quaternion)-low)}
    pointJoint(F.qHand,F.hips,at,1);ik(B[b],B[b+1],F.hips,at,LEG[0],LEG[1],K.pole,1);
    boot.position.copy(at);const cap=B[n?17:16];cap.position.copy(B[b+1].position);cap.quaternion.copy(B[b].quaternion).slerp(B[b+1].quaternion,.5)}
  K.hp.copy(B[2].position);K.g.copy(g.position);K.qG.copy(g.quaternion)}
// Fades the pose the soldier's bones hold, dt seconds after the last. No time passed means the same picture again
function fadePose(c,dt){const s=c.fade,going=s.state>=0,state=dt>0||!going?doing(c):s.state,reloads=dt>0||!going?reloadOf(c)>0:s.reloads;
  readPose(c);
  if(going&&dt>0){if(!(hypot(c.x-s.x,c.z-s.z)<LEAP))clearFade(s);s.t+=dt}
  if(s.state>=0&&(state!==s.state||reloads!==s.reloads)){const carried=c.legs>.5;const ladder=state===CLIMBING||s.state===CLIMBING;const under=s.t-dt<s.T;s.loose[1]=ladder||under&&s.loose[1];s.loose[0]=ladder||state===OUT||s.state===OUT||under&&s.loose[0];if(ladder)follow(s,c);s.stands=s.carried&&carried&&(s.stands||s.t-dt>=s.T)&&state!==VAULTING&&s.state!==VAULTING;startFade(s,state);s.T=max(s.T-s.t+dt,(state===s.state?CHANGE_TIME[RELOADING][state]:CHANGE_TIME[s.state][state])/100);s.t=dt}
  s.state=state;s.reloads=reloads;s.carried=c.legs>.5;s.x=c.x;s.y=c.y;s.z=c.z;s.yaw=c.yaw;
  if(s.t<s.T){layFade(c,s,1-ss(0,s.T,s.t));readPose(c)}
  s.wasQ.set(nowQ);s.wasP.set(nowP)}
