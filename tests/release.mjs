// Run on the checked-out Pages release with node --test tests/release.mjs (Node 24).
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { customField, customConfig, defaultHost, randomBattle, fitSite } from "../js/ui/battle-setup.js";
import { BUDGETS, HOST_MAX, costOf, menOf, composeHost, zonesOf, zonePoint, surveyField } from "../js/sim/battlefield.js";
import { DISPOSITIONS } from "../js/sim/legend.js";
import { rosterOf } from "../js/sim/eras.js";
import { wireMapSelect } from "../js/ui/map-pick.js";
import { loadMap } from "../js/sim/map.js";
import { found, orders, lands, finished, grow, muster, resolve } from "../js/sim/kingdom.js";
import { fordConfig, prepareLesson, missionConfig } from "../js/ui/mission-battle.js";
import { prepareField, setupBattle } from "../js/sim/battle.js";
import { makePlaces } from "../js/ui/places.js";
import { lordToZone } from "../js/sim/avatar.js";
import { createWorld, step } from "../js/sim/world.js";
import { TERRAIN } from "../js/sim/terrain-types.js";
import { combatSystem } from "../js/sim/combat.js";
import { legendSystem } from "../js/sim/legend.js";
import { makeVision, updateVision } from "../js/sim/vision.js";
import { makeObstacles, loadVegetation, obstacleSystem } from "../js/sim/obstacles.js";
import { featuresFromMapData } from "../js/sim/features.js";
import { reportMission } from "../js/ui/kingdom.js";

const file = path => readFile(new URL("../" + path, import.meta.url));
async function fetcher(path) {
  try {
    const b = await file(path);
    return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) };
  } catch { return { ok: false }; }
}
const map = await loadMap("maps/vale", fetcher, { farmland:true });
const places = makePlaces(map, JSON.parse(await file("maps/vale/settlements.json")));
const names = ["Ashby", "Rookham"];
const eras = ["vale","march","ardennes"];

test("menu selectors, download link and active war routes", async () => {
  const html = String(await file("play.html"));
  for (const [, id] of html.matchAll(/\$\("([\w-]+)"\)/g)) assert.ok(html.includes('id="'+id+'"'), id);
  assert.ok(!html.includes("The Realm"));
  assert.match(String(await file("get/index.html")), /href="\.\.\/play.html"/);
  for (const [era, mode] of [["march","battle"],["march","siege"],["ardennes","battle"]]) {
    globalThis.location = { search: "?banner=4&era="+era+"&mode="+mode, pathname:"/HIGHGROUND/" };
    wireMapSelect({ querySelector: () => ({ value:"grimetdale", addEventListener: (_, fn) => fn() }) });
    const q = new URL(location.href, "https://example.org").searchParams;
    assert.deepEqual(Object.fromEntries(q), {banner:"4",era,mode,map:"grimetdale"});
  }
  delete globalThis.location;
});

test("63,000 generated armies fit both limits without a budget tolerance", () => {
  for (const era of eras) for (const b of BUDGETS) for (const t of Object.keys(DISPOSITIONS)) {
    for (let i = 0; i < 1000; i++) {
      let seed = (i + 0.5) * 1000;
      const army = composeHost(b.pence,t,() => (seed = (seed * 9301 + 49297) % 233280) / 233280,era);
      assert.ok(menOf(army) > 0 && menOf(army) <= HOST_MAX && costOf(army) <= b.pence);
      assert.ok(army.every(([arm]) => rosterOf(era).includes(arm)));
    }
  }
});

test("roster edits, default and random armies use their own field and war", () => {
  const site = { x:800,y:1600 }, axis = Math.PI/2;
  assert.equal(customField([["smgsquad",20],["fieldgun",0]], [["smgsquad",15]]).sep,520);
  assert.equal(customField([["smgsquad",20]], [["fieldgun",2]]).sep,1600);
  for (const [i,era] of eras.entries()) {
    const host = defaultHost(era), field = customField(host,host);
    assert.equal(field.sep,[520,640,1600][i]);
    const cfg = customConfig({era,site,axis,host,foe:host,names,places});
    assert.deepEqual(cfg.field,field);
    if (era === "ardennes") assert.deepEqual(surveyField(map,site,axis,field).rise.map(x => +x.toFixed(1)), [6.9,-21.1]);
    for (let k=0;k<10;k++) {
      const r = randomBattle(map,{names,places,era});
      assert.equal(r.era,era);
      assert.ok(r.sides.every(d => d.companies.length && d.companies.every(c => rosterOf(era).includes(c.arm))));
      for (const p of [r.site,fitSite(map,{x:0,y:4000},r.axis,r.field)]) {
        for (const z of zonesOf(p,r.axis,r.field)) for (const a of [-1,1]) for (const b of [-1,1]) {
          const c=zonePoint(z,a*z.d/2,b*z.w/2);
          assert.ok(Math.min(c.x,c.y,4000-c.x,4000-c.y)>59.999);
        }
      }
    }
  }
});

test("one bad tile recovers without a hole and no usable source fails closed", async () => {
  let failures=0;
  const broken = p => p.endsWith("16_16.gz") ? (failures++, {ok:false}) : fetcher(p);
  const other = await loadMap("maps/vale", broken, { farmland:true });
  assert.equal(failures,2);
  assert.equal(other.h(2250,2250),map.h(2250,2250));
  assert.deepEqual(other.vegetation.instances, map.vegetation.instances);
  await assert.rejects(loadMap("maps/vale", p => p.endsWith("height.f32") ? {ok:false} : broken(p)), /height/);
});

test("cities work offline, battles alone move borders, losses, draws and victories persist once", () => {
  for (let i=0;i<3;i++) for (const win of [true,false]) {
    const w=found(i,100,"test");
    const m=muster(w,orders(w)[0].key), original=JSON.stringify(m);
    grow(w,36000000+100);
    assert.equal(lands(w,i).length,2);
    assert.ok(w.cities.every(c => c.level>=2 && c.levy>40));
    assert.equal(JSON.stringify(orders(w)[0]),original);
    assert.ok(resolve(w,m.key,-1,[1,3]));
    assert.equal(lands(w,i).length,2);
    assert.equal(resolve(w,m.key,0,[0,0]),false);
    while (!finished(w) && w.turn<15) {
      const next=muster(w,orders(w)[0].key);
      assert.equal(next.kind==="defend",w.turn%3===0);
      assert.ok(resolve(w,next.key,win?0:1,[12,30]));
    }
    assert.ok(finished(w)); assert.equal(lands(w,i).length,win?6:0);
    assert.deepEqual(orders(w),[]);
  }
  const w=found(0,1,"other");
  const raid=muster(w,orders(w).find(m=>m.kind==="raid").key);
  const target=w.cities[raid.target], before=target.levy;
  resolve(w,raid.key,0,[1,2]); assert.ok(target.levy<before && target.owner===raid.foe);
  const order=muster(w,orders(w)[0].key);
  let stored=JSON.stringify(w);
  globalThis.localStorage={getItem:()=>stored,setItem:(_,v)=>stored=v};
  const rec={outcome:{winner:0},cas:[{dead:10,captured:2},{dead:4,captured:0}]};
  assert.ok(reportMission(order,rec)); assert.equal(reportMission(order,rec),false);
  assert.equal(JSON.parse(stored).log[0].dead,12);
  delete globalThis.localStorage;
});

test("Stane Ford, attacks, raids and defences deploy and reach a verdict through the battle engine", async () => {
  const objects=JSON.parse(await file("maps/vale/objects.json"));
  for (const kind of ["ford","attack","raid","defend"]) {
    const war=found(0,0,"test");
    if (kind==="defend") war.turn=3;
    const cfg=kind==="ford"?fordConfig(places):missionConfig(orders(war).find(m=>m.kind===kind), places);
    prepareField(map,cfg);
    const w=createWorld({map,terrain:TERRAIN,seed:1}), V=makeVision(map);
    V.every=10;
    w.obstacles=makeObstacles(); loadVegetation(w.obstacles,map.vegetation);
    w.features=featuresFromMapData(objects,map.vegetation);
    w.systems.push(combatSystem,legendSystem,w=>updateVision(w,V,map.canopy),obstacleSystem);
    const B=setupBattle(w,cfg,{PLAYER:0,V,places});
    const u=lordToZone(w,0,B.zones[0]);
    if (u) B.units[0].push(u);
    B.rec.enrol(); B.rec.enrol();
    assert.equal(B.rec.start[0],B.units[0].reduce((n,u)=>n+u.members.length,0));
    if (cfg.tutorial) {
      const guide=prepareLesson(w,B);
      assert.equal(guide.visible(),false); guide.move(); assert.equal(guide.visible(),true);
    }
    B.advance();
    for(let k=0;k<28000 && !B.rec.outcome;k++) step(w);
    assert.ok(B.rec.outcome,kind);
    if (cfg.tutorial) assert.equal(B.rec.outcome.winner,0);
  }
});

test("Ranked waits for confirmation and retries the same result only once per click", async t => {
  const { registerHooks } = await import("node:module");
  const hook = registerHooks({ resolve(spec, ctx, next) {
    return spec === "three"
      ? { shortCircuit: true, url: new URL("../vendor/three/build/three.module.js", import.meta.url).href }
      : next(spec, ctx);
  } });
  const { reportResult } = await import("../js/ui/ranked.js").finally(() => hook.deregister());
  const calls = [], retry = {}, camp = {};
  const box = { querySelector(selector) {
    return selector === "[data-retry]" ? (this.innerHTML.includes("data-retry") ? retry : null) : camp;
  } };
  const saved = globalThis.fetch;
  t.after(() => { globalThis.fetch = saved; delete globalThis.document; });
  globalThis.document = { createElement: () => box, body: { appendChild() {} } };
  globalThis.fetch = async (path, opts) => {
    calls.push([path, JSON.parse(opts.body)]);
    if (calls.length === 1) throw new Error("offline");
    return { json: async () => ({ok:true,me:{rating:10,spoils:3},delta:2,spoils:1}) };
  };
  const cfg = { ranked: { id:"match-4" } };
  await Promise.all([reportResult(cfg,0,0,null),reportResult(cfg,0,0,null)]);
  assert.equal(calls.length,1);
  assert.equal(cfg.ranked.sent,false);
  assert.match(box.innerHTML,/Retry result/);
  await retry.onclick();
  assert.deepEqual(calls[1],calls[0]);
  assert.equal(calls[1][1].id,"match-4");
  assert.equal(cfg.ranked.sent,true);
  assert.doesNotMatch(box.innerHTML,/Retry result/);
  await reportResult(cfg,0,0,null);
  assert.equal(calls.length,2);
});
