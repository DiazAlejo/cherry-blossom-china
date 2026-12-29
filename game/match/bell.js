'use strict';
/* ================= the bell climb: rules only, time passed in ================= */
// A team scores on the bell behind the other side. CLIMB is three steps of STEP seconds and a reach for the rope.
const BELL_X=FX-NetShared.ROUND.bellInset,{step:STEP,climb:CLIMB,ring:RING_TIME}=NetShared.ROUND;
const ladderFoot=team=>NetShared.ladderFoot(team,FX),atLadder=c=>NetShared.atLadder(c,FX),{climbRise}=NetShared;
// one climber to a ladder, and only one team climbs each
const climberOf=(chars,team)=>chars.find(c=>c.team===team&&c.climb!=null&&!c.out)??null;
const canClimb=(chars,c)=>!c.out&&c.climb==null&&atLadder(c)&&!climberOf(chars,c.team);
// letting go or a tag drops the climber and loses the progress; true on the step that reaches the bell
function climbStep(c,holding,dt){const was=c.climb;if(c.out||!holding){c.climb=null;return false}c.climb+=dt;return was<CLIMB&&c.climb>=CLIMB-1e-9}
