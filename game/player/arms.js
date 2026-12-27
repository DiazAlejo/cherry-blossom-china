'use strict';
/* ================= arms: the one solver for a shoulder, an elbow and a wrist, used by every soldier and by your own view ================= */
const ARM=[.285,.252];  // metres from shoulder to elbow and from elbow to wrist
// What a person's joints allow, in radians: a wrist bends 55 degrees back or in and 35 sideways, and an elbow folds to 145
const WRIST={back:.96,side:.61},FOLD=2.53;
const SHORT_ARM=sqrt(ARM[0]**2+ARM[1]**2+2*ARM[0]*ARM[1]*cos(FOLD)),LONG_ARM=(ARM[0]+ARM[1])*.978;  // metres from shoulder to wrist with the elbow folded all the way, and almost straight
const GIVE=.09;  // metres a shoulder slides toward a hand it cannot reach
// How far round the line from shoulder to wrist an elbow may swing, in radians: 0 is the way it falls and more is outward. With no wrist to spare, an elbow rests in the middle of its range
const SWING={R:[0,1.25],L:[-.8,1]};
const HANG=new V3(0,-1,.4).normalize();  // where an elbow falls: down, and a little back so an arm hanging straight down still has a side for it
const TRIES=12;
const _to=new V3(),_down=new V3(),_side=new V3(),_pole=new V3(),_wrist=new V3(),_turn=new V3(),_in=new Q4(),_near=new Q4();
// Moves a shoulder toward a wrist too far for it, or back from one too near. It gives the metres between them that the arm then spans, and leaves the way to the wrist in _to
function slideShoulder(shoulder,wrist){
  _to.copy(wrist).sub(shoulder);let L=_to.length();if(L>LONG_ARM)shoulder.addScaledVector(_to,min(L-LONG_ARM,GIVE)/L);
  _to.copy(wrist).sub(shoulder);L=_to.length();_to.divideScalar(L);if(L<SHORT_ARM){shoulder.addScaledVector(_to,L-SHORT_ARM);L=SHORT_ARM}return min(L,LONG_ARM)}
// The grip fixes the wrist and the hand, so the one freedom left is where the elbow goes: it swings to where the wrist bends least against its limits.
// A hand that is `free` of the blaster, 0..1, turns with its forearm instead, and leaves the elbow to rest.
// `shoulder` slides toward a far hand, and both it and `wrist` are written back. sd is -1 for the left arm and 1 for the right. `hang` is the way the elbow falls: near the line to the hand it has no side to fall to, and the elbow would spin
function bendArm(upper,fore,shoulder,wrist,hand,sd,swing=SWING[sd<0?'L':'R'],free=0,hang=HANG){
  const L=slideShoulder(shoulder,wrist);
  _down.copy(hang).addScaledVector(_to,-hang.dot(_to)).normalize();
  _side.crossVectors(_to,_down).multiplyScalar(-sd);
  // the forearm in the hand's own space is v = a + d cos(swing) + s sin(swing), so a try costs a few multiplications
  const near=(ARM[0]**2+L*L-ARM[1]**2)/(2*L),out=sqrt(max(0,ARM[0]**2-near*near))/ARM[1],q=_in.copy(hand).invert(),a=_wrist.copy(_to).multiplyScalar((L-near)/ARM[1]).applyQuaternion(q),d=_pole.copy(_down).multiplyScalar(-out).applyQuaternion(q),s=_turn.copy(_side).multiplyScalar(-out).applyQuaternion(q);
  const lo=swing[0],hi=swing[1],step=(hi-lo)/TRIES,rest=(lo+hi)/2;let best=1e9,before=0,last=0,after=0,i0=0;
  for(let i=0;i<=TRIES;i++){const w=lo+step*i,cost=strain(a,d,s,w)*(1-free)+(.04+free)*(w-rest)**2;if(cost<best){best=cost;i0=i;before=last;after=NaN}else if(i===i0+1)after=cost;last=cost}
  let at=lo+step*i0;if(i0>0&&i0<TRIES)at+=step*.5*(before-after)/(before-2*best+after||1);
  _pole.copy(_down).multiplyScalar(cos(at)).addScaledVector(_side,sin(at));_wrist.copy(wrist);ik(upper,fore,shoulder,_wrist,ARM[0],ARM[1],_pole,-1);wrist.copy(_wrist)}
// how hard a wrist is bent with the elbow swung to w: its whole bend, and much more from five degrees before a limit
function strain(a,d,s,w){const c=cos(w),n=sin(w),x=a.x+d.x*c+s.x*n,y=a.y+d.y*c+s.y*n,z=a.z+d.z*c+s.z*n,b=abs(Math.atan2(x,-y)),k=abs(Math.asin(clamp(z,-1,1)));return b*b+k*k+6*(max(0,b-WRIST.back+.09)**2+max(0,k-WRIST.side+.09)**2)}
// Turns a hand that holds no grip toward its forearm until the wrist bends at most BENT and rolls at most ROLLED, in radians. k 0..1 is how free of the blaster it is
const BENT=.6,ROLLED=1.48;
function easeHand(fore,hand,k){if(k<=0)return;_in.copy(fore).invert().multiply(hand);if(_in.w<0)_in.set(-_in.x,-_in.y,-_in.z,-_in.w);
  const r=hypot(_in.y,_in.w)||1,roll=2*Math.atan2(_in.y,_in.w);_near.set(0,-_in.y/r,0,_in.w/r);_in.multiply(_near);const bent=2*Math.acos(min(1,abs(_in.w)));
  _near.identity();if(bent>BENT)_in.slerp(_near,1-BENT/bent);const t=clamp(roll,-ROLLED,ROLLED)/2;_in.multiply(_near.set(0,sin(t),0,cos(t))).premultiply(fore);hand.slerp(_in,k)}
