'use strict';
/* ================= paths and cover for the bots ================= */
// corners are rounded as pushOut rounds them; a squared margin reaches further and closes lanes a walker can use
const NC=.6,NW=Math.ceil(FX*2/NC),NHh=Math.ceil(FZ*2/NC),blocked=new Uint8Array(NW*NHh);
for(let j=0;j<NHh;j++)for(let i=0;i<NW;i++){const p={x:-FX+(i+.5)*NC,z:-FZ+(j+.5)*NC},q={...p};for(const b of bunkers)for(const s of b.solids){const dx=p.x-s.x,dz=p.z-s.z;if(s.r!==undefined?hypot(dx,dz)<s.r+.4:hypot(max(abs(dx*s.c-dz*s.s)-s.hx,0),max(abs(dx*s.s+dz*s.c)-s.hz,0))<.4)blocked[j*NW+i]=1}void q}
const cellOf=(x,z)=>[clamp(floor((x+FX)/NC),0,NW-1),clamp(floor((z+FZ)/NC),0,NHh-1)];
// A point beside a piece sits in a blocked cell, and the nearest free cell can lie across a thin piece, which a walker
// would push against for good; only a cell in a straight line clear of solids will do.
function clearTo(a,x,z){const n=Math.ceil(hypot(x-a.x,z-a.z)/.1);for(let k=1;k<=n;k++)if(pushOut({x:mix(a.x,x,k/n),z:mix(a.z,z,k/n)},.2,0))return false;return true}
function freeCell(p){const[i,j]=cellOf(p.x,p.z);if(!blocked[j*NW+i])return[i,j];let best=[i,j],bd=1e9;for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++){const x=i+a,y=j+b;if(x<0||y<0||x>=NW||y>=NHh||blocked[y*NW+x])continue;const X=-FX+(x+.5)*NC,Z=-FZ+(y+.5)*NC,d=hypot(X-p.x,Z-p.z);if(d<bd&&clearTo(p,X,Z)){bd=d;best=[x,y]}}return best}
function walkable(a,b){const l=hypot(b.x-a.x,b.z-a.z),n=Math.ceil(l/.25);for(let k=1;k<n;k++){const t=k/n,[i,j]=cellOf(mix(a.x,b.x,t),mix(a.z,b.z,t));if(blocked[j*NW+i])return false}return true}
const pathG=new Float32Array(NW*NHh),pathFrom=new Int32Array(NW*NHh);
function findPath(a,b){if(walkable(a,b))return[b];const[s0,s1]=freeCell(a),[e0,e1]=freeCell(b),S=s1*NW+s0,E=e1*NW+e0,g=pathG.fill(1e9),from=pathFrom.fill(-1),heap=[[0,S]];g[S]=0;
  const push=q=>{heap.push(q);let i=heap.length-1;while(i){const p=i-1>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}},pop=()=>{const t=heap[0],l=heap.pop();if(heap.length){heap[0]=l;let i=0;for(;;){let m=i,a=2*i+1;if(a<heap.length&&heap[a][0]<heap[m][0])m=a;if(a+1<heap.length&&heap[a+1][0]<heap[m][0])m=a+1;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m}}return t};
  while(heap.length){const[,k]=pop();if(k===E)break;const x=k%NW,y=k/NW|0;for(let q=0;q<8;q++){const dx=[1,-1,0,0,1,1,-1,-1][q],dy=[0,0,1,-1,1,-1,1,-1][q],X=x+dx,Y=y+dy;if(X<0||Y<0||X>=NW||Y>=NHh||blocked[Y*NW+X]||(q>3&&(blocked[y*NW+X]||blocked[Y*NW+x])))continue;const n=Y*NW+X,c=g[k]+(q>3?1.414:1);if(c<g[n]){g[n]=c;from[n]=k;push([c+hypot(X-e0,Y-e1),n])}}}
  if(from[E]<0)return[b];const P=[b];for(let k=from[E];k!==S&&k>=0;k=from[k])P.unshift({x:-FX+(k%NW+.5)*NC,z:-FZ+((k/NW|0)+.5)*NC});const[i0,j0]=cellOf(a.x,a.z);if(blocked[j0*NW+i0])P.unshift({x:-FX+(s0+.5)*NC,z:-FZ+(s1+.5)*NC});const o=[];let c=a;for(let i=0;i<P.length;){let j=P.length-1;while(j>i&&!walkable(c,P[j]))j--;o.push(P[j]);c=P[j];i=j+1}return o}
// half the east-west and north-south reach of what blocks a walker at a piece
const footprint=b=>{let x=0,z=0;for(const s of b.solids){const c=abs(s.c??1),n=abs(s.s??0);x=max(x,abs(s.x-b.x)+(s.r??c*s.hx+n*s.hz));z=max(z,abs(s.z-b.z)+(s.r??n*s.hx+c*s.hz))}return[x,z]};
const COVER=[0,1].map(t=>{const d=TEAM[t].dir,depth=x=>(x*d+FX)/(2*FX);return bunkers.filter(b=>b.type!=='bamboo'&&b.type!=='log'&&b.type!=='bell').flatMap(b=>{if(b.type==='dragon')return[-10,-7.5,-3,3,7.5,10].map(x=>({b,x,z:b.z+dragonZ(x)-1,depth:depth(x),st:'prone',up:true}));
  const[x,z]=footprint(b);return[{b,x:b.x-d*(x+.45),z:b.z,depth:depth(b.x),st:b.cls==='tall'?'stand':'crouch',side:(z+.28)/.82}]}).filter(s=>abs(s.x)<FX&&abs(s.z)<FZ&&!blocked[cellOf(s.x,s.z)[1]*NW+cellOf(s.x,s.z)[0]])});

const SK=[{err:.05,react:.75,dodge:.12,agg:.55},{err:.03,react:.45,dodge:.34,agg:1},{err:.017,react:.25,dodge:.62,agg:1.35}];

/* bots: run to cover, wait, lean out, shoot with a real firing solution, duck from darts they see */
const brain={
 open(c){const[a,z]=MAP.plan[c.i],x=-TEAM[c.team].dir*a,far=s=>hypot(s.x-x,s.z-z);this.go(c,COVER[c.team].reduce((m,s)=>far(s)<far(m)?s:m))},
 go(c,s){if(!s)return;c.spot=s;c.path=findPath(c,s);c.mode='go';c.tm=0},
 taken:(s,c)=>game.chars.some(o=>o!==c&&!o.out&&(o===game.you?hypot(o.x-s.x,o.z-s.z)<1.3:o.spot===s)),
 ringing:c=>game.chars.some(o=>o!==c&&o!==game.you&&o.team===c.team&&!o.out&&(o.mode==='ring'||o.climb!=null)),
 ring(c){c.mode='ring';c.path=findPath(c,ladderFoot(c.team))},
 advance(c){const d=TEAM[c.team].dir,L=COVER[c.team].filter(s=>s.depth>c.spot.depth+.03&&s.depth<c.spot.depth+.3&&abs(s.z-c.z)<9&&!this.taken(s,c));if(L.length)this.go(c,L.sort((a,b)=>hypot(a.x-c.x,a.z-c.z)-hypot(b.x-c.x,b.z-c.z))[floor(Math.random()*min(2,L.length))]);void d},
 see(c){let best=null,bd=1e9;for(const e of game.chars){if(e.team===c.team||e.out)continue;const d=hypot(e.x-c.x,e.z-c.z),f=abs(angDiff(c.yaw,atan2(-(e.x-c.x),-(e.z-c.z))));if(f>1.25&&d>5&&e.climb==null)continue;const pr=e.climb!=null?.25:1;  // a climber is loud, and the one to stop
   if(d*pr>bd)continue;if(segClear(c.eye,e.hd)||segClear(c.eye,e.J[1])){best=e;bd=d*pr}}return best},
 shoot(c,e,sk){const r=hypot(e.x-c.muz.x,e.z-c.muz.z),B0=BL[0],v0=B0.v*(1+gauss()*.03),aimHead=!segClear(c.muz,e.J[1]),T=aimHead?e.hd:e.J[1];let[a,t]=solve(r,T.y-c.muz.y,v0);const lx=T.x+e.vx*t*.75,lz=T.z+e.vz*t*.75,yaw=atan2(-(lx-c.muz.x),-(lz-c.muz.z)),mv=1+hypot(c.vx,c.vz)*.35;[a,t]=solve(hypot(lx-c.muz.x,lz-c.muz.z),T.y-c.muz.y,v0);const y2=yaw+gauss()*sk.err*mv,p2=a+gauss()*sk.err*.7*mv;
  if(c.dive>0||c.vault>0||c.recover>0)return;fireDart(c.muz,_a.set(-sin(y2)*cos(p2),sin(p2),-cos(y2)*cos(p2)),v0,c.team,c);c.kick=1;c.mag--;c.pump=.62+Math.random()*.25;audio?.fire(0,c.muz,.7,muffled(c.muz,SHOT_MUFFLED));if(c.muz.distanceTo(cam.position)<12){const m=c.muz.clone(),bolt=k=>app.active&&audio?.prime(0,k,m,.5,muffled(m,SHOT_MUFFLED));setTimeout(bolt,140,0);setTimeout(bolt,300,1)}c.wantYaw=yaw;c.wantPitch=a},
 tick(c,dt){const sk=SK[c.team===0?1:settings.skill],d=TEAM[c.team].dir;c.pump-=dt;c.tm+=dt;c.duck-=dt;let mx=0,mz=0,sp=0,wy=c.wantYaw??(d>0?-PI/2:PI/2),wp=c.wantPitch??0,cr=0,pr=0,ln=0,rd=1;
  if(game.phase!=='live'){c.vx=damp(c.vx,0,8,dt);c.vz=damp(c.vz,0,8,dt);step2(c,dt);c.ready=damp(c.ready,game.phase==='count'?.25:.1,4,dt);if(game.phase==='count')c.crouch=damp(c.crouch,.35,4,dt);return}
  if((c.think-=dt)<0){c.think=.13+Math.random()*.08;const e=this.see(c);if(e&&e!==c.seen)c.react=sk.react*(.7+Math.random()*.7);c.seen=e;if(e){(c.last??={}).x=e.x;c.last.z=e.z;c.aimP=solve(hypot(e.x-c.x,e.z-c.z),e.J[1].y-1.3,BL[0].v)[0]}
    // darts in the air: work out the nearest pass and drop if it is close
    if(c.duck<=0)for(const q of darts){if(!q.live||q.team===c.team||q.dk>>c.i+c.team*SIDE&1)continue;const rx=c.x-q.p.x,rz=c.z-q.p.z,vv=q.v.x**2+q.v.z**2,t=(rx*q.v.x+rz*q.v.z)/vv;if(t<.16||t>1)continue;if(hypot(rx-q.v.x*t,rz-q.v.z*t)<.75){q.dk|=1<<c.i+c.team*SIDE;if(Math.random()<sk.dodge*(t>.32?1.35:.6)){c.duck=.75;c.dside=Math.random()<.5?-1:1}}}}
  c.react-=dt;if(c.rel>0){c.rel-=dt/2;if(c.rel<=0){c.rel=0;c.mag=LOAD}}
  // the muzzle reaches through a thin piece the bot stands against, and a dart fired there would start past its own cover
  const s=c.spot,shootNow=()=>{if(c.seen&&c.react<0&&c.pump<0&&c.mag>0&&!c.rel){const e=c.seen,yy=atan2(-(e.x-c.x),-(e.z-c.z));if(abs(angDiff(c.yaw,yy))<.22&&!bunkerHit(c.muz.x,c.muz.y,c.muz.z)&&segClear(c.eye,c.muz)&&segClear(c.muz,segClear(c.muz,e.J[1])?e.J[1]:e.hd)){this.shoot(c,e,sk);c.shots++}}};
  if(c.seen){const e=c.seen;wy=atan2(-(e.x-c.x),-(e.z-c.z));wp=c.aimP}else if(c.last)wy=atan2(-(c.last.x-c.x),-(c.last.z-c.z));
  // someone on our ladder: turn on them, and come back if they are out of sight
  const thief=climberOf(game.chars,1-c.team);if(!thief){if(c.alarm){c.alarm=false;if(c.mode!=='ring')this.go(c,c.spot)}}else if(!c.seen){(c.last??={}).x=thief.x;c.last.z=thief.z;if(!c.alarm&&c.mode!=='ring'){c.alarm=true;c.mode='go';c.path=findPath(c,{x:thief.x+d*7,z:rr(-2,2)})}}
  // a cleared field sends one to the bell; a standing player gets the first six seconds to themselves
  const won=game.cleared?.team===c.team&&!climberOf(game.chars,c.team)&&(game.you.team!==c.team||game.you.out||game.cleared.t<RING_TIME-6);
  if(won&&c.mode!=='ring'&&!this.ringing(c))this.ring(c);
  if(c.mode==='ring'){if(climberOf(game.chars,c.team))this.go(c,c.spot);else if(atLadder(c)){if(game.climb(c))return}else if(!c.path?.length)c.path=findPath(c,ladderFoot(c.team))}
  // a dodge can push a walker off its path and leave a piece between it and the next waypoint, so a stalled one plans again
  if((c.stall=(c.stall??0)+dt)>1){if(c.path?.length&&c.was&&hypot(c.x-c.was.x,c.z-c.was.z)<.3)c.path=findPath(c,c.path.at(-1));c.stall=0;c.was={x:c.x,z:c.z}}
  if(c.path?.length){const g=c.path[0],dx=g.x-c.x,dz=g.z-c.z,l=hypot(dx,dz);if(l<.28)c.path.shift();else{sp=5.3;mx=dx/l;mz=dz/l;const near=c.path.length===1&&l<2.2;if(near&&s?.st==='prone'){cr=1;pr=l<1?1:0;sp=3.2}else if(near)cr=.4;if(!c.seen||c.react>0||sp>4&&c.tm<1.1){wy=atan2(-mx,-mz);rd=.12;wp=0}else{sp=3.6;shootNow()}}}
  else if(s){c.path=null;if(c.mode==='go'){c.mode='hide';c.tm=0;c.wait=.3+Math.random()*1.1/sk.agg}
    cr=s.st==='stand'?0:1;pr=s.st==='prone'?1:0;let hx=s.x,hz=s.z;const e=c.last;
    if(c.mag<=0&&!c.rel){c.rel=1;c.mode='hide';c.tm=0;audio?.mag(0,c.grip,.6)}
    if(c.mode==='hide'){if(c.tm>c.wait&&!c.rel){c.mode='peek';c.tm=0;c.shots=0;c.lim=1+floor(Math.random()*3.4);const ez=e?e.z:s.z+(Math.random()-.5)*8;c.sd=Math.random()<.82?(ez>s.z?1:-1):(ez>s.z?-1:1);if(abs(s.z+c.sd*1.2)>FZ-.5)c.sd*=-1}}
    if(c.mode==='peek'){if(s.up){pr=0;cr=.92}else{hz=s.z+c.sd*s.side*.82;ln=c.sd*d*.9;cr=s.st==='stand'?.1:.8}if(c.tm>.18)shootNow();if(c.shots>=c.lim||c.tm>2.6||c.duck>0){c.mode='hide';c.tm=0;c.wait=(.5+Math.random()*1.5)/sk.agg;c.cy++;if(!c.seen&&c.tm>2)c.last=null}}
    c.adv-=dt;if(c.adv<0&&c.mode==='hide'){const odds=game.alive(c.team)-game.alive(1-c.team);c.adv=rr(7,15)/(1+max(0,odds)*.8)/sk.agg;if((odds>=1||game.clock<120)&&s.depth>.25&&!this.ringing(c)&&!climberOf(game.chars,c.team)&&Math.random()<.5)this.ring(c);else if(Math.random()<.45+.3*max(0,odds))this.advance(c)}
    if(c.mode!=='ring'&&!c.path&&!c.alarm){const dx=hx-c.x,dz=hz-c.z,l=hypot(dx,dz);if(l>.06){sp=min(2.6,l*7);mx=dx/l;mz=dz/l}}}
  if(c.duck>0){if(c.path?.length||c.mode==='ring'){mx+=-sin(c.yaw+PI/2)*c.dside*.9;mz+=-cos(c.yaw+PI/2)*c.dside*.9;cr=max(cr,.6)}else{cr=1;if(s?.st==='prone')pr=1}}
  c.recover=NetShared.runDown(c.recover??0,dt);c.diveWait=max(0,(c.diveWait??0)-dt);c.vaultWait=max(0,(c.vaultWait??0)-dt);
  if((c.dive??0)<=0&&(c.vault??0)<=0&&c.recover<=0&&c.diveWait<=0&&(c.duck>0||c.path?.length)&&sp>4&&Math.random()<dt*.05){c.dive=DIVETIME;c.diveWait=8;pr=1;rd=0;const l=hypot(mx,mz)||1;c.vx=mx/l*(DIVE/DIVETIME);c.vz=mz/l*(DIVE/DIVETIME)}
  // rolled first: searching for cover walks every piece, and a line to one may only move a bot that vaults
  if((c.dive??0)<=0&&(c.vault??0)<=0&&c.recover<=0&&c.vaultWait<=0&&sp>2&&Math.random()<dt*.25){let ax=mx,az=mz,over=vaultAhead(c.x,c.z,ax,az);if(!over)for(const b of bunkers){if(b.kind.h<.4||b.kind.h>VAULTMAX||hypot(b.x-c.x,b.z-c.z)>2.2)continue;over=vaultAhead(c.x,c.z,b.x-c.x,b.z-c.z);if(over){ax=b.x-c.x;az=b.z-c.z;break}}if(over){mx=ax;mz=az;c.vault=VAULT;c.vaultWait=6;rd=0;cr=1;const l=hypot(mx,mz)||1,speed=over.dist/VAULT;c.vx=mx/l*speed;c.vz=mz/l*speed}}
  const diving=c.dive>0,vaulting=c.vault>0;
  if(diving){c.dive=NetShared.runDown(c.dive,dt);pr=1;rd=0;c.y=4*DIVEHOP*(1-c.dive/DIVETIME)*(c.dive/DIVETIME)}
  else if(vaulting){c.vault=NetShared.runDown(c.vault,dt);rd=0;cr=1;c.y=sin(PI*(1-c.vault/VAULT))*(VAULTMAX+VAULTCLEAR)}
  else{if(c.recover>0){pr=1;rd=0}c.y=0}
  if(diving||vaulting){const p={x:c.x+c.vx*dt,z:c.z+c.vz*dt};if(diving)pushOut(p,.32,0);c.x=clamp(p.x,-NX+.4,NX-.4);c.z=clamp(p.z,-NZ+.4,NZ-.4);if(c.dive<=0&&c.vault<=0){pushOut(p,.32,0);c.x=p.x;c.z=p.z;c.y=0;if(diving)c.recover=RECOVER}}
  else{c.vx=damp(c.vx,mx*sp,9,dt);c.vz=damp(c.vz,mz*sp,9,dt);step2(c,dt)}
  c.yaw+=clamp(angDiff(c.yaw,wy)*min(1,dt*11),-9*dt,9*dt);c.pitch=damp(c.pitch,wp,9,dt);c.crouch=diving||c.recover>0?1:damp(c.crouch,cr,8,dt);c.kneel=damp(c.kneel,cr>.7&&!pr&&sp<.4?1:0,6,dt);c.prone=diving||c.recover>0?1:damp(c.prone,pr,7,dt);c.lean=damp(c.lean,ln,8,dt);c.ready=damp(c.ready,rd,9,dt)}};
