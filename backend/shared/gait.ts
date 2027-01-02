/* ================= gait: where a soldier's boots stand and how the body moves over them =================
   No drawing here: it reads a body's place, velocity, facing and stance, takes the time as a number, and gives plain numbers in metres and radians.
   A soldier faces -z, x is to the right, and a turn to the left is positive. The same path always gives the same steps, so a replay runs it again.
   It is shared: the page walks its own soldiers with it, and the server walks every soldier in an online match, which the page then draws */
const { abs, atan2, ceil, cos, exp, floor, hypot, max, min, PI, sin, sqrt } = Math;
export const TAU = PI * 2;
export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ss = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a: number, b: number, k: number, dt: number): number => mix(a, b, 1 - exp(-k * dt));
export const angDiff = (a: number, b: number): number => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };

const BODY_MOVE=1;  // the approved Body movement, 1 for 100%: scales the bounce, sway, pelvis turn, list and lean
export const LEG: readonly [number, number]=[.43,.388],HIP=.096;  // metres: thigh and shin, and half the distance between the hips
export const FOOT=.117,HEEL=.085,BALL=-.2;  // the ankle's height over the sole, and where the stiff boot rolls behind and ahead of it
const GAIT_STEP=1/120;  // seconds: a longer picture is walked in steps this short, so 30, 60 and 120 pictures a second plant the same boots
const TOO_FAST=9;  // m/s: nothing moves a soldier this fast, so it is a jump to a new place and the boots come along
const SKIM=.035;  // metres a swinging boot keeps over the ground, or its toe would scrape along it
const PASS=.14,PASS_PACE=60;  // metres a swinging boot keeps to its own side of the other, or the calves would meet, and how fast it goes round
const CRAWL=1.05;  // steps heard for a metre crawled
const VAULT_LEGS=.6;  // how fast legs run over a cover, of what their speed over the ground would ask
const VAULT_DROP=2;  // m/s: how fast the body meets the ground after a vault, which lets itself down
const SWINGS=0,STEPS=1,CATCHES=2,HANGS=3;  // a boot off the ground: in a stride, adjusting on the spot, recovering, or with no ground under the body
// The way a foot goes from leaving the ground to landing, in 16 parts: `u` how far along, `h` how high in metres, `f` its pitch in radians.
// Read from recorded human strides: Quaternius, Universal Animation Library, CC0
const STRIDES={
 walk:{u:[0,.025,.078,.141,.215,.297,.385,.479,.575,.667,.752,.826,.885,.931,.966,.99,1],
  h:[0,.036,.077,.113,.143,.166,.177,.178,.169,.151,.128,.1,.07,.041,.017,.002,0],
  f:[-.633,-.782,-.977,-1.143,-1.272,-1.355,-1.384,-1.312,-1.122,-.856,-.555,-.261,-.008,.194,.342,.433,.464]},
 jog:{u:[0,-.281,-.389,-.424,-.454,-.499,-.525,-.232,.248,.672,.995,1.19,1.298,1.348,1.375,1.381,1],
  h:[0,.155,.226,.258,.295,.336,.359,.281,.219,.213,.222,.243,.254,.212,.128,.042,0],
  f:[-.675,-1.289,-1.481,-1.44,-1.551,-1.47,-1.407,-1.406,-1.459,-1.025,-.345,.096,.364,.506,.575,.593,-.117]},
 sprint:{u:[0,-.194,-.275,-.287,-.237,-.148,-.02,.147,.348,.575,.815,1.039,1.188,1.208,1.123,1.053,1],
  h:[0,.085,.197,.26,.278,.286,.289,.28,.254,.222,.204,.192,.168,.115,.049,-.005,0],
  f:[-.713,-.885,-1.269,-1.519,-1.464,-1.425,-1.413,-1.446,-1.412,-1.104,-.646,-.195,.161,.385,.507,.536,.16]}};
// By speed in m/s: metres a cycle, the share of it a boot is down, how much of that is ahead of the hips, half the track, the hips' height, the lift, then bounce, sway, pelvis turn, list and lean
const UPRIGHT=[[0,.95,.64,.44,.085,.915,.8,.01,.022,.07,.04,.03],[1,1.16,.62,.42,.075,.905,.9,.013,.025,.09,.05,.04],[2.2,1.66,.5,.38,.068,.893,.7,.018,.02,.11,.06,.08],[3.9,2.5,.345,.335,.06,.874,.58,.026,.013,.15,.07,.15],[6.1,3.45,.25,.3,.055,.862,.85,.028,.01,.19,.08,.3]];
const LOW=[[0,1,.62,.47,.12,.56,1,.006,.02,.06,.04,.34],[2.1,1.4,.56,.47,.105,.605,1,.012,.02,.1,.06,.38],[6.1,2.2,.4,.4,.1,.6,1,.012,.02,.1,.06,.4]];
const AT_SPEED={length:1,duty:2,ahead:3,track:4,height:5,lift:6,bounce:7,sway:8,turn:9,list:10,lean:11};  // where each stands in a row
export interface Boot { sd: number; down: boolean; quiet: boolean; mode: number; t: number; T: number; x: number | null; z: number; yaw: number;
  ax: number; ay: number; az: number; af: number; aw: number; ex: number; ey: number; ez: number; ef: number; ea: number; px: number; pz: number }
export interface Gait { ph: number; behind: number; steps: number; go: boolean | null; x: number | null; z: number; y: number; yaw: number; vx: number; vz: number; ax: number; az: number; vy: number;
  way: number; back: boolean; dir: number; hip: number; idle: number; clock: number; w: number; air: number; fine: boolean; flying: boolean; aloft: boolean; vaulted: boolean; top: number;
  sink: number; sinkV: number; drop: number; row: Float64Array; low: Float64Array; feet: Boot[]; height: number; side: number; fore: number; turn: number; list: number; lean: number; roll: number; counter: number }
/** What the gait reads of a body. */
export interface Walking { x: number; z: number; y: number; yaw: number; vx: number; vz: number; air: number; vault: number; crouch: number; prone: number; slide: number; lean: number }
const newFoot=(sd: number): Boot=>({sd,down:true,quiet:false,mode:SWINGS,t:9,T:.2,
  x:null,z:0,yaw:0,                 // where it is planted in the world
  ax:0,ay:0,az:0,af:0,aw:0,         // the ankle seen from the body, its height over a flat boot's, and the boot's pitch and turn
  ex:0,ey:0,ez:0,ef:0,ea:0,         // how far it was from its plan when it left, which fades while it swings
  px:0,pz:0});                       // how far it is going round the other boot
// `ph` counts cycles and is never wrapped; `steps` counts boots put down. `behind` is how far the body and the view are off it, in cycles: a start picks the boot that leaves, and a crawl moves the legs faster. The last row is what the pose reads
export const newGait=(ph=0,back=false): Gait=>({ph,behind:0,steps:0,go:null,x:null,z:0,y:0,yaw:0,vx:0,vz:0,ax:0,az:0,vy:0,way:0,back,dir:1,hip:-.25,idle:0,clock:0,w:0,air:0,fine:true,flying:false,aloft:false,vaulted:false,top:0,sink:0,sinkV:0,drop:0,row:new Float64Array(12),low:new Float64Array(12),feet:[newFoot(-1),newFoot(1)],
  height:.945,side:0,fore:0,turn:0,list:0,lean:0,roll:0,counter:0});
const wrap1=(x: number)=>x-floor(x);
function atSpeed(T: number[][],v: number,o: Float64Array){let i=0;while(i<T.length-2&&v>T[i+1][0])i++;const a=T[i],b=T[i+1],t=clamp((v-a[0])/(b[0]-a[0]));for(let k=1;k<12;k++)o[k]=mix(a[k],b[k],t)}
const sample=(L: number[],s: number)=>{const x=clamp(s)*16,i=min(15,floor(x));return mix(L[i],L[i+1],x-i)};
type Way = 'u' | 'h' | 'f';
const stride=(k: Way,s: number,v: number)=>v<1?sample(STRIDES.walk[k],s):v<3.9?mix(sample(STRIDES.walk[k],s),sample(STRIDES.jog[k],s),(v-1)/2.9):mix(sample(STRIDES.jog[k],s),sample(STRIDES.sprint[k],s),clamp((v-3.9)/2.2));
// crouched, the foot takes the walk's way, lower and flatter
const swingAt=(k: Way,s: number,v: number,cr: number)=>cr>0?mix(stride(k,s,v),sample(STRIDES.walk[k],s)*(k==='h'?.8:k==='u'?1:.6),cr):stride(k,s,v);
const travelled=(k: number,v: number,cr: number)=>{const u=swingAt('u',k,v,cr);return u<0?u*.5:u>1?1+(u-1)*.35:u};  // less overshoot than the recording, which suits longer legs
const hermite=(a: number,ma: number,b: number,mb: number,h: number,t: number)=>{const t2=t*t,t3=t2*t;return(2*t3-3*t2+1)*a+(t3-2*t2+t)*h*ma+(3*t2-2*t3)*b+(t3-t2)*h*mb};
// a pitched boot rolls over its heel or its ball, so the ankle moves while the boot stays put
const rolled={y:0,z:0};
function rollBoot(f: number){const bz=f<0?BALL:HEEL,c=cos(f),s=sin(f);rolled.y=FOOT*(c-1)+bz*s;rolled.z=bz*(1-c)+FOOT*s}
const clearance=(f: number)=>max(FOOT*cos(f)+BALL*sin(f),FOOT*cos(f)+HEEL*sin(f))-FOOT;  // how high the ankle must be for heel and toe to clear the ground
const PLAN={x:0,y:0,z:0,f:0,a:0,over:0,down:false};  // where a foot belongs now, seen from the body
// in a stride, at part p of its cycle
function planStride(s: Gait,f: Boot,p: number,v: number,cr: number,fine: boolean){const g=s.row,duty=g[AT_SPEED.duty],reach=g[AT_SPEED.length]*duty,front=-g[AT_SPEED.ahead]*reach,back=(1-g[AT_SPEED.ahead])*reach,on=p<duty,swung=on?0:(p-duty)/(1-duty);let go,y=0,pitch=0;
  if(!fine){const k=on?p/duty:(p-duty)/(1-duty);go=on?mix(front,back,k):mix(back,front,ss(0,1,k));if(!on)y=.25*g[AT_SPEED.lift]*sin(PI*k)}
  else{const land=mix(mix(.26,.05,ss(1.5,3.9,v)),.08,cr),leave=mix(mix(-.62,-.78,ss(1.5,5,v)),-.5,cr);
    if(on){const k=p/duty;pitch=k<.18?land*(1-ss(0,.18,k)):leave*ss(.5,1.02,k);rollBoot(pitch);go=mix(front,back,k)+rolled.z;y=rolled.y}
    else{const k=swung,m=g[AT_SPEED.length]*(1-duty)/(back-front);  // it leaves and lands at the speed of the ground
      const u=k<.2?hermite(0,-m,travelled(.2,v,cr),(travelled(.24,v,cr)-travelled(.16,v,cr))/.08,.2,k/.2):k>.8?hermite(travelled(.8,v,cr),(travelled(.84,v,cr)-travelled(.76,v,cr))/.08,1,-m,.2,(k-.8)/.2):travelled(k,v,cr);
      rollBoot(leave);const z0=back+rolled.z,y0=rolled.y;rollBoot(land);go=mix(z0,front+rolled.z,u);
      pitch=swingAt('f',k,v,cr);pitch+=(leave-swingAt('f',0,v,cr))*(1-ss(0,.35,k))+(land-swingAt('f',1,v,cr))*ss(.65,1,k);pitch=max(pitch,-1.25);
      y=max(mix(y0,rolled.y,ss(0,1,k))+swingAt('h',k,v,cr)*g[AT_SPEED.lift]+.05*cr*sin(PI*k),clearance(pitch))}}
  const wide=f.sd*(g[AT_SPEED.track]+.07*abs(sin(s.way-s.hip))),c=cos(s.way),q=sin(s.way);PLAN.x=wide*c+go*q;PLAN.z=go*c-wide*q;PLAN.y=y;PLAN.f=pitch;PLAN.a=mix(s.hip,s.way,.55)-f.sd*.1;PLAN.over=on?0:SKIM*min(1,swung/.05,(1-swung)/.05);PLAN.down=on}
// at rest: bladed behind the blaster, the right boot back and turned out, and crouched up on its ball
function planRest(f: Boot,cr: number){const right=f.sd>0;PLAN.a=(right?-.62:-.02)*mix(1,.6,cr);PLAN.f=right?-.6*cr:0;rollBoot(PLAN.f);PLAN.x=f.sd*mix(.115,.16,cr)+rolled.z*sin(PLAN.a);PLAN.z=mix(right?.13:-.12,right?.21:-.25,cr)+rolled.z*cos(PLAN.a);PLAN.y=rolled.y;PLAN.down=true}
// in a jump the knees come up, then the boots reach for the ground
function planAir(s: Gait,f: Boot,v: number){const lead=f.sd<0,k=clamp(s.vy/3.1,-1,1),far=ss(.5,2,v);PLAN.x=f.sd*.1;PLAN.z=mix(lead?-.1:.12,lead?-.2:.26,far);PLAN.y=mix(.24,k>0?.12:0,abs(k))*(lead?.8:1.15);PLAN.f=mix(-.25,-.75,clamp(k*.5+.5));PLAN.a=f.sd*-.12;PLAN.down=false}
// over a cover the legs run on without the ground
function planVault(s: Gait,f: Boot,c: Walking,v: number){const p=s.ph*TAU+(f.sd<0?0:PI),up=max(0,sin(p)),st=-cos(p)*waveLength(c,v)*.25,l=hypot(c.vx,c.vz)||1,sy=sin(s.yaw),cy=cos(s.yaw);PLAN.x=f.sd*(.1+.08*up)+(c.vx*cy-c.vz*sy)/l*st;PLAN.z=(c.vx*sy+c.vz*cy)/l*st;PLAN.y=up*(.05+.045*v)*(1-.35*c.crouch);PLAN.f=-up*.75*mix(-.35,1,ss(-.6,.6,cos(p)));PLAN.a=f.sd*-.12;PLAN.down=false}
const waveLength=(c: Walking,v: number)=>(.85+.33*v)*(1-.35*c.crouch)*(c.prone>.5&&!(c.vault>0)?.5:1);  // metres a cycle of a crawl, and of the legs over a cover
// It leaves from where it is, not from its plan: what it is off by is kept, as a turn about the body and the rest, and fades while it is in the air.
// Turning it back about the body takes it round the other leg, not through it
function liftBoot(f: Boot,mode: number,T: number){f.down=false;f.mode=mode;f.t=f.px=f.pz=0;f.T=T;f.ea=angDiff(PLAN.a,f.aw);const c=cos(f.ea),q=sin(f.ea);f.ex=f.ax-PLAN.x*c-PLAN.z*q;f.ez=f.az+PLAN.x*q-PLAN.z*c;f.ey=f.ay-PLAN.y;f.ef=f.af-PLAN.f}
function plantBoot(s: Gait,f: Boot){f.down=true;f.t=0;rollBoot(f.af);const x=f.ax-rolled.z*sin(f.aw),z=f.az-rolled.z*cos(f.aw),sy=sin(s.yaw),cy=cos(s.yaw);f.x=s.x!+x*cy+z*sy;f.z=s.z-x*sy+z*cy;f.yaw=s.yaw+f.aw}
// After a sharp change one boot can be in the way of the other, which then goes round it. Its own side is judged mostly across the hips, which the knees follow, and a little across the way walked
function passBoot(s: Gait,f: Boot,dt: number){const o=s.feet[f.sd<0?1:0],a=s.go&&!s.aloft?s.hip+angDiff(s.hip,s.way)*.3:s.hip,c=cos(a),q=sin(a),dx=f.ax-o.ax,dz=f.az-o.az,push=f.sd*max(0,PASS-f.sd*(dx*c-dz*q))*ss(-.8,-.5,-abs(dx*q+dz*c));
  f.px=damp(f.px,push*c,PASS_PACE,dt);f.pz=damp(f.pz,-push*q,PASS_PACE,dt);f.ax+=f.px;f.az+=f.pz}
// a planted boot's ankle, seen from the body
function standBoot(s: Gait,f: Boot){const dx=f.x!-s.x!,dz=f.z-s.z,sy=sin(s.yaw),cy=cos(s.yaw);f.aw=angDiff(s.yaw,f.yaw);rollBoot(f.af);f.ax=dx*cy-dz*sy+rolled.z*sin(f.aw);f.az=dx*sy+dz*cy+rolled.z*cos(f.aw);f.ay=rolled.y}

// Moves the gait on by dt seconds to where the body c is now. `fine` is off for a soldier too far away for the roll of a boot to show
export function stepGait(s: Gait,c: Walking,dt: number,fine=true){
  if(s.x===null){s.x=c.x;s.z=c.z;s.y=s.top=c.y;s.yaw=c.yaw;s.vx=c.vx;s.vz=c.vz;s.air=c.air;walkOn(s,c,0,c.vx,c.vz,fine);return}
  if(dt<=0)return;
  const flying=c.air>0&&c.air>=s.air&&!(c.vault>0);s.air=c.air;  // `air` eases up to 1 in a jump and back from the moment it lands
  if(flying)s.top=s.flying?max(s.top,c.y):c.y;else if(s.flying)s.sinkV+=sqrt(2*9.81*max(0,s.top-c.y));else if(s.aloft&&!(c.vault>0))s.sinkV+=VAULT_DROP;
  s.flying=flying;
  let x=s.x,z=s.z,yaw=s.yaw,vx=(c.x-x)/dt,vz=(c.z-z)/dt;const y=s.y,n=max(1,Math.ceil(dt/GAIT_STEP-1e-6)),turn=angDiff(yaw,c.yaw);
  if(hypot(vx,vz)>TOO_FAST){for(const f of s.feet)if(f.down)standBoot(s,f);x=s.x=c.x;z=s.z=c.z;s.yaw=c.yaw;for(const f of s.feet)if(f.down)plantBoot(s,f);vx=c.vx;vz=c.vz;yaw=c.yaw}
  for(let i=1;i<=n;i++){const k=i/n;s.x=mix(x,c.x,k);s.z=mix(z,c.z,k);s.y=mix(y,c.y,k);s.yaw=yaw===c.yaw?yaw:yaw+turn*k;s.vy=damp(s.vy,(c.y-y)/dt,25,dt/n);walkOn(s,c,dt/n,vx,vz,fine)}}
// on the ladder nobody walks: the next step starts from wherever the body is then
export function restGait(s: Gait){if(s.x===null)return;s.x=s.go=null;s.back=s.flying=s.aloft=false;s.sink=s.sinkV=0;for(const f of s.feet){f.x=null;f.down=true}}
function walkOn(s: Gait,c: Walking,dt: number,vx: number,vz: number,fine: boolean){const cr=c.crouch*(1-c.air),g=s.row,sy=sin(s.yaw),cy=cos(s.yaw),crawls=c.prone>.5&&!(c.vault>0);s.clock+=dt;
  // the velocity and the push the body feels, both smoothed
  const ox=s.vx,oz=s.vz;s.vx=damp(s.vx,vx,20,dt);s.vz=damp(s.vz,vz,20,dt);if(dt>0){s.ax=damp(s.ax,clamp((s.vx-ox)/dt,-14,14),7,dt);s.az=damp(s.az,clamp((s.vz-oz)/dt,-14,14),7,dt)}
  const v=hypot(s.vx,s.vz),ahead=-(s.vx*sy+s.vz*cy),right=s.vx*cy-s.vz*sy,start=s.go===null;
  atSpeed(UPRIGHT,v,g);if(cr>.001){atSpeed(LOW,v,s.low);for(let k=1;k<12;k++)g[k]=mix(g[k],s.low[k],cr)}
  // `way` is the line walked along, turned from ahead. Going back along it runs the cycle backwards instead of turning the hips round
  if(v>.35){const to=atan2(-right,ahead),from=angDiff(PI,to),walks=s.go;s.back=abs(to)>1.95?true:abs(from)>1.95?false:!walks?start&&s.back:abs(angDiff(s.way,from))<abs(angDiff(s.way,to));const want=s.back?from:to;s.way=walks?damp(s.way,want,11,dt):want}
  s.dir=start?(s.back?-1:1):damp(s.dir,s.back?-1:1,14,dt);
  // The stop speed must be below the start speed, or successive replans can keep lifting the same boot.
  s.idle=v<.35&&hypot(vx,vz)<1.5?s.idle+dt:0;const go=s.go?s.idle<.07:v>.45,changed=!start&&(go!==s.go||fine!==s.fine);s.fine=fine;
  if(go&&!s.go&&!start){const q=sin(s.way)*(s.back?-1:1),p=cos(s.way)*(s.back?-1:1),L=s.feet[0],R=s.feet[1],left=abs(q)>.7?q>0:L.ax*q+L.az*p>=R.ax*q+R.az*p;const was=s.ph;s.ph=floor(s.ph)+(s.back?(left?.98:.48):wrap1(g[AT_SPEED.duty]+(left?.02:.52)));s.behind+=was-s.ph;s.behind-=Math.round(s.behind)}  // the boot further behind leaves first, or to the side the one on that side
  s.go=go;if(!crawls)s.behind=damp(s.behind,0,10,dt);
  if(crawls||c.vault>0){const was=s.ph+s.behind,legs=v/waveLength(c,v)*(crawls?1:VAULT_LEGS)*dt;s.ph+=legs;
    if(crawls){s.behind+=min(v,7)*CRAWL/2*dt-legs;if(floor(2*(s.ph+s.behind))!==floor(2*was))s.steps++;s.behind-=Math.round(s.behind)}}  // the legs of a crawl run far faster than it sounds and sways the view
  else if(go)s.ph+=s.dir*v*dt/g[AT_SPEED.length];
  if(go)s.hip=damp(s.hip,clamp(s.way*mix(.62,.5,ss(4,6,v)),-1.05,.6),start?1e3:10,start?1:dt);
  else{let mean=0;for(const f of s.feet)mean+=angDiff(s.yaw,f.yaw)/2+(f.sd>0?.31:.01)*mix(1,.6,cr);if(!start)s.hip=damp(s.hip,clamp(mean*.75-.2,-.95,.5),14,dt)}  // turning on the spot, the boots stay and the hips give before a boot steps round
  const aloft=s.flying||c.vault>0,landed=s.aloft&&!aloft,off=aloft&&!s.aloft;s.aloft=aloft;if(aloft)s.vaulted=c.vault>0;
  let busy=false;for(const f of s.feet)if(!f.down&&f.mode===STEPS)busy=true;
  for(const f of s.feet){
    if(aloft)c.vault>0?planVault(s,f,c,v):planAir(s,f,v);else if(go)planStride(s,f,wrap1(s.ph+(f.sd>0?.5:0)),v,cr,fine);else planRest(f,cr);
    if(f.x===null){f.ax=PLAN.x;f.ay=PLAN.y;f.az=PLAN.z;f.af=PLAN.f;f.aw=PLAN.a;plantBoot(s,f);if(!PLAN.down)liftBoot(f,aloft?HANGS:SWINGS,.18);f.t=9}
    else if(f.down)standBoot(s,f);
    if(off)liftBoot(f,HANGS,s.vaulted?0:.18);  // on and off a cover the boots are where they belong at once, and the fade between poses takes them there
    else if(landed){liftBoot(f,go?CATCHES:STEPS,s.vaulted?0:.14);f.quiet=true}
    else if(changed&&!f.down&&!aloft)liftBoot(f,go?CATCHES:STEPS,.2);  // the plan it was following is gone
    else if(f.down){const far=hypot(f.ax-PLAN.x,f.az-PLAN.z),twist=abs(angDiff(PLAN.a,f.aw));
      if(go){if(!PLAN.down)liftBoot(f,SWINGS,0);else if((far>.34||twist>.9))liftBoot(f,CATCHES,.17)}
      else{const o=s.feet[f.sd<0?1:0];if(far>.09||twist>.5)if(twist>1.4||(o.down?!busy:o.t/o.T>.6)){liftBoot(f,STEPS,far>.35||twist>1?.2:.26);busy=true}}}
    f.t+=dt;
    if(f.down){f.af=damp(f.af,PLAN.f,go?40:12,dt);standBoot(s,f);continue}
    let k,rise=0,lands=false;
    if(f.mode===SWINGS){k=1-ss(0,1,f.t/clamp(.7*(1-g[AT_SPEED.duty])*g[AT_SPEED.length]/v,.12,.4));lands=PLAN.down&&f.t>.06}
    else{const q=f.T?clamp(f.t/f.T):1;k=1-ss(0,1,q);if(f.mode!==HANGS){rise=sin(PI*q)*(f.mode===STEPS?.075:.09);if(q>=1){if(PLAN.down)lands=true;else liftBoot(f,SWINGS,0),f.ex=f.ey=f.ez=f.ef=f.ea=0}}}  // a gait's first picture takes no time, and 0/0 would stay in the boot for good
    const a=f.ea*k,co=cos(a),si=sin(a);f.ax=PLAN.x*co+PLAN.z*si+f.ex*k;f.az=PLAN.z*co-PLAN.x*si+f.ez*k;f.af=PLAN.f+f.ef*k-rise*(f.mode===STEPS?4:2.4);f.aw=PLAN.a+a;passBoot(s,f,dt);f.ay=max(PLAN.y+f.ey*k+rise,clearance(f.af)+(f.mode===SWINGS?PLAN.over:rise*.6));
    if(lands){if(!f.quiet&&!crawls&&!(c.slide>.5))s.steps++;f.quiet=false;plantBoot(s,f);standBoot(s,f)}}
  carriage(s,c,dt,v,cr,sy,cy)}
// the hips and the spine over the boots
function carriage(s: Gait,c: Walking,dt: number,v: number,cr: number,sy: number,cy: number){const g=s.row,L=s.feet[0],R=s.feet[1],ph=TAU*(s.ph+s.behind),M=BODY_MOVE;
  s.w=damp(s.w,s.go?ss(.2,1.4,v):0,12,dt);const w=s.w*(1-c.air),still=1-w,breath=sin(s.clock*1.7)*still,shift=sin(s.clock*.6)*still;
  // a landing sinks the body on a damped spring, solved exactly so that every frame rate gives the same dip
  if(dt>0&&(s.sink||s.sinkV)){const d=9.75,o=8.6,e=exp(-d*dt),co=cos(o*dt),si=sin(o*dt),b=(s.sinkV+d*s.sink)/o,x=e*(s.sink*co+b*si);s.sinkV=e*((b*o-d*s.sink)*co-(s.sink*o+d*b)*si);s.sink=x}
  const push=clamp(-(s.ax*sy+s.az*cy)*.016,-.16,.14)*M,side=clamp((s.ax*cy-s.az*sy)*.016,-.14,.14)*M,sway=-g[AT_SPEED.sway]*sin(ph)*w*M,high=.25+g[AT_SPEED.duty]/2*ss(1.7,3.4,v);
  s.side=clamp((L.ax+R.ax)*.42,-.09,.09)*still+sway*cos(s.way)+side*.12;s.fore=clamp((L.az+R.az)*.42,-.09,.09)*still-sway*sin(s.way)-push*.12+.04*cr;
  s.turn=s.hip-g[AT_SPEED.turn]*cos(ph)*w*M;s.counter=g[AT_SPEED.turn]*cos(ph)*w*M;s.list=-g[AT_SPEED.list]*sin(ph+.5)*w*s.dir*M;
  s.lean=mix(mix(.1,.42,cr),.06+g[AT_SPEED.lean]*M*(s.dir<0?.35:max(.35,cos(s.way))),w)+push+s.sink*1.5+.0012*breath;s.roll=side-sin(s.way)*g[AT_SPEED.lean]*.45*w*s.dir*M+.012*shift*M;
  s.height=mix(mix(.945,.53,cr),g[AT_SPEED.height],w)+g[AT_SPEED.bounce]*cos(2*(ph-TAU*high))*w*M+.0025*breath-s.sink*(1-.6*cr);
  // the hips come down when a planted boot would be out of the leg's reach
  let need=0;const ct=cos(s.turn),st=sin(s.turn);for(const f of s.feet)if(f.down){const h=hypot(f.ax-s.side-c.lean*.2-f.sd*HIP*ct,f.az-s.fore+f.sd*HIP*st),far=(LEG[0]+LEG[1])*.985;need=max(need,s.height-.04+f.sd*HIP*s.list-FOOT-f.ay-sqrt(max(.04,far*far-h*h)))}
  s.drop=damp(s.drop,s.aloft?0:need,24,dt);s.height-=min(s.drop,.12)}
