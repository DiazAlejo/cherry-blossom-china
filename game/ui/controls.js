'use strict';
function hint(t,ms=6000){const h=$('#hint');h.textContent=t;h.hidden=!t;clearTimeout(hint.t);if(t&&ms)hint.t=setTimeout(()=>h.hidden=true,ms)}
let lockRetry=false;  // a refused raw lock is retried without it, so pointerlockerror must not drop to drag yet
function lockPointer(){if(document.pointerLockElement===canvas){app.locked=true;return}const raw=!!settings.rawMouse;lockRetry=raw;askLock(raw).then(()=>{lockRetry=false;if(document.pointerLockElement===canvas)app.locked=true}).catch(()=>{if(!app.active||app.locked||document.pointerLockElement===canvas){lockRetry=false;return}if(!raw){lockRetry=false;fallback();return}askLock(false).then(()=>{lockRetry=false;if(document.pointerLockElement===canvas)app.locked=true}).catch(()=>{lockRetry=false;if(!app.locked)fallback()})})}
function fallback(){if(!app.active||app.locked)return;app.free=true;const fire=fireHint();hint(app.mode==='game'?`Click the view to hold the mouse again, or drag to look.${fire?` ${fire} fires.`:''} ${bindLabel('aim')} aims.`:'Drag to look around. Click the view to try holding the pointer again.',7000)}
document.addEventListener('pointerlockchange',()=>{const l=document.pointerLockElement===canvas;if(l){app.locked=true;app.free=false;lockRetry=false;if(!app.active)document.exitPointerLock()}else{const was=app.locked;app.locked=false;if(was&&app.active)menu.pause()}});
document.addEventListener('pointerlockerror',()=>{if(!lockRetry)fallback()});
// the keys and buttons held now, for whoever moves or shoots
const mouseBit=c=>c.startsWith('Mouse')?1<<+c.slice(5):0;
const held=a=>(binds[a]||[]).some(c=>c==='WheelUp'||c==='WheelDown'?app.wheel===c:c.startsWith('Mouse')?!!(app.mouse&mouseBit(c)):!!app.keys[c]);
function playPress(code){
  // Esc only pauses, and the wheel turns too easily by accident to count as a key
  const skipped=code!=='Escape'&&!code.startsWith('Wheel')&&app.active&&replay.skip();
  if(!press(code)&&!skipped&&app.active&&app.mode==='game')game.key(code)}
addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey)return;const k=e.code;if(!e.repeat){if(k==='Escape'&&app.active&&!app.locked)menu.pause();else playPress(k)}
  if(app.active){app.keys[k]=true;if(['Space','Tab','ArrowUp','ArrowDown'].includes(k)||actionOf(k))e.preventDefault()}});
addEventListener('keyup',e=>{app.keys[e.code]=false});
addEventListener('blur',()=>{app.keys={};app.mouse=0;app.wheel=null;gun.q=0});
canvas.addEventListener('mousedown',e=>{if(menu.listen)return;if(!app.active)return;if(app.locked){app.mouse|=1<<e.button;playPress(mouseCode(e))}else{app.drag=true;if(e.button===0){app.click=performance.now();replay.skip()}else{app.mouse|=1<<e.button;playPress(mouseCode(e))}}});
addEventListener('mouseup',e=>{if(e.button>2)e.preventDefault();app.mouse&=~(1<<e.button);if(app.drag&&e.button===0&&performance.now()-app.click<180&&app.active&&e.target===canvas)lockPointer();app.drag=false});
addEventListener('wheel',e=>{const code=wheelCode(e);if(!app.active)return;e.preventDefault();if(!code)return;app.wheel=code;clearTimeout(app.wheelT);app.wheelT=setTimeout(()=>{if(app.wheel===code)app.wheel=null},80);playPress(code)},{passive:false});
addEventListener('mousemove',e=>{if(!app.active||!(app.locked||app.drag))return;const s=(app.locked?.0021:.0042)*settings.look*(app.mode==='game'?game.lookScale():1);me.yaw-=clamp(e.movementX,-300,300)*s;me.pitch=clamp(me.pitch-clamp(e.movementY,-300,300)*s*(settings.invert?-1:1),-1.5,1.5)});
let touch=null;canvas.addEventListener('touchstart',e=>{touch=e.touches[0]},{passive:true});canvas.addEventListener('touchmove',e=>{const t=e.touches[0];if(touch&&app.active){me.yaw-=(t.clientX-touch.clientX)*.005;me.pitch=clamp(me.pitch-(t.clientY-touch.clientY)*.005,-1.5,1.5)}touch=t},{passive:true});
