'use strict';
/* ================= online match ================= */
/* Off unless the address names a room: #room=wss://… with its ticket. The server owns every place and the phase, and nothing decorative is sent.
   It also decides every tag: a dart drawn here passes through players, and one is out when the room says so.
   The netcode is backend/shared, which the page imports through backend/shared/browser.ts.
   With #debug, lag=, jitter= and hold= (milliseconds) make the connection worse, and a line shows how it is doing */
let net=null;
const {PHASE,POINT_REASON:REASON,NO_TEAM}=NetShared;
const online={seats:Array(6).fill(null),told:new Set(),used:'',round:0,frozen:0,at:{x:0,z:0,yaw:0,pitch:0,stance:0,hop:0,slide:0,lean:0,dive:0,vault:0,recover:0},say:{forward:0,right:0,yaw:0,pitch:0,buttons:0},readout:null,
 // a ticket opens one connection, so a lost one is not dialled again
 join(){const room=/[#&]room=(wss?:[^&]+)/.exec(location.hash)?.[1];if(!room||room===this.used)return;
  // the field is built once, so a room on another one, named after the page loaded, needs the page built again; its ticket is still unused
  if((NetShared.ticketMap(room)??MAP.id)!==MAP.id){location.reload();return}
  this.used=room;this.round=0;
  let line;try{line=NetShared.webSocketTransport(room)}catch{feed('The online match address is not valid',0);return}
  if(DEBUG){const ms=k=>+(new RegExp(`[#&]${k}=(\\d+)`).exec(location.hash)?.[1]??0),f={lagMs:ms('lag'),jitterMs:ms('jitter'),holdMs:ms('hold')};if(f.lagMs||f.jitterMs||f.holdMs)line=NetShared.faultyTransport(line,f)}
  for(const c of game.chars)if(c!==game.you){c.out=true;c.show(false)}big('','Joining the match');
  const n=net=new NetShared.RoomClient(line,'match');n.onNextPoint=()=>big('','Waiting for the next point');n.onReady=()=>{if(n.slot>5||n.team>1||NetShared.MAPS[n.map].id!==MAP.id)return n.close();gun.line=n;const i=gun.swapT>0?gun.next:gun.id;if(i)n.swap(i)};n.onRoster=()=>this.seat();n.onFired=m=>this.fired(m);n.onHit=m=>this.hit(m);n.onPhase=(p,ms,m)=>this.phase(p,ms,m);n.onClose=()=>this.leave();
  if(DEBUG){const e=this.readout=document.createElement('div');e.id='netstat';e.className='glass';document.body.append(e);e.timer=setInterval(()=>this.report(),200)}},
 report(){const p=net?.predictor;if(!p)return;this.readout.textContent=`Ping ${net.rttMs} ms · correction ${p.lastCorrection.toFixed(3)} m, largest ${p.largestCorrection.toFixed(3)} m · without fresh data ${(net.staleMs/1000).toFixed(2)} s`},
 clear(){const n=net;net=gun.line=null;this.told.clear();this.frozen=0;$('#stall').hidden=true;if(this.readout){clearInterval(this.readout.timer);this.readout.remove();this.readout=null}this.seats.fill(null);return n},
 close(){this.clear()?.close()},
 leave(){if(!net)return;this.clear();game.you=game.chars[0];game.you.wear(settings.vest);game.score=[0,0];for(const c of game.chars){c.name=ROSTER[c.team][c.i][0];c.show(true)}game.newPoint();feed('The online match closed. Playing offline',0)},
 seat(){for(let slot=0;slot<6;slot++){const p=net.roster.get(slot),S=this.seats,was=S[slot],name=slot===net.slot?'You':p?.bot?`${p.name} (bot)`:p?.name||'A player';if(was)was.name=name;if(was&&was.team===p?.team)continue;if(was){was.out=true;was.show(false);S[slot]=null}if(!p)continue;
   const c=game.chars.find(c=>c.team===p.team&&!S.includes(c));if(!c)continue;S[slot]=c;c.name=name;const mine=slot===net.slot;
   if(mine&&c!==game.you){game.you.out=true;game.you.show(false);game.you.ghost(false);game.you.wear(ROSTER[game.you.team][game.you.i][2]);game.you=c;c.wear(settings.vest)}
   c.out=false;c.path=null;c.outT=c.vy=0;c.crouch=c.kneel=c.prone=c.slide=c.air=c.lean=0;c.ghost(mine);c.show(true);if(mine)me.yaw=-TEAM[c.team].dir*PI/2}},
 phase(p,ms,m){if(!m)return;const old=game.phase,cleared=game.cleared;game.t=ms/1000;clearTimeout(big.t);
  if(p===PHASE.countdown&&m.round!==this.round){this.round=m.round;this.told.clear();if(gun.swapT>0)gun.id=gun.next;game.newPoint();game.t=ms/1000;game.lastN=-1;
   for(const c of game.chars){const seated=this.seats.includes(c);c.out=!seated;c.show(seated)}game.view.fresh=true}
  game.score=m.score;game.cleared=m.clearedTeam===NO_TEAM?null:{team:m.clearedTeam,t:m.clearedMs/1000};
  if(p===PHASE.waiting){game.phase='waiting';big('','Waiting for players')}
  else if(p===PHASE.countdown){game.phase='count';game.clock=POINT.seconds;big(String(Math.ceil(game.t)),'Off the break in')}
  else if(p===PHASE.live){game.clock=ms/1000;if(old!=='live')game.go();if(game.cleared&&!cleared){big('Field cleared',`${RING_TIME} seconds to ring the bell`);big.t=setTimeout(()=>big(''),2200);audio?.horn(.7)}else if(!game.cleared&&cleared)big('')}
  else if(p===PHASE.ring){game.phase='scene';game.filmed=true;game.filmDir=TEAM[m.pointTeam].dir;big(`${TEAM[m.pointTeam].name.split(' ')[1]} ring it in`,'Time to ring ran out',true);big.t=setTimeout(()=>big(''),1400)}
  else if(p===PHASE.roundEnd){const name=this.seats[m.ringer]?.name??'A player',why={
   [REASON.bell]:`${name} rang the bell`,[REASON.automatic]:'The bell rang after the field was cleared',[REASON.time]:'Time: more players left standing',[REASON.level]:'Time: both sides level',
   [REASON.allOut]:'Both sides went out together',[REASON.bothBells]:'Both bells rang together'}[m.reason];
   if(m.reason===REASON.automatic){game.filmed=true;game.filmDir=TEAM[m.pointTeam].dir}
   game.pointBanner(m.pointTeam===NO_TEAM?null:m.pointTeam,why,m.reason===REASON.bell||m.reason===REASON.automatic)}
  else if(p===PHASE.matchEnd){this.close();menu.result(true)}hud()},
 // someone else's shot. Your own was drawn and heard as you made it
 fired(m){const c=this.seats[m.slot];if(!c||m.slot===net.slot||!app.active)return;const v=NetShared.launch(m.blaster,m.yaw,m.pitch),s=hypot(v.x,v.y,v.z),p=new V3(m.x,m.y,m.z);fireDart(p,_a.set(v.x/s,v.y/s,v.z/s),s,c.team,c,0);c.kick=1;hearShot(m.blaster,p)},
 // the room repeats this to whoever joins or comes back, so only the first one in a running match is news
 hit(m){const c=this.seats[m.slot],by=this.seats[m.by],news=net.phase===PHASE.live&&!this.told.has(m.slot);this.told.add(m.slot);if(!c||c.out)return;game.putOut(c);c.vy=0;if(news&&by){stickTagged(c,by,new V3(m.x,m.y,m.z));game.tell(c,{by,from:{x:by.x,z:by.z}})}},
 // An out player still gets snapshots and pings, but their input does not move them.
 rest(dt){Object.assign(this.say,{forward:0,right:0,buttons:0});net.frame(dt,this.say);if(net)stance.hop=net.draw.hop},
 // your own step: the prediction moves you, the server corrects it. Aiming slows you by asking for less, which the server grants
 move(dt,f,r,sprint,can){const c=this.say,run=sprintWanted();const k=can?gun.ads>.5&&!run&&stance.st==='stand'?127*NetShared.MOVE.aim/NetShared.MOVE.walk:127:0;c.forward=f*k;c.right=r*k;c.yaw=me.yaw;c.pitch=me.pitch;c.buttons=(run?1:0)|(stance.st==='crouch'?2:0)|(stance.st==='prone'?4:0)|(stance.st==='kneel'?8:0)|(can&&held('jump')?16:0)|(held('leanLeft')?32:0)|(held('leanRight')?64:0)|(can&&held('climb')?NetShared.BUTTON.climb:0);const seq=net?.predictor?.seq,was=net?.predictor?.state,wasHop=was?.hop??0,wasVy=was?.vy??0,wasSlide=was?.slide??0,wasDive=was?.dive??0,wasVault=was?.vault??0;net.frame(dt,c);
  const s=net?.predictor?.state;if(s){me.x=net.draw.x;me.z=net.draw.z;me.vx=s.vx;me.vz=s.vz;stance.hop=net.draw.hop;if(net.predictor.seq!==seq){stance.st=s.stance===1?'crouch':s.stance===2?'prone':s.stance===3?'kneel':'stand';stance.vy=s.vy;stance.slide=s.slide;stance.lean=s.lean;stance.dive=s.dive;stance.vault=s.vault;stance.recover=s.recover;stance.air=s.hop>0||s.vy>0||s.dive>0||s.vault>0;if(wasSlide<=0&&stance.slide>0)audio?.foot('grass',2.2);if(wasDive<=0&&s.dive>0)audio?.foot('grass',2.4);if(wasVault<=0&&s.vault>0)audio?.foot('grass',1.4);if(wasHop>0&&s.hop<=0){stance.land=min(1,-wasVy/JUMP);audio?.foot('grass',1.7)}}}},
 climb(c,p){const was=c.climb,seconds=p?.climb;
  if(seconds===undefined||c.out){c.climb=null;return}
  const m=net.round,rung=net.phase===PHASE.roundEnd&&this.seats[m?.ringer]===c,final=max(...game.score)>=POINT.points;
  c.climb=rung?max(seconds,CLIMB)+(final?POINT.over:POINT.won)-max(0,game.t):seconds;
  Object.assign(c,{x:p.x,z:p.z,y:0,yaw:p.yaw,vx:0,vz:0});
  if(c===game.you&&was==null){stance.reset();Object.assign(me,{x:p.x,z:p.z,yaw:p.yaw,pitch:-.62});gun.q=0;game.eye=null}
  if(was!=null&&floor(was/STEP+.4)!==floor(c.climb/STEP+.4)&&c.climb<3*STEP)audio?.thup('wood',c.J[11],.7)},
 tick(dt){if(net.slot<0)return;game.t=max(0,game.t-dt);if(net.phase===PHASE.countdown){const n=Math.ceil(game.t);if(n>0&&n!==game.lastN){game.lastN=n;big(String(n),'Off the break in');audio?.ui(520,.1,.25)}}
  if(net.phase===PHASE.live){game.clock=game.t;if(game.cleared)game.cleared.t=max(0,game.cleared.t-dt)}
  // half a second, so a late message or two shows nothing
  this.frozen=net.stalled?this.frozen+dt:0;$('#stall').hidden=this.frozen<.5;
  this.climb(game.you,net.latest.get(net.slot));if(game.you.climb!=null){Object.assign(this.say,{forward:0,right:0,yaw:me.yaw,pitch:me.pitch,buttons:held('climb')?NetShared.BUTTON.climb:0});net.frame(dt,this.say)}
  player(dt);const o=this.at;for(let i=0;i<6&&net;i++){const c=this.seats[i];if(!c||i===net.slot)continue;if(c.out){c.vy-=AIR.g*dt;c.y=max(0,c.y+c.vy*dt);walkOff(c,dt);c.pose(dt);continue}if(net.remote(i,o))this.follow(c,o,dt)}},
 // another player's soldier, posed from what the room says of them. tools/bake-soldier-shape.mjs reads the server's hit shape through this
 follow(c,o,dt){this.climb(c,o);if(c.climb!=null){c.pose(dt);return}const dx=o.x-c.x,dz=o.z-c.z,k=dx*dx+dz*dz<1?1/max(dt,1e-3):0;
   c.vx=damp(c.vx,dx*k,14,dt);c.vz=damp(c.vz,dz*k,14,dt);c.x=o.x;c.z=o.z;c.y=o.hop;c.yaw=o.yaw;c.pitch=o.pitch;c.lean=o.lean;c.dive=o.dive;c.vault=o.vault;c.recover=o.recover;c.crouch=o.dive>0||o.recover>0?1:damp(c.crouch,o.stance===1||o.stance===3||o.vault>0?1:0,10,dt);c.kneel=damp(c.kneel,o.stance===3&&hypot(c.vx,c.vz)<=NetShared.KNEE_DOWN?1:0,9,dt);c.prone=o.dive>0||o.recover>0?1:damp(c.prone,o.stance===2?1:0,9,dt);c.slide=damp(c.slide,o.slide>0?1:0,14,dt);c.air=damp(c.air,o.vault>0||o.dive>0?0:o.hop>0?1:0,12,dt);c.ready=damp(c.ready,o.vault>0||o.dive>0||o.recover>0?0:hypot(c.vx,c.vz)>NetShared.CARRY_FROM?0:1,8,dt);c.pose(dt)}};
