// Voluntary stances are company orders. S.posture belongs to injured or knocked-down soldiers.
import { ARMS } from "./arms.js";
import { terrainAt } from "./landread.js";
import { isFoe } from "./sides.js";

export const LOW = 0.42, UPRIGHT = 1.6, SCREEN = 0.35;
export const heightOf = stance => stance === "prone" ? LOW : UPRIGHT;
export const triggerRange = missile => missile ? 55 : 24;
export const enoughCover = concealment => concealment >= SCREEN;
export const screened = (w,x,y) => enoughCover(terrainAt(w,x,y)?.concealment?.standing || 0);
const foot = new Set(["levy","spearmen","pikemen","menatarms","archers","crossbow","militia","billmen",
  "dwarves","elfarchers","orcs","goblins","warmage","shamans","riflemen","smgsquad","mgteam","sniper","engineers"]);
export function eligible(u) {
  return !!(u && foot.has(u.arm) && !u.mount && !u.crewFor && !u.cst && !u.tw && !u.esc && !u.isWorkers &&
    !u.c?.broken && !u.hold && !u.retired && u.members.length && u.state !== "routing");
}
export function inCover(w,u) {
  // Check the formation, not just a single tree at the banner.
  if (!screened(w,u.ax,u.ay)) return false;
  let n=0, sheltered=0;
  for (const i of u.members) {
    if (!w.S.alive[i]) continue;
    n++;
    if (screened(w,w.S.x[i],w.S.y[i])) sheltered++;
  }
  return n > 0 && sheltered >= n * 0.6;
}
export function takingPosition(u) {
  return u.order?.kind === "prone" || u.order?.kind === "ambush";
}
export function clearStance(u) {
  if (!u.stance && !takingPosition(u)) return;
  u.coverWait = null;
  u.stance = null;
  if (u.c) { u.c.mT = 0; u.c.mtgt = null; u.c.noTargetSince = 0; }
  if (takingPosition(u)) u.order = { ...u.order, kind:"hold" };
}
export function settle(w,u,kind) {
  if (!eligible(u) || u.moving || u.path?.length) return false;
  if (kind === "ambush" && !inCover(w,u)) return false;
  u.coverWait = null;
  u.stance = kind;
  u.fireAt = null; u.shootMove = false;
  if (u.c) { u.c.mtgt = null; u.c.nextVolley = 0; }
  return true;
}
export function screenedFrom(w, observer, target) {
  if (!target.stance) return false;
  if (target.stance === "ambush") return true;
  const x=target.fx ?? target.ax, y=target.fy ?? target.ay;
  return !w.map.los(observer.ax,observer.ay,2.2,x,y,LOW);
}
export function fieldTick(w,u,apply) {
  const kind = u.order.kind;
  if (!u.stance && kind !== "ambush" && kind !== "prone") return;
  if (u.stance && (!eligible(u) || u.moving || u.path?.length)) { clearStance(u); return; }
  if (!u.stance) {
    if (u.path?.length || u.moving) return;
    if (!settle(w,u,kind)) {
      // The banner reaches its last waypoint before the rear files. Stay visible while they catch up.
      if (kind === "ambush" && eligible(u) && screened(w,u.ax,u.ay)) {
        u.coverWait ??= w.time;
        if (w.time - u.coverWait < 5) return;
      }
      clearStance(u);
      w.events.push({kind:"exposed",unit:u.id,team:u.team});
      return;
    }
  }
  if (u.stance === "ambush" && w.tick%10===0 && !inCover(w,u)) {
    clearStance(u); w.events.push({kind:"exposed",unit:u.id,team:u.team}); return;
  }
  const ambush = u.stance === "ambush", missile = ARMS[u.arm].missile;
  let best = null, range = ambush ? triggerRange(missile) : 12;
  for (const v of w.units.values()) {
    if (!v.members.length || !isFoe(w,u.team,v.team) || v.c?.broken) continue;
    const d = Math.hypot(v.ax-u.ax,v.ay-u.ay);
    if (d>range || (d>8 && !w.map.los(u.ax,u.ay,1.65,v.ax,v.ay,heightOf(v.stance)))) continue;
    range=d; best=v;
  }
  if (!best) return;
  clearStance(u);
  if (ambush) {
    u.sprung = true;
    if (missile) {
      u.fireMode = "will"; u.holdFire = false; u.volleyAt = null;
      if (u.c) u.c.nextVolley = 0;
    } else apply(w,u,{kind:"assault", x:best.ax,y:best.ay,target:best.id,pace:"quick"});
  }
  w.events.push({kind:"rise",team:u.team,unit:u.id,ambush});
}
