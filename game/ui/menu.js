'use strict';
/* ================= what every screen shares: showing one, its keys and the soldier behind it. match-menu.js and hub.html each add their own screens ================= */
function askLock(raw){let p;try{p=raw?canvas.requestPointerLock({unadjustedMovement:true}):canvas.requestPointerLock()}catch(e){return Promise.reject(e)}return p&&p.then?p:Promise.resolve()}
const HINTS={title:[['↑↓','Select'],['Enter','Confirm']],pause:[['↑↓','Select'],['Enter','Confirm'],['Esc','Resume']],lost:[['↑↓','Select'],['Enter','Confirm']],result:[['↑↓','Select'],['Enter','Confirm']],settings:[['↑↓','Select'],['← →','Change'],['R','Restore defaults'],['Esc','Back']]};
// where the soldier stands and where the camera looks from, about menu.at: open ground, for nothing may stand between the two
const HERO={x:4.25,z:5.5,yaw:PI+.35},EYEPOINT=new V3(3.45,1.45,9.1),AIM=new V3(3.25,1.12,5.5);
// Each page adds cover(), which puts away what it shows in play, stage(on), run before the first screen and after the last, and pause().
const menu={hero:null,from:'title',since:0,at:new V3(),
 get root(){return app.screen&&$('#'+app.screen)},
 show(name){const was=app.screen,listening=this.listen;app.screen=name;app.active=false;app.keys={};app.mouse=0;app.wheel=null;this.listen=null;if(listening)drawBinds();gun.q=0;this.since=performance.now();if(!was)this.stage(true);
  $('#menu').hidden=false;$('#menu').dataset.screen=name;for(const s of $$('#menu .screen'))s.hidden=s.id!==name;this.cover();record.draw();
  $('#keys').innerHTML=HINTS[name].map(([k,t])=>`<span><kbd>${k}</kbd>${t}</span>`).join('');
  this.quiet=true;(name==='settings'?$('#settings [aria-selected=true]'):$(`#${name} .primary`)).focus({preventScroll:true});this.quiet=false},
 hide(){if(!app.screen)return;app.screen=null;this.stage(false);$('#menu').hidden=true;document.activeElement?.blur();record.mark()},
 film(dt){const h=this.hero,t=U.uTime.value,p=this.at;Object.assign(h,{x:HERO.x+p.x,y:p.y,z:HERO.z+p.z,yaw:HERO.yaw,ready:.25});h.pose(dt);
  cam.position.copy(EYEPOINT).add(p);cam.position.x+=sin(t*.11)*.16;cam.position.y+=sin(t*.07)*.04;cam.rotation.set(0,0,0);cam.lookAt(p.x+AIM.x,p.y+AIM.y,p.z+AIM.z);
  // a narrow window turns the camera back onto the soldier, who otherwise stands off the right edge
  const a=cam.aspect;if(a<1.5)cam.rotateY(-(1.5-a)*.3)},
 settings(tab){if(!app.ready)return;if(app.active)this.pause();if(app.screen!=='settings')this.from=app.screen??'title';this.tab(tab);this.show('settings')},
 back(){this.show(this.from)},
 tab(name){if(this.listen){this.listen=null;drawBinds()}for(const b of $$('#settings [data-tab]')){const on=b.dataset.tab===name;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1}for(const p of $$('#settings [data-panel]'))p.hidden=p.dataset.panel!==name;$('#help').textContent='';$('#help').hidden=true},
 help(row){if(this.listen)return;const t=row?.dataset.help??'';$('#help').textContent=t;$('#help').hidden=!t},
 rows(){return[...this.root.querySelectorAll('[data-row]')].filter(r=>!r.closest('[hidden]')&&!this.entry(r)?.disabled)},
 entry(row){return row.matches('button,input')?row:(row.matches('[data-bots]')&&row.querySelector('[aria-pressed=true]'))||row.querySelector('input,[aria-pressed=true],[aria-selected=true],button')},
 move(step){const L=this.rows(),i=L.findIndex(r=>r.contains(document.activeElement)),r=L[i<0?0:(i+step+L.length)%L.length];if(r)this.entry(r).focus()},
 key(e){const k=e.code,at=document.activeElement;wake();
  if(at?.matches('input[type=text]')&&!['ArrowUp','ArrowDown','Escape'].includes(k))return;  // it is being typed in
  // a key still held from the match must not press the screen that just appeared
  if(e.repeat&&(k==='Enter'||k==='Space')){e.preventDefault();return}
  if(k==='ArrowUp'||k==='ArrowDown'){e.preventDefault();this.move(k==='ArrowUp'?-1:1)}
  else if(k==='ArrowLeft'||k==='ArrowRight'){const g=at?.closest('.choice,.tabs');if(!g)return;e.preventDefault();const L=[...g.querySelectorAll('button')],b=L[clamp(L.indexOf(at)+(k==='ArrowLeft'?-1:1),0,L.length-1)];if(b!==at){b.focus();this.arrowing=true;b.click();this.arrowing=false}}
  else if(k==='Enter'){if(at?.type==='checkbox'){e.preventDefault();at.click()}else if(!this.root.contains(at)){e.preventDefault();this.root.querySelector('.primary')?.click()}}
  else if(e.repeat)return;
  else if(k==='Escape'){if(app.screen==='settings'){audio.menu('back');this.back()}else if(app.screen==='profile'){audio.menu('back');this.show('title')}else if(app.screen==='spot'){audio.menu('back');this.enter()}else if(app.screen==='queue'||app.screen==='private'){audio.menu('back');$('#'+app.screen+'-cancel').click()}else if(app.screen==='pause'&&performance.now()-this.since>200){audio.menu('back');this.resume()}}  // the Esc that freed the pointer may arrive just after it paused
  else if(bound('mute',k))toggleMute();
  else if(!['queue','private'].includes(app.screen)&&bound('settings',k)){if(app.screen==='settings')this.back();else this.settings('sound')}
  else if(k==='KeyR'&&app.screen==='settings')restoreDefaults()}};
// The fields to choose from, on both title screens; the pick is kept for the next match.
function fieldRow(now,then){for(const{id,name}of NetShared.MAPS){const b=document.createElement('button');b.dataset.v=id;b.textContent=name;b.setAttribute('aria-pressed',id===now);
  b.onclick=()=>{settings.field=id;applySettings();$$('#field button').forEach(x=>x.setAttribute('aria-pressed',x===b));then?.()};$('#field').append(b)}}
$('#back').onclick=()=>menu.back();
for(const b of $$('#menu [data-open]'))b.onclick=()=>menu.settings(b.dataset.open);
for(const b of $$('#settings [data-tab]'))b.onclick=()=>menu.tab(b.dataset.tab);
// one highlight at a time, as in a game: the pointer takes the selection with it
$('#menu').addEventListener('pointerover',e=>{const c=e.target.closest('.item,.set');if(!c||c.disabled||c.contains(document.activeElement))return;menu.entry(c).focus({preventScroll:true})});
$('#menu').addEventListener('focusin',e=>{menu.help(e.target.closest('.set'));if(!menu.quiet)audio?.menu('move')});
// caught on the way down, so sound is running before the button's own handler starts a match
$('#menu').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;wake();audio.menu(b.matches('#back,.quit')?'back':'confirm')},true);
