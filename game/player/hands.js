'use strict';
/* ================= hands: fifteen finger joints each, the grips they close into, and the left hand's way through a reload ================= */
// Joint k is finger k/3 (index, middle, ring, little, thumb), knuckle first. A hand's own space: the wrist at 0, fingers along -Y, thumb toward -Z, the left palm facing +X and the right one -X
const RIG=Object.fromEntries(['L','R'].map(k=>[k,FIG.fingers[k].map(({at,turn},i)=>{const p=new V3(...at),q=new Q4(...turn),up=i%3&&FIG.fingers[k][i-1];return{q,p,rest:up?p.clone().sub(new V3(...up.at)).applyQuaternion(new Q4(...up.turn).invert()):p}})]));
// The joints as bones under a hand bone, and the matrices that take the baked hand, its wrist at `wrist`, back to each joint
function fingerBones(k,hand){const L=[];RIG[k].forEach((r,i)=>{const b=new THREE.Bone();b.position.copy(r.rest);b.quaternion.copy(r.q);(i%3?L[i-1]:hand).add(b);L.push(b)});return L}
const fingerInverse=(k,wrist)=>RIG[k].map(r=>new M4().compose(r.p.clone().add(wrist),r.q,new V3(1,1,1)).invert());
// Where the fingers point, then where the thumb does
const handQ=(f,t)=>{const y=new V3(...f).normalize().negate(),z=new V3(...t);z.addScaledVector(y,-z.dot(y)).normalize().negate();return new Q4().setFromRotationMatrix(new M4().makeBasis(new V3().crossVectors(y,z),y,z))};
/* A shape is five fingers in degrees from a flat hand: how far the knuckle closes and the two joints past it bend, then how far the finger leans toward the thumb and rolls about its own length */
function shape(k,...F){const s=k==='L'?1:-1,D=PI/180,q=(x,y,z)=>new Q4().setFromEuler(new Euler(-x*D,y*s*D,-z*s*D,'YXZ')),out=[];
  F.forEach(([a,b,c,lean=0,roll=0],i)=>out.push(q(...FIG.knuckles[i]).multiply(q(-lean,roll,-a)),q(0,0,-b),q(0,0,-c)));return out}
const bend=(L,a,b=a,t=0)=>{for(let i=0;i<15;i++)t?L[i].quaternion.copy(a[i]).slerp(b[i],t):L[i].quaternion.copy(a[i])};
// The two bones of a forearm cross as the hand turns over, so a forearm rolls about its own length with the hand and only bends at the wrist. `out` is `arm` rolled as far as `hand`, or half as far
const _roll=new Q4();
function rollArm(out,arm,hand,half=false){_roll.copy(arm).invert().multiply(hand);_roll.x=_roll.z=0;if(_roll.w<0)_roll.y*=-1,_roll.w*=-1;_roll.normalize();if(half){_roll.w+=1;_roll.normalize()}out.copy(arm).multiply(_roll)}
/* The grips, in blaster space: where the wrist is, how the hand is turned, and the shape it closes into. Every finger was closed until it met the blaster's own mesh, so moving a wrist means fitting its fingers again */
const grip=(k,at,turn,...F)=>({at:new V3(...at),turn:new Q4(...turn).normalize(),F:shape(k,...F)});
const HOLDING=[[57,71,48],[51,63,42],[54,48,28,8],[7,29,19,23,-32]];  // the three fingers and the thumb round the pistol grip, whatever the first finger does
const GRIP={
  trigger:grip('R',[.0385,-.0776,.1194],[.7786,-.0208,.0131,.627],[20,45,30,5],...HOLDING),
  fore:grip('L',[-.0497,-.1134,-.1146],[.808,-.0783,.0893,.5772],[31,88,10,-10],[48,92,22,-10],[51,79,40,-10],[48,51,52,-10],[22,1,49,17,-18]),
  mag:grip('L',[-.0465,-.1593,.0053],[.8114,-.0869,.0518,.5757],[19,83,50],[28,90,56],[25,82,54],[17,61,33],[33,49,23,29,-22]),
  charge:grip('L',[-.0578,-.0141,.0872],[.73,.0111,-.0718,.6796],[14,80,49,-2],[18,87,55,3],[52,95,59],[55,96,60],[10,25,14,-1,1])};
const SQUEEZE=shape('R',[18,50,32,4],...HOLDING),ALONG=shape('R',[12,10,7,20],...HOLDING);  // the trigger finger pressing, and laid along the frame when no shot is meant
const FLAT=[[6,20,12,2],[9,23,14],[13,26,16,-2],[17,28,17,-5]],OPEN=shape('L',...FLAT,[4,12,10,6]),AJAR=shape('L',...FLAT,[17,40,8,27]);  // open, and open with the thumb out to the side, for coming round a bar
/* A magazine change, as fractions of its length. The left hand leaves the foregrip, strips the magazine and lets it fall, fetches a full one from a pouch, seats it, and goes back or on to the charging handle */
const MAG={...NetShared.RELOAD,drop:.31,fresh:.43,held:.47};
// The foregrip fills the closed hand, so the hand comes on and off it sideways, fingers open and thumb behind the grip: straight from one hold to the next they would cut through it
const key=(t,g,d=[0,0,0],r=[0,0,0],F=g.F,stop=false)=>({t,at:g.at.clone().add(new V3(...d)),turn:new Q4().setFromEuler(new Euler(...r)).multiply(g.turn),F,stop}),onto=(t,b)=>key(t,GRIP.fore,[-.055*b,-.004*b,.004+.008*b],undefined,AJAR);  // b: 1 beside the foregrip, 0 against it
const CHANGE=(()=>{const G=GRIP;
  const start=[key(0,G.fore,undefined,undefined,undefined,true),onto(.03,.1),onto(.07,1),key(.12,G.mag,[-.045,.005,0],undefined,OPEN),key(.16,G.mag,undefined,undefined,undefined,true),key(.19,G.mag,undefined,undefined,undefined,true),
    key(.25,G.mag,[0,-.085,-.008]),key(MAG.drop,G.mag,[-.05,-.17,.02],[.25,0,-.25]),key(.36,G.mag,[-.09,-.26,.05],[.3,0,-.3],OPEN),key(MAG.fresh,G.mag,[-.13,-.33,.10],[.2,0,-.3],OPEN,true),key(MAG.held,G.mag,[-.13,-.32,.10],[.2,0,-.3]),
    key(.56,G.mag,[-.045,-.15,.01],[.12,0,-.14]),key(.62,G.mag,[0,-.07,-.007]),key(MAG.home,G.mag,undefined,undefined,undefined,true),key(.72,G.mag,undefined,undefined,undefined,true)];
  return[[...start,key(.78,G.mag,[-.05,.01,0],undefined,OPEN),onto(.86,1),onto(.91,.1),key(.95,G.fore,undefined,undefined,undefined,true),key(1,G.fore,undefined,undefined,undefined,true)],
    [...start,key(.78,G.mag,[-.06,.03,.02],undefined,OPEN),key(.90,G.charge,[-.03,-.01,.02],undefined,OPEN),key(.97,G.charge,undefined,undefined,undefined,true),key(1,G.charge,undefined,undefined,undefined,true)]]})();
// From the foregrip, 0, to the charging handle, 1
const RACK=[key(0,GRIP.fore,undefined,undefined,undefined,true),onto(.14,.1),onto(.32,1),key(.82,GRIP.charge,[-.03,-.01,.02],undefined,OPEN),key(1,GRIP.charge,undefined,undefined,undefined,true)];
// Where the left hand is at R of the moves K: at and turn in blaster space, and the joints L of that hand bent to match. It passes through every key without a jerk and rests at the ones marked stop
const slope=(K,i,c)=>K[i].stop?0:(K[i+1].at.getComponent(c)-K[i-1].at.getComponent(c))/(K[i+1].t-K[i-1].t);
function moveHand(K,R,at,turn,L){let i=0;while(i<K.length-2&&R>=K[i+1].t)i++;const a=K[i],b=K[i+1],h=b.t-a.t,t=clamp((R-a.t)/h),u=t*t*(3-2*t);
  for(let c=0;c<3;c++)at.setComponent(c,mix(a.at.getComponent(c),b.at.getComponent(c),u)+h*t*(1-t)*((1-t)*slope(K,i,c)-t*slope(K,i+1,c)));turn.copy(a.turn).slerp(b.turn,u);bend(L,a.F,b.F,u)}
// The magazine in a left hand at `at` and `turn`: it moves with the palm from the place where that hand holds it seated
const magBack=GRIP.mag.turn.clone().invert(),magArm=MAGC.clone().sub(GRIP.mag.at);
function carryMag(at,turn,p,q){q.copy(turn).multiply(magBack);p.copy(magArm).applyQuaternion(q).add(at)}
