'use strict';
let last=performance.now(),fpsT=0,fpsN=0,late=0,lampT=0,hold=false;
// Frames the graphics chip has not finished. A browser lets four pile up when the chip is busy, and each one waiting shows an older key press, so a new frame waits until at most one is left
const gl=renderer.getContext(),unfinished=[];
// The screen's rate, from how often the browser asks for a frame. The best of the last few seconds, and never below 60: our own slow stretch, however long, is not a slower screen
let lastRefresh=performance.now(),refreshGaps=[],rates=[60],hz=60,beat=0;
function screenRate(t){refreshGaps.push(t-lastRefresh);lastRefresh=t;if(refreshGaps.length<40)return;refreshGaps.sort((a,b)=>a-b);rates=[...rates.slice(-7),1000/refreshGaps[8]];refreshGaps=[];hz=max(60,...rates)}
function frame(t){requestAnimationFrame(frame);if(hold||gl.isContextLost())return;if(watchRound.on){watchRound.frame(t);return}screenRate(t);
  // a screen faster than the aim is drawn every second or third refresh, never at uneven gaps
  const target=quality.target(),every=max(1,floor(hz/target+.1));if(++beat<every)return;
  while(unfinished.length&&gl.getSyncParameter(unfinished[0],gl.SYNC_STATUS)===gl.SIGNALED)gl.deleteSync(unfinished.shift());
  if(unfinished.length>1){if(t-last<250)return;gl.deleteSync(unfinished.shift())}
  beat=0;const raw=(t-last)/1000;last=t;
  // a change of sharpness or level resizes the canvas, which clears it, so it comes before this frame is drawn
  quality.settle(!!app.screen||app.mode==='game'&&game.phase!=='live');
  if(raw>1)fpsN=fpsT=late=0;  // back from another tab
  else{fpsN++;fpsT+=raw;if(raw>max(every/hz,1/target)*1.23)late++;if(fpsT>.5){showRate(Math.round(fpsN/fpsT),late,2);quality.tune(fpsN,late);fpsN=fpsT=late=0}}
  let dt=min(raw,.25);for(;dt>.05;dt-=.05)step(.05,false);step(max(dt,.0005));  // long frames move the match in short steps, so it keeps real time and darts do not jump
  unfinished.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0))}
function step(dt,draw=true){const inGame=app.mode==='game'&&!app.screen,noted=inGame&&app.active&&game.on;if(noted)recorder.before(dt);U.uTime.value+=dt;tickWind(dt);let o;
  if(app.screen)o=menu.view(dt);else if(inGame)o=game.frame(dt);else{walk(dt);setFov(settings.fov-4);o=VIEW;o.pos.set(cam.position.x-sin(cam.rotation.y)*18,0,cam.position.z-cos(cam.rotation.y)*18);o.shadow=50;o.slack=9;o.live=false;o.reflEvery=2;o.vm=null;o.sat=1}
  if((lampT-=dt)<0){lampT=.4;nearLamps(cam.position)}
  for(let i=0;i<neon.length;i++){const n=neon[i],s=i%4===2?sin(U.uTime.value*7+n.ph)*sin(U.uTime.value*2.3+n.ph*2):0;n.mat.color.setScalar(mood.neon*(s>.93?.45:1))}
  audio?.tick(dt,cam.position,inGame);fitNear();if(draw){if(inGame&&game.on)drawMatchFrame(o);else renderFrame(o)}replay.restore();if(noted)recorder.after()}
