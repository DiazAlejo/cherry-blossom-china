'use strict';
const app={mode:'walk',screen:null,active:false,locked:false,drag:false,free:false,keys:{},mouse:0,wheel:null,ready:false};
const me={x:31,z:97,y:0,vy:0,yaw:-.12,pitch:.03,vx:0,vz:0,bob:0,bobA:0,eye:1.66,step:0,roll:0};
const PACE=NetShared.MOVE.pace;  // how fast you reach the speed you ask for: nine tenths of it in a tenth of a second
