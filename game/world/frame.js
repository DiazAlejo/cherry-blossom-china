'use strict';
let frameN=0,shadowDue=true;
// what a picture may cost, cheapest first: most pixels, edge samples
const LADDER=[[.4e6,0],[.6e6,0],[.8e6,2],[1.05e6,2],[1.3e6,2],[1.65e6,2],[2.1e6,2],[2.1e6,4]];
// Climbs or drops the ladder to what this computer draws in time. A drop comes within a second, a climb takes eight calm seconds
const CHOICE={low:1,medium:4,high:7};
const quality={level:CHOICE[settings.graphics]??4,top:7,back:4,was:0,flat:0,calm:0,rest:4,up:0,tries:0,
 set(l){this.level=clamp(l,0,LADDER.length-1);this.rest=1;this.calm=0;const aa=LADDER[this.level][1];if(post.main.samples!==aa){post.main.samples=aa;post.main.dispose()}resize()},
 choose(g){this.set(CHOICE[g]??4);this.reset()},
 reset(){Object.assign(this,{top:7,back:this.level,was:0,flat:0,calm:0,up:0,tries:0,rest:4})},
 // n frames in the last half second, late of them missed their turn on the screen
 tune(n,late){if(settings.graphics!=='auto'||this.rest-->0)return;this.up--;
  if(late<=n*.15){if(late>n*.04){this.calm=0;return}if(++this.calm===4)this.was=this.flat=this.tries=0;
   if(this.calm>=(this.level<this.top?16:120)&&this.level<LADDER.length-1){this.up=8;this.set(this.level+1);this.top=max(this.top,this.level)}return}
  this.calm=0;if(this.up>0)this.top=max(0,this.level-1);
  if(this.was&&n<this.was*1.05){if(++this.flat>1){this.was=this.flat=0;if(this.level<this.back)this.set(this.back);this.rest=40*++this.tries;return}}else this.flat=0;  // fewer pixels brought no more frames: the screen or the processor sets the pace, so give them back, and try again after a rest that grows
  if(!this.was)this.back=min(this.level,4);if(this.level){this.was=n;this.set(this.level-(n<18?3:n<24?2:1))}}};
function resize(){const w=innerWidth,h=innerHeight,pr=min(devicePixelRatio||1,1.5,sqrt(LADDER[quality.level][0]/(w*h)));renderer.setPixelRatio(pr);renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();const W=max(2,floor(w*pr)),Q=max(2,floor(h*pr));post.main.setSize(W,Q);
  let a=W,b=Q;post.d.forEach((r,i)=>{a=max(2,a>>1);b=max(2,b>>1);r.setSize(a,b);if(i<4)post.u[i].setSize(a,b)});post.ray.forEach(r=>r.setSize(max(2,W>>2),max(2,Q>>2)));refl.rt.setSize(max(2,floor(W*.42)),max(2,floor(Q*.42)));pOut.uniforms.px.value.set(1/W,1/Q)}
addEventListener('resize',resize);
const _fr=new THREE.Frustum(),lakeBox=new THREE.Box3(new V3(48,WY-.1,-300),new V3(700,WY+.1,300)),_sp=new V3();
const sunAt=new V3(1e9,0,0),_sx=new V3(),_sy=new V3();
function placeSun(p,E,slack,play){ // true when the kept shadow map is redrawn this frame
  const c=sun.shadow.camera,d=U.uSunDir.value;if(moving.visible!==play||c.right!==E)shadowDue=true;
  if(!shadowDue&&abs(p.x-sunAt.x)<=slack&&abs(p.z-sunAt.z)<=slack)return false;
  if(c.right!==E){Object.assign(c,{left:-E,right:E,top:E,bottom:-E,near:1,far:240});c.updateProjectionMatrix()}
  sunAt.copy(p);shadowDue=false;keepDue=true;moving.visible=play;still.children=play?stillPlay:stillPark;
  // step the square by whole texels along the light's own axes, so shadow edges stay put
  const t=2*E/SHADOW;_sx.crossVectors(UP,d).normalize();_sy.crossVectors(d,_sx);const a=p.x*_sx.x+p.z*_sx.z,b=p.x*_sy.x+p.z*_sy.z,da=Math.round(a/t)*t-a,db=Math.round(b/t)*t-b;
  sun.target.position.set(p.x,0,p.z).addScaledVector(_sx,da).addScaledVector(_sy,db);sun.position.copy(sun.target.position).addScaledVector(d,120);sun.updateMatrixWorld();sun.target.updateMatrixWorld();shadowTrees(p.x,p.z,E);return true}
function renderFrame(o){renderer.info.reset();frameN++;const m=mood,d=U.uSunDir.value,eye=U.uCam.value;
  cam.updateMatrixWorld(true);eye.setFromMatrixPosition(cam.matrixWorld);_fr.setFromProjectionMatrix(_m2.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));updateLOD(eye);grass.follow(eye,_fr);gPet.follow(eye,_fr);vmSun.position.copy(d);
  const baked=placeSun(o.pos,o.shadow,o.slack,o.live);if(baked||o.live)shadowMap.needsUpdate=true;
  // one heavy pass a frame: the mirror waits when the shadows were just redrawn
  if(!baked&&o.reflEvery&&frameN%o.reflEvery===0&&_fr.intersectsBox(lakeBox))renderReflection();
  waterMat.uniforms.fogDensity.value=scene.fog.density;
  renderer.autoClear=false;renderer.setRenderTarget(post.main);renderer.clear();renderer.render(scene,cam);
  if(o.vm){renderer.clearDepth();renderer.render(vmScene,o.vm)}
  let s=post.main;post.d.forEach((r,i)=>{pDown.uniforms.t.value=s.texture;pDown.uniforms.px.value.set(1/s.width,1/s.height);pDown.uniforms.k.value=i?0:1;pass(pDown,r);s=r});
  for(let i=3;i>=0;i--){pUp.uniforms.t.value=s.texture;pUp.uniforms.b.value=post.d[i].texture;pUp.uniforms.px.value.set(1/s.width,1/s.height);pass(pUp,post.u[i]);s=post.u[i]}
  _sp.copy(cam.getWorldDirection(_v)).normalize();const fac=_sp.dot(d);let ra=0;if(fac>.12&&m.rays>.15){_v.copy(d).multiplyScalar(1000).add(U.uCam.value).project(cam);const sv=pRay.uniforms.s.value.set(_v.x*.5+.5,_v.y*.5+.5);pRay.uniforms.t.value=post.d[1].texture;pRay.uniforms.l.value=.62;pass(pRay,post.ray[0]);pRay.uniforms.t.value=post.ray[0].texture;pRay.uniforms.l.value=.14;pass(pRay,post.ray[1]);ra=m.rays*ss(.12,.6,fac);void sv}
  const u=pOut.uniforms;u.t.value=post.main.texture;u.b.value=post.u[0].texture;u.r.value=post.ray[1].texture;u.ra.value=ra;u.rc.value.copy(m.sunC);u.ex.value=m.ex;u.sat.value=m.sat*(o.sat??1);u.tm.value=(frameN%64)*.7;pass(pOut,null)}
