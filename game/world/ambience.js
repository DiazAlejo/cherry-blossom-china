'use strict';
function nearLamps(p){let a=null,b=null,da=1e9,db=1e9;for(const l of lanterns){const d=(l[0]-p.x)**2+(l[2]-p.z)**2;if(d<da){b=a;db=da;a=l;da=d}else if(d<db&&(!a||hypot(l[0]-a[0],l[2]-a[2])>5)){b=l;db=d}}
  [a,b].forEach((l,i)=>{if(l){const d=sqrt(i?db:da);lampL[i].position.set(l[0],l[1]-.6,l[2]);lampL[i].intensity=mood.glow*5*ss(26,8,d);lampL[i].updateMatrixWorld()}})}
const tour=t=>{const a=t*.045+.1;cam.position.set(40+sin(a)*5,3.1+sin(a*1.7)*.5,56-cos(a)*4);cam.lookAt(96,5.2,-6+sin(a*.8)*8)};
