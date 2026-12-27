'use strict';
/* ================= the replay of your own tag ================= */
// All six players and the darts in the air, sampled 30 times a second into one buffer made once, so a long match costs no
// more memory than a short one. A replay poses the match's own players and darts from it for one picture at a time and puts
// them back once that picture is drawn, so the match runs on underneath and nothing that decides it sees the past
const replay=(()=>{
const HZ=30,KEEP=5,SHOW=4,HOLD=.8,FLY=64,PATH=96,
  // what a pose reads as it stands; the reload's phase, the climb and whether the stride runs backwards follow them
  FIELDS=['x','y','z','yaw','pitch','vx','vz','crouch','kneel','prone','slide','air','lean','dive','vault','recover','ready','kick','spd','ph','outT'],
  YAW=FIELDS.indexOf('yaw'),PHASE=FIELDS.indexOf('ph'),REL=FIELDS.length,CLB=REL+1,BWD=CLB+1,CW=BWD+1,DW=9,  // floats a player takes, and a dart in the air
  DARTS=1+SIDE*2*CW,W=DARTS+FLY*DW,N=KEEP*HZ+4;  // a sample is how many darts, the players, then the darts
// behind the shooter, to their side and above: the first that sees both of you is used
const VIEWS=[[2.9,.9,2.1],[2.9,-.9,2.1],[1.9,.7,2.7],[1.2,.5,3.3]];
// times are kept at full precision: a rounded one can put the dart that tagged you after the moment it landed
const buf=new Float32Array(N*W),times=new Float64Array(N),stuckId=new Int32Array(DMAX),stuckAt=new Float64Array(DMAX),at0=new Int32Array(DMAX),at1=new Int32Array(DMAX),way=new Float32Array((PATH+1)*4);
const pathI=streak(1,.85,PATH);pathI.frustumCulled=false;pathI.visible=false;pathI.renderOrder=7;pathI.setColorAt(0,FOAM[0]);scene.add(pathI);
let head=0,count=0,due=0,tag=null,applied=false,held=null,walked=-1;  // walked: the moment the replayed boots have been taken to
const own=[],view=newWatch(),spot=new V3(),gaze=new V3(),want=new V3(),chest=new V3(),body=new V3(),p=new V3(),v=new V3(),b3=new V3(),q=new Q4();
const slot=k=>(head-count+k+N)%N;  // where sample k is kept, 0 the oldest
function sample(){const o=head*W,t=api.time;times[head]=t;
  for(let j=0;j<game.chars.length;j++){const c=game.chars[j],a=o+1+j*CW;for(let i=0;i<FIELDS.length;i++)buf[a+i]=c[FIELDS[i]];buf[a+REL]=reloadOf(c);buf[a+CLB]=c.climb??-1;buf[a+BWD]=c.gait.back?1:0}
  let m=0;for(let i=0;i<dTop;i++){const d=darts[i];
    if(d.st===1&&m<FLY){const a=o+DARTS+m++*DW;buf[a]=i;buf[a+1]=d.id;d.p.toArray(buf,a+2);d.v.toArray(buf,a+5);buf[a+8]=d.t}
    else if(d.st>1&&stuckId[i]!==d.id){stuckId[i]=d.id;stuckAt[i]=t}}
  buf[o]=m;head=(head+1)%N;count=min(count+1,N)}
// player j as they were f of the way from sample a to sample b
function past(c,j,a,b,f){const A=a+1+j*CW,B=b+1+j*CW,near=f<.5?A:B;for(let i=0;i<FIELDS.length;i++){const x=buf[A+i];c[FIELDS[i]]=i===YAW?x+angDiff(x,buf[B+i])*f:mix(x,buf[B+i],f)}
  // a reload or a climb that began or ended between the two samples takes the nearer one, never a blend of them
  const r0=buf[A+REL],r1=buf[B+REL],R=abs(r1-r0)>.5?buf[near+REL]:mix(r0,r1,f),l0=buf[A+CLB],l1=buf[B+CLB];
  c.climb=l0>=0&&l1>=0?mix(l0,l1,f):buf[near+CLB]<0?null:buf[near+CLB];
  if(l0>=0!==l1>=0)for(let i=0;i<=YAW;i++)c[FIELDS[i]]=buf[near+i];  // the ladder takes hold of a player, and lets go, at another place than where they stood
  if(c===game.you)gun.rel=R;else c.rel=R>0?1-R:0}
// the players at time t, between the samples in slots ka and kb, keeping their own values to put back. Where a boot stands depends on the way that led there, so the replay has a gait of its own,
// which walks the recorded path from its oldest sample and passes through each one, or a slow picture would cut the corners.
// It starts in the middle of a stride, and which way round a sidestep runs depends on the moves before it, so a sample says both.
// It fades from pose to pose on its own too, and the first picture has none before it to fade from
function players(t,ka,kb,f){const fresh=walked<0;
  for(let j=0;j<game.chars.length;j++){const c=game.chars[j],s=own[j]??={};for(const k of FIELDS)s[k]=c[k];s.rel=c===game.you?gun.rel:c.rel;s.climb=c.climb;s.gait=c.gait;s.fade=c.fade;
    if(fresh){const a=slot(0)*W+1+j*CW;s.past=newGait(buf[a+PHASE]/TAU,buf[a+BWD]>0);s.pastFade??=newFade();clearFade(s.pastFade)}c.gait=s.past;c.fade=s.pastFade;let from=fresh?times[slot(0)]:walked;
    for(let k=0;k<count;k++){const o=slot(k),at=times[o];if(at>=t)break;if(!fresh&&at<=from)continue;past(c,j,o*W,o*W,0);if(c.climb!=null)restGait(c.gait);else stepGait(c.gait,c,at-from,c.near);c.fade.t+=at-from;from=at}
    past(c,j,ka*W,kb*W,f);c.pose(t-from)}
  walked=t}
// the darts at time t, between the samples in slots ka and kb: in the air, stuck by then, or not there yet
function dartsAt(t,ka,kb){const a=ka*W,b=kb*W;at0.fill(-1);at1.fill(-1);
  for(let n=0;n<buf[a];n++){const r=a+DARTS+n*DW;at0[buf[r]]=r}
  if(b!==a)for(let n=0;n<buf[b];n++){const r=b+DARTS+n*DW;at1[buf[r]]=r}
  let m=0;const u=t-times[ka];
  for(let i=0;i<dTop;i++){const d=darts[i],r=at0[i],r1=at1[i],landed=stuckId[i]===d.id&&stuckAt[i]<=t;
    if(r>=0&&buf[r+1]===d.id&&!landed){p.fromArray(buf,r+2);v.fromArray(buf,r+5);
      if(r1>=0&&buf[r1+1]===d.id){const f=u/(times[kb]-times[ka]);p.lerp(b3.fromArray(buf,r1+2),f);v.lerp(b3.fromArray(buf,r1+5),f)}
      else if(stuckId[i]===d.id)p.lerp(d.p,clamp(u/(stuckAt[i]-times[ka])));  // it lands before the next sample
      else p.addScaledVector(v,u);
      m=inFlight(d,p,v,buf[r+8]+u,q,m)}
    else if(landed&&d.st>1)atRest(d);else _m.makeScale(0,0,0);
    putDart(i)}
  dartI.count=dTop;trailI.count=m}
// the tagging dart's way, as far as it had flown by time t
function mark(t){let n=0;for(let i=1;i<tag.points&&way[i*4-1]<t;i++){const t0=way[i*4-1],t1=way[i*4+3];p.fromArray(way,i*4-4);b3.fromArray(way,i*4).sub(p).multiplyScalar(clamp((t-t0)/(t1-t0||1)));
    const l=b3.length();if(l<1e-4)continue;_m.compose(p,q.setFromUnitVectors(v.set(0,0,1),b3.divideScalar(l)),_v2.set(DART.r*2.4,DART.r*2.4,l)).toArray(pathI.instanceMatrix.array,n++*16)}
  pathI.count=n;pathI.instanceMatrix.needsUpdate=true;pathI.visible=true}
function show(on){$('#replaycap').hidden=!on}
const api={on:false,time:0,at:0,
  bytes:buf.byteLength+times.byteLength+stuckId.byteLength+stuckAt.byteLength+at0.byteLength+at1.byteLength+way.byteLength,
  mesh:pathI,
  // a new point: nothing before it can be shown
  reset(){this.stop();head=count=due=0;this.time=0;stuckId.fill(0)},
  record(){if(!game.you.out&&this.time>=due){sample();due=max(due+1/HZ,this.time)}},
  // your tag, taken as the dart lands and before anything about you changes
  tagged(d){if(!d.p)return;sample();  // only a dart that flew has a way to show
    const you=game.you,s=d.by,t=this.time;let n=0;const add=(x,when)=>{if(n<PATH){x.toArray(way,n*4);way[n++*4+3]=when}};
    add(d.from,t-d.t);
    for(let k=0;k<count;k++){const a=slot(k)*W;for(let i=0;i<buf[a];i++){const r=a+DARTS+i*DW;if(buf[r+1]===d.id)add(p.fromArray(buf,r+2),times[slot(k)])}}
    d.p.toArray(way,n*4);way[n++*4+3]=t;
    for(let i=0;i<PATH;i++)pathI.setColorAt(i,FOAM[d.team]);pathI.instanceColor.needsUpdate=true;
    // a head alone showing over cover hides who shot, so their body has to show too. With no clear view the usual one is taken, and the camera goes round whatever hides the shooter
    torso(you,chest);torso(s,body);const l=hypot(you.x-s.x,you.z-s.z)||1;held=VIEWS.find(([back,side,up])=>{standBy(s,(you.x-s.x)/l,(you.z-s.z)/l,back,side,s.y+up-s.prone*.5,0,spot);return!bunkerHit(spot.x,spot.y,spot.z)&&segClear(spot,s.hd)&&segClear(spot,body)&&segClear(spot,chest)})??VIEWS[0];
    tag={t,by:s,points:n};
    $('#replaycap span').textContent=`${s.name} got you from ${hypot(d.from.x-you.x,d.from.z-you.z).toFixed(0)} m. Any key or click skips.`},
  // one frame of it, false when there is none left to show
  play(dt){if(!tag||!settings.replay){this.stop();return false}
    const first=!this.on;
    if(first){this.on=true;walked=-1;this.at=max(tag.t-SHOW,times[slot(0)]);game.you.ghost(false);if(game.phase==='live')big('');$('#out').style.opacity=0;show(true)}
    else this.at+=dt;
    const t=this.at;if(t>tag.t+HOLD){this.stop();return false}
    let k=count-1;while(k>0&&times[slot(k)]>t)k--;
    const a=slot(k),b=k+1<count?slot(k+1):a,f=b===a?0:clamp((t-times[a])/(times[b]-times[a]));
    players(t,a,b,f);moveBells(game.chars,true);dartsAt(min(t,tag.t),a,b);mark(t);applied=true;
    const s=tag.by,you=game.you,l=hypot(you.x-s.x,you.z-s.z)||1;if(first)view.fresh=true;
    const cut=watch(view,s,(you.x-s.x)/l,(you.z-s.z)/l,held[0],held[1],s.y+held[2]-s.prone*.5,8,dt);cam.position.copy(view.at);
    keepIn(view,s,torso(you,want).sub(view.at));keepIn(view,s,gaze.lerp(want,cut?1:1-exp(-8*dt)));cam.lookAt(want.copy(view.at).add(gaze));setFov(50);return true},  // narrower than in play, so you at the far end are not a speck
  // after the picture: everything goes back to how the match has it
  restore(){if(!applied)return;applied=false;pathI.visible=false;
    for(let j=0;j<game.chars.length;j++){const c=game.chars[j],s=own[j];for(const k of FIELDS)c[k]=s[k];c.climb=s.climb;c.gait=s.gait;c.fade=s.fade;if(c===game.you)gun.rel=s.rel;else c.rel=s.rel;c.pose(0)}
    moveBells(game.chars);for(let i=0;i<dTop;i++){const d=darts[i];if(!d.st)dropDart(d);else d.put=true}drawDarts()},
  stop(){this.on=false;tag=null;show(false)},
  // the last seconds as they stand, for the step replay in game/record/watch.js. Not while a tag is kept or shown: there is none to come back to
  get busy(){return !!tag||this.on},
  keep(){return{head,count,due,time:this.time,buf:buf.slice(),times:times.slice(),stuckId:stuckId.slice(),stuckAt:stuckAt.slice()}},
  bring(k){this.stop();({head,count,due}=k);this.time=k.time;buf.set(k.buf);times.set(k.times);stuckId.set(k.stuckId);stuckAt.set(k.stuckAt)},
  // a key or a click: true when there was a replay to end
  skip(){if(!this.on)return false;this.stop();return true}};
return api})();
