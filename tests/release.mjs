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
import { found, orders, lands, grow, muster, resolve } from "../js/sim/kingdom.js";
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
import { fixture, roster, session } from "./kingdom-fixture.mjs";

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

test("six named kingdoms grow, defend, raid and capture towns while capitals stay protected",()=>{
  for (let i=0;i<6;i++) {
    const w=found(roster,100);
    const m=muster(w,i,orders(w,i)[0].key,"field-1");
    const snapshot=structuredClone(m);
    grow(w,36000000+100);
    assert.equal(lands(w,i).length,2);
    assert.ok(w.cities.every(c=>c.level>=2&&c.levy>40));
    assert.deepEqual(orders(w,i)[0],snapshot);
    assert.deepEqual(m.names,[roster[i].name,roster[m.foe].name]);
    assert.deepEqual(m.banners,[roster[i].banner,roster[m.foe].banner]);
    assert.ok(resolve(w,i,m.key,-1,[1,3]));
    assert.equal(resolve(w,i,m.key,0,[0,0]),false);
    const raid=muster(w,i,orders(w,i).find(x=>x.kind==="raid").key,"raid");
    const city=w.cities[raid.target],before=city.levy;
    resolve(w,i,raid.key,0,[1,2]);
    assert.ok(city.levy<before && city.owner===raid.foe);
    for (let n=0;n<20;n++) {
      const next=muster(w,i,orders(w,i)[0].key,"field-"+(n+2));
      assert.equal(next.kind==="defend",w.rulers[i].turn%3===0);
      assert.ok(resolve(w,i,next.key,next.kind==="defend"?1:0,[12,30]));
      for (const [j,r] of w.rulers.entries()) assert.ok(lands(w,j).some(c=>c.capital&&c===w.cities[j*2]),r.name);
    }
  }
});

test("a second battle at a captured town cannot overwrite its new owner",()=>{
  const w=found(roster,100);
  const a=muster(w,0,orders(w,0).find(m=>m.foe===2).key,"a");
  const b=muster(w,1,orders(w,1).find(m=>m.foe===2).key,"b");
  assert.equal(a.target,b.target);
  assert.ok(resolve(w,0,a.key,0,[2,2]));
  const cities=structuredClone(w.cities);
  assert.ok(resolve(w,1,b.key,0,[5,8]));
  assert.deepEqual(w.cities,cities);
  assert.equal(w.cities[b.target].owner,0);
  assert.equal(w.rulers[1].active,null);
});

test("only the authenticated original owner can see, start, resume or report their missions",async t=>{
  const f=await fixture();
  t.after(()=>f.close());
  async function api(i,action,body={},status=200) {
    const response=await fetch(f.origin+"/kingdoms/"+action,{method:"POST",
      headers:{"Content-Type":"application/json"},body:JSON.stringify({s:session(i),...body})});
    const data=await response.json();
    assert.equal(response.status,status,JSON.stringify(data).slice(0,100));
    assert.ok(!JSON.stringify(data).includes("internal-id-"));
    return data;
  }
  await api(8,"state",{},401);
  await api(1,"state",{player:0},400);
  await api(2,"reset",{},404);
  for(let i=0;i<6;i++) {
    const w=await api(i,"state");
    assert.equal(w.player,i);
    assert.deepEqual(w.crowns,roster.map(({name,banner})=>({name,banner})));
    assert.ok(w.missions.every(m=>m.player===i));
    assert.ok(w.cities.filter(c=>c.owner!==i).every(c=>!("levy" in c)));
  }
  const m=(await api(0,"state")).missions[0];
  await api(1,"muster",{key:m.key},409);
  const {key}=await api(0,"muster",{key:m.key});
  await api(1,"active",{key},409);
  await api(1,"muster",{key},409);
  assert.equal((await api(1,"state")).active,false);
  f.reopen();
  assert.equal((await api(0,"active",{key})).mission.key,key);
  const win={key,winner:0,losses:[12,4]};
  await api(1,"result",win,409);
  await api(0,"result",{...win,player:1},400);
  await api(0,"result",{...win,losses:[-1,30000]},400);
  await api(0,"result",win);
  f.reopen();
  await api(0,"result",win);
  const w=await api(0,"state"),other=await api(1,"state");
  assert.equal(w.turn,2);assert.equal(w.latest.dead,12);
  assert.equal(other.cities[m.target].owner,0);
  assert.equal(other.turn,1);assert.equal(other.latest,null);
  f.players[0].id="replacement";
  await api(0,"state",{},403);
});

test("Stane Ford, attacks, raids and defences deploy and reach a verdict through the battle engine", async () => {
  const objects=JSON.parse(await file("maps/vale/objects.json"));
  for (const kind of ["ford","attack","raid","defend"]) {
    const war=found(roster,0);
    if (kind==="defend") war.rulers[0].turn=3;
    const cfg=kind==="ford"?fordConfig(places):missionConfig(orders(war,0).find(m=>m.kind===kind), places);
    prepareField(map,cfg);
    const w=createWorld({map,terrain:TERRAIN,seed:1}), V=makeVision(map);
    w.fieldcraft=true;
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

import { trials, inspect, intercept, resolveTrial } from "../js/sim/trials.js";
import { makeMap } from "../js/sim/map.js";
import { addUnit, issueOrder } from "../js/sim/world.js";
import { eligible, settle, inCover } from "../js/sim/fieldcraft.js";
import { fire, flightTick, setFireMode } from "../js/sim/ballistics.js";
import { commandBattle } from "../js/sim/commander-ai.js";

test("six fieldcraft puzzles have eight unambiguous orders, including a skyline visible only when standing",()=>{
  const answers = [];
  for (const q of trials) for(const [i,s] of q.steps.entries()) {
    const solutions=q.posts.flatMap((p,j)=>s.moves.filter(m=>resolveTrial(q,i,p,m).ok).map(m=>"ABC"[j]+m));
    assert.equal(solutions.length,1,q.name);
    answers.push(solutions[0]);
  }
  assert.deepEqual(answers,["Bfire","Cambush","Aprone","Bambush","Cprone","Bfire","Bambush","Cfire"]);
  const view=inspect(trials[2],trials[2].posts[0]);
  assert.ok(view.seen && !view.low);
  const [,y]=intercept(trials[2],trials[2].posts[0],"prone");
  assert.ok(y>150 && y<200);
  assert.equal(intercept(trials[0],trials[0].posts[1],"fire"),null);
  assert.ok(intercept(trials[0],trials[0].posts[0],"fire"));
});

function exercise() {
  const res=257, map=makeMap({size:256,res,height:new Float32Array(res*res)});
  map.surfaceAt=(x,y)=>Math.hypot(x-120,y-128)<10?"wood":"grass";
  const w=createWorld({map,terrain:{wood:{concealment:{standing:0.72}},grass:{concealment:{standing:0}}},seed:1337,nav:true});
  w.fieldcraft=true;
  w.systems.push(combatSystem);
  return w;
}
const company=(w,team,arm,x,count=1)=>addUnit(w,{team,arm,x,y:128,count,facing:team?Math.PI:0});
test("a concealed company is lost to the general, automatic fire and aimed volleys until contact",()=>{
  const w=exercise(), spear=company(w,0,"spearmen",120,9), bows=company(w,1,"archers",198,6);
  assert.ok(inCover(w,spear)); assert.ok(settle(w,spear,"ambush"));
  const cmd={team:1,units:new Set([bows.id]),seen:new Map([[spear.id,{id:spear.id,live:spear}]])};
  commandBattle(w,cmd); assert.equal(cmd.seen.size,0);
  for(let i=0;i<35;i++)step(w);
  assert.equal(w.cs.stats.arrows,0);
  setFireMode(w,bows,"volley",{unit:spear.id});
  for(let i=0;i<40;i++)step(w);
  assert.equal(w.cs.stats.arrows,0);
  assert.equal(spear.stance,"ambush");
  company(w,1,"spearmen",140);
  step(w);
  assert.equal(spear.stance,null);
  assert.equal(spear.order.kind,"assault");
  assert.ok(spear.sprung);
});
test("a grove must cover most soldiers and mobile or mounted troops cannot vanish",()=>{
  const w=exercise(), spear=company(w,0,"spearmen",120,12);
  for (const i of spear.members.slice(0,6)) w.S.x[i]=149;
  assert.equal(settle(w,spear,"ambush"),false);
  for(const arm of ["knights","tank","mortar","villager"]) assert.equal(eligible(company(w,0,arm,200)),false);
  issueOrder(w,[spear.id],{kind:"ambush",x:146,y:128});
  step(w); assert.ok(!spear.stance);
  for(let i=0;i<300;i++)step(w);
  assert.ok(!spear.stance); assert.equal(spear.order.kind,"hold");
});
test("prone riflemen break a cached sight line, hold fire, rise on a new order, and never count as wounded",()=>{
  const w=exercise(), u=company(w,0,"riflemen",120,5), v=company(w,1,"riflemen",200,5);
  for(let y=0;y<=256;y++)w.map.height[y*257+140]=1.3;
  step(w); assert.equal(v.c.mtgt,u);
  issueOrder(w,[u.id],{kind:"prone",x:120,y:128,immediate:true});
  for(let i=0;i<4;i++)step(w);
  assert.equal(u.stance,"prone"); assert.equal(v.c.mtgt,null);
  const n=w.cs.stats.arrows;
  for(let i=0;i<45;i++) step(w);
  assert.equal(w.cs.stats.arrows,n);
  assert.ok(u.members.every(i=>w.S.posture[i]===0));
  issueOrder(w,[u.id],{kind:"hold",x:120,y:128,immediate:true}); step(w);
  assert.ok(!u.stance);
  for(let i=0;i<30;i++)step(w);
  assert.ok(w.cs.stats.arrows>n);
});
test("the first body on a shot's path intercepts it, unless the round clears prone infantry",()=>{
  for(const low of [false,true]){
    const w=exercise(), front=company(w,1,"spearmen",117), back=company(w,1,"spearmen",119);
    step(w);
    if(low)assert.ok(settle(w,front,"prone"));
    for(const u of [front,back]) { w.S.x[u.members[0]]=u.ax; w.S.y[u.members[0]]=128; }
    w.cs.flights.push({x0:10,y0:128,x:120,y:128,ux:1,uy:0,tI:0,key:"longbow",ang:0.36,by:-1,team:0,E:0,R:110});
    flightTick(w,w.cs);
    assert.equal(w.events.find(e=>e.kind==="arrow").hit,(low?back:front).members[0]);
  }
});
test("archers hold fire on the march, wait for the rear files, and spring a ranged ambush at 55 m",()=>{
  const w=exercise(), u=company(w,0,"archers",89,12);
  company(w,1,"spearmen",180,5);
  issueOrder(w,[u.id],{kind:"ambush",x:120,y:128,player:true});
  step(w);
  assert.ok(u.moving && !u.stance);
  for (let t=0;t<600 && !u.stance;t++) step(w);
  assert.equal(u.stance,"ambush");
  assert.equal(w.cs.stats.arrows,0);
  company(w,1,"spearmen",174,4);
  for (let t=0;t<10;t++) step(w);
  assert.ok(u.sprung && !u.stance);
  assert.ok(w.cs.stats.arrows>0);

  const v=company(w,0,"spearmen",120,8);
  for(const id of v.members) w.S.x[id]=109;
  issueOrder(w,[v.id],{immediate:true,kind:"ambush",x:120,y:128});
  step(w);
  assert.ok(!v.stance && v.coverWait>0);
  for (let i=0;i<40 && !v.stance;i++) step(w);
  assert.equal(v.stance,"ambush");
  issueOrder(w,[v.id],{immediate:true,kind:"move",x:97,y:128});
  step(w);
  assert.ok(!v.stance && v.moving);
});

test("flat rifle fire beyond aimed range clears a low target more often",()=>{
  const shots=low=>{
    const w=exercise(), a=company(w,0,"riflemen",60), b=company(w,1,"spearmen",150);
    a.holdFire=true;
    if (low) assert.ok(settle(w,b,"prone"));
    step(w);
    const shooter=a.members[0], target=b.members[0];
    // Generate identical shots for each posture. Disable injury so the target stays in place.
    for (let i=0;i<1000;i++) {
      w.S.ammo[shooter]=1;
      assert.ok(fire(w,w.cs,shooter,"rifle",w.S.x[target],w.S.y[target],0,0,target));
    }
    for (const f of w.cs.flights) { f.tI=0; f.E=0; }
    flightTick(w,w.cs);
    return w.events.filter(e=>e.kind==="arrow" && e.hit===target).length;
  };
  const up=shots(false), down=shots(true);
  assert.ok(down>0 && down<up/2, `standing ${up}, prone ${down}`);
});
