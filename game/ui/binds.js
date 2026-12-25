'use strict';
// One saved table of the keys and mouse choices the park and the match read. Defaults keep the old pairs: WASD with the arrows, both Shifts, click with Enter.
const BIND_DEFAULTS={
  forward:['KeyW','ArrowUp'],back:['KeyS','ArrowDown'],left:['KeyA','ArrowLeft'],right:['KeyD','ArrowRight'],
  sprint:['ShiftLeft','ShiftRight'],jump:['Space'],crouch:['KeyC'],kneel:['KeyX'],prone:['KeyZ'],
  leanLeft:['KeyQ'],leanRight:['KeyE'],reload:['KeyR'],climb:['KeyF'],
  gun1:['Digit1'],gun2:['Digit2'],gun3:['Digit3'],fire:['Mouse0','Enter'],aim:['Mouse2'],
  mute:['KeyM'],settings:['KeyO']};
const BIND_LABEL={
  forward:'Move forward',back:'Move back',left:'Move left',right:'Move right',sprint:'Sprint or hurry',
  jump:'Jump or get up',crouch:'Crouch or slide',kneel:'Kneel',prone:'Crawl',leanLeft:'Lean left',leanRight:'Lean right',
  reload:'Swap magazine',climb:'Climb to their bell',gun1:'First blaster',gun2:'Second blaster',gun3:'Third blaster',
  fire:'Fire',aim:'Aim down sights',mute:'Mute',settings:'Settings'};
const BIND_ORDER=Object.keys(BIND_DEFAULTS);
const binds={};
const copyBinds=src=>{for(const k of BIND_ORDER)binds[k]=(src[k]??BIND_DEFAULTS[k]).slice()};
copyBinds(BIND_DEFAULTS);
try{const o=JSON.parse(localStorage.getItem('park-binds'));if(o&&typeof o==='object')for(const k of BIND_ORDER)if(Array.isArray(o[k])&&o[k].every(c=>typeof c==='string'&&c))binds[k]=o[k].slice(0,2)}catch{}  // nothing saved yet, or a browser that keeps nothing
function saveBinds(){try{localStorage.setItem('park-binds',JSON.stringify(binds))}catch{}}  // a private window may refuse to keep them
function restoreBinds(){copyBinds(BIND_DEFAULTS);saveBinds()}
const mouseBit=c=>c.startsWith('Mouse')?1<<+c.slice(5):0;
const held=a=>(binds[a]||[]).some(c=>c==='WheelUp'||c==='WheelDown'?app.wheel===c:c.startsWith('Mouse')?!!(app.mouse&mouseBit(c)):!!app.keys[c]);
const bound=(a,code)=>(binds[a]||[]).includes(code);
function bindName(code){
  if(!code)return'—';
  if(code.startsWith('Key'))return code.slice(3);
  if(code.startsWith('Digit'))return code.slice(5);
  if(code==='Space')return'Space';
  if(code==='ShiftLeft'||code==='ShiftRight')return'Shift';
  if(code==='ControlLeft'||code==='ControlRight')return'Ctrl';
  if(code==='AltLeft'||code==='AltRight')return'Alt';
  if(code==='ArrowUp')return'↑';if(code==='ArrowDown')return'↓';if(code==='ArrowLeft')return'←';if(code==='ArrowRight')return'→';
  if(code==='Enter')return'Enter';if(code==='Tab')return'Tab';if(code==='Escape')return'Esc';
  if(code==='Mouse0')return'Click';if(code==='Mouse1')return'Middle click';if(code==='Mouse2')return'Right click';
  if(code==='Mouse3')return'Side button';if(code==='Mouse4')return'Side button 2';
  if(code==='WheelUp')return'Wheel up';if(code==='WheelDown')return'Wheel down';
  return code}
function bindLabel(a){const L=(binds[a]||[]).filter(Boolean).map(bindName);return L.length?L.join(' / '):'—'}
function bindClash(){const seen={},hit=[];for(const a of BIND_ORDER)for(const c of binds[a]){if(!c)continue;if(seen[c]&&!hit.includes(c))hit.push(c);seen[c]=a}return hit}
function actionOf(code){for(const a of BIND_ORDER)if(binds[a].includes(code))return a}
function setBind(action,slot,code){if(!BIND_DEFAULTS[action]||!code||code==='Escape')return;const row=(binds[action]||[]).slice();while(row.length<=slot)row.push('');row[slot]=code;binds[action]=row.filter((c,i,A)=>c&&A.indexOf(c)===i).slice(0,2);if(!binds[action].length)binds[action]=[''];saveBinds()}
