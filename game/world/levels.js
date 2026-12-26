'use strict';
/* ================= graphics levels ================= */
// Players, vests, darts, cover, the field, haze, view distance and light are in no row, so no level shows more of a match than another.
// The shafts of High are laid only beyond the nets while a match runs, and its corner shade takes less than half the light of a corner.
// wear: rubbed paint and lacquer. thru: sun through grass and lantern paper. caustics: 1 still, 2 moving. corners and shafts: world/depth.js
// px: the most pixels drawn, then the smaller budgets late frames step down to.
const LEVELS={
  low:   {px:[1.05e6,.82e6,.6e6], aa:0,filter:1,rcas:.7,shadow:2048,soft:0,playerShadowEvery:2,mirror:.3, mirrorEvery:3,matchMirror:false,cull:true, glowShift:1,grass:.62,grassFar:18,near:24,fullFar:false,petals:600, charNear:5,rope:1,wear:0,thru:0,caustics:0,corners:0,shafts:0},
  medium:{px:[2.3e6,1.75e6,1.3e6],aa:2,filter:1,rcas:0, shadow:2048,soft:1,playerShadowEvery:1,mirror:.42,mirrorEvery:2,matchMirror:true, cull:false,glowShift:0,grass:1,  grassFar:26,near:36,fullFar:true, petals:1200,charNear:9,rope:0,wear:1,thru:1,caustics:1,corners:0,shafts:0},
  high:  {px:[8.3e6,6.2e6,4.7e6,3.5e6],aa:4,filter:0,rcas:0,shadow:4096,soft:1,playerShadowEvery:1,mirror:.7,mirrorEvery:1,matchMirror:true,cull:false,glowShift:0,grass:1.9,grassFar:40,near:60,fullFar:true,petals:2400,charNear:9,rope:0,wear:1,thru:1,caustics:2,corners:1,shafts:1}};
const RANK=['low','medium','high'];
let GFX=LEVELS.low;  // the row now drawn

// The one place a row reaches the renderer. warm: at a token size, only so that the chip builds the row's pipelines while the game loads
function applyLevel(name,step=0,warm=false){const L=LEVELS[name];GFX=warm?{...L,px:[2e5],shadow:1024}:{...L};
  if(post.main.samples!==L.aa){post.main.dispose();post.main.samples=L.aa;post.main.depthTexture=L.corners||L.shafts?new THREE.DepthTexture(8,8):null}
  if(sun.shadow.mapSize.x!==GFX.shadow){sun.shadow.mapSize.set(GFX.shadow,GFX.shadow);sun.shadow.map?.dispose();sun.shadow.map=null;kept.setSize(GFX.shadow,GFX.shadow)}
  U.uCheap.value=L.soft?0:1;U.uRope.value=L.rope;U.uWear.value=L.wear;U.uThru.value=L.thru;U.uCaus.value=L.caustics;U.uGF.value=L.grassFar;pOut.uniforms.fx.value=L.filter;pOut.uniforms.rcas.value=L.rcas;
  grass.far=L.grassFar;grass.share(L.grass/GRASS_MOST);
  for(const f of forest){f.lL.geometry=L.fullFar?f.g.loL2:f.g.loL;f.fL.geometry=L.fullFar?f.g.faL2:f.g.faL}
  GFX.pixels=GFX.px[min(step,GFX.px.length-1)];shadowDue=true;lodAt.set(1e9,0,0);resize()}

/* ---------- which level a computer starts on ---------- */
// Browsers name only the graphics chip. top is the highest level Auto may move to by itself
function chipStart(name){const at=(level,top=level)=>({level,top}),apple=/Apple M(\d+)( Pro| Max| Ultra)?/.exec(name);
  if(apple)return /Max|Ultra/.test(apple[2])?at('high'):+apple[1]<=2&&!apple[2]?at('low'):at('medium');
  if(/Apple GPU/.test(name))return at('low');  // Safari names every Mac so, an M1 among them
  if(/RTX|Radeon RX [6-9]\d{3}/i.test(name))return at('high');
  if(/\bArc\b|GTX 1[06]\d\d|Radeon RX (?!Vega)/i.test(name))return at('medium');
  return at('low','high')}
function chipName(){const gl=renderer.getContext(),x=gl.getExtension('WEBGL_debug_renderer_info');return String(x&&gl.getParameter(x.UNMASKED_RENDERER_WEBGL)||gl.getParameter(gl.RENDERER)||'')}

/* ---------- speed watch ---------- */
// Half-second windows. Late frames cut sharpness first, then the aim drops to 60, then Auto drops a level. A level changes only in a menu or between points
const CALM_SHARPER=16,CALM_HIGHER=240;  // calm windows: eight seconds, two minutes
const chip=chipStart(chipName());
const quality={chip,auto:chip.level,level:'low',step:0,slow:false,next:null,calm:0,rest:4,was:0,back:0,flat:0,raised:0,tries:0,
  // frames a second the game draws at most
  target(){return settings.speed==='auto'?(this.level==='low'||this.slow?60:120):+settings.speed},
  apply(){this.level=settings.graphics==='auto'?this.auto:settings.graphics;this.step=min(this.step,LEVELS[this.level].px.length-1);applyLevel(this.level,this.step)},
  choose(){this.reset();this.step=0;this.apply()},
  reset(){Object.assign(this,{slow:false,next:null,calm:0,rest:4,was:0,flat:0,raised:0,tries:0})},
  sharpen(step){this.step=step;this.rest=1;this.calm=0;GFX.pixels=GFX.px[step];resize()},  // the pixels only: the rest of a level's work would add to a late frame
  // a level asked for during a point waits here
  settle(between){if(!this.next||!between)return;this.auto=this.next;this.step=0;this.reset();this.apply();applySettings()},
  // n frames drawn in the last window, late of them after their turn
  tune(n,late){if(this.rest-->0)return;const auto=settings.graphics==='auto',raised=this.raised>0;if(this.flat)this.flat--;if(raised)this.raised--;
    if(late<=n*.15){this.was=0;if(late>n*.04){this.calm=0;return}
      const calm=++this.calm;
      if(this.next&&RANK.indexOf(this.next)<RANK.indexOf(this.level))this.next=null;
      if(this.step&&calm>=CALM_SHARPER<<min(this.tries,4)){this.sharpen(this.step-1);this.raised=8}
      else if(calm>=CALM_HIGHER){if(this.slow){this.slow=false;this.calm=0}else if(auto&&RANK.indexOf(this.auto)<RANK.indexOf(this.chip.top))this.next=RANK[RANK.indexOf(this.auto)+1]}
      return}
    this.calm=0;if(this.next&&RANK.indexOf(this.next)>RANK.indexOf(this.level))this.next=null;
    // late soon after sharpening: that step is too much here, so the next try waits about a minute, then two
    if(raised){this.raised=0;this.tries+=3}
    // fewer pixels brought no more frames: the screen or the processor sets the pace, so give them back
    if(this.was&&n<this.was*1.05){this.was=0;this.flat=40;this.sharpen(this.back)}
    if(auto&&!this.flat&&this.step<LEVELS[this.level].px.length-1){if(!this.was)this.back=this.step;this.was=n;this.sharpen(min(LEVELS[this.level].px.length-1,this.step+(n<24?2:1)));return}
    this.was=0;
    if(settings.speed==='auto'&&this.target()>60){this.slow=true;this.flat=0;this.rest=2}
    else if(auto&&this.level!=='low')this.next=RANK[RANK.indexOf(this.level)-1]}};

/* ---------- surfaces no one on the field can see ---------- */
// The play space is a box, so a triangle whose back is to all eight corners is never seen from inside it
const fieldCull={list:[],on:false,
  build(skip){const X=NX+1,Z=NZ+1,Y=9,corners=[];for(const x of[-X,X])for(const y of[0,Y])for(const z of[-Z,Z])corners.push(new V3(x,y,z));this.box=new THREE.Box3(corners[0],corners[7]);
    const a=new V3(),b=new V3(),c=new V3(),n=new V3();
    scene.traverse(o=>{const g=o.geometry;if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||skip.has(o)||Array.isArray(o.material)||o.material.side!==THREE.FrontSide||g.isInstancedBufferGeometry)return;
      const p=g.attributes.position,I=g.index?.array;if(!I||I.length<300)return;const out=[],flip=o.matrixWorld.determinant()<0?-1:1;
      for(let i=0;i<I.length;i+=3){a.fromBufferAttribute(p,I[i]).applyMatrix4(o.matrixWorld);b.fromBufferAttribute(p,I[i+1]).applyMatrix4(o.matrixWorld);c.fromBufferAttribute(p,I[i+2]).applyMatrix4(o.matrixWorld);
        n.subVectors(b,a).cross(c.sub(a)).multiplyScalar(flip);const d=n.dot(a);if(corners.some(q=>n.dot(q)>d-1e-4))out.push(I[i],I[i+1],I[i+2])}
      if(out.length===I.length)return;const seen=new THREE.BufferGeometry();seen.attributes=g.attributes;seen.setIndex(out);if(!g.boundingSphere)g.computeBoundingSphere();seen.boundingSphere=g.boundingSphere;this.list.push([o,g,seen])})},
  // on only while the camera's own picture is drawn: the mirror, the shadows and darts need the whole shapes
  set(on){if(on===this.on)return;this.on=on;for(const[o,whole,seen]of this.list)o.geometry=on?seen:whole}};
