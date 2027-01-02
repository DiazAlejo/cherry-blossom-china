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
buildBatches();shadeBases();
if(!game.chars.length)game.make();
// the soldier on the menus is a seventh figure, so posing it never moves a player in a paused match
const hero=menu.hero=new Char(0,0);hero.wear(settings.vest);hero.ghost(false);hero.show(false);
const CHIMES=BELLS.flatMap(b=>[b.ladder,b.bell,b.clapper,b.rope]),MOVERS=[...CHIMES,...game.chars.map(c=>c.root),hero.root];
moving.children=MOVERS;
const stillPlay=[...forest.flatMap(f=>f.s),...shrubs.map(o=>o.s)];
for(const o of scene.children){let c=false;o.traverse(q=>c||=q.castShadow&&!q.isLight);if(c&&!moving.children.includes(o))stillPlay.push(o)}
const stillPark=[...stillPlay,...CHIMES];
for(const o of[...FIELD,...MOVERS,dartI,trailI,replay.mesh])noMirror(o);
scene.updateMatrixWorld(true);scene.traverse(o=>o.matrixAutoUpdate=false);scene.matrixWorldAutoUpdate=false;for(const o of[...MOVERS,...lampL,sun,sun.target])o.traverse(q=>q.matrixAutoUpdate=true);
{const drop=function(){this.array=null},seen=new Set([dartI.geometry]),solid=new Set([farGun,...VAR.map(v=>v.hiT),...bunkers.map(b=>b.kind.solid??b.kind.geo),...WALLS.map(m=>m.geometry)]);  // darts look for these surfaces
  const free=o=>{const g=o.geometry;if(!g||o.isSkinnedMesh||seen.has(g))return;seen.add(g);if(!g.boundingSphere)g.computeBoundingSphere();const keep=solid.has(g);for(const k in g.attributes)if(!keep||k!=='position')g.attributes[k].onUpload(drop);if(!keep)g.index?.onUpload(drop)};scene.traverse(free);vmScene.traverse(free);still.children=stillPlay;for(const f of stillPlay)free(f);
  const wipe=t=>{const i=t.image;if(i.getContext)i.width=i.height=0;else i.data=null};for(const t of TEX)t.onUpdate=wipe;
  // The copies needed to rebuild the scene are gone, so only a reload draws again. Without a match to bring back, the player starts it
  canvas.addEventListener('webglcontextlost',()=>{hold=true;if(!app.ready)loadingScreen.hidden=true;menu.lost()});
  canvas.addEventListener('webglcontextrestored',()=>{if(history.state?.match)location.reload()})}
fieldCull.build(new Set(MOVERS.flatMap(o=>{const all=[];o.traverse(q=>all.push(q));return all}).concat(skyMesh,water)));
lightScene();quality.apply();applySettings();
// the rest waits a moment, so the page can draw before the long compile
showLoading('Preparing the match view…');
setTimeout(()=>{
if(gl.isContextLost())return;  // lost while loading: that screen is up and offers the reload
// build the players and compile both modes' shaders now, so the first switch does not freeze
// Every level is drawn once, so a first change of level does not freeze either. The level in use comes last and is drawn
// as a real countdown from the spawn, so the first match frame has nothing left to upload. The others stay cheap.
// Every player is drawn here, in view or not, or one first seen in mid-match would upload then
{const skipUnseen=on=>{for(const c of game.chars)c.full.frustumCulled=c.far.frustumCulled=on};skipUnseen(false);
 const m=[me.x,me.y,me.z,me.yaw,me.pitch],{on,phase}=game,used=quality.level;for(const name of[...RANK.filter(n=>n!==used),used]){applyLevel(name,0,true);app.mode='game';game.show(true);if(name===used){game.on=true;game.newPoint()}step(.016);renderer.setRenderTarget(post.main);renderer.compile(vmScene,vmCam);game.on=on;game.phase=phase;game.show(false);app.mode='walk';[me.x,me.y,me.z,me.yaw,me.pitch]=m;step(.016)}quality.apply();skipUnseen(true)}
app.ready=true;menu.ready();finishLoading();loadingScreen.hidden=true;
if(DEBUG)window.OTB={get net(){return net},online,app,me,cam,game,scene,renderer,U,mood,menu,hero,groundY,floorAt,solids,trees,lanterns,neon,THREE,step,post,...(typeof darts!=='undefined'?{darts,drawDarts,clearDarts,dartI,WALLS,vmG,gun,stance,bunkers,fireDart,stepDarts,solve,brain,BL,DART,me,BELLS,ladderFoot,climberOf,hands,CLIMB,RING_TIME}:{}),stepOne:(d,h)=>{dartForces(d,h);d.p.addScaledVector(d.v,h)},walk,canStand,inBounds,quality,LEVELS,chipStart,fieldCull,get hz(){return hz},hold(v){hold=v}};
requestAnimationFrame(t=>{last=t;frame(t)});
},30);
