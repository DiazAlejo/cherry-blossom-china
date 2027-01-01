'use strict';
const DEFAULTS={volume:.8,blasters:1,steps:1,nature:1,signals:1,music:1,mute:false,look:1,aim:1,invert:false,rawMouse:true,graphics:'auto',petals:'auto',speed:'auto',fov:74,frameRate:false,replay:true,vest:'orange',field:'tournament',skill:1,record:false},settings={...DEFAULTS};
try{const o=JSON.parse(localStorage.getItem('park-settings'));for(const k in DEFAULTS)if(typeof o[k]===typeof DEFAULTS[k])settings[k]=o[k];
  // a save from before speed existed meant other levels by Low, Medium and High, so its choice is dropped once
  if(!('speed' in o))settings.graphics=DEFAULTS.graphics;
  // the music's volume set the signals too before they had their own, so a save from then keeps them as loud as they were
  if(!('signals' in o))settings.signals=settings.music}catch{}  // or nothing is saved yet, or the browser keeps nothing
// Until the player chooses, only High has falling petals. Their choice outlasts a change of level.
const petalsFall=()=>settings.petals==='auto'?quality.level==='high':settings.petals==='on';
const hipLook=locked=>(locked?.0021:.0042)*settings.look;
function turnMouse(player,{movementX,movementY},speed,limit=300){
  player.yaw-=clamp(movementX,-limit,limit)*speed;
  player.pitch=clamp(player.pitch-clamp(movementY,-limit,limit)*speed*(settings.invert?-1:1),-1.5,1.5);
}
// Look speed through a scope whose view is `fov` degrees wide, as a share of the speed from the hip. The hub and matches both
// measure against the hub's walking view, 4 degrees inside the setting, so a scope slows the mouse alike in both.
const scopedLook=fov=>fov/(settings.fov-4)*.9*settings.aim;
