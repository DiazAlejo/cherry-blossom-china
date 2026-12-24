'use strict';
const DEFAULTS={volume:.8,blasters:1,steps:1,nature:1,music:1,mute:false,look:1,aim:1,invert:false,graphics:'auto',fov:74,frameRate:false,vest:'orange'},settings={...DEFAULTS};
try{const o=JSON.parse(localStorage.getItem('park-settings'));for(const k in DEFAULTS)if(typeof o[k]===typeof DEFAULTS[k])settings[k]=o[k]}catch{}  // nothing saved yet, or a browser that keeps nothing
