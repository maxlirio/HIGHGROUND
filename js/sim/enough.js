// ENOUGH — the stock past which a house makes no more of a thing. Every maker in the vill stops there: the reeve's own
// shops and crews, the learning reeve copying the lord's habits, and the lord's own standing orders ("make arrows", a
// crew sent to the quarry with no end to it), until the store runs down again. A counted order ("make 4") is still made
// in full: the lord asked for that many.
//   (House Maximus, Nov 2026, its lord away 25 real days ≈ 25 realm years: 1,754 t of stone, 296,735 arrowheads,
//   143,107 arrows, 834 riding horses, 64 rams — and the owner: "STOP with the producing for infinity. It has to stop at
//   some point … the reeve has to be like intelligent enough to do that.")
// Each ceiling is a generous war's worth for the house as it stands — its men, its archers, its riders, its building —
// never a fixed few: a bigger house wants more. Goods with no line here (food, coin, mana) have no ceiling.
// Deterministic, DOM-free; no imports from economy.js (it imports this).
import { ARMS } from "./arms.js";
import { ROLES, ROLE, E } from "./econ-data.js";

// who the house has: its working men by trade (the villagers' roles) and its companies by arm — counted once a day (the
// shops and crews ask every tick; the ceilings move with the house's size, not by the hour)
const CACHE = new WeakMap();
export function strength(w, team) {
  const day = w.econ?.dayIndex ?? 0; let c = CACHE.get(w);
  if (!c || c.day !== day) CACHE.set(w, c = { day, t: new Map() });
  let s = c.t.get(team); if (!s) c.t.set(team, s = count(w, team));
  return s;
}
function count(w, team) {
  const T = w.teams[team], S = w.S, role = w.econ?.role;
  const pool = Object.fromEntries(ROLES.map((r) => [r, 0])); let labour = 0;
  const arms = {}; let soldiers = 0, mounted = 0;
  for (const u of w.units.values()) {
    if (u.team !== team || !u.members.length) continue;
    if (u.isWorkers) { for (const id of u.members) if (S.alive[id]) { labour++; pool[ROLES[role?.get(id) ?? ROLE.man]]++; } continue; }
    const n = u.members.length; arms[u.arm] = (arms[u.arm] || 0) + n; soldiers += n; if (ARMS[u.arm]?.mounted) mounted += n;
  }
  const arm = (a) => arms[a] || 0;
  const archers = pool.archer + arm("archers") + arm("horsearchers") + arm("elfarchers");
  const knights = arm("knights"), squires = T?.squires || 0;
  return { labour, soldiers, mounted, pool, arms, arm, archers, knights, squires,
    men: labour - pool.woman + soldiers, // (all who could bear arms)
    riders: pool.rider + mounted - knights }; // (a riding horse each: the hobelars, scouts, the riders in training)
}

// the ceiling for one good, or Infinity. G (the reeve's mind, ai-general.js) carries a great work's timber and stone
const CEIL = {
  arrows: (s) => Math.max(4000, s.archers * 250), // (two dozen a man is a sheaf: ten sheaves an archer is three hard fights)
  bolts: (s) => Math.max(600, (s.arm("crossbow") + 6) * 150),
  arrowheads: (s, w, T) => Math.max(400, CEIL.arrows(s) - (T.store.arrows || 0)), // (a head is only ever an arrow to be)
  spears: (s) => Math.max(80, Math.round(s.men * 0.6)),
  pikes: (s) => Math.max(40, Math.round(s.men * 0.3)),
  swords: (s) => Math.max(24, Math.round(s.men * 0.25)),
  helms: (s) => Math.max(30, Math.round(s.men * 0.6)),
  gambeson: (s) => Math.max(30, Math.round(s.men * 0.5)),
  mail: (s) => Math.max(12, Math.round((s.knights + s.arm("menatarms") + s.squires) * 1.5) + 8),
  plates: (s) => Math.max(8, Math.round((s.knights + s.arm("menatarms")) * 1.2) + 4),
  lances: (s) => Math.max(8, (s.knights + s.squires) * 3),
  bows: (s) => Math.max(24, Math.round(s.archers * 1.5) + 10),
  staves: (s) => Math.max(30, s.archers + 20),
  crossbows: (s) => Math.max(10, s.arm("crossbow") + 8),
  cloth: () => 400, rope: () => 600, iron: () => 800, charcoal: () => 2500, ore: () => 2000,
  ladders: () => 20, carts: () => 8, rams: () => 3, mantlets: () => 6, mangonels: () => 3, springalds: () => 3, trebuchet_gear: () => 3, siege_towers: () => 2,
  timber: (s, w, T, G) => Math.max(400000, (160000 + (G?.wantTimber || 0)) * 2.5), // (above the reeve's own stockpile: twice a threatened year's want, ai-general.js allocateLabour)
  stone: (s, w, T, G) => Math.max(150000, (G?.wantStone || 0) * 1.2),
  firewood: (s, w, T) => Math.max(5000, (T.dependants + s.labour) * (E.fuelPerPerson || 1) * 120), // (four months' fires)
  horses: (s) => Math.max(30, s.riders * 2 + 12), // (the riders' horses twice over, the carts and the remounts)
  destriers: (s) => s.knights + s.squires + 4 + Math.ceil(s.knights * 0.2), // (each knight's, each squire's to come, a few remounts)
};
export function enough(w, team, good, G = null, s = null) {
  const f = CEIL[good]; if (!f) return Infinity;
  const T = w.teams[team]; if (!T) return Infinity;
  return f(s || strength(w, team), w, T, G);
}
export function glutted(w, team, good, G = null, s = null) {
  const T = w.teams[team]; if (!T || !CEIL[good]) return false;
  return (T.store[good] || 0) >= enough(w, team, good, G, s);
}
export const HAS_CEILING = (good) => !!CEIL[good];

// the chronicle: one line when a maker stops for a full store, again only after the store has run down and filled again
export function sayFull(w, team, key, good, text) {
  const T = w.teams[team]; if (!T) return;
  const F = (T.fullSaid ||= {}); if (F[key]) return; F[key] = good;
  w.log.push({ t: w.tick, kind: "reeve-say", team, text, tone: "good" });
}
export function clearFull(w, team, key) { const F = w.teams[team]?.fullSaid; if (F && F[key]) delete F[key]; }
export const qty = (good, n) => (["timber", "stone", "firewood", "ore", "iron", "charcoal", "cloth", "rope"].includes(good) ? `${n >= 10000 ? Math.round(n / 1000).toLocaleString("en-GB") + " t" : Math.round(n).toLocaleString("en-GB") + " kg"} of ${good}` : `${Math.round(n).toLocaleString("en-GB")} ${good.replace(/_/g, " ")}`);
