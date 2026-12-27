'use strict';
/* ================= a camera that keeps a player in sight: the replay's and the teammate view's ================= */
// It stands `back` metres behind the way the player is seen along and `side` metres to their right. When cover comes between, such as the bamboo behind each start, it goes round the player to the first place with a clear view
const ROUND=[0,.4,-.4,.8,-.8,1.2,-1.2,1.6,-1.6,2.1,-2.1].flatMap(turn=>[[turn,1],[turn,.7]]),STRIP=.28,INSIDE=26*PI/180,ROOM=.45;  // STRIP: metres clear on each side of the line to their chest. INSIDE: how far off the middle of the picture they may be, in radians. ROOM: metres round the camera with no cover, or a crate beside it would fill half the picture
const _eye=new V3(),_mid=new V3(),_off=new V3(),_edge=new V3(),_far=new V3(),_try=new V3(),_way=new V3();
const torso=(c,out)=>out.set(c.x,c.y+1.1-c.prone*.85,c.z);
// whether a camera at p sees c: their head, and a strip as wide as their chest, down its middle and both edges, so a post close to the camera counts too
function sees(p,c){if(bunkerHit(p.x,p.y,p.z)||!segClear(p,c.hd))return false;torso(c,_mid);_off.set(_mid.z-p.z,0,p.x-_mid.x).setLength(STRIP);
  return[0,-1,1].every(s=>segClear(_edge.copy(p).addScaledVector(_off,s),_far.copy(_mid).addScaledVector(_off,s)))}
function uncrowded(p){for(const[x,y,z]of[[ROOM,0,0],[-ROOM,0,0],[0,0,ROOM],[0,0,-ROOM],[0,-ROOM,0]])if(bunkerHit(p.x+x,p.y+y,p.z+z))return false;return true}
function newWatch(){return{at:new V3(),k:0,calm:0,fresh:true}}
// where swing k stands round c, seen along the flat way (x,z)
function standBy(c,x,z,back,side,y,k,out){const[turn,near]=ROUND[k],s=sin(turn),o=cos(turn),X=x*o+z*s,Z=z*o-x*s;back*=near;return out.set(clamp(c.x-X*back-Z*side,-NX+.3,NX-.3),y,clamp(c.z-Z*back+X*side,-NZ+.3,NZ-.3))}
// moves the camera of w on by dt toward its place, at `rate` a second. It cuts only where gliding would lose the player
function watch(w,c,x,z,back,side,y,rate,dt){const place=k=>standBy(c,x,z,back,side,y,k,_try),clear=(k,room=true)=>sees(place(k),c)&&(!room||uncrowded(_try));
  // a better place has to stay clear for a second before the camera goes back to it, or it would hop to and fro past a post
  if(w.fresh||!clear(w.k,false)){let k=ROUND.findIndex((_,i)=>clear(i));if(k<0)k=ROUND.findIndex((_,i)=>clear(i,false));w.k=max(0,k);w.calm=0}
  else if(w.k&&clear(0)){if((w.calm+=dt)>1){w.k=0;w.calm=0}}else w.calm=0;
  place(w.k);for(let i=0;i<5&&bunkerHit(_try.x,_try.y,_try.z);i++)_try.lerp(c.hd,.3);  // with no clear place left, at least not inside the cover
  _eye.copy(w.at).lerp(_try,1-exp(-rate*dt));const cut=w.fresh||!sees(_eye,c)&&sees(_try,c);w.at.copy(cut?_try:_eye);w.fresh=false;return cut}
// turns `way`, the direction the camera would look, toward c until they are inside the picture, and nearer its middle when the camera has gone round them
function keepIn(w,c,way){torso(c,_way).sub(w.at).normalize();way.normalize();const a=way.angleTo(_way);const most=w.k?INSIDE/2:INSIDE;if(a<=most)return way;const f=(a-most)/a,s=sin(a);return s<1e-3?way.copy(_way):way.multiplyScalar(sin((1-f)*a)/s).addScaledVector(_way,sin(f*a)/s)}
