'use strict';
/* ================= blasters: three Shrike S9, each with its own colorway and tuning ================= */
const LOAD=25;  // darts in a loaded blaster, the one in the barrel included; the magazine model holds as many
const BL=[
 {id:0,name:'Shrike S9 Lantern',way:'lantern',v:65,mags:5,back:.15,fwd:.15,reload:1.75,stab:1,ads:52,zero:12},
 {id:1,name:'Shrike S9 Carbon',way:'carbon',v:55,mags:4,back:.1,fwd:.09,reload:1.15,stab:1.15,ads:58,zero:9},
 {id:2,name:'Shrike S9 Midnight',way:'midnight',v:75,mags:4,back:.26,fwd:.24,reload:2.05,stab:.55,ads:36,zero:18}];
// Blaster space: metres, the bore along -Z, the origin on the bore above the trigger
const AT=Object.fromEntries(Object.entries(ARMS.at).map(([k,p])=>[k,new V3(...p)])),SIGHT=AT.sight_axis.y,MAGC=new V3(0,-.1,-.065);  // MAGC is the magazine's middle
const GG=Object.fromEntries(['body','bolt','charge','trigger','mag','smoke','follower','glass','marks'].map(k=>[k,model('gun_'+k)]));GG.marks.computeVertexNormals();{const u=GG.marks.attributes.aN;GG.marks.setAttribute('uv',new THREE.BufferAttribute(Float32Array.from(u.array,x=>x/4000),2))}
const farGun=model('gunFar'),nearGun=joined([GG.body,GG.bolt,GG.charge,GG.trigger]),handMag=joined([GG.mag,GG.smoke]).translate(-MAGC.x,-MAGC.y,-MAGC.z);
const gunPaint={},gunMats={};for(const k in ARMS.ways){const p=gunPaint[k]=newPaint();ARMS.slots.forEach((s,i)=>dab(p,i,ARMS.ways[k].colors[i],s));gunMats[k]=paintMat(p)}
const slotOfGun=n=>ARMS.slots.findIndex(s=>s.name===n);
// The dot sits where the dart is aimed, the middle of the view, and shows only through the glass, as in a real reflex sight
const glassMat=M(new THREE.MeshStandardMaterial({color:0x0a0d10,roughness:.04,transparent:true,depthWrite:false,side:THREE.DoubleSide}),'reticle',s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`vec2 a=vViewPosition.xy/vViewPosition.z*1000.;float r=length(a),px=fwidth(r),fr=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
 float ring=smoothstep(1.1+px,1.1,abs(r-23.)),dot0=smoothstep(1.8+px,1.8,r);vec2 q=abs(a);float tick=smoothstep(.9+px,.9,min(q.x,q.y))*step(23.,r)*smoothstep(31.+px,31.,r),on=max(dot0,max(ring,tick)*.8);
 vec3 coat=mix(vec3(.46,.36,.74),vec3(.8,.55,.3),fr);gl_FragColor=vec4(totalSpecular*(.35+coat*.5)+coat*.01+vec3(3.4,.22,.05)*on,max(.1+.25*fr,on));`)});
const marksOf={};globalThis.loading=Promise.all(BL.map(async b=>{const im=new Image();const[at,size]=ARMS.ways[b.way].marks,url=URL.createObjectURL(new Blob([modelBytes.subarray(at,at+size)],{type:'image/webp'}));im.src=url;await im.decode();URL.revokeObjectURL(url);const t=new THREE.Texture(im);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;t.needsUpdate=true;marksOf[b.way]=Std({map:t,transparent:true,roughness:.6,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2},'marks')}));
