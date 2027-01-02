'use strict';
/* ================= the match's own screens: setting one up, pause and result ================= */
const standing=s=>`Lantern Foxes ${s[0]} · Stone Herons ${s[1]}`;
menu.at.set(MAP.menu[0],0,MAP.menu[1]);
Object.assign(menu,{
 cover(){$('#hud').hidden=true;$('#pausebtn').hidden=true;hint('');$('#place').style.opacity=0;placeNow=null},
 // the match's own figures and darts leave the picture while a menu is up, and come back as they were
 stage(on){game.chars.forEach(c=>c.setAside(on));
  this.hero?.show(on);gate.visible=on||app.mode==='game';dartI.visible=trailI.visible=!on&&app.mode==='game'},
 view(dt){this.film(dt);setFov(40);return fieldView(4,null,1)},
 ready(){$('#play').disabled=false;$('#play').textContent='Play match';const match=history.state?.match;history.replaceState(null,'');if(match)return this.comeBack(match);this.show('title');
  if(watchRound.asked)watchRound.open();
  else if(document.documentElement.classList.contains('fromdoor'))this.play();  // the choices were made on the hub's title
  else if(picked)$('#field [aria-pressed=true]').focus()},
 mode(m){if(m===app.mode)return;  // leaving a match puts the walker back where they stood, so only a real change may run it
  app.mode=m;quality.reset();game.show(m==='game')},
 resume(){this.hide();app.active=true;app.free=false;$('#hud').hidden=app.mode!=='game';$('#pausebtn').hidden=false;canvas.focus();lockPointer()},
 play(){if(!app.ready)return;this.hide();this.mode('game');game.start();this.resume()},
 pause(){if(!app.active)return;const match=app.mode==='game';$('#standing').textContent=match?standing(game.score):'Cherry Blossom China';$('#quitnote').hidden=!match;$('#lostnote').hidden=true;this.show('pause');if(document.pointerLockElement)document.exitPointerLock()},
 // The page cannot draw again without loading again. An offline match waits in the history entry, which outlives a reload even
 // where the browser refuses storage. An online place cannot be taken up again from here: its ticket is spent.
 lost(){const m=history.state?.match??(!net&&!watchRound.asked&&app.ready&&app.mode==='game'?{score:game.score,tags:game.tags,used:online.used,round:game.phase==='won'?game.round+1:game.round}:null),room=!!net;
  online.close();if(m)history.replaceState({match:m},'');
  $('#lostmatch').textContent=m?`Your match comes back at ${standing(m.score)}.${max(...m.score)<NetShared.ROUND.points?' The point starts over.':''}`:room?'You have left the online match.':'';
  $('#loadagain').textContent=room?'Back to the hub':'Load the game again';$('#loadagain').onclick=()=>room?this.quit(true):location.reload();$('#lost .quit').hidden=room;
  this.show('lost');if(document.pointerLockElement)document.exitPointerLock()},
 comeBack({score,tags,used,round}){online.used=used;this.mode('game');game.start(score,tags,round);if(max(...score)>=NetShared.ROUND.points)return this.result();app.active=true;this.pause();$('#lostnote').hidden=false},
 quit(onlineMatch=!!net||app.screen==='result'&&$('#again').hidden){online.close();history.replaceState(null,'');location.href=onlineMatch?'hub.html#return-match':'hub.html'},
 result(onlineMatch=false){const[a,b]=game.score;$('#again').hidden=onlineMatch;$('#again').classList.toggle('primary',!onlineMatch);$('#result .quit').classList.toggle('primary',onlineMatch);$('#verdict').textContent=game.score[game.you.team]>game.score[1-game.you.team]?'Victory':'Defeat';$('#result .final .a').textContent=a;$('#result .final .b').textContent=b;this.show('result');if(document.pointerLockElement)document.exitPointerLock()}});
const pointsToWin=NetShared.ROUND.points;
$('#result .kicker').textContent=`Off the Break · First to ${['one','two','three','four','five','six','seven'][pointsToWin-1]??pointsToWin}`;
$('#play').onclick=$('#again').onclick=()=>menu.play();$('#resume').onclick=()=>menu.resume();$('#pausebtn').onclick=()=>menu.pause();
for(const b of $$('#menu .quit'))b.onclick=()=>menu.quit();
// The world is built once, around the field, so another field loads the page again; what was chosen here comes back with it.
// Arrows pass over fields on the way to one, so they load only after a pause or on leaving the row.
let picked=false,picking=0;
try{picked=!!sessionStorage.getItem('field-picked');sessionStorage.removeItem('field-picked')}catch{}  // a browser that keeps nothing
function loadField(){clearTimeout(picking);picking=0;if(settings.field===MAP.id)return;try{sessionStorage.setItem('field-picked',1)}catch{}location.reload()}
fieldRow(MAP.id,()=>{clearTimeout(picking);if(menu.arrowing)picking=setTimeout(loadField,700);else loadField()});
if(ROOM_FIELD)for(const b of $$('#field button'))b.disabled=true;
$('#menu').addEventListener('focusin',e=>{if(picking&&!e.target.closest('#field'))loadField()});
// A match from a spot in the hub starts with no press on this page, and a browser lets sound run only after one.
for(const type of['pointerdown','keydown'])addEventListener(type,()=>{if(audio?.ctx.state!=='running')wake()},true);
