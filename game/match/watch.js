'use strict';
/* ================= a camera that keeps a player in sight: the replay's and the teammate view's ================= */
// It stands `back` metres behind the way the player is seen along and `side` metres to their right. When cover comes between, such as the bamboo behind each start, it goes round the player to the first place that shows the most of them
const ROUND=[0,.4,-.4,.8,-.8,1.2,-1.2,1.6,-1.6,2.1,-2.1,2.6,-2.6].flatMap(turn=>[[turn,1],[turn,.7]]),STRIP=.28,INSIDE=26*PI/180,ROOM=.45;  // STRIP: metres clear on each side of the line to their chest. INSIDE: how far off the middle of the picture they may be, in radians. ROOM: metres round the camera with no cover, or a crate beside it would fill half the picture
const _eye=new V3(),_mid=new V3(),_off=new V3(),_edge=new V3(),_far=new V3(),_try=new V3(),_way=new V3();
const torso=(c,out)=>out.set(c.x,c.y+1.1-c.prone*.85,c.z);
// how much of c a camera at p sees, 0 to ALL: nothing without their head, else the clear lines among some across their chest. The lines are closer together than the bell's posts are wide, so no post stands between two
const LINES=[0,-1,1,-.5,.5],ALL=LINES.length;
function seen(p,c){if(bunkerHit(p.x,p.y,p.z)||!segClear(p,c.hd))return 0;torso(c,_mid);_off.set(_mid.z-p.z,0,p.x-_mid.x).setLength(STRIP);let n=0;
  for(const s of LINES)if(segClear(_edge.copy(p).addScaledVector(_off,s),_far.copy(_mid).addScaledVector(_off,s)))n++;return n}
function uncrowded(p){for(const[x,y,z]of[[ROOM,0,0],[-ROOM,0,0],[0,0,ROOM],[0,0,-ROOM],[0,-ROOM,0]])if(bunkerHit(p.x+x,p.y+y,p.z+z))return false;return true}
function newWatch(){return{at:new V3(),k:0,got:0,calm:0,fresh:true}}
// where swing k stands round c, seen along the flat way (x,z)
function standBy(c,x,z,back,side,y,k,out){const[turn,near]=ROUND[k],s=sin(turn),o=cos(turn),X=x*o+z*s,Z=z*o-x*s;back*=near;return out.set(clamp(c.x-X*back-Z*side,-NX+.3,NX-.3),y,clamp(c.z-Z*back+X*side,-NZ+.3,NZ-.3))}
// moves the camera of w on by dt toward its place, at `rate` a second. It cuts only where gliding would lose the player
function watch(w,c,x,z,back,side,y,rate,dt){const place=k=>standBy(c,x,z,back,side,y,k,_try),full=k=>seen(place(k),c)===ALL&&uncrowded(_try);
  // got: how much of them the chosen place showed. The first place that shows the most is taken, and room round the camera is worth more than one line, less than two
  const pick=()=>{let best=0;w.k=w.got=w.calm=0;for(let k=0;k<ROUND.length&&best<ALL+1.5;k++){const n=seen(place(k),c),score=n&&n+(uncrowded(_try)?1.5:0);if(score>best){best=score;w.k=k;w.got=n}}},now=w.fresh?0:seen(place(w.k),c);
  // a better place is taken after a second, not at once, or the camera would hop to and fro past a post
  if(!now||now<w.got)pick();else if(w.got<ALL||w.k&&full(0)){if((w.calm+=dt)>1)pick()}else w.calm=0;
  place(w.k);for(let i=0;i<5&&bunkerHit(_try.x,_try.y,_try.z);i++)_try.lerp(c.hd,.3);  // with no clear place left, at least not inside the cover
  _eye.copy(w.at).lerp(_try,1-exp(-rate*dt));const cut=w.fresh||!seen(_eye,c)&&seen(_try,c)>0;w.at.copy(cut?_try:_eye);w.fresh=false;return cut}
// turns `way`, the direction the camera would look, toward c until they are inside the picture, and nearer its middle when the camera has gone round them
function keepIn(w,c,way){torso(c,_way).sub(w.at).normalize();way.normalize();const a=way.angleTo(_way);const most=w.k?INSIDE/2:INSIDE;if(a<=most)return way;const f=(a-most)/a,s=sin(a);return s<1e-3?way.copy(_way):way.multiplyScalar(sin((1-f)*a)/s).addScaledVector(_way,sin(f*a)/s)}
