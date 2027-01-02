import { BOTS as B, BLASTERS, LOAD, ROUND } from './config.ts';
import { solveDartAim as solve } from './darts.ts';
import type { Point, Spot } from './physics.ts';

const { abs, atan2, cos, floor, hypot, max, min, PI, sin, sqrt } = Math;
const clamp = (n: number, lo: number, hi: number) => max(lo, min(hi, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const damp = (a: number, b: number, k: number, dt: number) => mix(a, b, 1 - Math.exp(-k * dt));
const angle = (a: number, b: number) => { const d = (b - a) % (2 * PI); return d > PI ? d - 2 * PI : d < -PI ? d + 2 * PI : d; };
const toward = (a: Spot, b: Spot) => atan2(-(b.x - a.x), -(b.z - a.z));
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];

export const BOT_CELL_METERS = .6;
type Footprint = Spot & ({ r: number } | { hx: number; hz: number; c: number; s: number });

/** Rounded margins leave narrow passages open where the page's walker can actually fit. */
export function offlineBotPaths(fx: number, fz: number, bunkers: { solids: Footprint[] }[], touches: (p: Spot) => boolean) {
  return botPaths(fx, fz, p => bunkers.some(b => b.solids.some(s => {
    const dx = p.x - s.x, dz = p.z - s.z;
    return 'r' in s && s.r !== undefined ? hypot(dx, dz) < s.r + .4
      : 'hx' in s && hypot(max(abs(dx * s.c - dz * s.s) - s.hx, 0), max(abs(dx * s.s + dz * s.c) - s.hz, 0)) < .4;
  })), touches);
}

export function botPaths(FX: number, FZ: number, blocks: (p: Spot) => boolean, touches: (p: Spot) => boolean) {
  const NC=BOT_CELL_METERS,NW=Math.ceil(FX*2/NC),NHh=Math.ceil(FZ*2/NC),blocked=new Uint8Array(NW*NHh);
  // The last partial cell must not put all of the unused width past one team’s end.
  const X0=NW*NC/2;
  for(let j=0;j<NHh;j++)for(let i=0;i<NW;i++){const p={x:-X0+(i+.5)*NC,z:-FZ+(j+.5)*NC};if(blocks(p))blocked[j*NW+i]=1}
  const cellOf=(x:number,z:number)=>[clamp(floor((x+X0)/NC),0,NW-1),clamp(floor((z+FZ)/NC),0,NHh-1)];
  // A point beside a piece sits in a blocked cell, and the nearest free cell can lie across a thin piece, which a walker
  // would push against for good; only a cell in a straight line clear of solids will do.
  function clearTo(a:Spot,x:number,z:number){const n=Math.ceil(hypot(x-a.x,z-a.z)/.1);for(let k=1;k<=n;k++)if(touches({x:mix(a.x,x,k/n),z:mix(a.z,z,k/n)}))return false;return true}
  function freeCell(p:Spot){const[i,j]=cellOf(p.x,p.z);if(!blocked[j*NW+i])return[i,j];let best=[i,j],bd=1e9;for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++){const x=i+a,y=j+b;if(x<0||y<0||x>=NW||y>=NHh||blocked[y*NW+x])continue;const X=-X0+(x+.5)*NC,Z=-FZ+(y+.5)*NC,d=hypot(X-p.x,Z-p.z);if(d<bd&&clearTo(p,X,Z)){bd=d;best=[x,y]}}return best}
  function walkable(a:Spot,b:Spot){const l=hypot(b.x-a.x,b.z-a.z),n=Math.ceil(l/.25);for(let k=1;k<n;k++){const t=k/n,[i,j]=cellOf(mix(a.x,b.x,t),mix(a.z,b.z,t));if(blocked[j*NW+i])return false}return true}
  const pathG=new Float32Array(NW*NHh),pathFrom=new Int32Array(NW*NHh);
  function findPath(a:Spot,b:Spot):Spot[]{if(walkable(a,b))return[b];const[s0,s1]=freeCell(a),[e0,e1]=freeCell(b),S=s1*NW+s0,E=e1*NW+e0,g=pathG.fill(1e9),from=pathFrom.fill(-1),heap=[[0,S]];g[S]=0;
    const push=(q:number[])=>{heap.push(q);let i=heap.length-1;while(i){const p=i-1>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}},pop=()=>{const t=heap[0],l=heap.pop()!;if(heap.length){heap[0]=l;let i=0;for(;;){let m=i,a=2*i+1;if(a<heap.length&&heap[a][0]<heap[m][0])m=a;if(a+1<heap.length&&heap[a+1][0]<heap[m][0])m=a+1;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m}}return t};
    while(heap.length){const[,k]=pop();if(k===E)break;const x=k%NW,y=k/NW|0;for(let q=0;q<8;q++){const dx=DX[q],dy=DZ[q],X=x+dx,Y=y+dy;if(X<0||Y<0||X>=NW||Y>=NHh||blocked[Y*NW+X]||(q>3&&(blocked[y*NW+X]||blocked[Y*NW+x])))continue;const n=Y*NW+X,c=g[k]+(q>3?1.414:1);if(c<g[n]){g[n]=c;from[n]=k;push([c+hypot(X-e0,Y-e1),n])}}}
    if(from[E]<0)return[b];const P=[b];for(let k=from[E];k!==S&&k>=0;k=from[k])P.unshift({x:-X0+(k%NW+.5)*NC,z:-FZ+((k/NW|0)+.5)*NC});const[i0,j0]=cellOf(a.x,a.z);if(blocked[j0*NW+i0])P.unshift({x:-X0+(s0+.5)*NC,z:-FZ+(s1+.5)*NC});const o=[];let c=a;for(let i=0;i<P.length;){let j=P.length-1;while(j>i&&!walkable(c,P[j]))j--;o.push(P[j]);c=P[j];i=j+1}return o}
  const free = (p: Spot) => { const [x, z] = cellOf(p.x, p.z); return !blocked[z * NW + x]; };
  return { findPath, free };
}

export interface BotCover extends Spot { depth: number; st: string; up?: boolean; side?: number }
export interface BotTarget extends Spot {
  i: number; team: number; yaw: number; pitch: number; vx: number; vz: number;
  out: unknown; climb: number | null; mode?: string; spot?: BotCover | null;
}
export interface BotPlayer extends BotTarget {
  mode: string; spot: BotCover | null; path: Spot[] | null; tm: number; seen: BotTarget | null;
  last: Spot | null; think: number; react: number; aimP: number; mag: number; dartsLeft: number; pump: number; rel: number;
  duck: number; dside: number; alarm: boolean; stall?: number; was?: Spot;
  wait: number; sd: number; lim: number; shots: number; cy: number; adv: number;
  diveWait?: number; vaultWait?: number;
  /** The Bell runner, until it breaks for the ladder. */
  holdsRun?: boolean;
  dive: number; vault: number; recover: number; wantYaw: number | null; wantPitch: number | null;
}
interface BotDart { live: boolean; team: number; p: Point; v: Point; dk: number }
interface BotWorld {
  players: readonly BotTarget[]; isHuman: (p: BotTarget) => boolean;
  clock: number; cleared: { team: number; t: number } | null; darts: Iterable<BotDart>;
  skill: (p: BotPlayer) => (typeof B.levels)[number];
}
interface BotField {
  /** One list per way of attacking: toward +x first, then toward -x. */
  cover: BotCover[][]; plan: readonly [number, number][]; fieldZ: number; northFlankWidth?: number;
  /** This field's own Middle opening, in place of the usual depth and width. */
  middle?: { depth: number; width: number };
  /** Where this field's Bell side takes cover, in place of the usual spots: a share of the way up the field, and how many times its start's distance from the center line each bot keeps. */
  bell?: { depth: number; spread: number };
  /** This field's own Flank opening, in place of the usual depth and width. */
  flank?: { depth: number; width: number };
  /** The way the team attacks now: 1 toward +x, -1 toward -x. The ends swap between rounds. */
  dir: (team: number) => number;
  findPath: (a: Spot, b: Spot) => Spot[];
  random: () => number; range: (a: number, b: number) => number;
  clear: (a: Point, b: Point) => boolean; blocked: (p: Point) => boolean;
  eye: (p: BotPlayer) => Point; muzzle: (p: BotPlayer) => Point;
  head: (p: BotTarget) => Point; body: (p: BotTarget) => Point;
  ladder: (team: number) => Spot; atLadder: (p: BotPlayer) => boolean;
  climb?: (p: BotPlayer) => boolean;
  dartInSight?: (p: BotPlayer, dart: BotDart) => boolean;
  heardClimber?: (p: BotTarget) => Spot;
  restrictToLastLook?: boolean;
  shot: (p: BotPlayer, yaw: number, pitch: number, speed: number) => void;
  reload: (p: BotPlayer) => void;
}

export const OPENINGS = ['hold', 'bell', 'flank', 'middle'] as const;
export type OpeningPlan = typeof OPENINGS[number];
export interface OpeningResult { plan: OpeningPlan; won: boolean }
export interface Opening { plan: OpeningPlan; flank: -1 | 1 }

// Give a plan credit for winning a public point, not for guessing what the opponent was doing out of sight.
export function pickOpening(history: readonly OpeningResult[], random: () => number): Opening {
  const recent = history.slice(-B.opening.memory);
  const weights = OPENINGS.map(plan => {
    const tried = recent.filter(point => point.plan === plan);
    return 1 + B.opening.reward * tried.filter(point => point.won).length / (1 + tried.length);
  });
  let draw = random() * weights.reduce((sum, w) => sum + w, 0);
  const plan = OPENINGS[weights.findIndex(w => (draw -= w) < 0)] ?? OPENINGS.at(-1)!;
  return { plan, flank: random() < .5 ? -1 : 1 };
}

/** Decisions see only the current field, the public round state and visible opponents and darts. */
export function botBrain(field: BotField) {
  const { random, range, findPath, clear, eye, muzzle, head, body, dir } = field;
  const coverFor = (team: number) => field.cover[dir(team) > 0 ? 0 : 1];
  const speed = BLASTERS[0].v;
  const upTo = ([a, b]: readonly number[]) => a + random() * b;
  const gauss = () => { let u = 0; while (!u) u = random(); return sqrt(-2 * Math.log(u)) * cos(2 * PI * random()); };
  const climber = (players: BotWorld['players'], team: number) => players.find(p => p.team === team && !p.out && p.climb != null);
  /** Players still standing on a side, less those on the other. */
  const ahead = (players: BotWorld['players'], team: number) => players.reduce((n, p) => p.out ? n : n + (p.team === team ? 1 : -1), 0);
  const ringing = (w: BotWorld, c: BotPlayer) => w.players.some(p => p !== c && !w.isHuman(p) && !p.out && p.team === c.team && (p.mode === 'ring' || p.climb != null));
  const taken = (w: BotWorld, c: BotPlayer, s: BotCover) => w.players.some(p => p !== c && !p.out && (w.isHuman(p) ? hypot(p.x - s.x, p.z - s.z) < 1.3 : p.spot === s));
  const go = (c: BotPlayer, s: BotCover | null) => { if (s) { c.spot = s; c.path = findPath(c, s); c.mode = 'go'; c.tm = 0; } };
  const ring = (c: BotPlayer) => { c.mode = 'ring'; c.path = findPath(c, field.ladder(c.team)); };
  const advance = (w: BotWorld, c: BotPlayer, s: BotCover) => {
    const L = coverFor(c.team).filter(p => p.depth > s.depth + .03 && p.depth < s.depth + .3 && abs(p.z - c.z) < 9 && !taken(w, c, p));
    if (L.length) go(c, L.sort((a, b) => hypot(a.x - c.x, a.z - c.z) - hypot(b.x - c.x, b.z - c.z))[floor(random() * min(2, L.length))]);
  };
  const see = (c: BotPlayer, players: BotWorld['players']) => {
    let best = null, bd = Infinity;
    const from = eye(c);
    for (const e of players) {
      if (e.team === c.team || e.out) continue;
      const d = hypot(e.x - c.x, e.z - c.z), f = abs(angle(c.yaw, toward(c, e)));
      if (f > B.see.side && d > B.see.near && e.climb == null) continue;
      const rank = d * (e.climb != null ? B.see.climber : 1);
      if (rank <= bd && (clear(from, head(e)) || clear(from, body(e)))) { best = e; bd = rank; }
    }
    return best;
  };
  const shoot = (c: BotPlayer, e: BotTarget, sk: { err: number }) => {
    const from = muzzle(c), r = hypot(e.x - from.x, e.z - from.z), v = speed * (1 + gauss() * B.shot.jitter);
    const torso = body(e), target = clear(from, torso) ? torso : head(e);
    const [, t] = solve(r, target.y - from.y, v);
    const aim = { x: target.x + e.vx * t * B.shot.lead, z: target.z + e.vz * t * B.shot.lead };
    const yaw = toward(from, aim), move = 1 + hypot(c.vx, c.vz) * B.shot.moving;
    const [pitch] = solve(hypot(aim.x - from.x, aim.z - from.z), target.y - from.y, v);
    const y = yaw + gauss() * sk.err * move, p = pitch + gauss() * sk.err * B.shot.tilt * move;
    if (c.dive > 0 || c.vault > 0 || c.recover > 0) return;
    field.shot(c, y, p, v);
    c.mag--; c.dartsLeft--; c.pump = upTo(B.shot.pause); c.wantYaw = yaw; c.wantPitch = pitch;
  };
  const elapse = (c: BotPlayer, dt: number) => { c.pump -= dt; c.tm += dt; c.duck -= dt; };
  return { brain: {
    go, ring, see, shoot, elapse,
    open(c: BotPlayer) {
      const [a, z] = field.plan[c.i];
      const distance = (s: BotCover) => hypot(s.x + dir(c.team) * a, s.z - z);
      const options = coverFor(c.team);
      if (options.length) go(c, options.reduce((m, s) => distance(s) < distance(m) ? s : m));
    },
    openSide(bots: readonly BotPlayer[], opening: Opening) {
      const ordered = [...bots].sort((a, b) => a.i - b.i), lead = ordered[0];
      if (!lead) return;
      const ladder = field.ladder(lead.team);
      const runner = opening.plan === 'bell' ? ordered.reduce((a, b) => abs(a.z - ladder.z) <= abs(b.z - ladder.z) ? a : b) : null;
      const used = new Set<BotCover>(), options = coverFor(lead.team);
      const centre = field.middle ?? { depth: B.opening.middleDepth, width: B.opening.middleWidth };
      const wings = field.flank ?? { depth: B.opening.flankDepth, width: B.opening.flankWidth };
      for (const [i, c] of ordered.entries()) {
        const [x, z] = field.plan[c.i];
        const flank = opening.plan === 'flank', middle = opening.plan === 'middle';
        const depth = flank ? wings.depth : centre.depth;
        const wingWidth = opening.flank < 0 ? field.northFlankWidth ?? wings.width : wings.width;
        const lane = field.fieldZ * (flank ? opening.flank * wingWidth : (i - (ordered.length - 1) / 2) * centre.width);
        const rank = (s: BotCover) => flank || middle
          ? hypot(s.depth - depth, (s.z - lane) / (2 * field.fieldZ))
          : opening.plan === 'hold' ? hypot(s.x - c.x, s.z - c.z)
          : field.bell ? hypot(s.depth - field.bell.depth, (s.z - c.z * field.bell.spread) / (2 * field.fieldZ))
          : hypot(s.x + dir(c.team) * x, s.z - z);
        const spots = options.filter(s => !used.has(s));
        if (spots.length) {
          const spot = spots.reduce((best, s) => rank(s) < rank(best) ? s : best);
          used.add(spot);
          go(c, spot);
        }
        c.holdsRun = c === runner;
      }
    },
    finishOpening(bots: readonly BotPlayer[]) {
      for (const c of [...bots].sort((a, b) => a.i - b.i)) {
        // A ring, a response to a climb, and cover already reached belong to ordinary play, not the opening route.
        if (c.out || c.climb != null || c.mode !== 'go' || c.alarm || !c.path?.length) continue;
        const options = coverFor(c.team).filter(s => !bots.some(p => p !== c && !p.out && p.spot === s));
        const distance = (s: BotCover) => hypot(s.x - c.x, s.z - c.z);
        const spot = options.reduce<BotCover | null>((best, s) => !best || distance(s) < distance(best) ? s : best, null);
        if (spot && spot !== c.spot) go(c, spot);
      }
    },
    tick(c: BotPlayer, dt: number, w: BotWorld) {
      const { players } = w, sk = w.skill(c), d = dir(c.team);
      elapse(c, dt);
      let mx = 0, mz = 0, sp = 0, wy = c.wantYaw ?? -d * PI / 2, wp = c.wantPitch ?? 0, cr = 0, pr = 0, ln = 0, rd = 1;
      if ((c.think -= dt) < 0) {
        c.think = upTo(B.think);
        const e = see(c, players);
        if (e && e !== c.seen) c.react = sk.react * upTo(B.react);
        c.seen = e;
        if (e) {
          (c.last ??= { x: e.x, z: e.z }).x = e.x; c.last.z = e.z;
          c.aimP = solve(hypot(e.x - c.x, e.z - c.z), body(e).y - 1.3, speed)[0];
        }
        const bit = 1 << (c.i + c.team * field.plan.length);
        if (c.duck <= 0) for (const q of w.darts) {
          if (!q.live || q.team === c.team || q.dk & bit) continue;
          const rx = c.x - q.p.x, rz = c.z - q.p.z, vv = q.v.x ** 2 + q.v.z ** 2;
          const t = (rx * q.v.x + rz * q.v.z) / vv;
          if (t < B.dodge.soonest || t > B.dodge.latest || hypot(rx - q.v.x * t, rz - q.v.z * t) >= B.dodge.miss) continue;
          if (field.dartInSight && !field.dartInSight(c, q)) continue;
          q.dk |= bit;
          if (random() < sk.dodge * (t > B.dodge.late ? B.dodge.early : B.dodge.short)) { c.duck = B.dodge.time; c.dside = random() < .5 ? -1 : 1; }
        }
      }
      c.react -= dt;
      if (c.rel > 0 && (c.rel -= dt / B.reload) <= 0) { c.rel = 0; c.mag = LOAD; }
      const s = c.spot, dry = c.dartsLeft <= 0;
      const shootNow = () => {
        const e = c.seen;
        if (!e || (field.restrictToLastLook && e.out) || c.react >= 0 || c.pump >= 0 || c.mag <= 0 || c.dartsLeft <= 0 || c.rel || abs(angle(c.yaw, toward(c, e))) >= B.shot.facing) return;
        const from = muzzle(c);
        // A muzzle poking through a thin piece cannot fire from its far side.
        if (!field.blocked(from) && clear(eye(c), from) && (clear(from, body(e)) || clear(from, head(e)))) { shoot(c, e, sk); c.shots++; }
      };
      const aim = !field.restrictToLastLook && c.seen || c.last;
      if (aim) { wy = toward(c, aim); if (c.seen) wp = c.aimP; }
      const thief = climber(players, 1 - c.team), ourClimber = climber(players, c.team);
      if (!thief) {
        if (c.alarm) { c.alarm = false; if (c.mode !== 'ring') go(c, c.spot); }
      } else if (!c.seen) {
        const heard = field.heardClimber?.(thief) ?? thief;
        c.last = { x: heard.x, z: heard.z };
        if (!c.alarm && c.mode !== 'ring' && !dry) { c.alarm = true; c.mode = 'go'; c.path = findPath(c, { x: heard.x + d * 7, z: range(-2, 2) }); }
      }
      // A lone run at Go meets a whole side's fire.
      if (c.holdsRun && (ahead(players, c.team) > 0 || ROUND.seconds - w.clock >= B.opening.runnerWait)) {
        c.holdsRun = false;
        // A fresh clock, so the runner sprints off before it turns to shoot.
        if (!ringing(w, c)) { ring(c); c.tm = 0; }
      }
      const humanCanRing = players.some(p => p.team === c.team && !p.out && w.isHuman(p));
      const won = w.cleared?.team === c.team && !ourClimber && (!humanCanRing || w.cleared.t < ROUND.ring - B.bell.yours);
      if (won && c.mode !== 'ring' && !ringing(w, c)) ring(c);
      if (c.mode === 'ring') {
        if (ourClimber && ourClimber !== c) go(c, c.spot);
        else if (field.atLadder(c)) {
          if (field.climb?.(c) ?? true) return { mx, mz, sp, wy, wp, cr, pr, ln, rd, climb: true };
        } else if (!c.path?.length) c.path = findPath(c, field.ladder(c.team));
      }
      // A dodge can leave cover between a walker and the next waypoint.
      if ((c.stall = (c.stall ?? 0) + dt) > 1) {
        if (c.path?.length && c.was && hypot(c.x - c.was.x, c.z - c.was.z) < .3) c.path = findPath(c, c.path.at(-1)!);
        c.stall = 0; c.was = { x: c.x, z: c.z };
      }
      if (c.path?.length) {
        const g = c.path[0], dx = g.x - c.x, dz = g.z - c.z, l = hypot(dx, dz);
        if (l < .28) c.path.shift();
        else {
          sp = B.run; mx = dx / l; mz = dz / l;
          const near = c.path.length === 1 && l < 2.2;
          if (near && s?.st === 'prone') { cr = 1; pr = l < 1 ? 1 : 0; sp = B.toProne; } else if (near) cr = .4;
          if (!c.seen || c.react > 0 || dry || sp > 4 && c.tm < 1.1) { wy = atan2(-mx, -mz); rd = .12; wp = 0; }
          else { sp = B.shootRun; shootNow(); }
        }
      } else if (s) {
        c.path = null;
        if (c.mode === 'go') { c.mode = 'hide'; c.tm = 0; c.wait = B.cover.firstWait[0] + random() * B.cover.firstWait[1] / sk.agg; }
        cr = s.st === 'stand' ? 0 : 1; pr = s.st === 'prone' ? 1 : 0;
        let hx = s.x, hz = s.z;
        if (c.mag <= 0 && !c.rel) { c.rel = 1; c.mode = 'hide'; c.tm = 0; field.reload(c); }
        if (c.mode === 'hide' && c.tm > c.wait && !c.rel && !dry) {
          c.mode = 'peek'; c.tm = 0; c.shots = 0; c.lim = 1 + floor(random() * B.cover.shots);
          const ez = c.last?.z ?? s.z + (random() - .5) * 8;
          c.sd = random() < B.cover.sameSide ? (ez > s.z ? 1 : -1) : (ez > s.z ? -1 : 1);
          if (abs(s.z + c.sd * 1.2) > field.fieldZ - .5) c.sd *= -1;
        }
        if (c.mode === 'peek') {
          if (s.up) { pr = 0; cr = .92; }
          else { hz = s.z + c.sd * s.side! * .82; ln = c.sd * d * .9; cr = s.st === 'stand' ? .1 : .8; }
          if (c.tm > B.cover.settle) shootNow();
          if (c.shots >= c.lim || c.tm > B.cover.look || c.duck > 0 || dry) {
            c.mode = 'hide'; c.tm = 0; c.wait = upTo(B.cover.wait) / sk.agg; c.cy++;
          }
        }
        c.adv -= dt;
        if (c.adv < 0 && c.mode === 'hide') {
          const odds = ahead(players, c.team);
          c.adv = range(...B.advance.again) / (1 + max(0, odds) * B.advance.ahead) / sk.agg;
          if ((odds >= 1 || w.clock < B.bell.clock) && s.depth > B.bell.depth && !ringing(w, c) && !ourClimber && random() < B.bell.chance) ring(c);
          else if (random() < B.advance.chance + B.advance.more * max(0, odds)) advance(w, c, s);
        }
        if (c.mode !== 'ring' && !c.path && !c.alarm) {
          const dx = hx - c.x, dz = hz - c.z, l = hypot(dx, dz);
          if (l > .06) { sp = min(B.sidestep, l * 7); mx = dx / l; mz = dz / l; }
        }
      }
      if (c.duck > 0) {
        if (c.path?.length || c.mode === 'ring') { mx += -sin(c.yaw + PI / 2) * c.dside * B.dodge.sidestep; mz += -cos(c.yaw + PI / 2) * c.dside * B.dodge.sidestep; cr = max(cr, .6); }
        else { cr = 1; if (s?.st === 'prone') pr = 1; }
      }
      return { mx, mz, sp, wy: c.yaw + clamp(angle(c.yaw, wy) * min(1, dt * 11), -9 * dt, 9 * dt), wp: damp(c.pitch, wp, 9, dt), cr, pr, ln, rd, climb: false };
    },
  } };
}

export interface BotTrick { diveWait?: number; vaultWait?: number; dive: number; vault: number; recover: number; path: Spot[] | null; duck: number }
export function botTrick(
  c: BotTrick, dt: number, speed: number, random: () => number,
  vault: () => { x: number; z: number; dist: number } | null,
): { dive: true } | { dive: false; x: number; z: number; dist: number } | null {
  c.diveWait = max(0, (c.diveWait ?? 0) - dt);
  c.vaultWait = max(0, (c.vaultWait ?? 0) - dt);
  if (c.dive > 0 || c.vault > 0 || c.recover > 0) return null;
  if (!c.diveWait && (c.duck > 0 || c.path?.length) && speed > 4 && random() < dt * B.dive.rate) {
    c.diveWait = B.dive.rest;
    return { dive: true };
  }
  // Roll first: looking for a piece with room to land costs more than deciding to try.
  if (!c.vaultWait && speed > 2 && random() < dt * B.vault.rate) {
    const over = vault();
    if (over) { c.vaultWait = B.vault.rest; return { dive: false, ...over }; }
  }
  return null;
}
