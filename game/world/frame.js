'use strict';
let frameN=0,shadowDue=true;
function resize(){const w=innerWidth,h=innerHeight,pr=min(devicePixelRatio||1,sqrt(GFX.pixels/(w*h)));renderer.setPixelRatio(pr);renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();const W=max(2,floor(w*pr)),Q=max(2,floor(h*pr));post.main.setSize(W,Q);
  let a=W>>GFX.glowShift,b=Q>>GFX.glowShift;post.d.forEach((r,i)=>{a=max(2,a>>1);b=max(2,b>>1);r.setSize(a,b);if(i<4)post.u[i].setSize(a,b)});post.ray.forEach(r=>r.setSize(max(2,W>>2),max(2,Q>>2)));refl.rt.setSize(max(2,floor(W*GFX.mirror)),max(2,floor(Q*GFX.mirror)));pOut.uniforms.px.value.set(1/W,1/Q);if(post.main.depthTexture)deep.size(W,Q)}
addEventListener('resize',resize);
const _fr=new THREE.Frustum(),lakeBox=new THREE.Box3(new V3(48,WY-.1,-300),new V3(700,WY+.1,300)),_sp=new V3();
const sunAt=new V3(1e9,0,0),_sx=new V3(),_sy=new V3();
function placeSun(p,E,slack,play){ // true when the kept shadow map is redrawn this frame
  const c=sun.shadow.camera,d=U.uSunDir.value;if(moving.visible!==play||c.right!==E)shadowDue=true;
  if(!shadowDue&&abs(p.x-sunAt.x)<=slack&&abs(p.z-sunAt.z)<=slack)return false;
  if(c.right!==E){Object.assign(c,{left:-E,right:E,top:E,bottom:-E,near:1,far:240});c.updateProjectionMatrix()}
  sunAt.copy(p);shadowDue=false;keepDue=true;moving.visible=play;still.children=play?stillPlay:stillPark;
  // step the square by whole texels along the light's own axes, so shadow edges stay put
  const t=2*E/sun.shadow.mapSize.x;_sx.crossVectors(UP,d).normalize();_sy.crossVectors(d,_sx);const a=p.x*_sx.x+p.z*_sx.z,b=p.x*_sy.x+p.z*_sy.z,da=Math.round(a/t)*t-a,db=Math.round(b/t)*t-b;
  sun.target.position.set(p.x,0,p.z).addScaledVector(_sx,da).addScaledVector(_sy,db);sun.position.copy(sun.target.position).addScaledVector(d,120);sun.updateMatrixWorld();sun.target.updateMatrixWorld();shadowTrees(p.x,p.z,E);return true}
function renderFrame(o){renderer.info.reset();frameN++;const m=mood,d=U.uSunDir.value,eye=U.uCam.value;U.uCalm.value=o.live?1:0;
  cam.updateMatrixWorld(true);eye.setFromMatrixPosition(cam.matrixWorld);_fr.setFromProjectionMatrix(_m2.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));updateLOD(eye);grass.follow(eye,_fr);gPet.follow(eye,_fr);vmSun.position.copy(d);
  const baked=placeSun(o.pos,o.shadow,o.slack,o.live);if(baked||o.live&&frameN%GFX.playerShadowEvery===0)shadowMap.needsUpdate=true;
  // one heavy pass a frame: the mirror waits when the shadows were just redrawn
  const mirrorOff=o.live&&!GFX.matchMirror,every=o.live?o.reflEvery:GFX.mirrorEvery;waterMat.uniforms.uRefl.value=mirrorOff?0:1;
  if(!baked&&!mirrorOff&&every&&frameN%every===0&&_fr.intersectsBox(lakeBox))renderReflection();
  waterMat.uniforms.fogDensity.value=scene.fog.density;
  fieldCull.set(GFX.cull&&o.live&&fieldCull.box.containsPoint(eye));renderer.autoClear=false;renderer.setRenderTarget(post.main);renderer.clear();
  // the depth is copied out once, from the world alone: the arms drawn next to the eye have a depth of their own
  post.main.resolveDepthBuffer=!!post.main.depthTexture;renderer.render(scene,cam);post.main.resolveDepthBuffer=false;if(post.main.depthTexture)deep.draw(o);
  if(o.vm){renderer.setRenderTarget(post.main);renderer.clearDepth();renderer.render(vmScene,o.vm)}
  fieldCull.set(false);
  if(!GFX.aa){const gl=renderer.getContext();gl.invalidateFramebuffer(gl.FRAMEBUFFER,[gl.DEPTH_ATTACHMENT])}  // nothing reads the finished picture's depth
  // on Low the glow starts at quarter size and takes one step fewer
  const steps=post.d.length-GFX.glowShift;let s=post.main;post.d.slice(0,steps).forEach((r,i)=>{const reach=i?1:1<<GFX.glowShift;pDown.uniforms.t.value=s.texture;pDown.uniforms.px.value.set(reach/s.width,reach/s.height);pDown.uniforms.k.value=i?0:1;pass(pDown,r);s=r});
  for(let i=steps-2;i>=0;i--){pUp.uniforms.t.value=s.texture;pUp.uniforms.b.value=post.d[i].texture;pUp.uniforms.px.value.set(1/s.width,1/s.height);pass(pUp,post.u[i]);s=post.u[i]}
  _sp.copy(cam.getWorldDirection(_v)).normalize();const fac=_sp.dot(d);let ra=0;if(fac>.12&&m.rays>.15){_v.copy(d).multiplyScalar(1000).add(U.uCam.value).project(cam);const sv=pRay.uniforms.s.value.set(_v.x*.5+.5,_v.y*.5+.5);pRay.uniforms.t.value=post.d[1-GFX.glowShift].texture;pRay.uniforms.l.value=.62;pass(pRay,post.ray[0]);pRay.uniforms.t.value=post.ray[0].texture;pRay.uniforms.l.value=.14;pass(pRay,post.ray[1]);ra=m.rays*ss(.12,.6,fac);void sv}
  const u=pOut.uniforms;u.t.value=post.main.texture;u.b.value=post.u[0].texture;u.r.value=post.ray[1].texture;u.ra.value=ra;u.rc.value.copy(m.sunC);u.ex.value=m.ex;u.sat.value=m.sat*(o.sat??1);u.tm.value=(frameN%64)*.7;pass(pOut,null)}
