'use strict';
/* ================= the change from one state to the next: the old pose goes on at its own speed and comes to rest while the new one takes over, part by part =================
   It runs on a finished pose, whatever built it. At a change it keeps the last picture and how fast each part moved in it. From there the old pose coasts to a stop and the new one fades in over it, on one curve that starts and ends without a jolt.
   Then the hands are put back on the blaster, the boots on the ground, and the elbows and knees between them, and no part may go deeper into the body than in the two poses.
   An arm or a leg is kept as the way it points, which side its joint is on, and how far that joint is bent: any mix of two of those is an arm or a leg a body could have.
   A hand or a boot drawn straight from place to place would pass close to the shoulder or the hip, and the limb would fold up and spring open.
   The turns of the body, the blaster, the legs and the boots are kept as seen from the soldier, an arm's from the chest. Places are kept as seen from the part they hang on, so a chest stays on its hips and a hand in its grip all the way through */
const Q_HIPS=0,Q_CHEST=1,Q_HEAD=2,Q_GUN=3,BODY_TURNS=3,Q_LIMB=4,Q_LEG=6,Q_HAND=8,Q_BOOT=10,Q_MAG=12,Q_FINGER=13,KEPT_TURNS=Q_FINGER+30;  // of two of a thing the left is first. The limbs are the arms, then the legs
const P_HIPS=0,P_CHEST=1,P_HEAD=2,P_GUN=3,P_HAND=4,P_SHOULDER=6,P_MAG=8,P_ON_CHEST=9,KEPT_PLACES=10,BEND=KEPT_PLACES*3,KEPT_NUMBERS=BEND+4;  // after the places, in the same list, how far each limb is bent
const LEAP=1.2;  // metres between two pictures past which a soldier was put somewhere new, not walked there. The foot of the ladder pulls one in from REACH_R
const SWEEP=.9;  // radians a leg swings out on its way from ahead of low hips to behind them. Straight under them, it would go through the ground
const STEP_OVER=.06;  // metres a boot is lifted when it has to come down somewhere else
const LONGER=1.35;  // times the seconds of CHANGE_TIME: a fade that starts at the old speed needs them to slow down in
const HEAVE=105,CATCH_UP=50;  // radians a second, each second: the most the hips, the chest or the head change their speed of turning by, which a sprint's own swing keeps well under, and how hard they slow down as they catch up with a pose that got ahead of them
const SWING_ON=6,TURN_ON=9,MOVE_ON=3;  // the most speed the old pose goes on with: radians a second for a limb and for the body, and metres a second. A whole stride's swing would take a leg far past where it is going
const THROW=88,WHIP=21;  // the hardest a fade may throw the body round, in radians a second each second, and the fastest it may swing a limb, in radians a second. A change that asks for more takes longer
const newFade=()=>{const turns=()=>new Float32Array(KEPT_TURNS*4),numbers=()=>new Float32Array(KEPT_NUMBERS);
  // `t` counts up to `T` while a change fades. The place of the hips fades for `hipsT`. The turns of the hips, the chest and the head fade for `bodyT`, and `lag` is how far behind their pose each of them is, `goal` being that pose. `shown` is that clock at the last picture, for a replay moves it on between two.
  // `was` and `prior` are the last two pictures, `at` the one the old pose goes on from and `vel` its speeds. Everything here is plain data: a recorded match copies it
  return{state:-1,reload:0,emote:-1,carried:false,stands:false,ladder:false,changed:false,untimed:false,lags:false,loose:[false,false],free:[false,false],sweep:[0,0],fold:[0,0],step:[0,0],t:0,T:0,hipsT:0,bodyT:0,shown:0,dt:0,x:0,z:0,yaw:0,ground:0,from:0,
    spin:new Float32Array(BODY_TURNS*3),pitch:0,nod:0,round:0,kick:0,shove:0,deep:new Float32Array(KEPT_OUT*BODY_ROOM.length),grip:[0,1].map(()=>({at:[0,0,0],q:[0,0,0,1]})),limbs:[0,1,2,3].map(()=>({at:[0,0,0],speed:[0,0,0],ahead:0})),aside:[[0,0,0],[0,0,0]],
    wasQ:turns(),wasN:numbers(),priorQ:turns(),priorN:numbers(),rawQ:new Float32Array(BODY_TURNS*4),goalQ:new Float32Array(BODY_TURNS*4),lagQ:new Float32Array(BODY_TURNS*4),atQ:turns(),atN:numbers(),velQ:new Float32Array(KEPT_TURNS*3),velN:numbers(),sideQ:turns()}};
const clearFade=s=>{s.state=-1;s.t=s.T=s.hipsT=s.bodyT=s.shown=s.dt=s.nod=s.round=s.shove=0;s.changed=s.untimed=s.lags=false;s.spin.fill(0)};
const nowQ=new Float32Array(KEPT_TURNS*4),nowN=new Float32Array(KEPT_NUMBERS),NO_TURN=new Q4();
const F={v:J(),w:J(),hips:J(),shoulder:J(),wrist:J(),boot:J(),out:J(),push:J(),point:J(),plain:J(),aside:J(),q:new Q4(),r:new Q4(),p:new Q4(),qGun:new Q4(),qHand:new Q4(),qLimb:new Q4()};
const putQ=(A,i,q)=>{i*=4;A[i]=q.x;A[i+1]=q.y;A[i+2]=q.z;A[i+3]=q.w},getQ=(A,i,q)=>q.set(A[i*4],A[i*4+1],A[i*4+2],A[i*4+3]);
const putP=(A,i,v)=>{i*=3;A[i]=v.x;A[i+1]=v.y;A[i+2]=v.z},getP=(A,i,v)=>v.set(A[i*3],A[i*3+1],A[i*3+2]);
const hangOn=(i,o,on,q=on.quaternion)=>putP(nowN,i,F.v.copy(o.position).sub(on.position).applyQuaternion(F.r.copy(q).conjugate()));
const keepOn=(i,o,on)=>putQ(nowQ,i,F.q.copy(on).conjugate().multiply(o.quaternion));
const aboutX=(q,a)=>q.set(sin(a/2),0,0,cos(a/2)),nearTurn=(a,to)=>a-TAU*floor((a-to)/TAU+.5);
// A turn as an axis times its angle, into `to`, and back
const AXIS=[0,0,0];
function toAxis(q,to=AXIS){const l=hypot(q.x,q.y,q.z),k=l<1e-7?2:2*atan2(l,q.w)/l;to[0]=q.x*k;to[1]=q.y*k;to[2]=q.z*k;return to}
const fromAxis=(q,x,y,z)=>{const a=hypot(x,y,z),k=a<1e-7?.5:sin(a/2)/a;return q.set(x*k,y*k,z*k,cos(a/2))};
const shortWay=q=>q.w<0?q.set(-q.x,-q.y,-q.z,-q.w):q;
const turnTo=(from,to,i,q)=>shortWay(getQ(to,i,q).multiply(getQ(from,i,F.q).conjugate()));  // what takes turn i of one picture to that of the other
// the angle between an upper bone and the line from its root to the end of a limb bent by `a`, and how long that line is
const offLine=(bones,a)=>atan2(bones[1]*sin(a),bones[0]+bones[1]*cos(a)),spanOf=(bones,a)=>sqrt(bones[0]**2+bones[1]**2+2*bones[0]*bones[1]*cos(a));
// A limb of two bones as one turn, as seen by `on`, and a bend. way is 1 for an elbow and -1 for a knee. It leaves the limb's turn as seen from the soldier in F.qLimb
function readLimb(i,upper,lower,on,bones,way){const q=shortWay(F.q.copy(upper.quaternion).conjugate().multiply(lower.quaternion)),a=2*atan2(way*q.x,q.w);
  nowN[BEND+i]=a;F.qLimb.copy(upper.quaternion).multiply(aboutX(F.r,way*offLine(bones,a)));putQ(nowQ,Q_LIMB+i,F.q.copy(on).conjugate().multiply(F.qLimb))}
// The blaster's place as an angle about the spine, 0 at the right side, a height and a distance: from the back to the front it goes round the right side, not through the body
const roundBody=i=>{i*=3;const x=nowN[i],z=nowN[i+2];nowN[i]=atan2(z,x);nowN[i+2]=hypot(x,z)},offRound=v=>v.set(cos(v.x)*v.z,v.y,sin(v.x)*v.z);
function readPose(c){const B=c.bones,g=c.gun,m=c.magazine;
  putP(nowN,P_HIPS,B[0].position);nowN[P_HIPS*3+1]+=c.y;hangOn(P_CHEST,B[1],B[0]);hangOn(P_HEAD,B[2],B[1]);hangOn(P_GUN,g,B[1],NO_TURN);roundBody(P_GUN);hangOn(P_ON_CHEST,g,B[1]);roundBody(P_ON_CHEST);hangOn(P_MAG,m,g);
  putQ(nowQ,Q_HIPS,B[0].quaternion);putQ(nowQ,Q_CHEST,B[1].quaternion);putQ(nowQ,Q_HEAD,B[2].quaternion);putQ(nowQ,Q_GUN,g.quaternion);keepOn(Q_MAG,m,g.quaternion);
  for(let k=0;k<2;k++){const arm=3+3*k,leg=9+3*k;hangOn(P_SHOULDER+k,B[arm],B[1]);hangOn(P_HAND+k,B[arm+2],B[1]);
    readLimb(k,B[arm],B[arm+1],B[1].quaternion,ARM,1);keepOn(Q_HAND+k,B[arm+2],F.qLimb);
    readLimb(2+k,B[leg],B[leg+1],NO_TURN,LEG,-1);putQ(nowQ,Q_BOOT+k,B[leg+2].quaternion)}
  for(let i=Q_FINGER;i<KEPT_TURNS;i++)putQ(nowQ,i,B[BN+i-Q_FINGER].quaternion)}
// hand k of a picture as its blaster sees it, into F.wrist and F.qHand
function inGrip(Q,N,k){getQ(Q,Q_GUN,F.qGun).conjugate();getQ(Q,Q_CHEST,F.q);getP(N,P_HAND+k,F.wrist).applyQuaternion(F.q).sub(offRound(getP(N,P_GUN,F.w))).applyQuaternion(F.qGun);
  F.qHand.copy(F.qGun).multiply(F.q).multiply(getQ(Q,Q_LIMB+k,F.r)).multiply(getQ(Q,Q_HAND+k,F.r))}
/* ---------- a limb's turn as three angles: how far it points ahead of straight down, how far to the left, and its roll ----------
   Mixed like this a leg goes from ahead to behind under the hips, never over them, a raised arm comes down in front, and its elbow goes round the outside */
const LIMB_NOW=[0,0,0],LIMB_PRIOR=[0,0,0],ARM_BACK=-1.9,MIDDLE_ROLL=[-PI/2,PI/2,0,0];  // an arm further back than ARM_BACK radians has been raised past overhead
const limbTurn=(a,q)=>q.setFromAxisAngle(AX,a[0]).multiply(F.p.setFromAxisAngle(AZ,a[1])).multiply(F.p.setFromAxisAngle(UP,a[2]));
function limbAngles(i,Q,to){const q=getQ(Q,Q_LIMB+i,F.q),v=F.v.set(0,-1,0).applyQuaternion(q);to[1]=Math.asin(clamp(v.x,-1,1));to[0]=atan2(-v.z,-v.y);if(i<2&&to[0]<ARM_BACK)to[0]+=TAU;
  to[2]=0;const r=limbTurn(to,F.r).conjugate().multiply(q);to[2]=nearTurn(2*atan2(r.y,r.w),MIDDLE_ROLL[i]);return to}
/* ---------- where the old pose goes on from, and how fast ---------- */
function startTurns(s,from,to){const{wasQ,priorQ,atQ,velQ,sideQ}=s,back=s.dt;
  for(let i=from;i<to;i++){const j=i*3;putQ(atQ,i,getQ(wasQ,i,F.r));putQ(sideQ,i,NO_TURN);toAxis(turnTo(priorQ,wasQ,i,F.r));
    const most=i<BODY_TURNS?TURN_ON:SWING_ON,k=back?min(1/back,most/max(hypot(...AXIS),1e-9)):0;for(let n=0;n<3;n++)velQ[j+n]=AXIS[n]*k}}
// How long the hips, the chest and the head need to come round with no more than THROW. Its curve bends the most near these points: each holds how hard the way to go pulls there, the old speed, and the speed the new pose has itself
const PULLS=[.15,.25,.35,.45,.55,.65,.75,.85].map(u=>{const p=u*(-60+u*(180-120*u));return[p,u*(-36+u*(96-60*u)),60*u*u*(1-u)**2-u*p]});
function timeToTurn(s,T){for(let i=0;i<BODY_TURNS;i++){const a=toAxis(turnTo(nowQ,s.atQ,i,F.r)),V=s.velQ,W=s.spin,j=i*3;
  for(let n=0;n<16&&PULLS.some(([way,old,own])=>{const pull=k=>a[k]*way/T+V[j+k]*old+W[j+k]*own;return hypot(pull(0),pull(1),pull(2))>THROW*T});n++)T*=1.05}return T}
// The old pose goes on from the last picture, so the clocks start there. How fast the new one moves shows in the next, and only then is it known how long the body needs
function startBody(s,T){startTurns(s,0,BODY_TURNS);s.bodyT=max(s.bodyT-s.shown,T);s.untimed=true}
const foldFor=span=>2*Math.acos(min(1,span/(LEG[0]+LEG[1])));  // how far a knee bends for a leg that long, roughly
function startFade(s,state,T){const{wasQ,wasN,priorN,atN,velN}=s,back=s.dt;startTurns(s,BODY_TURNS,KEPT_TURNS);
  for(let i=0;i<KEPT_NUMBERS;i++){const most=i<BEND?MOVE_ON:SWING_ON;atN[i]=wasN[i];velN[i]=back?clamp((wasN[i]-priorN[i])/back,-most,most):0}
  for(let i=0;i<4;i++){const l=s.limbs[i];limbAngles(i,wasQ,l.at);limbAngles(i,s.priorQ,LIMB_PRIOR);l.ahead=limbAngles(i,nowQ,LIMB_NOW)[0];for(let j=0;j<3;j++)l.speed[j]=back?clamp(nearTurn(l.at[j]-LIMB_PRIOR[j],0)/back,-SWING_ON,SWING_ON):0}
  for(let k=0;k<2;k++)if(!s.loose[k]){const h=s.grip[k];inGrip(wasQ,wasN,k);F.wrist.toArray(h.at);F.qHand.toArray(h.q)}
  const y=P_HIPS*3+1,tall=(wasN[y]+nowN[y])/2-s.ground,low=state===VAULTING?0:1-ss(.35,.7,tall);let far=0;
  for(let n=0;n<2;n++){const old=ankleOf(wasQ,wasN,n,F.wrist),next=ankleOf(nowQ,nowN,n,F.boot);s.step[n]=min(STEP_OVER,old.distanceTo(next)*.4);s.sweep[n]=low*SWEEP*ss(-.3,.8,-old.normalize().dot(next.normalize()));
    // halfway, a knee bends as far as it has to for the boot to stay off the ground
    const a=LIMB_NOW,b=s.limbs[2+n].at,bend=(wasN[BEND+2+n]+nowN[BEND+2+n])/2;limbAngles(2+n,nowQ,a);const down=cos((a[0]+b[0])/2)*cos((a[1]+b[1])/2+(n?1:-1)*s.sweep[n]),room=max(.2,tall-.24-(s.from-s.ground)/2)/max(down,.01);
    s.fold[n]=state===VAULTING||room>=spanOf(LEG,bend)?0:max(0,foldFor(room)-bend);
    const way=i=>hypot(...toAxis(turnTo(nowQ,wasQ,i,F.r)));if(s.loose[n])far=max(far,way(Q_LIMB+n)+way(Q_HAND+n));if(!s.stands)far=max(far,way(Q_LEG+n)+abs(wasN[BEND+2+n]-nowN[BEND+2+n])/2+s.fold[n]+s.sweep[n])}
  s.T=max(s.T-s.shown,T,far*1.875/WHIP);
  // A dive gets out of a dart's way, so its hips take the head down in the time set for the change, without waiting for the limbs. In any other change that would push the legs into the waist and the ground
  s.hipsT=state===DIVING?max(s.hipsT-s.shown,T/LONGER):s.T;
  // hips that were going down may not coast on through the ground
  velN[y]=max(velN[y],-(2.5*max(0,wasN[y]-nowN[y])+2*max(0,nowN[y]-s.ground-.5))/s.hipsT)}
// where an ankle is from its hip in a picture, as seen from the soldier
const ankleOf=(Q,N,n,v)=>v.set(0,-spanOf(LEG,N[BEND+2+n]),0).applyQuaternion(getQ(Q,Q_LEG+n,F.q));
// the last two pictures as seen from where the soldier stands now: the ladder takes one by the feet, and lets go at a height
const SEEN=[Q_HIPS,Q_CHEST,Q_HEAD,Q_GUN,Q_LEG,Q_LEG+1,Q_BOOT,Q_BOOT+1];
function follow(s,c){F.qHand.setFromAxisAngle(UP,s.yaw-c.yaw);F.w.set(s.x-c.x,0,s.z-c.z).applyQuaternion(F.r.setFromAxisAngle(UP,-c.yaw));
  for(const[Q,N]of[[s.wasQ,s.wasN],[s.priorQ,s.priorN]]){for(const i of SEEN)putQ(Q,i,getQ(Q,i,F.r).premultiply(F.qHand));putP(N,P_HIPS,getP(N,P_HIPS,F.v).applyQuaternion(F.qHand).add(F.w));N[P_GUN*3]=nearTurn(N[P_GUN*3]-s.yaw+c.yaw,0)}}
/* ---------- the two mixed ----------
   `part` is the share the old pose still has, and `coast` how many seconds' worth of its speed it has gone on for. Their mix starts at the old speed and ends at the new pose's own, with no extra push at either end */
const LEFT={part:0,coast:0},LEFT_BODY={part:0,coast:0},LEFT_HIPS={part:0,coast:0},fading=s=>s.lags||s.t<max(s.T,s.bodyT);
function leftAt(t,T,to){if(!(t<T)){to.part=to.coast=0;return to}const u=t/T,k=1+3*u+6*u*u;to.part=(1-u)**3*k;to.coast=T*u*(1+3*u)/k;return to}
const mixed=(s,i,left=LEFT)=>nowN[i]+(s.atN[i]+s.velN[i]*left.coast-nowN[i])*left.part,bent=(s,i)=>clamp(mixed(s,BEND+i),0,FOLD),placed=(s,i,v,left)=>v.set(mixed(s,i*3,left),mixed(s,i*3+1,left),mixed(s,i*3+2,left));
function turned(s,i,q){const{part,coast}=i<BODY_TURNS?LEFT_BODY:LEFT,V=s.velQ,j=i*3;getQ(nowQ,i,q);if(!part)return q;
  const way=getQ(s.atQ,i,F.r).premultiply(fromAxis(F.p,V[j]*coast,V[j+1]*coast,V[j+2]*coast)).multiply(F.q.copy(q).conjugate());
  // a new pose that moves on may pass the far side of the old one: the way round stays the one it set out on
  if(way.dot(getQ(s.sideQ,i,F.p))<0)way.set(-way.x,-way.y,-way.z,-way.w);putQ(s.sideQ,i,way);
  const[x,y,z]=toAxis(way);return q.premultiply(fromAxis(F.p,x*part,y*part,z*part))}
/* A body has weight. Where the pose turns the hips, the chest or the head faster than HEAVE lets them change their speed, as at the start of a crouch, they stay behind it for a moment and then catch up, and everything that hangs on them comes along.
   `spare` is what the aim and the kick of a shot ask for on top, which nothing may hold back. Nor may the hips be held back as the soldier turns round: they swing with every step the boots then take */
const NEED=[0,0,0],POSED=[0,0,0],HAD=[0,0,0],speedGap=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function bearBody(s,dt,spare){s.lags=false;leftAt(s.t,s.bodyT,LEFT_BODY);
  for(let i=0;i<BODY_TURNS;i++){const most=HEAVE*dt+spare+(i?0:s.round/2),goal=turned(s,i,F.qGun),lag=F.qHand.identity();
    if(s.dt){toAxis(shortWay(F.r.copy(goal).multiply(getQ(s.wasQ,i,F.q).conjugate())),NEED);toAxis(turnTo(s.priorQ,s.wasQ,i,F.r),HAD);
      // how the pose itself moves. A change of state sets it out anew from the last picture
      if(s.changed)POSED.splice(0,3,...NEED);else toAxis(shortWay(F.r.copy(goal).multiply(getQ(s.goalQ,i,F.q).conjugate())),POSED);
      for(let n=0;n<3;n++){NEED[n]/=dt;POSED[n]/=dt;HAD[n]/=s.dt}
      // it may be there now only if it can also go on from there
      if(speedGap(NEED,HAD)>most||speedGap(NEED,POSED)>most){const back=speedGap(NEED,POSED)*dt,catching=back?min(1/dt,sqrt(2*CATCH_UP/back))*dt:0;
        for(let n=0;n<3;n++)NEED[n]=POSED[n]+(NEED[n]-POSED[n])*catching;const k=min(1,most/max(speedGap(NEED,HAD),1e-9));for(let n=0;n<3;n++)NEED[n]=(HAD[n]+(NEED[n]-HAD[n])*k)*dt;
        lag.copy(fromAxis(F.r,...NEED)).multiply(getQ(s.wasQ,i,F.q)).multiply(F.q.copy(goal).conjugate());s.lags=true}}
    putQ(s.goalQ,i,goal);putQ(s.lagQ,i,lag)}}
const borne=(s,i,q)=>{turned(s,i,q);return s.lags?q.premultiply(getQ(s.lagQ,i,F.p)):q};
function limbTurned(s,i,q){if(!LEFT.part)return getQ(nowQ,Q_LIMB+i,q);const l=s.limbs[i],a=limbAngles(i,nowQ,LIMB_NOW);a[0]=l.ahead=nearTurn(a[0],l.ahead);
  for(let j=0;j<3;j++)a[j]+=(l.at[j]+l.speed[j]*LEFT.coast-a[j])*LEFT.part;return limbTurn(a,q)}
// how far the lowest point of a boot turned by q is over its ankle, in metres. It can rest on its heel, its ball, the tip of its toe or, rolled on its side, a corner of the toe cap: half how wide, how high and how far back each of them is
const SOLE=[[.035,-FOOT,HEEL],[.059,-FOOT,-.154],[.049,-.108,-.197],[.03,-.106,-.221],[.032,-.078,-.223],[.05,-.055,-.2]];
const soleOf=q=>{const u=F.v.set(0,1,0).applyQuaternion(F.r.copy(q).conjugate());let low=0;for(const[x,y,z]of SOLE)low=min(low,y*u.y+z*u.z-x*abs(u.x));return low};
// where a joint points, into K.pole, for a limb turned by q whose end is at `to`. bend is ik's
const pointJoint=(q,from,to,bend)=>K.pole.set(bend,0,0).applyQuaternion(q).cross(F.v.copy(to).sub(from));
const endOf=(from,bones,a,q,end)=>end.set(0,-spanOf(bones,a),0).applyQuaternion(q).add(from);
/* ---------- kept out of the body ----------
   Each part of it is an upright oval: its bone, half its width and depth, and its two ends, in metres */
const BODY_ROOM=[[0,.165,.15,-.1,.1],[15,.17,.145,0,.17],[1,.182,.152,-.03,.17],[2,.115,.13,.05,.33],[9,.1,.1,-.44,.02],[12,.1,.1,-.44,.02],[10,.075,.075,-.37,0],[13,.075,.075,-.37,0]];
// how deep a ball of radius r at p is in part k, and the way out into F.out. Most are out of each other's reach, which is quick to see
const ROOM_REACH=BODY_ROOM.map(([,w,d,lo,hi])=>hypot(max(w,d),max(-lo,hi)));
function depthIn(B,p,r,k){const[b,w,d,lo,hi]=BODY_ROOM[k],o=B[b],v=F.v.copy(p).sub(o.position);if(v.lengthSq()>(ROOM_REACH[k]+r*1.5)**2)return 0;v.applyQuaternion(F.r.copy(o.quaternion).conjugate());const end=min(v.y-lo,hi-v.y)+r,e=hypot(v.x/(w+r),v.z/(d+r));if(end<=0||e>=1)return 0;
  F.out.set(v.x/w/w,0,v.z/d/d).normalize().applyQuaternion(o.quaternion);return min(end,(1-e)*(w+d+2*r)/2)}
// The points kept out: 8 of the blaster, then elbow, forearm and wrist of each arm, then the middle of each thigh and each knee. An arm is kept out of all but the shins, and a leg of the body alone
const ON_GUN=[[0,-.09,.25],[0,.015,.24],[0,.04,.05],[0,-.14,.04],[0,.07,-.02],[0,-.13,-.2],[0,0,-.12],[0,0,-.34]].map(p=>new V3(...p)),KEPT_OUT=18;
const pointSize=i=>i<8?.022:i<14?.04:.08,partsNear=i=>i<8?8:i<14?6:3;
function pointOf(c,i){const B=c.bones,p=F.point;if(i<8)return p.copy(ON_GUN[i]).applyQuaternion(c.gun.quaternion).add(c.gun.position);const arm=i<14,n=arm?i-8:i-14,b=arm?4+3*floor(n/3):9+3*(n>>1),m=arm?n%3:n%2;
  if(m===(arm?1:0))return p.copy(B[b].position).lerp(B[b+1].position,.5);return p.copy(B[arm&&!m?b:b+1].position)}
const RAW_DEEP=new Float32Array(KEPT_OUT*BODY_ROOM.length),RAW_KNEE=[0,0];
function readDeep(c,to){for(let i=0;i<KEPT_OUT;i++){const p=pointOf(c,i);for(let k=0;k<partsNear(i);k++)to[i*BODY_ROOM.length+k]=depthIn(c.bones,p,pointSize(i),k)}}
// How much deeper points a to b are in a part of the body than in both the poses, at the worst of them, and the way out into F.push
function tooDeep(c,s,a,b,most=0){if(s.changed)return 0;const ease=min(1,max(LEFT.part,LEFT_BODY.part)*5);
  for(let i=a;i<b;i++){const p=pointOf(c,i);for(let k=0;k<partsNear(i);k++){const j=i*BODY_ROOM.length+k,d=(depthIn(c.bones,p,pointSize(i),k)-max(RAW_DEEP[j],s.deep[j]))*ease;if(d>most){most=d;F.push.copy(F.out)}}}return most}
// Turns K.pole, where a joint points, out of the body. In a limb that is nearly straight the joint's own place no longer shows it
function turnJoint(joint,from,to,deep){const line=F.w.copy(to).sub(from).normalize(),e=F.v.copy(joint).sub(from),out=e.addScaledVector(line,-e.dot(line)).length();K.pole.addScaledVector(line,-K.pole.dot(line)).normalize().addScaledVector(F.push,min(deep*6,.5)*min(1,out/.1))}
// turns a knee that would be in the ground up round the line from hip to ankle, as far as it has to
function kneeUp(thigh,shin,hips,at,low){const knee=shin.position;if(knee.y>=low)return;const line=F.v.copy(at).sub(hips).normalize(),up=F.w.set(0,1,0).addScaledVector(line,-line.y),l=up.length();if(l<.1)return;low=mix(knee.y,low,ss(.1,.5,l));up.divideScalar(l);
  const mid=F.push.copy(knee).sub(hips),a=mid.dot(line);mid.addScaledVector(line,-a);const r=mid.length(),want=clamp((low-hips.y-a*line.y)/(r*l),-1,1),side=F.out.crossVectors(line,up),k=sqrt(1-want*want)*(mid.dot(side)<0?-1:1);
  K.pole.copy(up).multiplyScalar(want).addScaledVector(side,k);ik(thigh,shin,hips,at,LEG[0],LEG[1],K.pole,1)}
/* ---------- the picture ---------- */
const HELD=[0,1].map(()=>({at:J(),q:new Q4()})),ELBOW_BACK=30;  // how fast an elbow that the body pushed aside may move for it, in its own lengths a second
function layFade(c,s){const B=c.bones,g=c.gun,chest=B[1],R=reloadOf(c);leftAt(s.t,s.T,LEFT);leftAt(s.t,s.bodyT,LEFT_BODY);leftAt(s.t,s.hipsT,LEFT_HIPS);const{part}=LEFT,swell=sin(PI*part),guarded=part||LEFT_BODY.part;  // a body that is not there yet can still push a limb that is
  RAW_KNEE[0]=B[10].position.y;RAW_KNEE[1]=B[13].position.y;if(guarded)readDeep(c,RAW_DEEP);
  // where each hand belongs on the blaster is read off the new pose, before the blaster moves
  for(let n=0;n<2;n++)if(!s.free[n]||!s.loose[n]){const h=HELD[n];inGrip(nowQ,nowN,n);h.at.copy(F.wrist);h.q.copy(F.qHand);if(!s.loose[n]&&part){h.at.lerp(F.v.fromArray(s.grip[n].at),part);h.q.slerp(F.q.fromArray(s.grip[n].q),part)}}
  placed(s,P_HIPS,B[0].position,LEFT_HIPS).y-=c.y;borne(s,Q_HIPS,B[0].quaternion);borne(s,Q_CHEST,chest.quaternion);borne(s,Q_HEAD,B[2].quaternion);turned(s,Q_GUN,g.quaternion);
  placed(s,P_CHEST,chest.position).applyQuaternion(B[0].quaternion).add(B[0].position);placed(s,P_HEAD,B[2].position).applyQuaternion(chest.quaternion).add(chest.position);
  // On a chest that tips over, the blaster's way as the soldier sees it would cross the chest, and its way as the chest sees it the face: it goes between the two. The ladder hangs it on the chest's back
  offRound(placed(s,P_ON_CHEST,g.position)).applyQuaternion(chest.quaternion);if(!s.ladder)g.position.lerp(offRound(placed(s,P_GUN,F.w)),.5);g.position.add(chest.position);
  B[15].position.set(0,.1,0).applyQuaternion(B[0].quaternion).add(B[0].position);B[15].quaternion.copy(B[0].quaternion).slerp(chest.quaternion,.5);
  for(let n=0;n<2;n++){const b=9+3*n,boot=B[b+2],at=F.boot.copy(boot.position),q=limbTurned(s,2+n,F.qLimb),floor=mix(s.ground,s.from,part)-c.y,low=min(floor,at.y+soleOf(boot.quaternion));
    F.hips.set(n?HIP:-HIP,-.04,0).applyQuaternion(B[0].quaternion).add(B[0].position);
    // a boot the gait had before and has now is where it stands or swings already
    if(!s.stands&&part){if(s.sweep[n])q.premultiply(F.r.setFromAxisAngle(AZ,(n?1:-1)*s.sweep[n]*swell));endOf(F.hips,LEG,min(FOLD,bent(s,2+n)+s.fold[n]*swell),q,at);turned(s,Q_BOOT+n,boot.quaternion);if(c.legs>.5)at.y+=s.step[n]*swell;at.y=max(at.y,low-soleOf(boot.quaternion))}
    const lay=()=>ik(B[b],B[b+1],F.hips,at,LEG[0],LEG[1],K.pole,1);pointJoint(q,F.hips,at,1);lay();
    if(guarded){for(let pass=0;pass<3;pass++){const deep=tooDeep(c,s,14+2*n,16+2*n);if(!deep)break;turnJoint(B[b+1].position,F.hips,at,deep);if(!s.stands){at.addScaledVector(F.push,deep*1.5);at.y=max(at.y,low-soleOf(boot.quaternion))}lay()}
      if(part)kneeUp(B[b],B[b+1],F.hips,at,min(floor+.06,RAW_KNEE[n]))}
    boot.position.copy(at);const cap=B[n?17:16];cap.position.copy(B[b+1].position);cap.quaternion.copy(B[b].quaternion).slerp(B[b+1].quaternion,.5)}
  if(guarded)for(let pass=0;pass<3;pass++){const deep=tooDeep(c,s,0,8);if(!deep)break;g.position.addScaledVector(F.push,deep)}
  c.fullGun.position.copy(g.position);c.fullGun.quaternion.copy(g.quaternion);
  for(let n=0;n<2;n++){const h=HELD[n],q=limbTurned(s,n,F.qLimb).premultiply(chest.quaternion);placed(s,P_SHOULDER+n,F.shoulder).applyQuaternion(chest.quaternion).add(chest.position);
    if(!s.loose[n]){h.at.applyQuaternion(g.quaternion).add(g.position);h.q.premultiply(g.quaternion);slideShoulder(F.shoulder,h.at)}
    else if(s.free[n]){endOf(F.shoulder,ARM,bent(s,n),q,h.at);turned(s,Q_HAND+n,h.q).premultiply(q)}
    // A hand on its way back to the blaster goes by the turns of its arm, and is drawn to its grip more and more. Only how far off the grip is fades: two turns of a hand that lie far apart have no one way between them
    else{h.at.applyQuaternion(g.quaternion).add(g.position).sub(getP(nowN,P_HAND+n,F.v).applyQuaternion(chest.quaternion).add(chest.position)).multiplyScalar(1-part).add(endOf(F.shoulder,ARM,bent(s,n),q,F.wrist));
      const own=F.qHand.copy(chest.quaternion).multiply(getQ(nowQ,Q_LIMB+n,F.r)).multiply(getQ(nowQ,Q_HAND+n,F.r)).conjugate(),off=F.qGun.identity().slerp(h.q.premultiply(g.quaternion).multiply(own),1-part);turned(s,Q_HAND+n,h.q).premultiply(q).premultiply(off)}
    const lay=()=>setArm(c,n?1:-1,F.shoulder,h.at,h.q);pointJoint(q,F.shoulder,h.at,-1);lay();
    if(!guarded)continue;
    const plain=F.plain.copy(K.pole).normalize(),aside=F.aside.fromArray(s.aside[n]);let pushed=false;
    for(let pass=0;pass<2;pass++){const deep=tooDeep(c,s,8+3*n,11+3*n);if(!deep)break;pushed=true;turnJoint(B[4+3*n].position,F.shoulder,h.at,deep);if(s.loose[n])h.at.addScaledVector(F.push,deep);lay()}
    // a thigh that passes an elbow lets go of it all at once: the elbow comes back at its own pace
    if(pushed||aside.lengthSq()){const way=K.pole.normalize().sub(plain).sub(aside),far=way.length(),most=ELBOW_BACK*(s.t-s.shown);aside.addScaledVector(way,far>most?most/far:1).toArray(s.aside[n]);if(far>most||!pushed){K.pole.copy(plain).add(aside);lay()}}}
  if(R>MAG.out&&R<MAG.home)carryMag(B[5].position,B[5].quaternion,c.magazine.position,c.magazine.quaternion);else{placed(s,P_MAG,c.magazine.position).applyQuaternion(g.quaternion).add(g.position);turned(s,Q_MAG,c.magazine.quaternion).premultiply(g.quaternion)}
  for(let i=Q_FINGER;i<KEPT_TURNS;i++)turned(s,i,B[BN+i-Q_FINGER].quaternion);
  if(s.changed)readDeep(c,s.deep);K.hp.copy(B[2].position);K.g.copy(g.position);K.qG.copy(g.quaternion)}
// How fast the new pose's own hips, chest and head turn, into `spin`, and how fast the soldier turns round, which wears off over the next steps, into `round`. It answers how much of a change of that speed is the aim's and the kick's of a shot
function readSpin(c,s,dt){const nod=(c.pitch-s.pitch)/dt,shove=(c.kick-s.kick)/dt,spare=abs(nod-s.nod)+.06*abs(shove-s.shove);s.round=max(abs(nearTurn(c.yaw-s.yaw,0))/dt,s.round*exp(-8*dt));
  for(let i=0;i<BODY_TURNS;i++){const a=toAxis(turnTo(s.rawQ,nowQ,i,F.r));for(let n=0;n<3;n++)s.spin[i*3+n]=a[n]/dt}
  s.nod=nod;s.shove=shove;return spare}
const OFF_GROUND=[DIVING,VAULTING,ALOFT,CLIMBING,OUT];
/* On foot every pose is worked out from the same few numbers, which a soldier eases, so one state goes on into the next by itself and nothing fades. A fade there would only hold the boots back from where the gait has them, which is where the server judges darts.
   Two poses do stand at once: a run that starts from lying down, and a reload that is broken off. A whole one ends as it began. And a soldier still on the way down from a dive gets up in a new fade, which keeps the knees out of the chest */
const ON_FOOT=[STANDING,MOVING,CROUCHED,KNEELING,PRONE,RELOADING],RELOADS_ON=.1;  // the most of a reload that passes between two pictures
const goesOn=(c,s,to,reloaded,from=s.state)=>ON_FOOT.includes(from)&&ON_FOOT.includes(to)&&(reloaded<0?reloaded+1:reloaded)<RELOADS_ON&&!(c.prone>.01&&(from===MOVING||to===MOVING||c.slide>.01||s.t<max(s.T,s.bodyT)));
// Fades the pose the soldier's bones hold, dt seconds after the last. No time passed means the same picture again
function fadePose(c,dt){const s=c.fade;readPose(c);if(dt>0&&s.state>=0&&!(hypot(c.x-s.x,c.z-s.z)<LEAP))clearFade(s);
  const fresh=s.state<0;if(!fresh&&!(dt>0)){if(fading(s))layFade(c,s);return}
  const since=s.t-s.shown+dt,state=doing(c),reload=reloadOf(c),ladder=state===CLIMBING,wave=ladder?null:c.emote,emote=wave?wave.t:-1,carried=c.legs>.5;
  const free=[ladder||state===OUT||!!wave?.move.left,ladder||!!wave?.move.right],floor=mix(s.ground,s.from,leftAt(s.shown,s.T,LEFT).part);
  s.t+=dt;s.changed=!fresh&&(emote<s.emote||emote>=0&&s.emote<0||(state!==s.state||reload>0!==s.reload>0)&&!goesOn(c,s,state,reload-s.reload));if(!OFF_GROUND.includes(state))s.ground=c.y;else if(fresh)s.ground=0;
  if(!fresh){const spare=readSpin(c,s,since),under=s.shown<s.T,climbed=ladder||s.state===CLIMBING;
    if(s.changed){for(let k=0;k<2;k++){s.loose[k]=free[k]||s.free[k]||under&&s.loose[k];s.aside[k].fill(0)}
      if(climbed)follow(s,c);s.ladder=climbed||under&&s.ladder;s.stands=s.carried&&carried&&(s.stands||!under)&&state!==VAULTING&&s.state!==VAULTING;s.from=floor;
      const wait=LONGER*(state!==s.state?CHANGE_TIME[s.state][state]/100:reload>0!==s.reload>0?CHANGE_TIME[RELOADING][state]/100:wave?EASE_IN:EASE_OUT);startFade(s,state,wait);startBody(s,wait);s.t=since}
    else if(s.untimed){s.untimed=false;s.bodyT=timeToTurn(s,s.bodyT)}
    bearBody(s,since,spare)}
  s.rawQ.set(nowQ.subarray(0,BODY_TURNS*4));s.pitch=c.pitch;s.kick=c.kick;if(fading(s)){layFade(c,s);readPose(c)}
  const Q=s.priorQ,N=s.priorN;s.priorQ=s.wasQ;s.priorN=s.wasN;s.wasQ=Q;s.wasN=N;Q.set(nowQ);N.set(nowN);
  s.dt=fresh?0:since;s.shown=s.t;s.state=state;s.reload=reload;s.emote=emote;s.free=free;s.carried=carried;s.x=c.x;s.z=c.z;s.yaw=c.yaw}
