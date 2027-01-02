'use strict';
const {findPath,free:botCellFree}=NetShared.offlineBotPaths(FX,FZ,bunkers,p=>pushOut(p,.2,0));
// half the east-west and north-south reach of what blocks a walker at a piece
const footprint=b=>{let x=0,z=0;for(const s of b.solids){const c=abs(s.c??1),n=abs(s.s??0);x=max(x,abs(s.x-b.x)+(s.r??c*s.hx+n*s.hz));z=max(z,abs(s.z-b.z)+(s.r??n*s.hx+c*s.hz))}return[x,z]};
// one list per way of attacking: toward +x first, then toward -x
const COVER=[1,-1].map(d=>{const depth=x=>(x*d+FX)/(2*FX);return bunkers.filter(b=>b.type!=='bamboo'&&b.type!=='log'&&b.type!=='bell').flatMap(b=>{if(b.type==='dragon')return[-10,-7.5,-3,3,7.5,10].map(x=>({b,x,z:b.z+dragonZ(x)-1,depth:depth(x),st:'prone',up:true}));
  const[x,z]=footprint(b);return[{b,x:b.x-d*(x+.45),z:b.z,depth:depth(b.x),st:b.cls==='tall'?'stand':'crouch',side:(z+.28)/.82}]}).filter(s=>abs(s.x)<FX&&abs(s.z)<FZ&&botCellFree(s))});

const B=NetShared.BOTS;
const {brain:botChoices}=NetShared.botBrain({
  cover:COVER,dir:attacking,findPath,plan:MAP.plan,fieldZ:FZ,
  northFlankWidth:B.opening.northFlank.fields.includes(MAP.id)?B.opening.northFlank.width:undefined,
  middle:B.opening.fieldMiddle[MAP.id],
  bell:B.opening.fieldBell[MAP.id],
  flankWidth:B.opening.fieldFlankWidth[MAP.id],
  random:()=>chance(),range:(a,b)=>rr(a,b),
  clear:segClear,blocked:p=>bunkerHit(p.x,p.y,p.z),
  head:c=>c.hd,body:c=>c.J[1],eye:c=>c.eye,muzzle:c=>c.muz,
  ladder:team=>ladderFoot(team),atLadder,climb:c=>game.climb(c),
  shot(c,yaw,pitch,v0){fireDart(c.muz,_a.set(-sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch)),v0,c.team,c);c.kick=1;hearShot(0,c.muz)},
  reload:c=>audio?.mag(0,c.grip,.6),
});
const botWorld={get players(){return game.chars},isHuman:c=>c===game.you,
  get clock(){return game.clock},get cleared(){return game.cleared},get darts(){return darts},
  skill:c=>B.levels[c.team===0?B.mates:settings.skill]};
const brain={
  openSide:(bots,opening)=>botChoices.openSide(bots,opening),finishOpening:bots=>botChoices.finishOpening(bots),
  open:c=>botChoices.open(c),go:(c,s)=>botChoices.go(c,s),ring:c=>botChoices.ring(c),
  see:c=>botChoices.see(c,botWorld.players),shoot:(c,e,sk)=>botChoices.shoot(c,e,sk),
  tick(c,dt){
    if(game.phase!=='live'){botChoices.elapse(c,dt);if(c.vault>0){c.vault=0;pushOut(c,.32,0)}c.vx=damp(c.vx,0,8,dt);c.vz=damp(c.vz,0,8,dt);step2(c,dt);c.ready=damp(c.ready,game.phase==='count'?.25:.1,4,dt);if(game.phase==='count')c.crouch=damp(c.crouch,.35,4,dt);return}
    let {mx,mz,sp,wy,wp,cr,pr,ln,rd,climb}=botChoices.tick(c,dt,botWorld);
    if(climb)return;
  c.recover=NetShared.runDown(c.recover??0,dt);
  const trick=NetShared.botTrick(c,dt,sp,chance,()=>{
    const direct=vaultAhead(c.x,c.z,mx,mz);if(direct)return{x:mx,z:mz,dist:direct.dist};
    for(const b of bunkers){if(b.h<.4||b.h>VAULTMAX||hypot(b.x-c.x,b.z-c.z)>2.2)continue;const x=b.x-c.x,z=b.z-c.z,over=vaultAhead(c.x,c.z,x,z);if(over)return{x,z,dist:over.dist}}
    return null;
  });
  if(trick?.dive){c.dive=DIVETIME;pr=1;rd=0;const l=hypot(mx,mz)||1;c.vx=mx/l*(DIVE/DIVETIME);c.vz=mz/l*(DIVE/DIVETIME)}
  else if(trick){mx=trick.x;mz=trick.z;c.vault=VAULT;rd=0;cr=1;const l=hypot(mx,mz)||1,speed=trick.dist/VAULT;c.vx=mx/l*speed;c.vz=mz/l*speed}
  const diving=c.dive>0,vaulting=c.vault>0;
  if(diving){c.dive=NetShared.runDown(c.dive,dt);pr=1;rd=0;c.y=4*DIVEHOP*(1-c.dive/DIVETIME)*(c.dive/DIVETIME)}
  else if(vaulting){c.vault=NetShared.runDown(c.vault,dt);rd=0;cr=1;c.y=sin(PI*(1-c.vault/VAULT))*(VAULTMAX+VAULTCLEAR)}
  else{if(c.recover>0){pr=1;rd=0}c.y=0}
  if(diving||vaulting){if(diving)step2(c,dt);else{c.x+=c.vx*dt;c.z+=c.vz*dt;if(c.vault<=0)pushOut(c,.32,0)}if(c.dive<=0&&c.vault<=0){c.y=0;if(diving)c.recover=RECOVER}}
  else{c.vx=damp(c.vx,mx*sp,B.accel,dt);c.vz=damp(c.vz,mz*sp,B.accel,dt);step2(c,dt)}
  c.yaw=wy;c.pitch=wp;c.crouch=diving||c.recover>0?1:damp(c.crouch,cr,8,dt);c.kneel=damp(c.kneel,cr>.7&&!pr&&sp<.4?1:0,6,dt);c.prone=diving||c.recover>0?1:damp(c.prone,pr,7,dt);c.lean=damp(c.lean,ln,8,dt);c.ready=damp(c.ready,rd,9,dt)}
};
