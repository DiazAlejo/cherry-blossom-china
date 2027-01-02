'use strict';
/* ================= the round recorder in a match against bots ================= */
// A round is a point, from its countdown to its end. What is kept is where it began, the seeds of its dice, the length of every step and what the
// player did before each one. The same steps then give the same darts and knockouts, which game/record/watch.js shows and the log checks.
// roundLog is the log being written, or null. The two rules it is told about, rather than reads, are a knockout and a point
let roundLog=null;
{const hit=game.hitChar.bind(game),win=game.win.bind(game);
  game.hitChar=(c,d)=>{const L=roundLog,up=L&&!c.out,did=up&&[DOING[doing(c)],DOING[doing(d.by)]],at=up&&place3(c),apart=up&&hypot(d.from.x-c.x,d.from.z-c.z);hit(c,d);
    if(up&&c.out)L.add('out',{who:seatOf(c),by:seatOf(d.by),dart:d.id-L.first,apart:round3(apart),flew:round3(d.t),at,from:place3(d.by),doing:did[0],shooter:did[1]})};
  game.win=(t,why)=>{const on=game.phase==='live'||game.phase==='scene',up=[game.alive(0),game.alive(1)],filmed=game.filmed;win(t,why);
    if(on)roundLog?.add('point',{side:t,why,score:[...game.score],left:round3(game.clock),up,...(filmed&&{filmed})})}}
const landsOn=d=>d.st===3?{cover:d.who.type}:d.st===4?{player:seatOf(d.who)}:d.st===2?{field:true}:{gone:true};

/* ---------- the dice, and everything a step reads, taken down and put back ---------- */
const roundState=(()=>{
const EACH=0x6D2B79F5;  // what rng adds for every roll, so the dice can start again after any number of them
let seed=0,rolls=[0,0];
function dice(from,[a,b]=[0,0]){seed=from;rolls=[a,b];const roll=(i,at)=>{const next=rng(at+Math.imul(rolls[i],EACH)|0);return()=>{rolls[i]++;return next()}};chance=roll(0,from);R=roll(1,from^0x5bd1e995)}
// numbers, words, flags and empty places of an object; what it points to is taken by name below
const plain=o=>{const r={};for(const[k,d]of Object.entries(Object.getOwnPropertyDescriptors(o)))if('value'in d&&(d.value===null||typeof d.value==='number'||typeof d.value==='string'||typeof d.value==='boolean'))r[k]=d.value;return r};
const putPlain=(o,r)=>{for(const k of Object.keys(plain(o)))if(!(k in r))o[k]=undefined;Object.assign(o,r)};
const SHOWN=['hid','shown','aside','name','num'];  // how a player is drawn is the page's, not the round's
const player=c=>{const p=plain(c);for(const k of SHOWN)delete p[k];return p};
const dot=p=>p&&{x:p.x,z:p.z},view=()=>[cam.position.x,cam.position.y,cam.position.z,cam.rotation.x,cam.rotation.y,cam.rotation.z,cam.fov];
function look(v){cam.position.set(v[0],v[1],v[2]);cam.rotation.set(v[3],v[4],v[5]);setFov(v[6])}
// At the first step of a point nothing is in the air and no bot has a plan, so this is all there is. Everyone has just been put at their start: the boots begin again there from where their stride was, and the fades from none
function begin(){return{game:{...plain(game),score:[...game.score],openingHistory:game.openingHistory,openings:game.openings},me:plain(me),stance:plain(stance),gun:{...plain(gun),state:gun.state.map(s=>({...s}))},weight:plain(weight),move:keepOfflineMove(),wind:U.uTime.value,view:view(),
  chars:game.chars.map(c=>({...player(c),was:dot(c.was)??null,stride:[c.gait.ph,c.gait.back]}))}}
function fresh(){for(const c of game.chars){c.gait=newGait(c.gait.ph,c.gait.back);c.fade=newFade()}replay.reset();swing()}
// A dart can land on the arm that rings, and that arm follows the rope. Without a kept swing the bells hang still, or one rung in the point before would swing on into this one
function swing(kept=[]){BELLS.forEach((b,i)=>{b.swing.bring(kept[i]);b.drawn=null})}
function rest(s){const{score,openingHistory,openings,...g}=s.game;putPlain(game,g);Object.assign(game,{score:[...score],openingHistory:openingHistory??null,openings:openings??null});putPlain(me,s.me);putPlain(stance,s.stance);const{state,...own}=s.gun;putPlain(gun,own);gun.state=state.map(x=>({...x}));putPlain(weight,s.weight);restoreOfflineMove(s.move);U.uTime.value=s.wind;look(s.view);
  game.chars.forEach((c,i)=>{const{was,stride,...p}=s.chars[i],shown=Object.fromEntries(SHOWN.map(k=>[k,c[k]]));putPlain(c,p);Object.assign(c,shown);c.was=was&&{...was};c.gait=newGait(...stride);c.fade=newFade()})}
// Any later step, kept in this page only: the paths, what each bot saw, the darts and the last seconds of the replay too
function keep(){return{...begin(),rolls:[...rolls],cleared:game.cleared&&{...game.cleared},spec:game.spec,eye:game.eye?.clone()??null,watcher:{...game.view,at:game.view.at.clone()},bells:BELLS.map(b=>b.swing.keep()),replay:replay.keep(),dHead,dTop,dSeq,
  minds:game.chars.map(c=>({path:c.path?.map(p=>({...p}))??null,seen:c.seen,spot:c.spot,last:c.last&&{...c.last},gait:structuredClone(c.gait),fade:structuredClone(c.fade)})),
  darts:darts.slice(0,dTop).map(d=>({...d,p:d.p.clone(),v:d.v.clone(),from:d.from.clone(),q:d.q.clone(),m:d.m.clone(),tilt:[...dartI.geometry.attributes.aT.array.subarray(d.i*2,d.i*2+2)]}))}}
function bring(k){rest(k);dice(seed,k.rolls);
  Object.assign(game,{cleared:k.cleared&&{...k.cleared},spec:k.spec,eye:k.eye?.clone()??null});Object.assign(game.view,k.watcher,{at:k.watcher.at.clone()});swing(k.bells);replay.bring(k.replay);
  for(let i=0;i<DMAX;i++){const d=darts[i],s=k.darts[i];if(!s?.st){if(d.st)dropDart(d);continue}
    const{p,v,from,q,m,tilt,...own}=s;Object.assign(d,own,{put:true});d.p.copy(p);d.v.copy(v);d.from.copy(from);d.q.copy(q);d.m.copy(m);tiltCup(d,...tilt);FOAM[d.team].toArray(dartI.instanceColor.array,d.i*3);sentC(d.i)}
  dHead=k.dHead;dTop=k.dTop;dSeq=k.dSeq;
  // the poses and the blaster stand as the last step left them: a shot starts from where the muzzle was drawn
  game.chars.forEach((c,i)=>{const m=k.minds[i],near=c.near;Object.assign(c,{path:m.path?.map(p=>({...p}))??null,seen:m.seen,spot:m.spot,last:m.last&&{...m.last},gait:structuredClone(m.gait),fade:structuredClone(m.fade)});c.pose(0);c.near=near;c.detail()});
  gun.draw(0);moveBells(game.chars)}
return{dice,begin,fresh,rest,keep,bring,view,look,get seed(){return seed}}})();

/* ---------- writing one ---------- */
const recorder=(()=>{
let due=false,round=null,last=null,mouse=[0,0],point=0,open=false;
const heldNow=()=>[Object.keys(app.keys).filter(k=>app.keys[k]&&actionOf(k)).sort(),[0,1,2,3,4].reduce((m,i)=>actionOf('Mouse'+i)?m|app.mouse&1<<i:m,0),actionOf(app.wheel)?app.wheel:null];  // the keys and buttons the game uses, and no other
const seenNow=()=>({skill:settings.skill,replay:settings.replay,fov:settings.fov,near:GFX.charNear});  // near is how far off players are drawn in full, which also decides how finely their boots, and so what a dart can hit, are worked out
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const put=(...what)=>round.inputs.push([round.steps.length,...what]);
// what changed since the last step, in the order a step reads it
function inputs(){const see=seenNow(),hold=heldNow();
  if(!same(see,last.see))put('settings',last.see=see);
  if(!same(binds,last.binds))put('binds',last.binds=structuredClone(binds));
  const v=roundState.view();if(U.uTime.value!==last.wind||v.some((x,i)=>x!==last.view[i])){put('back',last.wind=U.uTime.value,last.view=v)}  // from a pause: the wind blew on and the camera had left
  if(!same(hold,last.hold))put('hold',...(last.hold=hold));
  if(me.yaw!==last.yaw||me.pitch!==last.pitch)put('look',last.yaw=me.yaw,last.pitch=me.pitch);
  if(gun.q!==last.q)put('ask',last.q=gun.q)}  // a pause or a lost window forgets the shot asked for
const seen=()=>{last.yaw=me.yaw;last.pitch=me.pitch;last.q=gun.q;last.wind=U.uTime.value;last.view=roundState.view()};
function start(){due=false;roundState.fresh();const seed=floor(Math.random()*2**32);roundState.dice(seed);
  round={where:'match',field:MAP.id,size:[...SIZES],point:++point,seed,start:roundState.begin(),players:game.chars.map(c=>({who:seatOf(c),name:c.name,you:c===game.you})),steps:[],inputs:[],log:[]};
  last={see:null,binds:null,hold:null};seen();last.wind=U.uTime.value;mouse=[0,0];roundLog=new RoundLog();record.mark()}
function finish(){if(!round)return;if(open){round.steps.pop();roundLog.events=roundLog.events.filter(e=>e.n<=round.steps.length);open=false}  // the step that ends a point is half the next one's
  round.log=roundLog.events;roundLog=null;chance=()=>Math.random();const r=round;round=null;record.mark();if(r.steps.length>1)record.keep(r)}
const openBots=game.openBots.bind(game);
game.openBots=()=>{openBots();if(game.openings)roundLog?.add('opening',{sides:game.openings})};
const finishOpening=game.finishOpening.bind(game);
game.finishOpening=()=>{finishOpening();if(roundLog)roundLog.add('opening handoff',{bots:game.chars.filter(c=>c!==game.you&&!c.out).map(c=>({seat:seatOf(c),at:place3(c),mode:c.mode}))})};
const newPoint=game.newPoint.bind(game),newMatch=game.start.bind(game),key=game.key.bind(game),skip=replay.skip.bind(replay);
game.start=(...from)=>{point=0;newMatch(...from)};
game.newPoint=demo=>{finish();newPoint(demo);due=!demo&&game.on&&!net};
game.key=k=>{if(!round||!actionOf(k))return key(k);  // a key the game does not use is nobody's business
  inputs();put('key',k);key(k);last.q=gun.q};
replay.skip=()=>{const was=skip();if(was&&round)put('skip');return was};
record.ends=finish;record.writing=()=>!!round;
addEventListener('mousemove',e=>{if(round&&app.active&&(app.locked||app.drag)){mouse[0]+=e.movementX;mouse[1]+=e.movementY}});
return{get round(){return round},
  // around every step of a match in play. A point begun with the recorder off is left out: its bots already have plans, and its darts may be in the air
  before(dt){if(net)return;if(!settings.record){due=false;if(round)finish();return}if(due)start();if(!round)return;
    if(mouse[0]||mouse[1]){put('mouse',...mouse);mouse=[0,0]}inputs();round.steps.push(dt);open=true;roundLog.step(dt)},
  after(){if(!round||!open)return;if(game.phase==='over'&&game.t>1e6)return finish();
    roundLog.darts(landsOn);roundLog.players(game.chars);open=false;seen()}}})();
