'use strict';
/* ================= the screen effects, as passes of the postprocessing library ================= */
// Every level runs these passes in this order. view: what renderFrame was asked to draw.
// No pass swaps the composer's two pictures: the world is drawn into the first, each effect keeps targets of its own, and
// the last pass joins them on the screen. The second picture is therefore never drawn to and takes no memory on the chip.
class GamePass extends Pass{constructor(name){super(name,null,null);this.needsSwap=false;this.view=null}}

class WorldPass extends GamePass{
  setSize(W,H){refl.rt.setSize(max(2,floor(W*GFX.mirror)),max(2,floor(H*GFX.mirror)));if(post.main.depthTexture)deep.size(W,H)}
  render(renderer,main){const o=this.view;
    fieldCull.set(GFX.cull&&o.live&&fieldCull.box.containsPoint(U.uCam.value));renderer.setRenderTarget(main);renderer.clear();
    // the depth is copied out once, from the world alone: the arms drawn next to the eye have a depth of their own
    main.resolveDepthBuffer=!!main.depthTexture;renderer.render(scene,cam);main.resolveDepthBuffer=false;if(main.depthTexture)deep.draw(o);
    if(o.vm){renderer.setRenderTarget(main);renderer.clearDepth();renderer.render(vmScene,o.vm)}
    fieldCull.set(false);
    if(!GFX.aa){const gl=renderer.getContext();gl.invalidateFramebuffer(gl.FRAMEBUFFER,[gl.DEPTH_ATTACHMENT])}}}  // nothing reads the finished picture's depth

// on Low the glow starts at quarter size and takes one step fewer
class GlowPass extends GamePass{
  setSize(W,H){let a=W>>GFX.glowShift,b=H>>GFX.glowShift;post.d.forEach((r,i)=>{a=max(2,a>>1);b=max(2,b>>1);r.setSize(a,b);if(i<4)post.u[i].setSize(a,b)})}
  render(renderer,main){const steps=post.d.length-GFX.glowShift;let s=main;
    post.d.slice(0,steps).forEach((r,i)=>{const reach=i?1:1<<GFX.glowShift;pDown.uniforms.t.value=s.texture;pDown.uniforms.px.value.set(reach/s.width,reach/s.height);pDown.uniforms.k.value=i?0:1;pass(pDown,r);s=r});
    for(let i=steps-2;i>=0;i--){pUp.uniforms.t.value=s.texture;pUp.uniforms.b.value=post.d[i].texture;pUp.uniforms.px.value.set(1/s.width,1/s.height);pass(pUp,post.u[i]);s=post.u[i]}}}

// streaks from the sun over the whole picture, read from the glow's small pictures. strength is 0 while the sun is behind the eye
class SunPass extends GamePass{
  strength=0;
  setSize(W,H){post.ray.forEach(r=>r.setSize(max(2,W>>2),max(2,H>>2)))}
  render(){const m=mood,d=U.uSunDir.value;_sp.copy(cam.getWorldDirection(_v)).normalize();const fac=_sp.dot(d);this.strength=0;if(fac<=.12||m.rays<=.15)return;
    _v.copy(d).multiplyScalar(1000).add(U.uCam.value).project(cam);pRay.uniforms.s.value.set(_v.x*.5+.5,_v.y*.5+.5);
    pRay.uniforms.t.value=post.d[1-GFX.glowShift].texture;pRay.uniforms.l.value=.62;pass(pRay,post.ray[0]);pRay.uniforms.t.value=post.ray[0].texture;pRay.uniforms.l.value=.14;pass(pRay,post.ray[1]);
    this.strength=m.rays*ss(.12,.6,fac)}}

// edge filter, sharpening, glow, sun streaks, tone, colour and the darker rim, in one draw
class FinishPass extends GamePass{
  setSize(W,H){pOut.uniforms.px.value.set(1/W,1/H)}
  render(renderer,main){const m=mood,u=pOut.uniforms;u.t.value=main.texture;u.b.value=post.u[0].texture;u.r.value=post.ray[1].texture;u.ra.value=sunPass.strength;u.rc.value.copy(m.sunC);u.ex.value=m.ex;u.sat.value=m.sat*(this.view.sat??1);u.tm.value=(frameN%64)*.7;
    pass(pOut,null)}}

const composer=new EffectComposer(null,{frameBufferType:THREE.HalfFloatType}),sunPass=new SunPass('sun');
composer.inputBuffer=post.main;composer.outputBuffer=post.main.clone();  // the library's own pictures have no packed format, which halves the memory traffic
composer.setRenderer(renderer);
for(const p of[new WorldPass('world'),new GlowPass('glow'),sunPass,new FinishPass('finish')])composer.addPass(p);
