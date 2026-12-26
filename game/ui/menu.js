'use strict';
/* ================= title, pause, result and settings screens ================= */
function wake(){audio??=makeAudio();audio.ctx.resume()}  // a browser starts sound only from a click or a key
const HINTS={title:[['↑↓','Select'],['Enter','Confirm']],pause:[['↑↓','Select'],['Enter','Confirm'],['Esc','Resume']],result:[['↑↓','Select'],['Enter','Confirm']],settings:[['↑↓','Select'],['← →','Change'],['R','Restore defaults'],['Esc','Back']]};
// where the soldier stands and where the camera looks from, on open ground: no cover may stand between the two
const[HX,HZ]=MAP.menu,HERO={x:4.25+HX,z:5.5+HZ,yaw:PI+.35},EYEPOINT=new V3(3.45+HX,1.45,9.1+HZ),AIM=new V3(3.25+HX,1.12,5.5+HZ);
const menu={hero:null,from:'title',since:0,
 get root(){return app.screen&&$('#'+app.screen)},
 show(name){const was=app.screen,listening=this.listen;app.screen=name;app.active=false;app.keys={};app.mouse=0;app.wheel=null;this.listen=null;if(listening)drawBinds();gun.q=0;this.since=performance.now();if(!was)this.stage(true);
  $('#menu').hidden=false;$('#menu').dataset.screen=name;for(const s of $$('#menu .screen'))s.hidden=s.id!==name;$('#hud').hidden=true;$('#pausebtn').hidden=true;hint('');$('#place').style.opacity=0;placeNow=null;
  $('#keys').innerHTML=HINTS[name].map(([k,t])=>`<span><kbd>${k}</kbd>${t}</span>`).join('');
  this.quiet=true;(name==='settings'?$('#settings [aria-selected=true]'):$(`#${name} .primary`)).focus({preventScroll:true});this.quiet=false},
 hide(){if(!app.screen)return;app.screen=null;this.stage(false);$('#menu').hidden=true;document.activeElement?.blur()},
 // the match's own figures and darts leave the picture while a menu is up, and come back as they were
 stage(on){game.chars.forEach(c=>c.setAside(on));
  this.hero?.show(on);gate.visible=on||app.mode==='game';dartI.visible=trailI.visible=!on&&app.mode==='game'},
 view(dt){const h=this.hero,t=U.uTime.value;Object.assign(h,HERO,{ready:.25,land:.04+.04*sin(t*1.6)});h.pose(dt);
  cam.position.set(EYEPOINT.x+sin(t*.11)*.16,EYEPOINT.y+sin(t*.07)*.04,EYEPOINT.z);cam.rotation.set(0,0,0);cam.lookAt(AIM);
  // a narrow window turns the camera back onto the soldier, who otherwise stands off the right edge
  const a=cam.aspect;if(a<1.5)cam.rotateY(-(1.5-a)*.3);setFov(40);return fieldView(4,null,1)},
 ready(){$('#enter').disabled=$('#hub').disabled=$('#play').disabled=false;$('#play').textContent='Play match';this.show('title');
  if(picked!==null)$('#field [aria-pressed=true]').focus()},
 mode(m){if(m===app.mode)return;  // leaving a match puts the walker back where they stood, so only a real change may run it
  app.mode=m;quality.reset();game.show(m==='game')},
 resume(){this.hide();app.active=true;app.free=false;$('#hud').hidden=app.mode!=='game';$('#pausebtn').hidden=false;canvas.focus();lockPointer()},
 play(){if(!app.ready)return;this.hide();this.mode('game');game.start();this.resume()},
 walk(){if(!app.ready)return;this.hide();this.mode('walk');this.resume();hint(`${bindName(binds.forward[0])} ${bindName(binds.left[0])} ${bindName(binds.back[0])} ${bindName(binds.right[0])} to walk. Hold ${bindLabel('sprint')} to hurry.`)},
 pause(){if(!app.active)return;const match=app.mode==='game';$('#standing').textContent=match?`Lantern Foxes ${game.score[0]} · Stone Herons ${game.score[1]}`:'Cherry Blossom China';$('#quitnote').hidden=!match;this.show('pause');if(document.pointerLockElement)document.exitPointerLock()},
 quit(){this.hide();if(app.mode==='game'){game.end();this.mode('walk')}this.show('title')},
 result(){const[a,b]=game.score;$('#verdict').textContent=a>b?'Victory':'Defeat';$('#result .final .a').textContent=a;$('#result .final .b').textContent=b;this.show('result');if(document.pointerLockElement)document.exitPointerLock()},
 settings(tab){if(!app.ready)return;if(app.active)this.pause();if(app.screen!=='settings')this.from=app.screen??'title';this.tab(tab);this.show('settings')},
 back(){this.show(this.from)},
 tab(name){if(this.listen){this.listen=null;drawBinds()}for(const b of $$('#settings [data-tab]')){const on=b.dataset.tab===name;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1}for(const p of $$('#settings [data-panel]'))p.hidden=p.dataset.panel!==name;$('#help').textContent='';$('#help').hidden=true},
 help(row){if(this.listen)return;const t=row?.dataset.help??'';$('#help').textContent=t;$('#help').hidden=!t},
 rows(){return[...this.root.querySelectorAll('[data-row]')].filter(r=>!r.closest('[hidden]')&&!this.entry(r)?.disabled)},
 entry(row){return row.matches('button,input')?row:row.querySelector('input,[aria-pressed=true],[aria-selected=true],button')},
 move(step){const L=this.rows(),i=L.findIndex(r=>r.contains(document.activeElement)),r=L[i<0?0:(i+step+L.length)%L.length];if(r)this.entry(r).focus()},
 key(e){const k=e.code,at=document.activeElement;wake();
  // a key still held from the match must not press the screen that just appeared
  if(e.repeat&&(k==='Enter'||k==='Space')){e.preventDefault();return}
  if(k==='ArrowUp'||k==='ArrowDown'){e.preventDefault();this.move(k==='ArrowUp'?-1:1)}
  else if(k==='ArrowLeft'||k==='ArrowRight'){const g=at?.closest('.choice,.tabs');if(!g)return;e.preventDefault();const L=[...g.querySelectorAll('button')],b=L[clamp(L.indexOf(at)+(k==='ArrowLeft'?-1:1),0,L.length-1)];if(b!==at){b.focus();this.arrowing=true;b.click();this.arrowing=false}}
  else if(k==='Enter'){if(at?.type==='checkbox'){e.preventDefault();at.click()}else if(!this.root.contains(at)){e.preventDefault();this.root.querySelector('.primary')?.click()}}
  else if(e.repeat)return;
  else if(k==='Escape'){if(app.screen==='settings'){audio.menu('back');this.back()}else if(app.screen==='pause'&&performance.now()-this.since>200){audio.menu('back');this.resume()}}  // the Esc that freed the pointer may arrive just after it paused
  else if(bound('mute',k))toggleMute();
  else if(bound('settings',k)){if(app.screen==='settings')this.back();else this.settings('sound')}
  else if(k==='KeyR'&&app.screen==='settings')restoreDefaults()}};
$('#play').onclick=()=>menu.play();$('#enter').onclick=()=>menu.walk();$('#hub').onclick=()=>{location.href='hub.html#walk'};$('#again').onclick=()=>menu.play();$('#resume').onclick=()=>menu.resume();$('#back').onclick=()=>menu.back();$('#pausebtn').onclick=()=>menu.pause();
for(const b of $$('#menu .quit'))b.onclick=()=>menu.quit();
for(const b of $$('#menu [data-open]'))b.onclick=()=>menu.settings(b.dataset.open);
for(const b of $$('#settings [data-tab]'))b.onclick=()=>menu.tab(b.dataset.tab);
// The world is built once, around the field, so another field loads the page again; what was chosen here comes back with it.
// Arrows pass over fields on the way to one, so they load only after a pause or on leaving the row.
let picked=null,picking=0;
try{picked=sessionStorage.getItem('field-picked');sessionStorage.removeItem('field-picked')}catch{}  // a browser that keeps nothing
function loadField(){clearTimeout(picking);picking=0;if(settings.field===MAP.id)return;try{sessionStorage.setItem('field-picked',game.skill)}catch{}location.reload()}
for(const{id,name}of NetShared.MAPS){const b=document.createElement('button');b.dataset.v=id;b.textContent=name;b.setAttribute('aria-pressed',id===MAP.id);b.disabled=!!ROOM_FIELD;
  b.onclick=()=>{settings.field=id;applySettings();$$('#field button').forEach(x=>x.setAttribute('aria-pressed',x===b));clearTimeout(picking);if(menu.arrowing)picking=setTimeout(loadField,700);else loadField()};$('#field').append(b)}
if(picked!==null){game.skill=+picked;$$('#skill button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.v===picked))}
$$('#skill button').forEach(b=>b.onclick=()=>{$$('#skill button').forEach(x=>x.setAttribute('aria-pressed',x===b));game.skill=+b.dataset.v});
// one highlight at a time, as in a game: the pointer takes the selection with it
$('#menu').addEventListener('pointerover',e=>{const c=e.target.closest('.item,.set');if(!c||c.disabled||c.contains(document.activeElement))return;menu.entry(c).focus({preventScroll:true})});
$('#menu').addEventListener('focusin',e=>{if(picking&&!e.target.closest('#field'))loadField();menu.help(e.target.closest('.set'));if(!menu.quiet)audio?.menu('move')});
// caught on the way down, so sound is running before the button's own handler starts a match
$('#menu').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;wake();audio.menu(b.matches('#back,.quit')?'back':'confirm')},true);
