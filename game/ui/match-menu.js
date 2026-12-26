'use strict';
/* ================= the match's own screens: setting one up, pause and result ================= */
menu.at.set(MAP.menu[0],0,MAP.menu[1]);
Object.assign(menu,{
 cover(){$('#hud').hidden=true;$('#pausebtn').hidden=true;hint('');$('#place').style.opacity=0;placeNow=null},
 // the match's own figures and darts leave the picture while a menu is up, and come back as they were
 stage(on){game.chars.forEach(c=>c.setAside(on));
  this.hero?.show(on);gate.visible=on||app.mode==='game';dartI.visible=trailI.visible=!on&&app.mode==='game'},
 view(dt){this.film(dt);setFov(40);return fieldView(4,null,1)},
 ready(){$('#play').disabled=false;$('#play').textContent='Play match';this.show('title');
  if(picked!==null)$('#field [aria-pressed=true]').focus()},
 mode(m){if(m===app.mode)return;  // leaving a match puts the walker back where they stood, so only a real change may run it
  app.mode=m;quality.reset();game.show(m==='game')},
 resume(){this.hide();app.active=true;app.free=false;$('#hud').hidden=app.mode!=='game';$('#pausebtn').hidden=false;canvas.focus();lockPointer()},
 play(){if(!app.ready)return;this.hide();this.mode('game');game.start();this.resume()},
 pause(){if(!app.active)return;const match=app.mode==='game';$('#standing').textContent=match?`Lantern Foxes ${game.score[0]} · Stone Herons ${game.score[1]}`:'Cherry Blossom China';$('#quitnote').hidden=!match;this.show('pause');if(document.pointerLockElement)document.exitPointerLock()},
 quit(){location.href='hub.html'},
 result(){const[a,b]=game.score;$('#verdict').textContent=a>b?'Victory':'Defeat';$('#result .final .a').textContent=a;$('#result .final .b').textContent=b;this.show('result');if(document.pointerLockElement)document.exitPointerLock()}});
$('#play').onclick=$('#again').onclick=()=>menu.play();$('#resume').onclick=()=>menu.resume();$('#pausebtn').onclick=()=>menu.pause();
for(const b of $$('#menu .quit'))b.onclick=()=>menu.quit();
// The world is built once, around the field, so another field loads the page again; what was chosen here comes back with it.
// Arrows pass over fields on the way to one, so they load only after a pause or on leaving the row.
let picked=null,picking=0;
try{picked=sessionStorage.getItem('field-picked');sessionStorage.removeItem('field-picked')}catch{}  // a browser that keeps nothing
function loadField(){clearTimeout(picking);picking=0;if(settings.field===MAP.id)return;try{sessionStorage.setItem('field-picked',game.skill)}catch{}location.reload()}
for(const{id,name}of NetShared.MAPS){const b=document.createElement('button');b.dataset.v=id;b.textContent=name;b.setAttribute('aria-pressed',id===MAP.id);b.disabled=!!ROOM_FIELD;
  b.onclick=()=>{settings.field=id;applySettings();$$('#field button').forEach(x=>x.setAttribute('aria-pressed',x===b));clearTimeout(picking);if(menu.arrowing)picking=setTimeout(loadField,700);else loadField()};$('#field').append(b)}
if(picked!==null){game.skill=+picked;$$('#skill button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.v===picked))}
$$('#skill button').forEach(b=>b.onclick=()=>{$$('#skill button').forEach(x=>x.setAttribute('aria-pressed',x===b));game.skill=+b.dataset.v});
$('#menu').addEventListener('focusin',e=>{if(picking&&!e.target.closest('#field'))loadField()});
