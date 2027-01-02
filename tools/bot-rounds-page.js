// The part of tools/bot-rounds.mjs that runs inside the match page. All six players are the game's own bots, and the game's own rules, movement and darts
// decide everything: this only starts a round, chooses a side's tactic and reads the log.
(() => {
  const { count, seconds, ring, scene } = NetShared.ROUND, STEP = 1 / 60, LONGEST = count + seconds + ring + scene + 30;  // seconds: more than a round can take
  // A tactic changes what a bot decides to do next, never how it moves, aims or sees
  const rush = (c) => { if (c.mode !== 'ring' && c.climb == null && !climberOf(game.chars, c.team)) brain.ring(c); };
  const TACTICS = {
    std() {},
    hold(c) { c.adv = 99; },  // stays at its first cover until the field is clear
    rush,  // all three run to the bell at Go
    rush1(c) { if (c.i === 0) rush(c); },
    late1(c) { if (c.i === 0 && game.clock < NetShared.ROUND.seconds - 15) rush(c); },
    push(c) { c.adv = Math.min(c.adv, 3); },  // moves up about three times as often
    lead(c) { if (game.alive(c.team) > game.alive(1 - c.team)) c.adv = 99; },  // stops moving up while its side has more players left
    nododge(c) { c.duck = Math.min(c.duck, 0); },
  };
  let tactics = ['std', 'std'];
  const tick = brain.tick.bind(brain);
  brain.tick = (c, dt) => { if (game.phase === 'live') TACTICS[tactics[c.team]](c); tick(c, dt); };
  // nobody plays: the match's own player is a seventh one, out and off the field
  const nobody = Object.assign(new Char(0, 0), { out: true, x: 999, z: 999 });
  globalThis.player = () => {};
  GFX.charNear = 1e3;  // everyone's boots are worked out in full wherever the camera is, or it would decide what a dart can hit
  settings.record = false; app.mode = 'game'; app.screen = null; game.on = true;
  roundState.dice(1); game.newPoint();
  const people = [...game.chars], clean = roundState.begin();

  // One round, played as the point whose number is its seed, so the seeds take both ends in turn.
  // The same field, seed, tactics, level and order always give the same one, whatever ran before it
  let history = [[], []], score = [0, 0], bellRunner;
  const openSide = brain.openSide;
  brain.openSide = (bots, opening) => {
    openSide(bots, opening);
    if (opening.plan === 'bell') {
      const runner = bots.find(c => c.mode === 'ring');
      if (runner) bellRunner = seatOf(runner);
    }
  };
  globalThis.botRound = ({ seed, foxes, herons, level, first, plans, adaptive }) => {
    game.chars = [...people]; roundState.rest(clean); roundState.dice(seed);
    tactics = [foxes, herons]; settings.skill = level; game.you = nobody; U.uTime.value = seed * 3.7; game.round = seed;
    game.newPoint(); roundState.fresh();
    if (adaptive) { game.openingHistory = history; game.score = [...score]; }
    if (plans) game.openings = plans.map(plan => ({ plan, flank: chance() < .5 ? -1 : 1 }));
    for (const c of people) c.gait = newGait();
    if (first === 1) game.chars.reverse();  // in every step the players decide, move and fire in this order
    bellRunner = null;
    roundLog = new RoundLog();
    let end = null, live = 0;
    for (let t = 0; !end && t < LONGEST; t += STEP) {
      if (game.phase === 'live' || game.phase === 'scene') live += STEP;
      roundLog.step(STEP); U.uTime.value += STEP; tickWind(STEP); game.tick(STEP);
      for (const c of people) if (!c.out || c.offT < 1) c.pose(STEP);
      roundLog.darts(landsOn); roundLog.players(people);
      end = roundLog.events.findLast((e) => e.what === 'point');
    }
    if (adaptive) {
      history = game.phase === 'over' ? [[], []] : game.openingHistory;
      score = game.phase === 'over' ? [0, 0] : game.score;
    }
    const log = roundLog.events; roundLog = null; game.chars = people;
    if (!end) throw new Error(`Seed ${seed} did not end`);
    return { plans: game.openings?.map(o => o?.plan), bellRunner, seed, foxes, herons, level, first, winner: end.side, why: end.why, seconds: round3(live), log };
  };
  return Object.keys(TACTICS);
})()
