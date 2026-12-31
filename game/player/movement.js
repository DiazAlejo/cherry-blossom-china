'use strict';
/* ================= the player on the field ================= */
const {jump:JUMP,dive:DIVE,diveTime:DIVETIME,diveHop:DIVEHOP,vault:VAULT,vaultMax:VAULTMAX,recover:RECOVER,vaultClear:VAULTCLEAR}=NetShared.MOVE,{EYES,BUTTON:MOVE_BUTTON}=NetShared;
const ARENA=NetShared.matchBounds(MAP);
matchCover=ARENA.ground;
// A vault crosses cover without colliding, and the shared walk can hold a body that starts inside a collider: every end of a vault, early or not, needs pushOut.
const vaultAhead=(x,z,dx,dz)=>NetShared.vaultAhead(ARENA.ground,ARENA,x,z,dx,dz);
// the eye of your stance, where the server's darts start: your own dart is checked from it and falls back to it, and goes toward what your view covers
matchEye=()=>{const e=NetShared.dartEye(ARENA.ground,{x:me.x,z:me.z,hop:me.y+stance.hop,yaw:me.yaw,lean:stance.lean,stance:['stand','crouch','prone','kneel'].indexOf(stance.st),vault:stance.vault,slide:stance.slide,vx:me.vx,vz:me.vz});return new V3(e.x,e.y,e.z)};
// the one test for a press that dives, a run that sprints and what the server is told
