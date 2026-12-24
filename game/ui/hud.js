'use strict';
/* ================= match display ================= */
function big(a,b=''){const e=$('#big');e.children[0].textContent=a;e.children[1].textContent=b}
function tip(t){const e=$('#tip');if(e.textContent!==t)e.textContent=t}
function feed(t,team){const e=document.createElement('div');e.className='glass '+(team?'h':'f');e.textContent=t;$('#feed').prepend(e);while($('#feed').children.length>5)$('#feed').lastChild.remove();setTimeout(()=>e.remove(),6500)}
function hitMark(){const e=$('#hitm');e.style.transition='none';e.style.opacity=1;requestAnimationFrame(()=>{e.style.transition='opacity .45s .1s';e.style.opacity=0})}
let dropKey='';const shown=new Map();
function put(q,v,key='textContent'){const k=q+key;if(shown.get(k)===v)return;shown.set(k,v);const e=$(q);key==='opacity'?e.style.opacity=v:e[key]=v}
function hud(){if(!game.on)return;const m=max(0,Math.ceil(game.clock));put('#score .c',floor(m/60)+':'+String(m%60).padStart(2,'0'));
  for(let t=0;t<2;t++){let h='';for(const c of game.chars)if(c.team===t)h+=c.out?'<i class="x"></i>':'<i></i>';const q=t?'#score .b':'#score .a';put(q+' em',game.score[t]);put(q+' .pips',h,'innerHTML')}
  const b=BL[gun.id],s=gun.s,n=s.mag+(s.chamber?1:0);put('#gun',game.you.out?0:1,'opacity');put('#gun',game.you.team?'glass b':'glass','className');put('#cross',game.you.out||gun.run>.5?0:1,'opacity');put('#gun .n',b.name);put('#gun .m',gun.rel?'<small>swapping</small>':`${n} <small>/ ${s.spare} mags</small>`,'innerHTML');
  let h='';for(let i=0;i<LOAD;i++)h+=i<LOAD-n?'<i class="x"></i>':'<i></i>';put('#darts',h,'innerHTML');
  put('#gun .c',gun.chrono?`Last shot ${gun.chrono.toFixed(0)} fps at the muzzle`:`Chronographed at ${(b.v*FPS).toFixed(0)} fps`);
  // drop marks: where the dart lands at each range for this blaster, drawn while aiming
  const show=gun.ads>.6,k=show+':'+gun.id+':'+innerHeight+':'+Math.round(cam.fov);if(k!==dropKey){dropKey=k;let h=show?'':'<i class="d"></i>';if(show){const px=innerHeight/(2*Math.tan(cam.fov*PI/360));for(const r of[10,15,20,25,30]){if(r<=b.zero+1)continue;const a=solve(r,0,b.v)[0],y=(Math.tan(a)-gun.lift(b))*px;if(y>innerHeight*.4||r/b.v>.7)break;h+=`<i class="h" style="width:${22-r*.4}px;left:${-(11-r*.2)}px;top:${y.toFixed(1)}px"></i><span style="top:${y.toFixed(1)}px">${r} m</span>`}}$('#cross').innerHTML=h}}
const mapC=$('#map'),mapX=mapC.getContext('2d'),mapBase=(()=>{const[c,x]=cv(mapC.width,mapC.height),k=c.width/(FX*2+3),X=v=>(v+FX+1.5)*k,Z=v=>(v+FZ+1.2)*k;x.strokeStyle='rgba(255,246,242,.55)';x.lineWidth=2;x.strokeRect(X(-FX),Z(-FZ),FX*2*k,FZ*2*k);x.fillStyle='rgba(255,246,242,.5)';
  // each piece's footprint, straight from what blocks a player
  for(const b of bunkers)for(const o of b.solids){x.save();x.translate(X(o.x),Z(o.z));x.beginPath();if(o.r!==undefined)x.arc(0,0,o.r*k,0,TAU);else{x.rotate(-Math.atan2(o.s,o.c));x.rect(-o.hx*k,-o.hz*k,2*o.hx*k,2*o.hz*k)}x.fill();x.restore()}return c})();
function drawMap(){const c=mapC,x=mapX,k=c.width/(FX*2+3),X=v=>(v+FX+1.5)*k,Z=v=>(v+FZ+1.2)*k;x.clearRect(0,0,c.width,c.height);x.drawImage(mapBase,0,0);
  for(const e of game.chars){if(e.out)continue;const spotted=e.team===game.you.team||game.chars.some(o=>o.team===game.you.team&&o!==game.you&&!o.out&&o.seen===e);if(!spotted)continue;x.save();x.translate(X(e.x),Z(e.z));x.rotate(-e.yaw);x.fillStyle=e===game.you?'#fff':TEAM[e.team].c;x.beginPath();x.moveTo(0,-13);x.lineTo(9,9);x.lineTo(-9,9);x.fill();x.restore()}
  if(flag.state==='centre'||flag.by){x.fillStyle='#ff6fb0';x.beginPath();x.arc(X(flag.g.position.x),Z(flag.g.position.z),7,0,TAU);x.fill()}}
