'use strict';
let frameN=0,shadowDue=true;
function resize(){const w=max(2,innerWidth),h=max(2,innerHeight),pr=min(devicePixelRatio||1,sqrt(GFX.pixels/(w*h)));renderer.setPixelRatio(pr);cam.aspect=w/h;cam.updateProjectionMatrix();composer.setSize(w,h,false)}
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
function renderFrame(o){renderer.info.reset();frameN++;const d=U.uSunDir.value,eye=U.uCam.value;U.uCalm.value=o.live?1:0;
  cam.updateMatrixWorld(true);eye.setFromMatrixPosition(cam.matrixWorld);_fr.setFromProjectionMatrix(_m2.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));updateLOD(eye);grass.follow(eye,_fr);gPet.follow(eye,_fr);vmSun.position.copy(d);
  const baked=placeSun(o.pos,o.shadow,o.slack,o.live);if(baked||o.live&&frameN%GFX.playerShadowEvery===0)shadowMap.needsUpdate=true;
  // one heavy pass a frame: the mirror waits when the shadows were just redrawn
  const mirrorOff=o.live&&!GFX.matchMirror,every=o.live?o.reflEvery:GFX.mirrorEvery;waterMat.uniforms.uRefl.value=mirrorOff?0:1;
  if(!baked&&!mirrorOff&&every&&frameN%every===0&&_fr.intersectsBox(lakeBox))renderReflection();
  waterMat.uniforms.fogDensity.value=scene.fog.density;
  composer.passes.forEach(p=>p.view=o);composer.render(0)}
