'use strict';
/* ================= the bell climb: rules only, time passed in ================= */
// A team scores on the bell behind the other side. CLIMB is two steps of STEP seconds and a reach for the rope:
// the climber stands a step below the ladder's top, so the bell hangs in front of them and not on their head.
const BELL_X=FX-1.9, STEP=1.4, CLIMB=STEP*2+1.2, RUNG=.35, RING_TIME=20, REACH_R=.85;
// where a climber of this team stands, and the way they face: toward the ladder and the end of the field
const ladderFoot=team=>{const d=TEAM[team].dir;return{x:d*BELL_X,z:0,yaw:d>0?-PI/2:PI/2}};
const atLadder=c=>{const f=ladderFoot(c.team);return hypot(c.x-f.x,c.z-f.z)<REACH_R};
// how high the feet are t seconds into the climb
function climbRise(t){const k=min(1,floor(t/STEP)),f=clamp(t/STEP-k);return RUNG*(k+ss(.25,.85,f))}
// one climber to a ladder, and only one team climbs each
const climberOf=(chars,team)=>chars.find(c=>c.team===team&&c.climb!=null&&!c.out)??null;
const canClimb=(chars,c)=>!c.out&&c.climb==null&&atLadder(c)&&!climberOf(chars,c.team);
// letting go or a tag drops the climber and loses the progress; true on the step that reaches the bell
function climbStep(c,holding,dt){const was=c.climb;if(c.out||!holding){c.climb=null;return false}c.climb+=dt;return was<CLIMB&&c.climb>=CLIMB-1e-9}
