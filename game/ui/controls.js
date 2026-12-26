'use strict';
function hint(t,ms=6000){const h=$('#hint');h.textContent=t;h.hidden=!t;clearTimeout(hint.t);if(t&&ms)hint.t=setTimeout(()=>h.hidden=true,ms)}
let lockRetry=false;  // a refused raw lock is retried without it, so pointerlockerror must not drop to drag yet
function askLock(raw){let p;try{p=raw?canvas.requestPointerLock({unadjustedMovement:true}):canvas.requestPointerLock()}catch(e){return Promise.reject(e)}return p&&p.then?p:Promise.resolve()}
function lockPointer(){if(document.pointerLockElement===canvas){app.locked=true;return}const raw=!!settings.rawMouse;lockRetry=raw;askLock(raw).then(()=>{lockRetry=false;if(document.pointerLockElement===canvas)app.locked=true}).catch(()=>{if(!app.active||app.locked||document.pointerLockElement===canvas){lockRetry=false;return}if(!raw){lockRetry=false;fallback();return}askLock(false).then(()=>{lockRetry=false;if(document.pointerLockElement===canvas)app.locked=true}).catch(()=>{lockRetry=false;if(!app.locked)fallback()})})}
function fireHint(){const L=[];for(const c of binds.fire){if(!c||c==='Mouse0')continue;const n=bindName(c);if(!L.includes(n))L.push(n)}return L.length?L.join(' / '):''}
function fallback(){if(!app.active||app.locked)return;app.free=true;const fire=fireHint();hint(app.mode==='game'?`Click the view to hold the mouse again, or drag to look.${fire?` ${fire} fires.`:''} ${bindLabel('aim')} aims.`:'Drag to look around. Click the view to try holding the pointer again.',7000)}
const NOTE={low:'Low: the fastest. Less grass and tree detail, plainer paint and water, and no lake reflection in a match.',medium:'Medium: smoother edges, softer shadows, more grass, petals and tree detail, worn paint, and sun through grass, lanterns and shallow water.',high:'High: the sharpest, with the most grass, petals and tree detail, shaded corners, light shafts and moving light under water. For a strong graphics card.'};
const SPEED={auto:'Auto draws 60 frames a second on Low, and up to 120 on Medium and High where the screen can show it.',60:'Draws 60 frames a second, or the nearest even share of this screen’s rate.',120:'Draws 120 frames a second where the screen and computer can, or an even share of the screen’s rate near it.'};
const named=l=>l[0].toUpperCase()+l.slice(1);
const SHOW={look:v=>v.toFixed(2)+'×',aim:v=>v.toFixed(2)+'×',fov:v=>v+'°'};
const LISTEN='Press a key, a mouse button, or the wheel. Esc cancels.';
function listenSay(t){const h=$('#help');h.textContent=t;h.hidden=!t}
function drawBinds(){const box=$('#bindlist');if(!box.childElementCount)box.innerHTML=BIND_ORDER.map(a=>`<div class="set bind" data-row data-help="${BIND_LABEL[a]}. Choose a key, a mouse button, or the wheel."><span>${BIND_LABEL[a]}</span><span class="bindkeys">${[0,1].map(i=>`<button type="button" data-bind="${a}" data-slot="${i}"></button>`).join('')}</span></div>`).join('');
  for(const a of BIND_ORDER)for(const i of[0,1]){const b=box.querySelector(`[data-bind="${a}"][data-slot="${i}"]`);b.textContent=menu.listen&&menu.listen.action===a&&menu.listen.slot===i?'Press a key':bindName(binds[a][i])}
  const clash=bindClash(),warn=$('#bindwarn');warn.hidden=!clash.length;warn.textContent=clash.length?`${clash.map(bindName).join(', ')} ${clash.length>1?'are':'is'} used twice.`:'';
  const mute=$('[data-s=mute]').closest('.set');mute.dataset.help=`Silences the game. ${bindLabel('mute')} does the same at any time.`;
  const fire=fireHint(),note=$('#firenote');note.textContent=`The mouse looks, or drag if the pointer stays free. Crouch while sprinting to slide.${fire?` ${fire} fires if the pointer stays free.`:''}`}
function applySettings(){audio?.mix();$('#fps').hidden=!settings.frameRate;
  for(const e of $$('#settings [data-s]')){const k=e.dataset.s,v=settings[k],out=e.nextElementSibling;if(e.type==='checkbox'){e.checked=v;out.textContent=v?'On':'Off'}else{e.value=v;e.style.setProperty('--p',(v-e.min)/(e.max-e.min));out.textContent=SHOW[k]?.(v)??Math.round(v*100)+'%'}}
  for(const b of $$('#graphics button'))b.setAttribute('aria-pressed',b.dataset.v===settings.graphics);$('#graphics [data-v=auto]').textContent='Auto: '+named(quality.auto);
  $('#graphics').dataset.help=(settings.graphics==='auto'?`Auto picked ${named(quality.auto)} for this computer. It lowers sharpness first when frames run late. `:'')+NOTE[quality.level]+' Players and cover are the same on every level.';
  for(const b of $$('#speed button'))b.setAttribute('aria-pressed',b.dataset.v===settings.speed);$('#speed').dataset.help=SPEED[settings.speed];
  if($('#settings').contains(document.activeElement))menu.help(document.activeElement.closest('.set'));for(const b of $$('#vest button'))b.setAttribute('aria-pressed',b.dataset.v===settings.vest);game.you?.wear(settings.vest);menu.hero?.wear(settings.vest);drawBinds();
  try{localStorage.setItem('park-settings',JSON.stringify(settings))}catch{}}  // a private window may refuse to keep them
function toggleMute(){settings.mute=!settings.mute;applySettings()}
function restoreDefaults(){Object.assign(settings,DEFAULTS,{vest:settings.vest,field:settings.field});restoreBinds();quality.choose();applySettings()}
function press(code){if(bound('mute',code)){toggleMute();return}if(bound('settings',code)){if(app.screen==='settings')menu.back();else menu.settings('sound');return}if(app.active&&app.mode==='game')game.key(code)}
function wheelCode(e){const d=e.deltaY||e.deltaX;return d<0?'WheelUp':d>0?'WheelDown':null}
const SAMPLE={volume:a=>a.fire(0),blasters:a=>a.fire(0),steps:a=>{a.foot('stone',2);setTimeout(()=>a.foot('stone',2),330)},music:a=>a.chord(true)};  // heard when a sound slider is let go
for(const e of $$('#settings [data-s]')){const k=e.dataset.s;e.oninput=()=>{settings[k]=e.type==='checkbox'?e.checked:+e.value;applySettings()};if(k in SAMPLE||k==='nature')e.onchange=()=>{wake();SAMPLE[k]?.(audio)}}
for(const[k,v]of Object.entries(FIG.vests)){const b=document.createElement('button'),i=document.createElement('i'),hex=n=>'#'+n.toString(16).padStart(6,'0');b.dataset.v=k;b.title=k[0].toUpperCase()+k.slice(1);b.setAttribute('aria-label',b.title+' vest');i.style.background=`linear-gradient(90deg,${hex(v.hex[0])} 62%,${hex(v.hex[1])} 62%)`;b.append(i);b.onclick=()=>{settings.vest=k;applySettings()};$('#vest').append(b)}
$$('#graphics button').forEach(b=>b.onclick=()=>{settings.graphics=b.dataset.v;quality.choose();applySettings()});
$$('#speed button').forEach(b=>b.onclick=()=>{settings.speed=b.dataset.v;quality.reset();applySettings()});
$('#defaults').onclick=restoreDefaults;
let skipBindClick=false;  // a left-button bind on the listening button must not start listening again on the click that follows
let skipBindMenu=false;  // a right-button bind ends listening before contextmenu arrives, so the flag, not menu.listen, cancels the browser menu
addEventListener('click',e=>{if(!skipBindClick)return;skipBindClick=false;if(e.target.closest?.('[data-bind]')){e.preventDefault();e.stopPropagation()}},true);
$('#bindlist').addEventListener('click',e=>{const b=e.target.closest('[data-bind]');if(!b)return;menu.listen={action:b.dataset.bind,slot:+b.dataset.slot};b.textContent='Press a key';listenSay(LISTEN)});
applySettings();
document.addEventListener('pointerlockchange',()=>{const l=document.pointerLockElement===canvas;if(l){app.locked=true;app.free=false;lockRetry=false;if(!app.active)document.exitPointerLock()}else{const was=app.locked;app.locked=false;if(was&&app.active)menu.pause()}});
document.addEventListener('pointerlockerror',()=>{if(!lockRetry)fallback()});
function takeBind(code){if(!menu.listen)return;if(code==='Escape'){menu.listen=null;listenSay('');drawBinds();menu.help(document.activeElement?.closest('.set'));return}setBind(menu.listen.action,menu.listen.slot,code);menu.listen=null;listenSay('');applySettings();menu.help(document.activeElement?.closest('.set'))}
addEventListener('keydown',e=>{if(menu.listen){e.preventDefault();if(e.repeat)return;if(e.metaKey||e.ctrlKey||e.altKey||/^(Control|Alt|Meta)/.test(e.code)){listenSay('Ctrl, Alt and Command cannot be used. '+LISTEN);return}takeBind(e.code);return}if(e.metaKey||e.ctrlKey||e.altKey)return;const k=e.code;if(app.screen){menu.key(e);return}if(!e.repeat){if(k==='Escape'&&app.active&&!app.locked)menu.pause();else press(k)}
  if(app.active){app.keys[k]=true;if(['Space','Tab','ArrowUp','ArrowDown'].includes(k)||actionOf(k))e.preventDefault()}});
addEventListener('keyup',e=>{app.keys[e.code]=false});
addEventListener('blur',()=>{app.keys={};app.mouse=0;app.wheel=null;gun.q=0});
const mouseCode=e=>'Mouse'+e.button;
addEventListener('mousedown',e=>{if(e.button>2)e.preventDefault();if(!menu.listen){if(app.screen&&e.button)press(mouseCode(e));return}const b=e.target.closest?.('[data-bind]'),on=b&&b.dataset.bind===menu.listen.action&&+b.dataset.slot===menu.listen.slot;if(e.button===0&&!on){menu.listen=null;listenSay('');drawBinds();menu.help(e.target.closest?.('.set'));return}e.preventDefault();if(e.button===0)skipBindClick=true;if(e.button===2)skipBindMenu=true;takeBind(mouseCode(e))},true);
canvas.addEventListener('mousedown',e=>{if(menu.listen)return;if(!app.active)return;if(app.locked){app.mouse|=1<<e.button;press(mouseCode(e))}else{app.drag=true;if(e.button===0)app.click=performance.now();else{app.mouse|=1<<e.button;press(mouseCode(e))}}});
addEventListener('mouseup',e=>{if(e.button>2)e.preventDefault();app.mouse&=~(1<<e.button);if(app.drag&&e.button===0&&performance.now()-app.click<180&&app.active&&e.target===canvas)lockPointer();app.drag=false});
addEventListener('contextmenu',e=>{if(skipBindMenu||e.target===canvas){e.preventDefault();skipBindMenu=false}});
addEventListener('wheel',e=>{const code=wheelCode(e);if(menu.listen){e.preventDefault();if(code)takeBind(code);return}if(app.screen){if(code)press(code);return}if(!app.active)return;e.preventDefault();if(!code)return;app.wheel=code;clearTimeout(app.wheelT);app.wheelT=setTimeout(()=>{if(app.wheel===code)app.wheel=null},80);press(code)},{passive:false});
addEventListener('mousemove',e=>{if(!app.active||!(app.locked||app.drag))return;const s=(app.locked?.0021:.0042)*settings.look*(app.mode==='game'?game.lookScale():1);me.yaw-=clamp(e.movementX,-300,300)*s;me.pitch=clamp(me.pitch-clamp(e.movementY,-300,300)*s*(settings.invert?-1:1),-1.5,1.5)});
let touch=null;canvas.addEventListener('touchstart',e=>{touch=e.touches[0]},{passive:true});canvas.addEventListener('touchmove',e=>{const t=e.touches[0];if(touch&&app.active){me.yaw-=(t.clientX-touch.clientX)*.005;me.pitch=clamp(me.pitch-(t.clientY-touch.clientY)*.005,-1.5,1.5)}touch=t},{passive:true});
