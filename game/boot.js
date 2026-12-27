'use strict';
// The game is plain scripts that share one global scope, not modules, so index.html still opens straight from disk.
// A file may use at load time only what an earlier file declared, so a new file goes into FILES after what it needs.
// A group ends with a file that sets `loading`: the next group starts when that promise is done.
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const fail=m=>{$('#err').hidden=false;$('#err').textContent=m};

const FILES=[
 ['core','ui/settings','ui/binds','net-shared','world/ground','world/renderer','world/textures','world/build','world/terrain','world/plants','world/architecture','world/lanterns','world/sites','world/park','world/sky-water','world/levels','world/depth','world/frame','audio','world/covers','world/field','blaster/darts','model-data'],
 ['blaster/blasters'],
 ['blaster/assembly','player/hands','player/arms','player/soldier','player/climb','match/bell','match/bots','match/rules','match/draw','match/replay','player/movement','blaster/gun','online','ui/hud','player/state','ui/settings-screen','ui/menu','ui/match-menu','ui/controls','player/walk','player/steps','world/ambience','main']];

const load=name=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=`game/${name}.js`;s.async=false;s.onload=ok;s.onerror=no;document.body.append(s)});

(async()=>{
  // Two CDNs: jsDelivr is blocked on some networks, unpkg on others.
  const three=import('https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.min.js')
    .catch(()=>import('https://unpkg.com/three@0.188.0/build/three.module.min.js'))
    .catch(()=>{fail('Three.js could not be loaded. Connect to the internet and reload this page.');throw new Error('three.js unavailable')});
  // Opening the sound device blocks for about 0.1 s, so it happens here, while Three.js is still downloading.
  // Without a device the game still loads: game/audio.js asks again
  try{globalThis.soundDevice=new (window.AudioContext||window.webkitAudioContext)()}catch{}
  const THREE=await three;globalThis.THREE=THREE;
  // A file that throws does not stop the scripts after it, so no later group may start on what it left half made.
  let broken=false;const note=()=>broken=true;addEventListener('error',note);
  for(const group of FILES){
    if(broken)break;
    await Promise.all(group.map(load)).catch(()=>{fail('The game did not load. Keep the game folder beside index.html and reload.');throw new Error('a game file is missing')});
    await globalThis.loading;
  }
  removeEventListener('error',note);
})();
