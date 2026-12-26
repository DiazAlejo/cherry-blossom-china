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
const SIDE=3,ROSTER=[[['You','07','orange','lantern'],['Ines','14','arctic','sakura'],['Bao','22','sakura','moss']],[['Dov','09','teal','heron'],['Lian','18','volt','arctic'],['Otis','41','midnight','volt']]]; // three a side, never more
const PLASTIC=['yellow','blue'],J=()=>new V3();
class Char{constructor(team,i){const[name,num,vest,way]=ROSTER[team][i];Object.assign(this,{team,i,name,num,x:0,y:0,z:0,vx:0,vz:0,yaw:0,pitch:0,crouch:0,kneel:0,prone:0,slide:0,air:0,land:0,lean:0,dive:0,vault:0,recover:0,climb:null,ph:Math.random()*6,out:false,outT:0,ready:1,rel:0,kick:0,spd:0,near:true});
    this.root=new THREE.Group();this.bones=BIND.map(b=>{const o=new THREE.Bone();o.position.set(...b);this.root.add(o);return o});this.fingers={L:fingerBones('L',this.bones[5]),R:fingerBones('R',this.bones[8])};const roll=()=>[0,1].map(()=>{const o=new THREE.Bone();this.root.add(o);return o});this.sleeves={'-1':roll(),1:roll()};const[l,r]=roll();this.shoulders={'-1':l,1:r};this.bones.push(...this.fingers.L,...this.fingers.R,...this.sleeves[-1],...this.sleeves[1],l,r);this.skel=new THREE.Skeleton(this.bones,INV);
    const p=this.paint=newPaint();this.ink=new Col();FIG.slots.forEach((s,i)=>dab(p,i,s.color,s));FIG.bodySlots.forEach((s,i)=>dab(p,s,FIG.teams[PLASTIC[team]][i],FIG.slots[s]));const foam=FIG.slots.findIndex(s=>s.name==='dartFoam');dab(p,foam,new Col(TEAM[team].hex).toArray(),FIG.slots[foam]);this.wear(vest);
    const mat=paintMat(p,{skin:true,num:numberTex(num),ink:this.ink}),add=(geo,m,shadow)=>{const o=geo.attributes.skinIndex?new THREE.SkinnedMesh(geo,m):new THREE.Mesh(geo,m);if(o.isSkinnedMesh){o.frustumCulled=false;o.bind(this.skel,new M4())}o.castShadow=shadow;o.receiveShadow=true;this.root.add(o);return o};
    // the light copies always cast the shadow; up close the full ones take their place on screen
    this.full=add(bodyGeo,mat,false);this.far=add(bodyFar,mat,true);this.fullGun=add(nearGun,gunMats[way],false);this.gun=add(farGun,gunMats[way],true);this.magazine=add(handMag,gunMats[way],true);scene.add(this.root);
    this.J=BIND.map(J);this.grip=J();this.eye=J();this.muz=J();const A=this.J;this.hd=J();this.hd2=J();this.hit=[[this.hd,this.hd2,.112],[A[0],A[1],.165],[A[1],A[2],.17],[A[3],A[4],.055],[A[4],A[5],.048],[A[6],A[7],.055],[A[7],A[8],.048],[A[9],A[10],.085],[A[10],A[11],.064],[A[12],A[13],.085],[A[13],A[14],.064],[this.grip,this.muz,.025]]}
  wear(vest){const v=FIG.vests[vest]??FIG.vests.orange;FIG.vestSlots.forEach((s,i)=>dab(this.paint,s,v.colors[i],FIG.slots[s]));this.ink.setRGB(...v.ink)}
  detail(){if(this.own)this.own.visible=!!this.hid&&this.root.visible;const n=this.near&&!this.hid;this.full.visible=this.fullGun.visible=n;this.far.layers.set(n||this.hid?2:1);this.gun.layers.set(n||this.hid?2:1);this.magazine.layers.set(this.hid?2:1)}  // layer 2 is drawn into the shadow map only: the first-person player still casts a shadow
  // In first person you see your own body, without the head the camera sits in. Off the ladder your arms are the view's, so they come off too.
  // The mesh is detached and outside root, so it can be set back from the bones.
  // The scene does not update matrices by itself, so pose() updates this one
  ghost(on){if(on&&!this.own){const m=this.own=new THREE.SkinnedMesh(OWN.stand(),this.full.material);m.frustumCulled=false;m.receiveShadow=true;m.bindMode='detached';m.bind(this.skel,new M4());scene.add(m);noMirror(m)}this.hid=on;this.detail()}
  // shown is what the match asks for, and a menu sets the figure aside without forgetting it: an online room changes seats while you are paused
  show(v){this.shown=v;this.root.visible=v&&!this.aside;this.detail()}
  setAside(on){this.aside=on;this.show(this.shown)}
  // your own body stands BACK of the camera, except on the ladder, where its hands must stay on what they hold
  pose(dt){this.climb!=null?poseClimb(this):poseChar(this,dt);if(this.hid){const up=this.climb!=null,k=up?0:BACK;this.own.geometry=up?OWN.climb():OWN.stand();this.own.position.set(sin(this.yaw)*k,0,cos(this.yaw)*k);this.own.updateMatrixWorld()}const d=hypot(this.x-cam.position.x,this.z-cam.position.z)*cam.fov/70,n=d<(this.near?GFX.charNear+1:GFX.charNear);  // metres; a player closer than this is drawn in full detail
   if(n!==this.near){this.near=n;this.detail()}if(this.hid)this.own.visible=this.root.visible&&(this.climb!=null||this.pitch-cam.fov*PI/360<OWN_SEEN)}}
const K={pp:J(),cp:J(),hp:J(),a:J(),b:J(),d:J(),e:J(),f:J(),h:J(),x:J(),y:J(),z:J(),t:J(),g:J(),w:J(),pole:J(),swap:J(),free:J(),qP:new Q4(),qS:new Q4(),qG:new Q4(),qT:new Q4(),qH:new Q4(),m:new M4()};
function aimBone(b,pos,dir,front){K.y.copy(dir).negate();K.z.copy(front).addScaledVector(K.y,-front.dot(K.y)).normalize().negate();K.x.crossVectors(K.y,K.z);K.m.makeBasis(K.x,K.y,K.z);b.position.copy(pos);b.quaternion.setFromRotationMatrix(K.m)}
// A toy joint is a hinge: both bones turn so their front lies in the plane of the bend. bend is -1 for an elbow, which points back, and 1 for a knee
function ik(b1,b2,root,target,l1,l2,pole,bend){K.d.copy(target).sub(root);let L=K.d.length();const m=(l1+l2)*.999;if(L>m){target.copy(root).addScaledVector(K.d,m/L);L=m}K.d.normalize();const a=clamp((l1*l1+L*L-l2*l2)/(2*l1*L),-1,1),h=l1*sqrt(1-a*a);K.e.copy(pole).addScaledVector(K.d,-pole.dot(K.d)).normalize();K.f.copy(root).addScaledVector(K.d,l1*a).addScaledVector(K.e,h);K.h.copy(K.e).multiplyScalar(bend);
  K.t.copy(K.f).sub(root).normalize();aimBone(b1,root,K.t,K.h);K.t.copy(target).sub(K.f).normalize();aimBone(b2,K.f,K.t,K.h)}
const AX=new V3(1,0,0),AZ=new V3(0,0,1),rE=new Euler();
const HOLD={blade:-0.669,follow:0.6,prot:0.065,proneTl:0.9,pronePocket:0.19,nod:0.3,tilt:0.32,neck:0.1,eyeZ:0.15,
  pocket:new V3(0.1,0.172,-0.15),carry:new V3(0.05,-0.023,-0.3),low:[-0.45,0.6,-0.2],run:[0.463,0.6,0.356],poleR:[0.844,-1,0.406],poleL:[-0.205,-1,-0.446]};
const EYE=new V3(0,.15,-.1),ARM=[.285,.252],LEG=[.43,.388],QPOUCH=handQ([.8,-.3,-.35],[0,1,0]),QUP=handQ([.05,1,0],[1,0,.15]);  // the left hand off the blaster: at the pouch, and raised, palm forward, by a player who is out
const FOOT=.117;  // the ankle's height over the sole
// The shoulder sits on the chest, bone 1, which is posed first. Elbow out toward K.pole, hand turned by q. A wrist out of reach is moved back to the end of the arm
function setArm(c,sd,shoulder,wrist,q){const B=c.bones,b=sd<0?3:6;c.shoulders[sd].position.copy(shoulder);c.shoulders[sd].quaternion.copy(B[1].quaternion);ik(B[b],B[b+1],shoulder,wrist,ARM[0],ARM[1],K.pole,-1);B[b+2].position.copy(wrist);B[b+2].quaternion.copy(q);for(const i of[0,1]){const o=c.sleeves[sd][i];o.position.copy(B[b+1].position);rollArm(o.quaternion,B[b+1].quaternion,q,!i)}}
// The hand sits exactly in its grip, `at` and `turn` in blaster space, and the arm is solved to its wrist. fw 0..1 takes it off the blaster to `free`
function reach(B,b,sd,c,at,turn,up,pr,fw,free){const left=sd<0;K.a.set(sd*.196-(left?0:.01*up),.148,.008-(left?HOLD.prot*up:0)).applyQuaternion(B[1].quaternion).add(K.cp);K.qH.copy(K.qG).multiply(turn);K.b.copy(at).applyQuaternion(K.qG).add(K.g);
  if(fw>0){K.qH.slerp(c.outT>.01?QUP:QPOUCH,fw);K.b.lerp(free,fw)}
  const P=HOLD[left?'poleL':'poleR'];K.pole.set(sd*(mix(P[0],mix(1.1,.25,up),pr)+.9*fw*(1-c.outT)),P[1],mix(P[2],0,pr));setArm(c,sd,K.a,K.b,K.qH)}
function poseChar(c,dt){const B=c.bones,sy=sin(c.yaw),cy=cos(c.yaw),lf=-(c.vx*sy+c.vz*cy),lr=c.vx*cy-c.vz*sy,sp=hypot(lf,lr);c.spd=damp(c.spd,sp,10,dt);
  const s=c.spd,sl=c.slide,air=c.vault>0||c.dive>0?0:c.air,cr=c.crouch*(1-air),pr=c.dive>0||c.recover>0?1:c.prone,w=min(1,s/.7)*(1-sl)*(1-air),kn=c.kneel*cr*(1-pr)*(1-w),D=(.85+.33*s)*(1-.35*cr)*(1-.5*pr);c.ph+=TAU*s*dt/D*(1-air);const mx=sp>.1?lr/sp:0,mz=sp>.1?-lf/sp:-1;  // a dive is prone at once, so the hit body matches the server while the throw is in the air
  const run=ss(2.2,5.5,s)*(1-cr)*(1-pr),bob=abs(sin(c.ph))*.045*w*(1-pr),py=mix(mix(mix(.945-.05*w-.03*run,mix(.53,.55,kn),cr),.34,sl),.155,pr)+bob-.14*c.land*(1-cr)*(1-pr);
  K.pp.set(c.lean*.2,py,mix(.04*cr,.35,pr));const tl=mix(mix(mix(mix(.1+.26*run,.42,cr),.12,kn),-.3,sl)+.22*c.land,1.32,pr);
  // blaster state: up 0 carried .. 1 shouldered, rc cross-body run carry, rl reload
  const out=c.outT,up=ss(.15,.85,c.ready)*(1-out),rc=run*(1-up),R=c===game.you?gun.rel:c.rel>0?1-c.rel:0,rl=ss(0,.15,R)*(1-ss(.78,1,R)),kk=c.kick*up,pt=c.pitch*.9;
  K.qS.setFromAxisAngle(AZ,-c.lean*.42).multiply(K.qT.setFromAxisAngle(AX,-mix(tl,mix(1.05,HOLD.proneTl,up),pr)));K.qP.setFromAxisAngle(AZ,-c.lean*.16+sin(c.ph)*.04*w).multiply(K.qT.setFromAxisAngle(AX,-tl*mix(.55,1,pr)));
  B[0].position.copy(K.pp);B[0].quaternion.copy(K.qP);K.cp.set(0,.305,0).applyQuaternion(K.qP).add(K.pp);B[1].position.copy(K.cp);B[1].quaternion.copy(K.qS).multiply(K.qT.setFromAxisAngle(UP,mix(-.12,HOLD.blade,up)-.04*kk+sin(c.ph)*.1*run)).premultiply(K.qT.setFromAxisAngle(AX,(pt*HOLD.follow+.04*c.kick)*up));
  B[15].position.set(0,.1,0).applyQuaternion(K.qP).add(K.pp);B[15].quaternion.copy(K.qP).slerp(B[1].quaternion,.5);K.hp.set(0,.202,0).applyQuaternion(B[1].quaternion).add(K.cp);
  // blaster attitude: low ready -> run carry -> aimed; hung at the side when out; rolled over to show the magazine well in a reload
  K.qG.setFromEuler(rE.set(mix(mix(mix(mix(HOLD.low[0],-.05,pr),HOLD.run[0],rc),pt+c.kick*.12,up)+rl*.22,-1.15,out),mix(mix(HOLD.low[1],HOLD.run[1],rc),.12*rl,up)*(1-out),mix(mix(HOLD.low[2],HOLD.run[2],rc),-c.lean*.12,up)-rl*.3,'YXZ'));
  // butt seated in the right shoulder pocket (chest space), so it follows blading, lean, crouch and prone
  K.g.copy(HOLD.pocket);K.g.x+=.015*(1-up);K.g.y+=mix(-.03,0,up)+(HOLD.pronePocket-HOLD.pocket.y)*pr*up;K.g.applyQuaternion(B[1].quaternion).add(K.cp);K.g.sub(K.t.copy(AT.stock_shoulder).applyQuaternion(K.qG));K.g.z+=.012*kk;
  if(rc>0){K.a.copy(HOLD.carry).applyQuaternion(B[1].quaternion).add(K.cp).sub(K.t.copy(AT.grip_right_hand).applyQuaternion(K.qG));K.g.lerp(K.a,rc)}
  if(out>0){K.a.set(.29,-.2,-.06).add(K.cp);K.g.lerp(K.a,out)}
  K.g.y-=rl*.03;c.gun.position.copy(K.g);c.gun.quaternion.copy(K.qG);c.fullGun.position.copy(K.g);c.fullGun.quaternion.copy(K.qG);
  // head drops onto the stock: eye moves toward the sight line, the neck stretches at most HOLD.neck
  B[2].quaternion.setFromEuler(rE.set(pt-.06-HOLD.nod*up-rl*.12,rl*.1,-c.lean*.2-HOLD.tilt*up*(1-.6*rl),'YXZ'));
  K.a.set(0,SIGHT,HOLD.eyeZ).applyQuaternion(K.qG).add(K.g).sub(K.t.copy(EYE).applyQuaternion(B[2].quaternion)).sub(K.hp).clampLength(0,HOLD.neck);K.hp.addScaledVector(K.a,up*(1-.7*rl));B[2].position.copy(K.hp);
  reach(B,6,1,c,GRIP.trigger.at,GRIP.trigger.turn,up,pr,0,null);const off=max(rc,rl,out);bend(c.fingers.R,GRIP.trigger.F,off>.01?ALONG:SQUEEZE,off>.01?off:min(1,kk*1.5));
  // left hand on the foregrip, or through a magazine change by way of a pouch on the vest. There is one magazine to draw, so from outside the empty one is not let go: the hand stays shut round it at the pouch and comes back with it full
  const F=K.free;let fw=out;if(R>0){moveHand(CHANGE[0],R,K.swap,K.qS,c.fingers.L);if(R>MAG.drop&&R<MAG.held)bend(c.fingers.L,GRIP.mag.F);fw=ss(MAG.drop-.05,MAG.fresh-.03,R)*(1-ss(MAG.fresh+.04,.6,R));if(fw>0)F.set(mix(-.17,-.3,pr),mix(-.15,0,pr),mix(-.2,-.02,pr)).applyQuaternion(B[1].quaternion).add(K.cp)}else{K.swap.copy(GRIP.fore.at);K.qS.copy(GRIP.fore.turn);bend(c.fingers.L,GRIP.fore.F,OPEN,out)}
  if(out>.01)F.set(-.24,K.cp.y+.66,-.04);reach(B,3,-1,c,K.swap,K.qS,up,pr,fw,F);
  // the magazine sits in the blaster, or goes with the left hand, which brings a full one back
  if(R>MAG.out&&R<MAG.home)carryMag(B[5].position,B[5].quaternion,c.magazine.position,c.magazine.quaternion);else{c.magazine.quaternion.copy(K.qG);c.magazine.position.copy(MAGC).applyQuaternion(K.qG).add(K.g)}
  for(const sd of[-1,1]){const b=sd<0?9:12,p=c.ph+(sd<0?0:PI),lift=max(0,sin(p)),st=-cos(p)*D*.25*w,still=cr*(1-w),R0=sd>0;K.a.set(sd*.096,-.04,0).applyQuaternion(K.qP).add(K.pp);
    const ix=sd*mix(.13,.17,cr),iz=mix(sd<0?-.12:.14,sd<0?-.24:.2,cr);K.b.set(mix(ix,sd*.1+mx*st,w),FOOT+lift*(.05+.045*s)*w*(1-pr),mix(iz,mz*st,w));if(R0)K.b.y+=.1*still;
    let toe=-lift*.75*w*(st<0?1:-.35)-(R0?.55*still:0),px=.12+.25*cr;
    if(kn>0){K.t.set(sd*.13,R0?.245:FOOT,R0?.38:-.4);K.b.lerp(K.t,kn);toe=mix(toe,R0?-1.25:0,kn);px=mix(px,.1,kn)}  // right knee and toes down, left foot planted
    if(sl>0){K.t.set(sd*.12,R0?FOOT:.155,R0?-.42:-.72);K.b.lerp(K.t,sl);toe=mix(toe,R0?0:.5,sl)}  // right knee up over a flat boot, left leg out ahead
    if(air>0){K.t.set(sd*.13,R0?.2:.3,R0?.24:-.1);K.b.lerp(K.t,air);toe=mix(toe,R0?-.7:-.25,air)}  // knees drawn up in a jump
    if(pr>.01){K.t.set(sd*(.17+.1*max(0,sin(p))*w),.08,K.pp.z+.78-.22*max(0,sin(p))*w);K.b.lerp(K.t,pr)}
    K.pole.set(sd*mix(px,1.2,pr),(.15*max(0,sin(p))*w-.3)*pr,-1+pr);ik(B[b],B[b+1],K.a,K.b,LEG[0],LEG[1],K.pole,1);  // lying down, a boot points back along its shin and lies on its inner side
    B[b+2].position.copy(K.b);B[b+2].quaternion.setFromEuler(rE.set(toe,sd*-.12,0,'YXZ')).slerp(K.qT.copy(B[b+1].quaternion).multiply(K.qH.setFromAxisAngle(AX,-.6)),pr);const cap=B[R0?17:16];cap.position.copy(B[b+1].position);cap.quaternion.copy(B[b].quaternion).slerp(B[b+1].quaternion,.5)}
  settle(c);c.kick=damp(c.kick,0,14,dt)}
// the posed bones in the world, for hits, sight and the camera; reads the head, blaster and facing the pose left in K
function settle(c){const B=c.bones,sy=sin(c.yaw),cy=cos(c.yaw);
  c.root.position.set(c.x,c.y,c.z);c.root.rotation.y=c.yaw;c.root.updateMatrixWorld(true);const W=(o,v)=>{const x=v.x,z=v.z;o.set(c.x+x*cy+z*sy,c.y+v.y,c.z-x*sy+z*cy)};for(let i=0;i<BN;i++)W(c.J[i],B[i].position);
  K.t.set(0,.08,0).applyQuaternion(B[2].quaternion).add(K.hp);W(c.hd,K.t);K.t.set(0,.18,0).applyQuaternion(B[2].quaternion).add(K.hp);W(c.hd2,K.t);K.t.set(0,.15,-.09).applyQuaternion(B[2].quaternion).add(K.hp);W(c.eye,K.t);W(c.grip,K.g);W(c.muz,K.t.copy(AT.muzzle).applyQuaternion(K.qG).add(K.g))}
