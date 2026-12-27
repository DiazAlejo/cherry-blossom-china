'use strict';
/* ================= sound, all synthesised ================= */
// `audio` stays null until a click or a key, so nothing is scheduled on a context that cannot play yet
let audio=null,built=null;
const VOICES=20;  // the most sounds at once
function wake(){audio??=built??makeAudio();audio.ctx.resume()}  // a browser starts sound only from a click or a key
function makeAudio(){const A=globalThis.soundDevice??new (window.AudioContext||window.webkitAudioContext)(),now=()=>A.currentTime,master=A.createGain(),comp=A.createDynamicsCompressor();master.gain.value=0;comp.threshold.value=-14;comp.ratio.value=5;master.connect(comp).connect(A.destination);
  const nb=A.createBuffer(1,A.sampleRate*3,A.sampleRate),nd=nb.getChannelData(0);let b0=0;const pb=A.createBuffer(1,A.sampleRate*3,A.sampleRate),pd=pb.getChannelData(0);for(let i=0;i<nd.length;i++){nd[i]=Math.random()*2-1;b0=b0*.985+nd[i]*.12;pd[i]=b0}
  // short outdoor reverb: sparse early slaps off the pavilions and a soft tail
  const ir=A.createBuffer(2,A.sampleRate*1.5,A.sampleRate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<d.length;i++){const t=i/A.sampleRate;d[i]=(Math.random()*2-1)*exp(-t*5.5)*.3*(Math.random()<.35?1:.2)}}
  const verb=A.createConvolver();verb.buffer=ir;const vg=A.createGain();vg.gain.value=.5;verb.connect(vg).connect(master);
  const bus={};for(const k of['blasters','steps','nature','signals','music'])(bus[k]=A.createGain()).connect(master);const amb=bus.nature,level=k=>settings[k]**2;  // squared, so half way sounds about half as loud
  const G=(v,to)=>{const g=A.createGain();g.gain.value=v;g.connect(to);return g},F=(t,f,q,to)=>{const n=A.createBiquadFilter();n.type=t;n.frequency.value=f;n.Q.value=q;n.connect(to);return n};
  const loop=(buf,to,rate=1)=>{const s=A.createBufferSource();s.buffer=buf;s.loop=true;s.playbackRate.value=rate;s.connect(to);s.start(0,Math.random()*2);return s};
  const wg=G(.0,amb),wf=F('bandpass',420,.6,wg);loop(pb,wf);const wg2=G(0,amb),wf2=F('highpass',1800,.4,wg2);loop(nb,wf2,.7);         // wind body and leaf hiss
  const lp=A.createStereoPanner();lp.connect(amb);const lg=G(0,lp),lf=F('bandpass',620,.8,lg);loop(nb,lf,.5);const lg2=G(0,lp),lf2=F('bandpass',1500,2.2,lg2);loop(nb,lf2,.33);   // water
  // the listener is the camera. Firefox has only the older calls for it
  const L=A.listener,fwd=new V3(),up=new V3(),ear=()=>{const c=cam.position;fwd.set(0,0,-1).applyQuaternion(cam.quaternion);up.set(0,1,0).applyQuaternion(cam.quaternion);
    if(!L.positionX){L.setPosition(c.x,c.y,c.z);L.setOrientation(fwd.x,fwd.y,fwd.z,up.x,up.y,up.z);return}
    L.positionX.value=c.x;L.positionY.value=c.y;L.positionZ.value=c.z;L.forwardX.value=fwd.x;L.forwardY.value=fwd.y;L.forwardZ.value=fwd.z;L.upX.value=up.x;L.upY.value=up.y;L.upZ.value=up.z};
  // HRTF is the model of a head: it tells front from behind and above from below, where equalpower knows only left and right.
  // It is silent until the browser has loaded its head measurements, which making the first one starts, so one is made here
  const placed=(x,y,z)=>new PannerNode(A,{panningModel:'HRTF',rolloffFactor:0,positionX:x,positionY:y,positionZ:z});placed(0,0,-1);
  // Every sound under way: its distance, its gain, when it ends and what plays in it. A sound with no place is your own or a signal, at distance 0
  const voices=[],cut=v=>{const t=now();v.g.gain.setTargetAtTime(0,t,.004);for(const s of v.src)s.stop(t+.03)};
  const room=d=>{const t=now();let far=0;for(let i=voices.length;i--;)if(voices[i].end<=t)voices.splice(i,1);if(voices.length<VOICES)return true;
    for(let i=1;i<voices.length;i++)if(voices[i].d>voices[far].d)far=i;if(d>voices[far].d)return false;cut(voices.splice(far,1)[0]);return true};
  // where a sound goes, or null when there is no room for one this far away: noise and tone then play nothing
  const out=(o={})=>{let v=o.v??1,d=0,p;if(o.at){const c=cam.position,x=o.at.x,y=o.at.y??1,z=o.at.z;d=hypot(x-c.x,z-c.z,y-c.y);if(!room(d))return null;ear();v*=(o.level??Math.SQRT1_2)/(1+pow(d/(o.ref??6),1.35));p=placed(x,y,z)}else{room(0);v*=Math.SQRT1_2;p=A.createGain()}
    const g=A.createGain(),to=o.bus??'blasters';g.gain.value=v;g.connect(o.lp?F('lowpass',o.lp,.7,p):p);p.connect(bus[to]);if(o.verb){const s=A.createGain();s.gain.value=o.verb*level(to);p.connect(s).connect(verb)}voices.push(g.voice={d,g,end:now(),src:[]});return g};
  const run=(s,g,t,end,from)=>{from===undefined?s.start(t):s.start(t,from);s.stop(end);g.voice.src.push(s);g.voice.end=max(g.voice.end,end)};
  const env=(g,t,a,d,v)=>{g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+d)};
  const noise=(to,t,{f=1000,q=1,type='bandpass',a=.001,d=.05,v=1,f2,buf=nb})=>{if(!to)return;const s=A.createBufferSource(),b=A.createBiquadFilter(),g=A.createGain();s.buffer=buf;b.type=type;b.Q.value=q;b.frequency.setValueAtTime(f,t);if(f2)b.frequency.exponentialRampToValueAtTime(f2,t+a+d);env(g,t,a,d,v);s.connect(b).connect(g).connect(to);run(s,to,t,t+a+d+.02,Math.random()*2)};
  const tone=(to,t,{f=400,f2,type='sine',a=.001,d=.1,v=1})=>{if(!to)return;const o=A.createOscillator(),g=A.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+a+d);env(g,t,a,d,v);o.connect(g).connect(to);run(o,to,t,t+a+d+.02)};
  const pluck=(f,t,v,bus='music')=>{const g=out({v:v*.5,bus,verb:.9}),o=A.createOscillator(),o2=A.createOscillator(),h=A.createGain(),h2=A.createGain();o.type='triangle';o.frequency.setValueAtTime(f*1.012,t);o.frequency.exponentialRampToValueAtTime(f,t+.06);o2.type='sine';o2.frequency.value=f*2.003;env(h,t,.004,2.6,.5);env(h2,t,.002,.9,.22);o.connect(h).connect(g);o2.connect(h2).connect(g);run(o,g,t,t+2.8);run(o2,g,t,t+1)};
  const PENT=[293.66,329.63,369.99,440,493.88,587.33,659.25,739.99];let nb1=0,nb2=2,step=3,windV=0;
  const bird=()=>{const t=now()+.05,k=floor(Math.random()*4),far=.25+Math.random()*.5,a=Math.random()*TAU,c=U.uCam.value,at={x:c.x+cos(a)*14,y:6,z:c.z+sin(a)*14},g=out({v:.15*far,at,ref:12,bus:'nature',verb:1.2});const base=2300+Math.random()*1500;
    if(k===0)for(let i=0;i<4+Math.random()*4;i++)tone(g,t+i*.13,{f:base*1.15,f2:base*(.86+.1*(i%2)),d:.085,a:.012});
    else if(k===1){tone(g,t,{f:base*.72,f2:base*.78,d:.26,a:.04});tone(g,t+.33,{f:base*.62,f2:base*.58,d:.34,a:.04})}
    else if(k===2)for(let i=0;i<9;i++)tone(g,t+i*.055,{f:base*(1.3-.04*i),f2:base*1.05,d:.035,a:.006,v:.8});
    else{tone(g,t,{f:base*.8,f2:base*1.25,d:.15,a:.03});tone(g,t+.2,{f:base*1.22,f2:base*.9,d:.2,a:.02});tone(g,t+.46,{f:base*1.02,f2:base*1.06,d:.12,a:.02})}};
  const api={ctx:A,voices,ear,
    // only wind and water always sound. Chrome does not move the gain of a silent group, so an eased change would still be on its way at the next shot
    mix(){const ease=(g,v)=>{g.gain.cancelScheduledValues(now());g.gain.setTargetAtTime(v,now(),.05)};ease(master,settings.mute?0:1.4*level('volume'));for(const k in bus)k==='nature'?ease(amb,level(k)):bus[k].gain.value=level(k)},due:0,
    tick(step_,p,gameOn){ear();if((api.due+=step_)<.1)return;const dt=api.due,t=now(),w=mood.wind.length(),k=gameOn?.55:1;windV=damp(windV,w,1.5,dt);wg.gain.setTargetAtTime((.1+.13*windV)*k,t,.3);wf.frequency.setTargetAtTime(300+130*windV+60*sin(t*.4),t,.4);wg2.gain.setTargetAtTime((.004+.012*windV)*k,t,.3);
      const sx=shoreX(p.z)+3,dl=min(max(0,sx-p.x),abs(hypot(p.x-ISLE.x,p.z-ISLE.z)-20)+(p.x<sx?99:0)),lv=1/(1+dl*.16);lg.gain.setTargetAtTime(.05*lv*(1+.3*sin(t*.9))*k,t,.3);lg2.gain.setTargetAtTime(.055*lv*(.6+.4*sin(t*1.7+sin(t*.6)*2))*k,t,.2);lp.pan.setTargetAtTime(clamp(cos(cam.rotation.y)*.5*(p.x<sx?1:0),-1,1),t,.3);
      if(lv>.25&&Math.random()<dt*2.6*lv)tone(out({v:.035*lv,bus:'nature',verb:.5}),t,{f:420+Math.random()*500,f2:900+Math.random()*700,d:.05,a:.008});
      if((nb1-=dt)<0){nb1=1.7+Math.random()*4;bird()}
      api.due=0;if((nb2-=dt)<0&&!gameOn){const n=1+floor(Math.random()*3);for(let i=0;i<n;i++){step=clamp(step+floor(Math.random()*5)-2,0,7);pluck(PENT[step]*.5,t+i*(.42+Math.random()*.1),.09)}nb2=3.2+Math.random()*4.5}},
    foot(k,v=1,at,lp){const g=out({v:.3*v,bus:'steps',at,lp,level:1}),t=now();if(k==='wood'){tone(g,t,{f:150+Math.random()*30,f2:80,d:.09,v:.8});noise(g,t,{f:700,d:.05,v:.35})}else if(k==='stone'){noise(g,t,{f:1700,q:.8,d:.035,v:.3});noise(g,t+.02,{f:500,d:.06,v:.35})}else noise(g,t,{f:900,f2:380,q:.6,d:.1,a:.012,v:.35})},
    // spring blasters: sear click, plunger slap and air pop, then the coil ringing; each frame has its own body
    fire(id,at,v=1,lp){const t=now(),g=out({v:v*1.15,at,lp,ref:7,verb:.35}),k=id===0?{thump:165,pop:900,ring:[410,655,1180],rd:.16,bv:1,air:.09}:id===1?{thump:260,pop:1700,ring:[760,1240,2100],rd:.09,bv:.72,air:.05}:{thump:98,pop:560,ring:[230,372,705,1330],rd:.3,bv:1.25,air:.15};
      noise(g,t,{f:4200,q:2,d:.008,v:.4});tone(g,t+.006,{f:k.thump*1.9,f2:k.thump*.62,d:.085,v:.9*k.bv});noise(g,t+.006,{f:k.pop*2.2,f2:k.pop*.5,q:.7,d:k.air,v:.75*k.bv});noise(g,t+.012,{f:2600,q:1.4,d:.02,v:.5});k.ring.forEach((f,i)=>tone(g,t+.01,{f:f*(1+.02*Math.random()),f2:f*.985,type:i?'sine':'triangle',d:k.rd/(1+i*.4),v:.13/(1+i*.5)}))},
    prime(id,ph,at,v=1,lp){const t=now(),g=out({v:v*.55,at,lp,ref:4}),f=id===0?1500:id===1?2500:1050;if(!ph){for(let i=0;i<(id===2?7:5);i++)noise(g,t+i*.014,{f:f*(1+i*.05),q:5,d:.012,v:.35});tone(g,t,{f:f*.13,f2:f*.24,type:'triangle',d:.1,v:.22});noise(g,t+.085,{f:f*1.3,q:2,d:.025,v:.8})}else{noise(g,t,{f:f*.8,q:1.5,d:.03,v:.5});noise(g,t+.05,{f:f*1.7,q:2.5,d:.022,v:1});tone(g,t+.05,{f:f*.16,f2:f*.1,d:.05,v:.5})}},
    mag(ph,at,v=1){const t=now(),g=out({v:v*.6,at,ref:4});if(ph===0){noise(g,t,{f:3000,q:4,d:.015,v:.7});noise(g,t+.05,{f:1200,f2:700,q:1,d:.09,v:.35})}else if(ph===1){noise(g,t,{f:900,q:1.2,d:.05,v:.5});noise(g,t+.07,{f:2400,q:3,d:.02,v:1});tone(g,t+.07,{f:240,f2:120,d:.05,v:.6})}else noise(g,t,{f:5200,q:6,d:.01,v:.5})},
    dry(){const g=out({v:.4}),t=now();noise(g,t,{f:3400,q:5,d:.012});tone(g,t+.004,{f:700,f2:500,d:.02,v:.3})},
    thup(kind,at,v=1){const t=now(),g=out({v:v*.8,at,ref:5,verb:.12});if(kind==='stone'){noise(g,t,{f:1700,q:1.1,d:.03,v:.8});tone(g,t,{f:320+Math.random()*40,f2:240,d:.04,v:.5})}else if(kind==='wood'){tone(g,t,{f:240+Math.random()*60,f2:150,type:'triangle',d:.07,v:.9});noise(g,t,{f:900,d:.03,v:.5})}else if(kind==='porcelain'){const f=1500+Math.random()*120;tone(g,t,{f,f2:f*.99,d:.22,v:.35});tone(g,t,{f:f*2.31,f2:f*2.29,d:.12,v:.15});noise(g,t,{f:3200,q:2,d:.012,v:.5})}else if(kind==='steel'){const f=560+Math.random()*30;[1,2.76,5.4].forEach((k,i)=>tone(g,t,{f:f*k,f2:f*k*.995,d:.9/(1+i),v:.4/(1+i)}));noise(g,t,{f:3800,q:2,d:.01,v:.5})}else if(kind==='drum'){tone(g,t,{f:118+Math.random()*10,f2:78,d:.32,v:1});noise(g,t,{f:600,f2:200,d:.05,v:.4})}else if(kind==='body'){noise(g,t,{f:800,f2:300,d:.06,v:1});tone(g,t,{f:150,f2:80,d:.07,v:.7})}else noise(g,t,{f:2200,f2:900,d:.025,v:.3})},
    // loud: how hard the clapper struck, 0..1
    bell(at,loud=1){const t=now(),g=out({v:.9*loud,at,ref:14,bus:'signals',verb:.7});for(const[f,d,v]of[[392,2.6,.5],[786,2,.25],[1049,1.5,.2],[1571,1,.12],[2094,.6,.08]])tone(g,t,{f,f2:f*.997,d,v,a:.003});noise(g,t,{f:2600,q:2,d:.03,v:.5})},
    whiz(at){const g=out({v:.32,at,ref:3}),t=now();noise(g,t,{f:2600,f2:1100,q:3,a:.05,d:.13,v:.8})},
    ui(f=880,d=.12,v=.2){tone(out({v,bus:'signals'}),now(),{f,d,type:'triangle'})},
    // menu sounds: a tick to move, a rising pair to confirm, a falling pair to go back
    menu(k){const t=now(),g=out({v:.16,bus:'music'}),n=(f,at,d)=>tone(g,t+at,{f,d,type:'triangle'});if(k==='move')n(520,0,.05);else if(k==='back'){n(660,0,.07);n(440,.06,.1)}else{n(660,0,.07);n(990,.06,.14)}},
    horn(l=.9){const t=now(),g=out({v:.32,bus:'signals',verb:.8});for(const f of[311,392,466]){const o=A.createOscillator(),h=A.createGain(),b=A.createBiquadFilter();o.type='sawtooth';o.frequency.value=f*(1+Math.random()*.004);b.type='lowpass';b.frequency.value=1900;h.gain.setValueAtTime(0.0001,t);h.gain.linearRampToValueAtTime(.4,t+.03);h.gain.setValueAtTime(.4,t+l);h.gain.exponentialRampToValueAtTime(.0001,t+l+.18);o.connect(b).connect(h).connect(g);run(o,g,t,t+l+.2)}},
    chord(win,bus='signals'){const t=now();(win?[0,2,4,7]:[4,2,0]).forEach((n,i)=>pluck(PENT[n]*(win?1:.5),t+i*.13,.6,bus))}};
  api.mix();return api}
// built while the page loads, so the first click does not stall on it. Held until then, though a browser may let it run
// at once. Where Web Audio is off this fails, and the game loads without it: an error here would stop the files after this one
try{built=makeAudio();built.ctx.suspend()}catch{}
