'use strict';
function hint(t,ms=6000){const h=$('#hint');h.textContent=t;h.hidden=!t;clearTimeout(hint.t);if(t&&ms)hint.t=setTimeout(()=>h.hidden=true,ms)}
function lockPointer(){if(document.pointerLockElement===canvas){app.locked=true;return}let p;try{p=canvas.requestPointerLock()}catch(e){fallback();return}p?.catch?.(()=>{if(!app.locked)fallback()})}
function fallback(){if(!app.active||app.locked)return;app.free=true;hint(app.mode==='game'?'Drag to look. Enter fires, right button aims.':'Drag to look around. Click the view to try holding the pointer again.',7000)}
function setMenu(on){$('#menu').hidden=!on;$('#menu').classList.toggle('game',app.mode==='game');$('#mwalk').hidden=app.mode!=='walk';$('#mgame').hidden=app.mode!=='game';$('#mzh').textContent=app.mode==='walk'?'樱花园':'花间战';$$('#toggle button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===app.mode));$('#hud').hidden=on||app.mode!=='game';if(on)hint('')}
function start(){if(!app.ready)return;audio??=makeAudio();audio.ctx.resume();app.active=true;app.free=false;openSettings(false);setMenu(false);canvas.focus();lockPointer();if(app.mode==='game')game.enter();else{hint('W A S D to walk. Hold Shift to hurry.');$('#enter').textContent='Back to the park'}}
function pause(){if(!app.active)return;app.active=false;app.keys={};app.mouse=0;gun.q=0;setMenu(true);if(app.mode==='game')$('#play').textContent=game.on?'Back to the match':'Take the field'}
function setMode(m){if(m===app.mode)return;const was=app.active; // keep the pointer: browsers refuse a new lock for a second after one is dropped
  app.mode=m;app.active=false;app.keys={};app.mouse=0;quality.reset();$('#place').style.opacity=0;placeNow=null;if(m==='game')game.show(true);else game.show(false);setMenu(true);if(was)start()}
$('#enter').onclick=start;$('#play').onclick=start;
$$('#toggle button').forEach(b=>b.onclick=()=>{setMode(b.dataset.m);b.blur()});
$$('#skill button').forEach(b=>b.onclick=()=>{$$('#skill button').forEach(x=>x.setAttribute('aria-pressed',x===b));game.skill=+b.dataset.v});
const NOTE={auto:'Auto changes the sharpness by itself to keep the game smooth.',low:'Low is the fastest and the least sharp.',medium:'Medium keeps one sharpness, right for most laptops.',high:'High is the sharpest. A laptop may run it slowly and answer your keys later.'};
const SHOW={look:v=>v.toFixed(2)+'×',aim:v=>v.toFixed(2)+'×',fov:v=>v+'°'};
function applySettings(){audio?.mix();$('#mute').textContent=settings.mute?'Unmute':'Mute';$('#mute').setAttribute('aria-pressed',settings.mute);$('#fps').hidden=!settings.fps;$('#gnote').textContent=NOTE[settings.graphics];
  for(const e of $$('#settings [data-s]')){const k=e.dataset.s,v=settings[k];if(e.type==='checkbox')e.checked=v;else{e.value=v;e.nextElementSibling.textContent=SHOW[k]?.(v)??Math.round(v*100)+'%'}}
  for(const b of $$('#graphics button'))b.setAttribute('aria-pressed',b.dataset.v===settings.graphics);for(const b of $$('#vest button'))b.setAttribute('aria-pressed',b.dataset.v===settings.vest);game.you?.wear(settings.vest);
  try{localStorage.setItem('park-settings',JSON.stringify(settings))}catch{}}  // a private window may refuse to keep them
function toggleMute(){settings.mute=!settings.mute;applySettings()}
function openSettings(on){if(on){pause();if(document.pointerLockElement)document.exitPointerLock()}$('#settings').hidden=!on;$('#open').setAttribute('aria-expanded',on);if(on)$('#settings [data-s]').focus();else if(!app.active)$('#open').focus()}
const SAMPLE={volume:a=>a.fire(0),blasters:a=>a.fire(0),steps:a=>{a.foot('stone',2);setTimeout(()=>a.foot('stone',2),330)},music:a=>a.chord(true)};  // heard when a sound slider is let go
for(const e of $$('#settings [data-s]')){const k=e.dataset.s;e.oninput=()=>{settings[k]=e.type==='checkbox'?e.checked:+e.value;applySettings()};if(k in SAMPLE||k==='nature')e.onchange=()=>{audio??=makeAudio();audio.ctx.resume();SAMPLE[k]?.(audio)}}
for(const[k,v]of Object.entries(FIG.vests)){const b=document.createElement('button'),i=document.createElement('i'),hex=n=>'#'+n.toString(16).padStart(6,'0');b.dataset.v=k;i.style.background=`linear-gradient(90deg,${hex(v.hex[0])} 62%,${hex(v.hex[1])} 62%)`;b.append(i,k[0].toUpperCase()+k.slice(1));b.onclick=()=>{settings.vest=k;applySettings()};$('#vest').append(b)}
$$('#graphics button').forEach(b=>b.onclick=()=>{settings.graphics=b.dataset.v;quality.choose(settings.graphics);applySettings()});
$('#defaults').onclick=()=>{Object.assign(settings,DEFAULTS,{vest:settings.vest});quality.choose(settings.graphics);applySettings()};
$('#open').onclick=()=>openSettings($('#settings').hidden);$('#shut').onclick=()=>openSettings(false);
$('#mute').onclick=e=>{toggleMute();e.target.blur()};
applySettings();
document.addEventListener('pointerlockchange',()=>{const l=document.pointerLockElement===canvas;if(l){app.locked=true;app.free=false;if(!app.active)document.exitPointerLock()}else{const was=app.locked;app.locked=false;if(was&&app.active)pause()}});
document.addEventListener('pointerlockerror',fallback);
addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey)return;const k=e.code;if(!e.repeat){if(k==='KeyM')toggleMute();else if(k==='KeyO')openSettings($('#settings').hidden);else if(k==='Escape'&&!$('#settings').hidden)openSettings(false);else if(k==='KeyG')setMode(app.mode==='walk'?'game':'walk');else if(k==='Escape'&&app.active&&!app.locked)pause();else if(app.active&&app.mode==='game')game.key(k)}
  if(app.active){app.keys[k]=true;if(['Space','Tab','ArrowUp','ArrowDown'].includes(k))e.preventDefault()}});
addEventListener('keyup',e=>{app.keys[e.code]=false});
addEventListener('blur',()=>{app.keys={};app.mouse=0;gun.q=0});
canvas.addEventListener('mousedown',e=>{if(!app.active)return;if(app.locked){app.mouse|=1<<e.button;if(e.button===0)gun.press()}else{app.drag=true;if(e.button===2)app.mouse|=4;else app.click=performance.now()}});
addEventListener('mouseup',e=>{app.mouse&=~(1<<e.button);if(app.drag&&e.button===0&&performance.now()-app.click<180&&app.active&&e.target===canvas)lockPointer();app.drag=false});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('mousemove',e=>{if(!app.active||!(app.locked||app.drag))return;const s=(app.locked?.0021:.0042)*settings.look*(app.mode==='game'?game.lookScale():1);me.yaw-=clamp(e.movementX,-300,300)*s;me.pitch=clamp(me.pitch-clamp(e.movementY,-300,300)*s*(settings.invert?-1:1),-1.5,1.5)});
let touch=null;canvas.addEventListener('touchstart',e=>{touch=e.touches[0]},{passive:true});canvas.addEventListener('touchmove',e=>{const t=e.touches[0];if(touch&&app.active){me.yaw-=(t.clientX-touch.clientX)*.005;me.pitch=clamp(me.pitch-(t.clientY-touch.clientY)*.005,-1.5,1.5)}touch=t},{passive:true});
