'use strict';
/* ================= the bell's swing: a bell, its clapper and the rope under it, moved by Rapier ================= */
// Metres, in the space of the climber who rings it, from the beam the bell hangs on: x to their right, y up, -z ahead.
// The bell turns about the beam. The clapper hangs inside it and the rope hangs from the clapper, so a pull reaches the bell only as a strike.
const BEAM=new V3(0,3.34,-.62),MOUTH={r:.26,y:-.41,sides:12},CLAPPER={len:.41,r:.115},ROPE={n:10,len:.049,r:.016,top:-.49},GRIPPED=8;  // GRIPPED: the link the hand closes round, counted from the top
const LINK=i=>ROPE.top-ROPE.len*(i+.5),PULL=new V3(.1,-.02,.26);  // how far the hand draws the rope at the height of a pull
// Kilograms. A hand's spring in newtons a metre and newton seconds a metre: firm, but it gives when the bell drags on the rope
const WEIGHT={bell:2.2,clapper:1.6,link:.03,knob:.05},HAND={k:900,c:28};
const HEARD={speed:.35,gap:.12},KNOB=new V3(2.4,1.1,2.4);  // a strike softer than speed, or sooner after the last than gap seconds, is not heard. The knob at the rope's end is a link drawn stout
const TICK=1/240;  // seconds: the longest step. The links are light and short, and a longer one lets the rope stretch
function newSwing(){const R=Rapier;let world=new R.World({x:0,y:-9.81,z:0});const events=new R.EventQueue(true),O={x:0,y:0,z:0},AXIS={x:1,y:0,z:0};
  world.integrationParameters.numSolverIterations=8;
  const body=(y,drag)=>world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,y,0).setLinearDamping(drag).setAngularDamping(drag)),beam=world.createRigidBody(R.RigidBodyDesc.fixed());
  const join=(joint,a,b)=>world.createImpulseJoint(joint,a,b,true),ball=(a,b,p,q)=>join(R.JointData.spherical({x:0,y:p,z:0},{x:0,y:q,z:0}),a,b);
  const BELL=0x00010002,TONGUE=0x00020001,NONE=0;  // the clapper meets the bell and nothing meets the rope
  let bell=body(0,.45);join(R.JointData.revolute(O,O,AXIS),beam,bell);
  // the inside of the mouth as a ring of flat plates
  for(let i=0;i<MOUTH.sides;i++){const a=i/MOUTH.sides*TAU,half=MOUTH.r*Math.tan(PI/MOUTH.sides);
    world.createCollider(R.ColliderDesc.cuboid(half,.09,.02).setTranslation(sin(a)*(MOUTH.r+.02),MOUTH.y,cos(a)*(MOUTH.r+.02)).setRotation({x:0,y:sin(a/2),z:0,w:cos(a/2)}).setMass(WEIGHT.bell/MOUTH.sides).setRestitution(.45).setFriction(.2).setCollisionGroups(BELL),bell)}
  let clapper=body(0,.5);ball(beam,clapper,0,0);
  world.createCollider(R.ColliderDesc.ball(CLAPPER.r).setTranslation(0,-CLAPPER.len,0).setMass(WEIGHT.clapper).setRestitution(.45).setFriction(.2).setCollisionGroups(TONGUE).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS),clapper);
  // the knob below the hand is damped more, or each jerk of the hand would throw it up over the hand
  const links=[];for(let i=0;i<ROPE.n;i++){const b=body(LINK(i),i<GRIPPED?1.2:12);world.createCollider(R.ColliderDesc.capsule(ROPE.len/2-ROPE.r,ROPE.r).setMass(i<ROPE.n-1?WEIGHT.link:WEIGHT.knob).setCollisionGroups(NONE),b);
    i?ball(links[i-1],b,-ROPE.len/2,ROPE.len/2):ball(clapper,b,ROPE.top,ROPE.len/2);links.push(b)}
  let hand=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0,LINK(GRIPPED),0));
  const moving=[bell,clapper,...links],poses=moving.map(b=>({b,p:new V3(),q:new Q4()}));let held=null;
  // the speed of the clapper's ball against the bell's mouth, metres a second
  const speed=()=>{const at={x:0,y:-CLAPPER.len,z:0},a=clapper.velocityAtPoint(at),b=bell.velocityAtPoint(at);return hypot(a.x-b.x,a.y-b.y,a.z-b.z)};
  const read=()=>{for(const o of poses){o.p.copy(o.b.translation());o.q.copy(o.b.rotation())}};read();let since=0;
  const keep=()=>({world:world.takeSnapshot(),held:held&&held.handle,since}),still=keep();
  // now and rest: where the bell, the clapper and then each link are, and where they hang still
  return{now:poses,rest:poses.map(o=>({p:o.p.clone(),q:o.q.clone()})),grip:poses[2+GRIPPED],awake:false,keep,
    // back to where keep() was called, or to hanging still. The world is made anew, so every body is found again by its number
    bring(k=still){const same=b=>world.getRigidBody(b.handle);world.free();world=R.World.restoreSnapshot(k.world);bell=same(bell);clapper=same(clapper);hand=same(hand);
      links.forEach((b,i)=>links[i]=same(b));poses.forEach((o,i)=>o.b=moving[i]=same(o.b));held=k.held===null?null:world.getImpulseJoint(k.held);since=k.since;this.awake=moving.some(b=>!b.isSleeping());read()},
    // Moves it on by dt seconds. pull is how far the hand has drawn the rope, 0..1, or null when nobody holds it. Gives the speed of a strike to be heard, or 0
    step(dt,pull){let struck=0;this.awake=true;since+=dt;
      if(pull===null){if(held){world.removeImpulseJoint(held,true);held=null}if(moving.every(b=>b.isSleeping())){this.awake=false;return 0}}
      else if(!held){hand.setTranslation(links[GRIPPED].translation(),true);held=join(R.JointData.spring(0,HAND.k,HAND.c,O,O),hand,links[GRIPPED])}
      const n=Math.ceil(dt/TICK-1e-6),from=held&&hand.translation();world.timestep=dt/n;
      for(let i=1;i<=n;i++){if(held){const f=i/n;hand.setNextKinematicTranslation({x:mix(from.x,PULL.x*pull,f),y:mix(from.y,LINK(GRIPPED)+PULL.y*pull,f),z:mix(from.z,PULL.z*pull,f)})}
        const before=speed();world.step(events);events.drainCollisionEvents((a,b,on)=>{if(on)struck=max(struck,before)})}
      read();
      if(struck<HEARD.speed||since<HEARD.gap)return 0;since=0;return struck}}}
// puts a bell's meshes where the poses L have its bodies
function hangBell(b,L){b.drawn=L;[b.bell,b.clapper].forEach((m,i)=>{m.position.copy(L[i].p).applyQuaternion(b.turn).add(b.hang);m.quaternion.copy(b.turn).multiply(L[i].q);m.updateMatrixWorld(true)});
  const put=(i,o,y,size)=>{_q.copy(b.turn).multiply(o.q);_v3.set(0,y,0).applyQuaternion(o.q).add(o.p).applyQuaternion(b.turn).add(b.hang);b.rope.setMatrixAt(i,_m.compose(_v3,_q,size))};
  for(let i=0;i<ROPE.n;i++)put(i,L[2+i],0,ONE);put(ROPE.n,L[1+ROPE.n],-ROPE.len*.8,KNOB);b.rope.instanceMatrix.needsUpdate=true}
