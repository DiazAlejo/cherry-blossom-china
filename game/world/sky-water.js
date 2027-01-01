'use strict';
/* ================= sky and sun ================= */
const SKY=`uniform vec3 uZen,uHor,uSunC,uSunDir,uGnd,uCloudC;uniform float uCloud,uTime;uniform sampler2D uNoise;
vec3 sky(vec3 d){float h=max(d.y,0.);float s=max(dot(d,uSunDir),0.);vec3 c=mix(uHor,uZen,pow(smoothstep(0.,.75,h),.62));
 c+=uSunC*(pow(s,6.)*.1+pow(s,48.)*.4)*(1.-.5*h);
 if(d.y>.0){vec2 p=d.xz/(d.y+.12);vec2 q=p*.055+vec2(uTime*.0006,0.);float n=texture2D(uNoise,q).r*.6+texture2D(uNoise,q*2.7+.3).g*.28+texture2D(uNoise,q*7.1).r*.12;
  float cl=smoothstep(1.-uCloud,1.18-uCloud*.8,n+.22)*smoothstep(.0,.2,d.y);vec3 cc=mix(uCloudC,uCloudC*1.18+uSunC*.32*pow(s,3.),smoothstep(.45,.75,1.-n+.35*s));c=mix(c,cc,cl*.85);}
 c+=uSunC*smoothstep(.99955,.9998,s)*22.;
 return d.y<0.?mix(uHor,uGnd,smoothstep(0.,-.12,d.y)):c;}`;
const skyU={uZen:{value:new Col()},uHor:{value:new Col()},uSunC:{value:new Col()},uSunDir:U.uSunDir,uGnd:{value:new Col()},uCloudC:{value:new Col()},uCloud:{value:.5},uTime:U.uTime,uNoise:U.uNoise};
const skyMat=new THREE.ShaderMaterial({uniforms:skyU,side:THREE.BackSide,depthWrite:false,vertexShader:'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',fragmentShader:SKY+'varying vec3 vD;void main(){gl_FragColor=vec4(sky(normalize(vD)),1.);}'});
const skyMesh=new THREE.Mesh(new THREE.SphereGeometry(500,32,24),skyMat);skyMesh.frustumCulled=false;skyMesh.renderOrder=5;scene.add(skyMesh);
const envScene=new THREE.Scene();envScene.add(new THREE.Mesh(skyMesh.geometry,skyMat));
const sun=new THREE.DirectionalLight(0xffffff,3);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0006;sun.shadow.normalBias=.05;sun.shadow.radius=2.2;scene.add(sun,sun.target);
const vmScene=new THREE.Scene(),vmSun=new THREE.DirectionalLight(0xffffff,3);vmScene.add(vmSun,vmSun.target);
/* Buildings, trees and bunkers never move, so their shadows are drawn once into a kept map. While players move,
   each update starts from a copy of that map and adds only them. The kept map is redrawn when the shadow square moves or the sun does. */
const shadowMap=renderer.shadowMap,drawShadows=shadowMap.render,kept=new THREE.WebGLRenderTarget(2048,2048,{format:THREE.RedFormat,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter}),still=new THREE.Object3D(),moving=new THREE.Object3D(),casterEye=new THREE.Camera();casterEye.layers.enableAll();let keepDue=false;
function copyShadow(from,to){const gl=renderer.getContext(),fb=t=>renderer.properties.get(t).__webglFramebuffer;renderer.setRenderTarget(to);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fb(from));const n=to.width;gl.blitFramebuffer(0,0,n,n,0,0,n,n,gl.DEPTH_BUFFER_BIT,gl.NEAREST);gl.bindFramebuffer(gl.FRAMEBUFFER,fb(to))}
shadowMap.render=function(lights){if(!shadowMap.needsUpdate||!lights.length)return;
  const culled=fieldCull.on;fieldCull.set(false);  // shadows are thrown by the whole shapes
  if(keepDue){keepDue=false;drawShadows.call(shadowMap,lights,still,casterEye);const t=renderer.getRenderTarget();renderer.initRenderTarget(kept);copyShadow(sun.shadow.map,kept);renderer.setRenderTarget(t);shadowMap.needsUpdate=moving.visible}
  if(shadowMap.needsUpdate){const clear=renderer.clear;renderer.clear=()=>copyShadow(kept,sun.shadow.map);drawShadows.call(shadowMap,lights,moving,casterEye);renderer.clear=clear}
  fieldCull.set(culled)};
const L3=(r,g,b)=>new Col(r,g,b);
const mood={dir:[.44,.32,-.84],sunC:L3(1,.55,.24),sunI:4.1,zen:L3(.17,.25,.52),hor:L3(1,.6,.42),gnd:L3(.27,.2,.17),cl:L3(1,.62,.5),cloud:.52,fog:L3(.8,.55,.5),fogSun:L3(1.6,.8,.38),fd:.0021,fh:.008,env:.72,ex:.98,gust:[.6,-.4],glow:1.25,neon:2.3,rays:.9,sat:1.12,wind:new V3()};  // golden hour, the only look
const pmrem=new THREE.PMREMGenerator(renderer);
function lightScene(){const m=mood;U.uSunDir.value.set(...m.dir).normalize();skyU.uZen.value.copy(m.zen);skyU.uHor.value.copy(m.hor);skyU.uSunC.value.copy(m.sunC).multiplyScalar(min(m.sunI,3.6)/3.5);skyU.uGnd.value.copy(m.gnd);skyU.uCloudC.value.copy(m.cl);skyU.uCloud.value=m.cloud;
  sun.color.copy(m.sunC);sun.intensity=m.sunI;U.uSunCol.value.copy(m.sunC).multiplyScalar(m.sunI);U.uAmbU.value.copy(m.zen).lerp(m.hor,.62).multiplyScalar(m.env*1.3);U.uAmbD.value.copy(m.gnd).lerp(m.hor,.28).multiplyScalar(m.env*1.3);scene.fog.color.copy(m.fog);U.uFogSun.value.copy(m.fogSun);scene.fog.density=m.fd;U.uFogH.value=m.fh;scene.environmentIntensity=vmScene.environmentIntensity=m.env;
  vmSun.color.copy(sun.color);vmSun.intensity=m.sunI*.8;U.uGlow.value=m.glow;MAT.glow.emissiveIntensity=.12+m.glow*.55;MAT.lamp.emissiveIntensity=m.glow*1.6;
  scene.environment=vmScene.environment=pmrem.fromScene(envScene,0,1,1000).texture}
function tickWind(dt){const t=U.uTime.value,g=1+.35*sin(t*.31)+.3*sin(t*.83+1);mood.wind.set(mood.gust[0]*g,0,mood.gust[1]*g);U.uWind.value.copy(mood.wind);U.uFall.value.addScaledVector(mood.wind,dt*.95);U.uFall.value.y-=dt*(.72+.1*mood.wind.length());
  fPet.visible=petalsFall()||!app.ready;  // the loading page draws them on every level, or turning them on later would stop the game while their shader builds
  fPet.geometry.instanceCount=min(GFX.petals,app.mode==='game'?660:PETALS)}

/* ================= lake ================= */
const packed=(gl=>gl.getExtension('EXT_color_buffer_float')&&max(0,...gl.getInternalformatParameter(gl.RENDERBUFFER,gl.R11F_G11F_B10F,gl.SAMPLES))>=4)(renderer.getContext());
const hdr=o=>{const t=new THREE.WebGLRenderTarget(8,8,{type:THREE.HalfFloatType,...o});if(packed){t.texture.format=THREE.RGBFormat;t.texture.internalFormat='R11F_G11F_B10F'}return t}; // half the memory traffic; nothing reads alpha
const refl={cam:new THREE.PerspectiveCamera(),rt:hdr(),m:new M4()};
const waterMat=new THREE.ShaderMaterial({uniforms:{...U,...skyU,tR:{value:refl.rt.texture},tW:{value:waveNor},uRM:{value:refl.m},fogColor:{value:scene.fog.color},fogDensity:{value:0},uRefl:{value:1}},
 vertexShader:'varying vec3 vFogW;varying vec4 vR;uniform mat4 uRM;void main(){vec4 w=modelMatrix*vec4(position,1.);vFogW=w.xyz;vR=uRM*w;gl_Position=projectionMatrix*viewMatrix*w;}',
 fragmentShader:C3.fog_pars_fragment+SKY.replace('uSunC,uSunDir,uGnd','uSunC,uGnd')+`
 uniform sampler2D tR,uInfo;uniform float uRefl;uniform vec3 uWind,uSunCol;varying vec4 vR;
 uniform sampler2D tW;vec2 rip(vec2 p,float s,vec2 v){return (texture2D(tW,p*s+v*uTime).xy*2.-1.)*3.4;}
${CAUSTICS} void main(){vec3 V=cameraPosition-vFogW;float d=length(V);V/=d;vec2 w=vFogW.xz;float ws=length(uWind.xz);
  vec2 g=rip(w,.017,vec2(.005,.004))*.4+rip(w,.06,vec2(-.012,.009))*.34+rip(w.yx,.21,vec2(.03,.02))*.26;
  float amp=(.017+.011*ws)/(1.+d*.055);vec3 N=normalize(vec3(-g.x*amp,1.,-g.y*amp));
  float depth=1.;if(abs(w.x-20.)<208.&&abs(w.y)<208.)depth=clamp((${WY.toFixed(2)}-texture2D(uInfo,((w-vec2(${GX}.,${GZ}.))/${GC.toFixed(4)}+.5)/${GN+1}.).x)/2.4,0.,1.);
  float F=.02+.98*pow(1.-max(dot(N,V),0.),5.);F=clamp(F*1.15+.05,0.,1.);
  vec2 uv=vR.xy/vR.w+N.xz*vec2(1.1,1.6)*(.35+.65*depth);vec3 r=texture2D(tR,clamp(uv,.002,.998)).rgb;
  vec3 rs=reflect(-V,N);rs.y=abs(rs.y);r=mix(sky(rs),r,uRefl);
  vec3 deep=mix(vec3(.075,.12,.1),vec3(.012,.05,.06),depth)*(.35+.65*dot(uHor,vec3(.33)))*1.5;
  if(uCaus>.5){float shallow=smoothstep(0.,.06,depth)*smoothstep(.75,.2,depth)*smoothstep(70.,25.,d);if(shallow>0.)deep+=uSunCol*vec3(.1,.13,.1)*shallow*caustic(w-V.xz/max(V.y,.3)*depth*1.8,g*.3);}
  vec3 c=mix(deep,r,F);vec3 Hh=normalize(V+uSunDir);vec3 Ns=normalize(vec3(-g.x*amp*2.6,1.,-g.y*amp*2.6));c+=uSunCol*pow(max(dot(Ns,Hh),0.),900.)*3.2*smoothstep(0.,.1,uSunDir.y);
  float foam=smoothstep(.13,.0,depth+.05*sin(uTime*.8+w.x*.7+w.y*.9)+.03*texture2D(uNoise,w*.3+uTime*.01).r);c=mix(c,uHor*.55,foam*.35);
  gl_FragColor=vec4(airFog(c,vFogW),1.);}`});
const water=new THREE.Mesh(new THREE.PlaneGeometry(1500,1500,1,1).rotateX(-PI/2),waterMat);water.position.set(260,WY,0);water.frustumCulled=false;scene.add(water);
const _pl=new THREE.Plane(),_cp=new THREE.Vector4(),_qq=new THREE.Vector4();
cam.layers.enable(1);const noMirror=o=>o.traverse(q=>q.layers.set(1)),_flip=new M4().makeScale(1,-1,1).setPosition(0,2*WY,0);
function renderReflection(){const c=refl.cam;if(cam.matrixWorld.elements[13]<WY+.05)return;c.copy(cam);c.layers.set(0);c.matrixAutoUpdate=false;
  // mirror the camera, then flip its x so triangle winding stays the same
  c.matrixWorld.copy(_flip).multiply(cam.matrixWorld).multiply(_m2.makeScale(1,-1,1));c.matrixWorldInverse.copy(c.matrixWorld).invert();c.projectionMatrix.copy(cam.projectionMatrix);
  refl.m.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  _pl.set(UP,-(WY-.04)).applyMatrix4(c.matrixWorldInverse);_cp.set(_pl.normal.x,_pl.normal.y,_pl.normal.z,_pl.constant);const P=c.projectionMatrix.elements;
  _qq.set((Math.sign(_cp.x)+P[8])/P[0],(Math.sign(_cp.y)+P[9])/P[5],-1,(1+P[10])/P[14]);_cp.multiplyScalar(2/_cp.dot(_qq));P[2]=_cp.x;P[6]=_cp.y;P[10]=_cp.z+1;P[14]=_cp.w;c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  c.position.setFromMatrixPosition(c.matrixWorld);c.matrixWorldAutoUpdate=false;
  renderer.setRenderTarget(refl.rt);renderer.clear();renderer.render(scene,c)}
for(const o of[water,grass,gPet,fPet])noMirror(o);

/* ================= post: bloom, sun shafts, tone ================= */
const post={main:hdr({samples:2,resolveDepthBuffer:false}),d:[0,1,2,3,4].map(()=>hdr({depthBuffer:false})),u:[0,1,2,3].map(()=>hdr({depthBuffer:false})),ray:[0,1].map(()=>hdr({depthBuffer:false})),cam:new THREE.Camera(),sc:new THREE.Scene()};
const FV='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const fs=(u,f)=>new THREE.ShaderMaterial({uniforms:u,vertexShader:FV,fragmentShader:'varying vec2 v;'+f,depthTest:false,depthWrite:false});
const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),null);quad.frustumCulled=false;post.sc.add(quad);
const pDown=fs({t:{value:null},px:{value:new V2()},k:{value:0}},`uniform sampler2D t;uniform vec2 px;uniform float k;vec3 s(float x,float y){vec3 c=min(texture2D(t,v+px*vec2(x,y)).rgb,vec3(30.));if(k>.5){float l=max(c.r,max(c.g,c.b));c*=max(l-1.05,0.)/max(l,.001);c/=(1.+.06*l);}return c;}
 void main(){gl_FragColor=vec4((s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125+(s(0.,0.))*.25+(s(-2.,0.)+s(2.,0.)+s(0.,2.)+s(0.,-2.))*.0625,1.);}`);
const pUp=fs({t:{value:null},b:{value:null},px:{value:new V2()}},`uniform sampler2D t,b;uniform vec2 px;void main(){vec3 c=texture2D(t,v).rgb*4.;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);c+=texture2D(t,v+px*o).rgb;c+=texture2D(t,v+px*vec2(i==0?1.:i==1?-1.:0.,i==2?1.:i==3?-1.:0.)).rgb*2.;}gl_FragColor=vec4(texture2D(b,v).rgb+c/16.,1.);}`);
const pRay=fs({t:{value:null},s:{value:new V2()},l:{value:.4}},`uniform sampler2D t;uniform vec2 s;uniform float l;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}void main(){vec2 d=(s-v)*l/22.,p=v+d*h(gl_FragCoord.xy);vec3 c=vec3(0.);float w=1.;for(int i=0;i<22;i++){c+=clamp(texture2D(t,p).rgb-.75,0.,5.)*w;w*=.95;p+=d;}gl_FragColor=vec4(c/14.,1.);}`);
const pOut=fs({t:{value:null},b:{value:null},r:{value:null},ra:{value:0},rc:{value:new Col()},ex:{value:1},sat:{value:1},tm:{value:0},px:{value:new V2()},out:{value:0},fx:{value:0},rcas:{value:0}},`uniform sampler2D t,b,r;uniform float ra,ex,sat,tm,fx,rcas;uniform vec3 rc;uniform vec2 px;
 // the edge filter and the sharpening work on colours squeezed below one, so a bright sky does not outweigh what borders it
 vec3 K(vec3 c){return sqrt(c/(1.+max(c.r,max(c.g,c.b))));}float Y(vec3 c){float l=dot(c,vec3(.3,.59,.11));return sqrt(l/(1.+l));}vec3 T(vec2 p){vec3 c=texture2D(t,p).rgb;return c/(1.+dot(c,vec3(.3,.59,.11)));}
 vec3 aces(vec3 c){c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
 void main(){vec3 c=texture2D(t,v).rgb;float edge=0.;
  if(fx>.5){float m=Y(c),a=Y(texture2D(t,v+px*vec2(-.5,-.5)).rgb),b1=Y(texture2D(t,v+px*vec2(.5,-.5)).rgb),d=Y(texture2D(t,v+px*vec2(-.5,.5)).rgb),e=Y(texture2D(t,v+px*vec2(.5,.5)).rgb),lo=min(m,min(min(a,b1),min(d,e))),hi=max(m,max(max(a,b1),max(d,e)));
   if(hi-lo>max(.03,hi*.09)){vec2 q=vec2(-((a+b1)-(d+e)),((a+d)-(b1+e)));q=clamp(q/(min(abs(q.x),abs(q.y))+max((a+b1+d+e)*.03125,.0078)),-8.,8.)*px;vec3 A=.5*(T(v-q/6.)+T(v+q/6.)),B=A*.5+.25*(T(v-q*.5)+T(v+q*.5));float yb=sqrt(dot(B,vec3(.3,.59,.11)));vec3 k=yb<lo||yb>hi?A:B;c=k/max(1.-dot(k,vec3(.3,.59,.11)),.02);edge=1.;}}
  if(edge<.5){vec3 n0=texture2D(t,v+vec2(px.x,0.)).rgb,n1=texture2D(t,v-vec2(px.x,0.)).rgb,n2=texture2D(t,v+vec2(0.,px.y)).rgb,n3=texture2D(t,v-vec2(0.,px.y)).rgb;
   if(rcas>0.){vec3 a=K(n0),b2=K(n1),d2=K(n2),e2=K(n3),m=K(c),lo=min(min(a,b2),min(d2,e2)),hi=max(max(a,b2),max(d2,e2));
    vec3 h0=min(lo,m)/(4.*hi+.001),h1=(1.-max(hi,m))/(4.*lo-4.001),L=max(-h0,h1);float lobe=max(-.1875,min(max(L.r,max(L.g,L.b)),0.))*rcas;vec3 q=clamp((lobe*(a+b2+d2+e2)+m)/(4.*lobe+1.),0.,.995);q*=q;c=q/max(1.-max(q.r,max(q.g,q.b)),.004);}
   else c=max(c+clamp(c-(n0+n1+n2+n3)*.25,-.12,.12)*.35,0.);}
  c+=texture2D(b,v).rgb*.14+texture2D(r,v).rgb*rc*ra;c*=ex*1.12;c=aces(c);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat);
  vec2 q=v-.5;c*=1.-dot(q,q)*.42;c=mix(c*12.92,1.055*pow(max(c,vec3(.0001)),vec3(1./2.4))-.055,step(.0031308,c));c+=(fract(sin(dot(gl_FragCoord.xy+tm,vec2(12.9898,78.233)))*43758.5)-.5)*.005;gl_FragColor=vec4(c,1.);}`);
const pass=(m,rt)=>{quad.material=m;renderer.setRenderTarget(rt);renderer.render(post.sc,post.cam)};
