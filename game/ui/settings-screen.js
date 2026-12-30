'use strict';
/* ================= the settings screen: its rows, its saved choices and choosing keys. The match and the hub both show it ================= */
// Placed before the key strip, as the last screen. Every file after this one may look its rows up.
$('#keys').insertAdjacentHTML('beforebegin',`<section class="screen" id="settings" aria-labelledby="stitle" hidden>
  <p class="kicker">Off the Break</p>
  <h2 id="stitle">Settings</h2>
  <div class="tabs" role="tablist" data-row><button role="tab" data-tab="sound">Sound</button><button role="tab" data-tab="mouse">Mouse</button><button role="tab" data-tab="picture">Picture</button><button role="tab" data-tab="controls">Controls</button><button role="tab" data-tab="record">Recording</button></div>
  <div class="tabbody">
  <div role="tabpanel" data-panel="sound">
<label class="set" data-row data-help="The volume of the whole game. The other five sliders are set within this one."><span>Everything</span><input type="range" data-s="volume" min="0" max="1" step="0.05"><output></output></label>
<label class="set" data-row data-help="Shots, magazines and darts landing."><span>Blasters and darts</span><input type="range" data-s="blasters" min="0" max="1" step="0.05"><output></output></label>
<label class="set" data-row data-help="Steps on grass, stone and wood."><span>Footsteps</span><input type="range" data-s="steps" min="0" max="1" step="0.05"><output></output></label>
<label class="set" data-row data-help="The sounds of the park."><span>Wind, water, birds</span><input type="range" data-s="nature" min="0" max="1" step="0.05"><output></output></label>
<label class="set" data-row data-help="The countdown, horns, tags, the bell and who took the point."><span>Match signals</span><input type="range" data-s="signals" min="0" max="1" step="0.05"><output></output></label>
<label class="set" data-row data-help="Music and menu sounds."><span>Music</span><input type="range" data-s="music" min="0" max="1" step="0.05"><output></output></label>
<label class="set tick" data-row data-help="Silences the game. The M key does the same at any time."><span>Mute everything</span><input type="checkbox" data-s="mute"><output></output></label>
  </div>
  <div role="tabpanel" data-panel="mouse" hidden>
<label class="set" data-row data-help="How far the view turns when you move the mouse."><span>Look speed</span><input type="range" data-s="look" min="0.2" max="3" step="0.05"><output></output></label>
<label class="set" data-row data-help="Look speed while you aim down the sight."><span>Speed while aiming</span><input type="range" data-s="aim" min="0.2" max="2" step="0.05"><output></output></label>
<label class="set tick" data-row data-help="Pushing the mouse forward looks down."><span>Invert up and down</span><input type="checkbox" data-s="invert"><output></output></label>
<label class="set tick" data-row data-help="Uses the mouse motion the operating system reports, with no acceleration. If the browser refuses it, the game still holds the pointer."><span>Raw mouse</span><input type="checkbox" data-s="rawMouse"><output></output></label>
  </div>
  <div role="tabpanel" data-panel="picture" hidden>
<div class="set choice" id="graphics" data-row role="group" aria-labelledby="gq"><span id="gq">Graphics quality</span><button data-v="auto">Auto</button><button data-v="low">Low</button><button data-v="medium">Medium</button><button data-v="high">High</button></div>
<label class="set tick" id="petals" data-row data-help="Blossom petals drifting through the air, in the hub and in matches. Off for Low and Medium and on for High until you choose here. Your choice then holds on every level."><span>Falling petals</span><input type="checkbox"><output></output></label>
<div class="set choice" id="speed" data-row role="group" aria-labelledby="sp"><span id="sp">Frame rate limit</span><button data-v="auto">Auto</button><button data-v="60">60</button><button data-v="120">120</button></div>
<label class="set" data-row data-help="How wide you see. Wider shows more and makes far things smaller."><span>Field of view</span><input type="range" data-s="fov" min="60" max="100" step="1"><output></output></label>
<label class="set tick" data-row data-help="A small frames-per-second reading in the top left corner."><span>Show frame rate</span><input type="checkbox" data-s="frameRate"><output></output></label>
<label class="set tick" data-row data-help="After you are tagged, watch the last four seconds from behind the shooter. Any key or click skips it."><span>Replay your tag</span><input type="checkbox" data-s="replay"><output></output></label>
  </div>
  <div role="tabpanel" data-panel="controls" hidden>
    <p class="bindwarn" id="bindwarn" hidden></p>
    <div id="bindlist"></div>
    <p class="note">Esc pauses or goes back. Choose a row, then press a key, a mouse button, or the wheel.</p>
    <p class="note" id="firenote">The mouse looks, or drag if the pointer stays free. Crouch while sprinting to slide, or crawl while sprinting to dive. Jump into low cover to vault it. Enter fires if the pointer stays free.</p>
    <p class="note">Three against three, one hit and you are out. Ring the bell at their start station. Clear them all and you have ${NetShared.ROUND.ring} seconds.</p>
  </div>
  <div role="tabpanel" data-panel="record" hidden>
<label class="set tick" data-row data-help="Off unless you turn it on. A match starts recording at its next point, and the firing range when you take out your blaster."><span>Record rounds</span><input type="checkbox" data-s="record"><output></output></label>
    <p class="note">Kept while this is on: every dart, knockout, climb, point and move with its time and place, where you stand and look, the game keys you press, your mouse movement, and how long each step of the game took. A match also keeps the settings it was played with: your key choices, the opponents' level, field of view, tag replay and how far off players show in full. No name, no sound and no picture.</p>
    <p class="note">It stays in this page, which holds the last ${KEEP_ROUNDS} rounds. It is never sent anywhere, and it is gone when you leave the page unless you save it as a file.</p>
<div class="set recfile" data-row><button type="button" id="recsave" disabled></button><button type="button" id="recforget" disabled>Delete these rounds</button><button type="button" id="recopen">Open a recording</button><input type="file" id="recin" accept=".json,application/json" hidden></div>
    <p class="note" id="recnote" role="status"></p>
    <div id="reclist"></div>
  </div>
  </div>
  <p class="help" id="help" aria-live="polite"></p>
  <button id="back">Back</button><button id="defaults">Restore defaults</button>
</section>`);
function fireHint(){const L=[];for(const c of binds.fire){if(!c||c==='Mouse0')continue;const n=bindName(c);if(!L.includes(n))L.push(n)}return L.length?L.join(' / '):''}
const NOTE={low:'Low: the fastest. Less grass and tree detail, plainer paint and water, and no lake reflection in a match.',medium:'Medium: smoother edges, softer shadows, more grass and tree detail, worn paint, and sun through grass, lanterns and shallow water.',high:'High: the sharpest, with the most grass and tree detail, shaded corners, light shafts and moving light under water. For a strong graphics card.'};
const SPEED={auto:'Auto draws 60 frames a second on Low, and up to 120 on Medium and High where the screen can show it.',60:'Draws 60 frames a second, or the nearest even share of this screen’s rate.',120:'Draws 120 frames a second where the screen and computer can, or an even share of the screen’s rate near it.'};
const named=l=>l[0].toUpperCase()+l.slice(1);
const SHOW={look:v=>v.toFixed(2)+'×',aim:v=>v.toFixed(2)+'×',fov:v=>v+'°'};
const LISTEN='Press a key, a mouse button, or the wheel. Esc cancels.';
function listenSay(t){const h=$('#help');h.textContent=t;h.hidden=!t}
function drawBinds(){const box=$('#bindlist');if(!box.childElementCount)box.innerHTML=BIND_ORDER.map(a=>`<div class="set bind" data-row data-help="${BIND_LABEL[a]}. Choose a key, a mouse button, or the wheel."><span>${BIND_LABEL[a]}</span><span class="bindkeys">${[0,1].map(i=>`<button type="button" data-bind="${a}" data-slot="${i}"></button>`).join('')}</span></div>`).join('');
  for(const a of BIND_ORDER)for(const i of[0,1]){const b=box.querySelector(`[data-bind="${a}"][data-slot="${i}"]`);b.textContent=menu.listen&&menu.listen.action===a&&menu.listen.slot===i?'Press a key':bindName(binds[a][i])}
  const clash=bindClash(),warn=$('#bindwarn');warn.hidden=!clash.length;warn.textContent=clash.length?`${clash.map(bindName).join(', ')} ${clash.length>1?'are':'is'} used twice.`:'';
  const mute=$('[data-s=mute]').closest('.set');mute.dataset.help=`Silences the game. ${bindLabel('mute')} does the same at any time.`;
  const fire=fireHint(),note=$('#firenote');note.textContent=`The mouse looks, or drag if the pointer stays free. Crouch while sprinting to slide, or crawl while sprinting to dive. Jump into low cover to vault it.${fire?` ${fire} fires if the pointer stays free.`:''}`}
// Keep more history than the FPS average so late frames stay visible across brief stalls.
const lateLately=[];
function showRate(fps,late,perSecond){lateLately.push(late);while(lateLately.length>5*perSecond)lateLately.shift();$('#fps').textContent=`${fps} FPS, ${lateLately.reduce((a,b)=>a+b)} late`}
function applySettings(){audio?.mix();if(!settings.record)record.ends();record.draw();$('#fps').hidden=!settings.frameRate;
  for(const e of $$('#settings [data-s]')){const k=e.dataset.s,v=settings[k],out=e.nextElementSibling;if(e.type==='checkbox'){e.checked=v;out.textContent=v?'On':'Off'}else{e.value=v;e.style.setProperty('--p',(v-e.min)/(e.max-e.min));out.textContent=SHOW[k]?.(v)??Math.round(v*100)+'%'}}
  for(const b of $$('#graphics button'))b.setAttribute('aria-pressed',b.dataset.v===settings.graphics);$('#graphics [data-v=auto]').textContent='Auto: '+named(quality.auto);
  $('#graphics').dataset.help=(settings.graphics==='auto'?`Auto picked ${named(quality.auto)} for this computer. It lowers sharpness first when frames run late. `:'')+(quality.note?'In matches: ':'')+NOTE[quality.level]+' Players and cover are the same on every level.'+(quality.note??'');
  {const on=petalsFall();$('#petals input').checked=on;$('#petals output').textContent=on?'On':'Off'}
  for(const b of $$('#speed button'))b.setAttribute('aria-pressed',b.dataset.v===settings.speed);$('#speed').dataset.help=SPEED[settings.speed]+(quality.speedNote??'');
  if($('#settings').contains(document.activeElement))menu.help(document.activeElement.closest('.set'));for(const b of $$('#skill button'))b.setAttribute('aria-pressed',+b.dataset.v===settings.skill);for(const b of $$('#vest button'))b.setAttribute('aria-pressed',b.dataset.v===game.vestFor(settings.vest));game.you?.wear(settings.vest);menu.hero?.wear(settings.vest);drawBinds();
  if(!document.documentElement.classList.contains('watching'))try{localStorage.setItem('park-settings',JSON.stringify(settings))}catch{}}  // a private window may refuse to keep them
function toggleMute(){settings.mute=!settings.mute;applySettings()}
function restoreDefaults(){Object.assign(settings,DEFAULTS,{vest:settings.vest,field:settings.field,skill:settings.skill});restoreBinds();quality.choose();applySettings()}
// the keys that work on every screen and in play; says whether the code was one of them
function press(code){if(bound('mute',code)){toggleMute();return true}if(bound('settings',code)){if(app.screen==='settings')menu.back();else menu.settings('sound');return true}return false}
function wheelCode(e){const d=e.deltaY||e.deltaX;return d<0?'WheelUp':d>0?'WheelDown':null}
const SAMPLE={volume:a=>a.fire(0),blasters:a=>a.fire(0),steps:a=>{a.foot('stone',2);setTimeout(()=>a.foot('stone',2),330)},signals:a=>a.horn(.4),music:a=>a.chord(true,'music')};  // heard when a sound slider is let go
for(const e of $$('#settings [data-s]')){const k=e.dataset.s;e.oninput=()=>{settings[k]=e.type==='checkbox'?e.checked:+e.value;applySettings()};if(k in SAMPLE||k==='nature')e.onchange=()=>{wake();SAMPLE[k]?.(audio)}}
for(const[k,v]of Object.entries(FIG.vests)){if(game.vestFor(k)!==k)continue;const b=document.createElement('button'),i=document.createElement('i'),hex=n=>'#'+n.toString(16).padStart(6,'0');b.dataset.v=k;b.title=k[0].toUpperCase()+k.slice(1);b.setAttribute('aria-label',b.title+' vest');i.style.background=`linear-gradient(90deg,${hex(v.hex[0])} 62%,${hex(v.hex[1])} 62%)`;b.append(i);b.onclick=()=>{settings.vest=k;applySettings()};$('#vest').append(b)}
$$('#skill button').forEach(b=>b.onclick=()=>{settings.skill=+b.dataset.v;applySettings()});
$$('#graphics button').forEach(b=>b.onclick=()=>{settings.graphics=b.dataset.v;quality.choose();applySettings()});
$('#petals input').oninput=e=>{settings.petals=e.target.checked?'on':'off';applySettings()};
$$('#speed button').forEach(b=>b.onclick=()=>{settings.speed=b.dataset.v;quality.reset();applySettings()});
$('#defaults').onclick=restoreDefaults;
$('#recsave').onclick=()=>record.save();$('#recforget').onclick=()=>record.forget();$('#recopen').onclick=()=>$('#recin').click();
$('#recin').onchange=async e=>{const f=e.target.files[0];if(!f)return;$('#recnote').textContent=record.read(await f.text())||`${f.name} is open. It holds ${record.opened.rounds.length} ${record.opened.rounds.length===1?'round':'rounds'}.`;e.target.value=''};
for(const b of $$('#menu [data-recsave]'))b.onclick=()=>record.save();
let skipBindClick=false;  // a left-button bind on the listening button must not start listening again on the click that follows
let skipBindMenu=false;  // a right-button bind ends listening before contextmenu arrives, so the flag, not menu.listen, cancels the browser menu
addEventListener('click',e=>{if(!skipBindClick)return;skipBindClick=false;if(e.target.closest?.('[data-bind]')){e.preventDefault();e.stopPropagation()}},true);
$('#bindlist').addEventListener('click',e=>{const b=e.target.closest('[data-bind]');if(!b)return;menu.listen={action:b.dataset.bind,slot:+b.dataset.slot};b.textContent='Press a key';listenSay(LISTEN)});
function takeBind(code){if(!menu.listen)return;if(code==='Escape'){menu.listen=null;listenSay('');drawBinds();menu.help(document.activeElement?.closest('.set'));return}setBind(menu.listen.action,menu.listen.slot,code);menu.listen=null;listenSay('');applySettings();menu.help(document.activeElement?.closest('.set'))}
const mouseCode=e=>'Mouse'+e.button;
addEventListener('mousedown',e=>{if(e.button>2)e.preventDefault();if(!menu.listen){if(app.screen&&e.button)press(mouseCode(e));return}const b=e.target.closest?.('[data-bind]'),on=b&&b.dataset.bind===menu.listen.action&&+b.dataset.slot===menu.listen.slot;if(e.button===0&&!on){menu.listen=null;listenSay('');drawBinds();menu.help(e.target.closest?.('.set'));return}e.preventDefault();if(e.button===0)skipBindClick=true;if(e.button===2)skipBindMenu=true;takeBind(mouseCode(e))},true);
// A key or the wheel belongs to a listening button first, then to the screen that is up. Only what neither takes goes on to the page's own controls, so this file loads before them.
addEventListener('keydown',e=>{if(!menu.listen&&!app.screen)return;e.stopImmediatePropagation();if(menu.listen){e.preventDefault();if(e.repeat)return;if(e.metaKey||e.ctrlKey||e.altKey||/^(Control|Alt|Meta)/.test(e.code)){listenSay('Ctrl, Alt and Command cannot be used. '+LISTEN);return}takeBind(e.code);return}if(!(e.metaKey||e.ctrlKey||e.altKey))menu.key(e)});
addEventListener('wheel',e=>{if(!menu.listen&&!app.screen)return;e.stopImmediatePropagation();const code=wheelCode(e);if(menu.listen){e.preventDefault();if(code)takeBind(code)}else if(code)press(code)},{passive:false});
addEventListener('contextmenu',e=>{if(skipBindMenu||e.target===canvas){e.preventDefault();skipBindMenu=false}});
