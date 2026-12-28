'use strict';
// The page's plain scripts are listed in index.html and joined into one module by vite.config.js, in that order.
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
await loadingStep('Building the field…');
const fail=m=>{$('#err').hidden=false;$('#err').textContent=m};

// Opening the sound device blocks for about 0.1 s, so it happens here, before the game's files run.
// Without a device the game still loads: game/audio.js asks again
try{globalThis.soundDevice=new (window.AudioContext||window.webkitAudioContext)()}catch{}
