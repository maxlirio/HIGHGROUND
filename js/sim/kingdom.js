// One local war per device. Towns keep working between visits. Only a played battle
// can change ownership. The mission snapshot fixes both armies until the verdict.
export const CROWNS = [
  { name: "Ashby", banner: 0, colour: "#80b4e9", home: "Harrow Ridge", arm: "archers", strength: "Longbows from the south" },
  { name: "Rookham", banner: 1, colour: "#ec9584", home: "Tor Knap", arm: "menatarms", strength: "Armoured foot from the east" },
  { name: "Blackfell", banner: 5, colour: "#9dc499", home: "Crake Gill", arm: "hobelars", strength: "Mounted scouts from the hills" },
];
export const WORKS = ["Keep", "Mill", "Barracks", "Bowyer", "Stables", "Curtain wall"];
const HOUR = 3600000;
const CITY = ["Ashby", "Harrow Ridge", "Rookham", "Tor Knap", "Blackfell", "Crake Gill"];
export function found(player, now, id) {
  if (!CROWNS[player]) throw Error("Choose a kingdom");
  return { version: 1, player, id, turn: 1, clock: now, log: [], active: null,
    cities: CITY.map((name, i) => ({ name, owner: Math.floor(i / 2), level: i % 2 ? 0 : 1,
      work: 0, grain: 30, levy: i % 2 ? 35 : 55 })) };
}

export const lands = (w, side) => w.cities.filter(c => c.owner === side);
export const remaining = w => CROWNS.map((_, i) => i).filter(i => i !== w.player && lands(w, i).length);
export const finished = w => !lands(w, w.player).length || !remaining(w).length;
const capacity = c => 60 + c.level * 15;
export const project = c => c.level === WORKS.length - 1 ? null : WORKS[c.level + 1];

function develop(w, days) {
  for (const c of w.cities) for (let d = 0; d < days; d++) {
    c.grain = Math.min(130, c.grain + (c.level >= 1 ? 24 : 15));
    if (project(c) && c.grain >= 8) {
      c.grain -= 8;
      if (++c.work >= c.level + 2) { c.level++; c.work = 0; }
    }
    const raised = Math.min(capacity(c) - c.levy, c.level >= 2 ? 12 : 6, Math.floor(c.grain / 2));
    c.levy += raised;
    c.grain -= 2 * raised;
  }
}

export function grow(w, now) {
  if (finished(w)) return;
  const days = Math.floor((now - w.clock) / HOUR);
  if (days <= 0) return;
  develop(w, Math.min(60, days)); // Every store and project reaches its cap within sixty days.
  w.clock += days * HOUR;
}

function force(w, side) {
  const towns = lands(w, side);
  const reserve = towns.reduce((n, c) => n + c.levy, 0);
  const level = Math.max(...towns.map(c => c.level));
  const list = [["spearmen", 32 + Math.min(65, Math.floor(reserve * .35))],
    ["archers", 16 + Math.min(42, Math.floor(reserve * .16)) + (level >= 3 ? 15 : 0)]];
  const add = (arm, n) => {
    const row = list.find(([key]) => key === arm);
    if (row) row[1] += n; else list.push([arm, n]);
  };
  add(CROWNS[side].arm, side === 0 ? 20 : 10);
  if (level >= 2) add("menatarms", 10);
  if (level >= 4) add("knights", 6);
  return list;
}

export function orders(w) {
  if (finished(w)) return [];
  if (w.active) return [w.active];
  const us = w.player, rivals = remaining(w);
  const missions = [];
  function add(kind, foe) {
    const defend = kind === "defend";
    const targets = lands(w, defend ? us : foe);
    const town = targets.find(c => c.name !== CROWNS[c.owner].name) || targets[0];
    const own = force(w, us), enemy = force(w, foe);
    if (town.level >= 5) (defend ? own : enemy).push(["levy", 24]);
    const title = { attack: "Take ", defend: "Defend ", raid: "Raid " }[kind] + town.name;
    const brief = {
      attack: "Break their army in the field to capture the city. Its stores and recruits join your kingdom.",
      defend: "Hold for six minutes. Keep the enemy from establishing a foothold behind your line or the city will fall.",
      raid: "Break their line or get 20 troops beyond their line for 20 seconds. Seize grain and weaken their next army.",
    }[kind];
    missions.push({ key: w.id + "-" + w.turn + "-" + kind + foe, title, kind, brief, foe,
      target: w.cities.indexOf(town), own, enemy, player: us, turn: w.turn });
  }
  // Every third turn the enemy counterattacks. Nothing resolves while the player is away.
  if (w.turn % 3 === 0) add("defend", rivals[(w.turn / 3 - 1) % rivals.length]);
  else {
    for (const foe of rivals) add("attack", foe);
    add("raid", rivals[(w.turn - 1) % rivals.length]);
  }
  return missions;
}

export function muster(w, key) {
  const mission = orders(w).find(m => m.key === key);
  if (!mission) throw Error("Those orders have expired. Return to the war council.");
  w.active = mission;
  return mission;
}

function losses(w, side, n) {
  const towns = lands(w, side);
  for (const c of towns) {
    const take = Math.min(c.levy, n);
    c.levy -= take; n -= take;
  }
}

export function resolve(w, key, winner, casualties) {
  const m = w.active;
  if (!m || m.key !== key || ![0, 1, -1].includes(winner)) return false;
  const city = w.cities[m.target], defend = m.kind === "defend";
  const won = winner === 0, lost = winner === 1;
  let news = city.name + " held.";
  losses(w, w.player, casualties[0]); losses(w, m.foe, casualties[1]);
  if (m.kind === "raid" && won) {
    const grain = Math.min(60, city.grain);
    city.grain -= grain; city.levy = Math.max(0, city.levy - 45);
    const home = lands(w, w.player)[0];
    home.grain = Math.min(130, home.grain + grain);
    home.levy = Math.min(capacity(home), home.levy + 20);
    news = "The raid seized " + grain + " grain and disrupted recruitment at " + city.name + ".";
  } else if ((defend && lost) || (m.kind === "attack" && won)) {
    city.owner = defend ? m.foe : w.player;
    city.levy = Math.floor(city.levy / 2);
    news = city.name + " now flies the colours of " + CROWNS[city.owner].name + ".";
  }
  w.log.unshift({ turn: w.turn, result: won ? "Victory" : lost ? "Defeat" : "Draw", title: m.title,
    news, dead: casualties[0] });
  w.log.length = Math.min(10, w.log.length);
  w.turn++; w.active = null;
  develop(w, 2);
  return true;
}
