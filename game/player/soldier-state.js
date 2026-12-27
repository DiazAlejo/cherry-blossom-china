'use strict';
/* ================= what a soldier is doing, by name, and how long the change from one to the next takes to show =================
   No drawing here: it reads the numbers a soldier already carries, the ones a replay records too, so a replayed soldier is named as the live one was */
const DOING=['standing','moving','crouched','kneeling','prone','sliding','diving','vaulting','in the air','climbing','reloading','knocked out'];
const [STANDING,MOVING,CROUCHED,KNEELING,PRONE,SLIDING,DIVING,VAULTING,ALOFT,CLIMBING,RELOADING,OUT]=DOING.keys();
// how far through a reload a soldier is, 0 for none: yours is the view's, and the others count theirs down
const reloadOf=c=>c===game.you?gun.rel:c.rel>0?1-c.rel:0;
// The first that holds. Everything thrown or off the ground comes before a reload, and a reload before how the legs stand under it.
// `gait` must have been stepped to this moment. A tag is read from outT, not from `out`, which in a replay is that of the match
const doing=c=>c.outT>.01?OUT:c.climb!=null?CLIMBING:c.dive>0||c.recover>0?DIVING:c.vault>0?VAULTING:c.gait.flying?ALOFT:c.slide>.5?SLIDING:reloadOf(c)>0?RELOADING:c.prone>.5?PRONE:c.kneel*c.crouch>.5?KNEELING:c.crouch>.5?CROUCHED:c.gait.go?MOVING:STANDING;
// Hundredths of a second from the state of the row to that of the column, both in the order of DOING. Throws are quick; whole-body changes and the ladder take longest
const CHANGE_TIME=[
  /* standing    */[ 0,12,15,18,22,20,25,18,12,25,15,20],
  /* moving      */[15, 0,15,18,22,20,22,18,12,25,15,20],
  /* crouched    */[15,15, 0,15,25,20,25,18,12,25,15,20],
  /* kneeling    */[18,18,15, 0,20,22,25,20,15,25,15,20],
  /* prone       */[25,25,25,25, 0,25,25,25,20,25,18,22],
  /* sliding     */[20,20,25,20,25, 0,25,22,20,25,20,22],
  /* diving      */[25,25,25,25,25,25, 0,25,20,25,20,22],
  /* vaulting    */[22,20,22,22,25,20,25, 0,15,25,18,22],
  /* in the air  */[15,12,15,18,22,20,25,18, 0,25,15,20],
  /* climbing    */[25,25,25,25,25,25,25,25,25, 0,25,25],
  /* reloading   */[15,15,15,18,22,20,25,18,15,25, 0,20],
  /* knocked out */[25,25,25,25,25,25,25,25,25,25,25, 0]];
