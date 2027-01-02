'use strict';
/* ================= High's two effects that read the finished picture's depth: corner shade and light shafts ================= */
// Both are laid over the world before the player's own arms and blaster are drawn.
const deep={
  corner:hdr({depthBuffer:false}),shaft:hdr({depthBuffer:false}),
  box:new V3(FX+2.2,9,FZ+2.2),  // a match is played inside this, up to this height
  size(W,H){this.corner.setSize(W>>1,H>>1);this.shaft.setSize(W>>2,H>>2)},
  draw(o){const D=post.main.depthTexture,P=cam.projectionMatrix.elements;this.k.value.set(1/P[0],1/P[5]);this.zed.value.set(P[10],P[14]);this.tz.value=D;this.eye.value.copy(cam.matrixWorld);
    if(GFX.corners)pass(this.pCorner,this.corner);
    const map=sun.shadow.map?.depthTexture,rays=GFX.shafts&&map?mood.rays:0;
    if(rays>.02){const u=this.pShaft.uniforms;u.tSun.value=map;u.toSun.value=sun.shadow.matrix;u.behind.value=o.live?1:0;pass(this.pShaft,this.shaft)}
    const u=this.pLay.uniforms;u.px.value.set(1/this.corner.width,1/this.corner.height,1/this.shaft.width,1/this.shaft.height);u.corners.value=GFX.corners;u.rays.value=rays>.02?rays:0;pass(this.pLay,post.main)}};
{const k=deep.k={value:new V2()},zed=deep.zed={value:new V2()},tz=deep.tz={value:null},eye=deep.eye={value:new M4()};
 // r: light left in the corner, g: metres to the surface
 deep.pCorner=fs({tz,k,zed},screenDepth+cornerSample+`void main(){vec3 p=at(v);gl_FragColor=vec4(cornerLight(p),min(-p.z,900.),0.,1.);}`);
 // r: metres of lit air the eye looks through, g: metres to the surface, b: the share of that air that is lit. behind: in a match the count starts where the eye's line leaves the field, so no shaft is ever drawn over a player
 deep.pShaft=fs({tz,k,zed,eye,tSun:{value:null},toSun:{value:null},behind:{value:0},box:{value:deep.box}},screenDepth+`uniform sampler2DShadow tSun;uniform mat4 eye,toSun;uniform float behind;uniform vec3 box;
 void main(){vec3 p=at(v);float z=-p.z;vec3 o=eye[3].xyz,d=mat3(eye)*p;float end=length(d);d/=end;float from=0.;
  if(behind>.5){vec3 a=(-box-o)/d,b=(box-o)/d,lo=min(a,b),hi=max(a,b);float i=max(lo.x,max(lo.y,lo.z)),e=min(hi.x,min(hi.y,hi.z));if(e>max(i,0.))from=e;}end=min(end,from+48.);
  float lit=0.,s=(end-from)/24.;if(s>0.){vec3 q=(toSun*vec4(o+d*(from+s*grain(floor(gl_FragCoord.xy))),1.)).xyz,dq=mat3(toSun)*d*s;
   for(int i=0;i<24;i++){vec2 e=min(q.xy,1.-q.xy);float w=smoothstep(0.,.06,min(e.x,e.y));if(w>0.)lit+=w*texture(tSun,vec3(q.xy,min(q.z,.9999)));q+=dq;}}
  gl_FragColor=vec4(lit*max(s,0.),min(z,900.),lit/24.,1.);}`);
 // spreads both over the full picture, the light added and the shade multiplied, taking only neighbours at the same distance. A rope thinner than the small pictures' pixels has none, and is left as drawn
 deep.pLay=fs({tz,k,zed,eye,tc:{value:deep.corner.texture},ts:{value:deep.shaft.texture},px:{value:new THREE.Vector4()},corners:{value:0},rays:{value:0},uSunDir:U.uSunDir,uSunCol:U.uSunCol},screenDepth+cornerSpread+`uniform sampler2D tc,ts;uniform vec4 px;uniform float corners,rays;uniform vec3 uSunDir,uSunCol;uniform mat4 eye;
 void main(){vec3 p=at(v);float z=min(-p.z,900.),shade=1.;vec3 light=vec3(0.);
  if(corners>.5&&z<42.)shade=cornerAt(tc,px.xy,z);
  if(rays>0.){float s=0.,n=.05,f=0.;for(int i=0;i<16;i++){vec3 q=texture2D(ts,v+(vec2(i&3,i>>2)-1.5)*px.zw).rgb;float w=max(0.,1.-abs(q.g-z)/(.2+.12*z));s+=q.r*w;f+=q.b*w;n+=w;}f/=n;
   // strongest where the eye looks through sun and shade both, so beams show and open air stays clear
   // the sky keeps a third: it has its own glow round the sun
   float ahead=max(dot(normalize(mat3(eye)*p),uSunDir),0.);light=uSunCol*rays*(1.-exp(-s/n*.045))*(.05+.2*ahead*ahead)*(.25+5.*f*(1.-f))*mix(1.,.3,smoothstep(60.,300.,z));}
  gl_FragColor=vec4(light,shade);}`);
 Object.assign(deep.pLay,{transparent:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.SrcAlphaFactor})}
