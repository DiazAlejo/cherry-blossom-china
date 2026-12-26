'use strict';
function hint(t,ms=6000){const h=$('#hint');h.textContent=t;h.hidden=!t;clearTimeout(hint.t);if(t&&ms)hint.t=setTimeout(()=>h.hidden=true,ms)}
function lockPointer(){if(document.pointerLockElement===canvas){app.locked=true;return}let p;try{p=canvas.requestPointerLock()}catch(e){fallback();return}p?.catch?.(()=>{if(!app.locked)fallback()})}
function fallback(){if(!app.active||app.locked)return;app.free=true;hint(app.mode==='game'?'Click the view to hold the mouse again, or drag to look. Enter fires, right button aims.':'Drag to look around. Click the view to try holding the pointer again.',7000)}
const NOTE={low:'Low: the fastest. Less grass and tree detail, and no lake reflection in a match.',medium:'Medium: smoother edges, softer shadows, more grass, petals and tree detail.',high:'High: the sharpest, with the most grass, petals and tree detail. For a strong graphics card.'};
const SPEED={auto:'Auto draws 60 frames a second on Low, and up to 120 on Medium and High where the screen can show it.',60:'Draws 60 frames a second, or the nearest even share of this screen’s rate.',120:'Draws 120 frames a second where the screen and computer can, or an even share of the screen’s rate near it.'};
const named=l=>l[0].toUpperCase()+l.slice(1);
const SHOW={look:v=>v.toFixed(2)+'×',aim:v=>v.toFixed(2)+'×',fov:v=>v+'°'};
function applySettings(){audio?.mix();$('#fps').hidden=!settings.frameRate;
  for(const e of $$('#settings [data-s]')){const k=e.dataset.s,v=settings[k],out=e.nextElementSibling;if(e.type==='checkbox'){e.checked=v;out.textContent=v?'On':'Off'}else{e.value=v;e.style.setProperty('--p',(v-e.min)/(e.max-e.min));out.textContent=SHOW[k]?.(v)??Math.round(v*100)+'%'}}
  for(const b of $$('#graphics button'))b.setAttribute('aria-pressed',b.dataset.v===settings.graphics);$('#graphics [data-v=auto]').textContent='Auto: '+named(quality.auto);
  $('#graphics').dataset.help=(settings.graphics==='auto'?`Auto picked ${named(quality.auto)} for this computer. It lowers sharpness first when frames run late. `:'')+NOTE[quality.level]+' Players and cover are the same on every level.';
  for(const b of $$('#speed button'))b.setAttribute('aria-pressed',b.dataset.v===settings.speed);$('#speed').dataset.help=SPEED[settings.speed];
  if($('#settings').contains(document.activeElement))menu.help(document.activeElement.closest('.set'));for(const b of $$('#vest button'))b.setAttribute('aria-pressed',b.dataset.v===settings.vest);game.you?.wear(settings.vest);menu.hero?.wear(settings.vest);
  try{localStorage.setItem('park-settings',JSON.stringify(settings))}catch{}}  // a private window may refuse to keep them
function toggleMute(){settings.mute=!settings.mute;applySettings()}
function restoreDefaults(){Object.assign(settings,DEFAULTS,{vest:settings.vest,field:settings.field});quality.choose();applySettings()}
const SAMPLE={volume:a=>a.fire(0),blasters:a=>a.fire(0),steps:a=>{a.foot('stone',2);setTimeout(()=>a.foot('stone',2),330)},music:a=>a.chord(true)};  // heard when a sound slider is let go
for(const e of $$('#settings [data-s]')){const k=e.dataset.s;e.oninput=()=>{settings[k]=e.type==='checkbox'?e.checked:+e.value;applySettings()};if(k in SAMPLE||k==='nature')e.onchange=()=>{wake();SAMPLE[k]?.(audio)}}
for(const[k,v]of Object.entries(FIG.vests)){const b=document.createElement('button'),i=document.createElement('i'),hex=n=>'#'+n.toString(16).padStart(6,'0');b.dataset.v=k;b.title=k[0].toUpperCase()+k.slice(1);b.setAttribute('aria-label',b.title+' vest');i.style.background=`linear-gradient(90deg,${hex(v.hex[0])} 62%,${hex(v.hex[1])} 62%)`;b.append(i);b.onclick=()=>{settings.vest=k;applySettings()};$('#vest').append(b)}
$$('#graphics button').forEach(b=>b.onclick=()=>{settings.graphics=b.dataset.v;quality.choose();applySettings()});
$$('#speed button').forEach(b=>b.onclick=()=>{settings.speed=b.dataset.v;quality.reset();applySettings()});
$('#defaults').onclick=restoreDefaults;
applySettings();
document.addEventListener('pointerlockchange',()=>{const l=document.pointerLockElement===canvas;if(l){app.locked=true;app.free=false;if(!app.active)document.exitPointerLock()}else{const was=app.locked;app.locked=false;if(was&&app.active)menu.pause()}});
document.addEventListener('pointerlockerror',fallback);
addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey)return;const k=e.code;if(app.screen){menu.key(e);return}if(!e.repeat){if(k==='KeyM')toggleMute();else if(k==='KeyO')menu.settings('sound');else if(k==='Escape'&&app.active&&!app.locked)menu.pause();else if(app.active&&app.mode==='game')game.key(k)}
  if(app.active){app.keys[k]=true;if(['Space','Tab','ArrowUp','ArrowDown'].includes(k))e.preventDefault()}});
addEventListener('keyup',e=>{app.keys[e.code]=false});
addEventListener('blur',()=>{app.keys={};app.mouse=0;gun.q=0});
canvas.addEventListener('mousedown',e=>{if(!app.active)return;if(app.locked){app.mouse|=1<<e.button;if(e.button===0)gun.press()}else{app.drag=true;if(e.button===2)app.mouse|=4;else app.click=performance.now()}});
addEventListener('mouseup',e=>{app.mouse&=~(1<<e.button);if(app.drag&&e.button===0&&performance.now()-app.click<180&&app.active&&e.target===canvas)lockPointer();app.drag=false});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('mousemove',e=>{if(!app.active||!(app.locked||app.drag))return;const s=(app.locked?.0021:.0042)*settings.look*(app.mode==='game'?game.lookScale():1);me.yaw-=clamp(e.movementX,-300,300)*s;me.pitch=clamp(me.pitch-clamp(e.movementY,-300,300)*s*(settings.invert?-1:1),-1.5,1.5)});
let touch=null;canvas.addEventListener('touchstart',e=>{touch=e.touches[0]},{passive:true});canvas.addEventListener('touchmove',e=>{const t=e.touches[0];if(touch&&app.active){me.yaw-=(t.clientX-touch.clientX)*.005;me.pitch=clamp(me.pitch-(t.clientY-touch.clientY)*.005,-1.5,1.5)}touch=t},{passive:true});
