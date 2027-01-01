'use strict';
/* ================= what happened in a round, and the recorder's own switch and file. Both pages load this ================= */
// Lengths are metres and times seconds. `n` counts the steps of the round, from 1, and `t` is the time they add up to.
// A file keeps no minus zero, so `+0` drops it here too: a log must equal the same log read back from its file
const round3=v=>Math.round(v*1e3)/1e3+0,place3=v=>[round3(v.x),round3(v.y),round3(v.z)];
// A player's number for the whole file: 0 to 2 are the Foxes and 3 to 5 the Herons. You are 0
const seatOf=c=>c.team*NetShared.TEAM_SIZE+c.i;
// The log only reads the match, after each step, so writing it cannot change what it writes about. The recorder, the step replay and tools/bot-rounds.mjs share it
class RoundLog{constructor(){this.events=[];this.n=this.t=0;this.seq=this.first=dSeq;this.flying=[];this.was={};this.climbs={}}
  add(what,more){this.events.push({n:this.n,t:round3(this.t),what,...more})}
  step(dt){this.n++;this.t+=dt}  // before the step
  darts(landsOn){if(this.seq<dSeq){for(let i=0;i<dTop;i++){const d=darts[i];if(d.id<=this.seq)continue;this.flying.push(d);
        this.add('dart',{dart:d.id-this.first,by:d.by?.i===undefined?0:seatOf(d.by),from:place3(d.from),flies:place3(d.v)})}this.seq=dSeq}
    if(this.flying.length)this.flying=this.flying.filter(d=>{if(d.st===1)return true;this.add('landed',{dart:d.id-this.first,at:place3(d.p),on:landsOn(d)});return false})}
  players(chars){for(const c of chars){const s=seatOf(c),now=DOING[doing(c)],up=c.climb!=null;
      if(up&&!(s in this.climbs)){this.climbs[s]=this.t;this.add('climb',{who:s,at:place3(c)})}
      if(!up&&s in this.climbs){this.add('off the ladder',{who:s,after:round3(this.t-this.climbs[s]),at:place3(c)});this.climbs={...this.climbs};delete this.climbs[s]}
      if(this.was[s]!==now){this.was[s]=now;this.add('move',{who:s,to:now,at:place3(c),facing:round3(c.yaw)})}}}
  // where the log stands, to come back to
  keep(){return{events:this.events.slice(),n:this.n,t:this.t,seq:this.seq,first:this.first,flying:this.flying.slice(),was:{...this.was},climbs:{...this.climbs}}}
  bring(k){Object.assign(this,k,{events:k.events.slice(),flying:k.flying.slice(),was:{...k.was},climbs:{...k.climbs}})}}

/* ---------- the switch, what is kept and the file ---------- */
// Nothing here is sent or stored: the rounds are this page's memory until the tester saves them as a file, and leaving the page drops them.
const KEEP_ROUNDS=60;  // the oldest go first, or an evening of play would fill the memory
const RECORDING={what:'Off the Break recording',version:1};
// every number a playtest may tune, so a recording says what it was played with
const numbersNow=()=>{const{MOVE,EYES,LEAN,DART,HOOK,SPREAD,SPEED_JITTER,LOAD,BLASTERS,SWAP,RELOAD,TRIGGER,ROUND,BOTS}=NetShared;return JSON.parse(JSON.stringify({MOVE,EYES,LEAN,DART,HOOK,SPREAD,SPEED_JITTER,LOAD,BLASTERS,SWAP,RELOAD,TRIGGER,ROUND,BOTS}))};
// the numbers that are not the same in both, as [name, one, other]
function numbersApart(a,b,name=''){if(a===null||b===null||typeof a!=='object'||typeof b!=='object')return a===b?[]:[[name,a,b]];
  return[...new Set([...Object.keys(a),...Object.keys(b)])].flatMap(k=>numbersApart(a[k]??null,b[k]??null,name?name+'.'+k:k))}
// A file can come from anyone, and what it says reaches the address of the page that watches it and the blaster's counts on screen
const isNumber=v=>Number.isFinite(v),isObject=v=>!!v&&typeof v==='object',listOf=(v,ok)=>Array.isArray(v)&&v.every(ok);
const NEEDS={dart:e=>isNumber(e.by),landed:e=>isObject(e.on),out:e=>isNumber(e.by)&&isNumber(e.who)&&isNumber(e.apart),climb:e=>isNumber(e.who),'off the ladder':e=>isNumber(e.who)&&isNumber(e.after),point:e=>e.side===null||e.side===0||e.side===1};
const soundMove=m=>isObject(m)&&isNumber(m.carry)&&m.carry>=0&&m.carry<1/60&&isNumber(m.speed)&&m.speed>=0&&isNumber(m.ads)&&m.ads>=0&&m.ads<=1
  &&Number.isInteger(m.held)&&m.held>=0&&m.held<=127&&Number.isInteger(m.stance)&&m.stance>=0&&m.stance<=3
  &&listOf(m.presses,p=>isObject(p)&&(p.button===NetShared.BUTTON.jump||p.button===NetShared.BUTTON.prone)&&isNumber(p.f)&&Math.abs(p.f)<=1&&isNumber(p.r)&&Math.abs(p.r)<=1&&isNumber(p.yaw));
function soundRound(r){if(!isObject(r)||!listOf(r.log,e=>isObject(e)&&isNumber(e.n)&&isNumber(e.t)&&typeof e.what==='string'&&(!Object.hasOwn(NEEDS,e.what)||NEEDS[e.what](e))))return false;
  if(r.where==='range')return true;
  const s=r.start,g=s?.gun;return r.where==='match'&&NetShared.MAPS.some(m=>m.id===r.field)&&listOf(r.size,n=>n===1||n===2||n===3)&&r.size.length===2&&isNumber(r.point)&&isNumber(r.seed)
    &&Array.isArray(r.steps)&&r.steps.length>0&&r.steps.every(isNumber)&&listOf(r.inputs,i=>Array.isArray(i)&&isNumber(i[0])&&typeof i[1]==='string')
    &&listOf(r.players,isObject)&&r.log.every(e=>[e.by,e.who].every(k=>k===undefined||r.players.some(p=>p.who===k)))
    &&[s?.game,s?.me,s?.stance,s?.weight,g].every(isObject)&&isNumber(s.wind)&&listOf(s.view,isNumber)&&s.view.length===7&&listOf(s.game.score,isNumber)&&s.game.score.length===2
    &&(s.move===undefined||soundMove(s.move))&&listOf(s.chars,c=>isObject(c)&&listOf(c.stride?.slice?.(0,1),isNumber))&&s.chars.length===r.size[0]+r.size[1]
    &&NetShared.BLASTERS.length===g.state?.length&&g.id in g.state&&isNumber(g.id)&&listOf(g.state,b=>isObject(b)&&isNumber(b.mag)&&isNumber(b.spare))}
const record={rounds:[],opened:null,unsaved:0,
  // each page puts its own here: ends closes the round under way, and writing says whether there is one
  ends(){},writing(){return false},
  get on(){return settings.record},
  keep(round){this.rounds.push(round);if(this.rounds.length>KEEP_ROUNDS)this.rounds.shift();this.unsaved=min(this.unsaved+1,KEEP_ROUNDS);this.draw()},
  file(){this.ends();return{...RECORDING,numbers:numbersNow(),rounds:this.rounds}},
  save(){const file=this.file();if(!file.rounds.length)return;const a=document.createElement('a'),n=file.rounds.length,url=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}));
    a.href=url;a.download=`off-the-break-${n}-${n===1?'round':'rounds'}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1e4);this.unsaved=0;this.draw()},
  forget(){this.ends();this.rounds=[];this.unsaved=0;this.draw()},
  // a file from this computer, read by this page. The answer is what is wrong with it, or nothing
  read(text){let o=null;try{o=JSON.parse(text)}catch{}
    if(o?.what!==RECORDING.what||!Array.isArray(o.rounds))return'That file is not a recording from this game.';
    if(o.version!==RECORDING.version)return'That recording is from another version of the game.';
    if(!o.rounds.every(soundRound))return'That file is not a recording from this game.';
    this.opened=o;this.draw();return''},
  // The match page builds its field while it loads, so a round is watched in a tab of its own, which starts with a copy of this one's storage. The rounds not saved yet stay here
  watch(file,i){const r=file.rounds[i];try{sessionStorage.setItem('watch-round',JSON.stringify({numbers:file.numbers,round:r}))}catch{$('#recnote').textContent='This round is too long to watch in this browser.';return}
    window.open(`index.html#watch&field=${r.field}&size=${r.size.join('v')}${DEBUG?'&debug':''}`,'_blank');sessionStorage.removeItem('watch-round')},  // the new tab has its copy by now
  // the mark in play, and every screen that shows any of it
  mark(){$('#recmark').hidden=!this.writing()||!!app.screen},
  draw(){const n=this.rounds.length,s=n===1?'round':'rounds';this.mark();
    $('#recsave').disabled=$('#recforget').disabled=!n;$('#recsave').textContent=n?`Save ${n} ${s} as a file`:'Save as a file';
    for(const b of $$('[data-recsave]')){b.hidden=!this.unsaved;b.textContent=this.unsaved===1?'Save the recorded round':`Save ${this.unsaved} recorded rounds`}
    const rows=(file,from)=>file.rounds.map((r,i)=>{const row=document.createElement('div'),name=document.createElement('span'),b=document.createElement('button');row.className='set recround';name.textContent=from+roundName(r);row.append(name);
      if(r.where==='match'){row.dataset.row='';b.type='button';b.textContent='Watch';b.onclick=()=>this.watch(file,i);row.append(b)}return row});
    $('#reclist').replaceChildren(...rows({numbers:numbersNow(),rounds:this.rounds},''),...(this.opened?rows(this.opened,'From the file: '):[]))}};
function roundName(r){const count=what=>r.log.filter(e=>e.what===what).length,darts=count('dart'),d=`${darts} ${darts===1?'dart':'darts'}`;
  if(r.where==='range')return`Firing range, ${Math.round(r.log.at(-1)?.t??0)} s, ${d}, ${r.log.filter(e=>e.what==='landed'&&e.on.target).length} on a target`;
  const p=r.log.find(e=>e.what==='point'),outs=count('out');return`${NetShared.mapOf(r.field).name}, point ${r.point}, ${d}, ${outs} ${outs===1?'knockout':'knockouts'}, ${!p?'not finished':p.side===null?'nobody won':p.side?'Herons won':'Foxes won'}`}
{const m=document.createElement('div');m.id='recmark';m.hidden=true;m.textContent='Recording';document.body.append(m)}
