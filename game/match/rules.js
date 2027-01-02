'use strict';
/* ================= match rules ================= */
// Players on each side: three, or what a private game in the address asks for, such as #match&size=2v1. An online room always takes three.
const SIZES=(!/[#&]room=/.test(location.hash)&&/[#&]size=([1-3])v([1-3])(?![^&])/.exec(location.hash)||[0,SIDE,SIDE]).slice(1).map(Number);
const {ROUND:POINT}=NetShared;
const game={vestFor:NetShared.matchVest,on:false,chars:[],you:null,phase:'idle',round:1,t:0,clock:POINT.seconds,score:[0,0],openingHistory:[[],[]],openings:null,feedN:0,
 make(){for(let t=0;t<2;t++)for(let i=0;i<SIZES[t];i++)this.chars.push(new Char(t,i));this.you=this.chars[0];this.you.wear(settings.vest)},
 show(v){if(!v)net?.close();if(v&&!this.chars.length)this.make();if(v){this.saved={x:me.x,y:me.y,z:me.z,yaw:me.yaw,pitch:me.pitch};if(!this.on)this.newPoint(true)}else Object.assign(me,this.saved,{vx:0,vz:0})},
 // Every start is a new match, except the one after the graphics were lost, which takes up its score and round; a paused one is resumed instead
 start(score,tags=0,round=1){this.practice=!score&&!/[#&]room=/.test(location.hash)?PracticeDistance.tally():null;this.on=true;this.score=score??[0,0];this.tags=tags;this.round=round;this.openingHistory=[[],[]];this.newPoint();$('#feed').textContent='';online.join();hud()},
 end(){this.practice=null;net?.close();this.on=false;this.newPoint(true);clearTimeout(big.t);$('#feed').textContent=''},
 newPoint(demo){clearDarts();replay.reset();this.phase=demo?'idle':'count';this.t=POINT.count;this.clock=POINT.seconds;this.cleared=null;this.filmed=false;this.openings=null;this.openingUntil=null;
  for(const c of this.chars){const d=attacking(c.team);Object.assign(c,{x:-d*(FX-1.15),z:[3.4,-2.2,2.2][c.i],y:0,vx:0,vz:0,yaw:d>0?-PI/2:PI/2,pitch:0,crouch:0,kneel:0,prone:0,slide:0,air:0,lean:0,dive:0,vault:0,recover:0,out:false,outT:0,ready:.2,rel:0,mag:LOAD,dartsLeft:POINT.darts,pump:0,path:null,mode:'go',tm:0,seen:null,shots:0,spot:null,cy:0,think:chance()*NetShared.BOTS.firstThink,adv:rr(...NetShared.BOTS.advance.first),leanT:0,st:'stand',react:0,duck:0,climb:null,vy:0,alarm:false,holdsRun:false,last:null,wantYaw:null,wantPitch:null});c.ghost(false)}
  const y=this.you;Object.assign(me,{x:y.x,z:y.z,y:0,vx:0,vz:0,yaw:y.yaw,pitch:0});stance.reset();this.you.ghost(!demo);this.spec=null;this.wasOut=false;this.downT=0;tip('');gun.refill(POINT.darts);$('#out').style.opacity=0;big('');this.lastN=6;hud()},
 key(k){if(this.phase==='scene'||this.you.climb!=null)return;
  if(this.you.out){if(bound('jump',k)||bound('fire',k))this.nextSpec();return}
  if(bound('jump',k))stance.jump();else if(bound('fire',k))gun.press();else if(bound('reload',k)&&(!net||this.phase==='live'))gun.reload();else if(bound('crouch',k))stance.crouch();else if(bound('kneel',k))stance.set(stance.st==='kneel'?'stand':'kneel');else if(bound('prone',k)){const diving=sprintWanted()&&stance.st!=='prone';if(diving&&!net)stance.diveStart();else stance.set(diving?'prone':stance.st==='prone'?'crouch':'prone')}else if(bound('gun1',k))gun.swap(0);else if(bound('gun2',k))gun.swap(1);else if(bound('gun3',k))gun.swap(2)},
 alive(t){let n=0;for(const c of this.chars)if(c.team===t&&!c.out)n++;return n},
 // Online the pose comes from the room, not from the page deciding to start a climb.
 climb(c){if(net||this.phase!=='live'||!canClimb(this.chars,c))return false;const f=ladderFoot(c.team);Object.assign(c,{climb:0,x:f.x,z:f.z,yaw:f.yaw,y:0,vx:0,vz:0,crouch:0,kneel:0,prone:0,slide:0,air:0,lean:0,dive:0,vault:0,recover:0,path:null});
  if(c===this.you){stance.reset();Object.assign(me,{x:f.x,z:f.z,vx:0,vz:0,yaw:f.yaw,pitch:-.62});gun.q=0;this.eye=null}feed(`${c===this.you?'You are':c.name+' is'} climbing the ${TEAM[1-c.team].name.split(' ')[1]} bell`,c.team);audio?.ui(660,.18,.2);return true},
 // off the ladder: from the height they reached, they fall
 drop(c){const h=c.climb==null?c.y:climbRise(c.climb);c.climb=null;c.vy=0;if(c===this.you){stance.hop=h;stance.vy=0;stance.air=h>0}c.y=h},
 climbs(dt){for(const c of this.chars){if(c.climb==null){if(c!==this.you&&c.y>0){c.vy-=AIR.g*dt;c.y=max(0,c.y+c.vy*dt)}continue}
   const was=c.climb;
   if(this.phase==='won'||this.phase==='over'){c.climb+=dt;continue}
   if(this.phase==='scene'&&this.t>POINT.scene-.4)continue;  // the cut scene shows the foot of the ladder first
   const holding=this.phase==='scene'||c!==this.you||held('climb'),h=climbRise(was);
   if(climbStep(c,holding,dt)){this.win(c.team,`${c.name} rang the bell`)}
   else if(c.climb==null){c.climb=was;this.drop(c);if(c!==this.you)brain.go(c,c.spot)}
   else if(floor(was/STEP+.4)!==floor(c.climb/STEP+.4)&&h<RUNG*2.9)audio?.thup('wood',c.J[11],.7)}},
 // the winners of the field did not ring in time: the game shows one of them doing it
 cutscene(team){const c=climberOf(this.chars,team)??(this.you.team===team&&!this.you.out?this.you:this.chars.find(c=>c.team===team&&!c.out));
  if(c.climb==null){const f=ladderFoot(team);Object.assign(c,{x:f.x,z:f.z});this.climb(c)}
  c.climb=0;this.phase='scene';this.t=POINT.scene;this.cleared=null;this.filmed=true;this.filmDir=attacking(team);this.you.ghost(false);tip('');big(`${TEAM[team].name.split(' ')[1]} ring it in`,'Time to ring ran out',true);clearTimeout(big.t);big.t=setTimeout(()=>big(''),1400);audio?.horn(.7)},
 hitChar(c,d){if(c.out||this.phase!=='live')return;if(c===this.you)replay.tagged(d);this.putOut(c);this.tell(c,d)},
 putOut(c){if(c.climb!=null)this.drop(c);c.out=true;if(c.vault>0)pushOut(c,.32,0);c.dive=c.vault=c.recover=0;c.mode='off';c.offT=0;
  if(!net&&c!==this.you)c.path=null},
 tell(c,d){const by=d.by,dist=hypot(d.from.x-c.x,d.from.z-c.z);
  if(this.practice&&(c===this.you||by===this.you))this.practice[PracticeDistance.band(dist)]+=c===this.you?1:-1;
  feed(`${by.name} tagged ${c.name} from ${dist.toFixed(0)} m`,by.team);if(by===this.you){hitMark();audio?.ui(1320,.09,.28);audio?.ui(1760,.14,.22);this.tags=(this.tags||0)+1}
  if(c===this.you){big('You are out',`${by.name} got you from ${dist.toFixed(0)} m`);$('#out').style.opacity=1;this.downT=1.7;gun.lower=1;gun.q=0}hud()},
 go(){this.phase='live';big('Go','');audio?.horn(.7);clearTimeout(big.t);big.t=setTimeout(()=>big(''),700)},
 openBots(){const bots=this.chars.filter(c=>c!==this.you);
  // Old recordings have no opening history and keep their original routes and dice.
  if(!this.openingHistory){for(const c of bots)brain.open(c);return}
  this.openingUntil=this.clock-NetShared.BOTS.opening.routeSeconds;
  this.openings??=this.openingHistory.map((past,side)=>bots.some(c=>c.team===side)?NetShared.pickOpening(past,chance):null);
  for(const [side,opening] of this.openings.entries()){
    const team=bots.filter(c=>c.team===side);if(!team.length)continue;
    if(opening)brain.openSide(team,opening);else for(const c of team)brain.open(c);
  }},
 finishOpening(){this.openingUntil=null;
  for(const side of [0,1])brain.finishOpening(this.chars.filter(c=>c!==this.you&&c.team===side))},
 win(t,why){if(this.phase!=='live'&&this.phase!=='scene')return;this.cleared=null;
  for(const c of this.chars)if(c.climb!=null&&c.climb<CLIMB-1e-9)this.drop(c);  // the point is over, so a half-done climb rings nothing
  if(t!==null)this.score[t]++;
  if(this.openings)this.openingHistory=this.openingHistory.map((past,side)=>{
    const opening=this.openings[side];return opening?[...past,{plan:opening.plan,won:t===side}].slice(-NetShared.BOTS.opening.memory):past});
  this.pointBanner(t,why,this.chars.some(c=>c.climb!=null));
  if(this.phase==='over'){if(this.practice)PracticeDistance.finish(this.practice);this.practice=null}
  this.t=this.phase==='over'?POINT.over:POINT.won;hud()},
 pointBanner(t,why,low=false){const final=t!==null&&this.score[t]>=POINT.points;this.phase=final?'over':'won';clearTimeout(big.t);audio?.horn(1.1);
  if(t===null)big('No point',why);else{audio?.chord(t===this.you.team);big(final?`${TEAM[t].name} take the match`:`Point to the ${TEAM[t].name.split(' ')[1]}`,final?`${this.score[0]} to ${this.score[1]}`:why,low)}if(final)tip('')},
 // Once a side has nobody left, cycle through the opponents instead of keeping the last teammate in view.
 nextSpec(){const up=this.chars.filter(c=>!c.out),mates=up.filter(c=>c.team===this.you.team),L=mates.length?mates:up;
  this.spec=L.length?L[(L.indexOf(this.spec)+1)%L.length]:null;this.view.fresh=true},
 tick(dt){this.t-=dt;if(this.phase==='count'){const n=floor(this.t);if(n!==this.lastN){this.lastN=n;if(n>0){big(String(n),'Off the break in');audio?.ui(520,.1,.25)}}if(this.t<=1){this.go();this.openBots()}}
  else if(this.phase==='live'){this.clock-=dt;
    if(this.openingUntil!=null&&this.clock<=this.openingUntil)this.finishOpening();
    if(this.clock<=0){this.clock=0;const a=this.alive(0),b=this.alive(1);this.win(a===b?null:a>b?0:1,a===b?'Time: both sides level':'Time: more players left standing')}}
  else if(this.phase==='won'&&this.t<=0){this.round++;this.newPoint()}
  else if(this.phase==='over'&&this.t<=0){this.t=1e9;menu.result();return}
  if(!this.on)return;
  if(this.phase==='live'&&this.you.climb==null&&held('climb')&&!stance.air)this.climb(this.you);
  this.climbs(dt);
  if(!this.filmed)player(dt);
  for(const c of this.chars)if(c!==this.you){if(c.out)walkOff(c,dt);else if(c.climb==null&&this.phase!=='scene')brain.tick(c,dt)}
  separate(this.chars,this.you);stepDarts(dt);
  // counted after every dart of the frame has landed, so two last players tagging each other is a draw
  if(this.phase==='live'){const a=this.alive(0),b=this.alive(1);if(!a&&!b)this.win(null,'Both sides went out together');
   // a cleared field still has to ring, against a countdown
   else if((!a||!b)&&!this.cleared){this.cleared={team:a?0:1,t:RING_TIME};big('Field cleared',`${RING_TIME} seconds to ring the bell`);clearTimeout(big.t);big.t=setTimeout(()=>big(''),2200);audio?.horn(.7)}
   else if(this.cleared&&(this.cleared.t-=dt)<=0)this.cutscene(this.cleared.team)}},
 // what the player is told about the bell
 bellTip(){const y=this.you;if(this.phase!=='live')return'';if(y.climb!=null)return`Keep holding ${bindLabel('climb')}. Step ${min(3,floor(y.climb/STEP)+1)} of 3`;
  const left=this.cleared?Math.ceil(this.cleared.t):0;if((!net||!stance.air)&&canClimb(this.chars,y))return left?`Hold ${bindLabel('climb')} to climb  ${left} s`:`Hold ${bindLabel('climb')} to climb to the bell`;
  if(left)return this.cleared.team===y.team?`Ring the ${TEAM[1-y.team].name.split(' ')[1]} bell  ${left} s`:`Your side is out  ${left} s`;return climberOf(this.chars,1-y.team)?'An opponent is climbing your bell':''}};
function separate(L,you){for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(a.out||b.out||a.climb!=null||b.climb!=null)continue;const dx=b.x-a.x,dz=b.z-a.z,d=hypot(dx,dz);if(d<.6&&d>.001){const k=(.6-d)/d*.5;if(a!==you)NetShared.walkAlong(a,-dx*k,-dz*k,ARENA);if(b!==you)NetShared.walkAlong(b,dx*k,dz*k,ARENA)}}}
function step2(c,dt){NetShared.walkAlong(c,c.vx*dt,c.vz*dt,ARENA)}
function walkOff(c,dt){c.offT+=dt;c.outT=damp(c.outT,c.offT<9?1:0,5,dt);c.ready=damp(c.ready,0,5,dt);c.crouch=damp(c.crouch,0,5,dt);c.kneel=damp(c.kneel,0,6,dt);c.slide=damp(c.slide,0,8,dt);c.air=damp(c.air,0,8,dt);c.prone=damp(c.prone,0,4,dt);c.lean=damp(c.lean,0,6,dt);const tz=(c.z>=0?1:-1)*(FZ+1.25),tx=-attacking(c.team)*(9+c.i*1.5);if(!c.path){const e={x:clamp(c.x-attacking(c.team)*2,-FX+1,FX-1),z:Math.sign(tz)*(FZ-.4)};c.path=[...findPath(c,e),{x:e.x,z:tz},{x:tx,z:tz}]}
  if(c.offT<.7){c.vx*=.9;c.vz*=.9;return}const g=c.path[0];if(!g){c.vx=c.vz=0;c.yaw+=angDiff(c.yaw,tz>0?0:PI)*min(1,dt*3);c.outT=damp(c.outT,0,5,dt);return}const dx=g.x-c.x,dz=g.z-c.z,d=hypot(dx,dz);if(d<.3){c.path.shift();return}c.vx=damp(c.vx,dx/d*2,6,dt);c.vz=damp(c.vz,dz/d*2,6,dt);c.yaw+=angDiff(c.yaw,atan2(-dx,-dz))*min(1,dt*6);step2(c,dt)}
