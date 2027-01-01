'use strict';
/* ================= match display ================= */
// low: under the middle of the picture, where it does not cover a bell being rung
function big(a,b='',low=false){const e=$('#big');e.classList.toggle('low',low);e.children[0].textContent=a;e.children[1].textContent=b}
function tip(t){const e=$('#tip');if(e.textContent!==t)e.textContent=t}
function feed(t,team){const e=document.createElement('div');e.className=team?'h':'f';e.textContent=t;$('#feed').prepend(e);while($('#feed').children.length>5)$('#feed').lastChild.remove();setTimeout(()=>e.remove(),4500)}
function hitMark(){const e=$('#hitm');e.style.transition='none';e.style.opacity=1;requestAnimationFrame(()=>{e.style.transition='opacity .45s .1s';e.style.opacity=0})}
let dropKey='';const shown=new Map();
function put(q,v,key='textContent'){const k=q+key;if(shown.get(k)===v)return;shown.set(k,v);const e=$(q);key==='opacity'?e.style.opacity=v:e[key]=v}
function hud(){if(!game.on)return;const m=max(0,Math.ceil(game.clock));put('#score .c',floor(m/60)+':'+String(m%60).padStart(2,'0'));
  for(let t=0;t<2;t++){let h='';for(const c of game.chars)if(c.team===t)h+=c.out?'<i class="x"></i>':'<i></i>';const q=t?'.b':'.a';put('#score em'+q,game.score[t]);put('#score .pips'+q,h,'innerHTML')}
  const b=BL[gun.id],s=gun.s,n=s.mag+(s.chamber?1:0);put('#gun',game.you.out||game.filmed?0:1,'opacity');put('#gun',game.you.team?'b':'','className');put('#cross',game.you.out||game.filmed||game.you.climb!=null||gun.run>.5?0:1,'opacity');
  // Under the magazines, so the panel grows no wider: with the score it may cover 2% of the screen. A round recorded before darts were counted has no count to show, and its file can hold anything
  const left=Number.isFinite(gun.dartsLeft)?`<i>${gun.dartsLeft} left</i>`:'';put('#gun',(gun.rel?'':`<b>${n}</b>`)+`<span><small>${gun.rel?'swapping':'/ '+s.spare}</small>${left}</span>`,'innerHTML');
  // drop marks: only Midnight keeps a 30 m mark, drawn while aiming
  const show=gun.ads>.6,k=show+':'+gun.id+':'+innerHeight+':'+Math.round(cam.fov);if(k!==dropKey){dropKey=k;let h=show?'':'<i class="d"></i>';if(show&&gun.id===2){const px=innerHeight/(2*Math.tan(cam.fov*PI/360)),r=30,a=solve(r,0,b.v)[0],y=(Math.tan(a)-gun.lift(b))*px;h+=`<i class="h" style="width:${22-r*.4}px;left:${-(11-r*.2)}px;top:${y.toFixed(1)}px"></i><span style="top:${y.toFixed(1)}px">${r} m</span>`}$('#cross').innerHTML=h}}
