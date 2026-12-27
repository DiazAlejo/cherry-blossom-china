'use strict';
const DEFAULTS={volume:.8,blasters:1,steps:1,nature:1,signals:1,music:1,mute:false,look:1,aim:1,invert:false,rawMouse:true,graphics:'auto',speed:'auto',fov:74,frameRate:false,replay:true,vest:'orange',field:'tournament',skill:1,record:false},settings={...DEFAULTS};
try{const o=JSON.parse(localStorage.getItem('park-settings'));for(const k in DEFAULTS)if(typeof o[k]===typeof DEFAULTS[k])settings[k]=o[k];
  // a save from before speed existed meant other levels by Low, Medium and High, so its choice is dropped once
  if(!('speed' in o))settings.graphics=DEFAULTS.graphics;
  // the music's volume set the signals too before they had their own, so a save from then keeps them as loud as they were
  if(!('signals' in o))settings.signals=settings.music}catch{}  // or nothing is saved yet, or the browser keeps nothing
