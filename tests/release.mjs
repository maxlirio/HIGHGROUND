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
import { offer, found, orders, lands, grow, muster, resolve, manage, recruit, upgradeWorld, output, settlement, SHIFT } from "../js/sim/kingdom.js";
import { canMarch, ROADS, approach, FREE, supplyRoutes, BONUS } from "../js/sim/frontier.js";
import { project,preview } from "../js/sim/city.js";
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
import { districtPlan, townSiege, buildDistricts, siegeReport } from "../js/sim/stronghold.js";
import { makeTown } from "../js/sim/economy.js";
import * as castleApi from "../js/sim/castle.js";
import { ensureSiege,siegeSystem } from "../js/sim/siege.js";
import { setupSiegeRun } from "../js/ui/siege-run.js";
import { startAssault, end as endSiege, startWork, passDays, occupation } from "../js/sim/siege-war.js";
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
    assert.ok(w.cities.every(c=>c.build.hall>=1&&c.levy>40));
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
      if(n%5===0) {
        const stamp=w.clock;
        assert.equal(recruit(w,i,{city:i*2,item:"spearmen"},stamp),null);
        grow(w,stamp+SHIFT);
      }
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
  const b=muster(w,4,orders(w,4).find(m=>m.target===5).key,"b");
  assert.equal(a.target,b.target);
  assert.ok(resolve(w,0,a.key,0,[2,2]));
  const cities=structuredClone(w.cities);
  assert.ok(resolve(w,4,b.key,0,[5,8]));
  assert.deepEqual(w.cities,cities);
  assert.equal(w.cities[b.target].owner,0);
  assert.equal(w.rulers[4].active,null);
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
    const w=await api(i,"battles");
    assert.equal(w.player,i);
    assert.deepEqual(w.crowns,roster.map(({name,banner})=>({name,banner})));
    assert.ok(w.missions.every(m=>m.player===i));
    assert.ok(w.cities.filter(c=>c.owner!==i).every(c=>!("levy" in c)));
  }
  assert.equal((await api(0,"state")).missions,undefined);
  await api(0,"manage",{city:0,item:"spearmen",sequence:0},400);
  await api(0,"recruit",{city:0,item:"bastion",sequence:0},400);
  await api(0,"muster",{key:"0-1-attack-1-3-0",troops:{spearmen:60}},409);
  await api(0,"muster",{key:"0-1-raid-1-2-0",troops:{spearmen:60}},409);
  const m=(await api(0,"battles")).missions[0];
  await api(1,"muster",{key:m.key},409);
  const {key}=await api(0,"muster",{key:m.key,troops:{spearmen:60}});
  await api(1,"active",{key},409);
  await api(1,"muster",{key},409);
  assert.equal((await api(1,"state")).active,false);
  f.reopen();
  assert.equal((await api(0,"active",{key})).mission.key,key);
  const win={key,winner:0,how:"taken",losses:[12,4]};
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

test("Stane Ford and raids deploy and reach a verdict through the battle engine", async () => {
  const objects=JSON.parse(await file("maps/vale/objects.json"));
  for (const kind of ["ford","raid"]) {
    const war=found(roster,0);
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
import { buildMasonry } from "../js/sim/masonry.js";
import { castleFlight, fire, flightTick, setFireMode } from "../js/sim/ballistics.js";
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

test("physical districts use the same gates, towers and castle for defence and attack",async()=>{
  const war=found(roster,0);
  const town=war.cities[5];
  Object.assign(town.build,{walls:2,hall:3,bows:2,barracks:3,gate:2,workshop:2,mill:2,stores:2,market:2});
  war.rulers[0].machines={ram:2,trebuchet:2,siege_tower:1,mangonel:0};
  war.rulers[2].turn=3;
  const m=muster(war,0,orders(war,0)[0].key,"field",{troops:{spearmen:76,archers:30},engines:{ram:1,trebuchet:1}});
  const d=muster(war,2,orders(war,2)[0].key,"hold");
  const visit={...d,kind:"visit",own:[],enemy:[],train:{}};
  assert.throws(()=>townSiege(visit),/battle order/);
  const sites=[];
  for(const next of [m,d]){
    const w=createWorld({map,terrain:TERRAIN,seed:1234});
    w.obstacles=makeObstacles(); loadVegetation(w.obstacles,map.vegetation);
    w.features=featuresFromMapData(JSON.parse(await file("maps/vale/objects.json")),map.vegetation);
    ensureSiege(w);
    w.systems.push(combatSystem,legendSystem,obstacleSystem,siegeSystem);
    makeTown(w,0,820,800,[],{prebuilt:false}); makeTown(w,1,3300,3250,[],{prebuilt:false});
    const cfg=townSiege(next),G=setupSiegeRun(w,cfg,{PLAYER:0,places,castleApi});
    buildDistricts(w,G,next);
    assert.equal(cfg.castle,"concentric");assert.ok(G.castle.real);
    assert.ok(G.castle.sections.length>10);
    assert.ok(G.castle.gates[0].reinforcement>1);
    assert.equal(G.districts.filter(b=>b.kind==="watchtower").length,4);
    assert.ok(G.districts.some(b=>b.kind==="siege_workshop"));
    assert.ok(G.districts.every(b=>b.team===G.def&&b.progress===1&&!map.water(b.x,b.y)));
    sites.push(G.districts.map(b=>[b.kind,b.x,b.y]));

    if(next===m){
      assert.deepEqual(G.train.map(e=>e.kind).sort(),["ram","trebuchet"]);
      assert.equal(startWork(w,G,"ram"),null);
      assert.equal(G.expedition.length,106);
    }
    for(let tick=0;tick<20;tick++)step(w);
    passDays(w,G,2);
    if(next===m){
      const inside=G.expedition.slice(0,12).map(([id])=>id);
      for(const u of G.units[G.def])for(const id of u.members)w.S.x[id]=G.castle.x+200;
      for(const id of inside){w.S.x[id]=G.castle.x;w.S.y[id]=G.castle.y;}
      assert.equal(occupation(w,G).attackers,12);
      w.time+=5;
      assert.equal(occupation(w,G).elapsed,5);
      for(const id of inside.slice(0,5))w.S.x[id]+=200;
      assert.equal(occupation(w,G).elapsed,0);
      for(const id of inside)w.S.x[id]=G.castle.x;
      occupation(w,G);w.time+=11;
      G.train[0].state="burnt";
      w.tick=10;step(w);step(w);
      assert.equal(G.outcome?.how,"taken");assert.match(G.outcome.why,/courtyard/);
      assert.deepEqual(siegeReport(w,G).lostEngines,{trebuchet:1});
    }
  }
  assert.deepEqual(sites[0],sites[1]);
});

test("original orders, city ownership and economy survive upgrading a save exactly once",()=>{
  const active={key:"old-field",kind:"attack",turn:4,target:1,foe:4,revision:1,
    own:[["spearmen",100]],enemy:[["archers",12]],title:"Take Westford"};
  const w={version:2,clock:100,rulers:roster.map((p,i)=>({...p,log:[],active:i?null:active,turn:4})),
    cities:found(roster,0).cities.slice(0,12).map(c=>({...c,level:5,grain:60}))};
  w.cities[1].revision=1;w.cities[1].owner=4;
  upgradeWorld(w,200);
  assert.equal(w.cities[1].owner,4);
  assert.equal(w.cities[1].build.walls,1);
  assert.equal(w.rulers[0].active,active);
  const army=structuredClone(w.rulers[0].army);
  assert.ok(resolve(w,0,active.key,0,[4,2]));
  assert.deepEqual(w.rulers[0].army,army);
  assert.equal(w.cities[1].owner,0);
  const copy=structuredClone(w);
  assert.deepEqual(upgradeWorld(w,400),copy);
});

test("training and equipment use the owner's resources, real time and town queue",()=>{
  const w=found(roster,0), me=w.rulers[0], home=w.cities[0], frontier=w.cities[1];
  const order=(item,city=0)=>recruit(w,0,{item,city},0);
  assert.ok(order("mill",2)); assert.ok(order("trebuchet"));assert.ok(order("knights"));
  assert.equal(manage(w,0,{item:"timber",city:1}),null);
  assert.equal(home.focus,"mixed");
  assert.equal(output(frontier).timber,39);
  assert.ok(order("workshop"));home.build.workshop=2;
  assert.equal(order("trebuchet"),null);
  assert.equal(order("spearmen"),null);
  assert.equal(me.stock.gold,330);assert.equal(me.stock.timber,260);
  assert.ok(order("hall"));
  assert.ok(order("walls",1));
  assert.equal(me.machines.trebuchet,0);
  grow(w,71999);assert.equal(me.machines.trebuchet,0);
  grow(w,72000);assert.equal(me.machines.trebuchet,1);
  assert.equal(me.army.spearmen,128);
  grow(w,92000);assert.equal(me.army.spearmen,160);
  grow(w,SHIFT);assert.equal(me.machines.trebuchet,1);
  assert.equal(home.queue.length,0);
});
test("expedition accounting rejects invalid units, reserves the chosen force and returns the survivors",async t=>{
  const f=await fixture();t.after(()=>f.close());
  const api=async(action,body={},status=200,i=0)=>{
    const res=await fetch(f.origin+"/kingdoms/"+action,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({s:session(i),...body})});
    assert.equal(res.status,status);return res.json();
  };
  const w=await api("battles");
  const order={city:0,item:"sentries",sequence:w.sequence};
  await api("manage",order,400,1);
  const after=await api("manage",order);
  assert.deepEqual(after.stock,w.stock);
  await api("manage",order,409);
  assert.equal((await api("state",{},200,1)).cities[0].queue,undefined);
  const k=w.missions[0].key;
  for(const troops of [{spearmen:-2},{archers:40.2},{spearmen:129},{knights:1},{archers:19},{spearmen:22,mage:3}])
    await api("muster",{key:k,troops},409);
  const send={key:k,troops:{spearmen:50,archers:20}};
  await api("muster",{...send,engines:{trebuchet:1}},409);
  const {key}=await api("muster",send);
  await api("muster",send,409);
  await api("cancelLegacy",{key},409);
  f.reopen();
  assert.equal((await api("state")).army.spearmen,78);
  const report={key,winner:0,losses:[6,7],fallen:{spearmen:1,archers:5}};
  await api("result",report,400);
  await api("result",{...report,how:"abandoned"},400);
  await api("result",{...report,how:"taken",fallen:{archers:25}},400);
  await api("result",{...report,how:"taken",lostEngines:{ram:1}},400);
  await api("result",{...report,how:"taken"});
  await api("result",{...report,how:"taken"});
  const end=await api("state");
  assert.equal(end.army.archers,51);assert.equal(end.army.spearmen,127);
  assert.equal(end.cities[5].owner,0);
});

test("a captured town refunds pending orders and a competing expedition gets its reserves back",()=>{
  const w=found(roster,0), gold=w.rulers[2].stock.gold;
  assert.equal(recruit(w,2,{city:5,item:"spearmen"},0),null);
  const a=muster(w,0,orders(w,0)[0].key,"a");
  const b=muster(w,4,orders(w,4).find(m=>m.target===5).key,"b");
  resolve(w,0,a.key,0,[11,5]);
  assert.equal(w.rulers[2].stock.gold,gold);
  assert.equal(w.cities[5].queue.length,0);
  assert.ok(manage(w,2,{city:5,item:"farms"},1));
  resolve(w,4,b.key,0,[30,0]);
  assert.equal(w.rulers[4].army.spearmen,128);
});

test("a pre-animation save can spawn a villager and track new shots",async()=>{
  const {releaseTimes}=await import("../js/sim/soldiers.js");
  const w=createWorld({map,terrain:TERRAIN,seed:1234});
  delete w.S.lastRelease;
  makeTown(w,0,820,800,[],{prebuilt:false});
  assert.ok(w.S.n>0);assert.equal(w.S.lastRelease.length,w.S.cap);
  assert.equal(w.S.lastRelease[0],-100);
  releaseTimes(w.S)[0]=8;
  assert.equal(releaseTimes(w.S)[0],8);
});

test("only direct roads permit attacks, raids and defensive orders, even with a stale map",()=>{
  const w=found(roster,0);
  for(const [a,b] of ROADS)assert.ok(w.cities[a]&&w.cities[b]);
  for(let p=0;p<6;p++) {
    w.rulers[p].turn=3;
    for(const m of orders(w,p)) {
      assert.ok(ROADS.some(([a,b])=>[a,b].includes(m.from)&&[a,b].includes(m.target)));
      assert.equal(w.cities[m.from].owner,m.kind==="defend"?m.foe:p);
    }
  }
  w.rulers[0].turn=1;
  assert.deepEqual(orders(w,0).filter(m=>m.kind==="raid").map(m=>m.target),[5,9,10]);
  assert.equal(approach(w,0,9),1);assert.ok(!canMarch(w,0,3));
  assert.equal(muster(w,0,"0-1-attack-1-3-0","bad"),null);
  const old=orders(w,0)[0];
  w.cities[1].owner=2;
  assert.equal(muster(w,0,old.key,"old"),null);
  assert.deepEqual(orders(w,0).map(m=>m.target),[1,24,27,1]);
  w.cities[1].owner=0;
  const k=muster(w,0,old.key,"capture");
  resolve(w,0,k.key,0,[0,0]);
  assert.ok(canMarch(w,0,4)&&canMarch(w,0,8));
  assert.ok(!orders(w,0).some(m=>m.kind==="attack"&&m.target===4));
  const r=w.rulers[0], before=structuredClone(r);
  muster(w,0,orders(w,0).find(m=>m.target===4).key,"return");
  w.cities[5].owner=2;grow(w,1);grow(w,2);
  assert.deepEqual(r.army,before.army);assert.deepEqual(r.stock,before.stock);assert.equal(r.active,null);
});
test("autonomous towns pursue their paths offline without spending army reserves",()=>{
  const w=found(roster,0),c=w.cities[1],r=w.rulers[0];
  const act=item=>manage(w,0,{city:1,item});
  assert.ok(act("hall"));assert.ok(act("ram"));assert.ok(act("attack"));
  assert.equal(act("crafts"),null);assert.equal(project(c).id,"workshop");
  grow(w,SHIFT);
  assert.equal(project(c).done,1);
  assert.equal(act("bastion"),null);
  assert.equal(act("invest"),null);
  assert.equal(preview(c)[0].id,"walls");
  grow(w,SHIFT*3);
  assert.equal(c.build.walls,1);assert.equal(project(c).id,"workshop");
  assert.equal(project(c).done,1);
  const mirror=structuredClone(w);
  grow(w,SHIFT*250);
  for(let i=4;i<=250;i++)grow(mirror,SHIFT*i);
  assert.deepEqual(mirror,w);
  assert.equal(c.build.workshop,2);assert.equal(c.build.barracks,3);
  assert.equal(c.build.walls,2);assert.equal(c.build.bows,2);assert.equal(c.build.hall,3);
  assert.equal(project(c),null);assert.ok(r.stock.gold>=520);
  assert.equal(act("guilds"),null);assert.equal(project(c).id,"market");
});

test("36 distinct sites, six protected capitals and a route to every industry",()=>{
  const w=found(roster,0);
  assert.equal(w.cities.length,36);
  assert.equal(new Set(w.cities.map(c=>c.name)).size,36);
  assert.equal(lands(w,FREE).length,24);
  const sites=new Set();
  for(const [target,town] of w.cities.entries()){
    const {site}=townSiege({site:settlement(town),target,kind:"attack",own:[]});
    assert.ok(map.water(site.x,site.y)<.04,town.name);
    sites.add(site.x+","+site.y);
  }
  assert.equal(sites.size,36);
  for(let p=0;p<6;p++){
    for(const k of Object.keys(BONUS)){
      const routes=supplyRoutes(w,p,k);
      assert.ok(routes.length,k);
      if(k==="iron"||k==="horses")assert.equal(routes[0].length,2);
      let previous=0;
      for(const path of routes){
        assert.ok(previous<=path.length);
        previous=path.length;
        assert.equal(w.cities[path[0]].owner,p);
        assert.equal(w.cities[path.at(-1)].resource,k);
        assert.ok(orders(w,p).some(m=>m.kind==="attack"&&m.target===path[1]));
        for(const [i,dest] of path.entries())if(i){
          assert.ok(!w.cities[dest].capital);
          assert.ok(ROADS.some(e=>e.includes(path[i-1])&&e.includes(dest)));
        }
      }
    }
    assert.ok(orders(w,p).every(m=>m.foe!==FREE||m.kind==="attack"));
  }
});

test("capturing a pasture and a mine supplies a real, paid order for knights",()=>{
  const w=found(roster,0), r=w.rulers[0];
  const knights=()=>recruit(w,0,{city:0,item:"knights"},w.clock);
  w.cities[0].build.barracks=3;
  r.stock.iron=0;
  assert.match(knights(),/6 iron, 8 horses/);
  grow(w,SHIFT*5);
  assert.equal(r.stock.iron+r.stock.horses,0);
  for(const k of ["horses","iron"]){
    const [,target]=supplyRoutes(w,0,k)[0];
    assert.ok(manage(w,0,{city:target,item:"guilds"}));
    const attack=orders(w,0).find(m=>m.target===target);
    assert.equal(attack.foe,FREE);
    const op=muster(w,0,attack.key,k,{troops:{spearmen:40}});
    assert.equal(op.site.resource,k);
    assert.ok(resolve(w,0,k,0,[0,4]));
    assert.equal(r.stock[k],BONUS[k]);
    assert.equal(w.cities[target].owner,0);
    assert.equal(manage(w,0,{city:target,item:"gold"}),null);
    assert.equal(output(w.cities[target])[k],BONUS[k]);
  }
  assert.match(knights(),/4 horses/);
  grow(w,w.clock+SHIFT);
  assert.equal(knights(),null);
  assert.equal(r.stock.horses,0);
  assert.equal(r.stock.iron,6);
  grow(w,w.clock+60000);
  assert.equal(r.army.knights,8);
});

test("version 3 migration preserves reservations and refunds old three-resource queues",()=>{
  const w=found(roster,0);
  const pending=muster(w,0,orders(w,0)[0].key,"old");
  assert.equal(recruit(w,2,{city:5,item:"spearmen"},0),null);
  w.version=3; w.cities.length=12;
  for(const stock of [...w.rulers.map(r=>r.stock),w.cities[5].queue[0].cost]){
    delete stock.iron;delete stock.horses;
  }
  for(const c of w.cities)delete c.resource;
  const saved=structuredClone(w);
  upgradeWorld(w,2000);
  assert.equal(w.version,4);
  assert.deepEqual(w.rulers[0].active,saved.rulers[0].active);
  assert.equal(w.cities.length,36);
  assert.equal(w.clock,saved.clock);
  assert.ok(resolve(w,0,pending.key,0,[0,1]));
  assert.deepEqual(w.rulers[2].stock,{gold:520,grain:300,timber:390,iron:8,horses:0});
  const copy=structuredClone(w);
  upgradeWorld(w,3000);
  assert.deepEqual(w,copy);
});

test("escalade crosses a dry cut in separate files and lifts each ladder at the wall",async()=>{
  const town=found(roster,0).cities[5],site=settlement(town);
  const next={kind:"attack",target:5,site,own:[["spearmen",80]],enemy:site.guards,train:{},names:["A","B"]};
  const w=createWorld({map,terrain:TERRAIN,seed:1234});
  w.obstacles=makeObstacles();loadVegetation(w.obstacles,map.vegetation);
  w.features=featuresFromMapData(JSON.parse(await file("maps/vale/objects.json")),map.vegetation);
  ensureSiege(w); w.systems.push(combatSystem,legendSystem,obstacleSystem,siegeSystem);
  makeTown(w,0,820,800,[],{prebuilt:false});makeTown(w,1,3300,3250,[],{prebuilt:false});
  const cfg=townSiege(next),G=setupSiegeRun(w,cfg,{PLAYER:0,places,castleApi});
  buildDistricts(w,G,next);
  for(let n=0;n<3;n++)step(w);
  const units=G.units[G.att].filter(u=>u.arm==="spearmen");
  assert.equal(startAssault(w,G,"escalade",units),null);
  let raised=false,crossed=false,climbing=false;
  for(let k=0;k<1400&&!G.outcome;k++){
    step(w);
    const seen=[];
    for(const u of units)for(const l of u.esc?.lads||[]) {
      for(const other of seen)assert.ok(Math.hypot(l.x-other.x,l.y-other.y)>=2.99);
      seen.push(l);
      if(l.lift!=null&&!l.up) {
        const i=l.file[0];
        assert.ok(Math.hypot(w.S.x[i]-l.fx,w.S.y[i]-l.fy)<1.3);
        raised=true;
      }
      if(l.climber>=0&&w.siege.climbH?.get(l.climber)>2)climbing=true;
    }
    if(units.some(u=>u.members.some(i=>map.carved(w.S.x[i],w.S.y[i])>1)))crossed=true;
    if(w.siege.stats.climbed>10&&units.every(u=>u.esc?.inside.size))break;
  }
  assert.ok(crossed&&raised&&climbing);
  assert.ok(w.siege.stats.climbed>10);
  for(const u of units)assert.ok(u.members.some(i=>w.levelH(i)>6));
});

test("a bow clears the parapet, a bolt strikes it, and a breach passes the bolt",()=>{
  const w=castleApi.castlePreview("hill"),C=w.castles[0];
  const p=C.parts.find(q=>q.kind==="curtain"&&q.y0===30);
  assert.ok(p);
  const b=w.buildings.find(b=>b.id===p.bid);
  b.mods=new Float32Array(8).fill(100);
  C._.mas=buildMasonry(w,C);
  const shot=(key,start=0,end=0)=>{
    // This line passes between the keep and the great hall.
    const f={x0:-6,y0:90,x:-6,y:14,key,t0:0,tI:1.6};
    castleFlight(w,f,start,end);
    return f;
  };
  const arrow=shot("longbow"), bolt=shot("crossbow");
  assert.ok(!arrow.blocked&&arrow.tI>1.6);
  for(let y=32;y>28.5;y-=.1){
    const u=(90-y)/76;
    assert.ok(arrow.h0*(1-u)+arrow.h1*u+4*u*(1-u)*arrow.apex>p.h);
  }
  assert.ok(bolt.blocked&&bolt.tI<1.6&&bolt.y>30);
  const cs={flights:[bolt]};
  w.time=2;flightTick(w,cs);assert.equal(cs.flights.length,0);
  assert.equal(shot("longbow",13).h0,14.45);
  assert.equal(shot("longbow",0,8).h1,9.1);
  b.mods.fill(0);C._.mas=buildMasonry(w,C);
  assert.ok(!shot("crossbow").blocked);
});

test("cities fund local technology, build landmarks and field the unlocked troops",()=>{
  for(const [school,arm] of [["exchange","pikemen"],["forge","handgunners"],["stud","horsearchers"]]){
    const w=found(roster,0),r=w.rulers[0],c=w.cities[1];
    const act=key=>manage(w,0,{city:1,item:"research-"+key});
    assert.ok(offer(c,arm).locked);
    assert.ok(manage(w,1,{city:1,item:"research-"+school}));
    r.stock.gold=0;assert.ok(act(school));assert.ok(!c.study);
    for(const k of Object.keys(r.stock))r.stock[k]=1200;
    const initial=districtPlan(1,c,0).buildings.length;
    for(const [i,n] of [1,3,6].entries()){
      c.build.hall=i+1;
      assert.equal(act(school),null);
      const cost=r.stock.gold;
      assert.ok(act(school));assert.equal(r.stock.gold,cost);
      grow(w,w.clock+n*SHIFT);
      assert.equal(c.rank,i+1);
      assert.ok(act(school==="stud"?"forge":"stud"));
    }
    assert.ok(districtPlan(1,c,0).buildings.length>=initial+6);
    assert.equal(offer(c,arm).locked,"");
    assert.equal(recruit(w,0,{city:1,item:arm},w.clock),null);
    grow(w,w.clock+SHIFT);
    assert.ok(r.army[arm]>0);
    const attack=orders(w,0).find(q=>q.kind==="attack");
    const m=muster(w,0,attack.key,"new-force",{troops:{[arm]:r.army[arm],spearmen:24}});
    assert.ok(m.own.some(([k])=>k===arm));
    assert.equal(settlement(c).school,school);
  }
});

test("the school follows the captured town, without giving its former ruler control",()=>{
  const w=found(roster,0);
  assert.equal(manage(w,2,{city:5,item:"research-stud"}),null);
  grow(w,SHIFT);
  const target=orders(w,0).find(q=>q.target===5&&q.kind==="attack");
  const mission=muster(w,0,target.key,"capture");
  assert.equal(mission.site.school,"stud");
  resolve(w,0,mission.key,0,[10,5]);
  assert.equal(w.cities[5].owner,0);
  assert.equal(w.cities[5].rank,1);
  assert.ok(output(w.cities[5]).horses>0);
  assert.ok(manage(w,2,{city:5,item:"research-stud"}));
});

import { fortress } from "../js/sim/fortress.js";
import { sketch } from "../js/ui/fort-plan.js";
import { siegeCommand, gateDown, entryPoint } from "../js/sim/siege-war.js";

test("each town keeps its own survey in the council, in defence and on the march",()=>{
  const towns=found(roster,0).cities;
  for(const walls of [0,2]) {
    const plans=new Set();
    for(const [target,town] of towns.entries()) {
      const site=settlement(town);
      site.build={...site.build,walls};
      const layout=fortress(target,site);
      plans.add(JSON.stringify(layout.rings[0].pts));
      const preview=castleApi.castlePreview(layout),c=preview.castles[0];
      assert.equal(c.rings.length,walls===2?2:1);
      assert.equal(c.gates.length,1+Number(layout.side!=null)+Number(walls===2));
      const wallsBuilt=preview.buildings.filter(b=>b.edge!=null);
      assert.ok(wallsBuilt.some(b=>b.edge===layout.weak));
      assert.equal(wallsBuilt.length,layout.rings.reduce((s,r)=>s+r.pts.length+r.mids.length,0),"missing curtain in town "+target);
      const svg=sketch(layout);
      assert.doesNotMatch(svg,/undefined|NaN/);
      for(const gate of c.gates) {
        const role=preview.buildings.find(b=>b.id===gate.bid).entry;
        const pin=svg.split(`data-entry="${role}" transform="translate(`)[1].split(")")[0].split(" ").map(Number);
        assert.ok(Math.hypot(pin[0]-gate.x,pin[1]+gate.y)<1e-6,role+" mirrored in town "+target);
      }
      for(const kind of ["attack","defend"]) {
        const cfg=townSiege({target,site,kind,names:["A","B"],own:[],enemy:[],train:{}});
        assert.deepEqual(cfg.site.layout,layout);
      }
    }
    assert.equal(plans.size,36);
  }
});

async function approachBattle(target,walls,train={}) {
  const town=found(roster,0).cities[target], site=settlement(town);
  site.build={...site.build,walls};
  const next={kind:"attack",target,site,own:[["spearmen",80]],enemy:site.guards,train,names:["A","B"]};
  const w=createWorld({map,terrain:TERRAIN,seed:1234});
  w.obstacles=makeObstacles();loadVegetation(w.obstacles,map.vegetation);
  w.features=featuresFromMapData(JSON.parse(await file("maps/vale/objects.json")),map.vegetation);
  ensureSiege(w);w.systems.push(combatSystem,legendSystem,obstacleSystem,siegeSystem);
  makeTown(w,0,820,800,[],{prebuilt:false});makeTown(w,1,3300,3250,[],{prebuilt:false});
  const G=setupSiegeRun(w,townSiege(next),{PLAYER:0,places,castleApi});
  buildDistricts(w,G,next);
  for(let n=0;n<3;n++)step(w);
  return {w,G,foot:G.units[G.att].filter(u=>u.arm==="spearmen")};
}

test("outer bailey, ladders and battlements never count as control of the inner court",async()=>{
  const {w,G,foot}=await approachBattle(5,2), c=G.castle;
  const ids=foot[0].members;
  const p=entryPoint(G,"road");
  for(const i of ids) {w.S.x[i]=p.x-p.nx*6;w.S.y[i]=p.y-p.ny*6;}
  assert.equal(occupation(w,G).attackers,0);
  for(const i of ids) {w.S.x[i]=c.x;w.S.y[i]=c.y;w.S.lvl[i]=1;}
  assert.equal(occupation(w,G).attackers,0);
  for(const i of ids)w.S.lvl[i]=0;
  w.siege.climbH=new Map([[ids[0],4]]);
  assert.equal(occupation(w,G).attackers,ids.length-1);
});

test("infantry can open each route and physically reach the court without ladders",async()=>{
  for(const [target,walls,how] of [[1,0,"road"],[5,0,"side"],[2,0,"sap"],[5,2,"road"]]) {
    const {w,G,foot}=await approachBattle(target,walls);
    const p=entryPoint(G,how), ids=foot.map(u=>u.id);
    assert.ok(p);
    if(target===1)assert.equal(entryPoint(G,"sap"),null);
    assert.equal(siegeCommand(w,G,G.att,"assault",{how,ids}),null);
    for(let n=0;n<25;n++)step(w);
    assert.equal(gateDown(entryPoint(G,"road").b),false);
    assert.equal(w.siege.stats.breaches,0);
    for(let n=0;n<3400&&!G.outcome;n++)step(w);
    assert.equal(w.siege.stats.climbed,0);
    if(how==="sap")assert.equal(p.b.mods[p.k],0);
    else assert.ok(gateDown(p.b));
    if(walls===2)assert.ok(gateDown(entryPoint(G,"inner").b));
    if(how!=="road")assert.equal(gateDown(entryPoint(G,"road").b),false);
    assert.ok(G.control.attackers>=8,how+" did not reach the courtyard");
    assert.equal(G.outcome?.winner,G.att,how);
  }
});

test("divided assault threatens both gates and refuses a lone company",async()=>{
  const {w,G,foot}=await approachBattle(5,0);
  assert.match(startAssault(w,G,"divide",[foot[0]]),/two infantry/);
  assert.equal(G.assault,null);
  assert.equal(startAssault(w,G,"divide",foot),null);
  assert.deepEqual(foot.map(u=>u.entryOrder.p.b.entry),["road","side"]);
  assert.equal(G.stats.assaults,1);
  for(let n=0;n<1800&&!G.outcome;n++)step(w);
  assert.equal(G.outcome?.winner,G.att);
  assert.ok(gateDown(entryPoint(G,"side").b));
});

test("a wet court requires a crossing to sap its wall, with gate bridges still available",async()=>{
  const {w,G,foot}=await approachBattle(8,0);
  assert.ok(G.castle.real.parts.some(p=>p.kind==="moat"&&p.bridges.length===1));
  assert.match(startAssault(w,G,"sap",foot),/moat/);
  assert.equal(G.assault,null);
  const b=entryPoint(G,"sap").b;
  assert.equal(siegeCommand(w,G,G.att,"build",{what:"fill",bid:b.id}),null);
  for(let n=0;n<1800&&!G.works.at(-1).done;n++)step(w);
  assert.ok(G.fills.some(f=>f.bid===b.id));
  assert.equal(startAssault(w,G,"sap",foot),null);
});

test("the iron gate stops an axe rush but a paid ram opens the road for the infantry",async()=>{
  const light=await approachBattle(2,0);
  assert.match(startAssault(light.w,light.G,"road",light.foot),/iron gate/);
  assert.equal(light.G.assault,null);
  const {w,G,foot}=await approachBattle(2,0,{ram:1});
  const gate=entryPoint(G,"road").b;
  assert.equal(startAssault(w,G,"road",foot),null);
  let hit=false;
  for(let n=0;n<4300&&!G.outcome;n++){
    step(w);
    if(w.siege.engines.some(e=>e.battering&&e.tgt?.b===gate))hit=true;
  }
  assert.ok(hit&&gate.gateBroken);
  assert.equal(G.outcome?.how,"taken");
});
