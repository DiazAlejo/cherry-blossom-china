'use strict';
/* ================= the other players' footsteps and shots ================= */
const STEP_LOUD={sprint:2.4,walk:1.4,crouch:.4},STEP_MUFFLED=420,SHOT_MUFFLED=600;  // gains for audio.foot, and the low-pass in Hz that cover puts on a step and on a shot, higher so its pop still tells it from a step
const muffled=(from,hz)=>segClear(cam.position,from)?0:hz;
// true once for each boot the gait puts down, so what is heard matches the feet that are drawn
function stepped(c){const n=c.gait.steps,is=n!==c.stepN;c.stepN=n;return is}
function hearSteps(chars,you){for(const c of chars){if(c===you||!stepped(c)||c.out||c.prone>.5||c.spd<.7)continue;
  audio?.foot('grass',STEP_LOUD[c.crouch>.5?'crouch':c.spd>4.5?'sprint':'walk'],c,muffled(c.J[1],STEP_MUFFLED))}}
// another player's shot, from where it left, and up close its bolt
function hearShot(blaster,p){audio?.fire(blaster,p,.7,muffled(p,SHOT_MUFFLED));if(p.distanceTo(cam.position)>=12)return;
  const m=p.clone(),bolt=k=>app.active&&audio?.prime(blaster,k,m,.5,muffled(m,SHOT_MUFFLED));setTimeout(bolt,140,0);setTimeout(bolt,300,1)}
