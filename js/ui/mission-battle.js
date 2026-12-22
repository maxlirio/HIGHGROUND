import { CROWNS } from "../sim/kingdom.js";
import { customConfig } from "./battle-setup.js";
import { deployMove } from "../sim/battlefield.js";

// Place each city's battle on its approaches. The defence faces out from the city.
const fields = [
  [1140, 915, 0.5], [2098, 778, -1.2], [3120, 3070, -2.3],
  [2650, 2470, 2.5], [835, 3380, -1.0], [1880, 2700, 0.2],
];
export function missionConfig(m, places) {
  const [x,y,heading] = fields[m.target], defence = m.kind === "defend", raid = m.kind === "raid";
  const cfg = customConfig({ site: { x,y }, axis: heading + (defence ? 0 : Math.PI),
    names: [CROWNS[m.player].name, CROWNS[m.foe].name], places, host: m.own, foe: m.enemy,
    temper: defence ? "aggressive" : raid ? "defensive" : "inspiring", tod: raid ? "dawn" : "noon" });
  cfg.name = m.title;
  cfg.brief = m.kind === "defend" ? "Hold for six minutes. Do not let 20 enemy troops hold your line for 20 seconds."
    : m.kind === "raid" ? "Eight minutes to break the enemy or hold 20 troops beyond their line for 20 seconds." : m.brief;
  cfg.field = { ...cfg.field, sep: 330, zoneWidth: 430, zoneDepth: 140 };
  if (defence) {
    cfg.sides[1].plan = "attack";
    cfg.objectives = {
      timeLimit: { secs: 360, side: 0, why: "the relief force arrived with the city still held" },
      bridgehead: { side: 1, beyond: 145, men: 20, secs: 20 }
    };
  }
  if (raid) cfg.objectives = {
    timeLimit: { secs: 480, side: 1, why: "the wagons escaped" },
    bridgehead: { side: 0, beyond: 155, men: 20, secs: 20 }
  };
  return cfg;
}

export function fordConfig(places) {
  const cfg = customConfig({ site: { x: 3050, y: 1360 }, axis: Math.PI / 4,
    host: [["spearmen",36],["archers",24]], foe: [["spearmen",64]],
    names: ["Ashby","Rookham"], places, temper: "aggressive" });
  cfg.name = "Hold the Ford";
  cfg.tutorial = true;
  cfg.field = { ...cfg.field, sep: 196, zoneWidth: 200, zoneDepth: 120 };
  cfg.sides[1].plan = "attack";
  cfg.objectives = {
    timeLimit: { secs: 180, side: 0, why: "Stane Ford held until relief arrived" },
    bridgehead: { side: 1, beyond: 60, men: 12, secs: 15 }
  };
  return cfg;
}

// Both moves use the same deployment operations as a player dragging a company.
export function prepareLesson(w, B) {
  const bows = B.units[0].find(u => u.arm === "archers");
  const line = B.units[0].find(u => u.arm === "spearmen");
  function place(u, d, lateral) {
    const p = B.field.at(d, lateral);
    deployMove(w, B.zones[0], u, p.x, p.y, B.zones[0].face);
  }
  place(line, -48, 0);
  place(bows, -135, -60);
  const { x, y } = B.cfg.site;
  return {
    bows,
    visible: () => w.map.los(bows.ax, bows.ay, 1.7, x, y, 1.7, w.map.canopy),
    move: () => place(bows, -90, -10)
  };
}
