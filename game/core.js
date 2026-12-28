'use strict';
const {Vector2:V2,Vector3:V3,Matrix4:M4,Quaternion:Q4,Color:Col,Euler}=THREE;
const {sin,cos,PI,abs,min,max,sqrt,hypot,floor,exp,atan2,pow}=Math;
const TAU=PI*2, clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x, mix=(a,b,t)=>a+(b-a)*t;
const ss=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const damp=(a,b,k,dt)=>mix(a,b,1-exp(-k*dt));
const angDiff=(a,b)=>{let d=(b-a)%TAU;if(d>PI)d-=TAU;if(d<-PI)d+=TAU;return d};
const DEBUG=location.hash.includes('debug');
function rng(a){return ()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
let R=rng(20260401);
const rr=(a,b)=>a+(b-a)*R(), pick=a=>a[floor(R()*a.length)];
// The dice of a match: whatever decides a shot, a bot or a point rolls these, so a recorded round can be given the same ones again. Sound and looks roll Math.random
let chance=()=>Math.random();
const gauss=()=>{let u=0;while(!u)u=chance();return sqrt(-2*Math.log(u))*cos(TAU*chance())};

/* ---------- noise ---------- */
const h2=(x,y)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
function vn(x,y,p=0){const X=floor(x),Y=floor(y),f=x-X,g=y-Y,u=f*f*(3-2*f),v=g*g*(3-2*g),w=n=>p?((n%p)+p)%p:n;
  return mix(mix(h2(w(X),w(Y)),h2(w(X+1),w(Y)),u),mix(h2(w(X),w(Y+1)),h2(w(X+1),w(Y+1)),u),v)}
function fbm(x,y,o=4,p=0){let s=0,a=.5,n=0;for(let i=0;i<o;i++){s+=a*vn(x,y,p);n+=a;x*=2;y*=2;p*=2;a*=.5}return s/n}
function ridged(x,y,o=5){let s=0,a=.55,w=1;for(let i=0;i<o;i++){let n=1-abs(2*vn(x+i*17,y-i*9)-1);n*=n*w;s+=a*n;w=clamp(n*1.6);x*=2.07;y*=2.07;a*=.5}return s}
