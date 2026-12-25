'use strict';
/* ================= the other players' footsteps ================= */
const STEP_LOUD={sprint:2.4,walk:1.4,crouch:.4},STEP_MUFFLED=420;  // gains for audio.foot, and the low-pass in Hz that cover puts on a step
function hearSteps(chars,you){for(const c of chars){
  // the walk cycle puts a foot down at every half turn of c.ph, so what is heard matches the feet that are drawn
  const n=floor(c.ph/PI),stepped=n!==c.stepN;c.stepN=n;
  if(!stepped||c===you||c.out||c.prone>.5||c.spd<.7)continue;
  audio?.foot('grass',STEP_LOUD[c.crouch>.5?'crouch':c.spd>4.5?'sprint':'walk'],c,segClear(cam.position,c.J[1])?0:STEP_MUFFLED)}}
