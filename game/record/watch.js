'use strict';
/* ================= a recorded round, played again one step at a time =================
   index.html#watch builds the round's field, puts the match where the round began and gives the game's own step() the recorded lengths and inputs.
   Nothing is drawn from the recording itself: what shows is the match happening again, and its log is held against the recorded one */
const watchRound=(()=>{
const asked=/^#watch(&|$)/.test(location.hash),KEEP_EVERY=120,CHUNK=.012;  // steps between two places to come back to, and seconds of work before the page may draw
let round=null,at=0,cursor=0,keeps=[],checked=false,playing=false,rate=1,owed=0,lastT=0,redraw=false,pressed=[],mouse=[0,0],verdict='';
const $w=k=>$('#watch [data-w='+k+']');
const EVENTS={out:e=>`${does(e.by,'knock')} out ${name(e.who).replace('You','you')}, ${e.apart.toFixed(1)} m`,point:e=>e.side===null?`No point. ${e.why}`:`Point to the ${e.side?'Herons':'Foxes'}. ${e.why}`,climb:e=>does(e.who,'climb'),'off the ladder':e=>`${does(e.who,'leave')} the ladder after ${e.after.toFixed(1)} s`,dart:e=>does(e.by,'fire')};
const name=s=>{const p=round.players.find(p=>p.who===s);return p.you?'You':p.name},does=(s,verb)=>`${name(s)} ${verb}${name(s)==='You'?'':'s'}`;
/* ---------- the match again ---------- */
function give([,what,a,b,c]){
  if(what==='settings'){Object.assign(settings,{skill:a.skill,replay:a.replay,fov:a.fov});near=a.near}
  else if(what==='binds')copyBinds(a);
  else if(what==='back'){U.uTime.value=a;roundState.look(b)}
  else if(what==='hold'){app.keys=Object.fromEntries(a.map(k=>[k,true]));app.mouse=b;app.wheel=c}
  else if(what==='look'){me.yaw=a;me.pitch=b}
  else if(what==='key'){pressed.push(a);game.key(a)}
  else if(what==='skip')replay.skip();
  else if(what==='ask')gun.q=a;
  else if(what==='mouse')mouse=[a,b]}
let near=0;
function one(draw){pressed=[];mouse=[0,0];while(cursor<round.inputs.length&&round.inputs[cursor][0]===at)give(round.inputs[cursor++]);
  GFX.charNear=near;const dt=round.steps[at++];roundLog.step(dt);step(dt,draw);roundLog.darts(landsOn);roundLog.players(game.chars);
  if(at%KEEP_EVERY===0&&!keeps[at/KEEP_EVERY]&&!replay.busy)keeps[at/KEEP_EVERY]={at,cursor,near,settings:{...settings},binds:structuredClone(binds),hold:[{...app.keys},app.mouse,app.wheel],state:roundState.keep(),log:roundLog.keep()}}
function rewind(){at=cursor=0;app.mode='game';game.on=true;game.newPoint();roundState.fresh();roundState.dice(round.seed);roundState.rest(round.start);roundLog=new RoundLog()}
function comeBack(k){({at,cursor,near}=k);Object.assign(settings,k.settings);copyBinds(k.binds);app.keys={...k.hold[0]};app.mouse=k.hold[1];app.wheel=k.hold[2];roundState.bring(k.state);roundLog.bring(k.log)}
// to the picture after step n: from the nearest kept place before it, with only the last step drawn
function go(n){n=clamp(Math.round(n),1,round.steps.length);if(n<=at||n-at>KEEP_EVERY*2){const k=keeps.findLast(k=>k&&k.at<n&&(n<=at||k.at>at));if(k)comeBack(k);else if(n<=at)rewind()}
  while(at<n)one(at===n-1);tell()}
/* ---------- the whole round once, against what was recorded ---------- */
function check(){const until=performance.now()+CHUNK*1e3;while(at<round.steps.length&&performance.now()<until)one(false);
  if(at<round.steps.length){$w('verdict').textContent=`Playing the round through, ${Math.round(at/round.steps.length*100)}%`;return}
  checked=true;const made=roundLog.events,said=round.log,i=said.findIndex((e,i)=>JSON.stringify(e)!==JSON.stringify(made[i])),count=what=>said.filter(e=>e.what===what).length,many=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
  const apart=i<0&&made.length>said.length?said.length:i;
  verdict=apart<0?`Same as recorded: ${many(count('dart'),'dart')} and ${many(count('out'),'knockout')}`:`Not the same from step ${(said[apart]??made[apart]).n} on`;
  $w('verdict').dataset.same=apart<0;for(const k of ['first','back','play','next','last','at'])$w(k).disabled=false;go(1);$w('play').focus()}
function frame(t){const dt=min((t-lastT)/1000,.25);lastT=t;if(!round)return;if(!checked)return check();if(redraw){redraw=false;const n=at;at=n+1;go(n);return}if(!playing)return;
  owed+=dt*rate;let n=at;while(n<round.steps.length&&owed>=round.steps[n])owed-=round.steps[n++];if(n>at)go(n);if(at>=round.steps.length)play(false)}
function play(on){playing=on&&at<round.steps.length;owed=0;$w('play').textContent=playing?'Pause':'Play';$w('play').setAttribute('aria-pressed',playing)}
const shown=()=>round.log.filter(e=>e.what in EVENTS);
function jump(way){play(false);const L=shown().map(e=>e.n),n=way>0?L.find(n=>n>at):L.findLast(n=>n<at);if(n)go(n)}
/* ---------- what is told beside the picture ---------- */
const ACTS=['forward','back','left','right','sprint','leanLeft','leanRight','climb','fire','aim'];
function tell(){hud();const n=round.steps.length,L=shown(),now=L.findLastIndex(e=>e.n<=at);$w('at').value=at;
  $w('step').textContent=`Step ${at} of ${n}`;$w('time').textContent=`${roundLog.t.toFixed(3)} s`;$w('long').textContent=`${(round.steps[at-1]*1e3).toFixed(1)} ms`;
  $w('held').textContent=ACTS.filter(held).map(a=>BIND_LABEL[a]).join(', ')||'Nothing';$w('pressed').textContent=pressed.map(k=>BIND_LABEL[actionOf(k)]??bindName(k)).join(', ')||'Nothing';$w('mouse').textContent=`${mouse[0]} across, ${mouse[1]} down`;
  $w('verdict').textContent=verdict;
  for(const[i,b]of[...$w('events').children].entries()){const on=i===now;if(on&&b.getAttribute('aria-current')!=='step')b.scrollIntoView({block:'nearest'});on?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current')}}
function build(file){const w=document.createElement('section');w.id='watch';w.setAttribute('aria-label','Recorded round');
  w.innerHTML=`<div class="wside"><h2></h2><p data-w="verdict" role="status"></p><p data-w="numbers" hidden></p><div data-w="events"></div></div>
<div class="wbar"><dl><div><dt data-w="step"></dt><dd data-w="time"></dd></div><div><dt>This step lasts</dt><dd data-w="long"></dd></div><div><dt>Held</dt><dd data-w="held"></dd></div><div><dt>Pressed</dt><dd data-w="pressed"></dd></div><div><dt>Mouse counts</dt><dd data-w="mouse"></dd></div></dl>
<input type="range" data-w="at" min="1" step="1" value="1" aria-label="Step" disabled>
<div class="wkeys"><button data-w="first" disabled>Event before</button><button data-w="back" disabled>Step back</button><button data-w="play" disabled>Play</button><button data-w="next" disabled>Step on</button><button data-w="last" disabled>Event after</button><label>Speed <select data-w="rate"><option value="1">1</option><option value="0.25">1/4</option><option value="0.1">1/10</option></select></label><button data-w="leave">Leave</button></div></div>`;
  w.querySelector('h2').textContent=roundName(round);document.body.append(w);$w('at').max=round.steps.length;
  const apart=numbersApart(file.numbers,numbersNow());if(apart.length){const p=$w('numbers');p.hidden=false;p.textContent=`Recorded with other numbers, so it can go another way: ${apart.slice(0,4).map(([k,a,b])=>`${k} was ${a}, now ${b}`).join('; ')}${apart.length>4?`; and ${apart.length-4} more`:''}`}
  $w('events').append(...shown().map(e=>{const b=document.createElement('button');b.textContent=`${e.t.toFixed(2)} s  ${EVENTS[e.what](e)}`;b.onclick=()=>{if(checked){play(false);go(e.n)}};return b}));
  $w('first').onclick=()=>jump(-1);$w('last').onclick=()=>jump(1);$w('back').onclick=()=>{play(false);go(at-1)};$w('next').onclick=()=>{play(false);go(at+1)};$w('play').onclick=()=>play(!playing);
  $w('at').oninput=e=>{play(false);go(+e.target.value)};$w('rate').onchange=e=>{rate=+e.target.value;owed=0};$w('leave').onclick=()=>{close();location.href='hub.html'}}
// Your own keys and mouse belong to the bar here, never to the player being watched. This file loads before the page's own controls, so they hear nothing
const KEYS={ArrowLeft:()=>{play(false);go(at-1)},ArrowRight:()=>{play(false);go(at+1)},Space:()=>play(!playing),ArrowUp:()=>jump(-1),ArrowDown:()=>jump(1)};
if(asked){for(const type of['keyup','mousedown','mouseup','mousemove','wheel','blur','pointerdown','touchmove'])addEventListener(type,e=>e.stopImmediatePropagation(),true);
  addEventListener('keydown',e=>{e.stopImmediatePropagation();const act=checked&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&e.target.tagName!=='SELECT'&&KEYS[e.code];if(!act||e.code==='Space'&&e.target.tagName==='BUTTON')return;e.preventDefault();act()},true);
  addEventListener('resize',()=>{redraw=checked})}
return{asked,on:false,frame,
  open(){let file=null;try{file=JSON.parse(sessionStorage.getItem('watch-round'));sessionStorage.removeItem('watch-round')}catch{}  // taken out as it is read: nothing of a round outlives the page
    if(file?.round?.where!=='match'){$('#play').disabled=true;$('#play').textContent='There is no recorded round to watch';return}
    round=file.round;settings.record=false;menu.hide();app.active=true;$('#hud').hidden=false;document.documentElement.classList.add('watching');build(file);this.on=true;rewind()},
  // for the tests and the page's own bar
  go:n=>{play(false);go(n)},get at(){return at},get checked(){return checked},get round(){return round},get log(){return roundLog.events}}})();
