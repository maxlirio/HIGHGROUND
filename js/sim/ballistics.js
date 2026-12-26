import { masonryAt } from "./masonry.js";
import { LOW, heightOf, clearStance, takingPosition } from "./fieldcraft.js";
// Missiles (docs/combat-research.md §9): point-mass ballistics with quadratic drag, lowest-trajectory
// solutions tabulated per missile and height difference, area vs aimed dispersion, arrows resolved at
// impact against the men actually standing under the falling shaft (plan footprint + silhouette at the
// impact angle), shields, pavises, cover, wind, ammunition and recovery, and missile stress.
import { S_IDLE, S_FIGHT, S_FLEE, S_RALLY, S_CAPT, ST_FLEE, ST_RALLY, ST_FORMED, ST_WAVER, ST_SHAKEN, W_LIGHT, W_INCAP, clamp, releaseTimes } from "./soldiers.js";
import { ARM_BY_ID } from "./arms.js";
import { MISSILES, MISSILE_KEYS, SHIELDS, SH_PAVISE, Z_HORSE, M_BROAD } from "./kit.js";
import { neighbours, DT } from "./world.js";
import { pickZone, penetrate, woundSeverity, incidence, WC } from "./wounds.js";
import { applyWound } from "./melee.js";
import { PH } from "./physio.js";
import { MOR } from "./morale.js";
import { isFoe } from "./sides.js";
import { weather, coverAt, featureCrossed, featureDef } from "./ground.js";
import { M_BODY } from "./mounts.js"; // share of shafts that take the mount (0.6 on a horse, exactly)

export const BAL = {
  g: 9.81, launchH: 1.5, stressR: 1.8,
  sigLong: 0.035, sigLat: 0.02,           // §9.3 area fire σ as a fraction of range (σ_long 0.04 → 0.035, DESIGN, strike share)
  aimedMax: 80, aimedSig: [2.0, 0.8],     // §9.3 aimed fire σ (deg) at skill 0.2 → 0.9
  footR: 0.26, horseR: 0.62,              // plan radius (0.25 m² man, 1.2 m² horse)
  standH: 1.7, horseH: 2.6,
  shieldSil: 0.77,                        // silhouette m² that a 0.3 m² shield fraction is judged against
  pickup: 0.4,                            // §9.4 30–50 % recoverable
  burstRange: 160,
  armourCalm: 0.15, advanceCalm: 0.6,     // DESIGN: arrow-stress × per armour class (plate MAA ×0.4, knights ×0.25), × going forward at the enemy
  volleyPeriod: 1.0, volleyDraw: 2.5, volleyArea: 8, // × the missile's mean reload; s from the order to the first loose; σ m of a ground volley's fall
};

// ---------------------------------------------------------------- trajectory tables
const TABLES = new Map();
function table(key) {
  let T = TABLES.get(key); if (T) return T;
  const M = MISSILES[key];
  // The table reaches as far as the weapon does. A bow or a springald keeps the 320 m it always had (nothing
  // below 300 m of reach is touched); a rifle or a tank gun gets a table out to its own range, stepped coarser
  // because the curve is flatter there. (docs/eras-plan.md: the same ballistics serve 1346 and 1944.)
  const DH = [], R = M.maxR > 300 ? Math.min(2000, Math.ceil(M.maxR * 1.15 / 20) * 20) : 320, dR = R > 400 ? 4 : 2;
  for (let dh = -40; dh <= 40; dh += 5) {
    // shoot a fan of angles and record where (range), how fast and how steeply each lands at z = −dh
    const shots = [];
    for (let a = -8; a <= 50; a += 0.25) shots.push(fly(M, a * Math.PI / 180, dh));
    const rows = new Float32Array((R / dR + 1) * 4).fill(-1);
    for (let r = 0; r <= R; r += dR) {
      // lowest trajectory that reaches r
      let best = null;
      for (let k = 0; k < shots.length; k++) { const s = shots[k]; if (s && s.x >= r) { best = s; const p = shots[k - 1]; if (p && p.x < r) { const f = (r - p.x) / (s.x - p.x); best = { t: p.t + f * (s.t - p.t), v: p.v + f * (s.v - p.v), ang: p.ang + f * (s.ang - p.ang) }; } break; } }
      if (!best) break;
      const o = (r / dR) * 4; rows[o] = best.t; rows[o + 1] = best.v; rows[o + 2] = best.ang; rows[o + 3] = 1;
    }
    DH.push(rows);
  }
  T = { key, M, DH, dR, R };
  TABLES.set(key, T);
  return T;
}
function fly(M, th, dh) {
  let x = 0, z = BAL.launchH, vx = M.v0 * Math.cos(th), vz = M.v0 * Math.sin(th), t = 0;
  const dt = M.v0 > 150 ? 0.004 : 0.01, k = M.k, zt = -dh + 1.0;   // a fast round covers 7 m in a hundredth of a second: step finer or the ground is found late
  for (let n = 0; n < 4000; n++) {
    const v = Math.hypot(vx, vz);
    vx -= k * v * vx * dt; vz -= (BAL.g + k * v * vz) * dt;
    const px = x, pz = z; x += vx * dt; z += vz * dt; t += dt;
    if (vz < 0 && z <= zt) { const f = (pz - zt) / (pz - z || 1); return { x: px + f * (x - px), t: t - dt + f * dt, v: Math.hypot(vx, vz), ang: Math.atan2(-vz, vx) }; }
  }
  return null;
}
// → { t, v, ang } or null if out of range. dh = shooter ground − target ground (m).
export function solve(key, range, dh) {
  const T = table(key); if (!Number.isFinite(dh) || !Number.isFinite(range)) return null;
  const di = clamp((dh + 40) / 5, 0, T.DH.length - 1.001), i0 = di | 0, f = di - i0;
  const r = range / T.dR, r0 = r | 0, fr = r - r0;
  const g = (rows, rr) => { const o = rr * 4; return rows[o + 3] > 0 ? [rows[o], rows[o + 1], rows[o + 2]] : null; };
  const a = g(T.DH[i0], r0), b = g(T.DH[i0], r0 + 1), c = g(T.DH[i0 + 1], r0), d = g(T.DH[i0 + 1], r0 + 1);
  if (!a || !b || !c || !d) return null;
  const L = (p, q, s) => p + (q - p) * s;
  const out = [0, 0, 0];
  for (let k = 0; k < 3; k++) out[k] = L(L(a[k], b[k], fr), L(c[k], d[k], fr), f);
  return { t: out[0], v: out[1], ang: out[2], E: 0.5 * T.M.m * out[1] * out[1] };
}
export function maxRange(key, dh) {
  const T = table(key); if (!Number.isFinite(dh)) dh = 0; const di = Math.round(clamp((dh + 40) / 5, 0, T.DH.length - 1)); const rows = T.DH[di];
  let r = 0; for (let k = 0; k * 4 < rows.length; k++) if (rows[k * 4 + 3] > 0) r = k * T.dR; return r;
}
// Effective range (MISSILES[key].effR at level ground, stretched or cut in proportion to the ballistic reach by the height
// between — downhill the shafts carry further and come in flatter), never past 0.9 of the reach itself.
export function effRange(key, dh = 0) {
  const M = MISSILES[key]; if (!M) return 0; if (!Number.isFinite(dh)) dh = 0;
  const r0 = maxRange(key, 0) || M.maxR, r = maxRange(key, dh) || r0;
  return Math.min((M.effR || 0.6 * r0) * r / r0, 0.9 * r);
}
// A tail wind stretches the reach, a head wind cuts it (WEATHER.wind, derived: ±~0.7 % per m/s
// along the shot — Towton: the Yorkists shot with the wind at their backs and outranged the reply).
export function windReach(w, ux, uy) {
  if (!w.wind) return 1;
  return clamp(1 + 0.007 * (w.wind.x * ux + w.wind.y * uy), 0.86, 1.12);
}

// ---------------------------------------------------------------- firing (unit level, every tick)
export function missileUnit(w, cs, u) {
  const S = w.S, c = u.c; if (!c) return;
  const A = ARM_BY_ID[S.arm[u.members[0]]]; if (!A.missile || c.broken) return;
  const key = A.missile, M = MISSILES[key], t = w.time, rng = w.rng;
  if (u.stance || (w.fieldcraft && takingPosition(u)) || u.holdFire || u.fireMode === "hold") return;
  if (u.fireMode === "volley" && u.volleyAt) return volleyUnit(w, cs, u, A, key, M);
  // target choice every 2 s: nearest visible enemy body in range, cavalry coming at us first; never
  // into a melee where our own men stand (§9 — the archers stop when the lines meet)
  if (!c.mT || t - c.mT > 2) {
    c.mT = t; c.mtgt = null;
    let best = null, bs = -1e9;
    // (castle.js: bowmen up on a wall-walk or a tower shoot from its height, over the heads of their own men at the wall foot)
    const up = w.levelH && S.lvl[u.members[0]] ? w.levelH(u.members[0]) : 0;
    for (const v of w.units.values()) {
      if (v.stance === "ambush" || !isFoe(w, u.team, v.team) || !v.members.length || (v.c?.broken && !u.shootRouters)) continue;
      if (v.courier && w.couriers?.some((q) => q.unit === v.id && q.to === u.team)) continue; // (a courier with a letter for us: js/sim/couriers.js)
      const vx = v.fx ?? v.ax, vy = v.fy ?? v.ay, d = Math.hypot(vx - u.ax, vy - u.ay);
      if (!Number.isFinite(d)) continue;
      const dh = w.map.h(u.ax, u.ay) + up - w.map.h(vx, vy) - elevation(w,v.members[0]);
      if (d > maxRange(key, dh) * 0.97 * windReach(w, (vx - u.ax) / (d || 1), (vy - u.ay) / (d || 1)) || d < 3) continue;
      if (!w.map.los(u.ax, u.ay, 2.2 + up, vx, vy, heightOf(v.stance)+elevation(w,v.members[0]))) continue;
      if (!up && friendsNear(cs, u.team, vx, vy)) continue;
      const cav = ARM_BY_ID[S.arm[v.members[0]]].mounted && v.c?.phase === "charge";
      // the enemy's own bows, shooting at us, come before his foot standing out of the fight (the archery duel
      // is fought first: Towton, and every battle where both sides had bows; DESIGN +100 m of preference)
      const duel = ARM_BY_ID[S.arm[v.members[0]]].missile && !v.c?.broken ? 100 : 0;
      const s = -d + (cav ? 150 : 0) + duel + (v.c?.broken ? -80 : 0) + (up && w.castleAim ? w.castleAim(w, u.members[0], vx, vy) : 0); // (castle.js: a tower's flanking fire along the curtain's face)
      if (s > bs) { bs = s; best = v; }
    }
    c.mtgt = best;
  }
  const tgt = c.mtgt; if (!tgt || !tgt.members.length) return;
  if (tgt.stance === "ambush" || (tgt.stance === "prone" && !clearShot(w,u,tgt))) {
    c.mtgt = null; c.mT = 0; return;
  }
  faceMark(w, u, tgt.fx ?? tgt.ax, tgt.fy ?? tgt.ay);
  if (t < (c.nextVolley || 0)) return; // nobody's shaft is ready yet
  const W = weather(w);
  const tx = tgt.fx ?? tgt.ax, ty = tgt.fy ?? tgt.ay, dUnit = Math.hypot(tx - u.ax, ty - u.ay);
  const burst = dUnit < BAL.burstRange && (tgt.moving || tgt.c?.phase === "charge");
  const rofMul = (W.bowstring?.rofMul ?? 1);
  let soonest = t + 30;
  for (const i of u.members) {
    if (!S.alive[i] || S.ammo[i] <= 0 || S.state[i] === S_FIGHT || S.state[i] === S_FLEE || S.state[i] === S_RALLY || S.status[i] >= ST_SHAKEN || S.posture[i]) continue;
    if (t < S.nextShot[i]) { S.power[i] = Math.max(S.power[i], PH.rest + (c.shotRate || 0) * BAL_SHOTW(M)); if (S.nextShot[i] < soonest) soonest = S.nextShot[i]; continue; }
    const wf = S.wbal[i] / S.wp[i];
    const rate = (burst && wf > 0.25 ? M.rate[1] : M.rate[0]) * rofMul * (wf < 0.15 ? 0.5 : 1);
    c.shotRate = rate;
    S.nextShot[i] = t + 60 / rate * rng.range(0.8, 1.2);
    S.power[i] = PH.rest + rate * BAL_SHOTW(M);
    // aim: a man in the target body (aimed within 80 m, area beyond)
    const tid = tgt.members[(rng.next() * tgt.members.length) | 0];
    if (!S.alive[tid]) continue;
    fire(w, cs, i, key, S.x[tid], S.y[tid], S.vx[tid], S.vy[tid], tid);
    if (S.nextShot[i] < soonest) soonest = S.nextShot[i];
  }
  c.nextVolley = Math.min(soonest, t + 2);
}
const BAL_SHOTW = (M) => M.drawW;
// the company faces its mark: a bowman nocks and draws with his face (and his bow arm) to the body he shoots at, not to
// his formation's front or the way his last fidget step took him — the loose then flies the way the figure faces (the
// owner: "archers' animations shoot in the wrong direction"). Men standing in their places only; every 4th tick.
function faceMark(w, u, tx, ty) {
  if ((w.tick + u.id) & 3) return;
  const S = w.S;
  for (const i of u.members) if (S.alive[i] && S.state[i] === S_IDLE && S.status[i] < ST_SHAKEN && !S.posture[i] && S.ammo[i] > 0) S.facing[i] = Math.atan2(ty - S.y[i], tx - S.x[i]);
}

// ---------------------------------------------------------------- volleys (a commanded company fire)
// Fire modes of a missile company (the player's order; the AI may use them too):
//   "will"   (default) every man shoots at his own pace at the body the company is aiming at;
//   "hold"   nobody shoots;
//   "volley" the whole company looses together on the word — nock, draw, loose — at a body or a patch of
//            ground (u.volleyAt = { unit } | { x, y }), every BAL.volleyPeriod × the missile's own reload (a
//            longbow company every ~7 s, crossbows every ~20 s), the shafts spread over the target's footprint.
// setFireMode(w, u, mode, at) is the one entry point (at = { x, y } or { unit: id }).
function clearShot(w,u,tgt) {
  const i=u.members[0], up=w.levelH && w.S.lvl[i] ? w.levelH(i) : 0;
  return w.map.los(u.ax,u.ay,2.2+up,tgt.fx ?? tgt.ax,tgt.fy ?? tgt.ay,heightOf(tgt.stance)+elevation(w,tgt.members[0]));
}
export function setFireMode(w, u, mode, at = null) {
  if (!u || !ARM_BY_ID[w.S.arm[u.members[0]]]?.missile) return false;
  if (w.fieldcraft && mode !== "hold") clearStance(u);
  u.fireMode = mode; u.holdFire = mode === "hold";
  u.volleyAt = mode === "volley" ? at : null;
  if (u.c) u.c.nextVolley = 0;
  return true;
}
function volleyUnit(w, cs, u, A, key, M) {
  const S = w.S, c = u.c, t = w.time, rng = w.rng, V = u.volleyAt;
  const tv = V.unit !== undefined ? w.units.get(V.unit) : null;
  if (V.unit !== undefined && (!tv || !tv.members.length)) { u.fireMode = "will"; u.volleyAt = null; return; } // (target gone: back to loosing at will)
  if (tv && (tv.stance === "ambush" || !clearShot(w,u,tv))) return;
  const tx = tv ? (tv.fx ?? tv.ax) : V.x, ty = tv ? (tv.fy ?? tv.ay) : V.y;
  faceMark(w, u, tx, ty);
  const W = weather(w), rofMul = W.bowstring?.rofMul ?? 1;
  const period = BAL.volleyPeriod * 60 / ((M.rate[0] + M.rate[1]) / 2) / rofMul;
  if (!c.nextVolley) c.nextVolley = t + BAL.volleyDraw; // the first: "nock! draw!"
  let ready = 0;
  for (const i of u.members) if (S.alive[i] && S.ammo[i] > 0 && S.state[i] !== S_FIGHT && S.state[i] !== S_FLEE && S.state[i] !== S_RALLY && S.status[i] < ST_SHAKEN && !S.posture[i]) { ready++; S.power[i] = Math.max(S.power[i], PH.rest + (60 / period) * BAL_SHOTW(M)); }
  if (t < c.nextVolley || !ready) return;
  // "loose!" — every man who has a shaft on the string and the target within his reach
  const dh = w.map.h(u.ax, u.ay) - w.map.h(tx, ty);
  const dV = Math.hypot(tx - u.ax, ty - u.ay) || 1;
  const reach = maxRange(key, dh) * 0.97 * windReach(w, (tx - u.ax) / dV, (ty - u.ay) / dV);
  let n = 0;
  for (const i of u.members) {
    if (!S.alive[i] || S.ammo[i] <= 0 || S.state[i] === S_FIGHT || S.state[i] === S_FLEE || S.state[i] === S_RALLY || S.status[i] >= ST_SHAKEN || S.posture[i]) continue;
    let ax, ay, m = -1;
    if (tv) { m = tv.members[(rng.next() * tv.members.length) | 0]; ax = S.x[m]; ay = S.y[m]; }
    else { ax = tx + rng.normal(0, BAL.volleyArea); ay = ty + rng.normal(0, BAL.volleyArea); }
    if (Math.hypot(ax - S.x[i], ay - S.y[i]) > reach) continue;
    if (fire(w, cs, i, key, ax, ay, 0, 0, -1, m)) { n++; S.nextShot[i] = t + period; }
  }
  c.nextVolley = t + period * rng.range(0.95, 1.05);
  if (n) w.events.push({ t: w.tick, kind: "volley", unit: u.id, x: tx, y: ty, n, next: c.nextVolley }); // (animation + sound: the block draws and looses together)
}

function friendsNear(cs, team, x, y) {
  const n = cs.cn, CG = cs.CG, ci = ((x - cs.ox) / CG) | 0, cj = ((y - cs.oy) / CG) | 0, a = cs.cnt[team];
  for (let j = Math.max(0, cj - 1); j <= Math.min(n - 1, cj + 1); j++) for (let q = Math.max(0, ci - 1); q <= Math.min(n - 1, ci + 1); q++) if (a[j * n + q]) return true;
  return false;
}

// The same parabola as battlefx. Test the dispersed shot, including any
// intervening ring. A bow can trade speed for elevation within its draw limit.
// A flat shot or an impossible lob ends at the first piece of stone instead.
const eaves = {hall:7,chapel:7.5,stable:4,kitchen:5};
const elevation = (w,i) => i >= 0 ? (w.levelH?.(i) || w.siege?.climbH?.get(i) || 0) : 0;
export function castleFlight(w, f, up, targetUp) {
  const dx = f.x-f.x0, dy = f.y-f.y0, distance = Math.hypot(dx,dy);
  if (distance < .01) return;
  const h0 = f.h0 = w.map.h(f.x0,f.y0)+up+1.45;
  const h1 = f.h1 = w.map.h(f.x,f.y)+targetUp+(f.burstHeight ?? (targetUp ? 1.1 : .05));
  const diff = h1-h0, time = f.tI-f.t0;
  f.R = distance; f.ux = dx/distance; f.uy = dy/distance;
  const bow = ["longbow","heavybow","levybow"].includes(f.key);
  const arc = f.apex = Math.max(.02, 9.81*time*time/8);
  let required = arc, hit = 1;
  for (const C of w.castles) {
    const m = C._?.mas;
    if (!m || Math.max(f.x0,f.x)<m.x0 || Math.max(f.y0,f.y)<m.y0) continue;
    const steps = Math.ceil(distance/.4);
    for (let k=1;k<=steps;k++) {
      const u=k/steps, x=f.x0+dx*u, y=f.y0+dy*u;
      let p = masonryAt(C,x,y)?.part;
      // The ground grid leaves the middle of the gatehouse open for traffic.
      // A raised portcullis clears the passage, never the chamber above it.
      let passage = false;
      if (!p) for (const g of C.gates) {
        if (Math.abs(x-g.x)>g.w || Math.abs(y-g.y)>g.w) continue;
        const c=Math.cos(g.rot), s=Math.sin(g.rot), b=(y-g.y)*c-(x-g.x)*s;
        if (b<g.b0 || b>g.b1 || Math.abs((x-g.x)*c+(y-g.y)*s)>g.pw) continue;
        const gate=w.buildings.find(a=>a.id===g.bid);
        if (gate?.ruin) continue;
        p=g; passage=!!(gate?.gateBroken || gate?.forcedOpen || gate && !gate.shut && !gate.portDown);
        break;
      }
      if (!p) continue;
      const base=w.map.h(x,y), floor=p.floors?.at(-1) ?? p.walkH;
      // A man standing on a parapet can shoot through its embrasures.
      // A shot passing over another wall has to clear the merlons.
      const atEnd = floor && (Math.abs(up-floor)<.3 && u*distance<8 ||
        Math.abs(targetUp-floor)<.3 && (1-u)*distance<8);
      const stone=atEnd ? floor+.95 : p.h ?? eaves[p.kind]+p.d/2*(p.kind==="chapel"?1.2:.8);
      if (!Number.isFinite(stone)) continue;
      const line=h0+diff*u, weight=4*u*(1-u), z=line+weight*arc;
      if (passage && z<base+4) continue;
      const top=base+stone;
      if (z>=top) continue;
      hit=Math.min(hit,u);
      required=Math.max(required,(top+.35-line)/Math.max(.0001,weight));
    }
  }
  if (required>arc) {
    const T=Math.sqrt(8*required/9.81), vz=diff/T+4.905*T;
    if (bow && (diff+4*required)/distance <= 2.6 && Math.hypot(distance/T,vz)<=MISSILES[f.key].v0) {
      f.apex=required; f.tI=f.t0+T;
    } else {
      f.blocked=true;
      f.x=f.x0+dx*hit; f.y=f.y0+dy*hit; f.R*=hit;
      f.h1=h0+diff*hit+4*arc*hit*(1-hit);
      f.apex*=hit*hit; f.tI=f.t0+time*hit;
    }
  }
  f.ang=Math.atan2(4*f.apex+h0-f.h1,f.R);
}

export function fire(w, cs, i, key, ax, ay, avx, avy, tid = -1, mark = tid) {
  const S = w.S, rng = w.rng, t = w.time, M = MISSILES[key], W = weather(w);
  const sx = S.x[i], sy = S.y[i];
  let R = Math.hypot(ax - sx, ay - sy);
  const up = elevation(w,i), targetUp = elevation(w,mark);
  const dh = w.map.h(sx,sy)+up-w.map.h(ax,ay)-targetUp;
  // the wind along the shot carries it (the ballistic problem is solved as if the field were shorter or longer)
  const wr = windReach(w, (ax - sx) / (R || 1), (ay - sy) / (R || 1));
  let sol = solve(key, R / wr, dh); if (!sol) return false;
  // lead a moving target by its velocity over the flight time
  ax += (avx || 0) * sol.t; ay += (avy || 0) * sol.t;
  R = Math.hypot(ax - sx, ay - sy); sol = solve(key, R / wr, dh); if (!sol) return false;
  S.ammo[i]--; cs.stats.arrows++; releaseTimes(S)[i] = t;
  const ux = (ax - sx) / (R || 1), uy = (ay - sy) / (R || 1);
  S.facing[i] = Math.atan2(uy, ux);
  const skill = S.skill[i] * S.skillMul[i];
  const disp = (W.missileDispersionMul ?? 1) * (w.night ? 2.5 : 1);
  let eLong, eLat, burstHeight;
  if (R <= Math.min(BAL.aimedMax, W.aimedFireMaxM ?? 1e9) && tid >= 0) {
    const sd = (BAL.aimedSig[0] + (BAL.aimedSig[1] - BAL.aimedSig[0]) * clamp((skill - 0.2) / 0.7, 0, 1)) * Math.PI / 180 * disp;
    eLat = rng.normal(0, R * sd);
    eLong = rng.normal(0, R * sd) / Math.max(0.08, Math.tan(sol.ang)) * 0.5; // vertical error spread along the shallow path
    if (targetUp) eLong = rng.normal(0, R*sd);
    else eLong += 0.5 * BAL.standH / Math.max(0.05, Math.tan(sol.ang)); // aimed at the chest: the shaft would land beyond the feet
  } else {
    const sk = 1.35 - 0.5 * clamp(skill, 0, 1); // DESIGN: σ 0.04·R is for experienced archers (skill ~0.7)
    eLong = rng.normal(0, BAL.sigLong * R * sk * disp); eLat = rng.normal(0, BAL.sigLat * R * sk * disp);
    // Area fire spreads across the formation in height as well as depth. A flat bullet
    // crossing the target at chest level must clear someone lying underneath it.
    if (w.fieldcraft && M.fx === "bullet") burstHeight = rng.next() * BAL.standH;
  }
  // wind drift (WEATHER.wind: ≈0.45 m per m/s of crosswind at 200 m, ∝ R²)
  if (w.wind) { const cross = -w.wind.x * uy + w.wind.y * ux, along = w.wind.x * ux + w.wind.y * uy; eLat += cross * 0.45 * (R / 200) ** 2; eLong += along * 0.35 * (R / 200) ** 2; }
  const lx = ax + ux * eLong - uy * eLat, ly = ay + uy * eLong + ux * eLat;
  const E = sol.E * (W.bowstring?.energyMul ?? 1) + (dh > 0 ? 0 : 0);
  const shot = { tI: t + sol.t, x: lx, y: ly, ux, uy, ang: sol.ang, E, mode: M.mode, by: i, team: S.team[i], R, key, burstHeight, x0: sx, y0: sy, t0: t };
  if (w.castles?.length) castleFlight(w,shot,up,targetUp);
  cs.flights.push(shot);
  return true;
}

// ---------------------------------------------------------------- impact (every tick)
const nb = [];
export function flightTick(w, cs) {
  const F = cs.flights; if (!F.length) return;
  const t = w.time; let j = 0;
  for (let k = 0; k < F.length; k++) { const f = F[k]; if (f.tI <= t) { if (!f.blocked) land(w, cs, f); } else F[j++] = f; }
  F.length = j;
}

function land(w, cs, f) {
  const S = w.S, rng = w.rng, ctx = cs.ctx;
  if (w.siege) w.siege.arrow(w, f); // a shaft coming down on an enemy engine may be a fire arrow (siege.js)
  const slope = Math.tan(f.ang), tanA = Math.max(0.03, slope);
  const Lsh = Math.min(30, BAL.standH / tanA), LshH = Math.min(40, BAL.horseH / tanA);
  // search the strip the falling shaft sweeps through the last 1.7 m (2.6 m for riders) of its fall
  const L = Math.max(Lsh, LshH);
  const mx = f.x - f.ux * L / 2, my = f.y - f.uy * L / 2;
  neighbours(w, mx, my, L / 2 + 1, nb);
  let hit = -1, best = -Infinity;
  for (const o of nb) {
    if (o === f.by || S.state[o] === S_CAPT) continue;
    const mounted = S.horseOK[o] === 1;
    const dx = S.x[o] - f.x, dy = S.y[o] - f.y;
    const along = -(dx * f.ux + dy * f.uy);            // metres back up the flight path from the landing point
    const lat = Math.abs(-dx * f.uy + dy * f.ux);
    const r = mounted ? BAL.horseR : BAL.footR;
    if (lat > r || along < -r || along > (mounted ? LshH : Lsh) + r) continue;
    const height = mounted ? BAL.horseH : S.posture[o] ? 0.3 :
      w.units.get(S.unit[o])?.stance === "prone" ? LOW : BAL.standH;
    let above = f.burstHeight == null ? (along-r)*tanA : f.burstHeight + Math.max(0,along-r)*slope;
    if (f.apex != null) {
      const u = clamp(1-Math.max(0,along-r)/f.R,0,1);
      above = f.h0+(f.h1-f.h0)*u+4*f.apex*u*(1-u)-w.map.h(S.x[o],S.y[o])-elevation(w,o);
      if (above < -.1) continue;
    }
    if (above > height) continue;
    // Larger distances back from the landing point are reached FIRST.
    if (along <= best || (f.x0 != null && (S.x[o]-f.x0)*f.ux + (S.y[o]-f.y0)*f.uy <= 0)) continue;
    best = along; hit = o;
  }
  // stress on the men it lands among (§11.2): +0.006 per arrow "within 3 m", ×2 if friends are falling.
  // DESIGN: counted within BAL.stressR = 1.8 m — in a close-packed block every arrow is within 3 m of ~30
  // men, and the literal 3 m broke formed foot in under a minute of fire (Agincourt's French, Hastings'
  // shield wall and Falkirk's schiltrons stood hours of it)
  // Horsemen keep the literal 3 m: a horse feels every shaft that drops round it and its rider feels the horse.
  neighbours(w, f.x, f.y, 3, nb);
  const aid = cs.arrowSeq = (cs.arrowSeq || 0) + 1;
  if (!cs.recentShot || cs.recentShot.length < S.cap) { const a = new Float32Array(S.cap); if (cs.recentShot) a.set(cs.recentShot); cs.recentShot = a; }
  for (const o of nb) {
    if (S.team[o] === f.team || !S.alive[o] || S.status[o] === ST_FLEE) continue;
    if (S.horseOK[o] !== 1) { const dx = S.x[o] - f.x, dy = S.y[o] - f.y; if (dx * dx + dy * dy > BAL.stressR * BAL.stressR) continue; }
    const u = w.units.get(S.unit[o]);
    const falling = u?.c && u.c.lastCasT && w.time - u.c.lastCasT < 30 ? 2 : 1;
    const reply = u && ARM_BY_ID[S.arm[o]].missile && S.ammo[o] > 0 ? 0.5 : 1; // being shot at without being able to reply is the worst
    // (DESIGN, the battle-feel brief: arrows disorder and thin formed men-at-arms, they do not rout them — a man
    // in mail and plate hears most shafts glance off him and his neighbours; and a body going forward to close
    // with the enemy has its eyes on him, not on the sky: × (1 − BAL.armourCalm × armour class, ≥ 0.25), × BAL.advanceCalm)
    const calm = Math.max(0.25, 1 - BAL.armourCalm * S.armour[o]) * (u && u.moving && (u.order.kind === "assault" || u.order.kind === "charge" || u.c?.phase === "charge" || (u.order.kind === "move" && u.enemyNear)) ? BAL.advanceCalm : 1);
    S.stress[o] += MOR.missileNear * falling * reply * calm * (1.3 - S.courage[o]);
    if (cs.dbg) { const D = cs.dbg[S.team[o]] || (cs.dbg[S.team[o]] = {}); D.missile = (D.missile || 0) + MOR.missileNear * falling * reply * calm * (1.3 - S.courage[o]); }
    cs.recentShot[o] = w.time;
    // (Dupplin Moor, the battle-feel brief §1.2: shafts coming in from a flank make the men on that side edge
    // away toward the middle — the body narrows; counted once per arrow per company, see combat.unitUpdate)
    if (u?.c && u.formation !== "loose" && !u.c.broken && u.c.flankShotK !== aid) { u.c.flankShotK = aid; const lat = Math.abs(f.ux * Math.cos(u.facing) + f.uy * Math.sin(u.facing)); if (lat > 0.6) u.c.flankFire = (u.c.flankFire || 0) + lat; }
  }
  const ev = (on, z) => w.events.push({ t: w.tick, kind: "arrow", x: hit >= 0 ? S.x[hit] : f.x, y: hit >= 0 ? S.y[hit] : f.y, ux: f.ux, uy: f.uy, ang: f.ang, key: f.key, hit, on, z, shooter: f.by }); // (animation + sound: docs/anim-sim-signals.md §2)
  // A SHELL BURSTS. Everything up to here resolves one projectile against the one man standing under it, which is
  // the whole truth about an arrow and almost none of it about a mortar bomb: what kills is the splinters, over a
  // circle, and whether the men were lying down or standing in the open. MISSILES with `blast` (m) and `blastE`
  // (J at the centre) throw fragments at everyone inside — FRIEND AND FOE, because a shell does not know — falling
  // off with distance, cut by the cover a man is in and by his being prone. It is a broadhead: splinters tumble
  // and tear, and a hull shrugs them off. (js/sim/kit.js: mortar81, howitzer, the tank guns' high explosive.)
  const M = MISSILES[f.key];
  if (M?.blast > 0) blast(w, cs, f, M);
  if (hit < 0) { spent(cs, f.x, f.y); ev("ground"); return; }
  cs.stats.arrowHits++;
  // cover the man stands in (hedge, wall, pavise, shield)
  const cov = coverAt(w, S.x[hit], S.y[hit]);
  if (rng.next() < cov.hard || rng.next() < cov.soft * 0.5) { spent(cs, f.x, f.y); ev("cover"); return; }
  if (w.siege && rng.next() < w.siege.cover(w, hit, f)) { spent(cs, f.x, f.y); ev("cover"); return; } // a mantlet before him, a ram's roof over him
  if (w.castleCover && S.lvl[hit] && rng.next() < w.castleCover(w, hit, f)) { spent(cs, f.x, f.y); ev("cover"); return; } // merlons, arrow loops (castle.js coverFor)
  if (w.features.length && !(S.lvl[hit] && w.twM?.on[hit])) { // (a man up on a town's walk: his cover is the stakes or the merlons in front of him — townwall.js, through castleCover — not the wall he stands on)
    const fe = featureCrossed(w, S.x[hit] - f.ux * 3, S.y[hit] - f.uy * 3, S.x[hit], S.y[hit], (q) => featureDef(q).cover);
    if (fe && rng.next() < (featureDef(fe).cover.hard || 0) * (f.ang < 0.35 ? 1 : 0.3)) { ev("cover"); return; }
  }
  // facing the arrow?
  const toward = Math.cos(S.facing[hit] - Math.atan2(-f.uy, -f.ux)) > 0.5;
  if (S.pavise[hit] && !S.lvl[hit] && !(w.levelH && w.levelH(hit) > 0.5) && S.state[hit] !== S_FLEE && toward && !S.horse[hit] && S.status[hit] <= ST_WAVER && S.ammo[hit] >= 0 && Math.hypot(S.vx[hit], S.vy[hit]) < 0.3) {
    if (rng.next() < 0.9) { ev("pavise"); return; } // pavise, hard cover 0.9 frontal (§9.4) — planted in the ground: not up on a wall or a stair, where the crenels are his cover (castle.js coverFor)
  }
  if (S.shieldArm[hit] && S.shield[hit] && toward && f.ang < 0.7 && rng.next() < SHIELDS[S.shield[hit]].area / BAL.shieldSil) { ev("shield"); return; }
  // location, then armour
  const mounted = S.horseOK[hit] === 1;
  let z;
  // (a man in harness walking into the shafts goes head down, visor and brim to the storm — Agincourt: the French
  // bowed their heads so the arrows should not pierce their visors — as under plunging fire)
  const hu = w.units.get(S.unit[hit]), bowed = toward && S.armour[hit] >= 3 && !!hu?.moving;
  if (mounted) z = rng.next() < M_BODY[S.horse[hit]] ? Z_HORSE : pickZone(rng, S, hit, { plunging: f.ang > 0.35, E: 0, aim: 0 }); // (a strider is a small mark and never barded — more shafts find its rider; a drake is a big one)
  else z = pickZone(rng, S, hit, { plunging: f.ang > 0.35 || bowed, down: S.posture[hit] !== 0, E: 0, aim: 0, rear: !toward });
  const Es = incidence(rng, f.E, f.mode, WC.thetaSdMissile, z);
  cs.stats.mStruck = (cs.stats.mStruck || 0) + 1;
  if (Es <= 0) { ev("armour", z); return; }
  const eRes = penetrate(rng, S, hit, z, f.mode, Es);
  const sev = woundSeverity(rng, z, f.mode, eRes);
  const was = S.alive[hit], hadHorse = S.horseOK[hit];
  ev(z === Z_HORSE ? "horse" : sev <= 1 ? "armour" : "body", z); // (sev ≤ bruise: it stuck in the padding or glanced off)
  applyWound(ctx, hit, f.by, sev, z, "missile");
  // a horse with a shaft in it (cavalry.FALTER: the company's horses hurt, and "under fire" for a charge going in)
  if (z === Z_HORSE && hadHorse === 1 && sev >= W_LIGHT && hu?.c) { (hu.c.hHit ||= new Set()).add(hit); hu.c.hitT = w.time; }
  if (was && !S.alive[hit]) { cs.stats.mIncap = (cs.stats.mIncap || 0) + 1; if (f.by >= 0 && f.R > S.longShot[f.by]) S.longShot[f.by] = f.R; }
  if (hadHorse === 1 && S.horseOK[hit] !== 1) cs.stats.mHorse = (cs.stats.mHorse || 0) + 1;
}

// the burst: fragments to every man inside the radius, friend and foe alike.
// Exported, because the commander's powers throw shells too (js/sim/ranked-rules.js: the Artillery Barrage, the
// Air Strike, a mine going off). `f` needs only { x, y, ux, uy, ang, key, by, team }.
export function blast(w, cs, f, M) {
  const S = w.S, rng = w.rng, R = M.blast, nb = [];
  neighbours(w, f.x, f.y, R, nb);
  const ctx = cs.ctx || cs;
  for (const o of nb) {
    if (!S.alive[o]) continue;
    const dx = S.x[o] - f.x, dy = S.y[o] - f.y, d = Math.hypot(dx, dy);
    if (d > R) continue;
    // A SHELL DOES NOT HIT EVERYONE IN ITS CIRCLE. The first version gave every man inside the radius a guaranteed
    // fragment scaled by distance, and one 105 took 32 of 40 men out of a company — a lethality no artillery has
    // ever had. What a burst really throws is a spray: most of the ground inside the radius is not hit at all, and
    // a man is lucky or he is not. So distance sets the CHANCE of being struck, and a man who is struck takes a
    // real fragment. Being prone, and whatever he is behind, cut the chance — which is why a bombardment is
    // survived in a scrape, and why spacing is worth something in 1944.
    const f0 = Math.pow(1 - d / R, 1.5);
    const cov = coverAt(w, S.x[o], S.y[o]);
    const shelter = Math.max(0.1, 1 - cov.hard * 0.8 - cov.soft * 0.3) * (S.posture[o] !== 0 || w.units.get(S.unit[o])?.stance === "prone" ? 0.3 : 1);
    // everyone inside hears it and feels it, whether or not the splinters find them
    S.stress[o] = Math.min(3, S.stress[o] + 0.4 * f0 * (1.3 - S.courage[o]));
    if (rng.next() > 0.9 * f0 * shelter) continue;
    let E = M.blastE * (0.3 + 0.7 * f0);
    if (E < 8) continue;
    const z = pickZone(rng, S, o, { plunging: true, down: S.posture[o] !== 0, E: 0, aim: 0 });
    const eRes = penetrate(rng, S, o, z, M_BROAD, E);
    const sev = woundSeverity(rng, z, M_BROAD, eRes);
    applyWound(ctx, o, f.by, sev, z, "missile");
    w.events.push({ t: w.tick, kind: "arrow", x: S.x[o], y: S.y[o], ux: f.ux, uy: f.uy, ang: f.ang, key: f.key, hit: o, on: sev <= 1 ? "armour" : "body", z, shooter: f.by });
  }
  w.events.push({ t: w.tick, kind: "blast", x: f.x, y: f.y, r: R, key: f.key, team: f.team });
}

function spent(cs, x, y) {
  if (!cs.spent) cs.spent = new Map();
  const k = (((x / 20) | 0) << 12) ^ ((y / 20) | 0); cs.spent.set(k, (cs.spent.get(k) || 0) + 1);
}
// §9.4: archers not in contact pick up the shafts lying around them (30–50 % recoverable)
export function recoverArrows(w, cs, i) {
  const S = w.S; if (!cs.spent || !S.missile[i]) return;
  const k = (((S.x[i] / 20) | 0) << 12) ^ ((S.y[i] / 20) | 0), n = cs.spent.get(k) || 0;
  if (n > 0 && w.rng.next() < BAL.pickup) { S.ammo[i]++; if (n > 1) cs.spent.set(k, n - 1); else cs.spent.delete(k); }
}

export function missileTick(w, cs) { /* firing is done per unit in missileUnit; impacts in flightTick */ }
