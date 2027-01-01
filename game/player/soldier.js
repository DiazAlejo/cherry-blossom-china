'use strict';
/* ================= players: jointed plastic soldiers, posed by inverse kinematics ================= */
const BN=18,BIND=(b=>[b.pelvis,[0,1.28,0],[0,b.neck[1],0],b.upperArmL,b.foreArmL,b.handL,b.upperArmR,b.foreArmR,b.handR,b.thighL,b.shinL,b.footL,b.thighR,b.shinR,b.footR,b.waist,b.shinL,b.shinR])(FIG.bind); // 0 hips, 1 chest, 2 head, arms, legs, then the waist and kneecaps, which turn half as far as what they join
const INV=[...BIND.map(b=>new M4().makeTranslation(-b[0],-b[1],-b[2])),...fingerInverse('L',new V3(...BIND[5])),...fingerInverse('R',new V3(...BIND[8])),...[4,4,7,7,3,6].map(i=>new M4().makeTranslation(-BIND[i][0],-BIND[i][1],-BIND[i][2]))]; // after the 18 body bones come the finger joints, the two rolls of each sleeve, half the hand's and all of it, and the shoulders, which slide with the arm but turn with the chest, left side first
const bodyGeo=model('body',true),bodyFar=model('bodyFar',true);
// built on first use: the arm bones are 3 to 8, the finger joints and sleeve rolls follow BN, and the two shoulders come last
// On the ladder the body is not set back, so the camera is inside the collar: chest triangles above this rest height, in metres, would fill the view
const COLLAR=1.35;
const lazy=f=>{let g;return()=>g??=f()},OWN={climb:lazy(()=>bodyPart((b,y)=>b!==2&&!(b===1&&y>COLLAR))),stand:lazy(()=>bodyPart(b=>b!==2&&!(b>=3&&b<=8)&&(b<BN||b>=INV.length-2)))};
// the triangles of the body whose every corner `keep` accepts, by the bone it moves with and its rest height
function bodyPart(keep){const bone=bodyGeo.attributes.skinIndex,rest=bodyGeo.attributes.position,I=bodyGeo.index,n=I?I.count:bone.count,at=i=>I?I.getX(i):i,out=[];for(let i=0;i<n;i+=3){const t=[at(i),at(i+1),at(i+2)];if(t.every(v=>keep(bone.getX(v),rest.getY(v))))out.push(...t)}
  const g=new THREE.BufferGeometry();for(const[k,a]of Object.entries(bodyGeo.attributes))g.setAttribute(k,a);g.setIndex(out);return g}
const BACK=.3;  // metres your own body stands behind the camera, so looking down shows chest, legs and feet instead of the inside of the collar
// Your own body is out of the picture until the bottom edge of the view points this many radians below level, standing, crouched, kneeling or leaning.
// Hiding it until then keeps a match's first views inside the draw budget
const OWN_SEEN=-1.15;
const numberTex=n=>{const[c,x]=cv(256,200);x.fillStyle='#000';x.fillRect(0,0,256,200);x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';x.font=`800 190px ${COND}`;x.fillText(n,128,108,236);x.fillStyle='#000';x.translate(128,100);x.rotate(-.16);x.fillRect(-160,10,320,6);return ctex(c,{colorSpace:THREE.NoColorSpace})};
// name, number, vest and blaster colorway. The plastic is the team's; the vest is the player's own, and yours is picked in the menu
const SIDE=NetShared.TEAM_SIZE,ROSTER=[[['You','07','orange','lantern'],['Ines','14','arctic','sakura'],['Bao','22','sakura','moss']],[['Dov','09','teal','heron'],['Lian','18','volt','arctic'],['Otis','41','midnight','volt']]]; // three a side, never more
const J=()=>new V3();
// metres from the hips that hold every drawn point of a body in any pose: the farthest is the tip of a straight arm overhead, 1.3 m away
const BODY_REACH=1.35;
class Char{constructor(team,i,palette=TEAM[team]){const[name,num,vest,way]=ROSTER[team][i];Object.assign(this,{team,i,name,num,x:0,y:0,z:0,vx:0,vz:0,yaw:0,pitch:0,crouch:0,kneel:0,prone:0,slide:0,air:0,lean:0,dive:0,vault:0,recover:0,climb:null,emote:null,ph:Math.random()*6,out:false,outT:0,ready:1,rel:0,kick:0,spd:0,near:true});
    this.gait=newGait(this.ph/TAU);this.fade=newFade();
    this.root=new THREE.Group();this.bones=BIND.map(b=>{const o=new THREE.Bone();o.position.set(...b);this.root.add(o);return o});this.fingers={L:fingerBones('L',this.bones[5]),R:fingerBones('R',this.bones[8])};const roll=()=>[0,1].map(()=>{const o=new THREE.Bone();this.root.add(o);return o});this.sleeves={'-1':roll(),1:roll()};const[l,r]=roll();this.shoulders={'-1':l,1:r};this.bones.push(...this.fingers.L,...this.fingers.R,...this.sleeves[-1],...this.sleeves[1],l,r);this.skel=new THREE.Skeleton(this.bones,INV);
    const p=this.paint=newPaint();this.ink=new Col();FIG.slots.forEach((s,i)=>dab(p,i,s.color,s));FIG.bodySlots.forEach((s,i)=>dab(p,s,FIG.teams[palette.plastic][i],FIG.slots[s]));const foam=FIG.slots.findIndex(s=>s.name==='dartFoam');dab(p,foam,new Col(palette.c).toArray(),FIG.slots[foam]);this.wear(vest);
    // What decides whether the body is in a view. It shares the hips bone's own vector, so it goes where a pose puts them, up a ladder too
    this.bound=new THREE.Sphere(this.bones[0].position,BODY_REACH);
    const mat=paintMat(p,{skin:true,num:numberTex(num),ink:this.ink}),add=(geo,m,shadow)=>{const o=geo.attributes.skinIndex?new THREE.SkinnedMesh(geo,m):new THREE.Mesh(geo,m);if(o.isSkinnedMesh){o.boundingSphere=this.bound;o.bind(this.skel,new M4())}o.castShadow=shadow;o.receiveShadow=true;this.root.add(o);return o};
    // the light copies always cast the shadow; up close the full ones take their place on screen
    this.full=add(bodyGeo,mat,false);this.far=add(bodyFar,mat,true);this.fullGun=add(nearGun,gunMats[way],false);this.gun=add(farGun,gunMats[way],true);this.magazine=add(handMag,gunMats[way],true);scene.add(this.root);
    this.J=BIND.map(J);this.grip=J();this.eye=J();this.muz=J();const A=this.J;this.hd=J();this.hd2=J();this.hit=[[this.hd,this.hd2,.112],[A[0],A[1],.165],[A[1],A[2],.17],[A[3],A[4],.055],[A[4],A[5],.048],[A[6],A[7],.055],[A[7],A[8],.048],[A[9],A[10],.085],[A[10],A[11],.064],[A[12],A[13],.085],[A[13],A[14],.064],[this.grip,this.muz,.025]]}
  wear(vest){const v=FIG.vests[game.vestFor(vest)]??FIG.vests.orange;FIG.vestSlots.forEach((s,i)=>dab(this.paint,s,v.colors[i],FIG.slots[s]));this.ink.setRGB(...v.ink)}
  detail(){if(this.own)this.own.visible=!!this.hid&&this.root.visible;const n=this.near&&!this.hid;this.full.visible=this.fullGun.visible=n;this.far.layers.set(n||this.hid?2:1);this.gun.layers.set(n||this.hid?2:1);this.magazine.layers.set(this.hid?2:1)}  // layer 2 is drawn into the shadow map only: the first-person player still casts a shadow
  // In first person you see your own body, without the head the camera sits in. Off the ladder your arms are the view's, so they come off too.
  // The mesh is detached and outside root, so it can be set back from the bones.
  // The scene does not update matrices by itself, so pose() updates this one
  ghost(on){if(on&&!this.own){const m=this.own=new THREE.SkinnedMesh(OWN.stand(),this.full.material);m.frustumCulled=false;m.receiveShadow=true;m.bindMode='detached';m.bind(this.skel,new M4());scene.add(m);noMirror(m)}this.hid=on;this.detail()}
  // shown is what the match asks for, and a menu sets the figure aside without forgetting it: an online room changes seats while you are paused
  show(v){this.shown=v;this.root.visible=v&&!this.aside;this.detail()}
  setAside(on){this.aside=on;this.show(this.shown)}
  // your own body stands BACK of the camera, except on the ladder, where its hands must stay on what they hold
  pose(dt){if(this.climb!=null){restGait(this.gait);poseClimb(this)}else if(this.emote)poseEmote(this,dt);else poseChar(this,dt);fadePose(this,dt);settle(this);if(this.hid){const up=this.climb!=null,k=up?0:BACK;this.own.geometry=up?OWN.climb():OWN.stand();this.own.position.set(sin(this.yaw)*k,0,cos(this.yaw)*k);this.own.updateMatrixWorld()}const d=hypot(this.x-cam.position.x,this.z-cam.position.z)*cam.fov/70,n=d<(this.near?GFX.charNear+1:GFX.charNear);  // metres; a player closer than this is drawn in full detail
   if(n!==this.near){this.near=n;this.detail()}if(this.hid)this.own.visible=this.root.visible&&(this.climb!=null||this.pitch-cam.fov*PI/360<OWN_SEEN)}}
const K={pp:J(),cp:J(),hp:J(),a:J(),b:J(),d:J(),e:J(),f:J(),h:J(),x:J(),y:J(),z:J(),t:J(),g:J(),w:J(),pole:J(),swap:J(),free:J(),qP:new Q4(),qS:new Q4(),qG:new Q4(),qT:new Q4(),qH:new Q4(),qC:new Q4(),m:new M4()};
function aimBone(b,pos,dir,front){K.y.copy(dir).negate();K.z.copy(front).addScaledVector(K.y,-front.dot(K.y)).normalize().negate();K.x.crossVectors(K.y,K.z);K.m.makeBasis(K.x,K.y,K.z);b.position.copy(pos);b.quaternion.setFromRotationMatrix(K.m)}
// A toy joint is a hinge: both bones turn so their front lies in the plane of the bend. bend is -1 for an elbow, which points back, and 1 for a knee
function ik(b1,b2,root,target,l1,l2,pole,bend){K.d.copy(target).sub(root);let L=K.d.length();const m=(l1+l2)*.999;if(L>m){target.copy(root).addScaledVector(K.d,m/L);L=m}K.d.normalize();const a=clamp((l1*l1+L*L-l2*l2)/(2*l1*L),-1,1),h=l1*sqrt(1-a*a);K.e.copy(pole).addScaledVector(K.d,-pole.dot(K.d)).normalize();K.f.copy(root).addScaledVector(K.d,l1*a).addScaledVector(K.e,h);K.h.crossVectors(K.d,K.e).multiplyScalar(bend);
  hinged(b1,root,K.t.copy(K.f).sub(root).normalize());hinged(b2,K.f,K.t.copy(target).sub(K.f).normalize())}
// a bone's front is a quarter turn from its length about the hinge, K.h. Taken from the way the joint points, it would turn over in a limb folded so far that the lower bone passes that line
function hinged(b,at,way){aimBone(b,at,way,K.e.crossVectors(K.h,way))}
const AX=new V3(1,0,0),AZ=new V3(0,0,1),rE=new Euler();
// How the blaster is held, in metres and radians on the chest. Shouldered: where the butt sits, `blade`, how far the chest turns side-on, and `follow`, how much of that it gives back when the hips turn the other way.
// The chest follows the aim by the share `up` or `down`, less `over` and, in a slide, `slide`, and never bends further than `stoop` from upright. A wrist cannot follow a barrel below `steep`
// Low ready and sprinting: where the pistol grip is and how the blaster lies. `fore` is how far each shoulder, right then left, comes round the chest toward its hand.
// Off the blaster by more than the share `free`, a hand turns with its arm, and its elbow falls behind the back and `wing` outward
const lie=(x,y,z)=>new Q4().setFromEuler(new Euler(x,y,z,'YXZ'));
const HOLD={blade:-.441,follow:.26,up:.45,down:.85,over:.07,slide:.25,stoop:1.45,steep:1.1,wing:.5,free:.7,proneTl:.9,pocket:new V3(.041,.161,-.13),pronePocket:.19,nod:.36,tilt:.24,neck:.04,eyeZ:.16,
  aim:{fore:[-.012,.02]},low:{at:new V3(.074,-.08,-.29),q:lie(-.42,.547,-.327),fore:[-.01,.018]},run:{at:new V3(.078,-.006,-.262),q:lie(.337,.75,.077),fore:[0,.021]},reload:lie(.22,.12,-.3)};
const EYE=new V3(0,.15,-.1),QPOUCH=handQ([.8,-.3,-.35],[0,1,0]),QUP=handQ([.05,1,0],[1,0,.15]);  // the left hand off the blaster: at the pouch, and raised, palm forward, by a player who is out
// The shoulder sits on the chest, bone 1, which is posed first. The elbow swings to where the wrist is straightest, inside `swing`, or without one goes out toward K.pole.
// The hand is turned by q; free 0..1 is how far off the blaster it is. A wrist out of reach is moved back to the end of the arm
function setArm(c,sd,shoulder,wrist,q,swing=null,free=0,hang=HANG){const B=c.bones,b=sd<0?3:6;if(swing){bendArm(B[b],B[b+1],shoulder,wrist,q,sd,swing,free,hang);easeHand(B[b+1].quaternion,q,free)}else ik(B[b],B[b+1],shoulder,wrist,ARM[0],ARM[1],K.pole,-1);c.shoulders[sd].position.copy(shoulder);c.shoulders[sd].quaternion.copy(B[1].quaternion);B[b+2].position.copy(wrist);B[b+2].quaternion.copy(q);for(const i of[0,1]){const o=c.sleeves[sd][i];o.position.copy(B[b+1].position);rollArm(o.quaternion,B[b+1].quaternion,q,!i)}}
// The hand sits exactly in its grip, `at` and `turn` in blaster space, and the arm is solved to its wrist. fw 0..1 takes it off the blaster to `free`. `wide` 0..1 swings a left elbow out: lying down, one that hung would be in the ground
const swing=[0,0],hang=J();
function reach(B,sd,c,at,turn,up,rc,wide,fw,free){const left=sd<0,i=left?1:0,f=mix(mix(HOLD.low.fore[i],HOLD.run.fore[i],rc),HOLD.aim.fore[i],up);K.a.set(sd*(.196-.25*f),.148,.008-f).applyQuaternion(B[1].quaternion).add(K.cp);K.qH.copy(K.qG).multiply(turn);K.b.copy(at).applyQuaternion(K.qG).add(K.g);
  if(fw>0){K.qH.slerp(c.outT>.01?QUP:QPOUCH,fw);K.b.lerp(free,fw);hang.set(sd*HOLD.wing,0,1).applyQuaternion(B[1].quaternion).lerp(HANG,1-ss(0,HOLD.free,fw)).normalize()}else hang.copy(HANG)
  swing[0]=left?mix(-.6,.95,wide):mix(-.1,.62,up);swing[1]=left?mix(1,1.8,wide):1.25;setArm(c,sd,K.a,K.b,K.qH,swing,ss(0,HOLD.free,fw),hang)}
// Turns a boot toward `to` by the share k, always toe down when the two are far apart: near half a turn the short way round changes sides from one picture to the next, and would take the toe up through the shin
function pointToe(q,to,k){const t=to.premultiply(K.qH.copy(q).invert()),way=t.w<0?-1:1,far=abs(t.w)<.5&&t.x*way>0?-way:way,l=hypot(t.x,t.y,t.z);if(l<1e-6)return;
  const a=atan2(l,t.w*far)*k,n=sin(a)*far/l;q.multiply(t.set(t.x*n,t.y*n,t.z*n,cos(a)))}
function poseChar(c,dt){const B=c.bones,G=c.gait;c.spd=damp(c.spd,hypot(c.vx,c.vz),10,dt);stepGait(G,c,dt,c.near);c.ph=G.ph*TAU;
  const s=c.spd,state=doing(c),sl=state===SLIDING?1:0,air=c.vault>0||c.dive>0?0:c.air,cr=c.crouch*(1-air),pr=c.dive>0||c.recover>0?1:c.vault>0||sl||state===MOVING?0:mix(c.prone,state===PRONE?1:0,ss(0,.1,c.slide)),crawl=min(1,s/.7)*pr,kn=c.kneel*cr*(1-pr)*(1-G.w);  // a slide, a vault, a dive, a raised hand and getting up into a run are whole at once, and the fade between states takes the body there
  const run=ss(2.2,5.5,s)*(1-cr)*(1-pr),legs=c.legs=(1-pr)*(1-sl)*(1-kn);  // legs: how far the gait carries the body, which lying down, sliding and kneeling do not use
  K.pp.set(c.lean*.2+G.side*legs,mix(mix(mix(G.height,.55,kn),.34,sl),.155,pr),mix(mix(.04*cr,G.fore,legs),.35,pr));const tl=mix(mix(mix(G.lean,.12,kn),-.3,sl),1.32,pr),roll=G.roll*legs;
  // blaster state: up 0 carried .. 1 shouldered, rc cross-body run carry, rl reload
  const out=state===OUT?1:0,up=ss(.15,.85,c.ready)*(1-out),rc=run*(1-up),R=reloadOf(c),rl=ss(0,.15,R)*(1-ss(.78,1,R)),kk=c.kick*up,pt=max(c.pitch*.9,-HOLD.steep);
  K.qS.setFromAxisAngle(AZ,-c.lean*.42-roll).multiply(K.qT.setFromAxisAngle(AX,-mix(tl,mix(1.05,HOLD.proneTl,up),pr)));K.qP.setFromAxisAngle(AZ,-c.lean*.16-roll*.6+sin(c.ph)*.04*crawl).multiply(K.qT.setFromAxisAngle(AX,-tl*mix(.55,1,pr)));
  // the chest and the waist stand on the lean of the hips; their turn and list stay below the waist, which bends half way
  K.cp.set(0,.305,0).applyQuaternion(K.qP).add(K.pp);B[15].position.set(0,.1,0).applyQuaternion(K.qP).add(K.pp);K.qP.multiply(K.qT.setFromAxisAngle(UP,G.turn*legs)).multiply(K.qT.setFromAxisAngle(AZ,G.list*legs));B[0].position.copy(K.pp);B[0].quaternion.copy(K.qP);B[1].position.copy(K.cp);B[1].quaternion.copy(K.qS).multiply(K.qT.setFromAxisAngle(UP,mix(-.12,HOLD.blade+HOLD.follow*ss(.1,.7,G.hip)*legs,up)-.04*kk+G.counter*mix(.35,.75,rc)*(1-.5*up)*legs));K.qC.copy(B[1].quaternion);B[1].quaternion.premultiply(K.qT.setFromAxisAngle(AX,max((pt*(pt<0?HOLD.down:HOLD.up)-HOLD.over*(1-pr)-HOLD.slide*sl)*up,min(0,tl-HOLD.stoop)*(1-pr)-pr)+.04*kk));
  B[15].quaternion.copy(K.qP).slerp(B[1].quaternion,.5);K.hp.set(0,.202,0).applyQuaternion(B[1].quaternion).add(K.cp);
  // blaster attitude: low ready -> run carry -> aimed; hung at the side when out; rolled over to show the magazine well in a reload
  // carried, it rides on the chest as it was before it followed the aim, or half raised it would point past where you look; lying down, it stays level over the ground
  K.qG.copy(HOLD.low.q).slerp(HOLD.run.q,rc).premultiply(K.qC);if(pr>0)K.qG.slerp(K.qT.setFromEuler(rE.set(-.05,.6,-.2,'YXZ')),pr);
  if(up>0)K.qG.slerp(K.qT.setFromEuler(rE.set(pt+c.kick*.1,0,0,'YXZ')),up);if(rl>0)K.qG.multiply(K.qT.identity().slerp(HOLD.reload,rl));if(out>0)K.qG.slerp(K.qT.setFromEuler(rE.set(-1.15,0,0,'YXZ')),out);
  // butt seated in the right shoulder pocket (chest space), so it follows blading, lean, crouch and prone
  K.g.copy(HOLD.pocket);K.g.y+=(HOLD.pronePocket-HOLD.pocket.y)*pr;K.g.applyQuaternion(B[1].quaternion).add(K.cp);K.g.sub(K.t.copy(AT.stock_shoulder).applyQuaternion(K.qG));K.g.z+=.012*kk;
  if(up<1){K.a.copy(HOLD.low.at).lerp(HOLD.run.at,rc).applyQuaternion(B[1].quaternion).add(K.cp).sub(K.t.copy(AT.grip_right_hand).applyQuaternion(K.qG));K.g.lerp(K.a,(1-up)*(1-pr))}
  if(out>0){K.a.set(.29,-.2,-.06).add(K.cp);K.g.lerp(K.a,out)}
  K.g.y-=rl*.03;c.gun.position.copy(K.g);c.gun.quaternion.copy(K.qG);c.fullGun.position.copy(K.g);c.fullGun.quaternion.copy(K.qG);
  // head drops onto the stock: eye moves toward the sight line, the neck stretches at most HOLD.neck
  B[2].quaternion.setFromEuler(rE.set(pt*mix(.75,1,up)-.03-HOLD.nod*up-rl*.12,-.1*up*(1-rl)+rl*.1,-c.lean*.2-HOLD.tilt*up*(1-.6*rl),'YXZ'));
  K.a.set(0,SIGHT,HOLD.eyeZ).applyQuaternion(K.qG).add(K.g).sub(K.t.copy(EYE).applyQuaternion(B[2].quaternion)).sub(K.hp).clampLength(0,HOLD.neck);K.hp.addScaledVector(K.a,up*(1-.7*rl));B[2].position.copy(K.hp);
  reach(B,1,c,GRIP.trigger.at,GRIP.trigger.turn,up,rc,0,0,null);const off=max(rc,rl,out);bend(c.fingers.R,GRIP.trigger.F,off>.01?ALONG:SQUEEZE,off>.01?off:min(1,kk*1.5));
  // left hand on the foregrip, or through a magazine change by way of a pouch on the vest. There is one magazine to draw, so from outside the empty one is not let go: the hand stays shut round it at the pouch and comes back with it full
  const F=K.free;let fw=out;if(R>0){moveHand(CHANGE[0],R,K.swap,K.qS,c.fingers.L);if(R>MAG.drop&&R<MAG.held)bend(c.fingers.L,GRIP.mag.F);fw=ss(MAG.drop-.05,MAG.fresh-.03,R)*(1-ss(MAG.fresh+.04,.6,R));if(fw>0)F.set(mix(-.17,-.3,pr),mix(-.15,.01,pr),mix(-.2,0,pr)).applyQuaternion(B[1].quaternion).add(K.cp)}else{K.swap.copy(GRIP.fore.at);K.qS.copy(GRIP.fore.turn);bend(c.fingers.L,GRIP.fore.F,OPEN,out)}
  if(out>.01)F.set(-.24,K.cp.y+.66,-.04);reach(B,-1,c,K.swap,K.qS,up,rc,pr*rl,fw,F);
  // the magazine sits in the blaster, or goes with the left hand, which brings a full one back
  if(R>MAG.out&&R<MAG.home)carryMag(B[5].position,B[5].quaternion,c.magazine.position,c.magazine.quaternion);else{c.magazine.quaternion.copy(K.qG);c.magazine.position.copy(MAGC).applyQuaternion(K.qG).add(K.g)}
  for(const sd of[-1,1]){const b=sd<0?9:12,f=G.feet[sd<0?0:1],R0=sd>0;K.a.set(sd*HIP,-.04,0).applyQuaternion(K.qP).add(K.pp);K.b.set(f.ax,FOOT+f.ay,f.az);let toe=f.af,out=f.aw;
    if(kn>0){K.t.set(sd*.13,R0?.245:FOOT,R0?.38:-.4);K.b.lerp(K.t,kn);toe=mix(toe,R0?-1.25:0,kn);out=mix(out,sd*-.12,kn)}  // right knee and toes down, left foot planted
    if(sl>0){K.t.set(sd*.12,R0?FOOT:.155,R0?-.42:-.72);K.b.lerp(K.t,sl);toe=mix(toe,R0?0:.5,sl);out=mix(out,sd*-.12,sl)}  // right knee up over a flat boot, left leg out ahead
    const pull=pr>0?max(0,sin(c.ph+(R0?PI:0)))*crawl:0;if(pr>.01){K.t.set(sd*(.17+.1*pull),.08,K.pp.z+.78-.22*pull);K.b.lerp(K.t,pr);out=mix(out,sd*-.12,pr)}
    // a knee points where its boot does, and outward lying down. The pole is made from the hinge's own axis: a pole held still would pass through the line of a leg swung out ahead, and the knee would turn over
    K.t.set(mix(cos(out)+sd*.1*sin(out),.3-.15*pull,pr),sd*1.2*pr,(sd*.1*cos(out)-sin(out))*(1-pr));K.pole.crossVectors(K.t,K.d.copy(K.b).sub(K.a));ik(B[b],B[b+1],K.a,K.b,LEG[0],LEG[1],K.pole,1);  // lying down, a boot points back along its shin and lies on its inner side
    B[b+2].position.copy(K.b);B[b+2].quaternion.setFromEuler(rE.set(toe,out,0,'YXZ'));if(pr>0)pointToe(B[b+2].quaternion,K.qT.copy(B[b+1].quaternion).multiply(K.qH.setFromAxisAngle(AX,-.6)),pr);const cap=B[R0?17:16];cap.position.copy(B[b+1].position);cap.quaternion.copy(B[b].quaternion).slerp(B[b+1].quaternion,.5)}
  c.kick=damp(c.kick,0,14,dt)}
// the posed bones in the world, for hits, sight and the camera; reads the head, blaster and facing the pose left in K
function settle(c){const B=c.bones,sy=sin(c.yaw),cy=cos(c.yaw);
  c.root.position.set(c.x,c.y,c.z);c.root.rotation.y=c.yaw;c.root.updateMatrixWorld(true);const W=(o,v)=>{const x=v.x,z=v.z;o.set(c.x+x*cy+z*sy,c.y+v.y,c.z-x*sy+z*cy)};for(let i=0;i<BN;i++)W(c.J[i],B[i].position);
  K.t.set(0,.08,0).applyQuaternion(B[2].quaternion).add(K.hp);W(c.hd,K.t);K.t.set(0,.18,0).applyQuaternion(B[2].quaternion).add(K.hp);W(c.hd2,K.t);K.t.set(0,.15,-.09).applyQuaternion(B[2].quaternion).add(K.hp);W(c.eye,K.t);W(c.grip,K.g);W(c.muz,K.t.copy(AT.muzzle).applyQuaternion(K.qG).add(K.g))}
