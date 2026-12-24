'use strict';
/* ================= hands: fifteen finger joints each, the grips they close into, and the left hand's way through a reload ================= */
// Joint k is finger k/3 (index, middle, ring, little, thumb), knuckle first. A hand's own space: the wrist at 0, fingers along -Y, thumb toward -Z, the left palm facing +X and the right one -X
const RIG=Object.fromEntries(['L','R'].map(k=>[k,FIG.fingers[k].map(({at,turn},i)=>{const p=new V3(...at),q=new Q4(...turn),up=i%3&&FIG.fingers[k][i-1];return{q,p,rest:up?p.clone().sub(new V3(...up.at)).applyQuaternion(new Q4(...up.turn).invert()):p}})]));
// The joints as bones under a hand bone, and the matrices that take the baked hand, its wrist at `wrist`, back to each joint
function fingerBones(k,hand){const L=[];RIG[k].forEach((r,i)=>{const b=new THREE.Bone();b.position.copy(r.rest);b.quaternion.copy(r.q);(i%3?L[i-1]:hand).add(b);L.push(b)});return L}
const fingerInverse=(k,wrist)=>RIG[k].map(r=>new M4().compose(r.p.clone().add(wrist),r.q,new V3(1,1,1)).invert());
// Where the fingers point, then where the thumb does
const handQ=(f,t)=>{const y=new V3(...f).normalize().negate(),z=new V3(...t);z.addScaledVector(y,-z.dot(y)).normalize().negate();return new Q4().setFromRotationMatrix(new M4().makeBasis(new V3().crossVectors(y,z),y,z))};
/* A shape is five fingers in degrees: how far each joint bends, then how far the knuckle leans toward the thumb. The thumb's knuckle swings, twists and closes, its two joints bend, and last it rolls about its own length to face what it holds */
function shape(k,...F){const s=k==='L'?1:-1,D=PI/180,q=(x,y,z)=>new Q4().setFromEuler(new Euler(-x*D,y*s*D,-z*s*D,'YXZ')),out=[];
  F.forEach((f,i)=>{const r=FIG.knuckles[i];if(i<4)out.push(q(r[0]-(f[3]??0),r[1],r[2]-f[0]),q(0,0,-f[1]),q(0,0,-f[2]));else out.push(q(r[0]+f[0],r[1]+f[1],r[2]-f[2]).multiply(q(0,f[5]??0,0)),q(f[3]*.59,0,-f[3]),q(f[4]*.22,0,-f[4]))});return out}
const bend=(L,a,b=a,t=0)=>{for(let i=0;i<15;i++)t?L[i].quaternion.copy(a[i]).slerp(b[i],t):L[i].quaternion.copy(a[i])};
/* The grips, in blaster space: where the wrist is, how the hand is turned, and the shape it closes into. Every finger was closed until it met the blaster's own mesh, so moving a wrist means fitting its fingers again */
const leftGrip=(at,turn,...F)=>({at:new V3(...at),turn:new Q4(...turn).normalize(),F:shape('L',...F)});
const pistol=(...index)=>shape('R',index,[80,28,71],[80,10,71],[70,8,71],[19,-28,60,50,9,-172]);
const GRIP={
  trigger:{at:new V3(.0014,-.0608,.1376),turn:handQ([.42,-.26,-.87],[0,.94,-.33]),F:pistol(20,62,9,16)},
  fore:leftGrip([-.0522,-.0454,-.1008],[.446,.1848,.3351,.8091],[66,4,15,4],[92,16,11],[92,58,3,-2],[92,70,5,-6],[-37,-34,-25,49,51,-51]),
  mag:leftGrip([-.0542,-.2006,-.0429],[.8824,-.0421,.209,.4194],[58,10,67,4],[80,14,71],[92,14,71,-2],[92,34,55,-6],[15,7,85,75,59,174]),
  charge:leftGrip([-.093,-.0076,.1084],[.7661,-.1761,-.0739,.6137],[7,36,30,-10],[-7,81,0,-10],[84,95,60],[84,95,60],[35,-36,-3,15,0,-28])};
const SQUEEZE=pistol(20,72,20,16),ALONG=pistol(31,4,4,36);  // the trigger finger pressing, and laid along the frame when no shot is meant
const OPEN=shape('L',[16,20,12,6],[18,24,14,1],[22,28,16,-3],[28,32,18,-8],[4,0,14,16,12,-60]);
/* A magazine change, as fractions of its length. The left hand leaves the fore grip, strips the magazine and lets it fall, fetches a full one from a pouch, seats it, and goes back or on to the charging handle */
const MAG={out:.18,drop:.31,fresh:.43,held:.47,home:.68};
const CHANGE=(()=>{const G=GRIP,key=(t,g,d=[0,0,0],r=[0,0,0],F=g.F,stop=false)=>({t,at:g.at.clone().add(new V3(...d)),turn:new Q4().setFromEuler(new Euler(...r)).multiply(g.turn),F,stop});
  const start=[key(0,G.fore,undefined,undefined,undefined,true),key(.05,G.fore,[-.03,-.035,.01],undefined,OPEN),key(.12,G.mag,[-.045,.005,0],undefined,OPEN),key(.16,G.mag,undefined,undefined,undefined,true),key(.19,G.mag,undefined,undefined,undefined,true),
    key(.25,G.mag,[0,-.085,-.008]),key(MAG.drop,G.mag,[-.05,-.17,.02],[.25,0,-.25]),key(.36,G.mag,[-.09,-.26,.05],[.3,0,-.3],OPEN),key(MAG.fresh,G.mag,[-.13,-.33,.10],[.2,0,-.3],OPEN,true),key(MAG.held,G.mag,[-.13,-.32,.10],[.2,0,-.3]),
    key(.56,G.mag,[-.045,-.15,.01],[.12,0,-.14]),key(.62,G.mag,[0,-.07,-.007]),key(MAG.home,G.mag,undefined,undefined,undefined,true),key(.72,G.mag,undefined,undefined,undefined,true)];
  return[[...start,key(.78,G.mag,[-.05,.01,0],undefined,OPEN),key(.86,G.fore,[-.03,-.035,.01],undefined,OPEN),key(.93,G.fore,undefined,undefined,undefined,true),key(1,G.fore,undefined,undefined,undefined,true)],
    [...start,key(.78,G.mag,[-.06,.03,.02],undefined,OPEN),key(.90,G.charge,[-.03,-.01,.02],undefined,OPEN),key(.97,G.charge,undefined,undefined,undefined,true),key(1,G.charge,undefined,undefined,undefined,true)]]})();
// Where the left hand is at R of the change: at and turn in blaster space, and the joints L of that hand bent to match. It passes through every key without a jerk and rests at the ones marked stop
const slope=(K,i,c)=>K[i].stop?0:(K[i+1].at.getComponent(c)-K[i-1].at.getComponent(c))/(K[i+1].t-K[i-1].t);
function changeHand(R,empty,at,turn,L){const K=CHANGE[+empty];let i=0;while(i<K.length-2&&R>=K[i+1].t)i++;const a=K[i],b=K[i+1],h=b.t-a.t,t=clamp((R-a.t)/h),u=t*t*(3-2*t);
  for(let c=0;c<3;c++)at.setComponent(c,mix(a.at.getComponent(c),b.at.getComponent(c),u)+h*t*(1-t)*((1-t)*slope(K,i,c)-t*slope(K,i+1,c)));turn.copy(a.turn).slerp(b.turn,u);bend(L,a.F,b.F,u)}
// The magazine in a left hand at `at` and `turn`: it moves with the palm from the place where that hand holds it seated
const magBack=GRIP.mag.turn.clone().invert(),magArm=MAGC.clone().sub(GRIP.mag.at);
function carryMag(at,turn,p,q){q.copy(turn).multiply(magBack);p.copy(magArm).applyQuaternion(q).add(at)}
